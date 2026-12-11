import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against a production build:
 *   npm run build && npm run test:e2e
 * Set PLAYWRIGHT_CHROME_PATH to use a system Chrome instead of Playwright's bundled Chromium.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
/** Point at a deployment instead of a local server (e.g. for the live Apple checks). */
const EXTERNAL = process.env.E2E_BASE_URL;
const chromePath = process.env.PLAYWRIGHT_CHROME_PATH;
const launchOptions = {
  ...(chromePath ? { executablePath: chromePath } : {}),
  args: ["--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
};

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: EXTERNAL ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    launchOptions,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, launchOptions } },
    { name: "tablet", use: { ...devices["Desktop Chrome"], viewport: { width: 834, height: 1112 }, hasTouch: true, launchOptions } },
    { name: "mobile", use: { ...devices["Pixel 7"], launchOptions } },
  ],
  webServer: EXTERNAL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: true,
        timeout: 60_000,
      },
});
