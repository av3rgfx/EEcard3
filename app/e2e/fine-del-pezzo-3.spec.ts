import { expect, type Page, test } from "@playwright/test";
import { database, guarda, saraEntra, scriviLaRegola, senzaErroriDiAccessibilita, togliAdesioniEInformative, togliGliIncarichi, ultimoCodice } from "./aiuto.ts";

// Difetti trovati nei controlli di fine pezzo 3 (sessione 3d, 21/12/2026) con il giro delle larghezze e i dati limite.
// Ognuna di queste prove è stata vista rossa prima della correzione. Dati inventati, creati e tolti dalla prova senza
// toccare Via dei Tigli 14: Via del Limite 9, non ancora attiva, di una società con la ragione sociale di 120 lettere
// senza spazi, rappresentata da Ottone Lunghi; Tecla Lunghi è in affitto dal 1° giugno 2026. Ogni prova riparte da
// lì e fa da sé i passi che le servono (dati dell'incarico, firme).
const AGENZIA = "00000000-0000-4000-8000-000000000001";
const SOCIETA = "ImmobiliareDelleTorriLunghe".repeat(5).slice(0, 120);
const PIVA = "04444445003";
const ID_SOCIETA = "00000000-0000-4000-8000-00000003fd01";
const CASA = "00000000-0000-4000-8000-00000003fd11";
const LOCAZIONE = "00000000-0000-4000-8000-00000003fd21";
const OTTONE = "00000000-0000-4000-8000-00000003fd41";
const TECLA = "00000000-0000-4000-8000-00000003fd42";
const LA_CASA = "Via del Limite 9";
// Un'email lunga senza punti né trattini prima della chiocciola: non ha dove andare a capo.
const EMAIL_LUNGA = "ottonelunghissimodiprovaperleconfermedellefinestrestrette@esempioposta.it";

async function togliLaProva() {
  await database(async (db) => {
    const persone = `select id from persona where id in ('${OTTONE}', '${TECLA}')`;
    const societa = `select id from societa where id = '${ID_SOCIETA}'`;
    await togliGliIncarichi(db, `select '${CASA}'::uuid`);
    await db.query("begin");
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query("alter table rappresentante disable trigger rappresentanza_conservata");
    await db.query("delete from fatto where casa_id = $1 or societa_id = $2 or persona_id = any($3::uuid[]) or locazione_id = $4", [
      CASA,
      ID_SOCIETA,
      [OTTONE, TECLA],
      LOCAZIONE,
    ]);
    await togliAdesioniEInformative(db, persone, societa);
    await db.query("delete from rappresentante where societa_id = $1", [ID_SOCIETA]);
    await db.query("alter table rappresentante enable trigger rappresentanza_conservata");
    await db.query("alter table fatto enable trigger quaderno_fisso");
    await db.query("commit");
    await db.query("delete from inquilino where locazione_id = $1", [LOCAZIONE]);
    await db.query("delete from locazione where id = $1", [LOCAZIONE]);
    await db.query("delete from proprieta where casa_id = $1", [CASA]);
    await db.query("delete from casa where id = $1", [CASA]);
    await db.query("delete from societa where id = $1", [ID_SOCIETA]);
    await db.query("delete from creazione_di_account where persona_id = any($1::uuid[])", [[OTTONE, TECLA]]);
    await db.query("delete from account where persona_id = any($1::uuid[])", [[OTTONE, TECLA]]);
    await db.query("delete from persona where id = any($1::uuid[])", [[OTTONE, TECLA]]);
    await db.query(
      "delete from sms_del_giorno; delete from limite_richieste; delete from limite_di_accesso; update account_di_lavoro set aperti_di_recente = null",
    );
  });
}

test.beforeEach(async () => {
  await togliLaProva();
  await database(async (db) => {
    await db.query("begin");
    await db.query(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
       values ($1, $2, $3, $4, 'Via Riva di Reno', '40', 'Bologna')`,
      [ID_SOCIETA, AGENZIA, SOCIETA, PIVA],
    );
    await db.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $3, 'Ottone', 'Lunghi'), ($2, $3, 'Tecla', 'Lunghi')", [
      OTTONE,
      TECLA,
      AGENZIA,
    ]);
    await db.query("insert into casa (id, agenzia_id, via, civico, comune) values ($1, $2, 'Via del Limite', '9', 'Bologna')", [CASA, AGENZIA]);
    await db.query("insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, '2026-03-01', 'societa')", [
      CASA,
      ID_SOCIETA,
      AGENZIA,
    ]);
    await db.query("insert into locazione (id, casa_id, agenzia_id, dal) values ($1, $2, $3, '2026-06-01')", [LOCAZIONE, CASA, AGENZIA]);
    await db.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2026-06-01')", [LOCAZIONE, TECLA, AGENZIA]);
    await db.query(
      `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del)
       values ($1, $2, $3, '2026-03-01', 'visura-camerale', '2026-03-01')`,
      [ID_SOCIETA, OTTONE, AGENZIA],
    );
    await db.query("commit");
  });
});

test.afterAll(togliLaProva);

test.use({ baseURL: "http://localhost:3100" });

// La pagina non scorre di lato.
async function nonEsceDiLato(pagina: Page) {
  const larghezza = pagina.viewportSize()?.width ?? 0;
  expect(await pagina.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(larghezza);
}

const daChiudere = (pagina: Page) => pagina.getByRole("region", { name: `Da chiudere con Ottone Lunghi per ${LA_CASA}` });

// I dati dell'incarico, con il bonifico sul conto di ƎE; «termine» sbagliato se lo chiede la prova.
async function scriviIDati(pagina: Page, termine = "10") {
  await pagina.goto(`/lavoro/persone/${OTTONE}`);
  const dati = daChiudere(pagina).getByRole("form", { name: `Dati dell'incarico per ${LA_CASA}` });
  await dati.getByRole("group", { name: "Dove paga l'inquilino" }).getByLabel("Con bonifico sul conto di ƎE").check();
  await dati.getByLabel("Consegna del canone, entro quanti giorni dall'incasso").fill(termine);
  await dati.getByRole("group", { name: "Pagamenti parziali" }).getByLabel("Non si accettano").check();
  await dati.getByRole("group", { name: "Compenso di ƎE" }).getByLabel("Trattenuto dal canone", { exact: true }).check();
  await scriviLaRegola(dati);
  await dati.getByRole("group", { name: "A chi si consegna il canone" }).getByLabel(SOCIETA).check();
  await dati.getByRole("group", { name: "Come preferisce ricevere il canone" }).getByLabel("Con bonifico", { exact: true }).check();
  await dati.getByRole("button", { name: "Salva i dati" }).click();
  return dati;
}

async function firmaLIncarico(pagina: Page) {
  await scriviIDati(pagina);
  await expect(pagina.getByText(`Dati dell'incarico per ${LA_CASA} salvati.`)).toBeVisible();
  await daChiudere(pagina).getByRole("button", { name: `Firmato da Ottone Lunghi per ${SOCIETA}` }).click();
  await expect(pagina.getByText("L'incarico è firmato da tutti.", { exact: false })).toBeVisible();
}

// Dati limite: «Firmato da Ottone Lunghi per <ragione sociale>» non andava a capo, il nome usciva dal pulsante e la
// pagina era larga 1087 px anche a 768.
test("a 360 px i pulsanti delle firme per una società dal nome lungo senza spazi restano nella pagina", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto(`/lavoro/persone/${OTTONE}`);
  const firmato = daChiudere(page).getByRole("button", { name: `Firmato da Ottone Lunghi per ${SOCIETA}` });
  await expect(firmato).toBeVisible();
  await nonEsceDiLato(page);
  expect(await firmato.evaluate((b) => b.scrollWidth - b.clientWidth)).toBeLessThanOrEqual(0);
});

// Fuoco dopo un invio con errori: il pulsante spento durante l'invio perdeva il fuoco, e con la tastiera si ripartiva
// dalla cima della pagina.
test("dopo «Salva i dati» con un dato sbagliato il fuoco va sul riepilogo dell'errore", async ({ page, context }) => {
  await saraEntra(page, context);
  const dati = await scriviIDati(page, "0");
  await expect(dati.getByRole("alert")).toHaveText("C'è un dato da correggere: è segnato qui sotto.");
  await expect(dati.getByRole("alert")).toBeFocused();
});

// La regola del compenso (sessione 6a) in «Al banco»: compare solo se si trattiene, ogni errore è accanto al suo campo,
// ciò che si è scritto resta, e niente esce di lato a nessuna misura.
test("la regola del compenso al banco: gli errori accanto ai campi, a ogni misura e con il testo al 200%", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.goto(`/lavoro/persone/${OTTONE}`);
  const dati = daChiudere(page).getByRole("form", { name: `Dati dell'incarico per ${LA_CASA}` });
  const regola = dati.getByRole("group", { name: "Come si calcola il compenso" });
  await dati.getByRole("group", { name: "Dove paga l'inquilino" }).getByLabel("In agenzia, solo contanti").check();
  await dati.getByRole("group", { name: "Compenso di ƎE" }).getByLabel("Non trattenuto").check();
  await expect(regola).toHaveCount(0);
  await dati.getByRole("group", { name: "Compenso di ƎE" }).getByLabel("Trattenuto dal canone", { exact: true }).check();
  await regola.getByLabel("Percentuale del canone, senza le spese").check();
  const percentuale = dati.getByLabel("Percentuale", { exact: true });
  await percentuale.fill("100,01");
  await dati.getByRole("button", { name: "Salva i dati" }).click();
  await expect(dati.getByRole("alert")).toBeFocused();
  await expect(percentuale).toHaveAccessibleDescription("Scrivi la percentuale, da 0,01 a 100, per esempio 5 o 5,5.");
  await expect(percentuale).toHaveValue("100,01");
  await guarda(page, "p6-al-banco-errori");
  await percentuale.fill("8,25");
  await dati.getByLabel("Da aggiungere, al 22%").check();
  await expect(dati.getByRole("status").filter({ hasText: "alla proprietà" })).toHaveText(
    "Per esempio, con 1.000,00 € di canone e 100,00 € di spese: a ƎE 100,65 €, alla proprietà 999,35 €.",
  );
  await dati.getByRole("button", { name: "Salva i dati" }).click();
  await expect(page.getByText(`Dati dell'incarico per ${LA_CASA} salvati.`)).toBeVisible();
  await expect(percentuale).toHaveValue("8,25");
  await guarda(page, "p6-al-banco");
  // Quando il canone della casa è scritto, il conto è il suo e non un esempio.
  await database((db) => db.query("update locazione set canone = 85000, oneri = 6000 where id = $1", [LOCAZIONE]));
  await page.reload();
  await expect(dati.getByRole("status").filter({ hasText: "alla proprietà" })).toHaveText(
    "Con 850,00 € di canone e 60,00 € di spese: a ƎE 85,55 €, alla proprietà 824,45 €.",
  );
});

// Stampa: con sette firmatari «Le firme» passava intera alla pagina dopo e lasciava una pagina quasi vuota. Ora resta
// intera ogni riga, e il titolo resta con la prima.
test("nel foglio dell'incarico stampato restano intere le righe di firma, non tutta la sezione", async ({ page, context }) => {
  await saraEntra(page, context);
  await scriviIDati(page);
  await expect(page.getByText(`Dati dell'incarico per ${LA_CASA} salvati.`)).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await page.goto(`/lavoro/case/${CASA}/incarico?da=${OTTONE}`);
  await expect(page.getByRole("heading", { level: 1, name: "Incarico di gestione" })).toBeVisible();
  const firme = page.getByRole("region", { name: "Le firme" });
  expect(await firme.evaluate((s) => getComputedStyle(s).breakInside)).toBe("auto");
  expect(await firme.getByRole("heading", { name: "Le firme" }).evaluate((t) => getComputedStyle(t).breakAfter)).toBe("avoid");
  expect(await page.getByTestId("riga-di-firma").evaluateAll((righe) => righe.map((r) => getComputedStyle(r).breakInside))).toEqual(["avoid"]);
});

// Accessibilità: nel foglio «Dove si paga» con il bonifico la riga del conto aveva «aria-label» su un «dd» (axe, serio).
// Le storie usano «in agenzia» e non lo vedevano.
test("il foglio «Dove si paga» con il bonifico non ha errori di accessibilità", async ({ page, context }) => {
  await saraEntra(page, context);
  await firmaLIncarico(page);
  await page.goto(`/lavoro/persone/${TECLA}/dove-si-paga?casa=${CASA}`);
  await expect(page.getByRole("heading", { level: 1, name: "Dove si paga" })).toBeVisible();
  await expect(page.getByText("Conto (IBAN), scritto a mano")).toBeVisible();
  await senzaErroriDiAccessibilita(page);
});

// Testo al 200% a 360 px: «Condizioni dell'adesione» non ci stava, la «e» finale era tagliata e la pagina scorreva.
test("a 360 px con il testo al 200% i titoli dei fogli vanno a capo", async ({ page, context }) => {
  await saraEntra(page, context);
  await firmaLIncarico(page);
  await page.setViewportSize({ width: 360, height: 800 });
  for (const foglio of [
    `/lavoro/persone/${OTTONE}/adesione?per=${ID_SOCIETA}`,
    `/lavoro/case/${CASA}/incarico?da=${OTTONE}`,
    `/lavoro/persone/${TECLA}/dove-si-paga?casa=${CASA}`,
  ]) {
    await page.goto(foglio);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    await nonEsceDiLato(page);
  }
});

// «Crea l'account»: dopo un recapito sbagliato o un codice sbagliato il fuoco finiva sul corpo della pagina; con
// un'email lunga senza punti la conferma «Account creato» usciva dal suo riquadro e la pagina scorreva di lato.
test("in «Crea l'account» il fuoco va sul campo sbagliato, e a 360 px la conferma con un'email lunga resta nella pagina", async ({
  page,
  context,
  browser,
}) => {
  await saraEntra(page, context);
  await firmaLIncarico(page);
  await daChiudere(page).getByRole("button", { name: `Firmata da Ottone Lunghi per ${SOCIETA}` }).click();
  await expect(page.getByText(`Adesione di ${SOCIETA} firmata.`, { exact: false })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await daChiudere(page).getByRole("link", { name: "Crea l'account" }).click();
  const crea = page.getByRole("dialog", { name: "Crea l'account di Ottone Lunghi" });
  await crea.getByLabel("Ho controllato il documento d'identità di Ottone Lunghi").check();
  const recapito = crea.getByLabel("Email o cellulare");
  await recapito.fill("non è un recapito");
  await crea.getByRole("button", { name: "Manda il codice" }).click();
  await expect(crea.getByRole("alert")).toBeVisible();
  await expect.soft(recapito).toBeFocused();

  await crea.getByLabel("Ho controllato il documento d'identità di Ottone Lunghi").check();
  await recapito.fill(EMAIL_LUNGA);
  await crea.getByRole("button", { name: "Manda il codice" }).click();
  const posta = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
  const codice = await ultimoCodice(posta, EMAIL_LUNGA, "codice-account");
  const campo = crea.getByLabel("Codice di 6 cifre");
  await campo.fill(codice === "000000" ? "111111" : "000000");
  await crea.getByRole("button", { name: "Crea l'account" }).click();
  await expect(crea.getByText("Il codice non corrisponde. Restano 2 tentativi.")).toBeVisible();
  await expect.soft(campo).toBeFocused();

  await campo.fill(codice);
  await crea.getByRole("button", { name: "Crea l'account" }).click();
  await expect(page.getByText(`Account creato: Ottone entra con un codice all'email ${EMAIL_LUNGA}.`, { exact: false })).toBeVisible();
  await nonEsceDiLato(page);
});

// WCAG 2.4.11: a 390 px il comando con il fuoco finiva sotto la barra in basso (Coda, Case, Persone, Oggi); tornando
// indietro con Maiusc+Tab non deve finire sotto la ricerca, che resta in cima.
test("a 390 px il fuoco con il Tab non finisce sotto la barra in basso né sotto la ricerca", async ({ page, context }) => {
  await saraEntra(page, context);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/lavoro/case/${CASA}`);
  await expect(page.getByRole("heading", { level: 1, name: LA_CASA })).toBeVisible();
  const barra = page.locator("nav[aria-label='Spazio di lavoro']:visible");
  const cima = page.getByRole("searchbox", { name: "Trova cliente o casa" }).locator("xpath=ancestor::div[contains(@class, 'sticky')][1]");
  // La ricerca, scorrendo, resta attaccata in cima: copre la sua altezza.
  const inizioDellaBarra = (await barra.boundingBox())?.y ?? 0;
  const fineDellaCima = (await cima.boundingBox())?.height ?? 0;
  const controlla = async () => {
    const dove = await page.evaluate(() => {
      const attivo = document.activeElement;
      if (!attivo || !document.querySelector("main")?.contains(attivo)) return null;
      const r = attivo.getBoundingClientRect();
      return { sopra: r.top, sotto: r.bottom, nome: attivo.textContent.trim().slice(0, 40) };
    });
    if (!dove) return;
    expect.soft(dove.sotto, `«${dove.nome}» sotto la barra`).toBeLessThanOrEqual(inizioDellaBarra + 0.5);
    expect.soft(dove.sopra, `«${dove.nome}» sotto la ricerca`).toBeGreaterThanOrEqual(fineDellaCima - 0.5);
  };
  await page.getByRole("searchbox", { name: "Trova cliente o casa" }).focus();
  for (let n = 0; n < 30; n += 1) {
    await page.keyboard.press("Tab");
    await controlla();
  }
  for (let n = 0; n < 30; n += 1) {
    await page.keyboard.press("Shift+Tab");
    await controlla();
  }
});
