import { expect, type Browser, test } from "@playwright/test";
import { chiediIlCodice, database, senzaErroriDiAccessibilita, ultimoCodice } from "./aiuto.ts";

// Via dei Tigli 14 per chi non la vede (sessione 4c; prima era la prova di «Cosa vedi», 1.5): l'ex inquilino legge solo
// dove abitava e fino a quando restano le sue carte; il proprietario di un'altra casa trova «Casa non trovata» con
// l'indirizzo giusto. I vecchi indirizzi di «Cosa vedi» portano alla casa vera.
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

test("Marco, ex inquilino: dove abitava e fino a quando restano contratto e ricevute; della casa niente", async ({ browser }) => {
  const { contesto, page } = await entra(browser, MARCO);
  const abitate = page.getByRole("region", { name: "Case dove abitavi" });
  await expect(abitate.getByRole("listitem")).toHaveText([
    "Via dei Tigli 14, int. 3, BolognaIn affitto fino al 31 dicembre 2023: il tuo contratto e le tue ricevute restano da leggere fino al 31 dicembre 2028.",
  ]);
  await expect(abitate.getByRole("link")).toHaveCount(0);
  // L'affitto di Luca e Anna, in corso, e chi possiede la casa: niente, nemmeno nel codice della pagina.
  expect(await page.content()).not.toMatch(new RegExp(`Luca|Anna|Benassi|Galli|Marta|Paolo|${TIGLI}`));
  await senzaErroriDiAccessibilita(page);
  expect((await page.goto(`/casa/${TIGLI}`))?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();
  await contesto.close();
});

test("Giorgio, proprietario di un'altra casa: Via dei Tigli 14 è «non trovata», come una casa che non c'è", async ({ browser }) => {
  const { contesto, page } = await entra(browser, GIORGIO);
  const risposta = await page.goto(`/casa/${TIGLI}`);
  expect(risposta?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();
  await senzaErroriDiAccessibilita(page);
  const altra = await page.goto("/casa/00000000-0000-4000-8000-00000000ffff");
  expect(altra?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();
  // «Cosa vedi» non c'è più (scelta F): chi l'aveva salvata trova la casa, e quella di altri resta non trovata.
  expect((await page.goto(`/cosa-vedi/${TIGLI}`))?.status()).toBe(404);
  await expect(page).toHaveURL(new RegExp(`/casa/${TIGLI}$`));
  await page.goto("/cosa-vedi");
  await expect(page).toHaveURL(/\/casa$/);
  await contesto.close();
});
