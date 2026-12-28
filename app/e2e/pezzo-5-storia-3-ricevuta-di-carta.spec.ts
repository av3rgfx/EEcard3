import { readFileSync } from "node:fs";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, locazioneN, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, dopoAverGuardato, guarda, nonEsceDiLato, SARA, saraEntra, schermata, TELEFONO } from "./aiuto.ts";
import { alleOre, conIlNome, giorniFa, ilGiorno, ilMese, meseEAnno, piuGiorni, PRIMO } from "./giorni.ts";
import { ELENA, preparaElena } from "./incassi.ts";

// Storia 3 del pezzo 5 in docs/storie-di-prova.md, «La ricevuta di carta e i mesi da prima di Connetto» (sessione 5e, passi
// 1–6): Via San Felice 22, di Marta Ferri, attiva dal 4 gennaio 2027 (qui il 4 del mese prossimo), con Karim Haddad in
// affitto da prima. Il mese prima non è pagato. In un database suo, che alla fine sparisce: qui si incassa e non si cancella.
const APP = "http://localhost:3106";
const DICEMBRE = `${piuGiorni(PRIMO, -1).slice(0, 7)}-01`;
const FEBBRAIO = `${piuGiorni(PRIMO, 31).slice(0, 7)}-01`;
const IL_QUATTRO = piuGiorni(PRIMO, 3);
const IL_SETTE = piuGiorni(PRIMO, 6);
const L_OTTO = piuGiorni(PRIMO, 7);
const ANNO = PRIMO.slice(0, 4);
const KARIM = "karim.haddad@esempio.it";
const CASA = `/lavoro/case/${casaN(22)}`;
const MODULO = `/lavoro/persone/${personaN(22)}/incasso?casa=${casaN(22)}`;
const conAnno = (giorno: string) => meseEAnno(giorno).replace(/^./, (l) => l.toUpperCase());
const titolo = (pagina: Page, nome: string) => pagina.getByRole("heading", { level: 1, name: nome, exact: true });
const siVede = (pagina: Page, nome: RegExp) =>
  expect.poll(() => pagina.getByRole("img", { name: nome }).evaluate((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth)).toBe(744);
// Le larghezze che «guarda» non prova.
async function ancheA(pagina: Page, nome: string, dopo = COMPUTER) {
  for (const width of [360, 768]) {
    await pagina.setViewportSize({ width, height: 900 });
    await nonEsceDiLato(pagina);
    await schermata(pagina, `${nome}-${String(width)}`);
  }
  await pagina.setViewportSize(dopo);
}

test.use({ baseURL: APP, viewport: COMPUTER });

test.describe("Pezzo 5, storia 3. La ricevuta di carta", () => {
  test.describe.configure({ mode: "serial" });
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  const incassi = async () => (await prova.pool.query<{ n: number }>("select count(*)::int as n from incasso")).rows[0]?.n;
  // La data di una registrazione la scrive il database, con l'orologio vero: la coda «di oggi» la vuole nel giorno della storia.
  const registratoIl = (ora: string) =>
    prova.pool.query(`begin; set local session_replication_role = replica; update fatto set il = '${ora}' where il < now() + interval '1 day' and tipo in ('mese-aggiunto', 'incasso-registrato'); commit`);
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    await applicaMigrazioni(prova.db);
    await caricaViaDeiTigli(prova.db);
    await creaCasa(prova.pool, 22, { canone: 70_000, oneri: 5_000, dal: giorniFa(400), attivaDal: IL_QUATTRO });
    await prova.pool.query("update persona set nome = 'Karim', cognome = 'Haddad' where id = $1", [personaN(22)]);
    await prova.pool.query("update casa set via = 'Via San Felice', interno = null where id = $1", [casaN(22)]);
    await prova.pool.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [personaN(22), KARIM]);
    await prova.pool.query("update account set benvenuto_visto_il = now()");
    await preparaElena();
    spegni = await accendiAllOra(alleOre(IL_QUATTRO, "10:15"), 3106);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  test("1. Sara aggiunge il mese ancora aperto, «da prima di Connetto»; uno già pagato prima non si aggiunge", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(CASA);
    await page.getByRole("link", { name: "Aggiungi un mese da prima di Connetto" }).click();
    const foglio = page.getByRole("dialog", { name: "Aggiungi un mese da prima di Connetto" });
    await expect(foglio).toContainText("Solo un mese ancora da pagare. Uno già pagato prima non si aggiunge: la sua ricevuta resta quella di carta.");
    // Il più recente è già scelto, con le cifre del contratto.
    await expect(foglio.getByLabel("Mese")).toHaveValue(DICEMBRE);
    await expect(foglio.getByLabel("Canone che manca")).toHaveValue("700,00");
    await expect(foglio.getByLabel("Oneri che mancano")).toHaveValue("50,00");
    await expect(foglio.getByRole("status")).toContainText(`${conAnno(DICEMBRE)}: 750,00 € da pagare.`);
    await guarda(page, "p5-s3-1-mese");
    await ancheA(page, "p5-s3-1-mese");
    // Una cifra che non è una cifra: l'errore è accanto al campo, e quello che si è scritto resta.
    await foglio.getByLabel("Canone che manca").fill("settecento");
    await foglio.getByRole("button", { name: "Aggiungi il mese" }).click();
    await expect(foglio.getByLabel("Canone che manca")).toHaveAccessibleDescription(/^Scrivi quanto canone manca, per esempio 880 o 880,00\./);
    await expect(foglio.getByLabel("Canone che manca")).toHaveValue("settecento");
    await guarda(page, "p5-s3-1-errore");
    await page.setViewportSize(COMPUTER);
    await foglio.getByLabel("Canone che manca").fill("700");
    await foglio.getByRole("button", { name: "Aggiungi il mese" }).click();
    await expect(page.getByText(`${conAnno(DICEMBRE)} aggiunto: 750,00 € da pagare. Si incassa come gli altri mesi.`)).toBeVisible();
    const storico = page.getByRole("region", { name: "Storico" });
    await expect(storico.getByRole("listitem").first()).toContainText(`Mese aggiunto`);
    await expect(storico).toContainText(`${conAnno(DICEMBRE)}: 750,00 €`);
    await expect(storico).toContainText("Sara Bianchi");
    await guarda(page, "p5-s3-1-storico");
    await page.setViewportSize(COMPUTER);

    // Non c'è più nel menu, e il foglio si apre su quello prima; «Annulla» ridà il fuoco a chi l'ha aperto.
    const apri = page.getByRole("link", { name: "Aggiungi un mese da prima di Connetto" });
    await apri.click();
    await expect(foglio.getByRole("option", { name: conAnno(DICEMBRE) })).toHaveCount(0);
    await foglio.getByRole("button", { name: "Annulla" }).click();
    await expect(apri).toBeFocused();
    // Nella coda, fra le registrazioni di oggi.
    await registratoIl(alleOre(IL_QUATTRO, "10:16"));
    await page.goto("/lavoro/coda");
    await expect(page.getByRole("main")).toContainText("Mese da prima di Connetto aggiunto");
    // Dal modulo dell'incasso, finché la casa è entrata da poco, si arriva allo stesso foglio.
    await page.goto(MODULO);
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${conAnno(DICEMBRE)}`) })).toHaveAccessibleName(/da prima di Connetto/);
    await page.getByRole("link", { name: "Aggiungilo dalla casa" }).click();
    await expect(foglio).toBeVisible();
  });

  test("2–3. Elena registra il foglio n. 12 di ieri: due mesi, il giorno e il numero scritti sul foglio", async ({ page, context }) => {
    // La notte apre gennaio, poi Connetto è fermo il 7; l'8 si registra.
    await spegni();
    await prova.db.transaction((tx) => canoniDelMese.fai(tx, piuGiorni(PRIMO, 4)));
    spegni = await accendiAllOra(alleOre(L_OTTO, "09:42"), 3106);
    await saraEntra(page, context, ELENA);
    await page.goto(MODULO);
    for (const mese of [DICEMBRE, PRIMO]) await expect(page.getByRole("checkbox", { name: new RegExp(`^${conAnno(mese)}`) })).toBeChecked();
    await expect(page.getByLabel("Quanto ricevi in contanti")).toHaveValue("1.500,00");
    await siVede(page, /^Anteprima della ricevuta/);
    await guarda(page, "p5-s3-3-prima");
    await page.setViewportSize(COMPUTER);
    await expect(page.getByLabel("Giorno sul foglio")).toBeHidden();

    await page.getByRole("checkbox", { name: "Pagato con una ricevuta di carta" }).check();
    await expect(page.getByLabel("Quanto c'è scritto sul foglio")).toHaveValue("1.500,00");
    const giorno = page.getByLabel("Giorno sul foglio");
    const numero = page.getByLabel("Numero", { exact: true });
    const registra = page.getByRole("button", { name: "Registra la ricevuta di carta" });
    const motivi: [string, string, string][] = [
      ["", "", "Scrivi il giorno che c'è sul foglio."],
      [piuGiorni(L_OTTO, 1), "12", "Questo giorno non è ancora arrivato: ricontrolla la data sul foglio."],
      [IL_SETTE, "", "Scrivi il numero che c'è sul foglio."],
      [IL_SETTE, "12/B", "Scrivi solo il numero del foglio, per esempio 12. Se accanto c'è una lettera, va in «Blocchetto»."],
    ];
    for (const [quando, quale, motivo] of motivi) {
      await giorno.fill(quando);
      await numero.fill(quale);
      await expect(registra).toHaveAttribute("aria-disabled", "true");
      await expect(registra).toHaveAccessibleDescription(motivo);
    }
    await expect(page.getByText("La copia si vede qui quando mesi, importo e foglio sono a posto.")).toBeVisible();
    await expect(numero).toHaveAccessibleDescription(/^Scrivi solo il numero del foglio/);
    await guarda(page, "p5-s3-3-manca");
    await ancheA(page, "p5-s3-3-manca");
    await numero.fill("12");
    await siVede(page, /^Anteprima della copia/);
    await guarda(page, "p5-s3-3-foglio");
    await ancheA(page, "p5-s3-3-foglio");

    await registra.click();
    await expect(titolo(page, "Incasso registrato · ricevuta di carta n. 12")).toBeFocused();
    await expect(page.getByText(`Data in agenzia ${ilGiorno(IL_SETTE)}. L'originale è il foglio firmato.`)).toBeVisible();
    await expect(page.getByText(/^Registrato da Elena Riva alle 9:4\d\.$/)).toBeVisible();
    // Niente da stampare, firmare o consegnare.
    await expect(page.getByText(/Stampa la ricevuta|marca da bollo|Firma per|Consegna il foglio/)).toHaveCount(0);
    await siVede(page, /^La copia della ricevuta di carta/);
    await guarda(page, "p5-s3-3-registrato");
    await ancheA(page, "p5-s3-3-registrato");
    const copia = await page.request.get((await page.getByRole("link", { name: "Apri la copia in PDF per i clienti" }).getAttribute("href")) ?? "");
    expect([copia.status(), copia.headers()["content-disposition"]]).toEqual([200, `inline; filename="Copia-ricevuta-di-carta-12-${ANNO}.pdf"`]);

    // Il foglio è di ieri: non è fra i contanti di oggi, ma si ritrova.
    await registratoIl(alleOre(L_OTTO, "09:43"));
    await dopoAverGuardato(page);
    await page.getByRole("link", { name: "Torna alla coda" }).click();
    await expect(page.getByRole("main")).toContainText(`Ricevuta di carta registrata: Karim Haddad, 1.500,00 € ricevuti ${ilGiorno(IL_SETTE)}`);
    await guarda(page, "p5-s3-3-coda");
    await page.setViewportSize(COMPUTER);
    await page.goto(`/lavoro/persone/${personaN(22)}`);
    await expect(page.getByRole("region", { name: "Ultimi pagamenti" })).toContainText("ricevuta di carta n. 12");
  });

  const entra = async (browser: Browser, email: string) => {
    await prova.pool.query("delete from limite_di_accesso; delete from limite_richieste");
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, email);
    await expect(pagina).toHaveURL(/\/casa$/);
    return pagina;
  };

  test("4. Karim legge il mese pagato con il numero del suo foglio, e scarica la copia; Marta trova la stessa", async ({ browser }) => {
    const karim = await entra(browser, KARIM);
    const main = karim.getByRole("main");
    await expect(titolo(karim, `${ilMese(PRIMO)} è pagato · ricevuta di carta n. 12`)).toBeVisible();
    await expect(main).toContainText(`Pagato in contanti, in agenzia, ${conIlNome(IL_SETTE)} ${ilMese(IL_SETTE).toLowerCase()}. L'originale è il foglio firmato.`);
    await guarda(karim, "p5-s3-4-karim");
    await ancheA(karim, "p5-s3-4-karim", TELEFONO);
    await karim.getByRole("link", { name: "Vedi la ricevuta" }).click();
    await expect(titolo(karim, "Ricevuta di carta n. 12")).toBeVisible();
    await expect(main).toContainText(`${conAnno(DICEMBRE)}, da prima di Connetto`);
    await expect(main).toContainText(`Pagamento registrato da Elena Riva per ƎE ${ilGiorno(L_OTTO)}. L'originale è il foglio firmato.`);
    await guarda(karim, "p5-s3-4-ricevuta");
    const [salvata] = (await prova.pool.query<{ contenuto: Buffer }>("select contenuto from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id where r.carta = 12")).rows;
    const [scaricata] = await Promise.all([karim.waitForEvent("download"), karim.getByRole("link", { name: "Scarica" }).click()]);
    expect(scaricata.suggestedFilename()).toBe(`Copia-ricevuta-di-carta-12-${ANNO}.pdf`);
    expect(readFileSync(await scaricata.path()).equals(salvata?.contenuto ?? Buffer.alloc(0))).toBe(true);
    const [inviata] = await Promise.all([karim.waitForEvent("download"), karim.getByRole("link", { name: "Invia" }).click()]);
    expect(inviata.suggestedFilename()).toBe(`Copia-ricevuta-di-carta-12-${ANNO}.pdf`);
    await karim.goto(`/ricevute?mese=${DICEMBRE.slice(0, 7)}`);
    await expect(main).toContainText(`Da prima di Connettoaggiunto da ƎE ${ilGiorno(IL_QUATTRO)}`);
    await guarda(karim, "p5-s3-4-ricevute");
    await ancheA(karim, "p5-s3-4-ricevute", TELEFONO);
    await karim.context().close();

    const marta = await entra(browser, "marta.ferri@esempio.it");
    await marta.goto(`/casa/${casaN(22)}`);
    await expect(titolo(marta, `${ilMese(PRIMO)}: Karim Haddad ha pagato ${ilGiorno(IL_SETTE).replace(` ${ANNO}`, "")}, in agenzia`)).toBeVisible();
    await guarda(marta, "p5-s3-4-marta");
    await marta.getByRole("link", { name: /^Vedi la ricevuta/ }).click();
    await expect(titolo(marta, "Ricevuta di carta n. 12")).toBeVisible();
    await marta.context().close();
  });

  test("5–6. Lo stesso foglio non si segna due volte, e la prossima ricevuta di Connetto è la n. 1", async ({ page, context, browser }) => {
    await saraEntra(page, context, SARA);
    await page.goto(MODULO);
    await page.getByRole("checkbox", { name: new RegExp(`^${conAnno(FEBBRAIO)}`) }).check();
    await page.getByRole("checkbox", { name: "Pagato con una ricevuta di carta" }).check();
    await page.getByLabel("Giorno sul foglio").fill(IL_SETTE);
    await page.getByLabel("Numero", { exact: true }).fill("012");
    await page.getByRole("button", { name: "Registra la ricevuta di carta" }).click();
    const avviso = page.getByRole("alert");
    await expect(avviso).toContainText(/^La ricevuta di carta n\.\s12 è già registrata: l'ha segnata Elena Riva alle 9:4\d, per .+ di Karim Haddad\./);
    await expect(avviso).toBeFocused();
    await expect(page.getByLabel("Numero", { exact: true })).toHaveValue("012");
    expect(await incassi()).toBe(1);
    await guarda(page, "p5-s3-5-gia-registrata");
    await ancheA(page, "p5-s3-5-gia-registrata");
    await avviso.getByRole("link", { name: /^Apri la ricevuta/ }).click();
    await expect(titolo(page, "Incasso registrato · ricevuta di carta n. 12")).toBeVisible();

    // Senza JavaScript i campi del foglio si aprono con la spunta, e il server dice che cosa manca.
    const senza = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await context.storageState() })).newPage();
    await senza.goto(MODULO);
    await senza.getByRole("checkbox", { name: new RegExp(`^${conAnno(FEBBRAIO)}`) }).check();
    await senza.getByLabel("Quanto ricevi in contanti").fill("750");
    await expect(senza.getByLabel("Giorno sul foglio")).toBeHidden();
    await senza.getByRole("checkbox", { name: "Pagato con una ricevuta di carta" }).check();
    await senza.getByLabel("Giorno sul foglio").fill(IL_SETTE);
    await senza.getByRole("button", { name: "Registra" }).click();
    await expect(senza.getByText("Scrivi il numero che c'è sul foglio.")).toBeVisible();
    await expect(senza.getByLabel("Giorno sul foglio")).toHaveValue(IL_SETTE);
    await senza.context().close();
    expect(await incassi()).toBe(1);

    await page.goto(MODULO);
    await page.getByRole("checkbox", { name: new RegExp(`^${conAnno(FEBBRAIO)}`) }).check();
    await page.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    await expect(titolo(page, `Incasso registrato · ricevuta n. 1/${ANNO}`)).toBeVisible();
    expect((await prova.pool.query("select 1 from canone_del_mese where locazione_id = $1 and aggiunto_il is not null", [locazioneN(22)])).rowCount).toBe(1);
  });
});
