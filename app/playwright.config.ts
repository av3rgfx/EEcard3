import { defineConfig, devices } from "@playwright/test";

const porta = 3100;

// Prove nel browser sull'app costruita (npm run build prima), come in produzione.
// PW_CHROMIUM_PATH serve solo dove il browser è già installato a parte (sessione cloud).
export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${String(porta)}`, trace: "off" },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH },
      },
    },
  ],
  webServer: {
    command: "npm run start",
    url: `http://127.0.0.1:${String(porta)}`,
    env: { PORT: String(porta), HOST: "127.0.0.1" },
    reuseExistingServer: false,
  },
});
