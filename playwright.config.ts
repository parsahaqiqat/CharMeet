import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: process.env.CHARMEET_TEST_ORIGIN ?? 'http://localhost:8787',
    launchOptions: {
      executablePath: process.env.CHARMEET_TEST_BROWSER,
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
    },
  },
})
