import { expect, type Page, test } from "@playwright/test";
import { benvenutoVisto, clienteEntra, database, nonEsceDiLato, passaIlBenvenuto, schermata, senzaErroriDiAccessibilita } from "./aiuto.ts";

// La tessera e il telaio dei clienti ai limiti (DESIGN.md, «Dati limite e accessibilità»): nomi lunghi, senza spazi,
// società, testo al 200%, schermi stretti, chiaro e scuro, tastiera, movimento ridotto e senza JavaScript. Il nome di Anna
// cambia solo dentro la prova e alla fine torna il suo.
const ANNA = "anna.galli@esempio.it";
const PAOLO = "paolo.gentile@esempio.it";
const NOMI = [
  ["Anna", "Galli"],
  ["Maria Antonietta Francesca", "Quattrocchi Bongiovanni Montecuccoli"],
  ["Wolfgang-Maximilian", "Hohenzollern-Sigmaringen-Württemberg"],
  ["Mmmmmmmmmmmmmmmmmmmmmmmmm", "Wwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwwww"],
  ["O", "Y"],
  // Il codice finiva a capo sul trattino.
  ["Glicini", "Immobiliare S.r.l."],
] as const;

const chiamaAnna = (nome: string, cognome: string) =>
  database((db) => db.query("update persona set nome = $2, cognome = $3 where id = (select persona_id from account where email = $1)", [ANNA, nome, cognome]));
const senzaLimiti = () =>
  database((db) => db.query("delete from limite_richieste; delete from limite_di_accesso where account_id in (select id from account where email in ('anna.galli@esempio.it', 'paolo.gentile@esempio.it'))"));

// Il nome sulla tessera che si vede: intero, in due righe al massimo, dentro la tessera, sotto «Connetto» e senza
// arrivare al simbolo grande.
async function ilNomeCiSta(pagina: Page, atteso: string) {
  const misure = await pagina.locator("main .tessera").first().evaluate((carta) => {
    const nome = carta.querySelector("[data-nome]");
    if (!nome) throw new Error("la tessera non ha il nome");
    const parti = document.createRange();
    parti.selectNodeContents(nome);
    const testo = parti.getBoundingClientRect();
    const [simbolo, marchio] = [carta.querySelector(":scope > svg"), carta.querySelector(":scope > span")].map((e) => e?.getBoundingClientRect());
    const righe = Math.round(testo.height / parseFloat(getComputedStyle(nome).lineHeight));
    return { scritto: nome.textContent, righe, destra: testo.right, sopra: nome.parentElement?.getBoundingClientRect().top ?? 0, simbolo: simbolo?.left ?? 0, marchio: marchio?.bottom ?? 0 };
  });
  expect(misure.scritto).toBe(atteso);
  expect(misure.righe).toBeLessThanOrEqual(2);
  expect(misure.destra).toBeLessThanOrEqual(misure.simbolo);
  expect(misure.sopra).toBeGreaterThanOrEqual(misure.marchio);
}

// Le cinque schede in basso: ogni scritta dentro la sua scheda, senza coprire quella accanto, e alte almeno 44 px.
async function leSchedeNonSiCoprono(pagina: Page) {
  const strette = await pagina.getByRole("navigation", { name: "Le tue pagine" }).getByRole("link").evaluateAll((schede) =>
    schede.filter((e) => {
      const testo = document.createRange();
      testo.selectNodeContents(e);
      const [scritta, scheda] = [testo.getBoundingClientRect(), e.getBoundingClientRect()];
      return scritta.left < scheda.left - 0.5 || scritta.right > scheda.right + 0.5 || scheda.height < 44 || scheda.width < 44;
    }).map((e) => e.textContent),
  );
  expect(strette).toEqual([]);
}

// Il codice nella riga sotto la tessera sta tutto su una riga: spezzato sul trattino si legge e si detta male.
async function ilCodiceNonVaACapo(pagina: Page) {
  const righe = await pagina.getByRole("main").getByText(/^.+ · EE-\d{4}-\d{2} · da /).first().evaluate((e) => {
    const testo = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let nodo = testo.nextNode(); nodo; nodo = testo.nextNode()) {
      const dove = /EE-\d{4}-\d{2}/.exec(nodo.textContent ?? "");
      if (!dove) continue;
      const parte = document.createRange();
      parte.setStart(nodo, dove.index);
      parte.setEnd(nodo, dove.index + dove[0].length);
      return parte.getClientRects().length;
    }
    return 0;
  });
  expect(righe).toBe(1);
}

test.describe("la tessera e il telaio ai limiti", () => {
  test.beforeAll(senzaLimiti);
  test.afterAll(async () => {
    await chiamaAnna("Anna", "Galli");
    await senzaLimiti();
    await benvenutoVisto([PAOLO], false);
  });

  test("nomi lunghi, senza spazi e di una lettera: interi, in due righe, su ogni schermo e con il testo al 200%", async ({ page }) => {
    await clienteEntra(page, ANNA);
    await expect(page).toHaveURL(/\/casa$/);
    for (const [nome, cognome] of NOMI) {
      await chiamaAnna(nome, cognome);
      for (const [larghezza, colore] of [[320, "light"], [390, "dark"], [1280, "light"]] as const) {
        await page.setViewportSize({ width: larghezza, height: 844 });
        await page.emulateMedia({ colorScheme: colore });
        await page.goto("/tessera");
        await page.evaluate(() => document.fonts.ready);
        await ilNomeCiSta(page, `${nome} ${cognome}`);
        await nonEsceDiLato(page);
        await ilCodiceNonVaACapo(page);
        if (larghezza < 860) await leSchedeNonSiCoprono(page);
      }
    }
    // Il più lungo nelle altre pagine, al telefono con il testo al 200%.
    await chiamaAnna(...NOMI[1]);
    await page.setViewportSize({ width: 360, height: 780 });
    for (const dove of ["/tessera", "/casa", "/ricevute", "/documenti", "/profilo"]) {
      await page.goto(dove);
      await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
      await nonEsceDiLato(page);
      await leSchedeNonSiCoprono(page);
      await senzaErroriDiAccessibilita(page);
      // In fondo alla pagina niente resta sotto le schede.
      const fondo = page.getByRole("main").locator(":scope > *").last();
      await fondo.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      const [ultimo, barra] = [await fondo.boundingBox(), await page.getByRole("navigation", { name: "Le tue pagine" }).boundingBox()];
      expect((ultimo?.y ?? 0) + (ultimo?.height ?? 0), dove).toBeLessThanOrEqual((barra?.y ?? 0) + 1);
      await schermata(page, `p4-limiti${dove.replace("/", "-")}-200`);
    }
  });

  test("si gira con la tastiera e con un tocco, dice il codice sul retro, e senza JavaScript va lo stesso", async ({ page, browser }) => {
    await chiamaAnna("Anna", "Galli");
    await clienteEntra(page, ANNA);
    await expect(page).toHaveURL(/\/casa$/);
    for (const colore of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: colore });
      for (const dove of ["/casa", "/tessera", "/ricevute", "/documenti", "/profilo"]) {
        await page.goto(dove);
        await senzaErroriDiAccessibilita(page);
      }
    }
    await page.goto("/tessera");
    const gira = page.getByRole("checkbox", { name: "Gira la tessera" });
    const girata = (pagina: Page) => pagina.locator("main .gira").evaluate((e) => getComputedStyle(e).rotate !== "none" || getComputedStyle(e).transform !== "none");
    expect(await girata(page)).toBe(false);
    await gira.focus();
    // Il fuoco si vede: la casella è nascosta, il contorno sta sulla sua scritta.
    const scritta = page.locator("main label").filter({ hasText: "Gira la tessera" });
    await expect(scritta).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Space");
    await expect.poll(() => girata(page)).toBe(true);
    await expect(gira).toBeChecked();
    await page.locator("main label").first().click();
    await expect(gira).not.toBeChecked();

    const senza = await browser.newContext({ javaScriptEnabled: false, storageState: await page.context().storageState() });
    const pagina = await senza.newPage();
    await pagina.goto("/tessera");
    await pagina.getByText("Gira la tessera").click();
    await expect(pagina.getByRole("checkbox", { name: "Gira la tessera" })).toBeChecked();
  });

  test("il benvenuto con il movimento ridotto: solo una dissolvenza, le lettere subito; senza JavaScript si entra lo stesso", async ({ browser }) => {
    await benvenutoVisto([PAOLO], false);
    const contesto = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
    const pagina = await contesto.newPage();
    await clienteEntra(pagina, PAOLO);
    await expect(pagina).toHaveURL(/\/benvenuto$/);
    const animazioni = await pagina.evaluate(() =>
      [".si-distende", ".si-incide", ".riflesso", ".compare-dopo"].map((s) => {
        const e = document.querySelector(s);
        if (!e) throw new Error(`manca ${s}`);
        const { animationName, animationDuration } = getComputedStyle(e);
        return [animationName, animationName === "none" ? "" : animationDuration];
      }),
    );
    expect(animazioni).toEqual([["compari", "0.15s"], ["none", ""], ["none", ""], ["none", ""]]);
    await expect(pagina.getByRole("button", { name: "Entra nella tua casa" })).toBeVisible();
    await senzaErroriDiAccessibilita(pagina);
    // Toccare la tessera entra come il pulsante.
    await pagina.locator("form .tessera").click();
    await expect(pagina).toHaveURL(/\/casa$/);
    // «Chiudi» toglie la riga e il fuoco non si perde.
    await pagina.getByRole("button", { name: "Chiudi" }).click();
    await expect(pagina.getByRole("link", { name: "Metti Connetto sulla schermata Home" })).toHaveCount(0);
    await expect(pagina.getByRole("main")).toBeFocused();
    await pagina.reload();
    await expect(pagina.getByRole("link", { name: "Metti Connetto sulla schermata Home" })).toHaveCount(0);

    await benvenutoVisto([PAOLO], false);
    const senza = await browser.newContext({ javaScriptEnabled: false, storageState: await contesto.storageState() });
    const ferma = await senza.newPage();
    await ferma.goto("/casa");
    await passaIlBenvenuto(ferma);
    await expect(ferma.getByRole("main").getByText("Via dei Tigli 14, int. 3, Bologna", { exact: true })).toBeVisible();
  });
});
