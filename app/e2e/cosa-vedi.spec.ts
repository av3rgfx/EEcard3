import { expect, type Browser, test } from "@playwright/test";
import { chiediIlCodice, database, senzaErroriDiAccessibilita, ultimoCodice } from "./aiuto.ts";

// «Cosa vedi» (provvisoria, 1.5) nel browser, su Via dei Tigli 14: l'ex inquilino legge il suo contratto in sola
// lettura e della casa non vede altro; il proprietario di un'altra casa trova «Casa non trovata» con l'indirizzo giusto.
const MARCO = "marco.rinaldi@esempio.it";
const GIORGIO = "giorgio.valli@esempio.it";
const TIGLI = "00000000-0000-4000-8000-000000000101";

test.describe.configure({ mode: "serial" });

test.beforeAll(async () => {
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste; delete from sms_del_giorno"));
});

async function entra(browser: Browser, email: string) {
  const contesto = await browser.newContext({ baseURL: "http://localhost:3100" });
  const page = await contesto.newPage();
  const posta = await contesto.newPage();
  await page.goto("/entra");
  await chiediIlCodice(page, email);
  await page.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, email));
  await page.getByRole("button", { name: "Entra" }).click();
  await expect(page).toHaveURL(/\/casa$/);
  return { contesto, page };
}

test("Marco, ex inquilino: il suo contratto e le ricevute in sola lettura, della casa niente", async ({ browser }) => {
  const { contesto, page } = await entra(browser, MARCO);
  await page.getByRole("link", { name: "Cosa vedi in Connetto" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cosa vedi" })).toBeVisible();
  await expect(page.getByText(/^In affitto fino al 31 dicembre 2023: .* fino al 31 dicembre 2028$/)).toBeVisible();
  await senzaErroriDiAccessibilita(page);
  await page.getByRole("link", { name: /Via dei Tigli 14/ }).click();
  const casa = page.getByRole("region", { name: "La casa" });
  // Le voci della casa e dell'incarico di §10.7: 7 dal 20/12/2026, con regolamento e recapito dell'amministratore.
  await expect(casa.getByRole("definition")).toHaveText(Array(7).fill("No"));
  const affitto = page.getByRole("region", { name: /^Affitto dal 1 febbraio 2019 al 31 dicembre 2023$/ });
  await expect(affitto.getByText("Il tuo contratto, in sola lettura fino al 31 dicembre 2028")).toBeVisible();
  await expect(affitto.getByText("Le tue ricevute, in sola lettura fino al 31 dicembre 2028")).toBeVisible();
  // L'affitto di Luca e Anna, in corso, non c'è nemmeno con le date.
  await expect(page.getByRole("region", { name: /^Affitto dal 1 febbraio 2024/ })).toHaveCount(0);
  await senzaErroriDiAccessibilita(page);
  await contesto.close();
});

test("Giorgio, proprietario di un'altra casa: Via dei Tigli 14 è «non trovata», come una casa che non c'è", async ({ browser }) => {
  const { contesto, page } = await entra(browser, GIORGIO);
  const risposta = await page.goto(`/cosa-vedi/${TIGLI}`);
  expect(risposta?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();
  await senzaErroriDiAccessibilita(page);
  const altra = await page.goto("/cosa-vedi/00000000-0000-4000-8000-00000000ffff");
  expect(altra?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();
  await contesto.close();
});
