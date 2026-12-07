/**
 * 뷰어 패키지의 브라우저 스모크(`scripts/pack-check.mjs` 가 tarball 스모크 뒤에 부른다, docs/guides/publishing.md).
 * `../cvp-labeling-3d` 의 같은 이름 스크립트를 본떴다.
 *
 * 소비자처럼 tarball 을 설치한 폴더에서 `ViewerShell` 을 쓰는 페이지를 `vite build` 하고, 데모 앱과 같은
 * CSP(`public/_headers`)로 띄워 헤드리스 Chromium 에서 아래를 본다. 단위 시험으로는 드러나지 않는 것들이다.
 *
 * - PDF: pdf.js 워커(`pdfjs-dist/build/pdf.worker.min.mjs?url`)가 뜨고 첫 쪽이 캔버스에 그려진다
 * - STEP: occt-import-js 의 글루(`?url` · `<script>`)와 wasm(`?url`)을 받아 상자를 정점으로 바꾼다
 * - PLY: three 의 PLYLoader 가 점을 모두 읽는다
 * - 응답 오류(4xx · 5xx) · 콘솔 오류 · 페이지 오류 · CSP 위반 · 워커의 `error` 가 0 이다
 *
 * 준비물은 파일로 두지 않고 `src/test/sample-files.ts`(스토리 · 데모 견본과 같은 생성기)로 그때 만든다.
 */
import {mkdirSync, readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {join, relative} from 'node:path';

import {chromium} from '@playwright/test';
import react from '@vitejs/plugin-react';
import {build, preview} from 'vite';

import {makeBoxStep, makePdf, makePly} from '../src/test/sample-files.ts';

/** 데모(48944 · 48954) · Storybook(6034)과 겹치지 않는 포트. */
const PORT = 48964;
const PLY_POINTS = 4000;

/** `public/_headers` 의 `/*` 절에서 CSP 를 읽는다. */
function demoCsp(root) {
  const line = readFileSync(join(root, 'public/_headers'), 'utf8')
    .split('\n')
    .find(l => l.trim().startsWith('Content-Security-Policy:'));
  if (!line) throw new Error('public/_headers 에 CSP 가 없다');
  return line.trim().slice('Content-Security-Policy:'.length).trim();
}

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

/** 앞의 스모크(진입점마다 늦게 읽는 소비자 빌드)가 낸 JS 조각 가운데 큰 것. 한도를 정할 때 본다. */
function reportChunks(smoke) {
  const chunks = walk(join(smoke, 'dist'))
    .filter(file => file.endsWith('.js'))
    .map(file => ({file: relative(smoke, file), kb: statSync(file).size / 1024}))
    .sort((a, b) => b.kb - a.kb)
    .slice(0, 6);
  console.log(
    '소비자 빌드의 큰 조각:',
    chunks.map(c => `${c.file} ${c.kb.toFixed(0)} kB`).join(', ')
  );
}

const PAGE = `
import i18n from 'i18next';
import {createElement as h, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {initReactI18next} from 'react-i18next';
import {createBlobSource, ViewerShell, viewersI18n} from '@cvprun/viewers';
import '@cvprun/viewers/style.css';

// 뷰어가 만드는 워커를 세어 두고 오류를 모은다.
const workerErrors = [];
let workers = 0;
const NativeWorker = window.Worker;
window.Worker = class extends NativeWorker {
  constructor(url, options) {
    super(url, options);
    workers += 1;
    this.addEventListener('error', () => workerErrors.push(String(url)));
  }
};
const violations = [];
document.addEventListener('securitypolicyviolation', e =>
  violations.push(\`\${e.violatedDirective} \${e.blockedURI} (\${e.sourceFile}:\${e.lineNumber})\`)
);

await i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {en: {[viewersI18n.ns]: viewersI18n.resources.en}},
  interpolation: {escapeValue: false},
});

const FILES = [
  ['sample.pdf', 'application/pdf'],
  ['box.step', ''],
  ['torus.ply', ''],
];
const items = await Promise.all(
  FILES.map(async ([name, type]) => {
    const blob = new Blob([await (await fetch('/' + name)).arrayBuffer()], {type});
    return createBlobSource(blob, {id: name, name, declaredMime: type});
  })
);

let go = () => {};
function App() {
  const [index, setIndex] = useState(0);
  go = setIndex;
  return h(ViewerShell, {
    open: true,
    source: items[index],
    items,
    index,
    onIndexChange: setIndex,
  });
}
createRoot(document.getElementById('root')).render(h(App));

window.__smoke = {
  go: index => go(index),
  state: () => ({workers, workerErrors, violations}),
};
`;

/**
 * PDF 첫 쪽이 칠해질 때까지 기다린다(위 8 줄에 흰색이 아닌 픽셀). pdf.js 는 캔버스 크기를 먼저 정하고 나중에 그리므로
 * 크기만 보고 한 번 읽으면 그리기 전의 빈 캔버스를 볼 수 있다.
 */
async function pdfPainted(page) {
  return page
    .waitForFunction(
      () => {
        const canvas = globalThis.document.querySelector('[role="dialog"] canvas');
        if (!canvas || canvas.width === 0) return false;
        const {data} = canvas.getContext('2d').getImageData(0, 0, canvas.width, 8);
        for (let i = 0; i < data.length; i += 4) {
          // 그리기 전의 투명한 점은 세지 않는다.
          if (
            data[i + 3] > 0 &&
            (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200)
          )
            return true;
        }
        return false;
      },
      null,
      {timeout: 10_000}
    )
    .then(() => true)
    .catch(() => false);
}

/** @param {{root: string, smoke: string}} options */
export default async function browserSmoke({root, smoke}) {
  reportChunks(smoke);

  const dir = join(smoke, 'browser');
  mkdirSync(join(dir, 'public'), {recursive: true});
  writeFileSync(join(dir, 'main.js'), PAGE);
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><body><div id="root"></div><script type="module" src="/main.js"></script></body></html>\n'
  );
  writeFileSync(join(dir, 'public/sample.pdf'), makePdf(2));
  writeFileSync(join(dir, 'public/box.step'), makeBoxStep());
  writeFileSync(join(dir, 'public/torus.ply'), makePly(PLY_POINTS));

  await build({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    // 소비자처럼 React 플러그인을 켠다(의존성의 "use client" 지시문을 처리한다).
    plugins: [react()],
    build: {
      // 이 빌드는 동작만 본다(소비자 조각 크기는 앞의 스모크가 본다). 의존성을 한 덩어리로 둔다.
      chunkSizeWarningLimit: 8192,
      rolldownOptions: {
        output: {
          codeSplitting: {groups: [{name: 'vendor', test: /node_modules/}]},
        },
      },
    },
  });

  const server = await preview({
    root: dir,
    configFile: false,
    logLevel: 'warn',
    preview: {
      port: PORT,
      strictPort: true,
      headers: {'Content-Security-Policy': demoCsp(root)},
    },
  });
  const browser = await chromium.launch();
  const problems = [];
  const results = {};
  try {
    const page = await browser.newPage({viewport: {width: 1000, height: 760}});
    page.on(
      'console',
      m => m.type() === 'error' && problems.push(`console: ${m.text()}`)
    );
    page.on('pageerror', e => problems.push(`pageerror: ${e.message}`));
    page.on(
      'response',
      r => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`)
    );
    await page.goto(`http://localhost:${PORT}/`);
    await page.waitForFunction(() => '__smoke' in globalThis, null, {timeout: 30_000});

    const wait = (what, check) =>
      check()
        .then(() => true)
        .catch(async () => {
          const shown = await page
            .locator('[role="dialog"]')
            .innerText()
            .catch(() => '');
          problems.push(
            `${what}: 30초 안에 끝나지 않았다(화면: ${shown.replace(/\s+/g, ' ').slice(0, 200)})`
          );
          return false;
        });

    results.pdf = await wait('PDF', () =>
      page.waitForFunction(
        () => {
          const canvas = globalThis.document.querySelector('[role="dialog"] canvas');
          return !!canvas && canvas.width > 0;
        },
        null,
        {timeout: 30_000}
      )
    );
    if (results.pdf && !(await pdfPainted(page)))
      problems.push('PDF 첫 쪽이 10초 안에 칠해지지 않았다');

    await page.evaluate(() => globalThis.__smoke.go(1));
    results.step = await wait('STEP', () =>
      page.getByText(/^[1-9][\d,]* vertices$/).waitFor({timeout: 30_000})
    );

    await page.evaluate(() => globalThis.__smoke.go(2));
    results.ply = await wait('PLY', () =>
      page.getByText(`${PLY_POINTS} points`, {exact: true}).waitFor({timeout: 30_000})
    );

    const state = await page.evaluate(() => globalThis.__smoke.state());
    Object.assign(results, state);
    if (state.workers < 1) problems.push('pdf.js 워커가 뜨지 않았다');
    if (state.workerErrors.length > 0)
      problems.push(`워커 오류: ${state.workerErrors.join(', ')}`);
    if (state.violations.length > 0)
      problems.push(`CSP 위반: ${state.violations.join(', ')}`);
  } finally {
    await browser.close();
    await new Promise(resolve => server.httpServer.close(resolve));
  }
  console.log('브라우저 스모크:', JSON.stringify(results));
  if (problems.length > 0) {
    throw new Error(`브라우저 스모크 실패:\n${problems.join('\n')}`);
  }
}
