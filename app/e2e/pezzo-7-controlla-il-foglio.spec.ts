import { readdirSync, readFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Browser, expect, type Page, type Request, type Route, test } from "@playwright/test";
import sharp from "sharp";
import { BIANCO_SU_GRIGIO, fotoDelFoglio, INGANNANO, SEGRETI, SUL_TAVOLO, sullaFoto, unaFoto, VALE_IL_PIU_GRANDE } from "../prova/foto-finte.ts";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_LOCAZIONE_IN_CORSO, ID_TIGLI } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { rifiutoDaVedere } from "../src/lavoro/foto.ts";
import { NOMI_DEGLI_ANGOLI } from "../src/lavoro/prepara-la-foto.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, conLImportoSempre, guarda, nonEsceDiLato, senzaErroriDiAccessibilita, TELEFONO } from "./aiuto.ts";

// «Controlla il foglio» (pezzo 7, sessione 7k; docs/storie-di-prova.md, «Pezzo 7», storia 1, passo 3): Luca fotografa il foglio della banca, lo guarda e lo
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
  // Un foglio su un tavolo, che si trova; e due foto in cui il foglio è tutta la foto, e che restano come sono.
  let foglio: Buffer;
  let una: Buffer;
  let due: Buffer;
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
    [foglio, una, due] = await Promise.all([fotoDelFoglio(), unaFoto(), unaFoto({ testo: "Seconda pagina" })]);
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
  const entra = async (browser: Browser, chi: string = LUCA, indirizzo = PAGINA, hasTouch = false) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: TELEFONO, hasTouch });
    const pagina = await contesto.newPage();
    await conLImportoSempre(pagina);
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
      const leggi = (file: Blob) =>
        new Promise((fatto) => {
          const lettore = new FileReader();
          lettore.onload = () => {
            fatto(lettore.result);
          };
          lettore.readAsDataURL(file);
        });
      Object.assign(window, { visti, mandati, leggi });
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
  const LINEE = "Le linee sono sui bordi del foglio? Allora premi «Raddrizza il foglio». Se un angolo è fuori posto toccalo, poi tocca il punto dove va.";
  const RESTA = "La foto resta com'è: controlla che si legga tutto.";
  const RADDRIZZATO = "Foglio raddrizzato: controlla che ci sia tutto.";
  const gliAngoli = (pagina: Page) => pagina.getByRole("group", { name: /^Angoli del foglio/ }).getByRole("button");
  // Da 0 a 1 sulla foto, nel loro ordine.
  const doveSono = (pagina: Page) => gliAngoli(pagina).evaluateAll((a) => a.map((b) => [parseFloat(b.style.left) / 100, parseFloat(b.style.top) / 100] as const));
  const AI_BORDI = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const premi = async (pagina: Page, nome: string) => {
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: nome, exact: true }).click();
  };
  // Quanto è diversa da quella scelta, da 0 a 255, nel punto dove lo è di più: ritagliata o raddrizzata lo è molto.
  const quantoCambia = async (vista: Buffer, scelta: Buffer) => {
    const [a, b] = await Promise.all([vista, scelta].map((f) => sharp(f).greyscale().resize(48, 64, { fit: "fill" }).raw().toBuffer()));
    return Math.max(...(a ?? []).map((v, n) => Math.abs(v - (b?.[n] ?? 0))));
  };
  // Di un colore com'è scritto nella pagina, secondo WCAG.
  const luce = (colore: string) => (colore.match(/\d+/g) ?? []).map((v) => (Number(v) > 10 ? ((Number(v) / 255 + 0.055) / 1.055) ** 2.4 : Number(v) / 3295)).reduce((somma, v, n) => somma + v * ([0.2126, 0.7152, 0.0722][n] ?? 0), 0);
  const HEIC: Scelta = { name: "IMG_0007.HEIC", mimeType: "image/heic", buffer: Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(400)]) };
  // Ogni file si legge piano, come uno che non è sul telefono; la risposta lo fa tornare veloce.
  const perOra = async (pagina: Page, attesa: number) => {
    await pagina.evaluate((attesa) => {
      const leggi = Object.getOwnPropertyDescriptor(Blob.prototype, "arrayBuffer")?.value as () => Promise<ArrayBuffer>;
      Object.assign(window, { attesa });
      Blob.prototype.arrayBuffer = async function () {
        await new Promise((r) => setTimeout(r, (window as unknown as { attesa: number }).attesa));
        return leggi.call(this);
      };
    }, attesa);
    return () => pagina.evaluate(() => void Object.assign(window, { attesa: 0 }));
  };
  const inviata = (pagina: Page) => expect(pagina.getByText("Contabile inviata a Marta Ferri.")).toBeVisible(PREPARATA);
  // Ciò che si vede nella pagina e ciò che è partito, byte per byte.
  type Tenuti = { visti: Map<string, Blob>; mandati: Blob[]; leggi: (file: Blob) => Promise<string> };
  const inByte = (dati: string) => Buffer.from(dati.slice(dati.indexOf(",") + 1), "base64");
  const cheSiVede = async (pagina: Page, n = 0, quale = /foglio fotografato/) =>
    inByte(
      await pagina.getByRole("img", { name: quale }).nth(n).evaluate((img: HTMLImageElement) => (window as unknown as Tenuti).leggi((window as unknown as Tenuti).visti.get(img.src) ?? new Blob())),
    );
  const partite = async (pagina: Page) => (await pagina.evaluate(() => Promise.all((window as unknown as Tenuti).mandati.map((window as unknown as Tenuti).leggi)))).map(inByte);
  // Dove sta il marchio rosso della banca, da 0 a 1; null: non c'è.
  const doveIlMarchio = async (file: Buffer) => {
    const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    let [x, y, quanti] = [0, 0, 0];
    // Anche in ombra: il rosso è molto più degli altri due colori.
    for (let n = 0; n < data.length; n += 3) if ((data[n] ?? 0) > Math.max(60, 2.5 * Math.max(data[n + 1] ?? 255, data[n + 2] ?? 255))) [x, y, quanti] = [x + ((n / 3) % info.width), y + Math.floor(n / 3 / info.width), quanti + 1];
    return quanti < 50 ? null : { x: x / quanti / info.width, y: y / quanti / info.height, larga: info.width, alta: info.height };
  };

  test("fotografa il foglio, guarda le linee, lo raddrizza con un tocco, e Marta riceve proprio quello", async ({ browser }) => {
    const { pagina, richieste, foto, unioni } = await entra(browser);
    await guarda(pagina, "p7-7k-scegli");
    // Le foto partono mentre si guardano: ciò che non parte prima di «Invia» è la contabile.
    await expect(pagina.getByText("Marta Ferri non vede niente finché non premi «Invia a Marta Ferri».")).toBeVisible();
    expect(richieste.filter((r) => /scanic|controlla-il-foglio/.test(r.url()))).toEqual([]);
    await scegli(pagina, jpeg(foglio));
    await expect(pagina.getByRole("heading", { name: "Controlla il foglio" })).toBeFocused(PREPARATA);
    await expect(pagina.getByRole("status").filter({ hasText: "Foglio trovato: controlla le linee." })).toBeAttached(PREPARATA);
    await expect(pagina.getByText(LINEE)).toBeVisible();
    for (const [n, dove] of (await doveSono(pagina)).entries()) for (const [asse, v] of dove.entries()) expect(Math.abs(v - (SUL_TAVOLO[n]?.[asse] ?? 9))).toBeLessThan(0.02);
    // Si vede la foto intera, e niente parte prima del tocco.
    expect(await quantoCambia(await cheSiVede(pagina, 0, /quattro angoli/), foglio)).toBeLessThan(12);
    await expect(pagina.getByRole("button", { name: "Invia a Marta Ferri" })).toHaveAccessibleDescription("Prima raddrizza il foglio, o usa la foto così com'è.");
    await guarda(pagina, "p7-7k-linee");
    expect(foto()).toEqual([]);
    await premi(pagina, "Raddrizza il foglio");
    await expect(pagina.getByText(RADDRIZZATO)).toBeFocused(PREPARATA);
    await pronte(pagina, 1);
    await guarda(pagina, "p7-7k-raddrizzato");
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
    // Da vicino, per leggere anche ciò che è scritto in piccolo: lo stesso file, in un'altra scheda.
    const [grande] = await Promise.all([pagina.context().waitForEvent("page"), pagina.getByRole("link", { name: "Guarda in grande" }).click()]);
    await expect.poll(() => grande.evaluate(() => document.images[0]?.naturalHeight)).toBe(marchio?.alta);
    expect(await grande.evaluate(() => opener === null)).toBe(true);
    await grande.close();
    await invia(pagina);
    await inviata(pagina);
    expect(await contabili()).toHaveLength(1);
    expect(foto()).toHaveLength(1);
    // Da nessuna parte il nome del file, e nessuna richiesta fuori da qui.
    expect(richieste.map((r) => r.url() + JSON.stringify(r.headers())).join()).not.toContain("IMG_2043");
    expect(richieste.map((r) => r.url()).filter((u) => !u.startsWith(APP) && !u.startsWith("blob:"))).toEqual([]);
    await pagina.context().close();
  });

  test("raddrizzare non rende meno leggibile una scritta: il totale in bianco su grigio resta quello della foto", async ({ browser }) => {
    const { pagina } = await entra(browser);
    const scatto = await fotoDelFoglio(BIANCO_SU_GRIGIO);
    await scegli(pagina, jpeg(scatto));
    await expect(pagina.getByText(LINEE)).toBeVisible(PREPARATA);
    await premi(pagina, "Raddrizza il foglio");
    await expect(pagina.getByText(RADDRIZZATO)).toBeVisible(PREPARATA);
    // Dal grigio al bianco, nel mezzo della fascia. Sulla foto sta fra gli stessi quattro angoli.
    const quantoStacca = async (file: Buffer, dove: (u: number, v: number) => number[]) => {
      const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
      const punti: number[] = [];
      for (let v = 1140; v < 1185; v += 0.5) for (let u = 305; u < 500; u += 0.5) {
        const [x = 0, y = 0] = dove(u / 1000, v / 1414);
        punti.push(data[Math.round(y * info.height) * info.width + Math.round(x * info.width)] ?? 0);
      }
      punti.sort((a, b) => a - b);
      return (punti[Math.floor(punti.length * 0.99)] ?? 0) - (punti[Math.floor(punti.length * 0.3)] ?? 0);
    };
    const [prima, dopo] = [await quantoStacca(scatto, (u, v) => [...sullaFoto(BIANCO_SU_GRIGIO.angoli, u, v)]), await quantoStacca(await cheSiVede(pagina), (u, v) => [u, v])];
    expect(prima).toBeGreaterThan(50);
    expect(dopo).toBeGreaterThan(prima * 0.9);
    await pagina.context().close();
  });

  test("un PDF, o niente: ciò che serve alle foto non si scarica", async ({ browser }) => {
    const { pagina, richieste, foto } = await entra(browser);
    await scegli(pagina, { name: "bonifico.pdf", mimeType: "application/pdf", buffer: unPdf() });
    await expect(pagina.getByRole("link", { name: "Guarda il file" })).toBeVisible();
    await invia(pagina);
    await inviata(pagina);
    expect(richieste.map((r) => r.url()).filter((u) => /scanic|controlla-il-foglio/.test(u))).toEqual([]);
    expect(foto()).toEqual([]);
    await pagina.context().close();
  });

  test("con le foto già pronte si sceglie un PDF: prende il loro posto, e arriva solo quello", async ({ browser }) => {
    const { pagina, unioni } = await entra(browser);
    await scegli(pagina, jpeg(una), jpeg(due, "b.jpg"));
    await pronte(pagina, 2);
    await pagina.getByLabel("Scegli un altro file").setInputFiles([{ name: "bonifico.pdf", mimeType: "application/pdf", buffer: unPdf() }]);
    await expect(pagina.getByRole("link", { name: "Guarda il file" })).toBeVisible();
    await expect(pagina.getByRole("heading", { name: /^Pagina / })).toHaveCount(0);
    await invia(pagina);
    await inviata(pagina);
    expect(unioni().map((r) => r.headers()["content-type"])).toEqual(["application/pdf"]);
    expect(await contabili()).toHaveLength(1);
    await pagina.context().close();
  });

  test("lo strumento che trova il foglio non arriva: la foto parte lo stesso, dritta, girata a mano e senza dati nascosti", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await pagina.route(/scanic/, (r) => r.abort());
    await scegli(pagina, jpeg(await unaFoto({ larga: 3000, alta: 4000, girata: true, segreti: true })));
    await expect(pagina.getByText(RESTA)).toBeVisible(PREPARATA);
    await expect(pagina.getByRole("button", { name: "Raddrizza il foglio" })).toHaveCount(0);
    await pronte(pagina, 1);
    await pagina.getByRole("button", { name: "Ruota" }).click();
    await expect.poll(async () => (await partite(pagina)).length, PREPARATA).toBe(2);
    await pronte(pagina, 1);
    const [prima, girata] = await partite(pagina);
    if (!prima || !girata) throw new Error("mancano le foto partite");
    expect((await cheSiVede(pagina)).equals(girata)).toBe(true);
    // Il rosso in alto a sinistra; girata verso destra, in alto a destra.
    const dove = await doveIlMarchio(prima);
    expect([dove?.larga, dove?.alta, (dove?.x ?? 1) < 0.1, (dove?.y ?? 1) < 0.1]).toEqual([1500, 2000, true, true]);
    const poi = await doveIlMarchio(girata);
    expect([poi?.larga, poi?.alta, (poi?.x ?? 0) > 0.9, (poi?.y ?? 1) < 0.1]).toEqual([2000, 1500, true, true]);
    for (const f of [prima, girata]) {
      const { exif, icc, orientation } = await sharp(f).metadata();
      expect([exif, orientation, icc === undefined || !icc.includes("Telefono")]).toEqual([undefined, undefined, true]);
      for (const segreto of [SEGRETI.marca, SEGRETI.modello, SEGRETI.nota, SEGRETI.quando]) expect(f.includes(segreto)).toBe(false);
    }
    await invia(pagina);
    await inviata(pagina);
    expect(await contabili()).toHaveLength(1);
    await pagina.context().close();
  });

  test("rete debole e file lontani: lo strumento si aspetta una volta sola, e finché un file si legge non si invia senza di lui", async ({ browser }) => {
    test.setTimeout(150_000);
    const { pagina, unioni } = await entra(browser);
    // Il collegamento resta appeso: né sì né no.
    await pagina.route(/scanic/, () => undefined);
    const piccole = await Promise.all([1, 2, 3].map((n) => unaFoto({ larga: 707, alta: 1000, testo: `Foglio ${String(n)}` })));
    await scegli(pagina, ...piccole.map((f, n) => jpeg(f, `${String(n)}.jpg`)));
    // Dieci secondi per la prima, e per le altre niente: senza, sarebbero trenta.
    await expect(pagina.getByText(RESTA)).toHaveCount(3, { timeout: 18_000 });
    await pronte(pagina, 3);
    // Un file che sta in un altro posto, e arriva piano.
    await pagina.evaluate(() => {
      const leggi = Object.getOwnPropertyDescriptor(Blob.prototype, "arrayBuffer")?.value as () => Promise<ArrayBuffer>;
      Blob.prototype.arrayBuffer = async function () {
        await new Promise((r) => setTimeout(r, 2_000));
        return leggi.call(this);
      };
    });
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await aggiungi(pagina, jpeg(una));
    const invio = pagina.getByRole("button", { name: "Invia a Marta Ferri" });
    await expect(invio).toHaveAccessibleDescription("Aspetta che la foto sia pronta.");
    await pagina.locator("form").evaluate((f: HTMLFormElement) => {
      f.requestSubmit();
    });
    await expect(pagina.getByRole("heading", { name: "Pagina 4 di 4" })).toBeVisible(PREPARATA);
    expect(unioni()).toEqual([]);
    // Uno arriva piano, e intanto se ne sceglie un altro: quello lasciato non conta più. Prima si ferma mentre si apre, poi mentre si guarda che cos'è.
    const siFermaAllaLettura = (quale: number) =>
      pagina.evaluate((quale) => {
        const leggi = Object.getOwnPropertyDescriptor(Blob.prototype, "arrayBuffer")?.value as () => Promise<ArrayBuffer>;
        let volte = 0;
        Blob.prototype.arrayBuffer = async function () {
          if ((volte += 1) === quale) await new Promise(() => undefined);
          return leggi.call(this);
        };
      }, quale);
    await pagina.unroute(/scanic/);
    await pagina.reload();
    await siFermaAllaLettura(2);
    await scegli(pagina, jpeg(una));
    await expect(pagina.getByText("Preparo la foto…")).toBeVisible();
    await pagina.getByLabel("Scegli un altro file").setInputFiles([jpeg(due)]);
    await pronte(pagina, 1);
    // La prima di tre non arriva mai, e tiene ferme le altre: si può togliere, e dopo un po' le altre partono.
    await pagina.reload();
    await siFermaAllaLettura(4);
    await scegli(pagina, jpeg(foglio), jpeg(una, "b.jpg"), jpeg(due, "c.jpg"));
    await expect(pagina.getByText("Preparo la foto…")).toHaveCount(3);
    await guarda(pagina, "p7-7k-preparo");
    await premi(pagina, "Togli la pagina 1");
    await expect(pagina.getByRole("heading", { name: "Pagina 1 di 2" })).toBeFocused();
    // Chi con la tastiera è su un pulsante che c'è ancora ci resta, quando la foto è pronta.
    const togli = pagina.getByRole("button", { name: "Togli la pagina 2" });
    await togli.focus();
    await expect(pagina.getByText("Pronta da inviare.")).toHaveCount(2, { timeout: 25_000 });
    await expect(togli).toBeFocused();
    await pagina.reload();
    await siFermaAllaLettura(1);
    await scegli(pagina, jpeg(una));
    await expect(pagina.getByText("Apro il file…")).toBeVisible();
    await scegli(pagina, { name: "banca.pdf", mimeType: "application/pdf", buffer: unPdf() });
    await expect(pagina.getByText("banca.pdf")).toBeVisible();
    await expect(pagina.getByText("Apro il file…")).toHaveCount(0);
    await invia(pagina);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("cambiare idea mentre un file arriva piano: conta solo l'ultimo, e finché non è arrivato non parte quello di prima", async ({ browser }) => {
    const { pagina, unioni } = await entra(browser);
    const pdf = (name: string) => ({ name, mimeType: "application/pdf", buffer: unPdf() });
    // Quanto si aspetta ogni lettura, in ordine; null: non finisce mai.
    const letture = (attese: (number | null)[]) =>
      pagina.evaluate((attese) => {
        const leggi = Object.getOwnPropertyDescriptor(Blob.prototype, "arrayBuffer")?.value as () => Promise<ArrayBuffer>;
        Blob.prototype.arrayBuffer = async function () {
          const attesa = attese.shift();
          await new Promise((r) => attesa !== null && setTimeout(r, attesa ?? 0));
          return leggi.call(this);
        };
      }, attese);
    const campo = pagina.locator("input[type=file]");
    const apro = pagina.getByText("Apro il file…");
    await campo.setInputFiles([pdf("primo.pdf")]);
    await expect(pagina.getByText("primo.pdf")).toBeVisible();
    await letture([1_200, 4_000]);
    await campo.setInputFiles([jpeg(una)]);
    await campo.setInputFiles([pdf("terzo.pdf")]);
    await pagina.waitForTimeout(2_000);
    await expect(apro).toBeVisible();
    await expect(pagina.getByRole("button", { name: "Invia a Marta Ferri" })).toHaveAccessibleDescription("Aspetta che il file sia pronto.");
    await pagina.locator("form").evaluate((f: HTMLFormElement) => {
      f.requestSubmit();
    });
    await expect(pagina.getByText("terzo.pdf")).toBeVisible(PREPARATA);
    await expect(apro).toHaveCount(0);
    expect(unioni()).toEqual([]);
    // Il pezzo della pagina per le foto arriva piano: intanto sceglie il PDF, ed è lui che resta.
    let arriva: () => void = () => undefined;
    await pagina.route(/controlla-il-foglio/, async (r) => {
      await new Promise<void>((si) => { arriva = si; });
      await r.continue();
    });
    await campo.setInputFiles([jpeg(una)]);
    await expect(pagina.getByText("Apro la foto…")).toBeVisible();
    await campo.setInputFiles([pdf("intanto.pdf")]);
    await expect(pagina.getByText("intanto.pdf")).toBeVisible();
    const arrivato = pagina.waitForResponse(/controlla-il-foglio/);
    arriva();
    await arrivato;
    await pagina.waitForTimeout(500);
    await expect(pagina.getByText("intanto.pdf")).toBeVisible();
    await expect(pagina.getByRole("heading", { name: "Controlla il foglio" })).toHaveCount(0);
    // Lasciato subito, prima ancora di dire che si aspetta.
    await letture([null]);
    await campo.setInputFiles([jpeg(una)]);
    await campo.setInputFiles([pdf("quarto.pdf")]);
    await expect(pagina.getByText("quarto.pdf")).toBeVisible();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await expect(apro).toHaveCount(0);
    await invia(pagina);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("il foglio non si trova: la foto resta com'è, pronta; e chi vuole mette gli angoli con un tocco o con la tastiera, e restano sulla foto anche al computer", async ({ browser }) => {
    const { pagina, foto } = await entra(browser);
    await scegli(pagina, jpeg(await fotoDelFoglio({ confuso: true })));
    await expect(pagina.getByText(RESTA)).toBeVisible(PREPARATA);
    await pronte(pagina, 1);
    await guarda(pagina, "p7-7k-resta-com-e");
    await premi(pagina, "Raddrizza il foglio");
    await expect(pagina.getByText("Tocca un angolo, poi il punto dove va.")).toBeVisible();
    await expect(gliAngoli(pagina).first()).toBeFocused();
    expect(await doveSono(pagina)).toEqual(AI_BORDI);
    // «Invia» c'è, spento, con il perché; e si può ancora scegliere un altro file.
    const invio = pagina.getByRole("button", { name: "Invia a Marta Ferri" });
    await expect(invio).toHaveAccessibleDescription("Prima raddrizza il foglio, o usa la foto così com'è.");
    await expect(pagina.getByLabel("Scegli un altro file")).toBeEnabled();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.locator("form").evaluate((f: HTMLFormElement) => {
      f.requestSubmit();
    });
    const laFoto = pagina.getByRole("img", { name: /quattro angoli/ });
    const angolo = (nome: string) => pagina.getByRole("button", { name: `Angolo ${nome}`, exact: true });
    const nomi = NOMI_DEGLI_ANGOLI;
    // Dove sta un angolo, da 0 a 1 sulla foto.
    const dove = async (nome: string) => {
      const [f, a] = [await laFoto.boundingBox(), await angolo(nome).boundingBox()];
      return f && a ? [(a.x + a.width / 2 - f.x) / f.width, (a.y + a.height / 2 - f.y) / f.height] : [];
    };
    const vicini = (a: number[], b: readonly number[], quanto = 0.01) => a.length === 2 && a.every((v, n) => Math.abs(v - (b[n] ?? 9)) < quanto);
    // Il primo lo si trascina.
    const da = await angolo("in alto a sinistra").boundingBox();
    const f = await laFoto.boundingBox();
    if (!da || !f) throw new Error("manca la foto");
    await pagina.mouse.move(da.x + 22, da.y + 22);
    await pagina.mouse.down();
    await pagina.mouse.move(f.x + 0.5 * f.width, f.y + 0.4 * f.height, { steps: 4 });
    await pagina.mouse.up();
    expect(vicini(await dove("in alto a sinistra"), [0.5, 0.4])).toBe(true);
    // Scelto con la tastiera dopo averne trascinato un altro: il tocco è suo, anche se quello è più vicino.
    await angolo("in basso a sinistra").press("Enter");
    await laFoto.click({ position: { x: 0.35 * f.width, y: 0.5 * f.height }, force: true });
    expect([vicini(await dove("in basso a sinistra"), [0.35, 0.5]), vicini(await dove("in alto a sinistra"), [0.5, 0.4])]).toEqual([true, true]);
    // Se non se ne è toccato uno, un tocco sulla foto porta lì il più vicino, e non sempre il primo.
    await laFoto.click({ position: { x: 0.9 * f.width, y: 0.65 * f.height }, force: true });
    await expect(pagina.getByText("Angolo scelto: in basso a destra")).toBeVisible();
    expect([vicini(await dove("in basso a destra"), [0.9, 0.65]), vicini(await dove("in alto a sinistra"), [0.5, 0.4])]).toEqual([true, true]);
    await laFoto.click({ position: { x: 0.2 * f.width, y: 0.7 * f.height }, force: true });
    expect([vicini(await dove("in basso a sinistra"), [0.2, 0.7]), vicini(await dove("in basso a destra"), [0.9, 0.65])]).toEqual([true, true]);
    // Un dito che tocca un angolo si muove sempre un po': resta un tocco, e il punto dopo è suo anche se un altro è più vicino.
    const primo = await angolo("in alto a sinistra").boundingBox();
    if (!primo) throw new Error("manca l'angolo");
    await pagina.mouse.move(primo.x + 30, primo.y + 30);
    await pagina.mouse.down();
    await pagina.mouse.move(primo.x + 32, primo.y + 33);
    await pagina.mouse.up();
    expect(vicini(await dove("in alto a sinistra"), [0.5, 0.4])).toBe(true);
    await laFoto.click({ position: { x: 0.3 * f.width, y: 0.6 * f.height }, force: true });
    expect([vicini(await dove("in alto a sinistra"), [0.3, 0.6]), vicini(await dove("in basso a sinistra"), [0.2, 0.7])]).toEqual([true, true]);
    // «Angolo dopo» ne sceglie uno, e il tocco è suo.
    await premi(pagina, "Angolo dopo");
    await laFoto.click({ position: { x: 0.8 * f.width, y: 0.6 * f.height }, force: true });
    expect([vicini(await dove("in alto a destra"), [0.8, 0.6]), vicini(await dove("in basso a destra"), [0.9, 0.65])]).toEqual([true, true]);
    // Gli altri si toccano, poi si tocca il punto.
    for (const [n, nome] of nomi.entries()) {
      const [x = 0, y = 0] = SUL_TAVOLO[n] ?? [];
      await angolo(nome).click();
      await expect(pagina.getByText(`Angolo scelto: ${nome}`)).toBeVisible();
      const ora = await laFoto.boundingBox();
      // Vicino, non esatto: il resto con la tastiera e con i pulsanti.
      await laFoto.click({ position: { x: (x + 0.02) * (ora?.width ?? 0), y: (y - 0.02) * (ora?.height ?? 0) }, force: true });
      expect(vicini(await dove(nome), [x + 0.02, y - 0.02])).toBe(true);
      await angolo(nome).press("ArrowLeft");
      await angolo(nome).press("ArrowDown");
      await pagina.getByRole("button", { name: "Sinistra", exact: true }).click();
      await pagina.getByRole("button", { name: "Giù" }).click();
      expect(vicini(await dove(nome), [x, y])).toBe(true);
    }
    await guarda(pagina, "p7-7k-angoli");
    // I cerchi si vedono sul foglio bianco e sul tavolo scuro, in chiaro e in scuro: sono di due colori lontani fra loro.
    for (const colorScheme of ["dark", "light"] as const) {
      await pagina.emulateMedia({ colorScheme });
      for (const coppia of await gliAngoli(pagina).locator("span").evaluateAll((cerchi) => cerchi.map((c) => [getComputedStyle(c).borderTopColor, getComputedStyle(c).backgroundColor]))) {
        const [chiara = 0, scura = 0] = coppia.map(luce).sort((a, b) => b - a);
        expect((chiara + 0.05) / (scura + 0.05)).toBeGreaterThan(3);
      }
    }
    for (const misure of [COMPUTER, { width: 320, height: 640 }, TELEFONO]) {
      await pagina.setViewportSize(misure);
      await nonEsceDiLato(pagina);
      for (const [n, nome] of nomi.entries()) expect(vicini(await dove(nome), SUL_TAVOLO[n] ?? [])).toBe(true);
      // Il perché sotto «Invia» non allunga il pulsante accanto.
      expect((await pagina.locator("label", { hasText: "Scegli un altro file" }).boundingBox())?.height).toBeLessThan(56);
    }
    // Due angoli uno sull'altro: lo dice, e non raddrizza.
    await angolo("in basso a sinistra").focus();
    for (let n = 0; n < 80; n += 1) await pagina.keyboard.press("ArrowRight");
    await pagina.getByRole("button", { name: "Raddrizza il foglio" }).click();
    await expect(pagina.getByRole("alert")).toContainText("Così il foglio uscirebbe storto");
    for (let n = 0; n < 80; n += 1) await pagina.getByRole("button", { name: "Angolo in basso a sinistra" }).press("ArrowLeft");
    const [x = 0] = await dove("in basso a sinistra");
    for (let n = Math.round((0.11 - x) * 100); n > 0; n -= 1) await pagina.keyboard.press("ArrowRight");
    expect(foto()).toHaveLength(1);
    await pagina.getByRole("button", { name: "Raddrizza il foglio" }).click();
    await expect(pagina.getByText(RADDRIZZATO)).toBeFocused(PREPARATA);
    await pronte(pagina, 1);
    const marchio = await doveIlMarchio(await cheSiVede(pagina));
    expect([Math.abs((marchio?.x ?? 0) - 0.15) < 0.03, Math.abs((marchio?.y ?? 0) - 0.081) < 0.03]).toEqual([true, true]);
    await invia(pagina);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("nessuna foto si ritaglia da sola, nemmeno quando una cosa stampata sembra il bordo del foglio; e con gli angoli ai bordi della foto «Raddrizza» la lascia com'è", async ({ browser }) => {
    test.setTimeout(150_000);
    const { pagina } = await entra(browser);
    for (const [come, quale] of Object.entries(INGANNANO)) {
      await pagina.reload();
      const scatto = await fotoDelFoglio(quale);
      await scegli(pagina, jpeg(scatto));
      // Fuori da ciò che si è trovato il foglio continua, e le linee non si propongono.
      await expect(pagina.getByText(RESTA), come).toBeVisible(PREPARATA);
      expect(await quantoCambia(await cheSiVede(pagina), scatto), come).toBeLessThan(12);
      await guarda(pagina, `p7-7k-inganna-${come.replace(" ", "-")}`);
      await pronte(pagina, 1);
      expect(await quantoCambia((await partite(pagina)).at(-1) ?? Buffer.alloc(0), scatto), come).toBeLessThan(12);
    }
    // Apre gli angoli e preme subito: da raddrizzare non c'è niente, e non si dice che lo è.
    await pagina.reload();
    await scegli(pagina, jpeg(una));
    await pronte(pagina, 1);
    await premi(pagina, "Raddrizza il foglio");
    expect(await doveSono(pagina)).toEqual(AI_BORDI);
    await premi(pagina, "Raddrizza il foglio");
    await expect(pagina.getByText(RESTA)).toBeFocused();
    await pronte(pagina, 1);
    expect(await quantoCambia(await cheSiVede(pagina), una)).toBeLessThan(12);
    await pagina.context().close();
  });

  test("con il dito: dopo aver trascinato un angolo, il tocco dopo porta il più vicino", async ({ browser }) => {
    const { pagina } = await entra(browser, LUCA, PAGINA, true);
    await scegli(pagina, jpeg(foglio));
    await expect(pagina.getByText(LINEE)).toBeVisible(PREPARATA);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    const comando = await pagina.context().newCDPSession(pagina);
    const f = await pagina.getByRole("img", { name: /quattro angoli/ }).boundingBox();
    if (!f) throw new Error("manca la foto");
    // Il dito va da un punto all'altro della foto: un punto solo è un tocco.
    const dito = async (...punti: (readonly [number, number])[]) => {
      for (const [n, [x, y]] of punti.entries()) await comando.send("Input.dispatchTouchEvent", { type: n === 0 ? "touchStart" : "touchMove", touchPoints: [{ x: f.x + x * f.width, y: f.y + y * f.height }] });
      await comando.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await pagina.waitForTimeout(400);
    };
    const [altoSinistra] = SUL_TAVOLO;
    await dito(altoSinistra);
    await expect(pagina.getByText("Angolo scelto: in alto a sinistra")).toBeVisible();
    await dito(altoSinistra, [0.25, 0.2], [0.3, 0.3]);
    await dito([0.7, 0.8]);
    const [primo, , terzo] = await doveSono(pagina);
    for (const [ora, dove] of [[primo, [0.3, 0.3]], [terzo, [0.7, 0.8]]] as const) for (const asse of [0, 1] as const) expect(Math.abs((ora?.[asse] ?? 9) - dove[asse])).toBeLessThan(0.02);
    await pagina.context().close();
  });

  test("una foto che non si apre si legge anche accanto a «Invia»: chi guarda un'altra pagina non manda una contabile con una pagina in meno", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, jpeg(una));
    await pronte(pagina, 1);
    await aggiungi(pagina, jpeg(foglio, "b.jpg"), HEIC);
    // Lo schermo è sulla pagina nuova, e l'avviso resta sopra.
    const avviso = pagina.getByRole("alert");
    await expect(avviso).toHaveText(/formato dell'iPhone/, PREPARATA);
    await premi(pagina, "Raddrizza il foglio pagina 2");
    await pronte(pagina, 2);
    await expect(avviso).not.toBeInViewport();
    const manca = pagina.getByText("Non aggiunta: IMG_0007.HEIC. Prima di inviare guarda se manca una pagina.");
    const invio = pagina.getByRole("button", { name: "Invia a Marta Ferri" });
    const primaDiInviare = async () => {
      await invio.scrollIntoViewIfNeeded();
      await expect(invio).toBeInViewport({ ratio: 1 });
      await expect(manca).toBeInViewport({ ratio: 1 });
    };
    await primaDiInviare();
    await guarda(pagina, "p7-7k-non-aggiunta");
    await senzaErroriDiAccessibilita(pagina);
    await premi(pagina, "Sposta prima la pagina 2");
    await expect(avviso).toHaveCount(0);
    await primaDiInviare();
    // La stessa, che adesso si apre: non manca più.
    await aggiungi(pagina, jpeg(due, HEIC.name));
    await pronte(pagina, 3);
    await expect(manca).toHaveCount(0);
    await invia(pagina);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("la rete cade alla terza foto: le prime due non ripartono; si riordinano, e la contabile ha le tre pagine in quell'ordine", async ({ browser }) => {
    const { pagina, foto, unioni } = await entra(browser);
    let cadute = 0;
    let arrivate = 0;
    await pagina.route("**/contabile/foto", async (r) => {
      if (arrivate === 2 && cadute < 4) {
        cadute += 1;
        await r.abort("internetdisconnected");
        return;
      }
      arrivate += 1;
      await r.continue();
    });
    // Schermate dell'app della banca: lì un foglio non c'è, e restano come sono.
    const schermata = (colore: string) => sharp({ create: { width: 800, height: 1700, channels: 3, background: colore } }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1700"><rect x="60" y="300" width="680" height="1100" rx="30" fill="#fff"/><text x="110" y="420" font-size="44" font-family="sans-serif">Bonifico eseguito</text></svg>`) }]).png().toBuffer();
    const [blu, verde, viola] = await Promise.all(["#1d3fbb", "#167a4a", "#6b2fa0"].map(schermata));
    if (!blu || !verde || !viola) throw new Error("mancano le schermate");
    await scegli(pagina, { name: "1.png", mimeType: "image/png", buffer: blu }, { name: "2.png", mimeType: "image/png", buffer: verde });
    await pronte(pagina, 2);
    await expect(pagina.getByText(RESTA)).toHaveCount(2);
    await aggiungi(pagina, { name: "3.png", mimeType: "image/png", buffer: viola });
    await expect(pagina.getByRole("heading", { name: "Pagina 3 di 3" })).toBeFocused(PREPARATA);
    await expect(pagina.getByText("Non è ancora arrivata: riprovo da sola fra poco.")).toBeVisible(PREPARATA);
    await guarda(pagina, "p7-7k-riprova-da-sola");
    await expect(pagina.getByRole("alert")).toHaveText("Pagina 3. Questa foto non è arrivata: la rete si è interrotta, o qui va troppo piano. È ancora qui, non serve rifarla.", { timeout: 30_000 });
    // Il numero segue la pagina.
    await pagina.getByRole("button", { name: "Sposta prima la pagina 3" }).click();
    await expect(pagina.getByRole("alert")).toHaveText(/^Pagina 2\. Questa foto/);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Sposta prima la pagina 3" }).click();
    await expect(pagina.getByRole("alert")).toHaveText(/^Pagina 3\. Questa foto/);
    // Le prove decise, e non una di più.
    expect([cadute, foto().length]).toEqual([4, 6]);
    await guarda(pagina, "p7-7k-rete-caduta");
    expect(foto()).toHaveLength(6);
    await pagina.getByRole("button", { name: "Riprova" }).click();
    await pronte(pagina, 3);
    expect(foto()).toHaveLength(7);
    await pagina.getByRole("button", { name: "Sposta prima la pagina 3" }).click();
    await expect(pagina.getByRole("status").filter({ hasText: "Adesso è la pagina 2." })).toBeAttached();
    // Quella spostata è sotto gli occhi, e la tastiera riparte da lì.
    await expect(pagina.getByRole("heading", { name: "Pagina 2 di 3" })).toBeFocused();
    await expect(pagina.getByRole("heading", { name: "Pagina 2 di 3" })).toBeInViewport();
    await pagina.setViewportSize({ width: 320, height: 640 });
    await nonEsceDiLato(pagina);
    await senzaErroriDiAccessibilita(pagina);
    await pagina.setViewportSize(TELEFONO);
    await guarda(pagina, "p7-7k-tre-pagine");
    const numeri = await Promise.all(foto().map(async (f) => ((await (await f.response())?.json().catch(() => null)) as { id?: string } | null)?.id));
    const [a, b, , , , , c] = numeri;
    await invia(pagina);
    await inviata(pagina);
    expect(new URL(unioni()[0]?.url() ?? APP).searchParams.get("foto")).toBe([a, c, b].join());
    expect([unioni().length, foto().length, (await contabili()).length]).toEqual([1, 7, 1]);
    // Marta la apre: tre pagine.
    const marta = await entra(browser, MARTA, `/casa/${ID_TIGLI}`);
    const pdf = await marta.pagina.request.get(`/contabili/${(await contabili())[0] ?? ""}/contabile.pdf`);
    expect([pdf.status(), (await pdf.body()).toString("latin1").match(/\/Type\s*\/Page\b/g)?.length]).toEqual([200, 3]);
    for (const p of [pagina, marta.pagina]) await p.context().close();
  });

  test("senza rete «Invia» dice accanto al pulsante quale foto manca, quelle dopo non fingono di partire, e «Riprova» non perde il fuoco", async ({ browser }) => {
    test.setTimeout(150_000);
    const { pagina, foto } = await entra(browser);
    await pagina.route("**/contabile/foto", (r) => r.abort("internetdisconnected"));
    await scegli(pagina, jpeg(una), jpeg(due, "b.jpg"));
    await expect(pagina.getByText(RESTA)).toHaveCount(2, PREPARATA);
    await invia(pagina);
    const accanto = pagina.locator("#invio-esito");
    await expect(accanto).toHaveText("La pagina 1 non è arrivata, e la contabile non è partita. Le foto sono ancora qui: premi di nuovo.", { timeout: 40_000 });
    await expect(accanto).toBeFocused();
    await expect(accanto).toBeInViewport();
    await expect(pagina.getByText("Non è ancora partita.")).toHaveCount(1);
    await expect(pagina.getByText("La carico intanto che guardi…")).toHaveCount(0);
    await guarda(pagina, "p7-7k-senza-rete");
    // Chi torna a lavorare su un'altra pagina resta lì: il riquadro se ne va, e quando la foto è pronta non torna a prendersi lo schermo.
    const ruota = pagina.getByRole("button", { name: "Ruota la pagina 2" });
    await ruota.click();
    await expect(pagina.getByRole("status").filter({ hasText: "Foto girata." })).toBeAttached(PREPARATA);
    await expect(accanto).toHaveCount(0);
    await expect(ruota).toBeFocused();
    await invia(pagina);
    await expect(accanto).toBeFocused({ timeout: 40_000 });
    const provate = foto().length;
    await pagina.unroute("**/contabile/foto");
    await pagina.getByRole("button", { name: "Riprova" }).press("Enter");
    await expect(pagina.locator(":focus")).toHaveText(RESTA);
    await pronte(pagina, 2);
    expect(foto()).toHaveLength(provate + 2);
    // Non è più vero, e non si legge più; e il fuoco resta dov'è.
    await expect(accanto).toHaveCount(0);
    await expect(pagina.locator(":focus")).toHaveText(RESTA);
    // Se la foto non va mentre si aspetta, il perché è già sotto il pulsante: il fuoco, che il pulsante spento aveva perso, torna lì.
    await pagina.route("**/contabile/foto", async (r) => {
      await new Promise((fatto) => setTimeout(fatto, 2_000));
      await r.fulfill({ status: 422, json: { rifiuto: "Questa foto non va: prova della prova.", riprova: false } });
    });
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    const prima = foto().length;
    await pagina.getByRole("button", { name: "Ruota la pagina 2" }).click();
    await expect.poll(() => foto().length, PREPARATA).toBe(prima + 1);
    await invia(pagina);
    await expect(pagina.getByText("Aspetto le foto e preparo la contabile…")).toBeVisible();
    const invio = pagina.getByRole("button", { name: "Invia a Marta Ferri" });
    await expect(invio).toHaveAccessibleDescription("La pagina 2 non si può mandare: toglila.");
    await expect(invio).toBeFocused();
    await expect(accanto).toHaveCount(0);
    // Ma chi intanto è passato altrove, con la tastiera, resta dov'è.
    await pagina.getByRole("button", { name: "Ruota la pagina 2" }).click();
    await expect.poll(() => foto().length, PREPARATA).toBe(prima + 2);
    await invia(pagina);
    await expect(pagina.getByText("Aspetto le foto e preparo la contabile…")).toBeVisible();
    const casa = pagina.getByRole("link", { name: "La casa" });
    await casa.focus();
    await expect(invio).toHaveAccessibleDescription("La pagina 2 non si può mandare: toglila.");
    await expect(pagina.getByText("Aspetto le foto e preparo la contabile…")).toHaveCount(0);
    await expect(casa).toBeFocused();
    await pagina.unroute("**/contabile/foto");
    await pagina.getByRole("button", { name: "Ruota la pagina 2" }).click();
    await pronte(pagina, 2);
    await invia(pagina);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("lo schermo resta dove si guarda: una foto che finisce di prepararsi non lo sposta, e ciò che si legge è il perché di adesso", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, jpeg(una));
    await pronte(pagina, 1);
    // Un tocco, in Safari, lascia il fuoco sulla pagina intera: vale per la foto che resta com'è e per il foglio trovato, che apre i suoi angoli.
    for (const [file, n] of [[due, 2], [foglio, 3]] as const) {
      await aggiungi(pagina, jpeg(file, `${String(n)}.jpg`));
      await expect(pagina.getByRole("heading", { name: `Pagina ${String(n)} di ${String(n)}` })).toBeFocused();
      await expect(pagina.getByText("Preparo la foto…")).toBeVisible();
      const [alto, eAncoraQui] = await pagina.evaluate(() => {
        document.querySelector("main")?.focus();
        scrollTo(0, 0);
        return [scrollY, document.activeElement?.tagName];
      });
      expect(eAncoraQui).toBe("MAIN");
      await expect(pagina.getByText("Preparo la foto…")).toHaveCount(0, PREPARATA);
      await pagina.waitForTimeout(300);
      expect(await pagina.evaluate(() => [scrollY, document.activeElement?.tagName])).toEqual([alto, "MAIN"]);
    }
    await expect(pagina.getByRole("group", { name: "Angoli del foglio pagina 3" })).toHaveCount(1);
    // Mentre si mettono gli angoli arriva una foto che non si apre, scelta poco prima: si annuncia, e lo schermo e il fuoco restano sull'angolo.
    const avviso = pagina.getByRole("alert");
    const suGliAngoli = pagina.getByRole("button", { name: "Angolo in basso a destra pagina 3" });
    const letto = await perOra(pagina, 1_500);
    const altroFile = pagina.getByLabel("Scegli un altro file");
    for (const [comeInSafari, alPostoDiQueste] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      // Lo stesso se si voleva cambiare documento: guardare se quella nuova va può durare, e intanto si torna sugli angoli.
      if (alPostoDiQueste) await altroFile.setInputFiles([HEIC]);
      else {
        await aggiungi(pagina, HEIC);
        await expect(pagina.getByRole("heading", { name: "Pagina 4 di 4" })).toBeFocused(PREPARATA);
      }
      await suGliAngoli.click();
      if (comeInSafari) await pagina.locator("main").evaluate((m) => { m.focus({ preventScroll: true }); });
      const alto = await pagina.evaluate(() => scrollY);
      await expect(avviso).toHaveText(/formato dell'iPhone/, PREPARATA);
      await expect(comeInSafari ? pagina.locator("main") : suGliAngoli).toBeFocused();
      // Il riquadro sta sopra: il browser tiene fermo ciò che si guarda, o sposta solo di quanto è alto lui.
      expect(Math.abs((await pagina.evaluate(() => scrollY)) - alto)).toBeLessThan(200);
      await expect(suGliAngoli).toBeInViewport();
      // Così se ne va, e quello dopo è un altro.
      await premi(pagina, "Sposta prima la pagina 2");
      await expect(avviso).toHaveCount(0);
    }
    // Ma se si guardava lei, si deve trovare il perché.
    await aggiungi(pagina, HEIC);
    await expect(pagina.getByRole("heading", { name: "Pagina 4 di 4" })).toBeFocused(PREPARATA);
    await expect(avviso).toBeFocused(PREPARATA);
    await premi(pagina, "Sposta prima la pagina 2");
    await expect(avviso).toHaveCount(0);
    await altroFile.setInputFiles([HEIC]);
    await expect(avviso).toBeFocused(PREPARATA);
    await letto();
    // Due fogli trovati: chi ascolta sa di quale pagina è ogni pulsante.
    await aggiungi(pagina, jpeg(await fotoDelFoglio(VALE_IL_PIU_GRANDE), "4.jpg"));
    for (const n of [3, 4]) for (const nome of ["Raddrizza il foglio", "Usa così com'è", "Su", "Angolo dopo", "Angolo in alto a destra"]) await expect(pagina.getByRole("button", { name: `${nome} pagina ${String(n)}`, exact: true })).toBeVisible(PREPARATA);
    await expect(pagina.getByRole("button", { name: "Invia a Marta Ferri" })).toHaveAccessibleDescription("Prima raddrizza la pagina 3, o usala così com'è.");
    await senzaErroriDiAccessibilita(pagina);
    // Chiusi gli angoli della terza, la quarta sale: prima di premere lì una persona la ritrova.
    for (const n of [3, 4]) await premi(pagina, `Usa così com'è pagina ${String(n)}`);
    await pronte(pagina, 4);
    // Un avviso di prima non copre il perché dell'invio che non riesce.
    await aggiungi(pagina, { name: "banca.pdf", mimeType: "application/pdf", buffer: unPdf() });
    await expect(pagina.getByRole("alert")).toBeFocused();
    await pagina.route(/contabile\/file/, (r) => r.fulfill({ status: 409, json: { perche: "La contabile non è partita: prova della prova." } }));
    await invia(pagina);
    await expect(pagina.getByRole("alert")).toHaveText("La contabile non è partita: prova della prova.");
    await expect(pagina.getByRole("alert")).toBeFocused();
    await pagina.context().close();
  });

  test("ciò che non va si dice, e le foto già scelte restano: HEIC, la sesta, un PDF in mezzo, la stessa due volte", async ({ browser }) => {
    const { pagina, foto } = await entra(browser);
    const heic = HEIC;
    const rotta: Scelta = { ...jpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])), name: "rotta.jpg" };
    const pdf: Scelta = { name: "banca.pdf", mimeType: "application/pdf", buffer: unPdf() };
    const avviso = pagina.getByRole("alert");
    await scegli(pagina, heic);
    await expect(avviso).toHaveText("Questa foto è in un formato dell'iPhone che questo browser non sa aprire. Caricala dall'iPhone, oppure salvala come JPEG e riprova.", PREPARATA);
    await expect(avviso).toBeFocused();
    await expect(pagina.getByText("IMG_0007.HEIC")).toBeVisible();
    await guarda(pagina, "p7-7k-heic");
    const piccole = await Promise.all(Array.from({ length: 6 }, (_, n) => unaFoto({ larga: 707, alta: 1000, testo: `Foglio ${String(n + 1)}` })));
    const scelte = piccole.map((f, n) => jpeg(f, `foglio ${String(n + 1)}.jpg`));
    for (const [file, perche] of [
      [scelte, /^Al massimo 5 foto/],
      [[pdf, pdf], /^Un PDF alla volta/],
      [[pdf, ...scelte.slice(0, 1)], /^Un PDF e delle foto non si possono unire/],
      [[{ name: "appunti.docx", mimeType: "application/zip", buffer: Buffer.from("PK\u0003\u0004 non è una foto") }], /^Questo file non va bene. Serve il PDF della banca, una schermata dell'app o una foto del foglio\.$/],
      [[rotta], /^Questa foto non si apre/],
    ] as const) {
      await scegli(pagina, ...file);
      await expect(avviso).toHaveText(perche, PREPARATA);
      await expect(pagina.getByRole("button", { name: /^Invia/ })).toHaveCount(0);
    }
    expect(foto()).toEqual([]);
    await scegli(pagina, ...scelte.slice(0, 4));
    await pronte(pagina, 4);
    for (const [file, perche] of [
      [scelte.slice(4), /^Al massimo 5 foto/],
      [[pdf], /^Un PDF e delle foto non si possono unire/],
      [[heic], /formato dell'iPhone/],
      [[{ ...scelte[1], name: "ancora.jpg" } as Scelta], /^Questa foto c'è già: è la pagina 2\.$/],
    ] as const) {
      await aggiungi(pagina, ...file);
      await expect(avviso).toHaveText(perche, PREPARATA);
      await expect(avviso).toBeFocused();
      await pronte(pagina, 4);
    }
    // Anche «Scegli un altro file» non butta via niente, se ciò che si sceglie non va.
    await pagina.getByLabel("Scegli un altro file").setInputFiles([{ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("ciao") }]);
    await expect(avviso).toHaveText(/^Questo file non va bene/);
    await pronte(pagina, 4);
    await pagina.getByLabel("Scegli un altro file").setInputFiles([heic, rotta]);
    await expect(avviso).toHaveText(/^Questa foto è in un formato dell'iPhone.*Questa foto non si apre/, PREPARATA);
    await expect(avviso).toBeFocused();
    await expect(pagina.getByText("IMG_0007.HEIC, rotta.jpg")).toBeVisible();
    await pronte(pagina, 4);
    // Il dito sull'obiettivo: si apre, ma è tutta nera e non si prepara.
    const nera = await sharp({ create: { width: 900, height: 1200, channels: 3, background: "#000" } }).jpeg().toBuffer();
    await pagina.getByLabel("Scegli un altro file").setInputFiles([jpeg(nera, "nera.jpg")]);
    await expect(avviso).toHaveText(/^Non riusciamo a preparare questa foto/, PREPARATA);
    await pronte(pagina, 4);
    await pagina.getByLabel("Scegli un altro file").setInputFiles([{ name: "x.txt", mimeType: "text/plain", buffer: Buffer.from("ciao") }]);
    await expect(avviso).toHaveText(/^Questo file non va bene/);
    // Il browser non dice niente se si sceglie lo stesso file di prima: aprendo la finestra il campo si svuota.
    const altro = pagina.getByLabel("Scegli un altro file");
    expect(await altro.inputValue()).toMatch(/x\.txt$/);
    await Promise.all([pagina.waitForEvent("filechooser"), pagina.getByText("Scegli un altro file").click()]);
    expect(await altro.inputValue()).toBe("");
    expect(foto()).toHaveLength(4);
    await aggiungi(pagina, ...scelte.slice(4, 5));
    await pronte(pagina, 5);
    await expect(pagina.getByText("Sono 5 foto, il massimo.")).toBeVisible();
    await expect(pagina.getByLabel("Aggiungi pagina")).toHaveCount(0);
    // Un secondo tocco veloce non ne toglie un'altra; e tolta una con la tastiera il fuoco non si perde.
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Togli la pagina 1" }).dblclick();
    await expect(pagina.getByRole("heading", { name: /^Pagina \d di 4$/ })).toHaveCount(4);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Togli la pagina 2" }).press("Enter");
    await expect(pagina.getByRole("heading", { name: "Pagina 2 di 3" })).toBeFocused();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Togli la pagina 3" }).press("Enter");
    await expect(pagina.getByRole("heading", { name: "Pagina 2 di 2" })).toBeFocused();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Togli la pagina 1" }).press("Enter");
    await expect(pagina.getByRole("heading", { name: "Controlla il foglio" })).toBeFocused();
    await expect(pagina.getByRole("heading", { name: /^Pagina/ })).toHaveCount(0);
    await pagina.context().close();
  });

  test("le foto non sono più sul server, o unirle non riesce: ripartono le stesse, e alla fine la contabile è una", async ({ browser }) => {
    const { pagina, foto, unioni } = await entra(browser);
    await scegli(pagina, jpeg(una, "a.jpg"), jpeg(due, "b.jpg"));
    await pronte(pagina, 2);
    // Cancellate la notte, mentre la pagina era aperta.
    await prova.pool.query("begin; set local session_replication_role = replica; truncate pagina_fotografata cascade; commit");
    let rotte = 2;
    await pagina.route(/contabile\/file/, async (r) => {
      if (foto().length === 4 && rotte > 0) {
        rotte -= 1;
        await r.fulfill({ status: 503 });
      } else await r.continue();
    });
    await invia(pagina);
    await expect(pagina.getByRole("alert")).toHaveText("Non riusciamo a unire queste foto. Prova con meno foto, o manda il PDF della banca.", { timeout: 20_000 });
    expect([foto().length, unioni().length, (await contabili()).length]).toEqual([4, 3, 0]);
    const mandate = await partite(pagina);
    expect([mandate[2]?.equals(mandate[0] ?? Buffer.alloc(0)), mandate[3]?.equals(mandate[1] ?? Buffer.alloc(0))]).toEqual([true, true]);
    await expect(pagina.getByRole("img", { name: /foglio fotografato/ })).toHaveCount(2);
    await guarda(pagina, "p7-7k-non-si-uniscono");
    await invia(pagina);
    await inviata(pagina);
    expect([foto().length, unioni().length, (await contabili()).length]).toEqual([4, 4, 1]);
    await pagina.context().close();
  });

  test("due tocchi su «Invia», «indietro» mentre parte, la pagina ricaricata: mai due contabili, mai una a metà", async ({ browser }) => {
    const { pagina, foto, unioni } = await entra(browser, LUCA, `/casa/${ID_TIGLI}`);
    await pagina.getByRole("link", { name: "Carica la contabile" }).click();
    await scegli(pagina, jpeg(una), jpeg(due, "b.jpg"));
    // Torna alla casa quando la prima parte: la seconda non parte più, e non si salva niente.
    await pagina.route("**/contabile/foto", async (r) => {
      await new Promise((fatto) => setTimeout(fatto, 2_000));
      await r.continue().catch(() => undefined);
    });
    await expect.poll(() => foto().length, PREPARATA).toBe(1);
    await pagina.goBack();
    await expect(pagina.getByRole("link", { name: "Carica la contabile" })).toBeVisible();
    await pagina.waitForTimeout(4_000);
    expect([foto().length, unioni().length]).toEqual([1, 0]);
    await pagina.unroute("**/contabile/foto");
    await pagina.goForward();
    await expect(pagina.getByText("Scegli il file o fai una foto")).toBeVisible();
    await scegli(pagina, jpeg(una));
    await pronte(pagina, 1);
    await pagina.reload();
    await expect(pagina.getByText("Scegli il file o fai una foto")).toBeVisible();
    expect(await contabili()).toEqual([]);
    await scegli(pagina, jpeg(una), jpeg(due, "b.jpg"));
    await pronte(pagina, 2);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Invia a Marta Ferri" }).dblclick();
    await inviata(pagina);
    expect([unioni().length, (await contabili()).length]).toEqual([1, 1]);
    // La sostituisce con una foto: Marta vede solo la nuova.
    await pagina.getByRole("link", { name: "Torna alla casa" }).click();
    await pagina.getByRole("link", { name: "Sostituisci" }).click();
    await expect(pagina.getByText("Marta Ferri non vede quella nuova finché non premi «Sostituisci la contabile».")).toBeVisible();
    await scegli(pagina, jpeg(due));
    await pronte(pagina, 1);
    await guarda(pagina, "p7-7k-sostituisci");
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Sostituisci la contabile" }).click();
    await expect(pagina.getByText("Contabile sostituita. Quella di prima la apri solo tu, e ƎE.")).toBeVisible(PREPARATA);
    expect(await contabili()).toHaveLength(2);
    await pagina.context().close();
  });

  test("la stessa pagina in due schede, con foto diverse: la seconda non parte, e non dice che è inviata", async ({ browser }) => {
    const { pagina, unioni } = await entra(browser);
    const altra = await pagina.context().newPage();
    await altra.goto(pagina.url());
    await scegli(pagina, jpeg(una));
    await scegli(altra, jpeg(due));
    for (const p of [pagina, altra]) await pronte(p, 1);
    await invia(pagina);
    await inviata(pagina);
    await invia(altra);
    await expect(altra.getByRole("alert")).toHaveText(/^Questa contabile non è partita: la contabile di marzo c'è già, mandata da un'altra pagina\./, PREPARATA);
    await expect(altra.getByRole("alert")).toBeFocused();
    await expect(altra.getByText("Contabile inviata a Marta Ferri.")).toHaveCount(0);
    await expect(altra.getByRole("link", { name: "Vedi la contabile" })).toBeVisible();
    await guarda(altra, "p7-7k-due-schede");
    expect(await contabili()).toHaveLength(1);
    // Un no che non c'è più: la seconda volta arriva, e si perde solo la risposta.
    await prova.pool.query("begin; set local session_replication_role = replica; truncate mese_della_contabile, contabile_di_chi_abita cascade; commit");
    await pagina.goto(PAGINA);
    await scegli(pagina, jpeg(una));
    await pronte(pagina, 1);
    await pagina.route(/contabile\/file/, (r) => r.fulfill({ status: 409, json: { perche: "La contabile non è partita: prova della prova." } }));
    await invia(pagina);
    await expect(pagina.getByRole("alert")).toHaveText("La contabile non è partita: prova della prova.");
    await pagina.unroute(/contabile\/file/);
    await pagina.route(/contabile\/file/, async (r) => {
      await r.fetch();
      await r.abort("internetdisconnected");
    }, { times: 1 });
    await invia(pagina);
    await inviata(pagina);
    await expect(pagina.getByRole("alert")).toHaveCount(0);
    // Le stesse foto ripartono da sole, con lo stesso numero, per sapere se quella che c'è è questa: ne resta una (sessione 7m).
    expect([unioni().length, (await contabili()).length]).toEqual([4, 1]);
    await pagina.context().close();
  });

  test("chi ferma una pagina che si ricarica piano ferma anche ciò che stava partendo: la foto riparte da sola, e la contabile si controlla", async ({ browser }) => {
    const { pagina, foto } = await entra(browser);
    const comando = await pagina.context().newCDPSession(pagina);
    // La ricarica non finisce mai, e la si ferma con la X. Una foto, o le foto da unire, erano in viaggio.
    const ricaricaEFerma = async () => {
      const appesa = (r: Route) => (r.request().resourceType() === "document" ? undefined : r.fallback());
      await pagina.route(`**${PAGINA}?**`, appesa);
      await comando.send("Page.reload");
      await pagina.waitForTimeout(700);
      await comando.send("Page.stopLoading");
      await pagina.unroute(`**${PAGINA}?**`, appesa);
    };
    let ferme = 1;
    await pagina.route("**/contabile/foto", (r) => ((ferme -= 1) >= 0 ? undefined : r.continue()));
    await scegli(pagina, jpeg(una));
    await expect.poll(() => foto().length, PREPARATA).toBe(1);
    await ricaricaEFerma();
    await pronte(pagina, 1);
    expect(foto()).toHaveLength(2);
    // Il server ha unito le foto, e la risposta non è arrivata.
    await pagina.route(/contabile\/file/, async (r) => { await r.fetch(); }, { times: 1 });
    await invia(pagina);
    await expect.poll(async () => (await contabili()).length, PREPARATA).toBe(1);
    await ricaricaEFerma();
    await inviata(pagina);
    // E un PDF: si legge che cosa fare.
    await prova.pool.query("begin; set local session_replication_role = replica; truncate mese_della_contabile, contabile_di_chi_abita cascade; commit");
    await pagina.unroute(/contabile\/file/);
    await pagina.goto(PAGINA);
    await scegli(pagina, { name: "banca.pdf", mimeType: "application/pdf", buffer: unPdf() });
    await pagina.route(/contabile\/file/, () => undefined);
    await invia(pagina);
    await pagina.waitForTimeout(500);
    await ricaricaEFerma();
    await expect(pagina.getByRole("alert")).toHaveText("La contabile non è arrivata: la rete si è interrotta, o qui va troppo piano. Il file è ancora qui: premi di nuovo dove prende meglio.", { timeout: 30_000 });
    await pagina.unroute(/contabile\/file/);
    await invia(pagina);
    await inviata(pagina);
    expect(await contabili()).toHaveLength(1);
    await pagina.context().close();
  });

  // Ciò che la persona ha chiesto e non riesce: le foto non si lasciano più riscrivere, dopo «attesa». La risposta le fa tornare come prima.
  const nonSiRiscrive = async (pagina: Page, attesa: number) => {
    await pagina.evaluate((attesa) => {
      const scrivi = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, "toBlob")?.value as unknown;
      Object.assign(window, { scrivi });
      HTMLCanvasElement.prototype.toBlob = (fatto) => void setTimeout(() => { fatto(null); }, attesa);
    }, attesa);
    return () => pagina.evaluate(() => void Object.assign(HTMLCanvasElement.prototype, { toBlob: (window as unknown as { scrivi: unknown }).scrivi }));
  };
  test("se girare una foto o raddrizzarla non riesce, chi ha premuto trova il perché; chi intanto mette gli angoli di un'altra resta lì", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await scegli(pagina, jpeg(una), jpeg(due, "b.jpg"), jpeg(foglio, "c.jpg"));
    await pronte(pagina, 2);
    const avviso = pagina.getByRole("alert");
    const angolo = pagina.getByRole("button", { name: /^Angolo in basso a destra/ });
    await expect(angolo).toBeVisible(PREPARATA);
    let riesce = await nonSiRiscrive(pagina, 0);
    await pagina.getByRole("button", { name: "Ruota la pagina 2" }).click();
    await expect(avviso).toHaveText(/^Questa foto è rimasta com'era/, PREPARATA);
    await expect(avviso).toBeFocused();
    await expect(avviso).toBeInViewport();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Raddrizza il foglio pagina 3" }).click();
    await expect(avviso).toHaveText(/^Non riusciamo a raddrizzare questo foglio/, PREPARATA);
    await expect(avviso).toBeFocused();
    await expect(avviso).toBeInViewport();
    await riesce();
    // Tolta apposta una pagina, e aperti gli angoli di un'altra: il perché di una terza non porta via lo schermo. Il foglio è su un tavolo liscio, dove
    // le linee vengono un po' più larghe: il tavolo non si prende per carta.
    await aggiungi(pagina, jpeg(await fotoDelFoglio({ liscio: true }), "d.jpg"));
    await expect(angolo).toBeVisible(PREPARATA);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Togli la pagina 2" }).click();
    await expect(pagina.getByRole("heading", { name: "Pagina 2 di 3" })).toBeFocused();
    riesce = await nonSiRiscrive(pagina, 1_500);
    await pagina.getByRole("button", { name: "Ruota la pagina 1" }).click();
    await angolo.click();
    await expect(avviso).toHaveText(/^Questa foto è rimasta com'era/, PREPARATA);
    await expect(angolo).toBeFocused();
    await expect(angolo).toBeInViewport();
    await riesce();
    await pagina.context().close();
  });

  test("due tocchi veloci: il secondo non cade su ciò che ha preso il posto di quello di prima, e non annulla un foglio che si sta raddrizzando", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await pagina.setViewportSize({ width: 320, height: 640 });
    await scegli(pagina, jpeg(una), jpeg(foglio, "b.jpg"));
    await expect(pagina.getByText(LINEE)).toBeVisible(PREPARATA);
    await premi(pagina, "Raddrizza il foglio pagina 2");
    await pronte(pagina, 2);
    // Il secondo tocco arriva un attimo dopo che la pagina è cambiata: lo dà la pagina stessa, perché la prova può essere lenta. Risponde che cosa
    // il browser avrebbe fatto da sé: aprire un'altra scheda.
    const premiDueVolte = (primo: string, quando: string, poi: string[]) =>
      pagina.evaluate(
        async ([primo, quando, poi]) => {
          const tocca = (nome: string) => {
            const dove = nome === "la foto" ? document.querySelector("img[alt*='quattro angoli']") : [...document.querySelectorAll("button, a")].find((b) => b.textContent === nome);
            if (!dove) throw new Error(`manca ${nome}`);
            const { left, top } = dove.getBoundingClientRect();
            return dove.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: left + 60, clientY: top + 60 }));
          };
          tocca(primo);
          while (!document.querySelector(quando)) await new Promise((r) => setTimeout(r, 10));
          await new Promise((r) => setTimeout(r, 50));
          return poi.filter(tocca);
        },
        [primo, quando, poi] as const,
      );
    // La foto girata è più bassa, e i pulsanti salgono: dove c'era «Ruota» ce n'è un altro.
    const prima = (await pagina.getByRole("img", { name: /pagina 2/ }).getAttribute("src")) ?? "";
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    const scattano = await premiDueVolte("Ruota la pagina 2", `img[alt*="pagina 2"]:not([src="${prima}"])`, ["Guarda in grande la pagina 2", "Usa così com'è la pagina 2", "Sposta prima la pagina 2", "Togli la pagina 2"]);
    expect(scattano).not.toContain("Guarda in grande la pagina 2");
    await expect(pagina.getByRole("img", { name: /pagina 2/ })).toHaveCount(1);
    await expect(pagina.getByText(RADDRIZZATO)).toHaveCount(1);
    await expect(pagina.getByRole("status").filter({ hasText: "Foto girata." })).toBeAttached();
    // Aprendo gli angoli: sotto il dito adesso c'è la foto, o un altro pulsante.
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Usa così com'è la pagina 2" }).click();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    const angoli = pagina.getByRole("group", { name: "Angoli del foglio pagina 2" }).getByRole("button");
    await pagina.getByRole("button", { name: "Raddrizza il foglio pagina 2" }).click();
    await expect(angoli).toHaveCount(4);
    const partono = await doveSono(pagina);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Usa così com'è pagina 2" }).click();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await premiDueVolte("Raddrizza il foglio pagina 2", '[aria-label="Angoli del foglio pagina 2"]', ["la foto", "Giù pagina 2", "Destra pagina 2", "Angolo dopo pagina 2", "Raddrizza il foglio pagina 2", "Usa così com'è pagina 2"]);
    expect(await doveSono(pagina)).toEqual(partono);
    await expect(pagina.getByText("Angolo scelto: in alto a sinistra")).toBeVisible();
    await expect(angoli.first()).toHaveAttribute("aria-pressed", "true");
    // Mentre finisce la pagina sopra, che non si sposta, qui un tocco conta: con cinque fogli si va avanti così.
    await premi(pagina, "Raddrizza il foglio pagina 1");
    await expect(gliAngoli(pagina)).toHaveCount(8);
    await premi(pagina, "Giù pagina 1");
    const laProssimaPiano = () =>
      pagina.evaluate(() => {
        const leggi = Object.getOwnPropertyDescriptor(Blob.prototype, "arrayBuffer")?.value as () => Promise<ArrayBuffer>;
        Blob.prototype.arrayBuffer = async function () {
          Blob.prototype.arrayBuffer = leggi;
          await new Promise((r) => setTimeout(r, 1_500));
          return leggi.call(this);
        };
      });
    await laProssimaPiano();
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    const storta = (await pagina.getByRole("img", { name: /quattro angoli/ }).first().getAttribute("src")) ?? "";
    await premiDueVolte("Raddrizza il foglio pagina 1", `img[alt*="pagina 1"]:not([src="${storta}"])`, ["Angolo dopo pagina 2"]);
    await expect(pagina.getByText("Angolo scelto: in alto a destra")).toBeVisible();
    // Quando cambia o se ne va la pagina sopra, questa sale sotto il dito.
    await premi(pagina, "Usa così com'è la pagina 1");
    await premi(pagina, "Raddrizza il foglio pagina 1");
    await expect(gliAngoli(pagina)).toHaveCount(8);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await premiDueVolte("Usa così com'è pagina 1", 'img[alt^="Il foglio fotografato, pagina 1"]', ["la foto", "Togli la pagina 2"]);
    expect(await doveSono(pagina)).toEqual(partono);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await premiDueVolte("Togli la pagina 1", '[aria-label="Angoli del foglio"]', ["la foto"]);
    expect(await doveSono(pagina)).toEqual(partono);
    // Mentre il foglio si raddrizza un tocco in più non lo annulla.
    await laProssimaPiano();
    await premi(pagina, "Raddrizza il foglio");
    await expect(pagina.getByText("Preparo la foto…")).toBeVisible();
    await expect(pagina.getByRole("button", { name: "Ruota" })).toBeDisabled();
    // Subito, senza aspettare: a foglio raddrizzato il pulsante non c'è comunque.
    expect(await pagina.getByRole("button", { name: "Raddrizza il foglio" }).count()).toBe(0);
    await expect(pagina.getByText(RADDRIZZATO)).toBeVisible(PREPARATA);
    await expect(pagina.getByRole("button", { name: "Ruota" })).toBeEnabled();
    // Tolta quella dopo resta una pagina sola, e questa si sposta: il secondo tocco cade sulla foto.
    await aggiungi(pagina, jpeg(due, "c.jpg"));
    await pronte(pagina, 2);
    await premi(pagina, "Usa così com'è la pagina 1");
    await premi(pagina, "Raddrizza il foglio pagina 1");
    await expect(gliAngoli(pagina)).toHaveCount(4);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await premiDueVolte("Togli la pagina 2", '[aria-label="Angoli del foglio"]', ["la foto"]);
    expect(await doveSono(pagina)).toEqual(partono);
    await pagina.context().close();
  });

  test("Marta conferma i soldi mentre Luca ha le foto davanti: la pagina lo dice com'è adesso, e non parte niente", async ({ browser }) => {
    // L'affitto finisce a marzo: pagato quello, non c'è più niente da mandare.
    const finisce = (quando: string | null) => prova.pool.query(`begin; set local session_replication_role = replica; update locazione set al = ${quando ? `'${quando}'` : "null"} where id = '${ID_LOCAZIONE_IN_CORSO}'; commit`);
    await finisce("2027-03-31");
    const marzoEPagato = () => arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-03T08:42:00Z" });
    // Le foto sono già arrivate: lo dice «Invia».
    const dopo = await entra(browser);
    await scegli(dopo.pagina, jpeg(una), jpeg(due, "b.jpg"));
    await pronte(dopo.pagina, 2);
    // Le foto devono ancora partire: lo dice la prima.
    const prima = await entra(browser);
    await marzoEPagato();
    await invia(dopo.pagina);
    await scegli(prima.pagina, jpeg(una));
    await expect(dopo.pagina.getByRole("alert")).toContainText("La contabile non è partita, e non serve più:", PREPARATA);
    await expect(dopo.pagina.getByRole("alert")).toBeFocused();
    await guarda(dopo.pagina, "p7-7k-pagato-intanto");
    await expect(prima.pagina.getByText("Adesso non c'è nessun canone per cui mandare una contabile. Non devi fare nulla.")).toBeFocused(PREPARATA);
    for (const { pagina } of [dopo, prima]) {
      await expect(pagina.getByRole("button", { name: /^Invia/ })).toHaveCount(0);
      await expect(pagina.getByRole("link", { name: "Torna alla casa" })).toBeVisible();
      await pagina.context().close();
    }
    expect(await contabili()).toEqual([]);
    await finisce(null);
  });

  test("la foto sparisce dal telefono dopo averla scelta: la pagina resta, e si raddrizza ancora", async ({ browser }) => {
    const { pagina } = await entra(browser);
    const cartella = await mkdtemp(path.join(tmpdir(), "connetto-prova-"));
    const file = path.join(cartella, "scatto.jpg");
    await writeFile(file, foglio);
    await pagina.locator("input[type=file]").first().setInputFiles(file);
    await expect(pagina.getByText(LINEE)).toBeVisible(PREPARATA);
    await premi(pagina, "Usa così com'è");
    await pronte(pagina, 1);
    await rm(cartella, { recursive: true });
    await premi(pagina, "Raddrizza il foglio");
    // Mentre lo raddrizza non dice il contrario.
    await pagina.evaluate(() => {
      const letti: string[] = [];
      new MutationObserver(() => letti.push(document.activeElement?.textContent ?? "")).observe(document.body, { childList: true, subtree: true, characterData: true });
      Object.assign(window, { letti });
    });
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Raddrizza il foglio" }).click();
    await expect(pagina.getByText(RADDRIZZATO)).toBeVisible(PREPARATA);
    const letti = await pagina.evaluate(() => (window as unknown as { letti: string[] }).letti);
    expect(letti).toContain("Preparo la foto…");
    expect(letti.filter((l) => l.startsWith("La foto resta"))).toEqual([]);
    await pronte(pagina, 1);
    await expect(pagina.getByRole("alert")).toHaveCount(0);
    await pagina.context().close();
  });

  test("al computer una foto si può trascinare nel riquadro, e poi un'altra: la pagina non se ne va", async ({ browser }) => {
    const { pagina } = await entra(browser);
    await pagina.setViewportSize(COMPUTER);
    await expect(pagina.getByText("Puoi anche trascinare qui il file.")).toBeVisible();
    const lascia = async (dove: string, buffer: Buffer, nome: string) => {
      const dati = await pagina.evaluateHandle(({ base64, nome }) => {
        const d = new DataTransfer();
        d.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], nome, { type: "image/jpeg" }));
        return d;
      }, { base64: buffer.toString("base64"), nome });
      const fermati = await pagina.getByText(dove).evaluate((punto, dataTransfer) => ["dragover", "drop"].map((tipo) => !punto.dispatchEvent(new DragEvent(tipo, { bubbles: true, cancelable: true, dataTransfer }))), dati);
      // Fermato: se no il browser aprirebbe il file al posto della pagina.
      expect(fermati).toEqual([true, true]);
    };
    await lascia("Puoi anche trascinare qui il file.", una, "a.jpg");
    await pronte(pagina, 1);
    await lascia("Pronta da inviare.", due, "b.jpg");
    await pronte(pagina, 2);
    // La foto che si vede non si trascina: per più di un browser sarebbe un file nuovo, e diventerebbe un'altra pagina.
    const cominciati = pagina.evaluate(() => new Promise((si) => {
      addEventListener("dragstart", () => { si("cominciato"); });
      setTimeout(si, 2_500, "fermo");
    }));
    const fogli = pagina.getByRole("img", { name: /foglio fotografato/ });
    await fogli.nth(1).dragTo(fogli.first());
    expect(await cominciati).toBe("fermo");
    await expect(pagina.getByRole("heading", { name: /^Pagina/ })).toHaveCount(2);
    // Lasciata cadere mentre la contabile parte: non entra, se no chi la manda la crederebbe partita anche lei.
    await pagina.route(/contabile\/file/, async (r) => {
      await new Promise((fatto) => setTimeout(fatto, 2_000));
      await r.fulfill({ status: 409, json: { perche: "La contabile non è partita: prova della prova." } });
    });
    await invia(pagina);
    await expect(pagina.getByText("Aspetto le foto e preparo la contabile…")).toBeVisible();
    await lascia("Aspetto le foto e preparo la contabile…", await unaFoto({ larga: 707, alta: 1000 }), "c.jpg");
    await expect(pagina.getByRole("alert")).toHaveText("La contabile non è partita: prova della prova.", PREPARATA);
    await expect(pagina.getByRole("heading", { name: /^Pagina/ })).toHaveCount(2);
    await pagina.context().close();
  });

  test("la schermata di un'app resta intera, anche se ha un riquadro bianco che sembra un foglio; e chi tocca «Invia» mentre la foto cambia non la manda", async ({ browser }) => {
    const { pagina, unioni } = await entra(browser);
    const riga = (y: number, scritto: string) => `<text x="150" y="${String(y)}" font-size="44" font-family="sans-serif" fill="#222">${scritto}</text>`;
    const schermata = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1170" height="2532"><rect width="100%" height="100%" fill="#44546a"/><rect x="90" y="420" width="990" height="1500" fill="#fff"/>
      ${["Banca di Prova", "Bonifico eseguito", "a MARTA FERRI", "1.275,00 EUR", "3 marzo 2027"].map((r, n) => riga(560 + n * 190, r)).join("")}</svg>`)).png().toBuffer();
    await scegli(pagina, { name: "schermata.png", mimeType: "image/png", buffer: schermata });
    await expect(pagina.getByText(RESTA)).toBeVisible(PREPARATA);
    await pronte(pagina, 1);
    const [partita = Buffer.alloc(0)] = await partite(pagina);
    const { width, height, format } = await sharp(partita).metadata();
    expect([width, height, format]).toEqual([924, 2000, "jpeg"]);
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: "Ruota" }).click();
    const invio = pagina.getByRole("button", { name: "Invia a Marta Ferri" });
    for (let n = 0; n < 15; n += 1) {
      await invio.dispatchEvent("click");
      await pagina.waitForTimeout(100);
    }
    expect(unioni()).toEqual([]);
    await pronte(pagina, 1);
    await invia(pagina);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("un pezzo della pagina che non arriva, o la memoria che non basta: si dice, e non parte un foglio bianco", async ({ browser }) => {
    const { pagina, foto } = await entra(browser);
    const avviso = pagina.getByRole("alert");
    await pagina.route(/controlla-il-foglio/, (r) => r.abort());
    await scegli(pagina, jpeg(una));
    await expect(avviso).toHaveText("Le foto non si aprono: un pezzo della pagina non è arrivato. Ricarica la pagina e riprova, o manda il PDF della banca.");
    await expect(avviso).toBeFocused();
    await pagina.unroute(/controlla-il-foglio/);
    // Certi telefoni, senza memoria, non danno un errore: la foto disegnata resta vuota.
    await pagina.addInitScript(() => {
      CanvasRenderingContext2D.prototype.drawImage = () => undefined;
    });
    await pagina.reload();
    await scegli(pagina, jpeg(una));
    await expect(avviso).toHaveText("Non riusciamo a preparare questa foto. Rifalla, manda il PDF della banca o prova da un altro telefono.", PREPARATA);
    expect(foto()).toEqual([]);
    await pagina.context().close();
  });

  test("un browser che nasconde i punti delle immagini: si dice, e non parte una foto illeggibile", async ({ browser }) => {
    const { pagina, foto } = await entra(browser);
    // Come Firefox quando gli si chiede di non farsi riconoscere: al posto dei punti, punti a caso.
    await pagina.addInitScript(() => {
      CanvasRenderingContext2D.prototype.getImageData = function (_x: number, _y: number, w: number, h: number) {
        return new ImageData(Uint8ClampedArray.from({ length: w * h * 4 }, () => Math.random() * 256), w, h);
      };
    });
    await pagina.reload();
    await scegli(pagina, jpeg(una));
    await expect(pagina.getByRole("alert")).toHaveText(/^Questo browser nasconde le immagini alle pagine/, PREPARATA);
    expect(foto()).toEqual([]);
    await pagina.context().close();
  });

  test("cinque foto grandi di fila, una da 48 milioni di punti: escono tutte ridotte, e la pagina regge", async ({ browser }) => {
    const { pagina } = await entra(browser);
    const grande = (larga: number, alta: number, testo: string) => unaFoto({ larga, alta, testo });
    await scegli(pagina, ...(await Promise.all([grande(6000, 8000, "48 milioni"), ...["b", "c", "d", "e"].map((t) => grande(3024, 4032, t))])).map((f, n) => jpeg(f, `${String(n)}.jpg`)));
    await expect(pagina.getByText("Pronta da inviare.")).toHaveCount(5, { timeout: 60_000 });
    for (const f of await partite(pagina)) {
      const { width, height } = await sharp(f).metadata();
      expect([Math.max(width, height), rifiutoDaVedere(f)]).toEqual([2000, null]);
    }
    await invia(pagina);
    await inviata(pagina);
    await pagina.context().close();
  });

  test("nessun sito esterno: il browser vieta di prenderne qualunque cosa su ogni pagina, e nella costruzione non c'è niente che ne cerchi uno", async ({ browser, request }) => {
    const regola =
      "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
    for (const indirizzo of ["/", "/entra", "/una-pagina-che-non-c-e"]) expect((await request.get(`${APP}${indirizzo}`)).headers()["content-security-policy"]).toBe(regola);
    const { pagina, richieste } = await entra(browser);
    await scegli(pagina, jpeg(foglio));
    await expect(pagina.getByText(LINEE)).toBeVisible(PREPARATA);
    await premi(pagina, "Raddrizza il foglio");
    await pronte(pagina, 1);
    // Una libreria che ci provasse si ferma qui, in qualunque modo: il browser non la lascia uscire. E niente diventa codice, se non i nostri file.
    const fermate = await pagina.evaluate(async () => {
      const viste: string[] = [];
      addEventListener("securitypolicyviolation", (e) => {
        viste.push(`${e.effectiveDirective} ${e.blockedURI}`);
      });
      const da = "https://cdn.esempio.invalid/";
      const metti = (nome: string, cosa: object) => {
        document.head.append(Object.assign(document.createElement(nome), cosa));
      };
      const prova = async (fai: () => unknown) => {
        try {
          await fai();
        } catch {
          // Fermato.
        }
      };
      await prova(() => fetch(`${da}dati`));
      metti("script", { src: `${da}script` });
      metti("link", { rel: "stylesheet", href: `${da}stile` });
      metti("img", { src: `${da}immagine` });
      await prova(() => new FontFace("Altro", `url(${da}carattere)`).load());
      await prova(() => new Worker(URL.createObjectURL(new Blob(["1"]))));
      await prova(() => import(/* @vite-ignore */ URL.createObjectURL(new Blob(["1"], { type: "text/javascript" }))));
      await prova(() => (0, eval)("1"));
      for (let n = 0; n < 40 && viste.length < 8; n += 1) await new Promise((si) => setTimeout(si, 50));
      return viste.sort();
    });
    expect(fermate).toEqual([
      "connect-src https://cdn.esempio.invalid/dati",
      "font-src https://cdn.esempio.invalid/carattere",
      "img-src https://cdn.esempio.invalid/immagine",
      "script-src eval",
      "script-src-elem blob",
      "script-src-elem https://cdn.esempio.invalid/script",
      "style-src-elem https://cdn.esempio.invalid/stile",
      "worker-src blob",
    ]);
    expect(richieste.map((r) => new URL(r.url())).filter((u) => u.protocol.startsWith("http") && u.origin !== APP && u.hostname !== "cdn.esempio.invalid")).toEqual([]);
    const cartella = new URL("../build-prova/client/", import.meta.url);
    const file = readdirSync(new URL("assets/", cartella)).filter((f) => f.endsWith(".js"));
    expect(file.some((f) => f.startsWith("scanic-"))).toBe(true);
    for (const f of file) expect([f, /jsdelivr|unpkg|cdnjs/.exec(readFileSync(new URL(`assets/${f}`, cartella), "utf8"))]).toEqual([f, null]);
    // Gli strumenti che leggono un documento lavorano in un Worker, che segue la regola del suo file: prende solo da qui. Quello di tesseract.js ha
    // dentro l'indirizzo di un altro sito, che senza i nostri percorsi userebbe.
    const strumenti = readdirSync(new URL("assets/strumenti/", cartella), { recursive: true, encoding: "utf8" }).filter((f) => /\.\w+$/.test(f) && !/\.0$|\.438$/.test(f)).sort();
    expect(strumenti.map((f) => f.replace(/^.*\//, ""))).toEqual([
      "jbig2.wasm", "openjpeg.wasm", "pdf.worker.min.mjs", "qcms_bg.wasm", "worker.min.js",
      "tesseract-core-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "ita.traineddata.gz",
    ]);
    for (const f of strumenti) expect([f, (await request.get(`${APP}/assets/strumenti/${f}`)).headers()["content-security-policy"]]).toEqual([f, "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'"]);
    // Chi li scarica ne riceve anche le licenze: quelle di ciò che entra nella costruzione, dei file serviti così come sono, e di ciò che hanno dentro.
    const licenze = await (await request.get(`${APP}/licenze.md`)).text();
    const titoli = licenze.split("\n").filter((riga) => riga.startsWith("## "));
    for (const di of ["scanic - 1.8.0 (MIT)", "pdfjs-dist - 6.5.438 (Apache-2.0)", "pdfjs-dist, wasm/LICENSE_JBIG2", "tesseract.js - 7.0.0 (Apache-2.0)", "tesseract.js-core - 7.0.0 (Apache-2.0)", "@tesseract.js-data/ita - 1.0.0 (Apache-2.0)", "Leptonica (BSD-2-Clause), in: motore di tesseract.js", "wasm-bindgen (MIT o Apache-2.0), in: WebAssembly di scanic e di pdf.js", "dlmalloc (MIT o Apache-2.0), in: WebAssembly di scanic e di pdf.js",
      "core-js (MIT), in: pdf.js", "base64-js (MIT), in: tesseract.js, worker", "is-url (MIT), in: tesseract.js, worker", "wasm-feature-detect (Apache-2.0), in: tesseract.js, worker",
      "Emscripten (MIT o NCSA), in: motore di tesseract.js", "musl (MIT), in: motore di tesseract.js", "libc++abi (Apache-2.0 con l'eccezione di LLVM), in: motore di tesseract.js"]) expect(titoli).toContain(`## ${di}`);
    expect([licenze.includes("Permission is hereby granted"), licenze.includes("Apache License")]).toEqual([true, true]);
    await pagina.context().close();
  });
});
