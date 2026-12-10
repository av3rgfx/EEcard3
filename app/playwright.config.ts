import { defineConfig, devices } from "@playwright/test";
import { AMBIENTE_DELLA_PROVA } from "./prova/ambiente-app.ts";

const porta = 3100;

// Prove nel browser sull'app costruita come in produzione, ma nella costruzione di prova (build-prova/), che ha la
// pagina dei codici; i messaggi arrivano al finto servizio. DATABASE_URL verso eecard_prova, dal comando unico.
// PW_CHROMIUM_PATH serve solo dove il browser è già installato a parte (sessione cloud).
export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Le storie condividono le persone di Via dei Tigli 14 (Sara entra nelle storie 1, 2 e 3): una alla volta.
  workers: 1,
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
    command: "npm run --silent build:prova && react-router-serve ./build-prova/server/index.js",
    url: `http://127.0.0.1:${String(porta)}`,
    // Le passkey vogliono un nome per l'app, non 127.0.0.1: la storia 2 la apre come localhost.
    env: { PORT: String(porta), HOST: "127.0.0.1", ...AMBIENTE_DELLA_PROVA, CONNETTO_INDIRIZZO: `http://localhost:${String(porta)}` },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
