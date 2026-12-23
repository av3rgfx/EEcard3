import { expect, test } from "@playwright/test";
import { accendiAllOra, COMPUTER, database, guarda, nonEsceDiLato, saraEntra, schermata, togliGliIncassi } from "./aiuto.ts";
import { alleOre, ilMese, meseEAnno, piuGiorni, PRIMO } from "./giorni.ts";
import { giaPagati, ultimaRicevuta } from "./incassi.ts";
import { laNotte } from "./pratello.ts";
import { ID_LOCAZIONE_IN_CORSO as LOCAZIONE, PERSONE } from "../prova/via-dei-tigli.ts";

// Storia 1 del pezzo 5 in docs/storie-di-prova.md, «Luca paga gennaio e trova la ricevuta»: nella sessione 5b i passi 2 e
// 3, senza il foglio da stampare (5c) e senza ciò che leggono i clienti (5d). L'app è accesa con l'orologio di martedì 12
// gennaio 2027, qui il 12 del mese prossimo; i mesi prima sono già pagati, e nell'anno della storia nessuna ricevuta ancora.
const IL_DODICI = piuGiorni(PRIMO, 11);
const ANNO = PRIMO.slice(0, 4);
const MESE = ilMese(PRIMO);
const DOPO = `${piuGiorni(PRIMO, 31).slice(0, 7)}-01`;
const APP = "http://localhost:3104";
const LUCA = PERSONE.find((p) => p.nome === "Luca")?.id ?? "";
const conAnno = (giorno: string) => meseEAnno(giorno).replace(/^./, (l) => l.toUpperCase());
let inizio = "";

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
    spegni = await accendiAllOra(alleOre(IL_DODICI, "10:40"), 3104);
  });
  test.afterAll(async () => {
    await spegni();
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

  test("2–3. Gennaio è già spuntato, 1.275,00 € già scritto, in contanti: «Incasso registrato», con il suo numero", async ({ page, context }) => {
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
    const registra = page.getByRole("button", { name: "Registra l'incasso" });

    // L'incarico di Via dei Tigli 14 non ammette acconti, e più del dovuto non si registra: spento, con il perché.
    const motivi = [
      ["1.000", `L'incarico di questa casa non ammette acconti: per ${MESE.toLowerCase()} servono 1.275,00 €.`],
      ["1.300", "È più di quanto manca, 1.275,00 €: il resto si dà indietro e non si registra."],
      ["", "Scrivi quanto ricevi, per esempio 1.275,00."],
    ] as const;
    for (const [scritto, motivo] of motivi) {
      await importo.fill(scritto);
      await expect(registra).toHaveAttribute("aria-disabled", "true");
      await expect(registra).toHaveAccessibleDescription(motivo);
    }
    await importo.fill("1.000");
    await guarda(page, "p5-s1-2-acconto");
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(page);
      await schermata(page, `p5-s1-2-acconto-${String(width)}`);
    }
    await page.setViewportSize(COMPUTER);
    await importo.fill("1275");
    await registra.click();
    await expect(page.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta n. 501/${ANNO}` })).toBeFocused();
    await expect(page.getByText(/^Luca Benassi · Via dei Tigli 14, int. 3/)).toBeVisible();
    await expect(page.getByText("in contanti")).toBeVisible();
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
