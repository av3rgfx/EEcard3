import { randomUUID } from "node:crypto";
import { type Browser, type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { unPdf } from "../prova/pdf-finti.ts";
import { contoInventato, ibanInventato } from "../prova/iban-inventati.ts";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import type { Operatore } from "../src/accesso/banco.server.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { aGruppi } from "../src/lavoro/iban.ts";
import { registraLIncasso } from "../src/lavoro/incasso.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, incassaIn, personaN } from "../tests/incassi.ts";
import { accendiAllOra, campoDellaContabile as contabile, clienteEntra, COMPUTER, conLImportoSempre, dopoAverGuardato, guarda, nonEsceDiLato, saraEntra, schermata, TELEFONO, ultimoMessaggio } from "./aiuto.ts";
import { alleOre, ilMese, piuGiorni, PRIMO } from "./giorni.ts";

// Il bonifico e il «Ricevuto» (pezzo 6, sessione 6e): la storia 3 del pezzo 6 in docs/storie-di-prova.md, e i dati più
// difficili. L'app si riaccende a ogni giorno della storia, sullo stesso database, che alla fine sparisce. Febbraio 2027 è
// qui il mese prossimo (e2e/giorni.ts). Nessun bonifico vero: la contabile è un PDF inventato.
const MESE = ilMese(PRIMO).toLowerCase();
const ANNO = PRIMO.slice(0, 4);
const delMese = (n: number) => piuGiorni(PRIMO, n - 1);
const MARTA = "marta.ferri@esempio.it";
const PAOLO = "paolo.gentile@esempio.it";
const LUCA = "luca.benassi@esempio.it";
const IBAN_DI_MARTA = ibanInventato("MARTA 1");
const diSolito = process.env.DATABASE_URL;

const registra = (pagina: Page) => pagina.getByRole("button", { name: "Registra la consegna" });
const ricevuto = (pagina: Page) => pagina.getByRole("button", { name: "Ricevuto", exact: true });
const daConsegnare = (pagina: Page) => pagina.getByRole("status").filter({ hasText: "Da consegnare a" });
const unFile = (name: string, buffer: Buffer, mimeType = "application/pdf") => ({ name, mimeType, buffer });
async function ancheA(pagina: Page, nome: string) {
  for (const width of [320, 768, 1120]) {
    await pagina.setViewportSize({ width, height: 900 });
    await nonEsceDiLato(pagina);
    await schermata(pagina, `${nome}-${String(width)}`);
  }
}

type Prova = Awaited<ReturnType<typeof databaseVuoto>>;
async function prepara(altro: (prova: Prova, sara: Operatore) => Promise<unknown>) {
  const prova = await databaseVuoto();
  process.env.DATABASE_URL = prova.url;
  const { pool, db } = prova;
  await applicaMigrazioni(db);
  await caricaViaDeiTigli(db);
  await pool.query("update account set benvenuto_visto_il = now()");
  const [sara] = (
    await pool.query<Operatore>(
      `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
      [idDi("operatore")],
    )
  ).rows;
  if (!sara) throw new Error("manca Sara");
  await altro(prova, sara);
  return prova;
}
const chiudi = async (prova: Prova) => {
  process.env.DATABASE_URL = diSolito;
  await prova.chiudi();
};
const iMesi = (prova: Prova) => prova.db.transaction((tx) => canoniDelMese.fai(tx, PRIMO));
async function entra(browser: Browser, app: string, email: string) {
  const pagina = await (await browser.newContext({ baseURL: app, viewport: TELEFONO })).newPage();
  await clienteEntra(pagina, email);
  await expect(pagina).toHaveURL(/\/casa(\/|$)/);
  return pagina;
}
const conferme = async (prova: Prova) => (await prova.pool.query<{ n: number }>("select count(*)::int as n from conferma_della_consegna")).rows[0]?.n;

test.describe("Pezzo 6, storia 3. Marta passa al bonifico e preme «Ricevuto»", () => {
  const APP = "http://localhost:3113";
  test.use({ baseURL: APP, viewport: COMPUTER });
  test.describe.configure({ mode: "serial" });
  let prova: Prova;
  let spegni = () => Promise.resolve();
  let laContabile = "";
  const il = async (giorno: number, ora: string) => {
    await spegni();
    spegni = await accendiAllOra(alleOre(delMese(giorno), ora), 3113);
  };
  test.beforeAll(async () => {
    prova = await prepara(async (questa, sara) => {
      await iMesi(questa);
      const pagato = { personaId: idDi("inquilino"), casaId: ID_TIGLI, modulo: randomUUID() };
      expect(await registraLIncasso(questa.db, sara, pagato, { mesi: [`${PRIMO}/127500`], importo: "1275,00" }, new Date(alleOre(delMese(4), "10:40")))).toEqual({ esito: "registrato" });
    });
  });
  test.afterAll(async () => {
    await spegni();
    await chiudi(prova);
  });

  test("1. Venerdì Marta preme «Cambia» e sceglie il bonifico: legge quanto le manda ƎE, ed entro quando", async ({ browser }) => {
    await il(5, "18:10");
    const marta = await entra(browser, APP, MARTA);
    await marta.goto(`/casa/${ID_TIGLI}`);
    const main = marta.getByRole("main");
    await expect(main).toContainText(`1.211,25 € ti aspettano in agenzia dal 4 ${MESE}.`);
    const riga = main.getByText("Come preferisci ricevere i soldi").first();
    await expect(main.getByRole("radio")).toHaveCount(0);
    await riga.click();
    await expect(main.getByRole("radio", { name: /^In agenzia/ })).toBeChecked();
    await main.getByRole("radio", { name: /^Con bonifico/ }).check();
    await guarda(marta, "p6-s3-1-cambia");
    await main.getByRole("button", { name: "Salva" }).click();
    await expect(main.getByRole("status").filter({ hasText: "Scelta salvata: con bonifico. La vede anche ƎE." })).toBeVisible();
    await expect(main).toContainText(`ƎE ti manda 1.211,25 € con bonifico entro il 14 ${MESE}. Non devi fare nulla.`);
    await expect(main).not.toContainText("ti aspettano");
    await guarda(marta, "p6-s3-1-cambiato");
    // Paolo legge che è cambiato, e non può cambiarlo lui.
    const paolo = await entra(browser, APP, PAOLO);
    await paolo.goto(`/casa/${ID_TIGLI}`);
    await expect(paolo.getByRole("main")).toContainText(/con bonifico/);
    await expect(paolo.getByText("Come preferisci ricevere i soldi")).toHaveCount(0);
    expect((await prova.pool.query("select persona_id, prima, dopo, fonte from fatto where tipo = 'preferenza-cambiata'")).rows).toEqual([
      { persona_id: idDi("proprietario"), prima: "agenzia", dopo: "bonifico", fonte: "piattaforma" },
    ]);
    await marta.context().close();
    await paolo.context().close();
  });

  test("2. Lunedì Sara legge in coda, in «Al banco» e nella scheda che va mandato con bonifico, e chi l'ha scelto", async ({ page, context }) => {
    await il(8, "09:20");
    await saraEntra(page, context);
    await page.goto("/lavoro/coda");
    await expect(page.getByRole("region", { name: "Consegne da fare" }).getByRole("link")).toContainText(`1.211,25 €da consegnare con bonifico, dal 4 ${MESE}`);
    await guarda(page, "p6-s3-2-coda");
    await page.goto(`/lavoro/persone/${idDi("proprietario")}`);
    await expect(page.getByRole("region", { name: /^Via dei Tigli 14, int\. 3/ }).filter({ hasText: "Da consegnare con bonifico" })).toContainText("Preferisce riceverli con bonifico");
    await guarda(page, "p6-s3-2-al-banco");
    await page.goto(`/lavoro/case/${ID_TIGLI}`);
    await expect(page.getByRole("region", { name: "Storico" })).toContainText(/Come si consegna il canone.*Marta Ferri.*Da qui in poi con bonifico.*Scelto dalla sua casa in Connetto\./);
    await guarda(page, "p6-s3-2-scheda");
    await page.setViewportSize(COMPUTER);
    await page.getByRole("link", { name: /^Registra la consegna/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Registra la consegna" })).toBeVisible();
  });

  test("2. Il bonifico è già scelto: senza contabile non si registra, una foto no, il PDF sì", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${ID_TIGLI}/consegna`);

    const mezzo = page.getByRole("group", { name: "Come li consegni" });
    await expect(mezzo.getByRole("radio", { name: "Bonifico, come preferisce" })).toBeChecked();
    await expect(daConsegnare(page)).toHaveText("Da consegnare a Marta Ferri1.211,25 €con bonifico");
    // Dove mandarli: finché l'IBAN manca la pagina dice dove si scrive (sessione 7d).
    const dove = page.getByRole("region", { name: "Il conto su cui mandarli" });
    await expect(dove).toContainText("Non è ancora in Connetto: si scrive in agenzia, dalla pagina di Marta Ferri.");
    await contoInventato(prova.pool, ID_AGENZIA, { persona: idDi("proprietario") }, { iban: IBAN_DI_MARTA, intestatario: "Marta Ferri", giorno: delMese(5), da: idDi("operatore") });
    await page.reload();
    await expect(dove).toContainText(`Intestato aMarta FerriIBAN${aGruppi(IBAN_DI_MARTA)}`);
    await page.getByLabel("Fattura del compenso").fill(`12/${ANNO}`);
    await expect(registra(page)).toHaveAttribute("aria-disabled", "true");
    await expect(registra(page)).toHaveAccessibleDescription(/contabile/i);
    await guarda(page, "p6-s3-2-senza-contabile");
    await page.setViewportSize(COMPUTER);

    // Un file d'altro genere, anche se il nome dice PDF: si rifiuta, e dice che cosa serve. Le foto: pezzo-7-la-contabile-di-sara.spec.ts.
    await contabile(page).setInputFiles(unFile("contabile.pdf", Buffer.from("Bonifico di 1.211,25 EUR")));
    const rifiuto = page.getByRole("alert");
    await expect(rifiuto).toHaveText("Questo file non va bene. Serve il PDF della banca, una schermata dell'app o una foto del foglio.");
    await expect(rifiuto).toBeFocused();
    await expect(contabile(page)).toHaveAccessibleDescription(/^Questo file non va bene\./);
    await expect(registra(page)).toHaveAttribute("aria-disabled", "true");
    await guarda(page, "p6-s3-2-un-altro-file");
    await page.setViewportSize(COMPUTER);

    // Per questa volta in contanti, e di nuovo con bonifico: la contabile serve solo per il bonifico.
    await mezzo.getByRole("radio", { name: "Contanti" }).check();
    await expect(page.getByText("Vale solo per questa volta: Marta Ferri continua a preferire il bonifico.")).toBeVisible();
    await expect(contabile(page)).toHaveCount(0);
    await expect(page.getByText("Chi ritira", { exact: true })).toBeVisible();
    await mezzo.getByRole("radio", { name: /^Bonifico/ }).check();

    await contabile(page).setInputFiles(unFile("Contabile bonifico.pdf", unPdf({ testo: "Bonifico di 1.211,25 EUR a Marta Ferri" })));
    await expect(page.getByRole("status").filter({ hasText: "La contabile è caricata." })).toBeVisible();
    await expect(rifiuto).toHaveCount(0);
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect.poll(() => page.getByRole("img", { name: /^Anteprima della ricevuta della consegna/ }).evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBe(744);
    await guarda(page, "p6-s3-2-pronta");
    await ancheA(page, "p6-s3-2-pronta");
    await page.setViewportSize(COMPUTER);
    // Due tocchi, una consegna.
    await registra(page).dblclick();
    await expect(page.getByRole("heading", { level: 1, name: `Consegna registrata · ricevuta n. 1/${ANNO}` })).toBeFocused();
    const carta = page.getByRole("region", { name: "Consegna registrata" });
    await expect(carta).toContainText("1.211,25 €con bonifico");
    await expect(carta).toContainText("Marta Ferri trova in Connetto la contabile e la ricevuta, e preme «Ricevuto» quando vede i soldi sul conto. Se non entra in Connetto, dagliele tu: la ricevuta è in «Apri la copia in PDF», qui sotto.");
    await expect(carta.getByRole("link", { name: "Apri la copia in PDF" })).toBeVisible();
    await expect(carta).not.toContainText("Stampa");
    laContabile = (await carta.getByRole("link", { name: "Apri la contabile" }).getAttribute("href")) ?? "";
    const aperta = await page.request.get(laContabile);
    expect(aperta.status()).toBe(200);
    expect(aperta.headers()).toMatchObject({ "content-type": "application/pdf", "cache-control": "no-store" });
    await guarda(page, "p6-s3-2-registrata");
    await ancheA(page, "p6-s3-2-registrata");
    expect((await prova.pool.query("select mezzo, importo from consegna")).rows).toEqual([{ mezzo: "bonifico", importo: 121_125 }]);
  });

  test("3. A Marta arriva il messaggio, e legge «Inviata»; Paolo legge che conferma Marta", async ({ browser }) => {
    const marta = await entra(browser, APP, MARTA);
    const messaggio = await ultimoMessaggio(marta, MARTA, "canone-consegnato");
    expect(messaggio).toContain("bonifico");
    expect(messaggio).not.toMatch(/€|1\.?211/);
    await marta.goto("/casa");
    const main = marta.getByRole("main");
    await expect(main).toContainText("«Ricevuto»");
    await guarda(marta, "p6-s3-3-le-mie-case");
    await marta.goto(`/casa/${ID_TIGLI}`);
    await expect(main).toContainText("Inviata");
    await expect(ricevuto(marta)).toBeVisible();
    await expect(main.getByRole("link", { name: "Vedi la contabile" })).toHaveAttribute("target", "_blank");
    await guarda(marta, "p6-s3-3-inviata");
    await ancheA(marta, "p6-s3-3-inviata");
    await marta.setViewportSize(TELEFONO);
    await main.getByText("Non lo vedi ancora?").click();
    await expect(main).toContainText("Se dopo due giorni lavorativi non c'è, chiama ƎE.");
    await guarda(marta, "p6-s3-3-non-lo-vedi");

    const paolo = await entra(browser, APP, PAOLO);
    await paolo.goto(`/casa/${ID_TIGLI}`);
    await expect(paolo.getByRole("main")).toContainText("Il «Ricevuto» lo preme Marta Ferri, quando vede i soldi sul conto.");
    await expect(ricevuto(paolo)).toHaveCount(0);
    await guarda(paolo, "p6-s3-3-paolo");
    await marta.context().close();
    await paolo.context().close();
  });

  test("4. Martedì Marta guarda la contabile, preme «Ricevuto» per sbaglio e lo ferma con «Annulla»", async ({ browser }) => {
    await il(9, "13:05");
    const marta = await entra(browser, APP, MARTA);
    await marta.goto(`/casa/${ID_TIGLI}`);
    const main = marta.getByRole("main");
    const indirizzo = (await main.getByRole("link", { name: "Vedi la contabile" }).getAttribute("href")) ?? "";
    expect((await marta.request.get(indirizzo)).headers()["content-type"]).toBe("application/pdf");
    const inviati: string[] = [];
    marta.on("request", (r) => {
      if (r.method() === "POST") inviati.push(r.url());
    });
    // Anche su un telefono piccolo «Annulla» è tutto in vista, sopra la barra in basso: dura 8 secondi.
    await marta.setViewportSize({ width: 360, height: 640 });
    await ricevuto(marta).click();
    await expect(main.getByRole("status").filter({ hasText: "Parte tra pochi secondi. Resta su questa pagina." })).toBeVisible();
    const annulla = main.getByRole("button", { name: "Annulla" });
    await expect(annulla).toBeFocused();
    await expect(annulla).toHaveAccessibleDescription("Parte tra pochi secondi. Resta su questa pagina.");
    const [bottone, barra] = [await annulla.boundingBox(), await marta.getByRole("navigation").last().boundingBox()];
    expect((bottone?.y ?? 0) + (bottone?.height ?? 999)).toBeLessThanOrEqual(barra?.y ?? 0);
    await schermata(marta, "p6-s3-4-annulla");
    await dopoAverGuardato(marta);
    await annulla.click();
    await expect(ricevuto(marta)).toBeFocused();
    // Su Safari un tocco non dà il fuoco al pulsante ma alla pagina intorno: su «Annulla» ci arriva lo stesso.
    await dopoAverGuardato(marta);
    await ricevuto(marta).evaluate((pulsante) => {
      document.querySelector("main")?.focus();
      (pulsante as HTMLElement).click();
    });
    await expect(annulla).toBeFocused();
    await dopoAverGuardato(marta);
    await annulla.click();
    // Passati gli 8 secondi non è partito niente.
    await marta.waitForTimeout(8_500);
    expect(inviati).toEqual([]);
    expect(await conferme(prova)).toBe(0);
    await marta.reload();
    await expect(main).toContainText("Inviata");
    await marta.context().close();
  });

  test("5. Mercoledì vede i soldi e preme «Ricevuto», dal telefono e dal computer, e cade la rete: una conferma sola", async ({ browser }) => {
    await il(10, "19:40");
    const marta = await entra(browser, APP, MARTA);
    const computer = await browser.newContext({ baseURL: APP, viewport: COMPUTER, storageState: await marta.context().storageState() });
    const altra = await computer.newPage();
    for (const pagina of [marta, altra]) await pagina.goto(`/casa/${ID_TIGLI}`);
    // Dal telefono l'invio arriva, e si perde la risposta.
    let ceLa = false;
    let invii = 0;
    await marta.route("**/casa/**", async (route) => {
      if (route.request().method() === "POST") {
        invii += 1;
        if (!ceLa) await route.fetch();
      }
      await (ceLa ? route.continue() : route.abort("internetdisconnected"));
    });
    await ricevuto(marta).dblclick();
    await expect(marta.getByRole("button", { name: "Annulla" })).toBeVisible();
    await ricevuto(altra).click();
    // Mentre aspetta va altrove nella pagina: né la conferma né il controllo le portano via il fuoco.
    const [altrove, altroveDalTelefono] = [altra, marta].map((pagina) => pagina.locator("summary", { hasText: "Come preferisci ricevere i soldi" })) as [Locator, Locator];
    await altrove.focus();
    await altroveDalTelefono.focus();
    await expect(marta.getByRole("status").filter({ hasText: "Controllo se il «Ricevuto» è arrivato…" })).toBeVisible({ timeout: 12_000 });
    await expect(altroveDalTelefono).toBeFocused();
    await guarda(marta, "p6-s3-5-controllo");
    await expect(altra.getByText("Consegna confermata. Lo vede anche ƎE.")).toBeVisible({ timeout: 12_000 });
    await expect(altrove).toBeFocused();
    await guarda(altra, "p6-s3-5-confermata");
    ceLa = true;
    const main = marta.getByRole("main");
    await expect(main).toContainText(`Consegnata`, { timeout: 12_000 });
    await expect(main).toContainText(`confermata da te il 10 ${MESE}`);
    await expect(ricevuto(marta)).toHaveCount(0);
    expect(invii).toBe(1);
    expect(await conferme(prova)).toBe(1);
    for (const pagina of [marta, altra]) await pagina.context().close();
  });

  test("5. In «Ricevute» il bonifico confermato; Luca non apre la contabile, nemmeno con l'indirizzo del file", async ({ browser }) => {
    const numero = /ricevute\/([^/]+)\//.exec(laContabile)?.[1] ?? "";
    const marta = await entra(browser, APP, MARTA);
    const main = marta.getByRole("main");
    await marta.goto(`/ricevute?casa=${ID_TIGLI}`);
    await expect(main).toContainText("Inviati a Marta Ferri con bonifico, ");
    await guarda(marta, "p6-s3-5-ricevute");
    await marta.goto(`/ricevute/${numero}`);
    await expect(main).toContainText("con bonifico");
    await guarda(marta, "p6-s3-5-ricevuta");
    expect((await marta.request.get(`/ricevute/${numero}/contabile.pdf`)).status()).toBe(200);

    const luca = await entra(browser, APP, LUCA);
    for (const indirizzo of [`/ricevute/${numero}/contabile.pdf`, `/ricevute/${numero}`]) expect((await luca.request.get(indirizzo)).status(), indirizzo).toBe(404);
    expect((await luca.request.get(laContabile)).headers()["content-type"]).not.toContain("pdf");
    await luca.goto(`/casa/${ID_TIGLI}`);
    await expect(luca.getByRole("main")).not.toContainText(/1\.211|bonifico di ƎE|Ricevuto/);
    for (const pagina of [marta, luca]) await pagina.context().close();
  });
});

test.describe("Pezzo 6, il bonifico con i dati difficili", () => {
  const APP = "http://localhost:3114";
  const LUNGO = "Wolfeschlegelsteinhausenbergerdorff-Pappenheimerstrassenmeier";
  const scorsi = piuGiorni(PRIMO, -1).slice(0, 7);
  test.use({ baseURL: APP, viewport: COMPUTER });
  test.describe.configure({ mode: "serial" });
  let prova: Prova;
  let spegni = () => Promise.resolve();
  let giaEntrata: Awaited<ReturnType<BrowserContext["storageState"]>>;
  test.beforeAll(async () => {
    prova = await prepara(async (questa) => {
      const { pool, db } = questa;
      // 1: due mesi insieme, con nomi e indirizzo lunghissimi. 2: della società, 6.300 € in due volte. 3: Marta la vende.
      const scorso = `${scorsi}-01`;
      await creaCasa(pool, 1, { dal: scorso, attivaDal: scorso });
      await creaCasa(pool, 2, { dellaSocieta: true, dal: PRIMO, attivaDal: PRIMO, canone: 600_000, oneri: 30_000, parziali: true });
      await creaCasa(pool, 3, { dal: PRIMO, attivaDal: PRIMO });
      for (const mese of [scorso, PRIMO]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
      await pool.query("update persona set nome = 'Maria Antonietta Guglielmina', cognome = $2 where id = $1", [personaN(1), LUNGO]);
      await pool.query("update persona set cognome = $2 where id = $1", [idDi("proprietario"), LUNGO]);
      await pool.query("update casa set via = 'Strada Provinciale Santa Margherita al Colle di San Luca', civico = '114/bis' where id = $1", [casaN(1)]);
      await pool.query("update casa set consegna_preferita = 'bonifico' where id = any($1)", [[casaN(1), casaN(3)]]);
      await incassaIn(pool, 1, { giorno: delMese(2), parti: [[scorso, 91_000], [PRIMO, 91_000]] });
      for (const giorno of [2, 3]) await incassaIn(pool, 2, { giorno: delMese(giorno), parti: [[PRIMO, 315_000]] });
      await incassaIn(pool, 3, { giorno: delMese(2), parti: [[PRIMO, 91_000]] });
    });
    spegni = await accendiAllOra(alleOre(delMese(4), "11:05"), 3114);
  });
  test.afterAll(async () => {
    await spegni();
    await chiudi(prova);
  });

  test.beforeEach(({ page }) => conLImportoSempre(page));

  test("i file: 20 MB e 20 pagine passano, uno in più no; un nome strano, un file rotto, la rete che cade", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${casaN(1)}/consegna`);
    const no = page.getByRole("alert");
    const si = page.getByRole("status").filter({ hasText: "La contabile è caricata." });
    await contabile(page).setInputFiles(unFile("rotta.pdf", Buffer.from("%PDF-1.7\nnon c'è altro")));
    await expect(no).toContainText("Questo PDF non si apre");
    await contabile(page).setInputFiles(unFile("protetta.pdf", unPdf({ protetto: true })));
    await expect(no).toContainText("protetto da una password");
    await contabile(page).setInputFiles(unFile("ventuno.pdf", unPdf({ pagine: 21 })));
    await expect(no).toContainText("ha più di 20 pagine");
    await contabile(page).setInputFiles(unFile("grande.pdf", unPdf({ peso: 20 * 1024 * 1024 + 1 })));
    await expect(no).toContainText("pesa più di 20 MB");
    await contabile(page).setInputFiles(unFile("vuoto.pdf", Buffer.alloc(0)));
    await expect(no).toContainText("Questo file non va bene.");
    await contabile(page).setInputFiles(unFile("venti.pdf", unPdf({ pagine: 20 })));
    await expect(si).toBeVisible();
    await contabile(page).setInputFiles(unFile("grande.pdf", unPdf({ peso: 20 * 1024 * 1024 })));
    await expect(page.getByRole("progressbar")).toBeVisible();
    await expect(si).toBeVisible({ timeout: 20_000 });
    await expect(no).toHaveCount(0);

    // La rete cade mentre si carica: lo dice, e il file resta qui.
    await page.route("**/consegna/contabile", (route) => route.abort("internetdisconnected"));
    await contabile(page).setInputFiles(unFile("a.pdf", unPdf()));
    await expect(no).toHaveText("La contabile non è arrivata: la rete si è interrotta, o qui va troppo piano. Il file è ancora qui: premi di nuovo dove prende meglio.");
    await expect(registra(page)).toHaveAttribute("aria-disabled", "true");
    await page.unroute("**/consegna/contabile");
    await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Carica la contabile" }).click();
    await expect(si).toBeVisible();
    await expect(no).toHaveCount(0);
    await contabile(page).setInputFiles(unFile(`${"contabile è 李 «".repeat(12)}<b>&.pdf`, unPdf()));
    await expect(si).toBeVisible();
    await guarda(page, "p6-difficile-bonifico-modulo");
    await ancheA(page, "p6-difficile-bonifico-modulo");
  });

  test("l'IBAN di Marta e la preferenza cambiano mentre Sara ha il modulo aperto: non registra, lo dice, e la contabile resta", async ({ page, context }) => {
    const scrivi = (conto: string) => contoInventato(prova.pool, ID_AGENZIA, { persona: idDi("proprietario") }, { iban: ibanInventato(conto), intestatario: "Marta Ferri", giorno: delMese(4), da: idDi("operatore") });
    const avvisi = page.getByRole("alert");
    const dove = page.getByRole("region", { name: "Il conto su cui mandarli" });
    const caricata = page.getByRole("status").filter({ hasText: "La contabile è caricata." });
    const contoCambiato = `Intanto è cambiato il conto in banca di Marta ${LUNGO}, e la consegna non è registrata. Controlla sulla contabile su quale IBAN hai mandato i soldi: se non è quello di adesso, chiama subito la banca.`;
    await scrivi("MARTA 1");
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${casaN(1)}/consegna`);
    await page.getByLabel("Fattura del compenso").fill(`21/${ANNO}`);
    await contabile(page).setInputFiles(unFile("contabile.pdf", unPdf()));
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(dove).toContainText(aGruppi(ibanInventato("MARTA 1")));

    // Sara il bonifico l'ha già fatto, sull'IBAN che ha letto qui: Connetto se ne accorge, e non perde ciò che ha scritto (sessione 7d).
    await scrivi("MARTA 2");
    await registra(page).click();
    await expect(avvisi).toHaveText(contoCambiato);
    await expect(avvisi).toBeFocused();
    await expect(dove).toContainText(aGruppi(ibanInventato("MARTA 2")));
    await expect(caricata).toBeVisible();
    await expect(page.getByLabel("Fattura del compenso")).toHaveValue(`21/${ANNO}`);
    expect((await prova.pool.query("select 1 from consegna")).rowCount).toBe(0);
    await guarda(page, "p7d-consegna-conto-cambiato");
    await page.setViewportSize(COMPUTER);
    // Lo dice anche se il rifiuto è per un altro motivo, e tutti e due insieme.
    await scrivi("MARTA 3");
    await prova.pool.query("update casa set consegna_preferita = 'agenzia' where id = $1", [casaN(1)]);
    await registra(page).click();
    await expect(avvisi).toHaveText([
      contoCambiato,
      `Intanto è cambiato come Marta ${LUNGO} riceve i soldi: adesso in agenzia. La consegna non è registrata: controlla il mezzo qui sotto.`,
    ]);
    await expect(page.getByRole("radio", { name: "Contanti, come preferisce" })).toBeChecked();
    expect((await prova.pool.query("select 1 from consegna")).rowCount).toBe(0);
    await guarda(page, "p6-difficile-bonifico-preferenza");
    await page.setViewportSize(COMPUTER);
    // Il bonifico è già partito: si registra lo stesso, per questa volta, senza ricaricare il file.
    await page.getByRole("radio", { name: "Bonifico" }).check();
    await expect(caricata).toBeVisible();
    // Se la contabile non c'è più (il lavoro notturno la toglie dopo un giorno), dice solo questo, finché non se ne sceglie un'altra.
    await prova.pool.query("delete from contabile_della_consegna");
    await registra(page).click();
    await expect(page.getByText("La contabile non c'è più: caricala di nuovo.").first()).toBeVisible();
    // Chi usa la tastiera è già dove si sceglie l'altra.
    await expect(contabile(page)).toBeFocused();
    await expect(caricata).toHaveCount(0);
    await contabile(page).setInputFiles(unFile("contabile.pdf", unPdf()));
    await expect(caricata).toBeVisible();
    await expect(page.getByText("La contabile non c'è più: caricala di nuovo.")).toHaveCount(0);
    await registra(page).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible();
    await guarda(page, "p6-difficile-bonifico-registrata");
  });

  test("da 5.000 € in su resta solo il bonifico, anche a una società; Sara cambia la preferenza dal telefono", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${casaN(2)}`);
    await page.getByRole("link", { name: /^Cambia come si consegna/ }).click();
    const foglio = page.getByRole("dialog", { name: /^Come consegnare il canone a Glicini/ });
    await expect(foglio.getByRole("radio", { checked: true }).first()).toBeFocused();
    await foglio.getByRole("radio", { name: "Con bonifico" }).check();
    await guarda(page, "p6-difficile-foglio-preferenza");
    await page.setViewportSize(COMPUTER);
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(foglio.getByText("Scegli come l'ha detto: resta nello storico.")).toBeVisible();
    await expect(foglio.getByRole("alert")).toHaveText("C'è un campo da correggere: è segnato qui sotto.");
    await expect(foglio.getByRole("alert")).toBeFocused();
    await expect(foglio.getByRole("radio", { name: "Con bonifico" })).toBeChecked();
    await foglio.getByRole("radio", { name: "Al telefono" }).check();
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(page.getByText("Consegna del canone: adesso con bonifico.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Storico" })).toContainText(/Sara Bianchi.*Da qui in poi con bonifico.*Detto al telefono\./);
    await guarda(page, "p6-difficile-scheda");
    // Da «Al banco» di Marta, che la rappresenta: è lì, la fonte non si chiede.
    await page.setViewportSize(COMPUTER);
    await page.goto(`/lavoro/persone/${idDi("proprietario")}`);
    await page.getByRole("region").filter({ hasText: "Glicini" }).getByRole("link", { name: /^Cambia come si consegna/ }).first().click();
    const alBanco = page.getByRole("dialog", { name: /^Come consegnare il canone a Glicini/ });
    await expect(alBanco.getByText("Come l'ha detto")).toHaveCount(0);
    await alBanco.getByRole("radio", { name: "In agenzia, in contanti" }).check();
    await alBanco.getByRole("button", { name: "Salva" }).click();
    await expect(page.getByText(/^Consegna del canone di .*: adesso in agenzia\.$/)).toBeVisible();
    await guarda(page, "p6-difficile-al-banco");
    await page.setViewportSize(COMPUTER);
    await page.goto(`/lavoro/case/${casaN(2)}/consegna`);
    await expect(page.getByRole("radio", { name: /^Contanti/ })).toBeDisabled();
    await expect(page.getByRole("radio", { name: /^Bonifico/ })).toBeChecked();
    await guarda(page, "p6-difficile-da-5000-euro");
  });

  test("due mesi in un bonifico, e nomi lunghissimi: Marta li legge in una riga sola", async ({ browser }) => {
    const marta = await entra(browser, APP, MARTA);
    await marta.goto("/casa");
    await guarda(marta, "p6-difficile-bonifico-le-mie-case");
    await marta.goto(`/casa/${casaN(1)}`);
    await expect(ricevuto(marta)).toHaveCount(1);
    await guarda(marta, "p6-difficile-bonifico-inviata");
    await ancheA(marta, "p6-difficile-bonifico-inviata");
    // Per la società che rappresenta, i soldi vanno sul conto della società.
    await marta.goto(`/casa/${casaN(2)}`);
    await marta.getByText("Come preferisci ricevere i soldi").first().click();
    await expect(marta.getByText("ƎE li manda sul conto di Glicini Immobiliare S.r.l. Se non le hai mai dato l'IBAN della società, chiama ƎE.", { exact: true })).toBeVisible();
    await marta.context().close();
  });

  test("se la rete non c'è, o il nome non si può stampare, «Ricevuto» non parte e lo dice", async ({ browser }) => {
    const marta = await entra(browser, APP, MARTA);
    await marta.goto(`/casa/${casaN(1)}`);
    const main = marta.getByRole("main");
    await marta.context().setOffline(true);
    await expect(ricevuto(marta)).toHaveAttribute("aria-disabled", "true");
    await expect(ricevuto(marta)).toHaveAccessibleDescription(/Serve la rete/);
    await guarda(marta, "p6-difficile-bonifico-senza-rete");
    await marta.context().setOffline(false);
    // La rete cade durante «Annulla»: niente parte, e il pulsante torna.
    await ricevuto(marta).click();
    await marta.context().setOffline(true);
    await expect(ricevuto(marta)).toHaveAttribute("aria-disabled", "true", { timeout: 12_000 });
    await marta.context().setOffline(false);
    expect(await conferme(prova)).toBe(0);

    // Un nome che la ricevuta non può stampare: riprovare non serve, e il fuoco resta sul pulsante.
    await prova.pool.query("update persona set nome = 'Marta 李' where id = $1", [idDi("proprietario")]);
    await dopoAverGuardato(marta);
    await ricevuto(marta).click();
    await expect(main.getByRole("alert")).toContainText("il tuo nome ha una lettera che sulla ricevuta non si può stampare", { timeout: 12_000 });
    const riprova = main.getByRole("button", { name: "Riprova" });
    await expect(riprova).toBeFocused();
    await guarda(marta, "p6-difficile-bonifico-nome");
    await prova.pool.query("update persona set nome = 'Marta' where id = $1", [idDi("proprietario")]);
    expect(await conferme(prova)).toBe(0);
    giaEntrata = await marta.context().storageState();
    await marta.context().close();
  });

  test("la rete cade due volte di fila sull'invio: la prima non è arrivato niente, la seconda sì; dopo ognuna la pagina controlla", async ({ browser }) => {
    // Senza chiedere un altro codice: ne arrivano pochi di fila (sessione 1.4b).
    const marta = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO, storageState: giaEntrata })).newPage();
    await marta.goto(`/casa/${casaN(1)}`);
    const main = marta.getByRole("main");
    const riprova = main.getByRole("button", { name: "Riprova" });
    let arriva = false;
    await marta.route("**/casa/**", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      if (arriva) await route.fetch();
      return route.abort("internetdisconnected");
    });
    const come = marta.locator("summary", { hasText: "Come preferisci ricevere i soldi" });
    await come.click();
    await main.getByRole("radio", { name: /^Con bonifico/ }).check();
    await main.getByRole("button", { name: "Salva" }).click();
    await expect(main.getByText("La scelta non è salvata. Riprova tra poco.")).toBeVisible();
    await expect(main.getByRole("button", { name: "Salva" })).toBeFocused();
    await come.click();
    await ricevuto(marta).click();
    await expect(main.getByRole("alert")).toContainText("Il collegamento si è interrotto: la consegna resta da confermare.", { timeout: 15_000 });
    await expect(riprova).toBeFocused();
    expect(await conferme(prova)).toBe(0);
    arriva = true;
    await dopoAverGuardato(marta);
    await riprova.click();
    await expect(main.getByText("Consegna confermata. Lo vede anche ƎE.")).toBeVisible({ timeout: 12_000 });
    await expect(main).toContainText(`confermata da te il 4 ${MESE}`);
    await guarda(marta, "p6-difficile-bonifico-confermata");
    await marta.context().close();
  });

  test("chi riceve cambia fra «Inviata» e «Ricevuto»; senza JavaScript, la domanda al posto di «Annulla»", async ({ browser, page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${casaN(3)}/consegna`);
    await page.getByLabel("Fattura del compenso").fill(`33/${ANNO}`);
    await contabile(page).setInputFiles(unFile("contabile.pdf", unPdf()));
    await registra(page).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible();
    // Un incarico nuovo indica un'altra persona: il bonifico l'ha avuto Marta, e lo conferma lei.
    const nuovo = randomUUID();
    await prova.pool.query(`begin;
      insert into proprieta (casa_id, persona_id, agenzia_id, dal) select casa_id, '${idDi("coproprietario")}', agenzia_id, dal from proprieta where casa_id = '${casaN(3)}';
      insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id, salvato_il, salvato_da_lavoro_id)
        select '${nuovo}', casa_id, agenzia_id, 2, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, '${idDi("coproprietario")}', '${alleOre(delMese(4), "11:30")}', salvato_da_lavoro_id from incarico where casa_id = '${casaN(3)}';
      insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
        select '${nuovo}', agenzia_id, chi::uuid, chi::uuid, '${delMese(4)}', 'banco', salvato_da_lavoro_id from incarico, unnest(array['${idDi("proprietario")}', '${idDi("coproprietario")}']) chi where id = '${nuovo}';
      commit`);
    const paolo = await entra(browser, APP, PAOLO);
    await paolo.goto(`/casa/${casaN(3)}`);
    await expect(paolo.getByRole("main")).toContainText(`Il «Ricevuto» lo preme Marta ${LUNGO}, quando vede i soldi sul conto.`);
    await expect(ricevuto(paolo)).toHaveCount(0);
    await paolo.context().close();
    const marta = await entra(browser, APP, MARTA);
    const senza = await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await marta.context().storageState() });
    const pagina = await senza.newPage();
    await pagina.goto(`/casa/${casaN(3)}?come=proprietario`);
    await ricevuto(pagina).click();
    await expect(pagina.getByText("Hai visto i soldi sul conto?")).toBeVisible();
    await expect(pagina.getByRole("link", { name: "Annulla" })).toHaveAttribute("href", `/casa/${casaN(3)}?come=proprietario`);
    // La stessa domanda con JavaScript: i controlli delle pagine ne hanno bisogno.
    await marta.goto(pagina.url());
    await expect(marta.getByText("Hai visto i soldi sul conto?")).toBeVisible();
    await guarda(marta, "p6-difficile-bonifico-domanda");
    await pagina.getByRole("button", { name: "Sì, ricevuto" }).click();
    await expect(pagina.getByRole("main")).toContainText(`confermata da te il 4 ${MESE}`);
    await senza.close();
    await marta.context().close();
  });
});
