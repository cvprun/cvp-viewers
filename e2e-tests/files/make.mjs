/**
 * E2E 준비물을 만든다(`e2e-tests/files/`, 결과를 커밋한다). 시나리오는 docs/guides/demo-app.md "E2E".
 *
 *   node e2e-tests/files/make.mjs
 *
 * 그림 · 영상 · 소리는 ffmpeg 의 시험 신호로, PDF · PLY · STEP · GLB · ZIP 은 `src/test/sample-files.ts` 로, Parquet
 * 는 hyparquet-writer 로 만든다. 바깥 자료가 없다(CC0). 글꼴은 데모 견본(`public/samples/righteous/`, OFL)을 그대로
 * 쓰므로 여기 두지 않는다. ffmpeg 가 있어야 한다.
 */
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

import {parquetWriteBuffer} from 'hyparquet-writer';

import {
  makeBoxStep,
  makePdf,
  makePly,
  makeTexturedGlb,
  makeZip,
} from '../../src/test/sample-files.ts';

const DIR = import.meta.dirname;
const BITEXACT = [
  '-fflags',
  '+bitexact',
  '-flags:v',
  '+bitexact',
  '-map_metadata',
  '-1',
];

function render(name, args) {
  const dir = mkdtempSync(join(tmpdir(), 'cvp-viewers-e2e-'));
  try {
    const out = join(dir, name);
    const result = spawnSync(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-y', ...args, ...BITEXACT, out],
      {stdio: 'inherit'}
    );
    if (result.status !== 0) throw new Error(`ffmpeg 실패: ${name}`);
    return readFileSync(out);
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

const png = (color, label) =>
  render(`${label}.png`, [
    '-f',
    'lavfi',
    '-i',
    `color=c=${color}:size=160x120:rate=1`,
    '-frames:v',
    '1',
  ]);

/** 이 파일 이름 · 수 · 내용을 시나리오(`e2e-tests/viewers.spec.ts`)가 그대로 찾는다. */
const ROWS = 2500;
const PLY_POINTS = 4000;
const DEEP_TEXT = 'hello from inside the zip\n'.repeat(40);

const a = png('0xf97316', 'a');
const files = {
  'a.png': a,
  'b.png': png('0x2563eb', 'b'),
  'clip.webm': render('clip.webm', [
    '-f',
    'lavfi',
    '-i',
    'testsrc2=size=160x120:rate=10',
    '-t',
    '1',
    '-c:v',
    'libvpx-vp9',
    '-b:v',
    '0',
    '-crf',
    '45',
  ]),
  'tone.ogg': render('tone.ogg', [
    '-f',
    'lavfi',
    '-i',
    'sine=frequency=440:sample_rate=48000:duration=1',
    '-c:a',
    'libopus',
    '-b:a',
    '24k',
  ]),
  'main.py': 'def double(x):\n    return x * 2\n\n\nprint(double(21))\n',
  'data.json': `${JSON.stringify({outer: {inner: {leaf: 'found-me'}}, list: [1, 2, 3]}, null, 2)}\n`,
  'other.json': '[1, 2, 3]\n',
  'table.csv': 'id,name\n1,alpha\n2,beta\n3,gamma\n',
  'rows.parquet': new Uint8Array(
    parquetWriteBuffer({
      columnData: [
        {name: 'id', data: Int32Array.from({length: ROWS}, (_, i) => i), type: 'INT32'},
        {
          name: 'label',
          data: Array.from({length: ROWS}, (_, i) => `row ${i}`),
          type: 'STRING',
        },
      ],
    })
  ),
  'doc.pdf': makePdf(2),
  'torus.ply': makePly(PLY_POINTS),
  'quad.glb': makeTexturedGlb(a),
  'box.step': makeBoxStep(),
  'blob.bin': Uint8Array.from({length: 64}, (_, i) => (i * 37) & 0xff),
  README: 'no extension, plain text\n',
  'set.cvp.json': `${JSON.stringify({
    version: 1,
    classes: [{name: 'occupied', color: '#F97316', geometry_type: 'time_range'}],
    samples: [{name: 'rows.parquet'}],
    annotations: [
      {
        sample_name: 'rows.parquet',
        class_name: 'occupied',
        geometry_type: 'time_range',
      },
    ],
  })}\n`,
  'pack.zip': makeZip({'inner/deep.txt': DEEP_TEXT, 'readme.md': '# readme\n'}),
  // 폴더 고르기 시나리오의 계층.
  'tree/top.txt': 'top\n',
  'tree/docs/guide.md': '# guide\n',
  'tree/docs/2026/plan.txt': 'plan\n',
};

for (const [path, content] of Object.entries(files)) {
  const out = join(DIR, path);
  mkdirSync(dirname(out), {recursive: true});
  writeFileSync(out, content);
}
console.log(`${DIR}: ${Object.keys(files).length}개`);
