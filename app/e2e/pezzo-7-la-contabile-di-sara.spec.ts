import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import sharp from "sharp";
import { DELLA_BOLLETTA, fotoDelFoglio, SUL_FOGLIO, unaFoto } from "../prova/foto-finte.ts";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, incassaIn } from "../tests/incassi.ts";
import { accendiAllOra, campoDellaContabile, COMPUTER, guarda, nonEsceDiLato, saraEntra, senzaErroriDiAccessibilita, TELEFONO } from "./aiuto.ts";

// La contabile di ƎE in «Registra la consegna», con lo stesso pezzo di chi abita (pezzo 7, sessione 7l): il PDF o le foto, le linee, e il netto cercato
// prima di caricarla. Giovedì 4 marzo 2027 dalle 10, in un database suo che alla fine sparisce. Case, banche e persone sono inventate.
const APP = "http://localhost:3137";
const [FEBBRAIO, MARZO] = ["2027-02-01", "2027-03-01"];
const LETTA = { timeout: 30_000 };
const IL_TEMPO_DI_LEGGERE = 900;
const BOLLETTA = unPdf({ testo: "Luce Viva S.p.A., bolletta 1275 del 2 marzo 2027: da pagare 84,20 EUR" });
const C_E = "Nel documento c'è l'importo: 1.275,00\u00a0€.";
const NON_C_E = (netto: string) => `Hai scelto il file giusto? Non troviamo il netto della consegna (${netto}\u00a0€). Questo documento lo vedrà Marta Ferri.`;
const [ALTRO, COMUNQUE, CARICA, REGISTRA] = ["Scegli un altro file", "Carica comunque", "Carica la contabile", "Registra la consegna"];

test.use({ baseURL: APP, viewport: COMPUTER });
test.describe.configure({ timeout: 90_000 });
test.describe("la contabile di Sara", () => {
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
    // Una casa per prova. Il compenso non si trattiene: il netto è il canone. Le case 1, 9 e 10 hanno due mesi da consegnare.
    for (const n of [1, 2, 3, 4, 5, 9, 10, 11]) await creaCasa(pool, n, { dal: FEBBRAIO, attivaDal: FEBBRAIO, canone: 127_500, oneri: 0, nonTrattenuto: true });
    // Dalla 6 in poi si trattiene, e il netto è il canone meno il compenso (5%): 1.211,25 €. Nella 7 è sopra i 5.000 €, e solo con bonifico.
    for (const n of [6, 7, 8]) await creaCasa(pool, n, { dal: FEBBRAIO, attivaDal: FEBBRAIO, canone: n === 7 ? 640_000 : 127_500, oneri: 0 });
    for (const mese of [FEBBRAIO, MARZO]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
    for (const n of [1, 2, 3, 4, 5, 9, 10, 11]) await incassaIn(pool, n, { parti: [[FEBBRAIO, 127_500]], giorno: "2027-03-02" });
    for (const n of [6, 8]) await incassaIn(pool, n, { parti: [[FEBBRAIO, 127_500]], giorno: "2027-03-02" });
    await incassaIn(pool, 7, { parti: [[FEBBRAIO, 640_000]], giorno: "2027-03-02", mezzo: "bonifico" });
    for (const n of [1, 9, 10]) await incassaIn(pool, n, { parti: [[MARZO, 127_500]], giorno: "2027-03-03" });
    await pool.query("update casa set consegna_preferita = 'bonifico' where id <> $1", [casaN(7)]);
    spegni = await accendiAllOra("2027-03-04T10:00:00+01:00", 3137);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const apri = async (page: Page, context: BrowserContext, casa: number) => {
    await saraEntra(page, context);
    const richieste: string[] = [];
    page.on("request", (r) => void richieste.push(`${r.method()} ${new URL(r.url()).pathname}`));
    await page.goto(`/lavoro/case/${casaN(casa)}/consegna`);
    return { strumenti: () => richieste.filter((r) => /strumenti|leggi-il-documento|controlla-il-foglio/.test(r)), mandate: () => richieste.filter((r) => /^POST .*\/contabile/.test(r)).map((r) => r.replace(/^.*\/consegna/, "")) };
  };
  const file = (buffer: Buffer, name: string) => ({ name, buffer, mimeType: name.endsWith(".pdf") ? "application/pdf" : "image/jpeg" });
  const pulsante = (page: Page, nome: string) => page.getByRole("button", { name: nome, exact: true });
  const premi = async (page: Page, nome: string) => {
    await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pulsante(page, nome).click();
  };
  const riquadro = (page: Page) => page.locator("#cifra-avviso");
  const caricata = (page: Page) => page.getByText("La contabile è caricata.");
  const siRegistra = (page: Page) => expect(pulsante(page, REGISTRA)).not.toHaveAttribute("aria-disabled", "true");
  const nonSiRegistra = (page: Page) => expect(pulsante(page, REGISTRA)).toHaveAttribute("aria-disabled", "true");
  const registrata = async (page: Page, casa: number, nome = REGISTRA) => {
    await premi(page, nome);
    await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible(LETTA);
    const { rows } = await prova.pool.query<{ peso: number }>("select length(c.contenuto) as peso from contabile_della_consegna c join consegna g on g.id = c.consegna_id where g.casa_id = $1", [casaN(casa)]);
    expect(rows).toHaveLength(1);
  };
  // Come si fa al computer.
  const trascina = async (page: Page, { name, mimeType, buffer }: ReturnType<typeof file>) => {
    const dataTransfer = await page.evaluateHandle(
      ([base64, nome, tipo]) => {
        const dati = new DataTransfer();
        dati.items.add(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], nome, { type: tipo }));
        return dati;
      },
      [buffer.toString("base64"), name, mimeType] as const,
    );
    await page.getByRole("heading", { name: "Contabile del bonifico" }).evaluate((qui, dati) => qui.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dati })), dataTransfer);
  };
  // Ferma ciò che la pagina manda a un indirizzo, finché non si lascia andare.
  const ferma = async (page: Page, dove: string | RegExp, quali = "POST") => {
    const inViaggio: { lascia: () => void; cade: () => void }[] = [];
    await page.route(dove, async (strada) => {
      if (strada.request().method() !== quali) return strada.fallback();
      const parte = await new Promise<boolean>((esito) => inViaggio.push({ lascia: () => { esito(true); }, cade: () => { esito(false); } }));
      await (parte ? strada.continue() : strada.abort()).catch(() => undefined);
    });
    return inViaggio;
  };
  const perTutti = async (page: Page, nome: string) => {
    await guarda(page, nome);
    await page.setViewportSize({ width: 320, height: 800 });
    await nonEsceDiLato(page);
    await page.setViewportSize(COMPUTER);
  };

  test("il PDF con il netto parte da solo; se poi il netto cambia lo dice, e si registra lo stesso", async ({ page, context }) => {
    const { strumenti, mandate } = await apri(page, context, 1);
    await expect(page.getByRole("status").filter({ hasText: "Da consegnare a" })).toContainText("2.550,00\u00a0€");
    await nonSiRegistra(page);
    await expect(pulsante(page, REGISTRA)).toHaveAccessibleDescription("Carica la contabile del bonifico: il PDF della banca, una schermata o una foto del foglio.");
    expect(strumenti()).toEqual([]);
    await perTutti(page, "p7-7l-sara-prima");
    await page.getByRole("checkbox", { name: /^Marzo/ }).uncheck();
    await campoDellaContabile(page).setInputFiles(file(unPdf(), "bonifico.pdf"));
    await expect(caricata(page)).toBeVisible(LETTA);
    await expect(page.getByText(C_E)).toBeVisible();
    expect(mandate()).toEqual(["/contabile"]);
    expect(strumenti().filter((r) => /tesseract|foglio/.test(r))).toEqual([]);
    await siRegistra(page);
    await perTutti(page, "p7-7l-sara-netto-trovato");
    // Rimette marzo: il bonifico è di 1.275,00 €, e adesso ne servono 2.550,00.
    await page.getByRole("checkbox", { name: /^Marzo/ }).check();
    await expect(riquadro(page)).toHaveText(NON_C_E("2.550,00"), LETTA);
    await expect(caricata(page)).toBeVisible();
    // Un pulsante arancione solo: per cambiarla c'è «Cambia file».
    await expect(pulsante(page, COMUNQUE)).toHaveCount(0);
    await expect(page.getByLabel(ALTRO, { exact: true })).toHaveCount(0);
    await siRegistra(page);
    await perTutti(page, "p7-7l-sara-netto-cambiato");
    await page.getByRole("checkbox", { name: /^Marzo/ }).uncheck();
    await expect(riquadro(page)).toHaveCount(0, LETTA);
    expect(mandate()).toEqual(["/contabile"]);
    // Cambia file: quella caricata non vale più, anche se la nuova non è ancora partita.
    await campoDellaContabile(page).setInputFiles(file(BOLLETTA, "bolletta.pdf"));
    await expect(riquadro(page)).toHaveText(NON_C_E("1.275,00"), LETTA);
    await expect(caricata(page)).toHaveCount(0);
    await nonSiRegistra(page);
    expect(mandate()).toEqual(["/contabile"]);
    await page.getByLabel(ALTRO, { exact: true }).setInputFiles(file(unPdf(), "bonifico.pdf"));
    await expect(caricata(page)).toBeVisible(LETTA);
    await registrata(page, 1);
  });

  test("la bolletta scelta per sbaglio: non parte finché Sara non decide, e si può caricare lo stesso, anche con la tastiera", async ({ page, context }) => {
    const { mandate } = await apri(page, context, 2);
    await page.setViewportSize(TELEFONO);
    await campoDellaContabile(page).setInputFiles(file(BOLLETTA, "bolletta.pdf"));
    await expect(riquadro(page)).toHaveText(NON_C_E("1.275,00"), LETTA);
    expect(mandate()).toEqual([]);
    await nonSiRegistra(page);
    await expect(pulsante(page, "Registra la consegna")).toHaveAccessibleDescription("Prima scegli un altro file, o carica comunque questo.");
    await perTutti(page, "p7-7l-sara-netto-non-trovato");
    await senzaErroriDiAccessibilita(page);
    // Chi preme subito non l'ha ancora visto.
    await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pulsante(page, COMUNQUE).focus();
    await expect(riquadro(page)).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Enter");
    await expect(caricata(page)).toBeFocused(LETTA);
    expect(mandate()).toEqual(["/contabile"]);
    await registrata(page, 2);
  });

  // Quando la contabile arriva i suoi pulsanti spariscono, e «Registra la consegna» sale dov'erano: il secondo di due tocchi cade lì.
  const consegneDi = async (casa: number) => (await prova.pool.query("select 1 from consegna where casa_id = $1", [casaN(casa)])).rowCount;
  const dalTelefono = async (browser: Browser, casa: number) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: TELEFONO, hasTouch: true });
    const page = await contesto.newPage();
    await apri(page, contesto, casa);
    return { contesto, page };
  };
  // Il pulsante appena sopra il menu, e il punto dove si tocca.
  const appenaSopraIlMenu = (page: Page, nome: string) =>
    pulsante(page, nome).evaluate((lui) => {
      const menu = Math.min(...[...document.querySelectorAll("nav")].map((n) => n.getBoundingClientRect()).filter((r) => r.height > 0 && r.bottom > innerHeight - 2).map((r) => r.top));
      scrollBy(0, lui.getBoundingClientRect().bottom - menu + 8);
      const { x, y, width, height } = lui.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    });
  const cheCeLi = (page: Page, { x, y }: { x: number; y: number }) => page.evaluate(([a, b]) => document.elementFromPoint(a, b)?.closest("button")?.textContent, [x, y] as const);
  for (const [chi, casa, quale, documento, netto] of [
    ["un bonifico di un mese solo, per due mesi", 9, COMUNQUE, () => Promise.resolve(file(unPdf({ testo: "Bonifico di 1.275,00 EUR a Marta Ferri, per un mese solo" }), "un-mese.pdf")), "2.550,00"],
    ["una foto con il netto", 11, CARICA, async () => file(await unaFoto({ testo: "Contabile di un bonifico, quella da toccare due volte" }), "foto.jpg"), null],
  ] as const)
    test(`dal telefono, due tocchi su «${quale}» caricano e basta: ${chi}`, async ({ browser }) => {
      const { contesto, page } = await dalTelefono(browser, casa);
      await campoDellaContabile(page).setInputFiles(await documento());
      await (netto ? expect(riquadro(page)).toHaveText(NON_C_E(netto), LETTA) : expect(page.getByText(C_E)).toBeVisible(LETTA));
      await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      let qui = await appenaSopraIlMenu(page, quale);
      expect(await cheCeLi(page, qui)).toBe(quale);
      await page.touchscreen.tap(qui.x, qui.y);
      await expect(caricata(page)).toBeVisible(LETTA);
      // Con le foto si accorcia anche ciò che sta sopra, e dove finisce dipende da quante sono: si tocca lì.
      if (!netto) qui = await appenaSopraIlMenu(page, REGISTRA);
      expect(await cheCeLi(page, qui)).toBe(REGISTRA);
      await page.touchscreen.tap(qui.x, qui.y);
      await page.waitForTimeout(1500);
      expect(await consegneDi(casa)).toBe(0);
      await expect(page.getByRole("heading", { level: 1, name: "Registra la consegna" })).toBeVisible();
      // Dopo averla vista, un tocco basta.
      await page.touchscreen.tap(qui.x, qui.y);
      await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible(LETTA);
      expect(await consegneDi(casa)).toBe(1);
      await contesto.close();
    });

  test("un tocco nell'attimo in cui «Registra la consegna» prende il posto di «Carica comunque» non la registra", async ({ browser }) => {
    const { contesto, page } = await dalTelefono(browser, 10);
    await campoDellaContabile(page).setInputFiles(file(unPdf({ testo: "Bonifico di 1.275,00 EUR a Marta Ferri, quello dell'attimo" }), "un-attimo.pdf"));
    await expect(riquadro(page)).toHaveText(NON_C_E("2.550,00"), LETTA);
    await page.evaluate((nome) => {
      new MutationObserver((_, chi) => {
        if (!document.getElementById("contabile-caricata")) return;
        chi.disconnect();
        const lui = [...document.querySelectorAll("button")].find((b) => b.textContent === nome);
        document.body.dataset.toccato = lui?.getAttribute("aria-disabled") ?? "acceso";
        lui?.click();
      }).observe(document.body, { subtree: true, childList: true });
    }, REGISTRA);
    await premi(page, COMUNQUE);
    await expect(caricata(page)).toBeVisible(LETTA);
    await expect(page.locator("body")).toHaveAttribute("data-toccato", "acceso");
    await page.waitForTimeout(1500);
    expect(await consegneDi(10)).toBe(0);
    await contesto.close();
  });

  test("la foto del foglio: le linee, il netto, e si carica con un tocco; la stessa foto un'altra volta è «Questo foglio»", async ({ page, context }) => {
    const { mandate } = await apri(page, context, 3);
    const foto = file(await fotoDelFoglio({ righe: SUL_FOGLIO }), "foto.jpg");
    await campoDellaContabile(page).setInputFiles(foto);
    await expect(pulsante(page, "Raddrizza il foglio")).toBeVisible(LETTA);
    await expect(pulsante(page, CARICA)).toHaveAccessibleDescription("Prima raddrizza il foglio, o usa la foto così com'è.");
    await perTutti(page, "p7-7l-sara-linee");
    await premi(page, "Usa così com'è");
    await expect(page.getByText(C_E)).toBeVisible(LETTA);
    await expect(caricata(page)).toHaveCount(0);
    await nonSiRegistra(page);
    await perTutti(page, "p7-7l-sara-foto");
    await premi(page, CARICA);
    await expect(caricata(page)).toBeFocused(LETTA);
    await expect(page.getByText("Contabile fotografata1 pagina")).toBeVisible();
    await perTutti(page, "p7-7l-sara-foto-caricata");
    expect(mandate().filter((m) => m === "/contabile")).toHaveLength(1);
    await registrata(page, 3);

    await page.goto(`/lavoro/case/${casaN(4)}/consegna`);
    await campoDellaContabile(page).setInputFiles(foto);
    await expect(pulsante(page, "Raddrizza il foglio")).toBeVisible(LETTA);
    await premi(page, "Usa così com'è");
    await expect(page.getByText(C_E)).toBeVisible(LETTA);
    await premi(page, CARICA);
    await expect(page.getByRole("alert")).toHaveText(/^Questo foglio è già la contabile di un'altra consegna: n\.\s\d+\/2027/, LETTA);
    await expect(caricata(page)).toBeVisible();
    await siRegistra(page);
  });

  test("la foto della bolletta avvisa; se lo strumento non arriva si carica lo stesso; e vale l'ultimo file scelto", async ({ page, context }) => {
    const { mandate } = await apri(page, context, 5);
    await page.setViewportSize(TELEFONO);
    await campoDellaContabile(page).setInputFiles(file(await fotoDelFoglio({ righe: DELLA_BOLLETTA }), "bolletta.jpg"));
    // Le linee, se il foglio si trova.
    const comE = pulsante(page, "Usa così com'è");
    await expect(comE.or(page.getByText("Pronta da inviare."))).toBeVisible(LETTA);
    if (await comE.isVisible()) await premi(page, "Usa così com'è");
    await expect(riquadro(page)).toHaveText(NON_C_E("1.275,00"), LETTA);
    expect(mandate().filter((m) => m === "/contabile")).toEqual([]);
    await perTutti(page, "p7-7l-sara-foto-della-bolletta");
    await page.setViewportSize(TELEFONO);
    // Lo strumento dei PDF non arriva: non si sa, e lo si dice.
    await page.route("**/strumenti/**", (strada) => strada.abort());
    await page.getByLabel(ALTRO, { exact: true }).setInputFiles(file(BOLLETTA, "bolletta.pdf"));
    await expect(riquadro(page)).toHaveText("Questa volta non riusciamo a controllare l'importo. Guarda tu che sia la contabile giusta: la vedrà Marta Ferri.", LETTA);
    await perTutti(page, "p7-7l-sara-controllo-che-non-parte");
    await page.unroute("**/strumenti/**");
    // Mentre la prima è in viaggio se ne sceglie un'altra: conta quella.
    const inViaggio = await ferma(page, "**/consegna/contabile");
    await premi(page, COMUNQUE);
    await expect(pulsante(page, REGISTRA)).toHaveAccessibleDescription("La contabile si sta caricando.");
    await expect.poll(() => inViaggio.length).toBe(1);
    await expect(campoDellaContabile(page)).toBeEnabled();
    // Questo pulsante sparisce quando la prima arriva: il file scelto da qui non lo riceverebbe nessuno, e si registrerebbe la bolletta.
    await expect(page.getByLabel(ALTRO, { exact: true })).toBeDisabled();
    await trascina(page, file(unPdf({ testo: "Bonifico di 1.275,00 EUR a Marta Ferri, quello giusto" }), "giusto.pdf"));
    await expect(page.getByText(C_E)).toBeVisible(LETTA);
    await expect.poll(() => inViaggio.length).toBe(2);
    inViaggio[0]?.lascia();
    await page.waitForTimeout(500);
    await expect(caricata(page)).toHaveCount(0);
    await nonSiRegistra(page);
    inViaggio[1]?.lascia();
    await expect(caricata(page)).toBeVisible(LETTA);
    await registrata(page, 5);
    const { rows } = await prova.pool.query<{ contenuto: Buffer }>("select c.contenuto from contabile_della_consegna c join consegna g on g.id = c.consegna_id where g.casa_id = $1", [casaN(5)]);
    expect(rows[0]?.contenuto.toString("latin1")).toContain("quello giusto");
  });

  test("il netto non si sa: non si controlla niente, e non parte niente da solo finché non decide Sara", async ({ page, context }) => {
    const { mandate } = await apri(page, context, 6);
    await page.getByLabel("Fattura del compenso").fill("12/2027");
    await campoDellaContabile(page).setInputFiles(file(BOLLETTA, "bolletta.pdf"));
    await expect(riquadro(page)).toHaveText(NON_C_E("1.211,25"), LETTA);
    // Quello già segnalato resta fermo mentre il compenso si riscrive.
    await page.getByRole("checkbox", { name: "Il compenso di febbraio in fattura è diverso" }).check();
    const compenso = page.getByLabel("Compenso in fattura (€)");
    await compenso.fill("");
    await expect(page.getByText("Da calcolare")).toBeVisible();
    await expect(riquadro(page)).toHaveCount(0);
    await expect(pulsante(page, CARICA)).toBeEnabled();
    await perTutti(page, "p7-7l-sara-netto-che-non-si-sa");
    await page.waitForTimeout(700);
    expect(mandate()).toEqual([]);
    await compenso.fill("63,75");
    await expect(riquadro(page)).toHaveText(NON_C_E("1.211,25"), LETTA);
    // Uno scelto quando il netto non si sa parte appena si sa, se dentro c'è.
    await compenso.fill("");
    await page.getByLabel("Cambia file", { exact: true }).setInputFiles(file(unPdf({ testo: "Bonifico di 1.200,00 EUR a Marta Ferri" }), "bonifico.pdf"));
    await expect(page.getByText("bonifico.pdf")).toBeVisible();
    await page.waitForTimeout(700);
    expect(mandate()).toEqual([]);
    await compenso.fill("75,00");
    await expect(caricata(page)).toBeVisible(LETTA);
    await expect(page.getByText("Nel documento c'è l'importo: 1.200,00\u00a0€.")).toBeVisible();
    expect(mandate()).toEqual(["/contabile"]);
    // Oppure la carica lei, senza controllo.
    await compenso.fill("");
    await campoDellaContabile(page).setInputFiles(file(BOLLETTA, "bolletta.pdf"));
    await premi(page, CARICA);
    await expect(caricata(page)).toBeFocused(LETTA);
    expect(mandate()).toEqual(["/contabile", "/contabile"]);
    await expect(riquadro(page)).toHaveCount(0);
  });

  test("un PDF con la password: il rifiuto arriva da solo, e chi intanto scrive il numero della fattura resta dov'è", async ({ page, context }) => {
    const { mandate } = await apri(page, context, 6);
    // Il server ci mette un momento, come quando la rete è lenta.
    await page.route(/\/consegna\/contabile/, async (r) => {
      await new Promise((fatto) => setTimeout(fatto, 1_500));
      await r.continue();
    });
    const fattura = page.getByLabel("Fattura del compenso");
    const rifiuto = page.getByText("Questo PDF non si apre: è rovinato, o protetto da una password.");
    await campoDellaContabile(page).setInputFiles(file(unPdf({ protetto: true }), "banca.pdf"));
    await fattura.click();
    await fattura.pressSequentially("1234567", { delay: 20 });
    await expect(rifiuto).toBeVisible(LETTA);
    await fattura.pressSequentially("890/2", { delay: 20 });
    await expect(fattura).toBeFocused();
    await expect(fattura).toHaveValue("1234567890/2");
    // Chi non sta facendo altro ci arriva da solo, come prima.
    await campoDellaContabile(page).setInputFiles(file(unPdf({ protetto: true, testo: "un altro" }), "altra.pdf"));
    await fattura.blur();
    await expect(rifiuto).toHaveCount(0);
    await expect(rifiuto).toBeFocused(LETTA);
    expect(mandate()).toEqual(["/contabile", "/contabile"]);
  });

  test("con una foto già scelta si cambia il compenso, o il mezzo: la foto resta, e chi scrive resta dov'è", async ({ page, context }) => {
    await apri(page, context, 7);
    await campoDellaContabile(page).setInputFiles(file(await unaFoto(), "foto.jpg"));
    const titolo = page.getByRole("heading", { name: "Controlla il foglio" });
    await expect(titolo).toBeFocused(LETTA);
    await expect(page.getByText("Pronta da inviare.")).toBeVisible(LETTA);
    await page.getByRole("checkbox", { name: "Il compenso di febbraio in fattura è diverso" }).check();
    const compenso = page.getByLabel("Compenso in fattura (€)");
    await compenso.fill("");
    // Senza il netto non si sa se i contanti si possono dare, e la contabile se ne va; torna con la prima cifra.
    await expect(titolo).toHaveCount(0);
    await compenso.pressSequentially("310,00", { delay: 80 });
    await expect(titolo).toBeVisible();
    await expect(compenso).toHaveValue("310,00");
    await expect(compenso).toBeFocused();

    await page.goto(`/lavoro/case/${casaN(8)}/consegna`);
    await campoDellaContabile(page).setInputFiles(file(await unaFoto(), "foto.jpg"));
    await expect(page.getByText("Pronta da inviare.")).toBeVisible(LETTA);
    // Una che non va: il suo avviso non torna a prendersi il fuoco.
    await page.getByLabel("Aggiungi pagina").setInputFiles({ name: "spese.txt", mimeType: "text/plain", buffer: Buffer.from("Niente di utile") });
    await expect(page.locator("#foto-avviso")).toBeFocused();
    const [bonifico, contanti] = [page.getByRole("radio", { name: /^Bonifico/ }), page.getByRole("radio", { name: /^Contanti/ })];
    await bonifico.focus();
    await page.keyboard.press("ArrowUp");
    await expect(contanti).toBeChecked();
    await expect(titolo).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
    await expect(bonifico).toBeChecked();
    await expect(titolo).toBeVisible();
    await expect(bonifico).toBeFocused();
    await expect(bonifico).toBeInViewport();
  });

  test("mentre le foto partono non se ne aggiungono altre, e mentre la consegna si registra il documento non cambia più", async ({ page, context }) => {
    const { mandate } = await apri(page, context, 4);
    await campoDellaContabile(page).setInputFiles(file(await sharp(await unaFoto()).rotate(90).jpeg().toBuffer(), "coricata.jpg"));
    await expect(riquadro(page)).toHaveText("Questa foto non si legge bene. Non possiamo controllare l'importo. Prova a rifarla con più luce, oppure caricala così: la vedrà Marta Ferri.", LETTA);
    const foto = await ferma(page, /\/consegna\/contabile\?foto=/);
    await premi(page, COMUNQUE);
    await expect.poll(() => foto.length, LETTA).toBe(1);
    await trascina(page, file(await unaFoto(), "un'altra.jpg"));
    await page.waitForTimeout(700);
    foto[0]?.lascia();
    await expect(caricata(page)).toBeFocused(LETTA);
    await expect(page.getByText("Contabile fotografata1 pagina")).toBeVisible();
    // È una foto, ed è già caricata.
    await expect(riquadro(page)).toHaveText("Questa foto non si legge bene. Non possiamo controllare l'importo. Guarda tu che sia la contabile giusta: la vedrà Marta Ferri.");
    expect(mandate()).toHaveLength(2);
    await perTutti(page, "p7-7l-sara-foto-caricata-che-non-si-legge");

    // La consegna è in viaggio, poi la rete cade e si guarda se è registrata: quella caricata resta questa.
    const consegne = await ferma(page, /\/consegna\.data/);
    const domande = await ferma(page, /\/consegna(\?|$)/, "HEAD");
    const restaQuesta = async () => {
      await expect(campoDellaContabile(page)).toBeDisabled();
      await trascina(page, file(unPdf(), "un-altro.pdf"));
      await page.waitForTimeout(700);
      await expect(page.getByText("un-altro.pdf")).toHaveCount(0);
      await expect(caricata(page)).toBeVisible();
    };
    await premi(page, REGISTRA);
    await expect.poll(() => consegne.length).toBe(1);
    await restaQuesta();
    consegne[0]?.cade();
    await expect(page.getByText("Controllo se la consegna è registrata…")).toBeVisible();
    await expect.poll(() => domande.length).toBe(1);
    await restaQuesta();
    domande[0]?.lascia();
    await expect(campoDellaContabile(page)).toBeEnabled(LETTA);
    await page.unrouteAll();
    // Registrata, ma la pagina dopo tarda: un documento scelto adesso non sarebbe di nessuna consegna.
    const dopo = await ferma(page, /\/consegna\.data/, "GET");
    const registra = registrata(page, 4, "Riprova");
    await expect.poll(() => dopo.length, LETTA).toBe(1);
    await restaQuesta();
    dopo[0]?.lascia();
    await registra;
  });
});
