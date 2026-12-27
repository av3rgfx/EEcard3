import { type Browser, expect, type Page, type Request, test } from "@playwright/test";
import sharp from "sharp";
import { fotoDelFoglio, SEGRETI, unaFoto } from "../prova/foto-finte.ts";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_TIGLI } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { rifiutoDaVedere } from "../src/lavoro/foto.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { accendiAllOra, clienteEntra, guarda, nonEsceDiLato, senzaErroriDiAccessibilita, TELEFONO } from "./aiuto.ts";

// «Controlla il foglio» (pezzo 7, sessione 7k; docs/storie-di-prova.md, «Pezzo 7», storia 2): Luca fotografa il foglio della banca, lo guarda e lo
// manda. Mercoledì 3 marzo 2027 dalle 10, in un database suo che alla fine sparisce. La coda delle foto, senza browser, è in tests/fogli.test.ts.
// Fogli, banche, IBAN e persone sono inventati, e le foto le fa la prova.
const APP = "http://localhost:3135";
const [MARZO, MARTA, LUCA] = ["2027-03-01", "marta.ferri@esempio.it", "luca.benassi@esempio.it"] as const;
const PAGINA = `/casa/${ID_TIGLI}/contabile`;
const IL_TEMPO_DI_LEGGERE = 900;
const PREPARATA = { timeout: 15_000 };

test.use({ baseURL: APP });
test.describe.configure({ timeout: 90_000 });
test.describe("Controlla il foglio", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  let foglio: Buffer;
  let seconda: Buffer;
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
    [foglio, seconda] = await Promise.all([fotoDelFoglio(), fotoDelFoglio({ pagina: 2, angoli: [[0.2, 0.2], [0.85, 0.12], [0.93, 0.8], [0.14, 0.9]] })]);
    spegni = await accendiAllOra("2027-03-03T10:00:00+01:00", 3135);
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

  const contabili = async () => (await prova.pool.query<{ id: string }>("select id from contabile_di_chi_abita")).rows.map((r) => r.id);
  const entra = async (browser: Browser, chi: string = LUCA, indirizzo = PAGINA) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: TELEFONO });
    const pagina = await contesto.newPage();
    await clienteEntra(pagina, chi);
    await pagina.waitForURL(/\/casa(\/|$)/);
    const richieste: Request[] = [];
    pagina.on("request", (r) => void richieste.push(r));
    // Ciò che si vede è un indirizzo che vale solo nella pagina, e ciò che parte il browser non lo racconta: la prova tiene da parte tutti e due.
    await pagina.addInitScript(() => {
      const [crea, visti] = [URL.createObjectURL.bind(URL), new Map<string, Blob>()];
      URL.createObjectURL = (file: Blob) => {
        const url = crea(file);
        visti.set(url, file);
        return url;
      };
      const [manda, mandati] = [Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "send")?.value as (corpo: unknown) => void, [] as Blob[]];
      XMLHttpRequest.prototype.send = function (corpo) {
        if (corpo instanceof Blob) mandati.push(corpo);
        manda.call(this, corpo);
      };
      Object.assign(window, { visti, mandati });
    });
    await pagina.goto(indirizzo);
    const foto = () => richieste.filter((r) => r.method() === "POST" && r.url().includes("/contabile/foto"));
    const unioni = () => richieste.filter((r) => r.method() === "POST" && r.url().includes("/contabile/file"));
    return { pagina, richieste, foto, unioni };
  };
  type Scelta = { name: string; mimeType: string; buffer: Buffer };
  const jpeg = (buffer: Buffer, name = "IMG_2043.jpg"): Scelta => ({ name, mimeType: "image/jpeg", buffer });
  const scegli = (pagina: Page, ...file: Scelta[]) => pagina.locator("input[type=file]").first().setInputFiles(file);
  const aggiungi = (pagina: Page, ...file: Scelta[]) => pagina.getByLabel("Aggiungi pagina").setInputFiles(file);
  const pronte = (pagina: Page, quante: number) => expect(pagina.getByText("Pronta da inviare.")).toHaveCount(quante, PREPARATA);
  const invia = async (pagina: Page) => {
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Invia a Marta Ferri" }).click();
  };
  const inviata = (pagina: Page) => expect(pagina.getByText("Contabile inviata a Marta Ferri.")).toBeVisible(PREPARATA);
  // Ciò che si vede nella pagina e ciò che è partito, byte per byte.
  type Tenuti = { visti: Map<string, Blob>; mandati: Blob[] };
  const cheSiVede = async (pagina: Page, n = 0) =>
    Buffer.from(await pagina.getByRole("img", { name: /foglio fotografato/ }).nth(n).evaluate(async (img: HTMLImageElement) => [...new Uint8Array(await ((window as unknown as Tenuti).visti.get(img.src) ?? new Blob()).arrayBuffer())]));
  const partite = async (pagina: Page) =>
    (await pagina.evaluate(async () => Promise.all((window as unknown as Tenuti).mandati.map(async (b) => [...new Uint8Array(await b.arrayBuffer())])))).map((b) => Buffer.from(b));
  // Dove sta il marchio rosso della banca, da 0 a 1; null: non c'è.
  const doveIlMarchio = async (file: Buffer) => {
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let [x, y, quanti] = [0, 0, 0];
    for (let n = 0; n < data.length; n += 3) if ((data[n] ?? 0) > 110 && (data[n + 1] ?? 255) < 70 && (data[n + 2] ?? 255) < 70) [x, y, quanti] = [x + ((n / 3) % info.width), y + Math.floor(n / 3 / info.width), quanti + 1];
    return quanti < 50 ? null : { x: x / quanti / info.width, y: y / quanti / info.height, larga: info.width, alta: info.height };
  };

  test("fotografa il foglio, lo vede raddrizzato, e Marta riceve proprio quello", async ({ browser }) => {
    const { pagina, richieste, foto, unioni } = await entra(browser);
    await guarda(pagina, "p7-7k-scegli");
    expect(richieste.filter((r) => /scanic|controlla-il-foglio/.test(r.url()))).toEqual([]);
    await scegli(pagina, jpeg(foglio));
    await expect(pagina.getByRole("heading", { name: "Controlla il foglio" })).toBeFocused(PREPARATA);
    await expect(pagina.getByRole("status").filter({ hasText: "Foglio trovato." })).toBeAttached(PREPARATA);
    await expect(pagina.getByText("Foglio trovato e raddrizzato: controlla che ci sia tutto.")).toBeVisible();
    await pronte(pagina, 1);
    await guarda(pagina, "p7-7k-trovato");
    expect(await contabili()).toEqual([]);
    expect(unioni()).toEqual([]);
    const visto = await cheSiVede(pagina);
    const [partita = Buffer.alloc(0)] = await partite(pagina);
    expect(partita.equals(visto)).toBe(true);
    expect(rifiutoDaVedere(partita)).toBeNull();
    // Dritto e intero: il marchio è dove sta sul foglio, e il foglio è alto e stretto come il vero.
    const marchio = await doveIlMarchio(partita);
    expect(marchio?.x).toBeCloseTo(0.15, 1);
    expect(marchio?.y).toBeCloseTo(0.081, 1);
    expect(Math.max(marchio?.larga ?? 0, marchio?.alta ?? 0)).toBeLessThanOrEqual(2000);
    await invia(pagina);
    await inviata(pagina);
    expect(await contabili()).toHaveLength(1);
    expect(foto()).toHaveLength(1);
    // Da nessuna parte il nome del file, e nessuna richiesta fuori da qui.
    expect(richieste.map((r) => r.url() + JSON.stringify(r.headers())).join()).not.toContain("IMG_2043");
    expect(richieste.map((r) => r.url()).filter((u) => !u.startsWith(APP) && !u.startsWith("blob:"))).toEqual([]);
    await pagina.context().close();
  });
});
