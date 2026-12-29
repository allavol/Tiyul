import { defineConfig, devices } from '@playwright/test';

/**
 * Dedicated Upon-Request Pre-Launch Playwright Config
 * Runs against production build (`vite preview`) on port 4173 with --workers=1 for Windows memory safety.
 * Isolated from regular `tests/*.spec.js` so day-to-day CI stays fast.
 */
export default defineConfig({
  testDir: './prelaunch',
  testMatch: '**/*.spec.js',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: true,
    timeout: 60000,
  },
});
