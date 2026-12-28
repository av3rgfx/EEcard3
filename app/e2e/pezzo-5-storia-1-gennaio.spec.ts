import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { accendiAllOra, benvenutoVisto, clienteEntra, COMPUTER, database, dopoAverGuardato, guarda, nonEsceDiLato, saraEntra, schermata, TELEFONO, togliGliIncassi, ultimoMessaggio } from "./aiuto.ts";
import { alleOre, conIlNome, ilMese, inLettere, meseEAnno, piuGiorni, PRIMO } from "./giorni.ts";
import { giaPagati, ultimaRicevuta } from "./incassi.ts";
import { laNotte } from "./pratello.ts";
import { ID_LOCAZIONE_IN_CORSO as LOCAZIONE, ID_TIGLI, PERSONE } from "../prova/via-dei-tigli.ts";
import { TYPST } from "../src/typst.server.ts";

// Storia 1 del pezzo 5 in docs/storie-di-prova.md, «Luca paga gennaio e trova la ricevuta»: al banco con il foglio da
// stampare (sessione 5c, passi 2 e 3), poi ciò che leggono Luca, Anna, Marta e la coda di Sara (5d, passi 1 e 4–7). L'app è
// accesa con l'orologio di martedì 12 gennaio 2027, qui il 12 del mese prossimo, dalle 10:40 anche per il passo 1, che nella
// storia è alle 8:30; i mesi prima sono già pagati, e nell'anno della storia nessuna ricevuta ancora.
const IL_DODICI = piuGiorni(PRIMO, 11);
const ANNO = PRIMO.slice(0, 4);
const MESE = ilMese(PRIMO);
const DOPO = `${piuGiorni(PRIMO, 31).slice(0, 7)}-01`;
const APP = "http://localhost:3104";
const LUCA = PERSONE.find((p) => p.nome === "Luca")?.id ?? "";
const conAnno = (giorno: string) => meseEAnno(giorno).replace(/^./, (l) => l.toUpperCase());
const MARTEDI = `${conIlNome(IL_DODICI)} ${ilMese(IL_DODICI).toLowerCase()}`;
const DODICI = `12 ${ilMese(IL_DODICI).toLowerCase()}`;
const RICEVUTA = `n. 501/${ANNO}`;
const EMAIL = PERSONE.filter((p) => ["Luca", "Anna", "Marta"].includes(p.nome)).map((p) => p.email);
let inizio = "";
let benvenuti: string[] = [];

// Un cliente nel suo telefono. I limiti si contano con l'orologio vero, e qui si entra più volte in pochi minuti.
async function entra(browser: Browser, nome: string) {
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste"));
  const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
  await clienteEntra(pagina, PERSONE.find((p) => p.nome === nome)?.email ?? "");
  await expect(pagina).toHaveURL(/\/casa$/);
  return pagina;
}
const titolo = (pagina: Page, nome: string) => expect(pagina.getByRole("heading", { level: 1, name: nome, exact: true })).toBeVisible();
// Le larghezze che «guarda» non prova.
async function ancheA(pagina: Page, nome: string) {
  for (const width of [360, 768]) {
    await pagina.setViewportSize({ width, height: 900 });
    await nonEsceDiLato(pagina);
    await schermata(pagina, `${nome}-${String(width)}`);
  }
  await pagina.setViewportSize(TELEFONO);
}

// Typst con un guasto a comando: finché c'è il file «guasto» esce subito, con un errore.
const CARTELLA = mkdtempSync(join(tmpdir(), "eecard3-typst-"));
const GUASTO = join(CARTELLA, "guasto");
const registra = (pagina: Page) => pagina.getByRole("button", { name: "Registra e prepara la ricevuta" });
// Il foglio accanto è arrivato davvero, non solo il suo posto.
const siVede = (pagina: Page, nome: RegExp) =>
  expect.poll(() => pagina.getByRole("img", { name: nome }).evaluate((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth)).toBe(744);

test.use({ baseURL: APP, viewport: COMPUTER });

test.describe("Pezzo 5, storia 1. Luca paga gennaio", () => {
  test.describe.configure({ mode: "serial" });
  let spegni = () => Promise.resolve();
  test.beforeAll(async () => {
    inizio = await database(async (db) => (await db.query<{ ora: string }>("select now()::text as ora")).rows[0]?.ora ?? "");
    laNotte(PRIMO);
    await giaPagati(LOCAZIONE, LUCA, PRIMO);
    // Se il mese prossimo non è gennaio, l'anno ha già le ricevute dei mesi prima: i numeri ripartono da qui.
    await database((db) => db.query("delete from serie_delle_ricevute where anno = $1", [ANNO]));
    await ultimaRicevuta(ANNO, 500);
    // Il benvenuto l'hanno già visto tutti.
    benvenuti = await database(async (db) =>
      (await db.query<{ email: string }>("select email from account where email = any($1) and benvenuto_visto_il is null", [EMAIL])).rows.map((x) => x.email),
    );
    await benvenutoVisto(benvenuti, true);
    const programma = join(CARTELLA, "typst");
    writeFileSync(programma, `#!/bin/sh\n[ -e '${GUASTO}' ] && exit 1\nexec '${resolve(TYPST.programma)}' "$@"\n`);
    chmodSync(programma, 0o755);
    process.env.CONNETTO_TYPST = programma;
    spegni = await accendiAllOra(alleOre(IL_DODICI, "10:40"), 3104);
  });
  test.afterAll(async () => {
    await spegni();
    delete process.env.CONNETTO_TYPST;
    rmSync(CARTELLA, { recursive: true, force: true });
    await benvenutoVisto(benvenuti, false);
    await database(async (db) => {
      await db.query("delete from stato_visto where casa_id = $1 and mese >= $2", [ID_TIGLI, PRIMO]);
      await togliGliIncassi(db, LOCAZIONE);
      await db.query("begin");
      for (const tabella of ["riga_del_canone", "canone_del_mese"]) await db.query(`alter table ${tabella} disable trigger ${tabella}_conservata`);
      await db.query("delete from riga_del_canone where canone_del_mese_id in (select id from canone_del_mese where creato_il >= $1::timestamptz)", [inizio]);
      await db.query("delete from canone_del_mese where creato_il >= $1::timestamptz", [inizio]);
      for (const tabella of ["riga_del_canone", "canone_del_mese"]) await db.query(`alter table ${tabella} enable trigger ${tabella}_conservata`);
      await db.query("delete from esito_del_compito where giro_id in (select id from giro_della_notte where iniziato_il >= $1::timestamptz)", [inizio]);
      await db.query("delete from giro_della_notte where iniziato_il >= $1::timestamptz", [inizio]);
      await db.query("commit");
    });
  });

  test("1. Luca legge quanto deve, e che in agenzia gli danno subito la ricevuta", async ({ browser }) => {
    const luca = await entra(browser, "Luca");
    await titolo(luca, `${MESE}: era da pagare entro il 5`);
    await expect(luca.getByRole("main")).toContainText("1.275,00 €");
    await expect(luca.getByText("In agenzia ti danno subito la ricevuta firmata, e la trovi anche qui.")).toBeVisible();
    await guarda(luca, "p5-s1-1-luca");
    await luca.context().close();
  });

  test("2–3. Gennaio è già spuntato, 1.275,00 € già scritto, in contanti: «Incasso registrato», con il suo numero e i passi sul foglio", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${LUCA}`);
    const carta = page.getByRole("region", { name: /^Via dei Tigli 14, int. 3/ });
    await expect(carta).toContainText(`1.275,00 €${conAnno(PRIMO)}, era da pagare entro il 5`);
    await carta.getByRole("link", { name: "Registra l'incasso" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Registra l'incasso" })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${conAnno(PRIMO)}`) })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${conAnno(DOPO)}`) })).not.toBeChecked();
    const importo = page.getByLabel("Quanto ricevi in contanti");
    await expect(importo).toHaveValue("1.275,00");
    await siVede(page, /^Anteprima della ricevuta/);
    await guarda(page, "p5-s1-2-modulo");
    await page.setViewportSize(COMPUTER);

    // L'incarico di Via dei Tigli 14 non ammette acconti, e più del dovuto non si registra: spento, con il perché.
    const motivi = [
      ["1.000", `L'incarico di questa casa non ammette acconti: per ${MESE.toLowerCase()} servono 1.275,00 €.`],
      ["1.300", "È più di quanto manca, 1.275,00 €: il resto si dà indietro e non si registra."],
      ["", "Scrivi quanto ricevi, per esempio 1.275,00."],
    ] as const;
    for (const [scritto, motivo] of motivi) {
      await importo.fill(scritto);
      await expect(registra(page)).toHaveAttribute("aria-disabled", "true");
      await expect(registra(page)).toHaveAccessibleDescription(motivo);
    }
    await importo.fill("1.000");
    await expect(page.getByText("La ricevuta si vede qui quando mesi e importo sono a posto.")).toBeVisible();
    await guarda(page, "p5-s1-2-acconto");
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(page);
      await schermata(page, `p5-s1-2-acconto-${String(width)}`);
    }
    await page.setViewportSize(COMPUTER);
    await importo.fill("1275");
    await siVede(page, /^Anteprima della ricevuta/);

    // Se la ricevuta non si prepara l'incasso non c'è, e il numero nemmeno: si riprova con lo stesso modulo.
    const modulo = page.url();
    writeFileSync(GUASTO, "");
    // Prima di registrare non si può dire che il resto funziona: qui la ricevuta non si fa (sessione 6c).
    await page.reload();
    await expect(page.getByRole("figure")).toHaveText(/Il foglio in piccolo non si è caricato\.$/);
    await importo.fill("1275");
    await registra(page).click();
    const avviso = page.getByRole("alert");
    await expect(avviso).toHaveText(
      "L'incasso non è registrato: la ricevuta non si è preparata. Riprova; se non riesce ancora, usa il blocchetto delle ricevute di carta.",
    );
    await expect(avviso).toBeFocused();
    await expect(importo).toHaveValue("1275");
    const incassi = () => database(async (db) => (await db.query("select 1 from incasso where locazione_id = $1 and giorno >= $2", [LOCAZIONE, PRIMO])).rowCount);
    expect(await incassi()).toBe(0);
    await guarda(page, "p5-s1-2-senza-ricevuta");
    await page.setViewportSize(COMPUTER);
    rmSync(GUASTO);
    await registra(page).click();
    await expect(page.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta n. 501/${ANNO}` })).toBeFocused();
    await expect(page.getByText(/^Luca Benassi · Via dei Tigli 14, int. 3/)).toBeVisible();
    await expect(page.getByText("in contanti")).toBeVisible();
    expect(page.url()).toBe(modulo);
    expect(await incassi()).toBe(1);

    // I passi sul foglio, e il foglio.
    const passi = page.getByRole("list").filter({ hasText: "Stampa la ricevuta" }).getByRole("listitem");
    await expect(passi).toHaveText([/^1?Stampa la ricevuta/, /Firma per ƎE/, "3Applica una marca da bollo da 2,00 €.", /Consegna il foglio a Luca Benassi\.$/]);
    await siVede(page, /^Il foglio della ricevuta n\. 501/);
    await guarda(page, "p5-s1-3-registrato");
    await page.setViewportSize(COMPUTER);
    const stampa = page.getByRole("link", { name: "Stampa la ricevuta" });
    await expect(stampa).toHaveAttribute("target", "_blank");
    const foglio = await page.request.get((await stampa.getAttribute("href")) ?? "");
    expect([foglio.status(), foglio.headers()["content-type"], foglio.headers()["cache-control"]]).toEqual([200, "application/pdf", "no-store"]);
    expect((await foglio.body()).subarray(0, 5).toString()).toBe("%PDF-");
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(page);
      await schermata(page, `p5-s1-3-registrato-${String(width)}`);
    }
    await page.setViewportSize(COMPUTER);
    await dopoAverGuardato(page);
    await page.getByRole("link", { name: "Torna alla coda" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Coda" })).toBeVisible();
  });

  test("4–5. «Gennaio è pagato»: Luca apre la ricevuta, la scarica e la invia; Anna vede la stessa", async ({ browser }) => {
    const luca = await entra(browser, "Luca");
    await titolo(luca, `${MESE} è pagato`);
    const main = luca.getByRole("main");
    await expect(main).toContainText(`Pagato in contanti, in agenzia, ${MARTEDI}. Ricevuta ${RICEVUTA}.`);
    await expect(main).toContainText(`Prossimo pagamento${ilMese(DOPO)}: 1.275,00 €, entro il 5`);
    await expect(main).not.toContainText(/ritardo|era da pagare/);
    await guarda(luca, "p5-s1-4-luca-pagato");
    await ancheA(luca, "p5-s1-4-luca-pagato");

    await luca.getByRole("link", { name: "Vedi la ricevuta" }).click();
    await titolo(luca, `Ricevuta ${RICEVUTA}`);
    await expect(main).toContainText(`Pagamento registrato da Sara Bianchi per ƎE il ${inLettere(IL_DODICI)}.`);
    await expect(main).toContainText("L'originale è il foglio firmato, con la marca da bollo, che l'agenzia dà a chi paga.");
    await guarda(luca, "p5-s1-4-ricevuta");
    await ancheA(luca, "p5-s1-4-ricevuta");

    // «Scarica» dà il PDF salvato quando Sara ha registrato, tale e quale.
    const salvato = await database(async (db) =>
      (
        await db.query<{ contenuto: Buffer }>(
          `select f.contenuto from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id where r.anno = $1 and r.numero = 501 and f.tipo = 'pdf'`,
          [ANNO],
        )
      ).rows[0]?.contenuto,
    );
    const [scaricata] = await Promise.all([luca.waitForEvent("download"), luca.getByRole("link", { name: "Scarica" }).click()]);
    expect(scaricata.suggestedFilename()).toBe(`Ricevuta-501-${ANNO}.pdf`);
    expect(readFileSync(await scaricata.path()).equals(salvato ?? Buffer.alloc(0))).toBe(true);

    // «Invia» dove il browser non condivide: scarica, e dice dove trovarla.
    const [inviata] = await Promise.all([luca.waitForEvent("download"), luca.getByRole("link", { name: "Invia" }).click()]);
    expect(inviata.suggestedFilename()).toBe(`Ricevuta-501-${ANNO}.pdf`);
    await expect(luca.getByRole("status").filter({ hasText: "Ricevuta scaricata." })).toHaveText(
      "Ricevuta scaricata. La trovi nella cartella Download: allegala alla tua email o al messaggio.",
    );
    await guarda(luca, "p5-s1-4-scaricata");

    // Dove condivide: il «Condividi» del telefono, finto, riceve il PDF; chi lo chiude senza scegliere non legge errori.
    await luca.addInitScript(() => {
      const inviati: unknown[] = [];
      Object.assign(window, { inviati });
      Object.assign(navigator, {
        canShare: () => true,
        share: ({ files, title }: { files: File[]; title: string }) => {
          inviati.push([title, ...files.flatMap((f) => [f.name, f.type, f.size])]);
          return inviati.length > 1 ? Promise.reject(new DOMException("chiuso", "AbortError")) : Promise.resolve();
        },
      });
    });
    const presa = luca.waitForResponse((r) => r.url().endsWith("/ricevuta.pdf"));
    await luca.goto("/ricevute");
    await (await presa).finished();
    await expect(luca.getByRole("heading", { level: 2, name: `Ricevuta ${RICEVUTA}` })).toBeVisible();
    const inviati = () => luca.evaluate(() => (window as unknown as { inviati: unknown[] }).inviati);
    for (const volte of [1, 2]) {
      await luca.getByRole("link", { name: "Invia" }).click();
      await expect.poll(async () => (await inviati()).length).toBe(volte);
      expect((await inviati()).at(-1)).toEqual([expect.stringMatching(new RegExp(`^Ricevuta n\\.\\s501/${ANNO}$`)), `Ricevuta-501-${ANNO}.pdf`, "application/pdf", salvato?.length]);
      await expect(luca.getByText(/Ricevuta scaricata|non ha aperto/)).toHaveCount(0);
    }

    // «Ricevute»: i mesi pagati, il più recente aperto.
    await expect(luca.getByRole("navigation", { name: "Mesi con un pagamento" }).getByRole("link", { name: new RegExp(`^${MESE} ?, pagato$`) })).toHaveAttribute("aria-current", "true");
    await guarda(luca, "p5-s1-4-ricevute");
    await ancheA(luca, "p5-s1-4-ricevute");
    await luca.context().close();

    const anna = await entra(browser, "Anna");
    await titolo(anna, `${MESE} è pagato`);
    await anna.getByRole("link", { name: "Vedi la ricevuta" }).click();
    await titolo(anna, `Ricevuta ${RICEVUTA}`);
    await anna.context().close();
  });

  test("6. Marta legge chi ha pagato e quando, dove sono i soldi, e apre la stessa ricevuta", async ({ browser }) => {
    const marta = await entra(browser, "Marta");
    // «Canone pagato» (sessione 6d): a Luca e a Marta, uno a testa e senza cifre; a lei dice anche che può passare.
    const fatto = `Il canone di ${MESE.toLowerCase()} di Via dei Tigli 14, int. 3, è pagato`;
    expect(await ultimoMessaggio(marta, "luca.benassi@esempio.it", "canone-pagato")).toContain(`${fatto}.`);
    expect(await ultimoMessaggio(marta, "marta.ferri@esempio.it", "canone-pagato")).toContain(`${fatto}: puoi ritirarlo in agenzia.`);
    await expect(marta.locator('li[data-tipo="canone-pagato"]')).toHaveCount(2);
    await expect(marta.locator('li[data-tipo="canone-pagato"]').filter({ hasText: "€" })).toHaveCount(0);
    await marta.goto("/casa");
    await titolo(marta, `${MESE}: Luca Benassi ha pagato il ${DODICI}, in agenzia`);
    await expect(marta.getByRole("main")).toContainText(`1.211,25 € ti aspettano in agenzia dal ${DODICI}. Passa quando vuoi, negli orari di apertura.1.275,00 € meno il compenso di ƎE, 63,75 €.`);
    await guarda(marta, "p5-s1-6-marta");
    await ancheA(marta, "p5-s1-6-marta");
    await marta.getByRole("link", { name: "Vedi la ricevuta" }).click();
    await titolo(marta, `Ricevuta ${RICEVUTA}`);
    await marta.context().close();
  });

  test("7. In cima alla coda gli incassi di oggi: uno, 1.275,00 €; nella pagina di Luca gli ultimi pagamenti", async ({ page, context }) => {
    // Il quaderno scrive l'ora del database, che non è quella della storia: qui il fatto di oggi si porta al 12.
    await database(async (db) => {
      await db.query("begin");
      await db.query("alter table fatto disable trigger quaderno_fisso");
      await db.query("update fatto set il = $2 where incasso_id in (select id from incasso where locazione_id = $1 and giorno = $3)", [
        LOCAZIONE,
        alleOre(IL_DODICI, "10:42"),
        IL_DODICI,
      ]);
      await db.query("alter table fatto enable trigger quaderno_fisso");
      await db.query("commit");
    });
    await saraEntra(page, context);
    await page.goto("/lavoro/coda");
    await expect(page.getByRole("term").filter({ hasText: "incasso di oggi" })).toHaveText("incasso di oggi, 1.275,00 € in contanti");
    const incassi = page.getByRole("region", { name: "Incassi di oggi" });
    await expect(incassi.getByRole("listitem")).toHaveCount(1);
    await expect(incassi).toContainText(`alle 10:42 · ricevuta ${RICEVUTA}`);
    await guarda(page, "p5-s1-7-coda");
    await ancheA(page, "p5-s1-7-coda");
    await page.setViewportSize(COMPUTER);
    await incassi.getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta ${RICEVUTA}` })).toBeVisible();

    await page.goto(`/lavoro/persone/${LUCA}`);
    const ultimi = page.getByRole("region", { name: "Ultimi pagamenti" });
    await expect(ultimi.getByRole("listitem")).toHaveCount(5);
    await guarda(page, "p5-s1-7-persona");
    await ancheA(page, "p5-s1-7-persona");
    await page.setViewportSize(COMPUTER);
    await ultimi.getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta ${RICEVUTA}` })).toBeVisible();
  });

  test("senza JavaScript lo stesso modulo registra, e chi sbaglia la cifra legge perché", async ({ page, context, browser }) => {
    await saraEntra(page, context);
    const senza = await browser.newContext({ baseURL: APP, viewport: COMPUTER, javaScriptEnabled: false, storageState: await context.storageState() });
    const pagina = await senza.newPage();
    await pagina.goto(`/lavoro/persone/${LUCA}`);
    await pagina.getByRole("link", { name: "Incassa in anticipo" }).click();
    await pagina.getByRole("checkbox", { name: new RegExp(`^${conAnno(DOPO)}`) }).check();
    await pagina.getByLabel("Quanto ricevi in contanti").fill("1.000");
    await pagina.locator("main form button[type=submit]").last().click();
    await expect(pagina.getByRole("checkbox", { name: new RegExp(`^${conAnno(DOPO)}`) })).toBeChecked();
    await expect(pagina.getByLabel("Quanto ricevi in contanti")).toHaveValue("1.000");
    await expect(pagina.getByText(/non ammette acconti/)).toBeVisible();
    await pagina.getByLabel("Quanto ricevi in contanti").fill("1.275,00");
    await pagina.locator("main form button[type=submit]").last().click();
    await expect(pagina.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta n. 502/${ANNO}` })).toBeVisible();
    await senza.close();
  });
});
