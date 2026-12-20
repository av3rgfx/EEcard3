import { expect, test } from "@playwright/test";
import { database, saraEntra } from "./aiuto.ts";

// Difetti trovati nei controlli di fine pezzo 2 (sessione 2d, 20/12/2026): misure dello schermo con il testo al 200% e
// dati limite. Ognuna di queste prove è stata vista rossa prima della correzione. Dati inventati: la casa da attivare
// la crea la prova e la toglie alla fine, senza toccare Via dei Tigli 14.
const AGENZIA = "00000000-0000-4000-8000-000000000001";
const MARTA = "00000000-0000-4000-8000-000000000301";
const CASA = "00000000-0000-4000-8000-00000000d2d1";
// Undici omonimi inventati, senza case: più di quelli che la ricerca (10) e il foglio «È la stessa persona?» (5) mostrano.
const OMONIMI = Array.from({ length: 11 }, (_, n) => `00000000-0000-4000-8000-0000000d2e${String(n + 1).padStart(2, "0")}`);

test.use({ baseURL: "http://localhost:3100" });

async function togliLaCasa() {
  await database(async (db) => {
    await db.query("delete from proprieta where casa_id = $1", [CASA]);
    await db.query("delete from casa where id = $1", [CASA]);
    await db.query("delete from persona where id = any($1::uuid[])", [OMONIMI]);
  });
}

test.beforeAll(async () => {
  await togliLaCasa();
  await database(async (db) => {
    await db.query("insert into casa (id, agenzia_id, via, civico, interno, comune) values ($1, $2, 'Via delle Verifiche', '7', '1', 'Bologna')", [
      CASA,
      AGENZIA,
    ]);
    await db.query("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, current_date)", [CASA, MARTA, AGENZIA]);
    await db.query("insert into persona (id, agenzia_id, nome, cognome) select unnest($1::uuid[]), $2, 'Ottavio', 'Zanichelli'", [OMONIMI, AGENZIA]);
  });
});

test.afterAll(togliLaCasa);

test("al telefono con il testo al 200% il riquadro di una casa da attivare non fa scorrere la pagina di lato", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(`/lavoro/case/${CASA}`);
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await expect(page.getByText("I clienti la vedono dall'attivazione.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

// Dati limite (break-ui): con più omonimi di quelli mostrati, i conteggi dicevano «10 persone» e «ci sono già 5 persone»
// anche quando erano di più; con il foglio, la persona giusta poteva restare fuori e nascere un doppione.
test("con più persone di quelle mostrate i conteggi dicono «più di»", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.getByRole("searchbox", { name: "Trova cliente o casa" }).fill("zanichelli");
  await expect(page.getByRole("region", { name: "Risultati della ricerca" }).getByRole("status")).toHaveText("Più di 10 persone");

  await page.goto(`/lavoro/case/${CASA}?foglio=proprietario`);
  const foglio = page.getByRole("dialog", { name: "Aggiungi un proprietario" });
  await foglio.getByLabel("Cerca fra le persone e le società dell'agenzia").fill("zanichelli");
  await expect(foglio.getByRole("status")).toHaveText("Più di 10 persone trovate");

  await foglio.getByLabel("Cerca fra le persone e le società dell'agenzia").fill("");
  await foglio.getByText("Non c'è? Aggiungi una persona nuova").click();
  await foglio.getByLabel("Nome", { exact: true }).fill("Ottavio");
  await foglio.getByLabel("Cognome", { exact: true }).fill("Zanichelli");
  await foglio.getByRole("button", { name: "Aggiungi", exact: true }).click();
  await expect(foglio.getByRole("alert")).toHaveText("In Connetto ci sono già più di 5 persone con questo nome. Qui le prime 5: è una di loro?");
  await expect(foglio.getByRole("button", { name: "Sì, usa Ottavio Zanichelli" })).toHaveCount(5);
  await expect(foglio.getByText("Se non è fra queste, annulla e cercala scrivendo anche l'indirizzo.")).toBeVisible();
});

// Sara simulata con la sola tastiera: sul computer servivano 8 Tab (marchio, schede, «Esci», ricerca) per arrivare al
// contenuto di ogni pagina, senza un modo per saltarli (WCAG 2.4.1).
test("con la sola tastiera il primo Tab offre «Vai al contenuto», che porta il fuoco nella pagina", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/lavoro/case/${CASA}`);
  await page.keyboard.press("Tab");
  const salta = page.getByRole("link", { name: "Vai al contenuto" });
  await expect(salta).toBeFocused();
  await expect(salta).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.querySelector("main")?.contains(document.activeElement))).toBe(true);
});

// Sara simulata: «Mese in cui si paga», sotto il rimborso dell'assicurazione, sembrava il mese del canone.
test("nella locazione il mese del rimborso dell'assicurazione dice di che cosa è", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.goto(`/lavoro/case/${CASA}?foglio=locazione`);
  await expect(page.getByRole("dialog").getByLabel("Mese del rimborso dell'assicurazione")).toBeVisible();
});
