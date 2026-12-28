import { type Browser, expect, type Page, test } from "@playwright/test";
import { contoInventato, ibanInventato } from "../prova/iban-inventati.ts";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { giroDellaNotte } from "../src/notte/notte.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, dopoAverGuardato, guarda, saraEntra, TELEFONO } from "./aiuto.ts";

// Storia 4 del pezzo 7 (docs/storie-di-prova.md): un inquilino che non usa mai Connetto, dall'attivazione al secondo mese pagato, di fila
// (sessione 7m; PRODUCT.md §7.13). Tre case affittate a Piero Sala: in agenzia, sul conto di ƎE, sul conto di Marta Ferri. Di Piero ci sono
// solo nome, cognome e giorno d'ingresso, e in agenzia non viene mai. Febbraio, marzo e aprile 2027, in un database suo. Solo dati inventati.
const PORTA = 3139;
const APP = `http://localhost:${String(PORTA)}`;
const [MARZO, APRILE] = ["2027-03-01", "2027-04-01"] as const;
const [IN_AGENZIA, SU_EE, A_MARTA] = [1, 2, 3] as const;
const PIERO = personaN(1);
const [ID_MARTA, ID_PAOLO, ID_SARA] = [idDi("proprietario"), idDi("coproprietario"), idDi("operatore")];
const [MARTA, PAOLO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it"] as const;
const IBAN = { EE: ibanInventato("EE 2027"), PRIMO: ibanInventato("MARTA 1"), NUOVO: ibanInventato("MARTA 2") };
const casa = (n: number) => `Via del Pratello ${String(n)}, int. 2`;
const DOPO_GLI_8_SECONDI = { timeout: 12_000 };

test.use({ baseURL: APP, viewport: COMPUTER, actionTimeout: 10_000 });
test.describe.configure({ mode: "serial", timeout: 120_000 });
test.describe("Storia 4: un inquilino che non usa mai Connetto", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  // Ciò che è andato storto in qualunque pagina, e i messaggi partiti: alla fine nessuno dei due deve riguardare Piero.
  const storto: string[] = [];
  const messaggi: { a: string; testo: string }[] = [];
  const diSolito = process.env.DATABASE_URL;

  const raccogliIMessaggi = async () => {
    const pagina = await fetch(`${APP}/prova/codici`).then((r) => r.text(), () => "");
    for (const [, a = "", testo = ""] of pagina.matchAll(/<li[^>]*data-a="([^"]*)"[^>]*>(.*?)<\/li>/gs)) messaggi.push({ a, testo });
  };
  const il = async (ora: string) => {
    await raccogliIMessaggi();
    await spegni();
    spegni = await accendiAllOra(ora, PORTA);
  };
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    // Solo le tre case di Piero: Via dei Tigli 14 non deve entrare nella coda di Sara.
    await pool.query("begin; set local session_replication_role = replica; truncate canone_del_mese cascade; update casa set attiva_dal = '2030-01-01'; commit");
    const [insieme, dal] = [{ inquilino: 1, firmata: false }, MARZO];
    await creaCasa(pool, IN_AGENZIA, { ...insieme, dal, dovePaga: "agenzia", proprietario: ID_PAOLO });
    await creaCasa(pool, SU_EE, { ...insieme, dal, dovePaga: "bonifico-ee", proprietario: ID_PAOLO });
    await creaCasa(pool, A_MARTA, { ...insieme, dal, dovePaga: "bonifico-proprietario" });
    await pool.query("begin; set local session_replication_role = replica; update casa set attiva_dal = null where via = 'Via del Pratello'; commit");
    await pool.query("update persona set nome = 'Piero', cognome = 'Sala' where id = $1", [PIERO]);
    await pool.query("update account set benvenuto_visto_il = now()");
    await contoInventato(pool, ID_AGENZIA, "ƎE", { iban: IBAN.EE, intestatario: "ƎE Gestioni S.r.l.", giorno: "2027-01-10", da: ID_SARA });
    await contoInventato(pool, ID_AGENZIA, { persona: ID_MARTA }, { iban: IBAN.PRIMO, intestatario: "Marta Ferri", giorno: "2027-01-10", da: ID_SARA });
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const laNotte = async (oggi: string) => {
    const giro = await giroDellaNotte(prova.db, oggi);
    expect(giro.esito === "girato" && giro.compiti.filter((c) => c.esito === "errore" || c.lasciate > 0)).toEqual([]);
  };
  const ascoltaGliErrori = (pagina: Page) => {
    pagina.on("pageerror", (e) => storto.push(`${pagina.url()} ${e.message}`));
    pagina.on("response", (r) => {
      if (r.status() >= 400) storto.push(`${String(r.status())} ${r.url()}`);
    });
    // Le risposte che non vanno le conta la riga sopra, con il loro indirizzo.
    pagina.on("console", (m) => {
      if (m.type() === "error" && !m.text().startsWith("Failed to load resource")) storto.push(`${pagina.url()} ${m.text()}`);
    });
  };
  const banco = async (browser: Browser) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: COMPUTER });
    const pagina = await contesto.newPage();
    ascoltaGliErrori(pagina);
    await saraEntra(pagina, contesto);
    return pagina;
  };
  const cliente = async (browser: Browser, chi: string, dove: string) => {
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    ascoltaGliErrori(pagina);
    await clienteEntra(pagina, chi);
    await pagina.waitForURL(/\/casa(\/|$)/);
    await pagina.goto(dove);
    return pagina;
  };
  const main = (pagina: Page) => pagina.getByRole("main");
  const una = async <T extends Record<string, unknown>>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
  // Quanto manca ancora di tutti i mesi di Piero: la somma che ogni pagina deve dire.
  const manca = async () => Number((await una<{ m: string }>("select coalesce(sum(t.dovuto - t.pagato), 0) as m from canone_del_mese k cross join lateral conto_del_mese(k.id) t"))[0]?.m);
  // «Comunicato in un altro modo» con una raccomandata, dalla pagina di Piero.
  const conRaccomandata = async (pagina: Page, nome: string, giorno: string) => {
    const chiuso = pagina.locator("details").filter({ hasText: `in un altro modo: ${nome}` }).first();
    await chiuso.locator("summary").click();
    const modulo = chiuso.getByRole("form");
    await modulo.getByLabel(/raccomandata/i).check();
    await modulo.getByLabel("Che giorno").fill(giorno);
    await modulo.getByRole("button", { name: "Segna che è arrivat" }).click();
  };

  test("1. Lunedì 22 febbraio le tre case si attivano con la sola firma di chi possiede, e il 1° marzo il mese si apre da solo", async ({ browser }) => {
    await il("2027-02-22T10:00:00+01:00");
    const sara = await banco(browser);
    for (const [n, chi, nome] of [[IN_AGENZIA, ID_PAOLO, "Paolo Gentile"], [SU_EE, ID_PAOLO, "Paolo Gentile"], [A_MARTA, ID_MARTA, "Marta Ferri"]] as const) {
      await sara.goto(`/lavoro/case/${casaN(n)}`);
      // Per attivarla non si aspetta niente da Piero.
      const manca = sara.getByRole("region", { name: /^Per attivarla manca/ });
      await expect(manca).toBeVisible();
      await expect(manca).not.toContainText("Piero");
      await sara.goto(`/lavoro/persone/${chi}`);
      await sara.getByRole("region", { name: `Da chiudere con ${nome} per ${casa(n)}` }).getByRole("button", { name: `Firmato da ${nome}` }).click();
      await expect(sara.getByText(new RegExp(`${casa(n)} è attiva: i clienti la vedono da oggi`))).toBeVisible();
    }
    await sara.context().close();

    await laNotte(MARZO);
    expect(await una("select count(*)::int as n, sum(t.dovuto)::int as dovuto from canone_del_mese k cross join lateral conto_del_mese(k.id) t")).toEqual([{ n: 3, dovuto: 3 * 91_000 }]);
  });

  test("2. Martedì 2 marzo i fogli partono con una raccomandata: resta scritto chi l'ha segnato, e non «al banco»", async ({ browser }) => {
    await il("2027-03-02T09:30:00+01:00");
    const sara = await banco(browser);
    await sara.goto(`/lavoro/persone/${PIERO}`);
    await expect(sara.getByRole("heading", { level: 1, name: "Piero Sala" })).toBeVisible();
    await guarda(sara, "p7-s4-2-piero-al-banco");
    await sara.setViewportSize(COMPUTER);
    for (const n of [IN_AGENZIA, SU_EE, A_MARTA]) {
      await conRaccomandata(sara, `«Dove si paga» per ${casa(n)}`, "2027-03-02");
      await expect(sara.getByText(new RegExp(`«Dove si paga» per ${casa(n)}.*raccomandata`)).first()).toBeVisible();
    }
    await conRaccomandata(sara, "informativa di Piero Sala", "2027-03-02");
    const segnati = () => una("select come, da_lavoro_id = $1 as sara, giorno::text from dove_si_paga where giorno > '2027-01-01' union all select come, da_lavoro_id = $1, giorno::text from informativa where persona_id = $2", [ID_SARA, PIERO]);
    await expect.poll(segnati).toEqual(
      Array.from({ length: 4 }, () => ({ come: "raccomandata", sara: true, giorno: "2027-03-02" })),
    );
    await sara.goto(`/lavoro/case/${casaN(A_MARTA)}`);
    await expect(sara.getByRole("region", { name: "«Dove si paga» da consegnare" })).toHaveCount(0);
    await expect(sara.getByRole("region", { name: "«Dove si paga»" })).toContainText("raccomandata");
    await expect(sara.getByRole("region", { name: "«Dove si paga»" })).not.toContainText("al banco");
    await sara.context().close();
  });

  test("3. Per la prima casa un parente porta i contanti: ricevuta, consegna, e Paolo legge tutto", async ({ browser }) => {
    await il("2027-03-03T10:00:00+01:00");
    const sara = await banco(browser);
    await sara.goto(`/lavoro/persone/${PIERO}`);
    await sara.getByRole("region", { name: new RegExp(`^${casa(IN_AGENZIA)}`) }).getByRole("link", { name: "Registra l'incasso" }).click();
    await expect(sara.getByLabel("Quanto ricevi in contanti")).toHaveValue("910,00");
    await dopoAverGuardato(sara);
    await sara.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta n\. 1\/2027/ })).toBeVisible({ timeout: 20_000 });
    await guarda(sara, "p7-s4-3-incassato");
    await sara.setViewportSize(COMPUTER);
    await sara.goto(`/lavoro/case/${casaN(IN_AGENZIA)}/consegna`);
    await sara.getByLabel("Fattura del compenso").fill("31/2027");
    await sara.getByRole("button", { name: "Registra la consegna" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible({ timeout: 20_000 });
    await sara.context().close();

    const paolo = await cliente(browser, PAOLO, `/casa/${casaN(IN_AGENZIA)}`);
    await expect(main(paolo)).toContainText("Marzo: Piero Sala ha pagato il 3 marzo, in agenzia");
    await expect(main(paolo)).toContainText("864,50 €");
    await guarda(paolo, "p7-s4-3-paolo");
    await paolo.context().close();
  });

  test("4. Per la seconda Sara registra il bonifico arrivato sul conto di ƎE: nessuno le chiede una contabile di Piero", async ({ browser }) => {
    await il("2027-03-04T10:00:00+01:00");
    const sara = await banco(browser);
    await sara.goto(`/lavoro/case/${casaN(SU_EE)}`);
    await sara.getByRole("link", { name: "Registra il bonifico" }).click();
    await sara.getByLabel("Quanto è arrivato").fill("910,00");
    await sara.getByLabel("Giorno in cui è arrivato sul conto").fill("2027-03-03");
    await expect(main(sara)).not.toContainText(/contabile di Piero|Piero.*contabile/);
    await dopoAverGuardato(sara);
    await sara.getByRole("button", { name: "Registra il bonifico" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: /^Bonifico registrato · ricevuta n\. 2\/2027/ })).toBeVisible({ timeout: 20_000 });
    await guarda(sara, "p7-s4-4-bonifico");
    await sara.context().close();
  });

  test("5. Per la terza Marta conferma marzo senza nessuna contabile; ad aprile non preme niente, e lo scrive Sara dal suo estratto conto", async ({ browser }) => {
    await il("2027-03-06T18:00:00+01:00");
    const marta = await cliente(browser, MARTA, "/casa");
    // Ha una casa sola: la domanda è già qui, senza passare da «Da fare».
    await expect(marta.getByRole("heading", { name: "Hai visto i soldi di marzo sul tuo conto?" })).toBeVisible();
    await guarda(marta, "p7-s4-5-marta-da-fare");
    await marta.goto(`/casa/${casaN(A_MARTA)}`);
    await expect(main(marta)).not.toContainText("contabile");
    await marta.getByRole("button", { name: "Ricevuto", exact: true }).click();
    await expect(marta.getByRole("heading", { level: 1 })).toHaveText("Marzo è pagato", DOPO_GLI_8_SECONDI);
    await guarda(marta, "p7-s4-5-marta-ricevuto");
    await marta.context().close();
    expect(await manca()).toBe(0);

    await laNotte(APRILE);
    await il("2027-04-12T10:00:00+02:00");
    const sara = await banco(browser);
    await sara.goto(`/lavoro/case/${casaN(A_MARTA)}`);
    await sara.getByRole("link", { name: "Soldi arrivati a Marta Ferri" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Soldi arrivati a Marta Ferri" })).toBeVisible();
    await sara.waitForTimeout(800);
    await sara.getByRole("radio", { name: /^È arrivato tutto/ }).check();
    await sara.getByRole("radio", { name: "Ho visto l'estratto conto" }).check();
    await sara.getByLabel("Giorno dell'accredito").fill("2027-04-05");
    await sara.getByRole("button", { name: /^Registra / }).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Registrato: soldi arrivati a Marta Ferri" })).toBeVisible();
    await sara.context().close();
    const dopo = await cliente(browser, MARTA, `/casa/${casaN(A_MARTA)}`);
    await expect(dopo.getByRole("heading", { level: 1 })).toHaveText("Aprile è pagato");
    await expect(main(dopo)).toContainText("confermato da ƎE, visto l'estratto conto, accredito del 5 aprile");
    await expect(main(dopo)).toContainText("Se non ti risulta, chiama ƎE.");
    await guarda(dopo, "p7-s4-5-marta-aprile");
    await dopo.context().close();
    expect(await una("select mese::text, a.base, a.fonte, a.accreditato_il::text from arrivo a join parte_dell_incasso p on p.arrivo_id = a.id join canone_del_mese k on k.id = p.canone_del_mese_id order by mese")).toEqual([
      { mese: MARZO, base: null, fonte: "piattaforma", accreditato_il: null },
      { mese: APRILE, base: "estratto-conto", fonte: "estratto-conto", accreditato_il: "2027-04-05" },
    ]);
  });

  test("6. Il conto di Marta cambia: il foglio nuovo di Piero resta da mandare finché Sara non lo segna", async ({ browser }) => {
    await il("2027-04-13T10:00:00+02:00");
    const sara = await banco(browser);
    await sara.goto(`/lavoro/persone/${ID_MARTA}?foglio=conto`);
    const foglio = sara.getByRole("dialog", { name: /il conto di Marta Ferri$/ });
    await foglio.getByLabel("IBAN nuovo").fill(IBAN.NUOVO);
    await foglio.getByLabel("Ho controllato il documento d'identità di Marta Ferri").check();
    await foglio.getByLabel("Su un foglio della banca").check();
    await foglio.getByRole("button", { name: "Cambia il conto" }).click();
    await expect(sara.getByRole("region", { name: "«Dove si paga» con questo conto va ridato a chi paga qui" })).toContainText("Piero Sala");

    await sara.goto(`/lavoro/case/${casaN(A_MARTA)}`);
    const daRidare = sara.getByRole("region", { name: "«Dove si paga» da consegnare" });
    await expect(daRidare).toContainText("Piero Sala");
    await expect(daRidare).toContainText("Da ridare: il foglio che ha è di prima");
    await guarda(sara, "p7-s4-6-foglio-da-rimandare");
    await sara.setViewportSize(COMPUTER);
    // Solo questa casa: le altre due non si pagano su quel conto.
    for (const n of [IN_AGENZIA, SU_EE]) {
      await sara.goto(`/lavoro/case/${casaN(n)}`);
      await expect(sara.getByRole("heading", { level: 1, name: casa(n) })).toBeVisible();
      await expect(daRidare).toHaveCount(0);
    }
    await sara.goto(`/lavoro/persone/${PIERO}`);
    await conRaccomandata(sara, `«Dove si paga» per ${casa(A_MARTA)}`, "2027-04-13");
    // Con la data nuova: di quello del 2 marzo la riga c'era già.
    await expect(sara.getByText(new RegExp(`«Dove si paga» per ${casa(A_MARTA)}.*raccomandata il 13/04/2027`)).first()).toBeVisible();
    await sara.goto(`/lavoro/case/${casaN(A_MARTA)}`);
    await expect(sara.getByRole("heading", { level: 1, name: casa(A_MARTA) })).toBeVisible();
    await expect(daRidare).toHaveCount(0);
    await sara.context().close();
  });

  test("7. Nessun messaggio a Piero, nessun errore, e in nessun elenco c'è qualcosa fermo ad aspettarlo", async ({ browser }) => {
    // Le altre due case, pagate anche ad aprile: ciò che resta in vista, se resta, è solo perché si aspetta Piero.
    const sara = await banco(browser);
    await sara.goto(`/lavoro/persone/${PIERO}`);
    await sara.getByRole("region", { name: new RegExp(`^${casa(IN_AGENZIA)}`) }).getByRole("link", { name: "Registra l'incasso" }).click();
    await dopoAverGuardato(sara);
    await sara.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: /^Incasso registrato/ })).toBeVisible({ timeout: 20_000 });
    await sara.goto(`/lavoro/case/${casaN(SU_EE)}`);
    await sara.getByRole("link", { name: "Registra il bonifico" }).click();
    await sara.getByLabel("Quanto è arrivato").fill("910,00");
    await sara.getByLabel("Giorno in cui è arrivato sul conto").fill("2027-04-06");
    await dopoAverGuardato(sara);
    await sara.getByRole("button", { name: "Registra il bonifico" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: /^Bonifico registrato/ })).toBeVisible({ timeout: 20_000 });
    expect(await manca()).toBe(0);

    for (const pagina of ["/lavoro", "/lavoro/coda"]) {
      await sara.goto(pagina);
      await expect(sara.getByRole("heading", { level: 1 })).toBeVisible();
      // Restano solo le consegne a chi possiede: nessuna riga chiede qualcosa a Piero.
      await expect(main(sara)).not.toContainText(/(aspetta|attesa|manca|firma|contabile|adesione)[^.]*Piero|Piero[^.]*(deve|manca|aspetta|non ha)/i);
    }
    await guarda(sara, "p7-s4-7-coda");
    await sara.context().close();
    await raccogliIMessaggi();
    // I messaggi sono partiti davvero, ma solo a chi possiede e all'agenzia (gli avvisi di quando Sara entra con la passkey): a Piero niente, e nessun
    // testo chiede qualcosa a lui.
    const daSara = messaggi.filter((m) => m.a !== MARTA && m.a !== PAOLO);
    expect(daSara.map((m) => m.a).filter((a) => !["sara.bianchi@ee-esempio.it", "manutenzione@esempio.it"].includes(a))).toEqual([]);
    expect(daSara.filter((m) => !/passkey/i.test(m.testo))).toEqual([]);
    expect(messaggi.filter((m) => m.a === MARTA).length).toBeGreaterThan(0);
    expect(messaggi.filter((m) => m.a === PAOLO).length).toBeGreaterThan(0);
    expect(messaggi.filter((m) => /Piero|Sala/.test(m.testo))).toEqual([]);
    expect(await una("select (select count(*) from account where persona_id = $1)::int as account, (select count(*) from adesione where persona_id = $1)::int as adesioni, (select count(*) from contabile_di_chi_abita)::int as contabili", [PIERO])).toEqual([{ account: 0, adesioni: 0, contabili: 0 }]);
    expect(storto).toEqual([]);
  });
});
