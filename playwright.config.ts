import {defineConfig, devices} from '@playwright/test';

import {packageInfo} from './scripts/package-info.mjs';

const {previewPort} = packageInfo(import.meta.dirname);
const BASE_URL = `http://127.0.0.1:${previewPort}`;

/**
 * 데모 앱의 E2E. `npm run build` 가 만든 dist/ 를 Cloudflare Pages 와 같은 런타임(wrangler pages dev)으로
 * 띄워 public/_headers 의 CSP 까지 태운다(docs/guides/demo-app.md).
 */
export default defineConfig({
  testDir: './e2e-tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', {open: 'never'}]] : 'list',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  projects: [{name: 'chromium', use: {...devices['Desktop Chrome']}}],
  webServer: {
    command: 'npm run preview',
    url: BASE_URL,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
