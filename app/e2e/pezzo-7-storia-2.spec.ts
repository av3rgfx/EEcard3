import { type Browser, expect, type Page, type Route, test } from "@playwright/test";
import { contoInventato, ibanInventato } from "../prova/iban-inventati.ts";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { giroDellaNotte } from "../src/notte/notte.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, saraEntra, TELEFONO } from "./aiuto.ts";

// Storia 2 del pezzo 7 (docs/storie-di-prova.md): è arrivato di meno, e il resto si conferma una volta sola. Aprile 2027 dall'inizio alla fine, di fila
// (sessione 7m), nella casa della storia 1 con marzo già pagato, in un database suo che alla fine sparisce. Solo dati inventati.
const PORTA = 3140;
const APP = `http://localhost:${String(PORTA)}`;
const [MARZO, APRILE] = ["2027-03-01", "2027-04-01"] as const;
const [LUCA, ANNA, MARTA, PAOLO] = ["luca.benassi@esempio.it", "anna.galli@esempio.it", "marta.ferri@esempio.it", "paolo.gentile@esempio.it"] as const;
const [LA_CASA, LA_SCHEDA] = [`/casa/${ID_TIGLI}`, `/lavoro/case/${ID_TIGLI}`];
const DOPO_GLI_8_SECONDI = { timeout: 12_000 };
const IL_TEMPO_DI_LEGGERE = 900;

test.use({ baseURL: APP, viewport: COMPUTER, actionTimeout: 10_000 });
test.describe.configure({ mode: "serial", timeout: 120_000 });
test.describe("Pezzo 7, storia 2. È arrivato di meno, e il resto si conferma una volta sola", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  const leggi = async (testo: string) => (await prova.pool.query<Record<string, unknown>>(testo)).rows;
  const il = async (quando: string) => {
    await spegni();
    spegni = await accendiAllOra(`2027-04-${quando}:00+02:00`, PORTA);
  };
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await pool.query("update account set benvenuto_visto_il = now()");
    await pool.query(`begin; set local session_replication_role = replica; truncate canone_del_mese cascade; update casa set attiva_dal = '${MARZO}';
      update incarico set dove_paga = 'bonifico-proprietario', parziali = false, numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null; commit`);
    await contoInventato(pool, ID_AGENZIA, { persona: idDi("proprietario") }, { iban: ibanInventato("MARTA 1"), intestatario: "Marta Ferri", giorno: "2027-02-20", da: idDi("operatore") });
    for (const mese of [MARZO, APRILE]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
    await arrivaIn(pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-05T08:42:00Z" });
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const main = (pagina: Page) => pagina.getByRole("main");
  const entra = async (browser: Browser, chi: string) => {
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, chi);
    await pagina.waitForURL(/\/casa(\/|$)/);
    await pagina.goto(LA_CASA);
    return pagina;
  };
  const banco = async (browser: Browser) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: COMPUTER });
    const pagina = await contesto.newPage();
    await saraEntra(pagina, contesto);
    return pagina;
  };
  const premi = async (pagina: Page, nome: string | RegExp) => {
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: nome, exact: true }).click();
  };
  // Luca manda il PDF della sua banca. Se Connetto avesse un dubbio sulla cifra, qui si vedrebbe.
  const manda = async (luca: Page, cifra: string) => {
    await luca.getByRole("link", { name: "Carica la contabile" }).click();
    await luca.locator("input[type=file]").setInputFiles({ name: "bonifico.pdf", mimeType: "application/pdf", buffer: unPdf({ testo: `Bonifico di ${cifra} EUR a Marta Ferri, affitto aprile 2027` }) });
    await expect(luca.getByText(`Nel documento c'è l'importo: ${cifra}\u00a0€.`)).toBeVisible({ timeout: 20_000 });
    await expect(luca.getByText("Hai scelto il file giusto?")).toHaveCount(0);
    await premi(luca, "Invia a Marta Ferri");
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible({ timeout: 20_000 });
  };
  const arrivi = async () => (await leggi("select a.importo::int as importo from arrivo a join parte_dell_incasso p on p.arrivo_id = a.id join canone_del_mese k on k.id = p.canone_del_mese_id where k.mese = '2027-04-01' order by a.registrato_il")).map((r) => r["importo"]);
  const risposte = async () => (await leggi("select r.risposta from contabile_di_chi_abita b left join risposta_alla_contabile r on r.contabile_id = b.id order by b.inviata_il")).map((r) => r["risposta"]);
  // A chi è arrivato che cosa, dalla finta posta di oggi. I codici, gli avvisi d'accesso e quelli della passkey non contano.
  const laPosta = async (browser: Browser) => {
    const pagina = await browser.newPage({ baseURL: APP });
    await pagina.goto("/prova/codici");
    const tutti = await pagina.locator("li[data-a]").evaluateAll((righe) => righe.map((r) => `${r.getAttribute("data-a") ?? ""} ${r.getAttribute("data-tipo") ?? ""}`));
    await pagina.close();
    return tutti.filter((m) => !/ (codice|avviso-accesso|passkey)/.test(m)).toSorted();
  };

  test("1 e 2. Luca ha mandato solo il canone; mercoledì Marta scrive 1.180,00 € e legge che ne mancano 95,00 prima di confermare", async ({ browser }) => {
    await il("07T18:20");
    const marta = await entra(browser, MARTA);
    await expect(marta.getByRole("heading", { name: "Hai visto i soldi di aprile sul tuo conto?" })).toBeVisible();
    await marta.getByRole("link", { name: "È arrivato di meno" }).click();
    await marta.getByRole("textbox", { name: "Quanto è arrivato sul conto?" }).fill("1.180,00");
    await expect(marta.getByRole("status").filter({ hasText: "mancano ancora" })).toContainText(/Per aprile mancano ancora\s*95,00\s€/);
    expect(await arrivi()).toEqual([]);
    await guarda(marta, "p7-s2-2-di-meno");
    // Senza contabili, in una casa con due inquilini: non le si chiede di chi sono.
    await expect(marta.getByRole("radio")).toHaveCount(0);
    await premi(marta, /^Conferma 1\.180,00\s€$/);
    await expect(main(marta).getByText("Hai confermato 1.180,00 € per aprile, il 7 aprile.")).toBeVisible(DOPO_GLI_8_SECONDI);
    expect(await arrivi()).toEqual([118_000]);
    await marta.context().close();
  });

  test("3 e 4. La contabile di quei soldi arriva dopo: «È quello che ho già confermato», e restano 95,00 €, non zero", async ({ browser }) => {
    await il("07T21:10");
    const luca = await entra(browser, LUCA);
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Aprile: manca ancora una parte");
    await manda(luca, "1.180,00");
    const marta = await entra(browser, MARTA);
    const domanda = marta.getByRole("group", { name: "Sono gli stessi soldi?" });
    await expect(domanda).toContainText("Hai già confermato 1.180,00 € per aprile, il 7 aprile.");
    await premi(marta, "È quello che ho già confermato");
    await expect.poll(risposte, DOPO_GLI_8_SECONDI).toEqual(["gia-confermato"]);
    expect(await arrivi()).toEqual([118_000]);
    await expect(marta.getByRole("heading", { name: "Vedi altri 95,00 € di aprile sul tuo conto?" })).toBeVisible();
    await guarda(marta, "p7-s2-3-marta-dopo");
    await marta.context().close();

    await luca.goto(LA_CASA);
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Aprile: manca ancora una parte");
    await expect(main(luca)).toContainText("95,00 €");
    await expect(luca.getByRole("region", { name: "Dove pagare: con bonifico a Marta Ferri" })).toBeVisible();
    // Senza rimproveri.
    await expect(main(luca)).not.toContainText(/ritardo|scadut|sollecit|insolut|moros/i);
    await guarda(luca, "p7-s2-4-luca-una-parte");
    await luca.context().close();

    const sara = await banco(browser);
    await sara.goto(LA_SCHEDA);
    await expect(sara.getByRole("region", { name: "In affitto: Luca Benassi e Anna Galli" })).toContainText("95,00 €");
    await sara.context().close();
  });

  test("5. Giovedì Luca manda i 95,00 € e la seconda contabile; né la notte né nei giorni dopo gli parte un sollecito", async ({ browser }) => {
    await il("08T19:30");
    const luca = await entra(browser, LUCA);
    await manda(luca, "95,00");
    await luca.goto(LA_CASA);
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Aprile: contabile inviata a Marta Ferri");
    await guarda(luca, "p7-s2-5-seconda-contabile");
    await luca.context().close();
    expect(await risposte()).toEqual(["gia-confermato", null]);
    expect(await laPosta(browser)).toEqual([`${MARTA} contabile-da-confermare`]);
    for (const notte of ["09", "10", "11", "12"]) {
      const giro = await giroDellaNotte(prova.db, `2027-04-${notte}`);
      expect(giro.esito === "girato" && giro.compiti.filter((c) => c.esito === "errore" || c.lasciate > 0)).toEqual([]);
    }
    expect(await laPosta(browser)).toEqual([`${MARTA} contabile-da-confermare`]);
  });

  test("6. Lunedì Sara scrive la telefonata di Marta, e nello stesso istante Marta preme «Ricevuto»: ne resta uno, e chi arriva secondo legge perché", async ({ browser }) => {
    await il("12T10:00");
    const [sara, marta] = [await banco(browser), await entra(browser, MARTA)];
    await sara.goto(LA_SCHEDA);
    await sara.getByRole("link", { name: "Soldi arrivati a Marta Ferri" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Soldi arrivati a Marta Ferri" })).toBeVisible();
    await sara.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await sara.getByRole("radio", { name: /^È arrivato tutto/ }).check();
    await sara.getByRole("radio", { name: /^Me l'ha detto/ }).check();
    await sara.getByRole("radio", { name: "Al telefono" }).check();
    const scritti = sara.getByRole("group", { name: "Questi soldi sono già scritti?" });
    await expect(scritti).toContainText("1.180,00 € arrivati a Marta Ferri, per aprile");
    await sara.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await scritti.getByRole("checkbox", { name: "Sono altri soldi" }).check();
    await guarda(sara, "p7-s2-6-sara-prima");
    await sara.setViewportSize(COMPUTER);

    // Le due richieste si aspettano, e arrivano al server insieme.
    let arrivate = 0;
    let vai: () => void = () => undefined;
    const insieme = new Promise<void>((fatto) => (vai = fatto));
    const aspetta = async (strada: Route) => {
      if (strada.request().method() !== "POST") return strada.continue();
      arrivate += 1;
      if (arrivate === 2) vai();
      await insieme;
      return strada.continue();
    };
    await sara.route("**/arrivo*", aspetta);
    await marta.route("**/casa/**", aspetta);

    // Marta ha la contabile dei 95,00 € e i 1.180,00 € già confermati: anche lei dice che sono altri soldi, una volta sola.
    await premi(marta, "Ricevuto");
    const domanda = marta.getByRole("group", { name: "Questi sono altri soldi?" });
    await expect(domanda).toContainText("Hai già confermato 1.180,00 € per aprile, il 7 aprile. Erano della contabile di Luca Benassi.");
    await premi(marta, "Sono arrivati altri soldi");
    await expect(main(marta).getByRole("button", { name: "Annulla" })).toBeFocused();
    await sara.getByRole("button", { name: /^Registra 95,00\s€ arrivati$/ }).click();
    await expect.poll(() => arrivate, DOPO_GLI_8_SECONDI).toBe(2);

    await expect.poll(arrivi, DOPO_GLI_8_SECONDI).toEqual([118_000, 9_500]);
    const [ultimo] = await leggi("select coalesce(base, 'lei') as chi from arrivo order by registrato_il desc limit 1");
    if (ultimo?.["chi"] === "lei") {
      const avviso = sara.getByRole("alert").first();
      await expect(avviso).toContainText(/Marta Ferri.*95,00\s€/);
      await expect(avviso).toBeInViewport();
      await expect(marta.getByRole("heading", { name: "Aprile è pagato" })).toBeVisible();
    } else {
      await expect(sara.getByRole("heading", { level: 1, name: "Registrato: soldi arrivati a Marta Ferri" })).toBeVisible();
      await expect(main(marta)).toContainText(/95,00\s€.*(al telefono|ƎE)/, DOPO_GLI_8_SECONDI);
      await expect(marta.getByRole("heading", { name: "Aprile è pagato" })).toBeVisible();
    }
    await guarda(marta, "p7-s2-6-marta-dopo");
    await guarda(sara, "p7-s2-6-sara-dopo");
    // «Pagato» parte una volta sola a testa, e a chi abita e a chi possiede.
    const posta = (await laPosta(browser)).filter((m) => m.includes("pagato"));
    expect(posta).toEqual([...new Set(posta)]);
    expect(posta.map((m) => m.split(" ")[0])).toEqual(expect.arrayContaining([LUCA, ANNA]));
    for (const p of [sara, marta]) await p.context().close();
  });

  test("7. Aprile è pagato in due parti, con due contabili, e tutti leggono lo stesso; in agenzia per questa casa non si incassa", async ({ browser }) => {
    expect(await arrivi()).toEqual([118_000, 9_500]);
    expect(await leggi("select id from ricevuta")).toEqual([]);
    for (const chi of [LUCA, ANNA, MARTA, PAOLO]) {
      const pagina = await entra(browser, chi);
      await expect(pagina.getByRole("heading", { name: "Aprile è pagato" }), chi).toBeVisible();
      await expect(main(pagina), chi).toContainText("1.180,00 €");
      await expect(main(pagina), chi).toContainText("95,00 €");
      if (chi === LUCA) await guarda(pagina, "p7-s2-7-luca-pagato");
      await pagina.context().close();
    }
    // Maggio, il mese dopo: per questa casa in agenzia non si incassa niente, né un acconto né il mese intero. Il pulsante non c'è, e l'indirizzo
    // scritto a mano dice perché.
    await prova.db.transaction((tx) => canoniDelMese.fai(tx, "2027-05-01"));
    const sara = await banco(browser);
    await sara.goto(`/lavoro/persone/${idDi("inquilino")}`);
    await expect(sara.getByRole("heading", { level: 1, name: "Luca Benassi" })).toBeVisible();
    await expect(sara.getByRole("link", { name: "Registra l'incasso" })).toHaveCount(0);
    await sara.goto(`/lavoro/persone/${idDi("inquilino")}/incasso?casa=${ID_TIGLI}`);
    await expect(sara.getByRole("heading", { name: "Qui non si incassa in agenzia" })).toBeVisible();
    await expect(sara.getByLabel("Quanto ricevi in contanti")).toHaveCount(0);
    await guarda(sara, "p7-s2-7-in-agenzia-no");
    await sara.context().close();
  });
});
