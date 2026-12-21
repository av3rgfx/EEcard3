import { expect, test } from "@playwright/test";
import {
  chiediIlCodice,
  database,
  passaIlBenvenuto,
  PIVA_DELLA_GLICINI,
  saraEntra,
  schermata,
  senzaErroriDiAccessibilita,
  togliLaGlicini,
  ultimoCodice,
  ultimoMessaggio,
  VIA_DEI_GLICINI,
} from "./aiuto.ts";

// Storia 2 del pezzo 3 in docs/storie-di-prova.md, «Andrea Conti firma per la Glicini Immobiliare», passi 1–3 (sessione
// 3a), 4, l'informativa del 5 e 7 (sessione 3b), l'account del 5 e il 6 (sessione 3c), nel browser, sull'app costruita
// (build-prova). L'orologio è quello vero: venerdì 22 gennaio 2027 diventa oggi, la
// rappresentanza di Andrea dal 15 gennaio diventa sei giorni fa e la visura del 18 tre giorni fa; Giulia Neri la
// rappresentava fino al giorno prima. All'inizio, creati dalla prova senza toccare Via dei Tigli 14: Via dei Glicini 8,
// non ancora attiva, della Glicini Immobiliare S.r.l.; inquilino Davide Russo, locazione dal 1° febbraio 2027 a 800 €, senza
// oneri (0, che è un dato), entro il giorno 5. Andrea non ha un account.
const SOCIETA = "Glicini Immobiliare S.r.l.";
const ID_GLICINI = "00000000-0000-4000-8000-0000000009a1";
const ID_CASA = "00000000-0000-4000-8000-0000000009b1";
const ID_LOCAZIONE = "00000000-0000-4000-8000-0000000009c1";
const PERSONE = [
  { id: "00000000-0000-4000-8000-0000000009e1", nome: "Giulia", cognome: "Neri" },
  { id: "00000000-0000-4000-8000-0000000009e2", nome: "Andrea", cognome: "Conti" },
  { id: "00000000-0000-4000-8000-0000000009e3", nome: "Davide", cognome: "Russo" },
] as const;
const [GIULIA, ANDREA, DAVIDE] = PERSONE;
const LA_CASA = `${VIA_DEI_GLICINI} 8`;
const EMAIL_DI_ANDREA = "andrea.conti@esempio.it";

// Le date, da oggi a Roma.
const OGGI = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
const giorniFa = (n: number) => {
  const d = new Date(`${OGGI}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const DA_ANDREA = giorniFa(6);
const VISURA = giorniFa(3);
const breve = (giorno: string) => `${giorno.slice(8, 10)}/${giorno.slice(5, 7)}/${giorno.slice(0, 4)}`;
// «22 gennaio 2027», «1° febbraio 2027».
const inLettere = (giorno: string) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })
    .format(new Date(`${giorno}T00:00:00Z`))
    .replace(/^1 /, "1° ");

async function preparaLaGlicini() {
  await togliLaGlicini();
  await database(async (db) => {
    const agenzia = (
      await db.query<{ id: string }>(
        "select l.agenzia_id as id from account_di_lavoro l join account a on a.account_di_lavoro_id = l.id where a.email = 'sara.bianchi@ee-esempio.it'",
      )
    ).rows[0]?.id;
    await db.query("begin");
    await db.query(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
       values ($1, $2, $3, $4, 'Via Riva di Reno', '40', 'Bologna')`,
      [ID_GLICINI, agenzia, SOCIETA, PIVA_DELLA_GLICINI],
    );
    await db.query("insert into casa (id, agenzia_id, via, civico, comune) values ($1, $2, $3, '8', 'Bologna')", [ID_CASA, agenzia, VIA_DEI_GLICINI]);
    for (const p of PERSONE) await db.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, $3, $4)", [p.id, agenzia, p.nome, p.cognome]);
    await db.query("insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, '2026-03-01', 'societa')", [ID_CASA, ID_GLICINI, agenzia]);
    await db.query("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, '2027-02-01', 80000, 0, 5)", [ID_LOCAZIONE, ID_CASA, agenzia]);
    await db.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-02-01')", [ID_LOCAZIONE, DAVIDE.id, agenzia]);
    await db.query(
      `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, al, documento, documento_del)
       values ($1, $2, $3, '2026-03-01', $5, 'visura-camerale', '2026-03-01'), ($1, $4, $3, $6, null, 'visura-camerale', $7)`,
      [ID_GLICINI, GIULIA.id, agenzia, ANDREA.id, giorniFa(7), DA_ANDREA, VISURA],
    );
    await db.query("commit");
  });
}

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 3, storia 2. Andrea Conti firma per la Glicini Immobiliare", () => {
  test.beforeAll(preparaLaGlicini);
  test.afterAll(togliLaGlicini);

  test("passi 1–7: «Al banco» del rappresentante, incarico e adesione della società, la casa si attiva, l'account di Andrea", async ({
    browser,
  }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);

    // 1. Sara scrive «glicini», apre la scheda della casa e preme «Apri «Al banco» di Andrea Conti · per Glicini
    // Immobiliare S.r.l.».
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill("glicini");
    await sara.getByRole("region", { name: "Risultati della ricerca" }).getByRole("link", { name: new RegExp(`^${LA_CASA}`) }).click();
    await expect(sara.getByRole("heading", { level: 1, name: LA_CASA })).toBeVisible();
    const perAttivarla = sara.getByRole("region", { name: "Per attivarla mancano 2 cose" });
    await expect(perAttivarla.getByText(`Si firma al banco: da firmare da ${SOCIETA}.`)).toBeVisible();
    await expect(perAttivarla.getByText("Si firma al banco, su un foglio separato dall'incarico.")).toBeVisible();
    await expect(perAttivarla.getByRole("link")).toHaveText([`Apri «Al banco» di Andrea Conti · per ${SOCIETA}`]);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-1-scheda");
    await perAttivarla.getByRole("link").click();

    // 2. Nel gruppo «Per Glicini Immobiliare S.r.l. · firmi come rappresentante, controllato su visura camerale del …»,
    // in cima «Adesso: 1. Incarico di gestione per Via dei Glicini 8».
    await expect(sara.getByRole("heading", { level: 1, name: "Andrea Conti" })).toBeVisible();
    const daChiudere = sara.getByRole("region", { name: `Da chiudere con Andrea Conti per ${LA_CASA}` });
    await expect(
      daChiudere.getByRole("heading", { level: 3, name: `Per ${SOCIETA} · firmi come rappresentante, controllato su visura camerale del ${breve(VISURA)}` }),
    ).toBeVisible();
    await expect(daChiudere.getByText(`Adesso: 1. Incarico di gestione per ${LA_CASA}`)).toBeVisible();
    await expect(daChiudere.getByText("0 di 4 fatte")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-2-da-chiudere");

    // 3. I dati: bonifico sul conto di ƎE, il canone alla Glicini con bonifico. Il foglio è intestato alla società, con la
    // partita IVA e «rappresentata da Andrea Conti». Andrea firma, Sara segna.
    const dati = daChiudere.getByRole("form", { name: `Dati dell'incarico per ${LA_CASA}` });
    await dati.getByRole("group", { name: "Dove paga l'inquilino" }).getByLabel("Con bonifico sul conto di ƎE").check();
    await dati.getByLabel("Consegna del canone, entro quanti giorni dall'incasso").fill("10");
    await dati.getByRole("group", { name: "Pagamenti parziali" }).getByLabel("Non si accettano").check();
    await dati.getByRole("group", { name: "Compenso di ƎE" }).getByLabel("Trattenuto dal canone", { exact: true }).check();
    await dati.getByRole("group", { name: "A chi si consegna il canone" }).getByLabel(SOCIETA).check();
    await dati.getByRole("group", { name: "Come preferisce ricevere il canone" }).getByLabel("Con bonifico", { exact: true }).check();
    await dati.getByRole("button", { name: "Salva i dati" }).click();
    await expect(sara.getByText(`Dati dell'incarico per ${LA_CASA} salvati.`)).toBeVisible();

    const [foglio] = await Promise.all([sara.waitForEvent("popup"), daChiudere.getByRole("link", { name: "Stampa l'incarico" }).click()]);
    await expect(foglio.getByRole("heading", { level: 1, name: "Incarico di gestione" })).toBeVisible();
    await expect(
      foglio.getByText(
        `${SOCIETA}, P. IVA ${PIVA_DELLA_GLICINI}, sede Via Riva di Reno 40, Bologna, rappresentata da Andrea Conti, controllato su visura camerale del ${breve(VISURA)}`,
      ),
    ).toBeVisible();
    await expect(foglio.getByTestId("riga-di-firma")).toHaveCount(1);
    await expect(foglio.getByTestId("riga-di-firma").locator("p").first()).toHaveText(`${SOCIETA}, P. IVA ${PIVA_DELLA_GLICINI}, rappresentata da Andrea Conti`);
    await expect(foglio.getByRole("definition")).toHaveText([
      "entro 10 giorni dall'incasso",
      "non accettati",
      "trattenuto dal canone",
      "con bonifico sul conto di ƎE",
      SOCIETA,
    ]);
    await senzaErroriDiAccessibilita(foglio);
    await schermata(foglio, "p3-s2-3-foglio");
    await foglio.close();

    await daChiudere.getByRole("button", { name: `Firmato da Andrea Conti per ${SOCIETA}` }).click();
    // Fine del pezzo 3, Sara simulata: anche per la società la conferma dice che cosa manca per attivare la casa.
    await expect(
      sara.getByText(`Firmato da Andrea Conti per ${SOCIETA} L'incarico è firmato da tutti. Per attivare la casa manca l'adesione della proprietà.`),
    ).toBeVisible();
    await expect(daChiudere.getByRole("button", { name: "Salva i dati" })).toHaveCount(0);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-3-firmato-da-andrea");

    // 4. «Adesso: 2. Adesione di Glicini Immobiliare S.r.l.»: il foglio dell'adesione, separato dall'incarico e intestato
    // alla società, con prezzo e periodo «da definire».
    await expect(daChiudere.getByText(`Adesso: 2. Adesione di ${SOCIETA}`)).toBeVisible();
    await expect(daChiudere.getByText("Si stampa il foglio, separato dall'incarico, e si fa firmare.")).toBeVisible();
    const [adesione] = await Promise.all([sara.waitForEvent("popup"), daChiudere.getByRole("link", { name: "Stampa l'adesione" }).click()]);
    await expect(adesione.getByRole("heading", { level: 1, name: "Condizioni dell'adesione" })).toBeVisible();
    await expect(adesione.getByText("Foglio separato dall'incarico di gestione")).toBeVisible();
    await expect(adesione.getByRole("definition")).toHaveText([
      `${SOCIETA}, P. IVA ${PIVA_DELLA_GLICINI}, rappresentata da Andrea Conti`,
      "Proprietà",
      `${LA_CASA}, Bologna`,
      "da definire",
      "da definire",
    ]);
    await expect(adesione.getByTestId("riga-di-firma")).toHaveCount(1);
    await expect(adesione.getByTestId("riga-di-firma").locator("p").first()).toHaveText(`${SOCIETA}, P. IVA ${PIVA_DELLA_GLICINI}, rappresentata da Andrea Conti`);
    await expect(adesione.getByText("Testo in attesa del parere legale.")).toBeVisible();
    await senzaErroriDiAccessibilita(adesione);
    await schermata(adesione, "p3-s2-4-foglio-dell-adesione");
    await adesione.close();

    // Andrea firma, Sara segna. In cima: «Via dei Glicini 8 è attiva». Andrea non ha l'account: «Adesione attiva» parte
    // con l'account (3c).
    await daChiudere.getByRole("button", { name: `Firmata da Andrea Conti per ${SOCIETA}` }).click();
    await expect(
      sara.getByText(`Adesione di ${SOCIETA} firmata. ${LA_CASA} è attiva: i clienti la vedono da oggi. Il messaggio «Adesione attiva» partirà con l'account.`),
    ).toBeVisible();
    await expect(daChiudere.getByText(`Firmata da Andrea Conti il ${breve(OGGI)}, al banco`)).toBeVisible();
    await expect(daChiudere.getByText("Adesso: 3. Informativa")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-4-attiva");

    // 5. Sara consegna ad Andrea l'informativa.
    await daChiudere.getByRole("button", { name: "Informativa consegnata" }).click();
    await expect(sara.getByText("Andrea Conti ha ricevuto l'informativa.")).toBeVisible();
    await expect(daChiudere.getByText(`Consegnata il ${breve(OGGI)}, al banco`)).toBeVisible();
    await expect(daChiudere.getByText("3 di 4 fatte · la casa è attiva da oggi")).toBeVisible();
    await expect(daChiudere.getByText("Adesso: 4. Accesso")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);

    // «Crea l'account»: spunta la sua carta d'identità e scrive andrea.conti@esempio.it; Andrea legge il codice arrivato
    // per email e Sara lo scrive. All'email arriva «Adesione attiva».
    await daChiudere.getByRole("link", { name: "Crea l'account" }).click();
    const crea = sara.getByRole("dialog", { name: "Crea l'account di Andrea Conti" });
    await crea.getByLabel("Ho controllato il documento d'identità di Andrea Conti").check();
    await crea.getByLabel("Email o cellulare").fill(EMAIL_DI_ANDREA);
    await crea.getByRole("button", { name: "Manda il codice" }).click();
    await expect(crea.getByText(`Il codice è partito verso ${EMAIL_DI_ANDREA}.`, { exact: false })).toBeVisible();
    // Fine del pezzo 3, Sara simulata: «ad Andrea», non «a Andrea».
    await expect(crea.getByText("Chiedi ad Andrea di leggertelo", { exact: false })).toBeVisible();
    const posta = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    // Prima un codice sbagliato: l'account non nasce e restano 2 tentativi.
    const codice = await ultimoCodice(posta, EMAIL_DI_ANDREA, "codice-account");
    await crea.getByLabel("Codice di 6 cifre").fill(codice === "000000" ? "111111" : "000000");
    await crea.getByRole("button", { name: "Crea l'account" }).click();
    await expect(crea.getByText("Il codice non corrisponde. Restano 2 tentativi.")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-5-codice-sbagliato");
    await crea.getByLabel("Codice di 6 cifre").fill(codice);
    await crea.getByRole("button", { name: "Crea l'account" }).click();
    await expect(sara.getByText(`Account creato: Andrea entra con un codice all'email ${EMAIL_DI_ANDREA}. È partita l'email «Adesione attiva».`)).toBeVisible();
    await expect(daChiudere.getByText(`Qui è tutto fatto. ${LA_CASA} è attiva da oggi.`)).toBeVisible();
    await expect(daChiudere.getByText("4 di 4 fatte · la casa è attiva da oggi")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-5-account-creato");
    expect(await ultimoMessaggio(posta, EMAIL_DI_ANDREA, "adesione-attiva")).toContain(
      `l'adesione di ${SOCIETA} a ƎE è attiva, per ${LA_CASA}, Bologna.`,
    );

    // 6. Andrea entra con il codice: vede Via dei Glicini 8 «per Glicini Immobiliare S.r.l.» e i dati della società.
    const telefono = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    await telefono.goto("/entra");
    await chiediIlCodice(telefono, EMAIL_DI_ANDREA);
    await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, EMAIL_DI_ANDREA));
    await telefono.getByRole("button", { name: "Entra" }).click();
    await passaIlBenvenuto(telefono);
    await telefono.getByRole("link", { name: "Cosa vedi in Connetto" }).click();
    const sue = telefono.getByRole("region", { name: "Le tue case" });
    await expect(sue.getByRole("link")).toHaveCount(1);
    await expect(sue.getByRole("link")).toContainText(`per ${SOCIETA}`);
    const datiDellaGlicini = telefono.getByRole("region", { name: SOCIETA });
    await expect(datiDellaGlicini.getByText("La rappresenti tu: vedi i suoi dati.")).toBeVisible();
    await expect(datiDellaGlicini.getByRole("definition").first()).toHaveText(PIVA_DELLA_GLICINI);
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p3-s2-6-andrea-la-vede");

    // La scheda dice «Attiva»; in «Modifiche» di Andrea l'informativa.
    await sara.goto(`/lavoro/case/${ID_CASA}`);
    await expect(sara.getByText("Attiva", { exact: true })).toBeVisible();
    await expect(sara.getByRole("region", { name: /^Per attivarla/ })).toHaveCount(0);

    // 7. Nella pagina della Glicini: «Adesione: attiva dal … · firmata da Andrea Conti».
    await sara.goto(`/lavoro/societa/${ID_GLICINI}`);
    await expect(sara.getByText(`Adesione: attiva dal ${inLettere(OGGI)} · firmata da Andrea Conti`)).toBeVisible();
    await expect(sara.getByRole("region", { name: "Modifiche" }).getByText(/^Adesione firmata da Andrea Conti per la società, segnata da Sara Bianchi/)).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-7-pagina-della-glicini");
  });
});
