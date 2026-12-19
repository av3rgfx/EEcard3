import { expect, test } from "@playwright/test";
import { apriLaPersona, chiediIlCodice, database, saraEntra, ultimoCodice } from "./aiuto.ts";

// Le decisioni dell'utente della sessione 1.6 sui punti rimasti dalle fondamenta (DESIGN.md, «Pulsanti nei fogli»,
// «Stati comuni», «Indirizzo base di Connetto»). Ognuna di queste prove è stata vista rossa prima del cambio.
// Dati inventati di Via dei Tigli 14.
const LUCA = "luca.benassi@esempio.it";

// Le passkey di Sara vogliono un nome per l'app, non 127.0.0.1 (come nella storia 2).
test.use({ baseURL: "http://localhost:3100" });

test.beforeAll(async () => {
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste; delete from sms_del_giorno"));
});

test("sul computer il principale del foglio sta a sinistra, ed è anche il primo con Tab", async ({ page }) => {
  await saraEntra(page, page.context());
  await page.setViewportSize({ width: 1440, height: 900 });
  await apriLaPersona(page, "Luca", "Luca Benassi");
  await page.getByRole("link", { name: "Ferma l'accesso" }).click();
  const foglio = page.getByRole("dialog");
  const principale = foglio.getByRole("button", { name: "Ferma l'accesso" });
  const annulla = foglio.getByRole("button", { name: "Annulla" });
  const [a, b] = [await principale.boundingBox(), await annulla.boundingBox()];
  expect(a && b && a.x < b.x).toBe(true);
  // Stessa fila, e lo stesso ordine per la tastiera e per il lettore dello schermo.
  expect(a && b && Math.abs(a.y - b.y) < 2).toBe(true);
  const primaNellaPagina = await principale.evaluate(
    (p, altro) => Boolean(altro && p.compareDocumentPosition(altro) & Node.DOCUMENT_POSITION_FOLLOWING),
    await annulla.elementHandle(),
  );
  expect(primaNellaPagina).toBe(true);
});

test("una pagina che non c'è dice che non c'è, o non è fra quelle che puoi aprire", async ({ page }) => {
  await page.goto("/non-esiste");
  await expect(page.getByText("Questa pagina non c'è, o non è fra quelle che puoi aprire. Riparti dalla pagina iniziale.")).toBeVisible();
});

test("l'indirizzo base porta chi non è entrato all'entrata dei clienti, senza pagine in mezzo", async ({ page }) => {
  const risposta = await page.goto("/");
  await expect(page).toHaveURL(/\/entra$/);
  expect(risposta?.request().redirectedFrom()?.url()).toMatch(/:3100\/$/);
});

test("l'indirizzo base porta Luca, già entrato, alla sua casa", async ({ browser }) => {
  const contesto = await browser.newContext({ baseURL: "http://localhost:3100" });
  const luca = await contesto.newPage();
  const posta = await contesto.newPage();
  await luca.goto("/entra");
  await chiediIlCodice(luca, LUCA);
  await luca.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, LUCA));
  await luca.getByRole("button", { name: "Entra" }).click();
  await expect(luca).toHaveURL(/\/casa$/);
  await luca.goto("/");
  await expect(luca).toHaveURL(/\/casa$/);
  await contesto.close();
});

test("l'indirizzo base porta Sara, nello spazio di lavoro, a «Oggi»", async ({ page }) => {
  await saraEntra(page, page.context());
  await page.goto("/");
  await expect(page).toHaveURL(/\/lavoro$/);
  await expect(page.getByRole("heading", { level: 1, name: "Oggi" })).toBeVisible();
});
