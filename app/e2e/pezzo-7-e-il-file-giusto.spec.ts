import { type Browser, expect, type Page, type Request, test } from "@playwright/test";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_LOCAZIONE_IN_CORSO, ID_TIGLI } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, guarda, nonEsceDiLato, senzaErroriDiAccessibilita, TELEFONO } from "./aiuto.ts";

// «È il file giusto?» (pezzo 7, sessione 7l; docs/storie-di-prova.md, «Pezzo 7», storia 1, passi 1, 2 e 4): prima di mandare la contabile il telefono
// di Luca guarda se c'è l'importo, e se non c'è lo dice. Non ferma e non conferma niente. Mercoledì 3 marzo 2027 dalle 10, in un database suo che alla
// fine sparisce. Le cifre, senza browser, sono in tests/cifra-del-documento.test.ts, i tre esiti in tests/controlla-la-cifra.test.ts.
// Documenti, banche e persone sono inventati, e li fa la prova.
const APP = "http://localhost:3136";
const [MARZO, LUCA] = ["2027-03-01", "luca.benassi@esempio.it"] as const;
const PAGINA = `/casa/${ID_TIGLI}/contabile`;
const IL_TEMPO_DI_LEGGERE = 900;
const LETTA = { timeout: 30_000 };
// La bolletta scelta per sbaglio.
const BOLLETTA = unPdf({ testo: "Luce Viva S.p.A., bolletta 1275 del 2 marzo 2027: da pagare 84,20 EUR" });
const DUE_MESI = unPdf({ testo: "Bonifico di prova di 2.550,00 EUR a Marta Ferri, marzo e aprile" });
const C_E = "Nel documento c'è l'importo: 1.275,00\u00a0€.";
const LEGGE = "Controlliamo che ci sia l'importo…";
const [ALTRO, COMUNQUE] = ["Scegli un altro file", "Carica comunque"];
const NON_C_E = "Hai scelto il file giusto? Non troviamo l'importo dell'affitto di marzo (1.275,00\u00a0€). Questo documento lo vedranno Marta Ferri e ƎE.";
const NON_PARTE = "Questa volta non riusciamo a controllare l'importo. Guarda tu che sia la contabile giusta: la vedranno Marta Ferri e ƎE.";

test.use({ baseURL: APP });
test.describe.configure({ timeout: 90_000 });
test.describe("è il file giusto?", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await pool.query("update account set benvenuto_visto_il = now()");
    await pool.query(`begin; set local session_replication_role = replica; truncate canone_del_mese cascade; update casa set attiva_dal = '${MARZO}';
      update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null; commit`);
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    spegni = await accendiAllOra("2027-03-03T10:00:00+01:00", 3136);
  });
  test.beforeEach(() =>
    prova.pool.query(`begin; set local session_replication_role = replica; truncate risposta_alla_contabile, mese_della_contabile, contabile_di_chi_abita, pagina_fotografata, arrivo, parte_dell_incasso cascade;
      delete from limite_di_accesso; delete from limite_richieste; commit`),
  );
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const contabili = async () => (await prova.pool.query<{ mesi: string[] }>("select array_agg(m.mese::text order by m.mese) as mesi from contabile_di_chi_abita b join mese_della_contabile m on m.contabile_id = b.id group by b.id")).rows.map((r) => r.mesi);
  const entra = async (browser: Browser, viewport = TELEFONO) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport });
    const pagina = await contesto.newPage();
    await clienteEntra(pagina, LUCA);
    await pagina.waitForURL(/\/casa(\/|$)/);
    const richieste: Request[] = [];
    pagina.on("request", (r) => void richieste.push(r));
    await pagina.goto(PAGINA);
    const strumenti = () => richieste.map((r) => new URL(r.url()).pathname).filter((p) => /strumenti|leggi-il-documento|pdf-|cifra-del-documento/.test(p));
    return { pagina, richieste, strumenti };
  };
  const pdf = (buffer: Buffer, name = "banca.pdf") => ({ name, mimeType: "application/pdf", buffer });
  const scegli = (pagina: Page, buffer: Buffer, name?: string) => pagina.locator("input[type=file]").first().setInputFiles(pdf(buffer, name));
  const pulsante = (pagina: Page, nome: string) => pagina.getByRole("button", { name: nome, exact: true });
  const premi = async (pagina: Page, nome: string) => {
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pulsante(pagina, nome).click();
  };
  const INVIA = "Invia a Marta Ferri";
  const riquadro = (pagina: Page) => pagina.locator("#cifra-avviso");
  const avvisa = (pagina: Page, testo: string) => expect(riquadro(pagina)).toHaveText(testo, LETTA);
  const inviata = (pagina: Page) => expect(pagina.getByText("Contabile inviata a Marta Ferri.")).toBeVisible(LETTA);

  test("il PDF della banca: l'importo c'è, si dice e basta; si scarica solo ciò che legge i PDF, e solo dopo averlo scelto", async ({ browser }) => {
    const { pagina, strumenti, richieste } = await entra(browser);
    await expect(pagina.getByRole("radio", { name: /^marzo · 1\.275,00/ })).toBeChecked();
    expect(strumenti()).toEqual([]);
    await scegli(pagina, unPdf());
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect(riquadro(pagina)).toHaveCount(0);
    expect(strumenti().filter((p) => p.includes("tesseract"))).toEqual([]);
    await guarda(pagina, "p7-7l-importo-trovato");
    await premi(pagina, INVIA);
    await inviata(pagina);
    expect(await contabili()).toEqual([[MARZO]]);
    // Dal telefono esce il documento, a Connetto, quando lo si manda: ciò che si è letto no, e non resta nel telefono.
    expect(richieste.filter((r) => new URL(r.url()).origin !== APP && r.url().startsWith("http")).map((r) => r.url())).toEqual([]);
    expect(richieste.filter((r) => r.method() === "POST").map((r) => new URL(r.url()).pathname)).toEqual([`${PAGINA}/file`]);
    // (React Router tiene a che punto era la pagina.)
    expect(await pagina.evaluate(async () => [Object.keys(localStorage), Object.keys(sessionStorage), await indexedDB.databases(), await caches.keys()])).toEqual([[], ["react-router-scroll-positions"], [], []]);
    await pagina.context().close();
  });

  test("la bolletta scelta per sbaglio: si chiede se è il file giusto, si vede accanto ai pulsanti, e si può mandare lo stesso", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, BOLLETTA, "bolletta.pdf");
    await avvisa(pagina, NON_C_E);
    await expect(pulsante(pagina, INVIA)).toHaveCount(0);
    for (const cosa of [riquadro(pagina), pagina.getByText(ALTRO, { exact: true }), pulsante(pagina, COMUNQUE)]) {
      await cosa.scrollIntoViewIfNeeded();
      await expect(cosa).toBeVisible();
    }
    await guarda(pagina, "p7-7l-importo-non-trovato");
    // Il modulo, mandato in un altro modo, non parte: porta all'avviso.
    await pagina.getByRole("radio", { name: /^marzo · 1\.275,00/ }).focus();
    await pagina.keyboard.press("Enter");
    await pagina.locator("form").evaluate((modulo: HTMLFormElement) => {
      modulo.requestSubmit();
    });
    await expect(riquadro(pagina)).toBeFocused();
    await expect(riquadro(pagina)).toBeInViewport({ ratio: 1 });
    await expect(pulsante(pagina, COMUNQUE)).toBeInViewport({ ratio: 1 });
    expect(await contabili()).toEqual([]);
    await premi(pagina, COMUNQUE);
    await inviata(pagina);
    expect(await contabili()).toEqual([[MARZO]]);
    await pagina.context().close();
  });

  test("si sceglie quello giusto: l'avviso di prima non resta, e l'ultima scelta vince anche se la prima finisce dopo", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, BOLLETTA);
    await avvisa(pagina, NON_C_E);
    await pagina.getByLabel(ALTRO, { exact: true }).setInputFiles(pdf(unPdf()));
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect(riquadro(pagina)).toHaveCount(0);
    // La bolletta si legge piano, e intanto si sceglie quello giusto.
    await pagina.route("**/pdf.worker.min.mjs", async (strada) => {
      await new Promise((r) => setTimeout(r, 1500));
      await strada.continue().catch(() => undefined);
    });
    await scegli(pagina, BOLLETTA);
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await scegli(pagina, unPdf({ pagine: 2 }));
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await pagina.waitForTimeout(2500);
    await expect(riquadro(pagina)).toHaveCount(0);
    await pagina.context().close();
  });

  test("con i mesi cambiano le cifre che bastano: per marzo no, per marzo e aprile sì", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, DUE_MESI);
    await avvisa(pagina, NON_C_E);
    await pagina.getByRole("radio", { name: /^marzo e aprile · 2\.550,00/ }).check();
    await expect(pagina.getByText("Nel documento c'è l'importo: 2.550,00\u00a0€.")).toBeVisible(LETTA);
    await expect(riquadro(pagina)).toHaveCount(0);
    await pagina.getByRole("radio", { name: /^marzo · 1\.275,00/ }).check();
    await avvisa(pagina, NON_C_E);
    await pagina.context().close();
  });

  test("la contabile è di marzo e aprile, e intanto marzo è stato pagato: quella di prima resta scelta, ma ormai è solo di aprile, e si chiede", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await pagina.getByRole("radio", { name: /^marzo e aprile · 2\.550,00/ }).check();
    await scegli(pagina, DUE_MESI);
    await expect(pagina.getByText("Nel documento c'è l'importo: 2.550,00\u00a0€.")).toBeVisible(LETTA);
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-02T08:42:00Z" });
    await premi(pagina, INVIA);
    await avvisa(pagina, NON_C_E.replace("di marzo", "di aprile"));
    expect(await contabili()).toEqual([]);
    await pagina.context().close();
  });

  test("si preme «Invia» mentre si legge: si aspetta, e parte da solo; se l'importo non c'è, il fuoco va all'avviso e non parte niente", async ({ browser }) => {
    const { pagina } = await entra(browser);
    let lascia = () => {};
    const quando = () => new Promise<void>((r) => (lascia = r));
    let aperto = quando();
    await pagina.route("**/pdf.worker.min.mjs", async (strada) => {
      await aperto;
      await strada.continue();
    });
    await scegli(pagina, BOLLETTA);
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await premi(pagina, INVIA);
    await expect(pulsante(pagina, INVIA)).toBeDisabled();
    lascia();
    await avvisa(pagina, NON_C_E);
    await expect(riquadro(pagina)).toBeFocused();
    await expect(riquadro(pagina)).toBeInViewport({ ratio: 1 });
    await expect(pulsante(pagina, COMUNQUE)).toBeInViewport({ ratio: 1 });
    expect(await contabili()).toEqual([]);
    aperto = quando();
    await scegli(pagina, unPdf());
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await premi(pagina, INVIA);
    lascia();
    await inviata(pagina);
    expect(await contabili()).toEqual([[MARZO]]);
    await pagina.context().close();
  });

  test("due tocchi veloci: il secondo, caduto dove è comparso «Carica comunque», non manda niente", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, BOLLETTA);
    // Appena compare, prima che si possa leggere.
    await pulsante(pagina, COMUNQUE).click();
    await avvisa(pagina, NON_C_E);
    await pagina.waitForTimeout(500);
    expect(await contabili()).toEqual([]);
    await premi(pagina, COMUNQUE);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("il controllo non parte: si dice, e la contabile si manda lo stesso", async ({ browser }) => {
    const { pagina } = await entra(browser);
    // Prima non arriva il pezzo di pagina che legge, poi lo strumento.
    for (const quale of ["**/leggi-il-documento-*.js", "**/pdf.worker.min.mjs"]) {
      await pagina.route(quale, (strada) => strada.abort());
      await scegli(pagina, unPdf());
      await avvisa(pagina, NON_PARTE);
      await pagina.unroute(quale);
      await pagina.reload();
    }
    await pagina.route("**/pdf.worker.min.mjs", (strada) => strada.abort());
    await scegli(pagina, unPdf());
    await avvisa(pagina, NON_PARTE);
    await guarda(pagina, "p7-7l-il-controllo-non-parte");
    await premi(pagina, COMUNQUE);
    await inviata(pagina);
    expect(await contabili()).toEqual([[MARZO]]);
    await pagina.context().close();
  });

  test("lo strumento non arriva mai: non si aspetta per sempre", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await pagina.route("**/pdf.worker.min.mjs", () => undefined);
    await scegli(pagina, unPdf());
    await premi(pagina, INVIA);
    await guarda(pagina, "p7-7l-mentre-legge");
    await avvisa(pagina, NON_PARTE);
    await expect(riquadro(pagina)).toBeFocused();
    expect(await contabili()).toEqual([]);
    await pagina.context().close();
  });

  test("a 320 px e con il testo al doppio: l'avviso e i suoi pulsanti si leggono", async ({ browser }) => {
    const { pagina } = await entra(browser, { width: 320, height: 640 });
    await scegli(pagina, BOLLETTA);
    await avvisa(pagina, NON_C_E);
    await nonEsceDiLato(pagina);
    await senzaErroriDiAccessibilita(pagina);
    await pagina.context().close();
  });
});
