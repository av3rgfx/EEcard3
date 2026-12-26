import { expect, test, type Page } from "@playwright/test";
import {
  chiediIlCodice,
  database,
  laPaginaIntera,
  passaIlBenvenuto,
  REGOLA,
  saraEntra,
  schermata,
  scriviLaRegola,
  senzaErroriDiAccessibilita,
  togliAdesioniEInformative,
  togliGliIncarichi,
  ultimoCodice,
  ultimoMessaggio,
} from "./aiuto.ts";
import { inLettere, PRIMO } from "./giorni.ts";

// Storia 1 del pezzo 3 in docs/storie-di-prova.md, «Marta e Paolo firmano l'incarico di Via del Pratello 12», passi
// 1–5 (sessione 3a), 6–7 (sessione 3b) e 8–9 (sessione 3c, Chiara al banco), nel browser, sull'app costruita
// (build-prova). L'orologio è quello vero: giovedì 21 gennaio, lunedì 25 e venerdì 29 gennaio 2027 diventano oggi,
// e il 1° febbraio il primo del mese prossimo (e2e/giorni.ts).
// All'inizio, creati dalla prova senza toccare Via dei Tigli 14: Via del Pratello 12, int. 2, non ancora attiva, di
// Marta Ferri e Paolo Gentile, con Chiara Monti inquilina (senza account) e la locazione dal 1° febbraio 2027, 850 €
// più 60 € di oneri, entro il giorno 5, come alla fine della storia 1 del pezzo 2.
// Marta e Paolo hanno l'account, l'adesione da proprietari e l'informativa di Via dei Tigli 14 (dati dell'ambiente,
// 1° marzo 2016); per questa storia Marta ha la forma femminile e Paolo la maschile, tolte alla fine.
const MARTA = "marta.ferri@esempio.it";
const PAOLO = "paolo.gentile@esempio.it";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_CASA = "00000000-0000-4000-8000-0000000008a1";
const ID_LOCAZIONE = "00000000-0000-4000-8000-0000000008b1";
const ID_CHIARA = "00000000-0000-4000-8000-0000000008c1";
const PRATELLO = "Via del Pratello";
const LA_CASA = "Via del Pratello 12, int. 2";
const pratello = `select id from casa where via = '${PRATELLO}'`;
// Chiara ha solo il cellulare (passi 8–9, sessione 3c): l'account nasce al banco, con l'adesione gratuita.
const CELLULARE_DI_CHIARA = "347 555 0182";
const CHIARA_IN_RUBRICA = "+393475550182";
const chiara = "select id from persona where nome = 'Chiara' and cognome = 'Monti'";

// Il numero accanto a una parola dei numeri del giorno, in cima alla coda.
const numero = async (pagina: Page, testo: string) =>
  Number(await pagina.getByRole("term").filter({ hasText: new RegExp(`^${testo}$`) }).locator("xpath=following-sibling::dd").textContent());

async function togliIlPratello() {
  await database(async (db) => {
    await togliGliIncarichi(db, pratello);
    await db.query("begin");
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query(
      `delete from fatto where casa_id in (${pratello}) or locazione_id in (select id from locazione where casa_id in (${pratello}))
         or persona_id in (${chiara})`,
    );
    // Dalla 3c Chiara ha l'adesione gratuita e l'informativa, e l'account nato al banco.
    await togliAdesioniEInformative(db, chiara, "select id from societa where false");
    await db.query("alter table fatto enable trigger quaderno_fisso");
    await db.query("commit");
    await db.query(`delete from inquilino where locazione_id in (select id from locazione where casa_id in (${pratello}))`);
    await db.query(`delete from locazione where casa_id in (${pratello})`);
    await db.query(`delete from proprieta where casa_id in (${pratello})`);
    await db.query(`delete from casa where via = '${PRATELLO}'`);
    await db.query(`delete from creazione_di_account where persona_id in (${chiara})`);
    await db.query(`delete from account where persona_id in (${chiara})`);
    await db.query("delete from verifica where identificativo = $1", [`phone-number-otp-${CHIARA_IN_RUBRICA}`]);
    await db.query(`delete from persona where id in (${chiara})`);
    await db.query("delete from sms_del_giorno; delete from limite_richieste; update account_di_lavoro set aperti_di_recente = null");
    await db.query("delete from limite_di_accesso where account_id = (select id from account where persona_id = $1)", [ID_MARTA]);
    await db.query("delete from verifica where identificativo = $1", [`sign-in-otp-${MARTA}`]);
    await db.query("delete from verifica where identificativo = $1", [`sign-in-otp-${PAOLO}`]);
    await db.query("delete from limite_di_accesso where account_id = (select id from account where persona_id = $1)", [ID_PAOLO]);
    await db.query("update persona set forma = null where id in ($1, $2)", [ID_MARTA, ID_PAOLO]);
    // Paolo non ha ancora visto il benvenuto (sessione 4b): così lo trovano le storie dopo.
    await db.query("update account set benvenuto_visto_il = null where persona_id = $1", [ID_PAOLO]);
  });
}

async function preparaIlPratello() {
  await togliIlPratello();
  await database(async (db) => {
    const agenzia = (await db.query<{ id: string }>("select agenzia_id as id from persona where id = $1", [ID_MARTA])).rows[0]?.id ?? "";
    await db.query("begin");
    await db.query("insert into casa (id, agenzia_id, via, civico, interno, comune) values ($1, $2, $3, '12', '2', 'Bologna')", [
      ID_CASA,
      agenzia,
      PRATELLO,
    ]);
    // Prima Marta, poi Paolo, come li ha aggiunti Sara nel pezzo 2.
    await db.query(
      `insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale, creato_il)
       values ($1, $3, $2, (now() at time zone 'Europe/Rome')::date, 'cedolare', now()),
         ($1, $4, $2, (now() at time zone 'Europe/Rome')::date, 'ordinario', now() + interval '1 second')`,
      [ID_CASA, agenzia, ID_MARTA, ID_PAOLO],
    );
    await db.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Chiara', 'Monti')", [ID_CHIARA, agenzia]);
    await db.query(
      "insert into locazione (id, casa_id, agenzia_id, dal, tipo_di_contratto, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, $4, '4+4', 85000, 6000, 5)",
      [ID_LOCAZIONE, ID_CASA, agenzia, PRIMO],
    );
    await db.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [
      ID_LOCAZIONE,
      ID_CHIARA,
      agenzia,
      PRIMO,
    ]);
    await db.query("update persona set forma = 'femminile' where id = $1", [ID_MARTA]);
    await db.query("update persona set forma = 'maschile' where id = $1", [ID_PAOLO]);
    await db.query("commit");
  });
}

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 3, storia 1. Marta e Paolo firmano l'incarico di Via del Pratello 12", () => {
  test.beforeAll(preparaIlPratello);
  test.afterAll(togliIlPratello);

  test("passi 1–5: i dati con Marta, il foglio con due righe di firma, «Firmato da Marta Ferri», e la casa resta da attivare", async ({
    browser,
  }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    await sara.getByRole("navigation", { name: "Spazio di lavoro" }).first().getByRole("link", { name: "Coda" }).click();
    const registratoPrima = await numero(sara, "registrato oggi");

    // 1. Sara scrive «pratello» e apre la scheda: manca l'incarico, da firmare da Marta Ferri e Paolo Gentile, con un
    // «Apri «Al banco» di …» per ciascuno; l'adesione della proprietà c'è già.
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill("pratello");
    await sara.getByRole("region", { name: "Risultati della ricerca" }).getByRole("link", { name: new RegExp(`^${LA_CASA}`) }).click();
    await expect(sara.getByRole("heading", { level: 1, name: LA_CASA })).toBeVisible();
    const perAttivarla = sara.getByRole("region", { name: "Per attivarla manca 1 cosa" });
    await expect(perAttivarla.getByText("Si firma al banco: da firmare da Marta Ferri e Paolo Gentile.")).toBeVisible();
    await expect(perAttivarla.getByText("C'è già: quella di Marta Ferri, attiva dal 1° marzo 2016.")).toBeVisible();
    await expect(perAttivarla.getByRole("link")).toHaveText(["Apri «Al banco» di Marta Ferri", "Apri «Al banco» di Paolo Gentile"]);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-1-scheda");
    await perAttivarla.getByRole("link", { name: "Apri «Al banco» di Marta Ferri" }).click();

    // 2. In cima «Adesso: 1. Incarico di gestione per Via del Pratello 12, int. 2»; adesione, informativa e accesso ci
    // sono già e sono spuntati.
    await expect(sara.getByRole("heading", { level: 1, name: "Marta Ferri" })).toBeVisible();
    const daChiudere = sara.getByRole("region", { name: `Da chiudere con Marta Ferri per ${LA_CASA}` });
    await expect(daChiudere.getByText(`Adesso: 1. Incarico di gestione per ${LA_CASA}`)).toBeVisible();
    await expect(daChiudere.getByText("3 di 4 fatte")).toBeVisible();
    await expect(daChiudere.getByText("Adesione da proprietaria: attiva dal 1° marzo 2016, vale anche per questa casa.")).toBeVisible();
    await expect(daChiudere.getByText("Consegnata il 01/03/2016: vale anche per questa casa.")).toBeVisible();
    await expect(daChiudere.getByText("L'account c'è già.")).toBeVisible();
    await expect(daChiudere.getByRole("button", { name: /^Firmata da|^Informativa consegnata/ })).toHaveCount(0);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-2-da-chiudere");

    // 3. I dati con Marta; Sara dimentica a chi si consegna: «Stampa l'incarico» resta spento e dice perché.
    const dati = daChiudere.getByRole("form", { name: `Dati dell'incarico per ${LA_CASA}` });
    await dati.getByRole("group", { name: "Dove paga l'inquilino" }).getByLabel("In agenzia, solo contanti").check();
    await dati.getByLabel("Consegna del canone, entro quanti giorni dall'incasso").fill("10");
    await dati.getByRole("group", { name: "Pagamenti parziali" }).getByLabel("Non si accettano").check();
    await dati.getByRole("group", { name: "Compenso di ƎE" }).getByLabel("Trattenuto dal canone", { exact: true }).check();
    await scriviLaRegola(dati);
    // Con ƎE si parte da «In agenzia» (PRODUCT.md §12, 23/12/2026).
    await expect(dati.getByRole("group", { name: "Come preferisce ricevere il canone" }).getByLabel("In agenzia", { exact: true })).toBeChecked();
    await dati.getByRole("button", { name: "Salva i dati" }).click();
    await expect(sara.getByText(`Dati dell'incarico per ${LA_CASA} salvati.`)).toBeVisible();
    const stampaSpenta = daChiudere.getByRole("button", { name: "Stampa l'incarico" });
    await expect(stampaSpenta).toHaveAttribute("aria-disabled", "true");
    await expect(stampaSpenta).toHaveAccessibleDescription("Manca a chi si consegna il canone: scrivilo e salva i dati.");
    await expect(daChiudere.getByRole("button", { name: "Firmato da Marta Ferri" })).toHaveAttribute("aria-disabled", "true");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-3-stampa-spenta");
    await dati.getByRole("group", { name: "A chi si consegna il canone" }).getByLabel("Marta Ferri").check();
    await dati.getByRole("button", { name: "Salva i dati" }).click();
    await expect(daChiudere.getByRole("button", { name: "Stampa l'incarico" })).toHaveCount(0);

    // 4. Il foglio, in un'altra scheda del browser: una riga di firma per Marta e una per Paolo.
    const [foglio] = await Promise.all([sara.waitForEvent("popup"), daChiudere.getByRole("link", { name: "Stampa l'incarico" }).click()]);
    await expect(foglio.getByRole("heading", { level: 1, name: "Incarico di gestione" })).toBeVisible();
    await expect(foglio.getByText(`${LA_CASA}, Bologna`)).toBeVisible();
    await expect(foglio.getByTestId("riga-di-firma").locator("p").first()).toHaveText("Marta Ferri");
    await expect(foglio.getByTestId("riga-di-firma")).toHaveCount(2);
    await expect(foglio.getByTestId("riga-di-firma").nth(1).locator("p").first()).toHaveText("Paolo Gentile");
    await expect(foglio.getByRole("definition")).toHaveText([
      "entro 10 giorni dall'incasso",
      "non accettati",
      `trattenuto dal canone: ${REGOLA}`,
      "dal giorno in cui firmano tutti, per i canoni non ancora consegnati",
      "in agenzia, solo contanti",
      "Marta Ferri",
    ]);
    await expect(foglio.getByText("Testo in attesa del parere legale.")).toBeVisible();
    await senzaErroriDiAccessibilita(foglio);
    await schermata(foglio, "p3-s1-4-foglio");
    await foglio.close();

    // Marta firma; Sara segna «Firmato da Marta Ferri». I dati non si cambiano più.
    await daChiudere.getByRole("button", { name: "Firmato da Marta Ferri" }).click();
    await expect(sara.getByText("Firmato da Marta Ferri. Per l'incarico manca la firma di Paolo Gentile.")).toBeVisible();
    await expect(daChiudere.getByRole("button", { name: "Salva i dati" })).toHaveCount(0);
    await expect(daChiudere.getByRole("radio")).toHaveCount(0);
    await expect(daChiudere.getByText("Qui è tutto fatto. Per attivare la casa manca la firma di Paolo Gentile.")).toBeVisible();
    await expect(daChiudere.getByText("4 di 4 fatte")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-4-firmato-da-marta");

    // La scheda e la coda dicono «manca la firma di Paolo Gentile»; la casa resta «Non ancora attiva».
    await sara.goto(`/lavoro/case/${ID_CASA}`);
    await expect(sara.getByText("Non ancora attiva.")).toBeVisible();
    await expect(perAttivarla.getByText("Manca la firma di Paolo Gentile.")).toBeVisible();
    await expect(perAttivarla.getByRole("link")).toHaveText(["Apri «Al banco» di Paolo Gentile"]);
    // Fine del pezzo 3, Sara simulata: dalla prima firma la scheda mostra i dati firmati, non «si scrivono alla firma».
    const dallIncarico = sara.getByRole("group", { name: "Dall'incarico" });
    await expect(dallIncarico.getByRole("definition")).toContainText(["entro 10 giorni dall'incasso", "non accettati"]);
    await expect(sara.getByText("si scrivono alla firma", { exact: false })).toHaveCount(0);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-4-scheda-manca-paolo");
    await sara.getByRole("navigation", { name: "Spazio di lavoro" }).first().getByRole("link", { name: "Coda" }).click();
    const attivazioni = sara.getByRole("region", { name: "Attivazioni da completare" });
    await expect(attivazioni.getByRole("link", { name: new RegExp(`^${LA_CASA}`) })).toContainText("manca la firma di Paolo Gentile");
    expect(await numero(sara, "registrato oggi")).toBe(registratoPrima + 1);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-4-coda");

    // 5. Marta, dal telefono, non vede ancora Via del Pratello 12.
    const telefono = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    const posta = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    await telefono.goto("/entra");
    await chiediIlCodice(telefono, MARTA);
    await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, MARTA));
    await telefono.getByRole("button", { name: "Entra" }).click();
    await expect(telefono).toHaveURL(/\/casa$/);
    await expect(telefono.getByRole("main").getByText("Via dei Tigli 14, int. 3, Bologna", { exact: true })).toBeVisible();
    expect(await telefono.content()).not.toContain("Pratello");
    expect((await telefono.goto(`/casa/${ID_CASA}`))?.status()).toBe(404);
    await schermata(telefono, "p3-s1-5-marta-non-la-vede");
  });

  test("passi 6–7: «Firmato da Paolo Gentile», la casa si attiva ed esce dalla coda, e Marta e Paolo la vedono", async ({ browser }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    await sara.getByRole("navigation", { name: "Spazio di lavoro" }).first().getByRole("link", { name: "Coda" }).click();
    const registratoPrima = await numero(sara, "registrato oggi");

    // 6. Passa Paolo. Dalla scheda Sara apre «Al banco» di Paolo Gentile: i dati sono firmati, la sua adesione c'è già.
    await sara.goto(`/lavoro/case/${ID_CASA}`);
    await sara.getByRole("region", { name: "Per attivarla manca 1 cosa" }).getByRole("link", { name: "Apri «Al banco» di Paolo Gentile" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Paolo Gentile" })).toBeVisible();
    const daChiudere = sara.getByRole("region", { name: `Da chiudere con Paolo Gentile per ${LA_CASA}` });
    await expect(daChiudere.getByText(`Adesso: 1. Incarico di gestione per ${LA_CASA}`)).toBeVisible();
    await expect(daChiudere.getByText("I dati sono firmati: non si cambiano più.")).toBeVisible();
    await expect(daChiudere.getByText("Adesione da proprietario: attiva dal 1° marzo 2016, vale anche per questa casa.")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-6-al-banco-di-paolo");

    // Paolo firma lo stesso foglio; Sara segna «Firmato da Paolo Gentile». In cima: la casa è attiva.
    await daChiudere.getByRole("button", { name: "Firmato da Paolo Gentile" }).click();
    await expect(sara.getByText(`Firmato da Paolo Gentile. ${LA_CASA} è attiva: i clienti la vedono da oggi.`)).toBeVisible();
    await expect(daChiudere.getByText(`Qui è tutto fatto. ${LA_CASA} è attiva da oggi.`)).toBeVisible();
    await expect(daChiudere.getByText("4 di 4 fatte · la casa è attiva da oggi")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-6-attiva");

    // La scheda dice «Attiva», senza «Per attivarla»; la casa esce dalla coda e in «Registrato oggi» ci sono «Incarico
    // firmato» e «Casa attivata».
    await sara.goto(`/lavoro/case/${ID_CASA}`);
    await expect(sara.getByText("Attiva", { exact: true })).toBeVisible();
    await expect(sara.getByRole("region", { name: /^Per attivarla/ })).toHaveCount(0);
    await sara.getByRole("navigation", { name: "Spazio di lavoro" }).first().getByRole("link", { name: "Coda" }).click();
    await expect(sara.getByText("Niente in coda")).toBeVisible();
    expect(await numero(sara, "registrato oggi")).toBe(registratoPrima + 2);
    const registrato = sara.getByRole("region", { name: "Registrato oggi" });
    await expect(registrato.getByRole("link").filter({ hasText: "Casa attivata" })).toContainText(`${LA_CASA}, Bologna`);
    await expect(registrato.getByRole("link").filter({ hasText: "Incarico firmato" }).first()).toContainText(`${LA_CASA}, Bologna`);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-6-coda");

    // 7. Marta e Paolo entrano: vedono Via del Pratello 12, con il contratto e l'incarico.
    const posta = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    for (const [email, chi] of [
      [MARTA, "marta"],
      [PAOLO, "paolo"],
    ] as const) {
      const telefono = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
      await telefono.goto("/entra");
      await chiediIlCodice(telefono, email);
      await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, email));
      await telefono.getByRole("button", { name: "Entra" }).click();
      if (chi === "paolo") await passaIlBenvenuto(telefono);
      await expect(telefono).toHaveURL(/\/casa$/);
      const sue = telefono.getByRole("region", { name: "Le tue case" });
      await expect(sue.getByRole("link")).toHaveCount(2);
      await sue.getByRole("link", { name: /Via del Pratello 12/ }).click();
      // Fine del pezzo 3, Marta simulata: l'affitto di Chiara comincia il 1° febbraio, non è «in corso».
      await expect(telefono.getByRole("heading", { level: 1 })).toHaveText(`In affitto dal ${inLettere(PRIMO)}: Chiara Monti`);
      // L'incarico firmato: a chi si consegna e il compenso. Marta ritira in agenzia: il termine non si legge (sessione 6a).
      const chiFaCosa = telefono.getByRole("region", { name: "Chi fa cosa in questa casa" });
      await expect(chiFaCosa.getByRole("definition").filter({ hasText: "dall'incasso" })).toHaveCount(0);
      await expect(chiFaCosa.getByText(`Si trattiene dal canone: ${REGOLA}`, { exact: true })).toBeVisible();
      await senzaErroriDiAccessibilita(telefono);
      await schermata(telefono, `p3-s1-7-${chi}-la-vede`);
    }
  });

  test("passi 8–9: Chiara al banco, «Dove si paga», l'adesione gratuita e l'account con il cellulare; poi entra e vede la casa senza l'incarico", async ({
    browser,
  }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    const posta = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();

    // 8. Passa Chiara. Nel suo «Al banco», «Dove si paga» viene dall'incarico firmato da Marta e Paolo.
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill("monti");
    await sara.getByRole("region", { name: "Risultati della ricerca" }).getByRole("link", { name: /^Chiara Monti/ }).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Chiara Monti" })).toBeVisible();
    const daChiudere = sara.getByRole("region", { name: `Da chiudere con Chiara Monti per ${LA_CASA}` });
    await expect(daChiudere.getByText("0 di 4 fatte · in affitto")).toBeVisible();
    await expect(daChiudere.getByText(`Adesso: 1. «Dove si paga» per ${LA_CASA}`)).toBeVisible();
    await expect(daChiudere.getByText("Dall'incarico firmato: in agenzia, solo contanti. Si stampa e si consegna.")).toBeVisible();
    await expect(daChiudere.getByText("Senza adesione niente account: nasce dopo la firma dell'adesione.")).toBeVisible();
    await expect(sara.getByRole("region", { name: "Accesso" }).getByText("Nessun account ancora.")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-8-al-banco-di-chiara");

    // Sara stampa «Dove si paga»: in agenzia, Via dell'Indipendenza 21, solo contanti.
    const [foglio] = await Promise.all([sara.waitForEvent("popup"), daChiudere.getByRole("link", { name: "Stampa «Dove si paga»" }).click()]);
    await expect(foglio.getByRole("heading", { level: 1, name: "Dove si paga" })).toBeVisible();
    await expect(foglio.getByRole("definition")).toHaveText([
      `${LA_CASA}, Bologna`,
      "Marta Ferri, Paolo Gentile",
      "Chiara Monti",
      "In agenzia, Via dell'Indipendenza 21, Bologna, solo contanti",
    ]);
    await expect(foglio.getByTestId("riga-di-firma").locator("p").first()).toHaveText("Chiara Monti");
    await expect(foglio.getByText("Testo in attesa del parere legale.")).toBeVisible();
    await senzaErroriDiAccessibilita(foglio);
    await schermata(foglio, "p3-s1-8-dove-si-paga");
    await foglio.close();
    await daChiudere.getByRole("button", { name: "Consegnato in agenzia" }).click();
    await expect(sara.getByText(`«Dove si paga» per ${LA_CASA} consegnato a Chiara Monti.`)).toBeVisible();

    // Le consegna l'informativa; Chiara sceglie l'adesione gratuita e firma il foglio.
    await expect(daChiudere.getByText("Adesso: 2. Informativa")).toBeVisible();
    await daChiudere.getByRole("button", { name: "Informativa consegnata" }).click();
    await expect(sara.getByText("Chiara Monti ha ricevuto l'informativa.")).toBeVisible();
    await expect(daChiudere.getByText("Adesso: 3. Adesione gratuita, se la vuole")).toBeVisible();
    const [adesione] = await Promise.all([sara.waitForEvent("popup"), daChiudere.getByRole("link", { name: "Stampa l'adesione" }).click()]);
    await expect(adesione.getByRole("heading", { level: 1, name: "Condizioni dell'adesione" })).toBeVisible();
    await expect(adesione.getByRole("definition")).toHaveText(["Chiara Monti", "In affitto", `${LA_CASA}, Bologna`, "gratuita", "da definire"]);
    // Fine del pezzo 3 (punto aperto della 3c): l'affitto di Chiara comincia il 1° febbraio, la casa non è «di oggi».
    await expect(adesione.getByRole("term")).toHaveText(["Aderisce", "Ruolo", "La casa in affitto", "Prezzo", "Periodo"]);
    await senzaErroriDiAccessibilita(adesione);
    await schermata(adesione, "p3-s1-8-adesione-gratuita");
    await adesione.close();
    await daChiudere.getByRole("button", { name: "Firmata da Chiara Monti" }).click();
    await expect(
      sara.getByText("Adesione di Chiara Monti firmata: è gratuita e vale per le sue case in affitto. Il messaggio «Adesione attiva» partirà con l'account."),
    ).toBeVisible();
    await expect(daChiudere.getByText("3 di 4 fatte · in affitto")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);

    // 9. «Crea l'account»: Sara spunta la carta d'identità e scrive il numero di Chiara; Chiara legge il codice arrivato
    // per SMS e Sara lo scrive. Arriva l'SMS «Adesione attiva».
    await expect(daChiudere.getByText("Adesso: 4. Accesso")).toBeVisible();
    await daChiudere.getByRole("link", { name: "Crea l'account" }).click();
    const crea = sara.getByRole("dialog", { name: "Crea l'account di Chiara Monti" });
    await expect(crea.getByRole("button", { name: "Manda il codice" })).toHaveAttribute("aria-disabled", "true");
    await crea.getByLabel("Ho controllato il documento d'identità di Chiara Monti").check();
    await crea.getByLabel("Email o cellulare").fill(CELLULARE_DI_CHIARA);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-9-crea-l-account");
    await crea.getByRole("button", { name: "Manda il codice" }).click();
    await expect(crea.getByText(`Il codice è partito verso ${CELLULARE_DI_CHIARA}.`, { exact: false })).toBeVisible();
    const codice = await ultimoCodice(posta, CHIARA_IN_RUBRICA, "codice-account");
    await crea.getByLabel("Codice di 6 cifre").fill(codice);
    await crea.getByRole("button", { name: "Crea l'account" }).click();
    await expect(
      sara.getByText(`Account creato: Chiara entra con un codice al ${CELLULARE_DI_CHIARA}. È partito l'SMS «Adesione attiva».`),
    ).toBeVisible();
    await expect(daChiudere.getByText("Qui è tutto fatto.")).toBeVisible();
    await expect(daChiudere.getByText("4 di 4 fatte · in affitto")).toBeVisible();
    await expect(daChiudere.getByText("Account creato oggi, al banco: entra con un codice.")).toBeVisible();
    const accesso = sara.getByRole("region", { name: "Accesso" });
    await expect(accesso.getByText("Attivo", { exact: true })).toBeVisible();
    await expect(accesso.getByText(CELLULARE_DI_CHIARA)).toBeVisible();
    await expect(sara.getByRole("region", { name: "Modifiche" }).getByText(/^Account creato al banco da Sara Bianchi .*, con il cellulare verificato\.$/)).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s1-9-account-creato");
    expect(await ultimoMessaggio(posta, CHIARA_IN_RUBRICA, "adesione-attiva")).toContain(`la tua adesione a ƎE è attiva, per ${LA_CASA}, Bologna.`);

    // In «Registrato oggi»: «Account creato», «Dove si paga» consegnato e l'adesione di Chiara.
    await sara.goto("/lavoro/coda");
    const registrato = sara.getByRole("region", { name: "Registrato oggi" });
    await expect(registrato.getByRole("link").filter({ hasText: "Account creato" }).first()).toContainText("Chiara Monti");
    await expect(registrato.getByRole("link").filter({ hasText: "«Dove si paga» consegnato" }).first()).toContainText(`${LA_CASA}, Bologna`);
    await expect(registrato.getByRole("link").filter({ hasText: "Adesione firmata" }).first()).toContainText("Chiara Monti");
    await schermata(sara, "p3-s1-9-coda");

    // Chiara entra con un codice. La locazione comincia il 1° febbraio: fino ad allora non vede ancora la casa, anche con
    // l'account creato prima (PRODUCT.md §10.7 e §12, scelta dell'utente del 21/12/2026; storia 1, passo 9).
    const telefono = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    await telefono.goto("/entra");
    await chiediIlCodice(telefono, CELLULARE_DI_CHIARA);
    await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, CHIARA_IN_RUBRICA));
    await telefono.getByRole("button", { name: "Entra" }).click();
    await passaIlBenvenuto(telefono);
    await expect(telefono.getByText(`Via del Pratello 12 la vedrai dal ${inLettere(PRIMO)}, il primo giorno del tuo affitto.`, { exact: true })).toBeVisible();
    expect((await telefono.goto(`/casa/${ID_CASA}`))?.status()).toBe(404);
    await telefono.goto("/casa");

    // Dal 1° febbraio (la prova sposta a oggi l'inizio della locazione) vede la sua casa, senza l'incarico.
    await database(async (db) => {
      await db.query("update locazione set dal = (now() at time zone 'Europe/Rome')::date where id = $1", [ID_LOCAZIONE]);
      await db.query("update inquilino set dal = (now() at time zone 'Europe/Rome')::date where locazione_id = $1", [ID_LOCAZIONE]);
    });
    await telefono.reload();
    await expect(telefono.getByRole("main").getByText("Via del Pratello 12, int. 2, Bologna", { exact: true })).toBeVisible();
    const chiFaCosa = telefono.getByRole("region", { name: "Chi fa cosa in questa casa" });
    await expect(chiFaCosa.getByRole("definition")).toHaveText(["Marta FerriPaolo Gentile", "Chiara Monti", "Marta Ferri", "Marta Ferri"]);
    expect(await laPaginaIntera(telefono)).not.toMatch(/ompenso|dall'incasso/);
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p3-s1-9-chiara-la-vede");
  });

  // Revisione OCR della 3a: un salvataggio dei dati arrivato dopo una firma fatta altrove non cambia niente e lo dice; la
  // pagina riaperta mostra i dati firmati in sola lettura.
  test("prova normale: un salvataggio arrivato dopo una firma dice che i dati non si cambiano più", async ({ browser }) => {
    await preparaIlPratello();
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    await sara.goto(`/lavoro/persone/${ID_MARTA}`);
    const daChiudere = sara.getByRole("region", { name: `Da chiudere con Marta Ferri per ${LA_CASA}` });
    const dati = daChiudere.getByRole("form", { name: `Dati dell'incarico per ${LA_CASA}` });
    await dati.getByRole("group", { name: "Dove paga l'inquilino" }).getByLabel("In agenzia, solo contanti").check();
    await dati.getByLabel("Consegna del canone, entro quanti giorni dall'incasso").fill("10");
    await dati.getByRole("group", { name: "Pagamenti parziali" }).getByLabel("Non si accettano").check();
    await dati.getByRole("group", { name: "Compenso di ƎE" }).getByLabel("Trattenuto dal canone", { exact: true }).check();
    await scriviLaRegola(dati);
    await dati.getByRole("group", { name: "A chi si consegna il canone" }).getByLabel("Marta Ferri").check();
    await dati.getByRole("button", { name: "Salva i dati" }).click();
    await expect(sara.getByText(`Dati dell'incarico per ${LA_CASA} salvati.`)).toBeVisible();

    // Paolo firma da un'altra parte mentre Sara cambia i pagamenti parziali.
    await database((db) =>
      db.query(
        `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
         select i.id, i.agenzia_id, $2, $2, (now() at time zone 'Europe/Rome')::date, 'banco', i.salvato_da_lavoro_id
         from incarico i where i.casa_id = $1`,
        [ID_CASA, ID_PAOLO],
      ),
    );
    await dati.getByRole("group", { name: "Pagamenti parziali" }).getByLabel("Si accettano", { exact: true }).check();
    await dati.getByRole("button", { name: "Salva i dati" }).click();
    await expect(daChiudere.getByRole("alert")).toHaveText("Nel frattempo qualcuno ha firmato: i dati non si cambiano più.");
    await senzaErroriDiAccessibilita(sara);
    // Riaperta, la pagina mostra i dati firmati in sola lettura, quelli di prima.
    await sara.reload();
    await expect(daChiudere.getByRole("form", { name: `Dati dell'incarico per ${LA_CASA}` })).toHaveCount(0);
    await expect(daChiudere.getByRole("definition").filter({ hasText: "non accettati" })).toBeVisible();
    const parziali = await database(async (db) => (await db.query<{ parziali: boolean }>("select parziali from incarico where casa_id = $1", [ID_CASA])).rows[0]?.parziali);
    expect(parziali).toBe(false);
  });
});
