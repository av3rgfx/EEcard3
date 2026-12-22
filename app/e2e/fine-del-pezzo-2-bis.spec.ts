import { expect, type Locator, type Page, test } from "@playwright/test";
import { chiediIlCodice, database, saraEntra, ultimoCodice } from "./aiuto.ts";
import { PRIMO } from "./giorni.ts";

// Difetti trovati nei controlli di fine pezzo 2-bis (sessione 2-bis d, 21/12/2026): tastiera sotto gli 860 px, dati
// limite e fuoco nel cambio del rappresentante. Ognuna di queste prove è stata vista rossa prima della correzione.
// Dati inventati, creati e tolti dalla prova senza toccare Via dei Tigli 14: una società con la ragione sociale di 120
// lettere senza spazi (il massimo del modulo), proprietaria di una casa attiva e inquilina di una casa in preparazione,
// rappresentata da Ottavia Lunghi, che ha un account. La partita IVA ha il codice d'ufficio «500», che non esiste.
const AGENZIA = "00000000-0000-4000-8000-000000000001";
const SOCIETA = "ImmobiliareGliciniGestioni".repeat(5).slice(0, 120);
const PIVA = "02222225001";
const ID_SOCIETA = "00000000-0000-4000-8000-00000002bd01";
const CASA_ATTIVA = "00000000-0000-4000-8000-00000002bd11";
const CASA_DA_ATTIVARE = "00000000-0000-4000-8000-00000002bd12";
const LOCAZIONE = "00000000-0000-4000-8000-00000002bd21";
const RAPPRESENTANZA = "00000000-0000-4000-8000-00000002bd31";
const OTTAVIA = { id: "00000000-0000-4000-8000-00000002bd41", email: "ottavia.lunghi@esempio.it" };

async function togliLaSocieta() {
  await database(async (db) => {
    const case_ = [CASA_ATTIVA, CASA_DA_ATTIVARE];
    await db.query("begin");
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query("alter table rappresentante disable trigger rappresentanza_conservata");
    await db.query("delete from fatto where societa_id = $1 or persona_id = $2 or casa_id = any($3::uuid[]) or locazione_id = $4", [
      ID_SOCIETA,
      OTTAVIA.id,
      case_,
      LOCAZIONE,
    ]);
    await db.query("delete from rappresentante where societa_id = $1", [ID_SOCIETA]);
    await db.query("alter table rappresentante enable trigger rappresentanza_conservata");
    await db.query("alter table fatto enable trigger quaderno_fisso");
    await db.query("commit");
    await db.query("delete from inquilino where locazione_id = $1", [LOCAZIONE]);
    await db.query("delete from locazione where id = $1", [LOCAZIONE]);
    await db.query("delete from proprieta where casa_id = any($1::uuid[])", [case_]);
    await db.query("delete from casa where id = any($1::uuid[])", [case_]);
    await db.query("delete from societa where id = $1", [ID_SOCIETA]);
    await db.query("delete from account where persona_id = $1", [OTTAVIA.id]);
    await db.query("delete from persona where id = $1", [OTTAVIA.id]);
    await db.query(
      "delete from sms_del_giorno; delete from limite_richieste; delete from limite_di_accesso; update account_di_lavoro set aperti_di_recente = null",
    );
  });
}

test.beforeAll(async () => {
  await togliLaSocieta();
  await database(async (db) => {
    await db.query("begin");
    await db.query(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
       values ($1, $2, $3, $4, 'Via Riva di Reno', '40', 'Bologna')`,
      [ID_SOCIETA, AGENZIA, SOCIETA, PIVA],
    );
    await db.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Ottavia', 'Lunghi')", [OTTAVIA.id, AGENZIA]);
    await db.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [OTTAVIA.id, OTTAVIA.email]);
    await db.query(
      `insert into casa (id, agenzia_id, via, civico, comune, attiva_dal) values
         ($1, $3, 'Via del Limite', '1', 'Bologna', '2020-06-01'), ($2, $3, 'Via del Limite', '3', 'Bologna', null)`,
      [CASA_ATTIVA, CASA_DA_ATTIVARE, AGENZIA],
    );
    await db.query(
      `insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, '2026-02-01', 'societa')`,
      [CASA_ATTIVA, ID_SOCIETA, AGENZIA],
    );
    await db.query("insert into locazione (id, casa_id, agenzia_id, dal) values ($1, $2, $3, $4)", [LOCAZIONE, CASA_DA_ATTIVARE, AGENZIA, PRIMO]);
    await db.query("insert into inquilino (locazione_id, societa_id, agenzia_id, dal) values ($1, $2, $3, $4)", [
      LOCAZIONE,
      ID_SOCIETA,
      AGENZIA,
      PRIMO,
    ]);
    await db.query(
      `insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, documento, documento_del)
       values ($1, $2, $3, $4, '2026-03-01', 'visura-camerale', '2026-03-01')`,
      [RAPPRESENTANZA, ID_SOCIETA, OTTAVIA.id, AGENZIA],
    );
    await db.query("commit");
  });
});

test.afterAll(togliLaSocieta);

test.use({ baseURL: "http://localhost:3100" });

// La pagina non scorre di lato e il foglio aperto non esce dal suo bordo.
async function nonEsceDiLato(pagina: Page, foglio?: Locator) {
  const larghezza = pagina.viewportSize()?.width ?? 0;
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(larghezza);
  if (foglio) expect(await foglio.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
}

// Un elemento resta dentro il suo contenitore (a 1440 px la pagina non scorre, ma il nome invadeva la colonna accanto).
async function staDentro(elemento: Locator, contenitore: Locator) {
  const [dentro, fuori] = await Promise.all([elemento.boundingBox(), contenitore.boundingBox()]);
  expect((dentro?.x ?? 0) + (dentro?.width ?? 0)).toBeLessThanOrEqual((fuori?.x ?? 0) + (fuori?.width ?? 0) + 0.5);
}

// Revisione delle larghezze con la sola tastiera: sotto gli 860 px il fuoco sulla ricerca apriva «Aperti di recente» a
// tutto schermo, che nasconde la pagina; il Tab dopo la ricerca andava alle schede in basso e i comandi della pagina
// (Modifica, Cambia rappresentante…) non si raggiungevano mai andando avanti.
test("sotto gli 860 px, con la sola tastiera, il Tab dopo la ricerca entra nella pagina", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(`/lavoro/societa/${ID_SOCIETA}`);
  const ricerca = page.getByRole("searchbox", { name: "Trova cliente o casa" });
  for (let n = 0; n < 8 && !(await ricerca.evaluate((campo) => campo === document.activeElement)); n += 1) await page.keyboard.press("Tab");
  await expect(ricerca).toBeFocused();
  await expect(page.getByRole("main")).toBeVisible();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.querySelector("main")?.contains(document.activeElement))).toBe(true);
  // Toccandola, o scrivendo, «Aperti di recente» si apre come prima.
  await ricerca.click();
  await expect(page.getByRole("region", { name: "Aperti di recente" })).toBeVisible();

  // Sul computer resta com'era: col fuoco si apre, e la pagina resta sotto.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/lavoro/societa/${ID_SOCIETA}`);
  await ricerca.focus();
  await expect(page.getByRole("region", { name: "Aperti di recente" })).toBeVisible();
  await expect(page.getByRole("main")).toBeVisible();
});

// Dati limite (break-ui): una ragione sociale di 120 lettere senza spazi non andava a capo nella scheda della casa,
// nel titolo dei fogli, nella locazione, in «… è già in Connetto», nella pagina della persona e nella casa di chi la rappresenta.
for (const larghezza of [360, 1440]) {
  test(`a ${String(larghezza)} px una ragione sociale lunga senza spazi va a capo nelle pagine di lavoro`, async ({ page, context }) => {
    await saraEntra(page, context);
    await page.setViewportSize({ width: larghezza, height: 900 });

    await page.goto(`/lavoro/case/${CASA_ATTIVA}`);
    const proprietaria = page.getByRole("link", { name: SOCIETA });
    await expect(proprietaria).toBeVisible();
    await nonEsceDiLato(page);
    await staDentro(proprietaria, page.getByRole("listitem").filter({ has: proprietaria }));

    await page.goto(`/lavoro/case/${CASA_DA_ATTIVARE}`);
    await expect(page.getByRole("link", { name: SOCIETA })).toBeVisible();
    await nonEsceDiLato(page);
    await page.goto(`/lavoro/case/${CASA_DA_ATTIVARE}?foglio=locazione`);
    const locazione = page.getByRole("dialog");
    await expect(locazione.getByLabel(`Ingresso di ${SOCIETA}`)).toBeVisible();
    await nonEsceDiLato(page, locazione);

    await page.goto(`/lavoro/case/${CASA_DA_ATTIVARE}?foglio=proprietario`);
    const proprietario = page.getByRole("dialog", { name: "Aggiungi un proprietario" });
    await proprietario.getByText("Aggiungi una società nuova").click();
    await proprietario.getByLabel("Ragione sociale").fill("Glicini");
    await proprietario.getByLabel("Partita IVA").fill(PIVA);
    await proprietario.getByRole("button", { name: "Aggiungi la società" }).click();
    await expect(proprietario.getByRole("alert")).toHaveText(`${SOCIETA} è già in Connetto, con la partita IVA ${PIVA}.`);
    await nonEsceDiLato(page, proprietario);

    await page.goto(`/lavoro/societa/${ID_SOCIETA}?foglio=modifica`);
    const modifica = page.getByRole("dialog");
    await expect(modifica.getByRole("heading", { level: 2 })).toContainText(SOCIETA);
    await nonEsceDiLato(page, modifica);

    await page.goto(`/lavoro/persone/${OTTAVIA.id}`);
    await expect(page.getByRole("heading", { level: 1, name: "Ottavia Lunghi" })).toBeVisible();
    await nonEsceDiLato(page);
  });
}

test("al telefono una ragione sociale lunga senza spazi va a capo nella casa del rappresentante", async ({ browser }) => {
  const contesto = await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 360, height: 780 } });
  const pagina = await contesto.newPage();
  const posta = await contesto.newPage();
  await pagina.goto("/entra");
  await chiediIlCodice(pagina, OTTAVIA.email);
  await pagina.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, OTTAVIA.email));
  await pagina.getByRole("button", { name: "Entra" }).click();
  await expect(pagina).toHaveURL(/\/casa$/);
  await expect(pagina.getByRole("region", { name: SOCIETA })).toContainText("La rappresenti tu: vedi i suoi dati.");
  await nonEsceDiLato(pagina);
  await pagina.goto(`/casa/${CASA_ATTIVA}`);
  await expect(pagina.getByRole("main").getByText("Via del Limite 1, Bologna", { exact: true })).toBeVisible();
  await expect(pagina.getByText(`per ${SOCIETA}`, { exact: true })).toBeVisible();
  await nonEsceDiLato(pagina);
  await contesto.close();
});

// Revisione delle larghezze: dopo «Scegli un'altra persona» il fuoco finiva sul corpo della pagina, e il Tab ripartiva
// dall'inizio del foglio.
test("nel cambio del rappresentante, «Scegli un'altra persona» riporta il fuoco nella ricerca", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.goto(`/lavoro/societa/${ID_SOCIETA}?foglio=rappresentante`);
  const foglio = page.getByRole("dialog");
  const cerca = foglio.getByLabel("Chi la rappresenta: cerca fra le persone dell'agenzia");
  await cerca.fill("valli");
  await foglio.getByRole("button", { name: "Scegli Giorgio Valli" }).click();
  await expect(foglio.getByLabel("Da che giorno la rappresenta")).toBeFocused();
  await foglio.getByRole("link", { name: "Scegli un'altra persona" }).focus();
  await page.keyboard.press("Enter");
  await expect(cerca).toBeFocused();
});
