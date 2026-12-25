import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 3,
  use: {
    actionTimeout: 8_000,
    baseURL: 'http://localhost:4173',
    viewport: { width: 1280, height: 800 },
    // Set CHROMIUM_PATH to use an already installed browser.
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  webServer: { command: 'npm run build && npm run preview -- --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
});
