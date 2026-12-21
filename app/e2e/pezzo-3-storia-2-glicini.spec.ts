import { expect, test } from "@playwright/test";
import { database, PIVA_DELLA_GLICINI, saraEntra, schermata, senzaErroriDiAccessibilita, togliLaGlicini, VIA_DEI_GLICINI } from "./aiuto.ts";

// Storia 2 del pezzo 3 in docs/storie-di-prova.md, «Andrea Conti firma per la Glicini Immobiliare», passi 1–3 (sessione
// 3a), nel browser, sull'app costruita (build-prova). L'orologio è quello vero: venerdì 22 gennaio 2027 diventa oggi, la
// rappresentanza di Andrea dal 15 gennaio diventa sei giorni fa e la visura del 18 tre giorni fa; Giulia Neri la
// rappresentava fino al giorno prima. All'inizio, creati dalla prova senza toccare Via dei Tigli 14: Via dei Glicini 8,
// non ancora attiva, della Glicini Immobiliare S.r.l.; inquilino Davide Russo, locazione dal 1° febbraio 2027 a 800 €.
// Andrea non ha un account. L'adesione della società (passo 4) arriva con la 3b.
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
    await db.query("insert into locazione (id, casa_id, agenzia_id, dal, canone) values ($1, $2, $3, '2027-02-01', 80000)", [ID_LOCAZIONE, ID_CASA, agenzia]);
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

  test("passi 1–3: «Al banco» del rappresentante, il foglio intestato alla società e «Firmato da Andrea Conti per …»", async ({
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
    await expect(sara.getByText(`Firmato da Andrea Conti per ${SOCIETA} L'incarico è firmato da tutti.`)).toBeVisible();
    await expect(daChiudere.getByText("Qui è tutto fatto. Per attivare la casa manca l'adesione della proprietà.")).toBeVisible();
    await expect(daChiudere.getByRole("button", { name: "Salva i dati" })).toHaveCount(0);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p3-s2-3-firmato-da-andrea");

    // La scheda: l'incarico è firmato, manca l'adesione (3b); la casa resta «Non ancora attiva».
    await sara.goto(`/lavoro/case/${ID_CASA}`);
    await expect(sara.getByText("Non ancora attiva.")).toBeVisible();
    await expect(sara.getByRole("region", { name: "Per attivarla manca 1 cosa" })).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
  });
});
