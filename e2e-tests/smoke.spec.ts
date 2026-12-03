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
