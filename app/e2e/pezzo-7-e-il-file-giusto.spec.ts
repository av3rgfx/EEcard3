import { type Browser, expect, type Page, type Request, test } from "@playwright/test";
import sharp from "sharp";
import { DELLA_BOLLETTA, fotoDelFoglio, SUL_FOGLIO, unaFoto, unaSchermata } from "../prova/foto-finte.ts";
import { unPdf, unPdfDiImmagini } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa, locazioneN } from "../tests/incassi.ts";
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
const NON_SI_LEGGE = "Questa foto non si legge bene. Non possiamo controllare l'importo. Prova a rifarla con più luce, oppure caricala così: la vedranno Marta Ferri e ƎE.";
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
  // Il primo è quello forte.
  const sceltaConLAvviso = (pagina: Page) => pagina.getByText(new RegExp(`^(${ALTRO}|${COMUNQUE})$`)).allTextContents();
  const inviata = (pagina: Page) => expect(pagina.getByText("Contabile inviata a Marta Ferri.")).toBeVisible(LETTA);

  test("il PDF della banca: l'importo c'è, si dice e basta; si scarica solo ciò che legge i PDF, e solo dopo averlo scelto", async ({ browser }) => {
    const { pagina, strumenti, richieste } = await entra(browser);
    await expect(pagina.getByRole("radio", { name: /^marzo · 1\.275,00/ })).toBeChecked();
    expect(strumenti()).toEqual([]);
    await scegli(pagina, unPdf());
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect(riquadro(pagina)).toHaveCount(0);
    expect(strumenti().map((p) => p.replace(/^.*\//, "").replace(/-[\w-]{8}\.js$/, ".js"))).toEqual(["leggi-il-documento.js", "pdf.js", "pdf.worker.min.mjs"]);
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
    // Con la tastiera: «Scegli un altro file» sparisce con l'avviso, e si resta su ciò che ne prende il posto.
    const altro = pagina.getByLabel(ALTRO, { exact: true });
    await altro.focus();
    await altro.setInputFiles(pdf(unPdf()));
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect(riquadro(pagina)).toHaveCount(0);
    await expect(pulsante(pagina, INVIA)).toBeFocused();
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
    // E al contrario: chi è su «Invia» quando arriva l'avviso trova l'avviso.
    await scegli(pagina, BOLLETTA);
    await pulsante(pagina, INVIA).focus();
    await avvisa(pagina, NON_C_E);
    await expect(riquadro(pagina)).toBeFocused();
    // Chi intanto è andato altrove resta dov'è.
    await scegli(pagina, BOLLETTA);
    await pulsante(pagina, INVIA).focus();
    await pagina.getByRole("radio").first().focus();
    await avvisa(pagina, NON_C_E);
    await expect(pagina.getByRole("radio").first()).toBeFocused();
    await pagina.context().close();
  });

  test("un file nuovo che ci mette ad arrivare: l'avviso di quello di prima se ne va, e il pulsante dice di aspettare", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, BOLLETTA, "bolletta.pdf");
    await avvisa(pagina, NON_C_E);
    // Come un file che non è sul telefono.
    await pagina.evaluate(() => {
      const leggi = Object.getOwnPropertyDescriptor(Blob.prototype, "arrayBuffer")?.value as () => Promise<ArrayBuffer>;
      Blob.prototype.arrayBuffer = async function () {
        await new Promise((r) => setTimeout(r, 4000));
        Blob.prototype.arrayBuffer = leggi;
        return leggi.call(this);
      };
    });
    const altro = pagina.getByLabel(ALTRO, { exact: true });
    await altro.focus();
    await altro.setInputFiles(pdf(unPdf()));
    await expect(pulsante(pagina, INVIA)).toHaveAccessibleDescription("Aspetta che il file sia pronto.");
    await expect(riquadro(pagina)).toHaveCount(0);
    await expect(pulsante(pagina, COMUNQUE)).toHaveCount(0);
    await expect(pulsante(pagina, INVIA)).toBeFocused();
    await guarda(pagina, "p7-7l-file-che-arriva");
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect(pulsante(pagina, INVIA)).not.toHaveAttribute("aria-disabled", "true");
    expect(await contabili()).toEqual([]);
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
    // Mentre si legge si cambia mese, e poi si torna indietro: la lettura lasciata a metà non dice niente.
    let lascia = () => {};
    const aperto = new Promise<void>((r) => (lascia = r));
    await pagina.route("**/pdf.worker.min.mjs", async (strada) => {
      await aperto;
      await strada.continue().catch(() => undefined);
    });
    await scegli(pagina, unPdf());
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await pagina.getByRole("radio", { name: /^marzo e aprile · 2\.550,00/ }).check();
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await pagina.getByRole("radio", { name: /^marzo · 1\.275,00/ }).check();
    await pagina.waitForTimeout(300);
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    lascia();
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await pagina.context().close();
  });

  test("la contabile è di marzo e aprile, e intanto marzo è stato pagato: non passa da solo ad aprile, e se lo sceglie si chiede", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await pagina.getByRole("radio", { name: /^marzo e aprile · 2\.550,00/ }).check();
    await scegli(pagina, DUE_MESI);
    await expect(pagina.getByText("Nel documento c'è l'importo: 2.550,00\u00a0€.")).toBeVisible(LETTA);
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-02T08:42:00Z" });
    await premi(pagina, INVIA);
    await expect(pagina.getByRole("alert")).toContainText("Per aprile la puoi ancora mandare: scegli il canone e premi di nuovo.");
    await expect(pagina.getByRole("radio", { checked: true })).toHaveCount(0);
    await pagina.getByRole("radio", { name: /^aprile · 1\.275,00/ }).check();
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
    // Aveva premuto per questo file: se intanto lo cambia, si preme di nuovo.
    aperto = quando();
    await scegli(pagina, BOLLETTA);
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await premi(pagina, INVIA);
    await expect(pulsante(pagina, INVIA)).toBeDisabled();
    await scegli(pagina, unPdf({ pagine: 2 }));
    await expect(pulsante(pagina, INVIA)).toBeEnabled();
    lascia();
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await pagina.waitForTimeout(700);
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

  test("chi preme «Invia» mentre si legge e poi apre la scelta del file ci sta ripensando: anche se la chiude, si preme di nuovo", async ({ browser }) => {
    const { pagina } = await entra(browser);
    let lascia = () => {};
    const aperto = new Promise<void>((r) => (lascia = r));
    await pagina.route("**/pdf.worker.min.mjs", async (strada) => {
      await aperto;
      await strada.continue();
    });
    await scegli(pagina, unPdf());
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await premi(pagina, INVIA);
    await expect(pulsante(pagina, INVIA)).toBeDisabled();
    const finestra = pagina.waitForEvent("filechooser");
    await pagina.getByText("Cambia file", { exact: true }).click();
    await finestra;
    await expect(pulsante(pagina, INVIA)).toBeEnabled();
    lascia();
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await pagina.waitForTimeout(700);
    expect(await contabili()).toEqual([]);
    await premi(pagina, INVIA);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("il bonifico può essere andato a due persone, con la stessa cifra: chi preme per una e poi sceglie l'altra preme di nuovo", async ({ browser }) => {
    // Il canone passa da Marta a Paolo il 2 marzo: quello di marzo può averlo avuto l'una o l'altro.
    const { pool, db } = prova;
    await creaCasa(pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, canone: 127_500, oneri: 0, dovePaga: "bonifico-proprietario" });
    await pool.query("insert into proprieta (casa_id, persona_id, agenzia_id, dal) select casa_id, $2, agenzia_id, dal from proprieta where casa_id = $1", [casaN(43), idDi("coproprietario")]);
    await pool.query(`begin; set local session_replication_role = replica; update inquilino set persona_id = '${idDi("inquilino")}' where locazione_id = '${locazioneN(43)}'; commit`);
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    await cambiaDovePaga(pool, 43, "bonifico-proprietario", "2027-03-02", idDi("coproprietario"));
    const { pagina } = await entra(browser);
    let lascia = () => {};
    const aperto = new Promise<void>((r) => (lascia = r));
    await pagina.route("**/pdf.worker.min.mjs", async (strada) => {
      await aperto;
      await strada.continue();
    });
    await pagina.goto(`/casa/${casaN(43)}/contabile`);
    await pagina.getByRole("radio", { name: /^marzo · .* a Marta Ferri$/ }).check();
    await scegli(pagina, unPdf());
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await premi(pagina, INVIA);
    await expect(pulsante(pagina, INVIA)).toBeDisabled();
    await pagina.getByRole("radio", { name: /^marzo · .* a Paolo Gentile$/ }).check();
    await expect(pulsante(pagina, "Invia a Paolo Gentile")).toBeEnabled();
    lascia();
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await pagina.waitForTimeout(700);
    expect(await contabili()).toEqual([]);
    await premi(pagina, "Invia a Paolo Gentile");
    await expect(pagina.getByText("Contabile inviata a Paolo Gentile.")).toBeVisible(LETTA);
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
    // Il file di solito è quello giusto: qui si manda, e cambiarlo viene dopo. Se invece la cifra manca, prima si cambia.
    expect(await sceltaConLAvviso(pagina)).toEqual([COMUNQUE, ALTRO]);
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

  // Da qui le foto. Lo strumento su qualche foglio nitido perde proprio la cifra: questi li legge con quattro grane su quattro (sessione 7l). Con le linee si sceglie: «Usa così com'è», o «Raddrizza il foglio».
  const foto = (buffer: Buffer, name = "IMG_2043.jpg") => ({ name, mimeType: "image/jpeg", buffer });
  const PIENO = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
  const fotografa = (pagina: Page, ...buffer: Buffer[]) => pagina.locator("input[type=file]").first().setInputFiles(buffer.map((b, n) => foto(b, `IMG_${String(2043 + n)}.jpg`)));
  const comE = async (pagina: Page) => {
    const usa = pagina.getByRole("button", { name: "Usa così com'è" });
    await expect(usa.or(pagina.getByText("Pronta da inviare."))).toBeVisible(LETTA);
    if (await usa.isVisible()) await premi(pagina, "Usa così com'è");
  };
  const pronte = (pagina: Page, quante: number) => expect(pagina.getByText("Pronta da inviare.")).toHaveCount(quante, LETTA);

  test("la foto della contabile, storta sul tavolo: l'importo c'è; lo strumento delle foto si scarica solo adesso, e dal nostro sito", async ({ browser }) => {
    const { pagina, strumenti, richieste } = await entra(browser);
    await fotografa(pagina, await fotoDelFoglio({ righe: SUL_FOGLIO }));
    await expect(pagina.getByRole("button", { name: "Usa così com'è" })).toBeVisible(LETTA);
    // Finché non si sceglie non si sa che cosa parte, e non si legge.
    await expect(pagina.getByText(LEGGE)).toHaveCount(0);
    expect(strumenti()).toEqual([]);
    await premi(pagina, "Usa così com'è");
    await expect(pagina.getByText(LEGGE)).toBeVisible(LETTA);
    await guarda(pagina, "p7-7l-mentre-legge-la-foto");
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    expect(strumenti().filter((p) => p.includes("pdf"))).toEqual([]);
    await guarda(pagina, "p7-7l-importo-trovato-nella-foto");
    await premi(pagina, INVIA);
    await inviata(pagina);
    expect(richieste.filter((r) => r.url().startsWith("http") && new URL(r.url()).origin !== APP).map((r) => r.url())).toEqual([]);
    expect(await pagina.evaluate(async () => [Object.keys(localStorage), Object.keys(sessionStorage), await indexedDB.databases(), await caches.keys()])).toEqual([[], ["react-router-scroll-positions"], [], []]);
    await pagina.context().close();
  });

  test("mentre si legge una foto se ne sceglie un'altra che non va: resta quella di prima, si ricomincia a leggerla, e chi aveva premuto preme di nuovo", async ({ browser }) => {
    const { pagina } = await entra(browser);
    let lascia = () => {};
    const aperto = new Promise<void>((r) => (lascia = r));
    await pagina.route("**/tesseract.js-*/worker.min.js", async (strada) => {
      await aperto;
      await strada.continue().catch(() => undefined);
    });
    await fotografa(pagina, await fotoDelFoglio({ righe: SUL_FOGLIO }));
    await comE(pagina);
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await premi(pagina, INVIA);
    await expect(pulsante(pagina, INVIA)).toBeDisabled();
    await pagina.getByLabel(ALTRO, { exact: true }).setInputFiles({ name: "spese.txt", mimeType: "text/plain", buffer: Buffer.from("Niente di utile") });
    await expect(pagina.getByText("spese.txt").first()).toBeVisible();
    // Lasciata a metà non è un controllo che non parte.
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    await expect(riquadro(pagina)).toHaveCount(0);
    // Anche solo aprire la scelta, dai due punti dove si può.
    for (const apre of [ALTRO, "Aggiungi pagina"]) {
      await premi(pagina, INVIA);
      await expect(pulsante(pagina, INVIA)).toBeDisabled();
      const finestra = pagina.waitForEvent("filechooser");
      await pagina.getByText(apre, { exact: true }).click();
      await finestra;
      await expect(pulsante(pagina, INVIA)).toBeEnabled();
    }
    lascia();
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await pagina.waitForTimeout(700);
    expect(await contabili()).toEqual([]);
    await expect(pulsante(pagina, INVIA)).toBeEnabled();
    await pagina.context().close();
  });

  test("la foto della bolletta: si chiede se è il file giusto, e con una schermata dell'app della banca l'avviso se ne va", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await fotografa(pagina, await fotoDelFoglio({ righe: DELLA_BOLLETTA, testo: "Bolletta dell'energia" }));
    await comE(pagina);
    await avvisa(pagina, NON_C_E);
    // La riga che dice quando parte nomina il pulsante che c'è.
    await expect(pagina.getByText(`finché non premi «${COMUNQUE}».`)).toBeVisible();
    expect(await sceltaConLAvviso(pagina)).toEqual([ALTRO, COMUNQUE]);
    await guarda(pagina, "p7-7l-foto-della-bolletta");
    await pagina.getByLabel(ALTRO, { exact: true }).setInputFiles(foto(await sharp(await unaSchermata()).jpeg().toBuffer(), "schermata.jpg"));
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect(riquadro(pagina)).toHaveCount(0);
    await pagina.context().close();
  });

  test("una foto che non si legge: si può rifare, o mandare così; se la si ruota si rilegge", async ({ browser }) => {
    const { pagina } = await entra(browser);
    const coricata = await sharp(await unaFoto()).rotate(90).jpeg().toBuffer();
    await fotografa(pagina, coricata);
    await avvisa(pagina, NON_SI_LEGGE);
    await expect(pagina.getByText("Rifai la foto", { exact: true })).toBeVisible();
    await guarda(pagina, "p7-7l-foto-che-non-si-legge");
    for (let n = 0; n < 3; n += 1) {
      await pagina.getByRole("button", { name: /^Ruota/ }).click();
      await pronte(pagina, 1);
    }
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect(riquadro(pagina)).toHaveCount(0);
    await pagina.context().close();
  });

  test("chi legge si chiude: quando ha finito, e anche a metà, se si sceglie un altro file", async ({ browser }) => {
    const { pagina } = await entra(browser);
    const aperti = () => pagina.workers().map((w) => new URL(w.url()).pathname.split("/").at(-1)).filter((nome) => /worker/.test(nome ?? ""));
    // Lasciata a metà: la lingua non arriva, e da sola non finirebbe prima di 25 secondi.
    await pagina.route("**/ita.traineddata.gz", () => undefined, { times: 1 });
    const chiesta = pagina.waitForRequest("**/ita.traineddata.gz", LETTA);
    await fotografa(pagina, await fotoDelFoglio({ righe: DELLA_BOLLETTA, angoli: PIENO, larga: 1414, alta: 2000 }));
    await expect.poll(aperti, LETTA).toEqual(["worker.min.js"]);
    await expect(pagina.getByText(LEGGE)).toBeVisible();
    // Se no si fermerebbe quella della foto dopo.
    await chiesta;
    await pagina.getByLabel(ALTRO, { exact: true }).setInputFiles(pdf(unPdf()));
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect.poll(aperti, { timeout: 2000 }).toEqual([]);
    await fotografa(pagina, await unaFoto());
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await expect.poll(aperti, { timeout: 2000 }).toEqual([]);
    await pagina.context().close();
  });

  test("cinque pagine: basta che l'importo sia in una; e se non c'è, l'avviso si vede quando si sta per premere", async ({ browser }) => {
    const { pagina } = await entra(browser);
    const pagine = await Promise.all([1, 2, 3, 4, 5].map((n) => fotoDelFoglio({ pagina: n, righe: DELLA_BOLLETTA, grana: n, angoli: PIENO, larga: 1414, alta: 2000 })));
    await fotografa(pagina, ...pagine);
    await pronte(pagina, 5);
    await expect(pagina.getByText(LEGGE)).toBeVisible(LETTA);
    await pulsante(pagina, INVIA).scrollIntoViewIfNeeded();
    await premi(pagina, INVIA);
    await avvisa(pagina, NON_C_E);
    await expect(riquadro(pagina)).toBeFocused();
    await expect(riquadro(pagina)).toBeInViewport({ ratio: 1 });
    await expect(pulsante(pagina, COMUNQUE)).toBeInViewport({ ratio: 1 });
    expect(await contabili()).toEqual([]);
    // La quinta è quella giusta.
    await pagina.getByRole("button", { name: /^Togli/ }).last().click();
    await pagina.getByLabel("Aggiungi pagina").setInputFiles(foto(await unaFoto(), "quinta.jpg"));
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    await pagina.context().close();
  });

  test("un PDF fatto di sole immagini si legge come una foto", async ({ browser }) => {
    const { pagina, strumenti } = await entra(browser);
    const bolletta = { dati: await fotoDelFoglio({ righe: DELLA_BOLLETTA, angoli: PIENO, larga: 1414, alta: 2000 }), larga: 1414, alta: 2000 };
    await scegli(pagina, unPdfDiImmagini(bolletta, { dati: await unaFoto(), larga: 1414, alta: 2000 }));
    await expect(pagina.getByText(C_E)).toBeVisible(LETTA);
    expect([strumenti().some((p) => p.includes("pdf.worker")), strumenti().some((p) => p.includes("tesseract"))]).toEqual([true, true]);
    await scegli(pagina, unPdfDiImmagini(bolletta));
    await avvisa(pagina, NON_C_E);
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
