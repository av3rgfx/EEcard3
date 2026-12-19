import { expect, type Page, test } from "@playwright/test";
import { apriLaPersona, chiediIlCodice, database, saraEntra, ultimoCodice } from "./aiuto.ts";

// Difetti trovati nei controlli di fine pezzo delle fondamenta (13/12/2026): misure dello schermo con il testo al 200%,
// tastiera nei fogli, prova piccola con i clienti simulati. Ognuna di queste prove è stata vista rossa prima della
// correzione. Dati inventati di Via dei Tigli 14.
const MARCO = "marco.rinaldi@esempio.it";

// Le passkey di Sara vogliono un nome per l'app, non 127.0.0.1 (come nella storia 2).
test.use({ baseURL: "http://localhost:3100" });

test.beforeAll(async () => {
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste; delete from sms_del_giorno"));
});

// Il testo al 200%, come chi lo ingrandisce nelle impostazioni del telefono (DESIGN.md, «Dati limite e accessibilità»).
async function testoAl200(pagina: Page) {
  await pagina.addStyleTag({ content: "html { font-size: 200% !important; }" });
}

// Dal 18/12/2026 l'indirizzo base porta dritto all'entrata, senza la pagina provvisoria (e2e/decisioni-della-1-6.spec.ts).
test("la pagina iniziale porta all'entrata", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/entra$/);
});

test("una pagina che non c'è ha il suo titolo nella scheda del browser", async ({ page }) => {
  const risposta = await page.goto("/non-esiste");
  expect(risposta?.status()).toBe(404);
  await expect(page).toHaveTitle("Pagina non trovata · Connetto");
});

test("le pagine provvisorie non parlano di «pezzi» della costruzione", async ({ browser, page }) => {
  const contesto = await browser.newContext({ baseURL: "http://localhost:3100" });
  const cliente = await contesto.newPage();
  const posta = await contesto.newPage();
  await cliente.goto("/entra");
  await chiediIlCodice(cliente, MARCO);
  await cliente.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, MARCO));
  await cliente.getByRole("button", { name: "Entra" }).click();
  await expect(cliente).toHaveURL(/\/casa$/);
  await expect(cliente.locator("main")).not.toContainText(/pezz/i);
  await contesto.close();

  await saraEntra(page, page.context());
  await expect(page.locator("main")).not.toContainText(/pezz/i);
});

test("al telefono con il testo al 200% il cellulare nella pagina della persona resta su una riga", async ({ page }) => {
  await saraEntra(page, page.context());
  await page.setViewportSize({ width: 360, height: 740 });
  await apriLaPersona(page, "Luca", "Luca Benassi");
  await testoAl200(page);
  const numero = page.getByText("349 555 0103", { exact: true });
  const altezza = (await numero.boundingBox())?.height ?? 0;
  const riga = await numero.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  expect(altezza).toBeLessThan(riga * 1.5);
});

test("Esc e «Annulla» chiudono il foglio e riportano il fuoco dove era", async ({ page }) => {
  await saraEntra(page, page.context());
  await apriLaPersona(page, "Luca", "Luca Benassi");
  const cambia = page.getByRole("link", { name: "Cambia il cellulare" });
  await cambia.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(cambia).toBeFocused();

  const ferma = page.getByRole("link", { name: "Ferma l'accesso" });
  await ferma.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: "Annulla" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(ferma).toBeFocused();
});

test("sul computer i tre pulsanti del foglio «Riaprire» stanno dentro il foglio", async ({ page }) => {
  await saraEntra(page, page.context());
  await page.setViewportSize({ width: 1440, height: 900 });
  await apriLaPersona(page, "Paolo", "Paolo Gentile");
  await page.getByRole("link", { name: "Ferma l'accesso" }).click();
  await page.getByRole("radio", { name: /persi o rubati/ }).check();
  await page.getByRole("dialog").getByRole("button", { name: "Ferma l'accesso" }).click();
  await expect(page.getByText("Accesso fermato").first()).toBeVisible();

  await page.getByRole("link", { name: "Riapri l'accesso" }).click();
  const foglio = page.getByRole("dialog");
  await expect(foglio).toBeVisible();
  const fuori = await foglio.evaluate((finestra) => {
    const bordo = finestra.getBoundingClientRect();
    const margine = parseFloat(getComputedStyle(finestra).paddingLeft);
    return [...finestra.querySelectorAll("a, button")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < bordo.left + margine - 1 || r.right > bordo.right - margine + 1;
      })
      .map((el) => el.textContent);
  });
  expect(fuori).toEqual([]);

  // Si rimette Paolo com'era, per le altre prove.
  await foglio.getByRole("button", { name: "L'ha ritrovato: riapri" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
});
