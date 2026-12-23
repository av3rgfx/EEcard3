import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { accendiAllOra, COMPUTER, database, guarda, nonEsceDiLato, saraEntra, schermata, togliGliIncassi } from "./aiuto.ts";
import { alleOre, ilMese, meseEAnno, piuGiorni, PRIMO } from "./giorni.ts";
import { giaPagati, ultimaRicevuta } from "./incassi.ts";
import { laNotte } from "./pratello.ts";
import { ID_LOCAZIONE_IN_CORSO as LOCAZIONE, PERSONE } from "../prova/via-dei-tigli.ts";
import { TYPST } from "../src/typst.server.ts";

// Storia 1 del pezzo 5 in docs/storie-di-prova.md, «Luca paga gennaio e trova la ricevuta»: i passi 2 e 3, con il foglio da
// stampare (sessione 5c) e senza ciò che leggono i clienti (5d). L'app è accesa con l'orologio di martedì 12
// gennaio 2027, qui il 12 del mese prossimo; i mesi prima sono già pagati, e nell'anno della storia nessuna ricevuta ancora.
const IL_DODICI = piuGiorni(PRIMO, 11);
const ANNO = PRIMO.slice(0, 4);
const MESE = ilMese(PRIMO);
const DOPO = `${piuGiorni(PRIMO, 31).slice(0, 7)}-01`;
const APP = "http://localhost:3104";
const LUCA = PERSONE.find((p) => p.nome === "Luca")?.id ?? "";
const conAnno = (giorno: string) => meseEAnno(giorno).replace(/^./, (l) => l.toUpperCase());
let inizio = "";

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
    await database(async (db) => {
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
    await page.getByRole("link", { name: "Torna alla coda" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Coda" })).toBeVisible();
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
