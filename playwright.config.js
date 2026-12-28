import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 120000,
  fullyParallel: false,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: "http://127.0.0.1:8080", trace: "retain-on-failure" },
  webServer: {
    // GitHub's Intel Macs take half a minute to start it, hence the time limit.
    command: "python3 tests/browser/server.py 8080",
    url: "http://127.0.0.1:8080",
    timeout: 180000,
    reuseExistingServer: false,
  },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
    {
      name: "iphone-webkit",
      use: {
        browserName: "webkit",
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
        viewport: { width: 390, height: 844 },
      },
    },
  ],
});
