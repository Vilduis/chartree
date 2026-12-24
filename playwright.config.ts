import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "pruebas/navegador",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
