import { type Browser, expect, type Page, test } from "@playwright/test";
import { DELLA_BOLLETTA, fotoDelFoglio, SUL_FOGLIO } from "../prova/foto-finte.ts";
import { contoInventato, ibanInventato } from "../prova/iban-inventati.ts";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { accendiAllOra, clienteEntra, COMPUTER, saraEntra, TELEFONO, ultimoMessaggio } from "./aiuto.ts";

// Pezzo 7, storia 1, dall'inizio alla fine: Luca paga sul conto di Marta, e la foto sbagliata non parte (docs/storie-di-prova.md). Le foto le legge davvero
// lo strumento del telefono. L'app si riaccende a ogni giorno della storia, sullo stesso database, che alla fine sparisce. I casi difficili di ogni passo
// sono nelle prove della loro sessione. Fogli, banche, IBAN e persone sono inventati, e le foto le fa la prova.
const APP = "http://localhost:3138";
const MARZO = "2027-03-01";
const [LUCA, ANNA, MARTA, PAOLO] = ["luca.benassi@esempio.it", "anna.galli@esempio.it", "marta.ferri@esempio.it", "paolo.gentile@esempio.it"] as const;
const LA_CASA = `/casa/${ID_TIGLI}`;
const IBAN = ibanInventato("MARTA 1");
const LETTA = { timeout: 30_000 };
const DOPO_GLI_8_SECONDI = { timeout: 12_000 };
const IL_TEMPO_DI_LEGGERE = 900;
// Il foglio della banca, su un tavolo. Raddrizzato, il lettore non sempre ritrova la cifra (ARCHITECTURE.md, «Esiti della sessione 7l»): con queste scritte
// sì, con quattro grane su quattro.
const ilFoglio = (grana: number) => fotoDelFoglio({ righe: SUL_FOGLIO, grana, corpo: 28, fitto: 2, larga: 2100, alta: 2800 });
const C_E = "Nel documento c'è l'importo: 1.275,00\u00a0€.";

test.use({ baseURL: APP });
test.describe("Pezzo 7, storia 1. Luca paga sul conto di Marta, e la foto sbagliata non parte", () => {
  test.describe.configure({ mode: "serial", timeout: 90_000 });
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  let serie: unknown;
  let laPrima = "";
  const diSolito = process.env.DATABASE_URL;
  const leggi = async (query: string) => (await prova.pool.query(query)).rows as unknown[];
  const laSerie = () => leggi("select * from serie_delle_ricevute order by 1, 2");
  const contabili = async () => (await leggi("select id from contabile_di_chi_abita")).length;
  const il = async (quando: string) => {
    await spegni();
    spegni = await accendiAllOra(`2027-03-${quando}:00+01:00`, 3138);
  };
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await pool.query("update account set benvenuto_visto_il = now()");
    // Marzo è il primo mese nell'app.
    await pool.query(`begin; set local session_replication_role = replica; truncate canone_del_mese cascade; update casa set attiva_dal = '${MARZO}';
      update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null; commit`);
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    await contoInventato(pool, ID_AGENZIA, { persona: idDi("proprietario") }, { iban: IBAN, intestatario: "Marta Ferri", giorno: "2027-02-20", da: idDi("operatore") });
    serie = await laSerie();
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const entra = async (browser: Browser, chi: string) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: TELEFONO, permissions: ["clipboard-read", "clipboard-write"] });
    const pagina = await contesto.newPage();
    await clienteEntra(pagina, chi);
    await pagina.waitForURL(/\/casa(\/|$)/);
    await pagina.goto(LA_CASA);
    return pagina;
  };
  const main = (pagina: Page) => pagina.getByRole("main");
  const premi = async (pagina: Page, nome: string) => {
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pagina.getByRole("button", { name: nome, exact: true }).click();
  };
  const fotografa = (pagina: Page, buffer: Buffer) => pagina.locator("input[type=file]").first().setInputFiles({ name: "IMG_2043.jpg", mimeType: "image/jpeg", buffer });
  const iMessaggi = async (pagina: Page, tipo: string) => {
    await pagina.goto("/prova/codici");
    return pagina.locator(`li[data-tipo="${tipo}"]`).count();
  };
  const loRaddrizza = async (luca: Page) => {
    await expect(luca.getByText(/^Le linee sono sui bordi del foglio\?/)).toBeVisible(LETTA);
    await premi(luca, "Raddrizza il foglio");
    await expect(luca.getByText("Foglio raddrizzato: controlla che ci sia tutto.")).toBeVisible(LETTA);
  };

  test("1. Martedì Luca legge quanto e dove pagare, e copia l'IBAN", async ({ browser }) => {
    await il("02T09:10");
    const luca = await entra(browser, LUCA);
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Marzo: paghi entro venerdì 5");
    await expect(main(luca)).toContainText("1.275,00\u00a0€");
    await expect(luca.getByRole("region", { name: "Dove pagare: con bonifico a Marta Ferri" })).toContainText("Affitto marzo 2027, Via dei Tigli 14 int. 3");
    await luca.getByRole("button", { name: "Copia: IBAN" }).click();
    await expect(luca.getByRole("status").filter({ hasText: "Copiato: IBAN" })).toBeVisible();
    expect(await luca.evaluate(() => navigator.clipboard.readText())).toBe(IBAN);
    await luca.context().close();
  });

  test("2–4. Mercoledì la foto della bolletta non parte; il foglio della banca, raddrizzato, sì: a Marta arriva il messaggio, e il mese non è pagato", async ({ browser }) => {
    await il("03T19:20");
    const luca = await entra(browser, LUCA);
    const partiti: string[] = [];
    luca.on("request", (r) => {
      if (r.method() === "POST" && r.url().includes("/contabile/file")) partiti.push(r.url());
    });
    await luca.getByRole("link", { name: "Carica la contabile" }).click();
    await fotografa(luca, await fotoDelFoglio({ righe: DELLA_BOLLETTA }));
    const [comE, avviso] = [luca.getByRole("button", { name: "Usa così com'è" }), luca.getByText("Hai scelto il file giusto?")];
    await expect(comE.or(avviso).first()).toBeVisible(LETTA);
    if (await comE.isVisible()) await premi(luca, "Usa così com'è");
    await expect(avviso.locator("..")).toHaveText("Hai scelto il file giusto? Non troviamo l'importo dell'affitto di marzo (1.275,00\u00a0€). Questo documento lo vedranno Marta Ferri e ƎE.", LETTA);
    expect([partiti, await contabili()]).toEqual([[], 0]);

    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await luca.getByLabel("Scegli un altro file", { exact: true }).setInputFiles({ name: "IMG_2044.jpg", mimeType: "image/jpeg", buffer: await ilFoglio(1) });
    await loRaddrizza(luca);
    await expect(luca.getByText(C_E).or(avviso)).toBeVisible(LETTA);
    await expect(luca.getByText(C_E)).toBeVisible();
    await expect(luca.getByRole("img", { name: /foglio fotografato/ })).toHaveCount(1);
    const posta = await browser.newPage({ baseURL: APP });
    expect(await iMessaggi(posta, "contabile-da-confermare")).toBe(0);
    await premi(luca, "Invia a Marta Ferri");
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible(LETTA);
    // Una pagina sola: della bolletta non è rimasto niente nella contabile.
    expect(partiti).toHaveLength(1);
    expect(partiti[0]).toMatch(/foto=[^,]+$/);
    await luca.getByRole("link", { name: "Torna alla casa" }).click();
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Marzo: contabile inviata a Marta Ferri");
    laPrima = (await luca.getByRole("link", { name: "Vedi la contabile" }).getAttribute("href")) ?? "";
    await luca.context().close();

    expect(await ultimoMessaggio(posta, MARTA, "contabile-da-confermare")).not.toMatch(/\d,\d\d|IBAN|Luca/);
    expect(await iMessaggi(posta, "contabile-da-confermare")).toBe(1);
    await posta.close();
    for (const chi of [ANNA, PAOLO]) {
      const altri = await entra(browser, chi);
      await expect(main(altri)).toContainText("Luca Benassi ha mandato la contabile di marzo.");
      await expect(altri.getByRole("link", { name: /Vedi la contabile/ })).toHaveCount(0);
      await expect(altri.getByRole("button", { name: "Ricevuto", exact: true })).toHaveCount(0);
      expect((await altri.request.get(laPrima)).status()).toBe(404);
      await altri.context().close();
    }
    expect(await leggi("select id from arrivo")).toEqual([]);
  });

  test("5. Il fondo del foglio era tagliato: la sostituisce, a Marta non parte un altro messaggio e apre solo la nuova", async ({ browser, page, context }) => {
    await il("03T20:05");
    const luca = await entra(browser, LUCA);
    await luca.getByRole("link", { name: "Sostituisci" }).click();
    await fotografa(luca, await ilFoglio(3));
    await loRaddrizza(luca);
    await expect(luca.getByText(C_E)).toBeVisible(LETTA);
    await premi(luca, "Sostituisci la contabile");
    await expect(luca.getByText("Contabile sostituita. Quella di prima la apri solo tu, e ƎE.")).toBeVisible(LETTA);
    const marta = await entra(browser, MARTA);
    const nuova = (await marta.getByRole("link", { name: "Vedi la contabile" }).getAttribute("href")) ?? "";
    const apre = async (pagina: Page, indirizzo: string) => (await pagina.request.get(indirizzo)).status();
    expect(nuova).not.toBe(laPrima);
    expect([await apre(marta, laPrima), await apre(marta, nuova), await apre(luca, laPrima)]).toEqual([404, 200, 200]);
    await marta.context().close();
    await luca.context().close();
    // La finta posta riparte vuota quando l'app si riaccende: di stasera ci sono i codici, e nessun altro messaggio per Marta.
    expect([(await iMessaggi(page, "codice")) > 0, await iMessaggi(page, "contabile-da-confermare")]).toEqual([true, 0]);
    // Sara le apre tutte e due.
    await page.setViewportSize(COMPUTER);
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${ID_TIGLI}`);
    const sue = await page.getByRole("link", { name: /contabile/i }).evaluateAll((link) => link.map((l) => l.getAttribute("href") ?? "").filter((h) => h.includes("contabil")));
    expect(sue.length).toBeGreaterThanOrEqual(2);
    for (const una of sue) expect(await apre(page, una)).toBe(200);
  });

  test("6 e 7. Venerdì Marta vede i soldi e preme «Ricevuto»: il mese è pagato, senza ricevute di ƎE e senza niente da fare per Sara", async ({ browser, page, context }) => {
    await il("05T08:40");
    const marta = await entra(browser, MARTA);
    await marta.getByRole("button", { name: "Ricevuto", exact: true }).click();
    await expect(marta.getByRole("status").filter({ hasText: "Hai confermato 1.275,00 € per marzo, il 5 marzo." })).toBeVisible(DOPO_GLI_8_SECONDI);
    await marta.context().close();
    const luca = await entra(browser, LUCA);
    await expect(luca.getByRole("heading", { name: "Marzo è pagato" })).toBeVisible();
    await expect(main(luca)).toContainText("Marta Ferri ha confermato 1.275,00 € il 5 marzo.");
    await luca.context().close();
    for (const chi of [LUCA, MARTA]) await ultimoMessaggio(page, chi, "canone-pagato");

    expect([await leggi("select id from ricevuta"), await leggi("select id from consegna"), await laSerie()]).toEqual([[], [], serie]);
    await page.setViewportSize(COMPUTER);
    await saraEntra(page, context);
    await page.goto("/lavoro/coda");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(main(page)).not.toContainText(/Da consegnare|Via dei Tigli/);
  });
});
