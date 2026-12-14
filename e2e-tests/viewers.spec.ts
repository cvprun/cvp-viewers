import {readFileSync} from 'node:fs';
import {join} from 'node:path';

import type {Locator, Page} from '@playwright/test';

import {dropFiles, fixture} from './files';
import {expect, test} from './fixtures';

/**
 * 데모 앱의 뷰어 시나리오(docs/guides/demo-app.md "E2E"). 준비물은 `e2e-tests/files/make.mjs` 가 만든 것이고,
 * 글꼴은 데모 견본(`public/samples/righteous/`)을 쓴다. 모든 시험이 끝에 콘솔 오류 · 경고 · CSP 위반 0 을 본다
 * (`fixtures.ts`).
 */

const FONT = join(
  import.meta.dirname,
  '..',
  'public',
  'samples',
  'righteous',
  'Righteous-Regular.ttf'
);

const list = (page: Page) => page.getByTestId('file-list');
const dialog = (page: Page) => page.getByRole('dialog');

async function start(page: Page, files: readonly string[]) {
  await page.goto('/');
  await dropFiles(
    page,
    files.map(name => (name.includes('/') ? name : fixture(name)))
  );
  await expect(list(page)).toBeVisible();
}

async function open(page: Page, name: string) {
  await list(page).getByRole('button', {name, exact: true}).click();
  await expect(dialog(page).getByRole('heading', {name})).toBeVisible();
}

async function close(page: Page) {
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
}

/** 뷰어 메뉴(`<뷰어> · 보기`)를 연다. */
function viewerMenu(page: Page, viewer: string): Locator {
  return dialog(page).getByRole('button', {name: `${viewer} · 보기`});
}

test('1. shows the drop hint and the sample cards', async ({page}) => {
  await page.goto('/');
  await expect(page.getByText(/끌어다 놓으면/)).toBeVisible();
  await expect(page.getByRole('heading', {name: '견본으로 해 보기'})).toBeVisible();
  await expect(page.getByRole('button', {name: /Format tour/})).toBeVisible();
});

test('2. lists dropped files and steps to the next one with the arrow key', async ({
  page,
}) => {
  await start(page, ['a.png', 'b.png', 'main.py']);
  await expect(list(page).getByRole('button')).toHaveText([
    'a.png',
    'b.png',
    'main.py',
  ]);
  await open(page, 'a.png');
  await page.keyboard.press('ArrowRight');
  await expect(dialog(page).getByRole('heading', {name: 'b.png'})).toBeVisible();
  await expect
    .poll(() =>
      dialog(page)
        .locator('img')
        .evaluateAll(images =>
          images.some(img => (img as HTMLImageElement).naturalWidth > 0)
        )
    )
    .toBe(true);
});

test('3. shows highlighted code, a JSON tree and a CSV table', async ({page}) => {
  await start(page, ['main.py', 'data.json', 'table.csv']);
  await open(page, 'main.py');
  await expect(dialog(page).getByText('python', {exact: true})).toBeVisible();
  await close(page);

  await open(page, 'data.json');
  await expect(dialog(page).getByText('"found-me"')).toBeHidden();
  await dialog(page).getByRole('button', {name: /inner/}).click();
  await expect(dialog(page).getByText('"found-me"')).toBeVisible();
  await close(page);

  await open(page, 'table.csv');
  await expect(dialog(page).getByRole('cell', {name: 'gamma'})).toBeVisible();
});

test('4. reads the next Parquet page when scrolled down', async ({page}) => {
  await start(page, ['rows.parquet']);
  await open(page, 'rows.parquet');
  await expect(dialog(page).getByText('row 0', {exact: true})).toBeVisible();
  await expect(dialog(page).getByText('label', {exact: true}).first()).toBeVisible();
  await expect(dialog(page).getByText(/^row 1\d{3}$/)).toHaveCount(0);
  await page.mouse.move(500, 400);
  await expect(async () => {
    await page.mouse.wheel(0, 3000);
    await expect(
      dialog(page)
        .getByText(/^row (1|2)\d{3}$/)
        .first()
    ).toBeVisible({
      timeout: 500,
    });
  }).toPass({timeout: 30_000});
});

test('5. draws the first PDF page through the worker', async ({page}) => {
  await start(page, ['doc.pdf']);
  await open(page, 'doc.pdf');
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const canvas = document.querySelector<HTMLCanvasElement>(
            '[role="dialog"] canvas'
          );
          if (!canvas || canvas.width === 0) return false;
          // 폴링마다 새 캔버스에 옮겨 읽는다. 같은 캔버스를 거듭 읽으면 Chrome 이 willReadFrequently 경고를 낸다.
          const probe = document.createElement('canvas');
          probe.width = canvas.width;
          probe.height = 8;
          const context = probe.getContext('2d');
          if (!context) return false;
          context.drawImage(canvas, 0, 0);
          const {data} = context.getImageData(0, 0, probe.width, 8);
          for (let i = 0; i < data.length; i += 4) {
            // 그리기 전의 투명한 점은 세지 않는다.
            if (
              data[i + 3] > 0 &&
              (data[i] < 200 || data[i + 1] < 200 || data[i + 2] < 200)
            )
              return true;
          }
          return false;
        }),
      {timeout: 30_000}
    )
    .toBe(true);
});

test('6. draws a point cloud, a textured GLB and a STEP model', async ({page}) => {
  await start(page, ['torus.ply', 'quad.glb', 'box.step']);
  await open(page, 'torus.ply');
  await expect(dialog(page).getByText('4000 포인트', {exact: true})).toBeVisible({
    timeout: 30_000,
  });
  await close(page);

  await open(page, 'quad.glb');
  await expect(dialog(page).getByText('4 정점', {exact: true})).toBeVisible({
    timeout: 30_000,
  });
  await close(page);

  await open(page, 'box.step');
  await expect(dialog(page).getByText(/^[1-9]\d* 정점$/)).toBeVisible({
    timeout: 30_000,
  });
});

test('7. previews a font in that font', async ({page}) => {
  await start(page, [FONT]);
  await open(page, 'Righteous-Regular.ttf');
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.fonts].some(
          face => face.family.startsWith('cvp-font-preview') && face.status === 'loaded'
        )
      )
    )
    .toBe(true);
  // 미리보기 글이 그 글꼴로 그려지고, 브라우저가 그 글꼴을 쓸 수 있다고 답한다.
  const preview = dialog(page).locator('p[style*="cvp-font-preview"]').first();
  const family = await preview.evaluate(p => getComputedStyle(p).fontFamily);
  expect(family).toMatch(/^"?cvp-font-preview/);
  expect(await page.evaluate(f => document.fonts.check(`16px ${f}`), family)).toBe(
    true
  );
});

test('8. reads the metadata of a VP9 video and an Opus sound', async ({page}) => {
  await start(page, ['clip.webm', 'tone.ogg']);
  await open(page, 'clip.webm');
  await expect
    .poll(() =>
      dialog(page)
        .locator('video')
        .evaluate(v => (v as HTMLVideoElement).readyState)
    )
    .toBeGreaterThanOrEqual(1);
  await close(page);

  await open(page, 'tone.ogg');
  await expect
    .poll(() =>
      dialog(page)
        .locator('audio')
        .evaluate(a => (a as HTMLAudioElement).readyState)
    )
    .toBeGreaterThanOrEqual(1);
});

test('9. opens unknown bytes in hex and switches text to hex', async ({page}) => {
  await start(page, ['blob.bin', 'README']);
  await open(page, 'blob.bin');
  await expect(viewerMenu(page, '헥스 뷰어')).toBeVisible();
  await close(page);

  // 확장자가 없는 글: 스니핑이 텍스트를 주고, 헥스도 후보다.
  await open(page, 'README');
  await viewerMenu(page, '텍스트 뷰어').click();
  await page.getByRole('menuitem', {name: '헥스 뷰어'}).click();
  await expect(viewerMenu(page, '헥스 뷰어')).toBeVisible();
  await expect(dialog(page).getByText('00000000')).toBeVisible();
});

test('10. opens the same kind with the viewer set as default', async ({page}) => {
  await start(page, ['data.json', 'other.json']);
  await open(page, 'data.json');
  await viewerMenu(page, 'JSON 뷰어').click();
  await page.getByRole('menuitem', {name: '텍스트 뷰어'}).click();
  await viewerMenu(page, '텍스트 뷰어').click();
  await page.getByRole('menuitem', {name: '.json 의 기본 뷰어로 설정'}).click();
  await expect(page.getByText('이제 json 파일을 이 뷰어로 엽니다.')).toBeVisible();
  await close(page);

  await open(page, 'other.json');
  await expect(viewerMenu(page, '텍스트 뷰어')).toBeVisible();
});

test('11. walks into a picked folder and back out', async ({page}) => {
  await page.goto('/');
  await page.getByTestId('folder-input').setInputFiles(fixture('tree'));
  await list(page).getByRole('button', {name: 'tree', exact: true}).click();
  await expect(list(page).getByRole('button')).toHaveText(['docs', 'top.txt']);
  await list(page).getByRole('button', {name: 'docs', exact: true}).click();
  await expect(list(page).getByRole('button')).toHaveText(['2026', 'guide.md']);
  await page.getByRole('button', {name: '위로'}).click();
  await expect(list(page).getByRole('button')).toHaveText(['docs', 'top.txt']);
  await page.getByRole('button', {name: '놓은 파일'}).click();
  await expect(list(page).getByRole('button')).toHaveText(['tree']);
});

test('12. opens a file inside a zip and downloads the same bytes', async ({page}) => {
  await start(page, ['pack.zip']);
  await list(page).getByRole('button', {name: 'pack.zip', exact: true}).click();
  await list(page).getByRole('button', {name: 'inner', exact: true}).click();
  await open(page, 'deep.txt');
  await expect(
    dialog(page).getByText('hello from inside the zip').first()
  ).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog(page).getByRole('button', {name: '다운로드'}).click(),
  ]);
  expect(download.suggestedFilename()).toBe('deep.txt');
  expect(readFileSync(await download.path(), 'utf8')).toBe(
    'hello from inside the zip\n'.repeat(40)
  );
});

test('13. opens a .cvp.json with the viewer the demo adds', async ({page}) => {
  await start(page, ['set.cvp.json']);
  await open(page, 'set.cvp.json');
  await expect(viewerMenu(page, 'CVP 매니페스트')).toBeVisible();
  await expect(dialog(page).getByTestId('cvp-json-pane')).toContainText('occupied');
});

test('14. loads a sample set into its folder', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button', {name: /Format tour/}).click();
  await list(page).getByRole('button', {name: 'formats', exact: true}).click();
  await expect(list(page).getByRole('button')).toHaveCount(16);
  await list(page).getByRole('button', {name: 'bundle.zip', exact: true}).click();
  await expect(list(page).getByRole('button')).toHaveText([
    'data',
    'images',
    'notes.txt',
    'readme.md',
  ]);
});

test('15. closes only the viewer menu on Escape and picks an item by keyboard', async ({
  page,
}) => {
  await start(page, ['README']);
  await open(page, 'README');

  // 메뉴는 뷰어 대화상자 위의 층이다. Escape 는 맨 위 층만 닫는다(src/dependencies.test.ts).
  await viewerMenu(page, '텍스트 뷰어').click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toBeHidden();
  await expect(dialog(page)).toHaveAttribute('data-state', 'open');

  // 메뉴가 열리면 포커스가 메뉴로 옮겨 가고, 뷰어의 포커스 가두기가 되가져오지 않는다.
  await viewerMenu(page, '텍스트 뷰어').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', {name: '텍스트 뷰어'})).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', {name: '헥스 뷰어'})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(viewerMenu(page, '헥스 뷰어')).toBeVisible();
  await expect(dialog(page).getByText('00000000')).toBeVisible();
});

test('16. closes only the info popover on Escape inside the viewer', async ({page}) => {
  await start(page, ['rows.parquet']);
  await open(page, 'rows.parquet');
  // 팝오버도 `dialog` 역할이라 뷰어는 이름으로 찾는다.
  const viewer = page.getByRole('dialog', {name: 'rows.parquet'});
  await expect(viewer.getByText('row 0', {exact: true})).toBeVisible();

  await viewer.getByRole('button', {name: '파일 정보'}).click();
  const popover = page.getByText('키-값 메타데이터');
  await expect(popover).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(popover).toBeHidden();
  await expect(viewer).toHaveAttribute('data-state', 'open');

  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});
