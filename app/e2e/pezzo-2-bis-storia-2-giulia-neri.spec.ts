import { expect, type Browser, type Page, test } from "@playwright/test";
import {
  apriLaPersona,
  chiediIlCodice,
  database,
  PIVA_DELLA_GLICINI,
  saraEntra,
  schermata,
  senzaErroriDiAccessibilita,
  togliLaGlicini,
  ultimoCodice,
  VIA_DEI_GLICINI,
} from "./aiuto.ts";
import { alGiorno, dalGiorno, giornoConIlPrimo } from "../src/guardiano/parole.ts";

// Storia 2 del pezzo 2-bis in docs/storie-di-prova.md, «Giulia Neri non rappresenta più la Glicini e non vede più la
// casa», passi 1–8, nel browser, sull'app costruita (build-prova), dalla sessione 2-bis c. L'orologio è quello vero: le
// date della storia (martedì 19 gennaio 2027, il cambio dal 15 gennaio, la visura del 18) diventano oggi, quattro giorni
// fa e ieri. All'inizio, creati dalla prova senza toccare Via dei Tigli 14: Via dei Glicini 8 attiva, della Glicini
// Immobiliare S.r.l. dal 1° febbraio 2026, rappresentata da Giulia Neri dal 1° marzo 2026 (visura camerale); la
// locazione in corso dal 1° aprile 2026 con Davide Russo. Giulia, Davide e Andrea Conti hanno un account.
// Dalla sessione 4c «Cosa vedi» è diventata la casa vera: Giulia, Andrea e Davide ne hanno una sola e ci entrano diretti,
// e al passo 5 Giulia legge fino a quando ha rappresentato la società. La locazione è senza canone: qui non conta.
const SOCIETA = "Glicini Immobiliare S.r.l.";
const ID_GLICINI = "00000000-0000-4000-8000-0000000007a1";
const ID_CASA = "00000000-0000-4000-8000-0000000007b1";
const ID_LOCAZIONE = "00000000-0000-4000-8000-0000000007c1";
const ID_RAPPRESENTANZA = "00000000-0000-4000-8000-0000000007d1";
const PERSONE = [
  { id: "00000000-0000-4000-8000-0000000007e1", nome: "Giulia", cognome: "Neri", email: "giulia.neri@esempio.it" },
  { id: "00000000-0000-4000-8000-0000000007e2", nome: "Andrea", cognome: "Conti", email: "andrea.conti@esempio.it" },
  { id: "00000000-0000-4000-8000-0000000007e3", nome: "Davide", cognome: "Russo", email: "davide.russo@esempio.it" },
] as const;
const [GIULIA, ANDREA, DAVIDE] = PERSONE;

// Le date, da oggi a Roma.
const OGGI = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
const giorniFa = (n: number) => {
  const d = new Date(`${OGGI}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const CAMBIO = giorniFa(4);
const FINE_DI_GIULIA = giorniFa(5);
const VISURA = giorniFa(1);
// «15 gennaio 2027»; nelle pagine di lavoro il primo del mese è «1° marzo 2026», in quelle dei clienti «1 marzo 2026»
// come le altre date della pagina provvisoria; «14/01/2027».
const perIlCliente = (giorno: string) =>
  new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${giorno}T00:00:00Z`));
const lungo = (giorno: string) => perIlCliente(giorno).replace(/^1 /, "1° ");
const breve = (giorno: string) => `${giorno.slice(8, 10)}/${giorno.slice(5, 7)}/${giorno.slice(0, 4)}`;
const esatto = (testo: string) => new RegExp(`^${testo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

async function preparaLaGlicini() {
  await togliLaGlicini();
  await database(async (db) => {
    const sara = await db.query<{ id: string; agenzia: string }>(
      `select l.id, l.agenzia_id as agenzia from account_di_lavoro l join account a on a.account_di_lavoro_id = l.id
       where a.email = 'sara.bianchi@ee-esempio.it'`,
    );
    const { id: daSara, agenzia } = sara.rows[0] ?? { id: "", agenzia: "" };
    await db.query("begin");
    await db.query(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
       values ($1, $2, $3, $4, 'Via Riva di Reno', '40', 'Bologna')`,
      [ID_GLICINI, agenzia, SOCIETA, PIVA_DELLA_GLICINI],
    );
    await db.query(
      `insert into casa (id, agenzia_id, via, civico, comune, attiva_dal) values ($1, $2, $3, '8', 'Bologna', '2020-06-01')`,
      [ID_CASA, agenzia, VIA_DEI_GLICINI],
    );
    for (const p of PERSONE) {
      await db.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, $3, $4)", [p.id, agenzia, p.nome, p.cognome]);
      await db.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [p.id, p.email]);
    }
    await db.query(
      `insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, '2026-02-01', 'societa')`,
      [ID_CASA, ID_GLICINI, agenzia],
    );
    await db.query("insert into locazione (id, casa_id, agenzia_id, dal) values ($1, $2, $3, '2026-04-01')", [ID_LOCAZIONE, ID_CASA, agenzia]);
    await db.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2026-04-01')", [
      ID_LOCAZIONE,
      DAVIDE.id,
      agenzia,
    ]);
    await db.query(
      `insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, documento, documento_del)
       values ($1, $2, $3, $4, '2026-03-01', 'visura-camerale', '2026-03-01')`,
      [ID_RAPPRESENTANZA, ID_GLICINI, GIULIA.id, agenzia],
    );
    await db.query(
      `insert into fatto (il, voce, tipo, fonte, da_lavoro_id, societa_id, rappresentante_id) values
         ('2026-03-02 10:00+01', 'dati-della-societa', 'societa-creata', 'banco', $1, $2, null),
         ('2026-03-02 10:05+01', 'dati-della-societa', 'rappresentante-dal', 'banco', $1, $2, $3)`,
      [daSara, ID_GLICINI, ID_RAPPRESENTANZA],
    );
    await db.query("commit");
  });
}

// Un cliente entra con il codice, dalla pagina d'accesso, e trova la sua casa.
async function entraNellaCasa(browser: Browser, email: string) {
  const contesto = await browser.newContext({ baseURL: "http://localhost:3100" });
  const pagina = await contesto.newPage();
  const posta = await contesto.newPage();
  await pagina.goto("/entra");
  await chiediIlCodice(pagina, email);
  await pagina.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, email));
  await pagina.getByRole("button", { name: "Entra" }).click();
  await expect(pagina).toHaveURL(/\/casa$/);
  await expect(laCasa(pagina)).toBeVisible();
  return { contesto, pagina };
}

// Tutto il testo della casa, per confrontare due momenti o due persone.
const testoDi = async (pagina: Page) => (await pagina.getByRole("main").innerText()).replace(/\s+/g, " ").trim();
const laCasa = (pagina: Page) => pagina.getByRole("main").getByText(`${VIA_DEI_GLICINI} 8, Bologna`, { exact: true });

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 2-bis, storia 2. Giulia Neri non rappresenta più la Glicini e non vede più la casa", () => {
  test.beforeAll(preparaLaGlicini);
  test.afterAll(togliLaGlicini);
  // La prova in fondo parte da quello che la storia ha lasciato: Andrea rappresentante dal giorno del cambio.
  test.describe.configure({ mode: "serial" });

  test("passi 1–8: il cambio in un passo solo, con il documento; Giulia non vede più niente, Andrea vede quello che vedeva lei", async ({
    browser,
  }) => {
    // 1. Giulia entra con il codice: trova Via dei Glicini 8, «per Glicini Immobiliare S.r.l.», e i dati della società che
    // rappresenta.
    const giulia = await entraNellaCasa(browser, GIULIA.email);
    await expect(giulia.pagina.getByText(`per ${SOCIETA}`, { exact: true })).toBeVisible();
    const datiDellaGlicini = giulia.pagina.getByRole("region", { name: SOCIETA });
    await expect(datiDellaGlicini.getByText("La rappresenti tu: vedi i suoi dati.")).toBeVisible();
    await expect(datiDellaGlicini.getByRole("definition")).toHaveText([
      PIVA_DELLA_GLICINI,
      "Via Riva di Reno 40, Bologna",
      "Giulia Neri, dal 1° marzo 2026controllata su visura camerale del 1° marzo 2026",
    ]);
    await senzaErroriDiAccessibilita(giulia.pagina);
    await schermata(giulia.pagina, "2bis-s2-1-giulia-la-casa");
    // La casa da sola, senza i dati della società sotto.
    await giulia.pagina.goto(`/casa/${ID_CASA}`);
    const casaVistaDaGiulia = await testoDi(giulia.pagina);
    expect(casaVistaDaGiulia).toMatch(/Davide Russo/);
    await giulia.pagina.goto("/casa");

    // Davide prima del cambio, per il passo 8.
    const davide = await entraNellaCasa(browser, DAVIDE.email);
    const davidePrima = await testoDi(davide.pagina);

    // 2. Sara scrive «glicini» e apre la pagina della società dal gruppo «Società»: sotto, «rappresentata da Giulia Neri».
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill("glicini");
    const risultati = sara.getByRole("region", { name: "Risultati della ricerca" });
    const laGlicini = risultati.getByRole("list", { name: "Società" }).getByRole("link");
    await expect(laGlicini).toHaveAccessibleName(
      esatto(`${SOCIETA} P. IVA ${PIVA_DELLA_GLICINI} · possiede ${VIA_DEI_GLICINI} 8, Bologna · rappresentata da Giulia Neri`),
    );
    await laGlicini.click();
    await expect(sara.getByRole("heading", { level: 1, name: SOCIETA })).toBeVisible();
    const rappresentante = sara.getByRole("region", { name: "Rappresentante" });
    await expect(rappresentante.getByRole("paragraph").first()).toHaveText("Giulia Neri · dal 1° marzo 2026 · controllata su visura camerale");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s2-2-pagina-della-societa");

    // 3. «Cambia rappresentante»: sceglie Andrea Conti, scrive la data del cambio e prova a salvare senza il documento.
    await rappresentante.getByRole("link", { name: "Cambia rappresentante" }).click();
    const foglio = sara.getByRole("dialog", { name: `Cambia rappresentante di ${SOCIETA}` });
    await expect(foglio.getByText("Oggi la rappresenta Giulia Neri: con il nuovo, si chiude il giorno prima.")).toBeVisible();
    await foglio.getByLabel("Chi la rappresenta: cerca fra le persone dell'agenzia").fill("andrea conti");
    await expect(foglio.getByRole("status")).toHaveText("1 persona trovata");
    await foglio.getByRole("button", { name: "Scegli Andrea Conti" }).click();
    // Prova con i clienti simulati della 2-bis d: con la sola tastiera, dopo «Scegli» il fuoco restava nel vuoto.
    await expect(foglio.getByLabel("Da che giorno la rappresenta")).toBeFocused();
    await expect(foglio.getByLabel("Da che giorno la rappresenta")).toHaveAttribute("max", OGGI);
    await foglio.getByLabel("Da che giorno la rappresenta").fill(CAMBIO);
    await foglio.getByLabel("Data del documento").fill(VISURA);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s2-3-cambia-rappresentante");
    await foglio.getByRole("button", { name: "Salva" }).click();
    const riepilogo = foglio.getByRole("alert");
    await expect(riepilogo).toHaveText("C'è un campo da correggere: è segnato qui sotto.");
    await expect(riepilogo).toBeFocused();
    await expect(foglio.getByRole("group", { name: "Su quale documento l'hai controllato" })).toHaveAccessibleDescription(
      "Scegli su quale documento l'hai controllato: senza, il rappresentante non si salva.",
    );
    await expect(foglio.getByLabel("Da che giorno la rappresenta")).toHaveValue(CAMBIO);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s2-3-senza-documento");
    await foglio.getByLabel("Visura camerale").check();
    // I messaggi arrivati a Giulia (il codice e l'avviso dell'accesso del passo 1) e ad Andrea, prima di salvare.
    const messaggiA = async () => {
      const posta = await banco.newPage();
      await posta.goto("/prova/codici");
      const quanti = await Promise.all([GIULIA, ANDREA].map((chi) => posta.locator(`li[data-a="${chi.email}"]`).count()));
      await posta.close();
      return quanti;
    };
    const messaggiPrima = await messaggiA();
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(sara.getByText("Rappresentante salvato.")).toBeVisible();

    // 4. La pagina dice «Andrea Conti · dal …»; nelle modifiche resta Giulia, dal 1° marzo 2026 al giorno prima, con chi
    // e quando. Nessun messaggio parte per il cambio.
    await expect(rappresentante.getByRole("paragraph").first()).toHaveText(`Andrea Conti · dal ${lungo(CAMBIO)} · controllata su visura camerale`);
    await expect(sara.getByRole("region", { name: "Modifiche" }).getByRole("listitem")).toHaveText([
      new RegExp(`^Rappresentante: Andrea Conti dal ${lungo(CAMBIO)}, scritto da Sara Bianchi il `),
      new RegExp(`^Giulia Neri, dal 1° marzo 2026 al ${lungo(FINE_DI_GIULIA)}: non la rappresenta più\\. Scritto da Sara Bianchi il `),
      /^Rappresentante: Giulia Neri dal 1° marzo 2026, scritto da Sara Bianchi il /,
      /^Società creata da Sara Bianchi il /,
    ]);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s2-4-andrea-rappresentante");
    expect(await messaggiA()).toEqual(messaggiPrima);

    // 5. Giulia ricarica: Via dei Glicini 8 non c'è più, né i dati della società; l'indirizzo della casa dà «Casa non
    // trovata».
    await giulia.pagina.reload();
    await expect(laCasa(giulia.pagina)).toHaveCount(0);
    await expect(
      giulia.pagina.getByText(
        `Fino ${alGiorno(FINE_DI_GIULIA)} rappresentavi ${SOCIETA}: da allora le sue case non le vedi più. Se non è giusto, chiama ƎE.`,
        { exact: true },
      ),
    ).toBeVisible();
    await expect(giulia.pagina.getByRole("region", { name: SOCIETA })).toHaveCount(0);
    await senzaErroriDiAccessibilita(giulia.pagina);
    await schermata(giulia.pagina, "2bis-s2-5-giulia-senza-la-casa");
    const risposta = await giulia.pagina.goto(`/casa/${ID_CASA}`);
    expect(risposta?.status()).toBe(404);
    await expect(giulia.pagina.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();
    await giulia.contesto.close();

    // 6. Sara apre la pagina di Giulia: sotto il nome «rappresentava … fino al …»; in «Cosa vede Giulia in Connetto»,
    // che non vede più niente di questa casa né i dati della società.
    await apriLaPersona(sara, "giulia neri", "Giulia Neri");
    await expect(sara.getByTestId("chi-e-dove")).toHaveText(`rappresentava ${SOCIETA} fino al ${breve(FINE_DI_GIULIA)}`);
    const cosaVede = sara.getByRole("region", { name: "Cosa vede Giulia in Connetto" });
    await expect(cosaVede.getByRole("listitem")).toHaveText([
      `${VIA_DEI_GLICINI} 8, Bologna · proprietà, per ${SOCIETA}, che rappresentava fino al ${breve(FINE_DI_GIULIA)}Non vede più niente di questa casa.`,
      `${SOCIETA} · la rappresentava fino al ${breve(FINE_DI_GIULIA)}Non vede più i dati della società.`,
      /^Di sé/,
    ]);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s2-6-pagina-di-giulia");

    // 7. Andrea entra con il codice: vede Via dei Glicini 8 come la vedeva Giulia, anche la locazione cominciata nel 2026,
    // e i dati della Glicini, con Giulia fra chi l'ha rappresentata prima.
    const andrea = await entraNellaCasa(browser, ANDREA.email);
    await expect(andrea.pagina.getByText(`per ${SOCIETA}`, { exact: true })).toBeVisible();
    await expect(andrea.pagina.getByRole("region", { name: SOCIETA }).getByRole("definition")).toHaveText([
      PIVA_DELLA_GLICINI,
      "Via Riva di Reno 40, Bologna",
      /^Andrea Conti/,
    ]);
    await expect(andrea.pagina.getByRole("region", { name: SOCIETA }).getByRole("listitem")).toHaveText([
      `Andrea Conti, ${dalGiorno(CAMBIO)}controllata su visura camerale del ${giornoConIlPrimo(VISURA)}`,
      `Giulia Neri, dal 1° marzo 2026 ${alGiorno(FINE_DI_GIULIA)}controllata su visura camerale del 1° marzo 2026`,
    ]);
    await senzaErroriDiAccessibilita(andrea.pagina);
    await schermata(andrea.pagina, "2bis-s2-7-andrea-la-casa");
    await andrea.pagina.goto(`/casa/${ID_CASA}`);
    expect(await testoDi(andrea.pagina)).toBe(casaVistaDaGiulia);
    await senzaErroriDiAccessibilita(andrea.pagina);
    await andrea.contesto.close();

    // 8. Davide: per lui non cambia niente, e non vede chi rappresenta la società.
    await davide.pagina.reload();
    expect(await testoDi(davide.pagina)).toBe(davidePrima);
    expect(await davide.pagina.content()).not.toMatch(/Giulia|Neri|Andrea|Conti|rappresent/);
    await senzaErroriDiAccessibilita(davide.pagina);
    await schermata(davide.pagina, "2bis-s2-8-davide-la-casa");
    await davide.contesto.close();
    await banco.close();
  });

  test("prova normale: «Non la rappresenta più» da ieri, poi «Aggiungi il rappresentante» con nome e cognome, che trova Giulia", async ({
    browser,
  }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    await sara.goto(`/lavoro/societa/${ID_GLICINI}`);
    const rappresentante = sara.getByRole("region", { name: "Rappresentante" });

    // «Non la rappresenta più» da ieri: Andrea la rappresentava fino all'altro ieri; per la società nessuno vede niente.
    await rappresentante.getByRole("link", { name: "Non la rappresenta più" }).click();
    const fine = sara.getByRole("dialog", { name: `Andrea Conti non rappresenta più ${SOCIETA}` });
    await expect(fine.getByLabel("Da che giorno non la rappresenta più")).toHaveAttribute("max", OGGI);
    await fine.getByLabel("Da che giorno non la rappresenta più").fill(giorniFa(1));
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-non-la-rappresenta-piu");
    await fine.getByRole("button", { name: "Salva" }).click();
    await expect(sara.getByText("Salvato: la società non ha più un rappresentante.")).toBeVisible();
    await expect(rappresentante.getByText("Nessun rappresentante: per la società non vede niente nessuno.")).toBeVisible();
    await expect(rappresentante.getByRole("link", { name: "Non la rappresenta più" })).toHaveCount(0);
    await expect(sara.getByRole("region", { name: "Modifiche" }).getByRole("listitem").first()).toHaveText(
      new RegExp(`^Andrea Conti, dal ${lungo(CAMBIO)} al ${lungo(giorniFa(2))}: non la rappresenta più\\. Scritto da Sara Bianchi il `),
    );
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-nessun-rappresentante");

    // «Aggiungi il rappresentante», con nome e cognome: Connetto trova Giulia Neri e chiede se è lei. Lo è: da oggi,
    // controllata su un altro documento.
    await rappresentante.getByRole("link", { name: "Aggiungi il rappresentante" }).click();
    const foglio = sara.getByRole("dialog", { name: `Aggiungi il rappresentante di ${SOCIETA}` });
    await foglio.getByText("Non c'è? Aggiungi una persona nuova").click();
    await foglio.getByLabel("Nome", { exact: true }).fill("Giulia");
    await foglio.getByLabel("Cognome", { exact: true }).fill("Neri");
    await foglio.getByRole("button", { name: "Avanti" }).click();
    const domanda = foglio.getByRole("alert");
    await expect(domanda).toHaveText(
      `In Connetto c'è già Giulia Neri · rappresentava ${SOCIETA} fino al ${breve(FINE_DI_GIULIA)}. È la stessa persona?`,
    );
    await expect(domanda).toBeFocused();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-rappresentante-omonimo");
    await foglio.getByRole("button", { name: "Sì, usa questa" }).click();
    await expect(foglio.getByLabel("Da che giorno la rappresenta")).toBeFocused();
    await foglio.getByLabel("Da che giorno la rappresenta").fill(OGGI);
    await foglio.getByLabel("Altro documento").check();
    await foglio.getByLabel("Quale documento").fill("verbale dell'assemblea dei soci");
    await foglio.getByLabel("Data del documento").fill(OGGI);
    await senzaErroriDiAccessibilita(sara);
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(sara.getByText("Rappresentante salvato.")).toBeVisible();
    await expect(rappresentante.getByRole("paragraph").first()).toHaveText(
      `Giulia Neri · dal ${lungo(OGGI)} · controllata su verbale dell'assemblea dei soci`,
    );
    expect(await database(async (db) => (await db.query("select 1 from persona where nome = 'Giulia' and cognome = 'Neri'")).rowCount)).toBe(1);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-giulia-di-nuovo");
    await banco.close();
  });
});
