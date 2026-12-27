import { type Browser, expect, test } from "@playwright/test";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, nonEsceDiLato, saraEntra, schermata, TELEFONO } from "./aiuto.ts";
import { alleOre, giorniFa, ilMese, meseEAnno, piuGiorni, PRIMO } from "./giorni.ts";

// La ricevuta con i dati più difficili, nel browser (pezzo 5, sessione 5c): la casa di una società («Pezzo 5» in
// docs/storie-di-prova.md, «la casa di una società»), nomi e indirizzi lunghissimi, tre mesi da pagare e un acconto; poi le
// pagine di chi ha pagato e di chi rappresenta la società (5d), con una ricevuta di tre mesi e uno pagato in parte. In un
// database suo, che alla fine sparisce: qui le case non sono quelle delle storie.
const APP = "http://localhost:3105";
const PRIMA = `${piuGiorni(PRIMO, -1).slice(0, 7)}-01`;
const DUE_PRIMA = `${piuGiorni(PRIMA, -1).slice(0, 7)}-01`;
const CHI = "Maria Antonietta Guglielmina Castelbarco-Visconti Simonetta Hohenzollern";
const CHI_PAGA = "maria.antonietta.castelbarco-visconti@esempio.it";
const conAnno = (giorno: string) => meseEAnno(giorno).replace(/^./, (l) => l.toUpperCase());

test.use({ baseURL: APP, viewport: COMPUTER });

test.describe("Pezzo 5, ricevute difficili", () => {
  test.describe.configure({ mode: "serial" });
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    await applicaMigrazioni(prova.db);
    await caricaViaDeiTigli(prova.db);
    await creaCasa(prova.pool, 1, { dal: DUE_PRIMA, attivaDal: giorniFa(70), parziali: true, dellaSocieta: true, cap: "40122" });
    await prova.pool.query("update persona set nome = 'Maria Antonietta Guglielmina', cognome = 'Castelbarco-Visconti Simonetta Hohenzollern' where id = $1", [personaN(1)]);
    await prova.pool.query("update casa set via = 'Strada Provinciale Santa Margherita al Colle di San Luca', civico = '114/bis' where id = $1", [casaN(1)]);
    await prova.pool.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [personaN(1), CHI_PAGA]);
    await prova.pool.query("update account set benvenuto_visto_il = now()");
    for (const mese of [DUE_PRIMA, PRIMA, PRIMO]) await prova.db.transaction((tx) => canoniDelMese.fai(tx, mese));
    spegni = await accendiAllOra(alleOre(piuGiorni(PRIMO, 2), "09:42"), 3105);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  test("casa di una società, tre mesi e un acconto, nomi lunghissimi: si legge tutto, prima e dopo", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${personaN(1)}/incasso?casa=${casaN(1)}`);
    for (const mese of [DUE_PRIMA, PRIMA, PRIMO]) await expect(page.getByRole("checkbox", { name: new RegExp(`^${conAnno(mese)}`) })).toBeChecked();
    const importo = page.getByLabel("Quanto ricevi in contanti");
    await expect(importo).toHaveValue("2.730,00");
    await expect(page.getByText("Se chi paga vuole la fattura, la fa la società: avvisala subito.")).toBeVisible();
    await importo.fill("2.000");
    await expect(page.getByText(/^Restano da pagare/)).toBeVisible();
    await expect.poll(() => page.getByRole("img", { name: /^Anteprima della ricevuta/ }).evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(744);
    await page.setViewportSize({ width: 1120, height: 900 });
    await nonEsceDiLato(page);
    await schermata(page, "p5-difficile-modulo-1120");
    await guarda(page, "p5-difficile-modulo");
    await page.setViewportSize(COMPUTER);

    await page.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta/ })).toBeFocused();
    await expect(page.getByText(`Consegna il foglio a ${CHI}.`)).toBeVisible();
    await expect.poll(() => page.getByRole("img", { name: /^Il foglio della ricevuta/ }).evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(744);
    await guarda(page, "p5-difficile-registrato");
    for (const width of [360, 768, 1120]) {
      await page.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(page);
      await schermata(page, `p5-difficile-registrato-${String(width)}`);
    }
    const copia = await page.request.get((await page.getByRole("link", { name: "Apri la copia in PDF per i clienti" }).getAttribute("href")) ?? "");
    expect([copia.status(), copia.headers()["content-type"], copia.headers()["cache-control"]]).toEqual([200, "application/pdf", "no-store"]);
  });

  const entra = async (browser: Browser, email: string) => {
    await prova.pool.query("delete from limite_di_accesso; delete from limite_richieste");
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, email);
    await expect(pagina).toHaveURL(/\/casa$/);
    return pagina;
  };

  test("chi ha pagato in parte legge che cosa è arrivato e che cosa manca, e la ricevuta dei tre mesi", async ({ browser }) => {
    const pagina = await entra(browser, CHI_PAGA);
    await expect(pagina.getByRole("heading", { level: 1, name: `${ilMese(PRIMO)}: manca ancora una parte` })).toBeVisible();
    await expect(pagina.getByRole("main")).toContainText("già arrivati 180,00 €");
    await guarda(pagina, "p5-difficile-casa-acconto");
    await pagina.getByRole("link", { name: /^Vedi la ricevuta/ }).click();
    await expect(pagina.getByRole("listitem").filter({ hasText: conAnno(PRIMO) })).toContainText("180,00 €");
    await guarda(pagina, "p5-difficile-ricevuta");
    await pagina.goto("/ricevute");
    const mesi = pagina.getByRole("navigation", { name: "Mesi con un pagamento" }).getByRole("link");
    await expect(mesi.first()).toHaveAccessibleName(new RegExp(`^${ilMese(PRIMO)} ?, pagato in parte$`));
    await guarda(pagina, "p5-difficile-ricevute");
    await pagina.context().close();
  });

  test("chi rappresenta la società legge le stesse cose, con le altre sue case", async ({ browser }) => {
    const marta = await entra(browser, "marta.ferri@esempio.it");
    await expect(marta.getByRole("heading", { level: 1, name: "Le mie case" })).toBeVisible();
    await expect(marta.getByText("Pagato in parte: mancano 730,00 €")).toBeVisible();
    await guarda(marta, "p5-difficile-le-mie-case");
    await marta.getByRole("link", { name: /Santa Margherita/ }).click();
    await expect(marta.getByRole("main")).toContainText("Sono arrivati 180,00 €, mancano 730,00 €");
    await guarda(marta, "p5-difficile-proprieta");
    await marta.goto("/ricevute");
    await guarda(marta, "p5-difficile-ricevute-proprieta");
    await marta.context().close();
  });

  test("Sara: l'elenco degli ultimi pagamenti con i nomi lunghissimi", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${personaN(1)}`);
    await expect(page.getByRole("region", { name: "Ultimi pagamenti" })).toContainText("2.000,00 €");
    await guarda(page, "p5-difficile-persona");
  });

  test("passando a un altro mese, «Invia» non manda la ricevuta di prima, anche se quella nuova non è ancora arrivata", async ({ page, context, browser }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${personaN(1)}/incasso?casa=${casaN(1)}`);
    await page.getByLabel("Quanto ricevi in contanti").fill("100");
    await page.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato · ricevuta/ })).toBeVisible();

    const pagina = await entra(browser, CHI_PAGA);
    await pagina.addInitScript(() => {
      const inviati: string[] = [];
      Object.assign(window, { inviati });
      Object.assign(navigator, {
        canShare: () => true,
        share: ({ files }: { files: File[] }) => {
          inviati.push(...files.map((f) => f.name));
          return Promise.resolve();
        },
      });
    });
    const presa = pagina.waitForResponse((r) => r.url().endsWith("/ricevuta.pdf"));
    await pagina.goto("/ricevute");
    await (await presa).finished();
    const titolo = pagina.getByRole("heading", { level: 2, name: /^Ricevuta n/ });
    const recente = await titolo.textContent();
    // La rete si ferma prima del file della ricevuta del mese prima, che a gennaio sta nell'anno prima.
    await pagina.route("**/ricevuta.pdf", (richiesta) => (richiesta.request().resourceType() === "fetch" ? richiesta.abort() : richiesta.continue()));
    if (PRIMA.slice(0, 4) !== PRIMO.slice(0, 4)) await pagina.getByLabel("Anno").selectOption(PRIMA.slice(0, 4));
    else await pagina.getByRole("navigation", { name: "Mesi con un pagamento" }).getByRole("link", { name: new RegExp(`^${ilMese(PRIMA)}`) }).click();
    await expect(titolo).not.toHaveText(recente ?? "");
    const numero = /\d+/.exec((await titolo.textContent()) ?? "")?.[0] ?? "";
    const [scaricata] = await Promise.all([pagina.waitForEvent("download"), pagina.getByRole("link", { name: "Invia" }).click()]);
    expect(scaricata.suggestedFilename()).toMatch(new RegExp(`^Ricevuta-${numero}-\\d{4}\\.pdf$`));
    expect(await pagina.evaluate(() => (window as unknown as { inviati: string[] }).inviati)).toEqual([]);
    await pagina.context().close();
  });
});
