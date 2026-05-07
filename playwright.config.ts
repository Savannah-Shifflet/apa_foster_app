import { defineConfig, devices } from '@playwright/test'

/**
 * Playwright runs its own dev server on port 5174 with test env vars injected.
 * This keeps it isolated from the manual dev server (port 5173, real .env.local).
 *
 * Supabase requests are mocked per-test using page.route('** /rest/v1/**').
 * The URL below (localhost:54321) is the default Supabase local port — all REST
 * calls to it are intercepted in tests before they leave the browser.
 */
const TEST_PORT = 5174

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [['html', { outputFolder: 'playwright-report' }], ['list']],

  use: {
    baseURL: `http://localhost:${TEST_PORT}`,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'Mobile Chrome (Pixel 5)',
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'Mobile Safari (iPhone 13)',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'Desktop Chrome',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: {
    // Separate test server on TEST_PORT so the user's dev server (5173) is unaffected.
    command: `npm run dev -- --port ${TEST_PORT}`,
    env: {
      // Point at localhost:54321 (Supabase local default).
      // All REST calls are mocked via page.route() — nothing actually hits port 54321.
      VITE_SUPABASE_URL: 'http://localhost:54321',
      VITE_SUPABASE_ANON_KEY: 'test-anon-key-for-e2e',
    },
    url: `http://localhost:${TEST_PORT}`,
    // reuseExistingServer: false ensures env vars always apply when running tests.
    // Playwright is smart enough to share the server across parallel workers.
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
