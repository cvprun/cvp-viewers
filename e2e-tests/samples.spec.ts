import type {Page} from '@playwright/test';

import {expect, test} from './fixtures';

/**
 * 데모 견본의 종류별 묶음(docs/guides/demo-app.md "견본")을 고르고 안의 파일을 모두 열어, 뷰어가 끝까지 그렸는지
 * 본다. 묶음마다 시험 하나다. 모든 시험이 끝에 콘솔 오류 · 경고 · CSP 위반 0 을 본다(`fixtures.ts`).
 */

const list = (page: Page) => page.getByTestId('file-list');
const dialog = (page: Page) => page.getByRole('dialog');

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 빈 화면에서 견본 묶음을 고르고 그 폴더로 들어간다. 폴더의 항목 이름을 돌려준다. */
async function pickSet(page: Page, name: string, folder: string): Promise<string[]> {
  await page.goto('/');
  await page.getByRole('button', {name: new RegExp(`^${escape(name)} `)}).click();
  await list(page).getByRole('button', {name: folder, exact: true}).click();
  await expect(page.getByRole('button', {name: '위로'})).toBeVisible();
  return list(page).getByRole('button').allTextContents();
}

async function open(page: Page, name: string) {
  await list(page).getByRole('button', {name, exact: true}).click();
  await expect(dialog(page).getByRole('heading', {name})).toBeVisible();
}

async function close(page: Page) {
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
}

function extension(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.tar.gz')) return 'tgz';
  const dot = lower.lastIndexOf('.');
  return dot <= 0 ? '' : lower.slice(dot + 1);
}

const IMAGE = new Set(['png', 'jpg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'ico']);
const VIDEO = new Set(['mp4', 'mov', 'm4v', 'webm', 'ogv']);
const AUDIO = new Set(['mp3', 'wav', 'flac', 'ogg', 'oga', 'm4a', 'aac', 'weba']);
const MODEL = new Set([
  'ply',
  'pcd',
  'gltf',
  'glb',
  'obj',
  'stl',
  'dae',
  '3mf',
  'fbx',
  'step',
  'igs',
]);
const FONT = new Set(['ttf', 'otf', 'woff', 'woff2']);
const HEX = new Set(['bin', 'wasm']);
const JSON_TREE = new Set(['json', 'geojson']);
const TABLE = new Set(['csv', 'tsv']);
/** 확장자가 없지만 앞 바이트로 그림인 파일. */
const SNIFFED_IMAGES = new Set(['snapshot']);

/**
 * Chromium 이 풀지 못하는 코덱(Theora 는 Chrome 이 뺐다). 그릇은 받아 뷰어가 열리지만 재생은 되지 않는다.
 */
const UNPLAYABLE_IN_CHROMIUM = new Set(['theora-vorbis.ogv']);

/** 열린 뷰어가 내용을 다 그렸는지 본다(이름의 확장자로 무엇을 볼지 고른다). */
async function expectViewed(page: Page, name: string) {
  const pane = dialog(page);
  const ext = extension(name);
  if (IMAGE.has(ext) || SNIFFED_IMAGES.has(name)) {
    await expect
      .poll(() =>
        pane
          .locator('img')
          .evaluateAll(images =>
            images.some(img => (img as HTMLImageElement).naturalWidth > 0)
          )
      )
      .toBe(true);
  } else if (VIDEO.has(ext) || AUDIO.has(ext)) {
    const media = pane.locator(VIDEO.has(ext) ? 'video' : 'audio');
    await expect(media).toHaveCount(1);
    if (!UNPLAYABLE_IN_CHROMIUM.has(name)) {
      // 영상은 첫 프레임을 풀었는지(HAVE_CURRENT_DATA, 크기), 소리는 길이를 읽었는지 본다.
      await expect
        .poll(
          () =>
            media.evaluate(m => {
              const element = m as HTMLMediaElement;
              const frame =
                !(element instanceof HTMLVideoElement) || element.videoWidth > 0;
              return element.readyState >= 2 && element.duration > 0 && frame;
            }),
          {message: `${name} decodes`}
        )
        .toBe(true);
    }
  } else if (MODEL.has(ext)) {
    await expect(pane.getByText(/^[1-9]\d* (정점|포인트)$/)).toBeVisible({
      timeout: 30_000,
    });
  } else if (FONT.has(ext)) {
    // 미리보기 글이 그 파일의 글꼴로 그려지고, 브라우저가 그 글꼴을 쓸 수 있다고 답한다.
    const preview = pane.locator('p[style*="cvp-font-preview"]').first();
    await expect(preview).toBeVisible();
    const family = await preview.evaluate(p => getComputedStyle(p).fontFamily);
    await expect
      .poll(() => page.evaluate(f => document.fonts.check(`16px ${f}`), family))
      .toBe(true);
  } else if (HEX.has(ext)) {
    await expect(pane.getByText('00000000')).toBeVisible();
  } else if (JSON_TREE.has(ext)) {
    await expect(
      pane.getByRole('button').filter({hasText: /\{|\[/}).first()
    ).toBeVisible();
  } else if (ext === 'jsonl') {
    // 줄마다 JSON 이라 문서 전체로는 JSON 이 아니다: JSON 뷰어가 원문을 보인다.
    await expect(pane.locator('pre').filter({hasText: '"event 0"'})).toBeVisible();
  } else if (TABLE.has(ext) || ext === 'parquet') {
    await expect(pane.locator('th').nth(1)).toBeVisible();
    await expect(pane.getByRole('cell').first()).toBeVisible();
  } else if (ext === 'pdf') {
    await expect
      .poll(() =>
        pane
          .locator('canvas')
          .evaluateAll(canvases =>
            canvases.some(c => (c as HTMLCanvasElement).width > 0)
          )
      )
      .toBe(true);
  } else {
    // 글 · 코드(확장자가 없는 글은 스니핑으로 여기에 온다).
    await expect(pane.locator('.cm-content')).toBeVisible();
  }
  await EXTRA[name]?.(page);
  await expect(pane.getByText('파일 다운로드 중…')).toHaveCount(0);
  await expect(pane.locator('.text-destructive')).toHaveCount(0);
}

/** 파일 하나가 보여야 하는 기능. */
const EXTRA: Record<string, (page: Page) => Promise<void>> = {
  // 따옴표 안의 쉼표 · 줄바꿈 · 겹 따옴표가 한 칸에 남는다.
  'weather.csv': async page => {
    await expect(
      dialog(page).getByRole('cell', {name: 'rain, then clear'}).first()
    ).toBeVisible();
  },
  // 구분자를 첫 줄로 고른다(세미콜론).
  'prices-eu.csv': async page => {
    await expect(dialog(page).locator('th', {hasText: 'price_eur'})).toBeVisible();
    await expect(
      dialog(page).getByRole('cell', {name: '4,50', exact: true})
    ).toBeVisible();
  },
  'typed.parquet': async page => {
    for (const column of ['recorded_at', 'bytes_total', 'online', 'note', 'tags']) {
      await expect(dialog(page).locator('th', {hasText: column})).toBeVisible();
    }
  },
  // 강조 언어가 있는 파일은 그 이름을 보인다.
  'app.tsx': async page => {
    await expect(dialog(page).getByText('javascript', {exact: true})).toBeVisible();
  },
  'query.sql': async page => {
    await expect(dialog(page).getByText('sql', {exact: true})).toBeVisible();
  },
};

async function openEach(page: Page, names: readonly string[]) {
  for (const name of names) {
    await open(page, name);
    await expectViewed(page, name);
    await close(page);
  }
}

const SETS = [
  {name: 'Images', folder: 'images', count: 11},
  {name: 'Video & audio', folder: 'media', count: 14},
  {name: 'Text & code', folder: 'code', count: 23},
  {name: 'Data & documents', folder: 'data', count: 10},
  {name: '3D models', folder: 'models', count: 12},
  {name: 'CVP Pixel', folder: 'fonts', count: 4},
] as const;

for (const set of SETS) {
  test(`opens every file of the ${set.name} sample set`, async ({page}) => {
    test.setTimeout(120_000);
    const names = await pickSet(page, set.name, set.folder);
    expect(names).toHaveLength(set.count);
    await openEach(page, names);
  });
}

test('walks into every archive of the Archives sample set', async ({page}) => {
  const names = await pickSet(page, 'Archives', 'archives');
  expect(names).toEqual([
    'backup.tar',
    'comic.cbz',
    'logs.tar.gz',
    'project.zip',
    'release.tgz',
  ]);
  const inside: Record<string, {entries: string[]; path: string[]; file: string}> = {
    'backup.tar': {entries: ['backup'], path: ['backup', 'config'], file: 'app.yaml'},
    'comic.cbz': {
      entries: ['01.jpg', '02.jpg', '03.jpg', '04.jpg'],
      path: [],
      file: '02.jpg',
    },
    'logs.tar.gz': {entries: ['logs'], path: ['logs'], file: '2026-03-02.log'},
    'project.zip': {
      entries: ['data', 'docs', 'src', 'README.md'],
      path: ['src', 'web'],
      file: 'style.css',
    },
    'release.tgz': {entries: ['release'], path: ['release'], file: 'add.wasm'},
  };
  for (const [archive, {entries, path, file}] of Object.entries(inside)) {
    await list(page).getByRole('button', {name: archive, exact: true}).click();
    await expect(list(page).getByRole('button')).toHaveText(entries);
    for (const folder of path) {
      await list(page).getByRole('button', {name: folder, exact: true}).click();
    }
    await open(page, file);
    await expectViewed(page, file);
    await close(page);
    await page.getByRole('button', {name: 'archives', exact: true}).click();
    await expect(list(page).getByRole('button')).toHaveText(names);
  }
});

test('reads more of a large log and opens a large Parquet and PDF', async ({page}) => {
  test.setTimeout(120_000);
  const names = await pickSet(page, 'Large files', 'large');
  expect(names).toEqual(['manual.pdf', 'sensors.parquet', 'server.log']);

  // 텍스트 뷰어는 앞 2 MB 를 읽고 "더 읽기" 를 준다. 누르면 나머지를 읽어 막대가 사라진다.
  await open(page, 'server.log');
  const more = dialog(page).getByRole('button', {name: /더 읽기/});
  await expect(more).toBeVisible();
  await more.click();
  await expect(more).toBeHidden({timeout: 30_000});
  await close(page);

  await open(page, 'sensors.parquet');
  await expect(
    dialog(page).getByText('temperature_c', {exact: true}).first()
  ).toBeVisible();
  await close(page);

  await open(page, 'manual.pdf');
  await expectViewed(page, 'manual.pdf');
});
