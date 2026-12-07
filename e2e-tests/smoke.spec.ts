import {expect, test} from './fixtures';

test('shows the drop hint without console errors or CSP violations', async ({
  page,
  problems,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', {level: 1})).toBeVisible();
  await expect(page.getByText(/끌어다 놓으면/)).toBeVisible();
  expect(problems.errors).toEqual([]);
});

test('serves the security headers', async ({request}) => {
  const response = await request.get('/');
  expect(response.status()).toBe(200);
  const csp = response.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("default-src 'self'");
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
});

// public/404.html 이 Pages 의 SPA 대체(200 + index.html)를 끈다. 빠진 견본이 HTML 로 바뀌어 열리지 않고 오류가 된다.
test('answers a missing path with 404, not the app', async ({request}) => {
  const response = await request.get('/samples/missing.bin');
  expect(response.status()).toBe(404);
  expect(await response.text()).not.toContain('id="root"');
});
