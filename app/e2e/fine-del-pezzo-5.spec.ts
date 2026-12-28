import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { TYPST } from "../src/typst.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, dopoAverGuardato, nonEsceDiLato, saraEntra } from "./aiuto.ts";
import { OGGI } from "./giorni.ts";

// Difetti trovati nei controlli di fine pezzo 5 (sessione 5f, 24/12/2026) con la revisione di sicurezza, i dati limite e i
// clienti simulati, e il giro con la sola tastiera. Le prove dei difetti sono state viste rosse prima della correzione. In un
// database loro, che alla fine sparisce.
const APP = "http://localhost:3107";
const QUESTO_MESE = `${OGGI.slice(0, 7)}-01`;
const ANNO_SCORSO = String(Number(OGGI.slice(0, 4)) - 1);
const CHI_PAGA = "chiara.quattro@esempio.it";
const incasso = (n: number) => `/lavoro/persone/${personaN(n)}/incasso?casa=${casaN(n)}`;

test.use({ baseURL: APP, viewport: COMPUTER });

test.describe("Fine del pezzo 5", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  // Typst vero, che ci mette due secondi in più finché c'è il file «piano».
  const cartella = mkdtempSync(path.join(tmpdir(), "connetto-"));
  const piano = path.join(cartella, "piano");
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    await applicaMigrazioni(prova.db);
    await caricaViaDeiTigli(prova.db);
    await creaCasa(prova.pool, 1, { dal: QUESTO_MESE, attivaDal: QUESTO_MESE, canone: 118000, oneri: 9500, parziali: true });
    await creaCasa(prova.pool, 2, { dal: QUESTO_MESE, attivaDal: QUESTO_MESE });
    await creaCasa(prova.pool, 3, { dal: QUESTO_MESE, attivaDal: QUESTO_MESE });
    // La casa 4 ha dodici mesi dell'anno scorso, con un canone piccolo: in contanti si pagano tutti insieme.
    await creaCasa(prova.pool, 4, { dal: `${ANNO_SCORSO}-01-01`, attivaDal: `${ANNO_SCORSO}-01-01`, canone: 5000, oneri: 0 });
    await prova.pool.query("insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', $1, $2, true, now())", [personaN(4), CHI_PAGA]);
    for (let m = 1; m <= 12; m += 1) await prova.db.transaction((tx) => canoniDelMese.fai(tx, `${ANNO_SCORSO}-${String(m).padStart(2, "0")}-01`));
    await prova.db.transaction((tx) => canoniDelMese.fai(tx, QUESTO_MESE));
    const lento = path.join(cartella, "typst");
    writeFileSync(lento, `#!/bin/sh\n[ -e '${piano}' ] && /bin/sleep 2\nexec '${path.resolve(TYPST.programma)}' "$@"\n`);
    chmodSync(lento, 0o755);
    process.env.CONNETTO_TYPST = lento;
    spegni = await accendiAllOra(new Date().toISOString(), 3107);
    delete process.env.CONNETTO_TYPST;
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
    rmSync(cartella, { recursive: true });
  });

  // Revisione di sicurezza: la rete torna mentre il server sta ancora preparando la ricevuta. La pagina diceva «Non è
  // registrato», e subito dopo l'incasso c'era: chi legge rende i contanti.
  test("se la rete torna mentre il server registra ancora, la pagina aspetta e mostra l'incasso; non dice mai «Non è registrato»", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(incasso(2));
    const registra = page.getByRole("button", { name: "Registra e prepara la ricevuta" });
    await expect(registra).not.toHaveAttribute("aria-disabled", "true");
    await expect.poll(() => page.getByRole("img", { name: /^Anteprima della ricevuta/ }).evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(744);
    // L'invio arriva al server, ma la rete cade prima della risposta e torna subito.
    await page.route("**/incasso*", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      void route.fetch().catch(() => null);
      await new Promise((poi) => setTimeout(poi, 300));
      await route.abort("internetdisconnected");
    });
    const detto: string[] = [];
    await page.exposeFunction("detto", (testo: string) => detto.push(testo));
    await page.evaluate(() => {
      new MutationObserver(() => {
        for (const e of document.querySelectorAll("[role=alert]")) (window as unknown as { detto: (t: string) => void }).detto(e.textContent);
      }).observe(document.body, { childList: true, subtree: true });
    });
    writeFileSync(piano, "");
    try {
      await registra.click();
      await expect(page.getByText("Controllo se l'incasso è registrato…")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta/ }).or(page.getByRole("alert"))).toBeVisible({ timeout: 15_000 });
    } finally {
      rmSync(piano);
    }
    expect(detto).toEqual([]);
    await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta/ })).toBeFocused();
  });

  // Dati limite: dopo un acconto, con il testo al 200% su un telefono da 360 px, «mancano 1.175,00 €» usciva dallo schermo.
  test("dopo un acconto, a 360 px con il testo al 200%, quanto manca resta nella pagina", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(incasso(1));
    await page.getByLabel("Quanto ricevi in contanti").fill("100");
    await page.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta/ })).toBeFocused();
    await page.goto(incasso(1));
    await expect(page.getByRole("checkbox", { name: /mancano 1\.175,00/ })).toBeChecked();
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await nonEsceDiLato(page);
  });

  // Dati limite: con più mesi pagati la fila dei mesi scorre da sola, e invece scivolava di lato tutta la pagina.
  test("«Ricevute» con dodici mesi in un anno: scorre la fila dei mesi, non la pagina; un blocchetto lungo va a capo", async ({ page, context, browser }) => {
    await saraEntra(page, context);
    await page.goto(incasso(4));
    await page.getByRole("checkbox", { name: /ricevuta di carta/ }).check();
    await page.getByLabel("Giorno sul foglio").fill(OGGI);
    await page.getByLabel("Numero").fill("999999999");
    await page.getByLabel(/^Blocchetto/).fill("WWWWWWWWWW");
    await page.getByRole("button", { name: "Registra la ricevuta di carta" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta di carta/ })).toBeFocused();

    const telefono = await (await browser.newContext({ baseURL: APP, viewport: { width: 360, height: 740 }, hasTouch: true })).newPage();
    await clienteEntra(telefono, CHI_PAGA);
    await expect(telefono).toHaveURL(/\/casa$/);
    await telefono.goto(`/ricevute?anno=${ANNO_SCORSO}`);
    const mesi = telefono.getByRole("navigation", { name: "Mesi con un pagamento" });
    await expect(mesi.getByRole("link")).toHaveCount(12);
    expect(await mesi.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
    await nonEsceDiLato(telefono);
    // Con il dito la fila arriva fino a gennaio, che si apre: a Luca simulato, senza gesto di lato, ottobre non era mai apparso.
    const gennaio = mesi.getByRole("link", { name: /^Gennaio/ });
    await expect(gennaio).not.toBeInViewport();
    const fila = (await mesi.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 };
    const dito = await telefono.context().newCDPSession(telefono);
    const y = Math.round(fila.y + fila.height / 2);
    await expect(async () => {
      await dito.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 310, y }] });
      for (let x = 300; x >= 40; x -= 20) await dito.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y }] });
      await dito.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(gennaio).toBeInViewport({ ratio: 0.9, timeout: 500 });
    }).toPass({ timeout: 15_000 });
    await gennaio.click();
    await expect(telefono.getByRole("heading", { level: 2, name: "Gennaio in breve" })).toBeVisible();
    await telefono.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await nonEsceDiLato(telefono);
  });

  test("una ricevuta di carta con la sola tastiera, dalla coda alla conferma", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto("/lavoro/coda");
    const ilFuoco = () => page.evaluate(() => {
      const e = document.activeElement as HTMLElement | null;
      if (!e || e === document.body) return "";
      const r = e.getBoundingClientRect();
      const stile = getComputedStyle(e);
      return `${stile.outlineStyle !== "none" && r.height > 0 && r.top >= 0 && r.bottom <= window.innerHeight ? "si vede" : "NON SI VEDE"} ${e.tagName} ${e.getAttribute("aria-label") ?? (e as HTMLInputElement).labels?.[0]?.textContent ?? e.textContent}`;
    });
    // Tab fino a ciò che si cerca; ogni fermata deve vedersi.
    const finoA = async (che: RegExp) => {
      const fermate: string[] = [];
      for (let i = 0; i < 40; i += 1) {
        await page.keyboard.press("Tab");
        const dove = await ilFuoco();
        fermate.push(dove);
        if (che.test(dove)) return;
      }
      throw new Error(`mai arrivati a ${String(che)}: ${fermate.join(" · ")}`);
    };
    // «/» porta in «Trova cliente o casa», quando la pagina ha il suo JavaScript.
    await expect(async () => {
      await page.keyboard.press("/");
      expect(await ilFuoco()).toMatch(/Trova cliente o casa/);
    }).toPass();
    await page.keyboard.type("Pratello 3");
    await expect(page.getByRole("region", { name: "Risultati della ricerca" }).getByRole("link", { name: /Pratello 3/ }).first()).toBeVisible();
    await finoA(/Pratello 3/);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Chiara Monti" })).toBeVisible();
    await finoA(/Registra l'incasso/);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: "Registra l'incasso" })).toBeVisible();
    await finoA(/ricevuta di carta/);
    // La pagina è appena comparsa: per 0,7 secondi non risponde, nemmeno alla tastiera (sessione 7m). Nessuno la legge così in fretta.
    await dopoAverGuardato(page);
    await page.keyboard.press("Space");
    await finoA(/Giorno sul foglio/);
    expect(await ilFuoco()).toMatch(/^si vede/);
    const [anno = "", mese = "", giorno = ""] = OGGI.split("-");
    await page.keyboard.type(`${mese}${giorno}${anno}`);
    await expect(page.getByLabel("Giorno sul foglio")).toHaveValue(OGGI);
    await finoA(/^si vede INPUT Numero/);
    await page.keyboard.type("37");
    await finoA(/Registra la ricevuta di carta/);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta di carta/ })).toBeFocused();
  });
});
