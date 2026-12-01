import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: 0,
  timeout: 30000,
  use: {
    baseURL: 'http://127.0.0.1:54928',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  webServer: { command: "python3 -m http.server 54928 --bind 127.0.0.1", url: "http://127.0.0.1:54928" },
  workers: 2,
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium' },
    },
  ],
});
