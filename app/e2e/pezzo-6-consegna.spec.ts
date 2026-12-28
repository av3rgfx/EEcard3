import { randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { caricaViaDeiTigli, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { registraLIncasso } from "../src/lavoro/incasso.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { TYPST } from "../src/typst.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, incassaIn, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, database, dopoAverGuardato, guarda, laPaginaIntera, nonEsceDiLato, saraEntra, schermata, TELEFONO, ultimoMessaggio } from "./aiuto.ts";
import { alleOre, ilMese, piuGiorni, PRIMO } from "./giorni.ts";
import { ELENA, preparaElena } from "./incassi.ts";
import { CASA, CHIARA, LOCAZIONE, preparaIlPratello } from "./pratello.ts";

// Una consegna sola (pezzo 6, sessione 6b): le storie 1 e 2 del pezzo 6 in docs/storie-di-prova.md, fino a «Consegna
// registrata» con la sua ricevuta (sessione 6c), e ciò che ne legge Marta (6d). Ogni storia ha un database suo, che alla
// fine sparisce. Febbraio 2027 è qui il mese prossimo (e2e/giorni.ts).
const MESE = ilMese(PRIMO).toLowerCase();
const ANNO = PRIMO.slice(0, 4);
const delMese = (n: number) => piuGiorni(PRIMO, n - 1);
const ilTitolo = (pagina: Page, nome: string) => pagina.getByRole("heading", { level: 1, name: nome, exact: true });
const registra = (pagina: Page) => pagina.getByRole("button", { name: "Registra la consegna" });
const fattura = (pagina: Page) => pagina.getByLabel("Fattura del compenso");
// Il foglio in piccolo è arrivato davvero, non solo il suo posto.
const siVede = (pagina: Page, nome: RegExp) =>
  expect.poll(() => pagina.getByRole("img", { name: nome }).evaluate((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth)).toBe(744);
const ANTEPRIMA = /^Anteprima della ricevuta della consegna/;
const iPassi = (pagina: Page) => pagina.getByRole("listitem").filter({ hasText: /^[1-4]/ });
const daConsegnare = (pagina: Page) => pagina.getByRole("status").filter({ hasText: "Da consegnare a" });
async function ancheA(pagina: Page, nome: string) {
  for (const width of [360, 768, 1120]) {
    await pagina.setViewportSize({ width, height: 900 });
    await nonEsceDiLato(pagina);
    await schermata(pagina, `${nome}-${String(width)}`);
  }
  await pagina.setViewportSize(COMPUTER);
}

type Prova = Awaited<ReturnType<typeof databaseVuoto>>;
async function accendi(giorno: string, ora: string, porta: number, prepara: (prova: Prova) => Promise<unknown>) {
  const diSolito = process.env.DATABASE_URL;
  const prova = await databaseVuoto();
  process.env.DATABASE_URL = prova.url;
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prepara(prova);
  const spegni = await accendiAllOra(alleOre(giorno, ora), porta);
  return {
    prova,
    spegni: async () => {
      await spegni();
      process.env.DATABASE_URL = diSolito;
      await prova.chiudi();
    },
  };
}
const iMesi = (prova: Prova) => prova.db.transaction((tx) => canoniDelMese.fai(tx, PRIMO));
// Un incasso registrato da Sara, dalle stesse funzioni della pagina.
async function paga(prova: Prova, di: { personaId: string; casaId: string }, centesimi: number, quando: string) {
  const [sara] = (
    await prova.pool.query<{ accountId: string; accountDiLavoroId: string; agenziaId: string; nome: string; cognome: string }>(
      `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
      [idDi("operatore")],
    )
  ).rows;
  if (!sara) throw new Error("manca Sara");
  const campi = { mesi: [`${PRIMO}/${String(centesimi)}`], importo: (centesimi / 100).toFixed(2).replace(".", ",") };
  expect(await registraLIncasso(prova.db, sara, { ...di, modulo: randomUUID() }, campi, new Date(quando))).toEqual({ esito: "registrato" });
}
// Un cliente sul suo telefono, che il benvenuto l'ha già visto.
async function entra(browser: Browser, prova: Prova, app: string, email: string) {
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  const pagina = await (await browser.newContext({ baseURL: app, viewport: TELEFONO })).newPage();
  await clienteEntra(pagina, email);
  await expect(pagina).toHaveURL(/\/casa$/);
  return pagina;
}
const consegne = (prova: Prova) =>
  prova.pool
    .query<{ importo: number; fattura: string | null; delegato: string | null }>("select importo, fattura, delegato from consegna order by registrata_il")
    .then((r) => r.rows);

test.describe("Pezzo 6, storia 2. Passa Davide al posto di Marta, e cade la rete", () => {
  const APP = "http://localhost:3109";
  test.use({ baseURL: APP, viewport: COMPUTER });
  test.describe.configure({ mode: "serial" });
  let acceso: Awaited<ReturnType<typeof accendi>>;
  test.beforeAll(async () => {
    acceso = await accendi(delMese(5), "11:05", 3109, async (prova) => {
      await preparaIlPratello();
      await database((db) => db.query("update locazione set oneri = 6000, giorno_di_scadenza = 5 where id = $1", [LOCAZIONE]));
      await prova.pool.query("update locazione set canone = 88000 where id = $1", [LOCAZIONE]);
      await prova.pool.query("update casa set attiva_dal = (now() at time zone 'Europe/Rome')::date where id = $1", [CASA]);
      await preparaElena();
      await iMesi(prova);
      await paga(prova, { personaId: CHIARA, casaId: CASA }, 94_000, alleOre(delMese(3), "09:30"));
    });
  });
  test.afterAll(() => acceso.spegni());

  test("1–3. Dalla coda al modulo: la delega, la spunta, il compenso della fattura con il suo motivo", async ({ page, context }) => {
    await saraEntra(page, context);
    await expect(page.getByRole("link", { name: /^Coda/ }).first()).toContainText("1");
    await page.goto("/lavoro/coda");
    const voce = page.getByRole("region", { name: "Consegne da fare" }).getByRole("link");
    await expect(voce).toContainText(`893,00 €da consegnare dal 3 ${MESE}`);
    await expect(voce).toContainText("Marta Ferri");
    await guarda(page, "p6-s2-1-coda");
    await page.setViewportSize(COMPUTER);
    await voce.click();
    await expect(ilTitolo(page, "Registra la consegna")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${ilMese(PRIMO)} ${ANNO} da Chiara Monti`) })).toBeChecked();
    await expect(page.getByRole("region", { name: `${ilMese(PRIMO)} ${ANNO}` })).toContainText(/Incassato\s*940,00 €\s*Compenso di ƎE\s*5% di canone e spese, IVA compresa\s*− 47,00 €/);
    await expect(daConsegnare(page)).toHaveText("Da consegnare a Marta Ferri893,00 €in contanti");

    // Il foglio accanto dice quando si vedrà.
    await expect(page.getByRole("figure")).toHaveText("La ricevuta, come verràLa ricevuta si vede qui quando tutto è a posto e la consegna si può registrare.");
    const chieste: string[] = [];
    page.on("request", (richiesta) => chieste.push(richiesta.url()));

    // Niente si registra finché manca qualcosa, e il pulsante dice sempre che cosa.
    await expect(registra(page)).toHaveAttribute("aria-disabled", "true");
    await expect(registra(page)).toHaveAccessibleDescription("Scrivi il numero della fattura del compenso.");
    await fattura(page).fill("quella di ieri");
    await expect(fattura(page)).toHaveAccessibleDescription(/almeno una cifra, per esempio 12\/2027\./);
    await expect(fattura(page)).toHaveAttribute("aria-invalid", "true");
    await fattura(page).fill(`31/${ANNO}`);
    await expect(fattura(page)).not.toHaveAttribute("aria-invalid", "true");
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");
    await siVede(page, ANTEPRIMA);

    const altra = page.getByRole("checkbox", { name: "Ritira un'altra persona" });
    const chiRitira = page.getByRole("group", { name: "Chi ritira" });
    await expect(chiRitira).toContainText("Chi ritiraMarta Ferri");
    await altra.press("Space");
    await expect(chiRitira).toContainText("Chi ritiraUn'altra persona, al posto di Marta Ferri");
    await expect(registra(page)).toHaveAccessibleDescription("Scrivi nome e cognome di chi ritira.");
    await expect(page.getByRole("img", { name: ANTEPRIMA })).toHaveCount(0);
    await page.getByLabel("Nome e cognome di chi ritira").fill("Davide Serra");
    await expect(registra(page)).toHaveAccessibleDescription("Scrivi la data della delega.");
    await page.getByLabel("Data della delega").fill(delMese(6));
    await expect(registra(page)).toHaveAccessibleDescription("La delega ha una data che deve ancora venire: ricontrollala sul foglio.");
    await page.getByLabel("Data della delega").fill(delMese(4));
    await expect(registra(page)).toHaveAccessibleDescription("Spunta che hai controllato la delega e il documento d'identità.");
    await guarda(page, "p6-s2-2-senza-spunta");
    await page.setViewportSize(COMPUTER);
    // Anche premendo, da tastiera: non parte niente, e lo dice.
    await registra(page).press("Enter");
    expect(await consegne(acceso.prova)).toEqual([]);
    await page.getByRole("checkbox", { name: "Ho controllato la delega e il documento d'identità" }).check();
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");

    await page.getByRole("checkbox", { name: `Il compenso di ${MESE} in fattura è diverso` }).check();
    const compenso = page.getByLabel("Compenso in fattura (€)");
    await expect(compenso).toHaveValue("47,00");
    await compenso.fill("950");
    await expect(registra(page)).toHaveAccessibleDescription(`Il compenso di ${MESE} non può superare quanto è arrivato, 940,00 €.`);
    await expect(daConsegnare(page)).toContainText("Da calcolare");
    await guarda(page, "p6-s2-3-troppo");
    await page.setViewportSize(COMPUTER);
    await compenso.fill("45");
    await expect(daConsegnare(page)).toHaveText("Da consegnare a Marta Ferri895,00 €in contanti");
    await expect(registra(page)).toHaveAccessibleDescription(`Scrivi perché il compenso di ${MESE} cambia.`);
    await page.getByLabel("Perché").fill(`sconto di ${MESE}`);
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");
    await siVede(page, ANTEPRIMA);
    // Il nome di chi ritira e il motivo non finiscono negli indirizzi, e il foglio non registra niente.
    expect(chieste.some((indirizzo) => indirizzo.endsWith("/consegna/anteprima"))).toBe(true);
    expect(chieste.join("\n")).not.toMatch(/davide|serra|sconto/i);
    await guarda(page, "p6-s2-3-pieno");
    await ancheA(page, "p6-s2-3-pieno");
    expect(await consegne(acceso.prova)).toEqual([]);
  });

  // La rete del banco, come nella storia 2 del pezzo 5: «cade» finché non torna.
  const laRete = async (pagina: Page) => {
    const rete = { ceLa: true, linvioArriva: true, invii: 0 };
    await pagina.route("**/consegna*", async (route) => {
      if (route.request().method() === "POST") {
        rete.invii += 1;
        if (!rete.ceLa && rete.linvioArriva) await route.fetch();
      }
      await (rete.ceLa ? route.continue() : route.abort("internetdisconnected"));
    });
    return rete;
  };
  const conDavide = async (pagina: Page) => {
    await fattura(pagina).fill(`31/${ANNO}`);
    await pagina.getByRole("checkbox", { name: "Ritira un'altra persona" }).check();
    // Incollato da un messaggio, con due segni che non si vedono: nella pagina non entrano, come sul server.
    await pagina.getByLabel("Nome e cognome di chi ritira").fill("Davide\u200E Serra\u200B");
    await expect(pagina.getByLabel("Nome e cognome di chi ritira")).toHaveValue("Davide Serra");
    await pagina.getByLabel("Data della delega").fill(delMese(4));
    await pagina.getByRole("checkbox", { name: "Ho controllato la delega e il documento d'identità" }).check();
    await pagina.getByRole("checkbox", { name: `Il compenso di ${MESE} in fattura è diverso` }).check();
    await pagina.getByLabel("Compenso in fattura (€)").fill("45,00");
    await pagina.getByLabel("Perché").fill(`sconto di ${MESE}`);
  };

  test("4 e 5. Preme due volte e cade la rete: una consegna sola. Elena, all'altro computer, legge chi l'ha già registrata", async ({ page, context, browser }) => {
    await saraEntra(page, context);
    const altroComputer = await browser.newContext({ baseURL: APP, viewport: COMPUTER });
    const elena = await altroComputer.newPage();
    await saraEntra(elena, altroComputer, ELENA);
    for (const pagina of [page, elena]) {
      await pagina.goto(`/lavoro/case/${CASA}`);
      await pagina.getByRole("link", { name: /^Registra la consegna/ }).click();
      await expect(registra(pagina)).toBeVisible();
      await dopoAverGuardato(pagina);
      await conDavide(pagina);
    }

    // Prima la rete cade senza che l'invio arrivi: si riprova, con lo stesso numero di modulo.
    const rete = await laRete(page);
    const modulo = page.url();
    rete.ceLa = false;
    rete.linvioArriva = false;
    await registra(page).click();
    const controllo = page.getByRole("status").filter({ hasText: "Controllo se la consegna è registrata…" });
    await expect(controllo).toBeFocused();
    rete.ceLa = true;
    const riprova = page.getByRole("alert");
    await expect(riprova).toHaveText("Non è registrata: riprova. La rete si è interrotta prima che arrivasse.");
    await expect(riprova).toBeFocused();
    expect(await consegne(acceso.prova)).toEqual([]);
    await guarda(page, "p6-s2-4-riprova");
    await page.setViewportSize(COMPUTER);

    // Poi l'invio arriva, e si perde la risposta. Due tocchi, un invio.
    rete.ceLa = false;
    rete.linvioArriva = true;
    rete.invii = 0;
    await page.getByRole("button", { name: "Riprova" }).dblclick();
    await expect(controllo).toBeFocused();
    await guarda(page, "p6-s2-4-controllo");
    await page.setViewportSize(COMPUTER);
    rete.ceLa = true;
    await expect(ilTitolo(page, `Consegna registrata · ricevuta n. 1/${ANNO}`)).toBeFocused();
    expect(rete.invii).toBe(1);
    expect(page.url()).toBe(modulo);
    const carta = page.getByRole("region", { name: "Consegna registrata" });
    await expect(carta).toContainText(`Ritira Davide Serra, per delega di Marta Ferri del 4 ${MESE} ${ANNO}.`);
    await expect(carta).toContainText(/Incassato\s*940,00 €\s*Compenso di ƎE\s*− 45,00 €/);
    await expect(carta).toContainText(`Il calcolo dava 47,00 €. Perché: sconto di ${MESE}`);
    await expect(carta).toContainText(`Fattura del compenso n. 31/${ANNO}`);
    await expect(carta).toContainText(/Registrata da Sara Bianchi alle 11:\d\d\./);
    // I passi sulle due copie, con chi ritira davvero.
    await expect(iPassi(page)).toHaveText([
      /^1Stampa le due copie/,
      "2Firma per ƎE, su tutte e due.",
      "3Consegna 895,00 € a Davide Serra e fai firmare per ricevuta, su tutte e due.",
      "4Una copia va a Davide Serra, l'altra resta in agenzia.",
    ]);
    await siVede(page, /^Il foglio della ricevuta della consegna n\. 1\//);
    await guarda(page, "p6-s2-4-registrata");
    await ancheA(page, "p6-s2-4-registrata");

    // Elena aveva già la pagina aperta, con le stesse cose.
    await registra(elena).click();
    const avviso = elena.getByRole("alert");
    await expect(avviso).toContainText(/^Già consegnato: 895,00 € a Davide Serra\. L'ha registrato Sara Bianchi alle 11:\d\d\./);
    await expect(avviso).toBeFocused();
    await expect(registra(elena)).toHaveCount(0);
    await guarda(elena, "p6-s2-5-gia-consegnato");
    await elena.setViewportSize(COMPUTER);
    await avviso.getByRole("link", { name: "Apri la consegna" }).click();
    await expect(ilTitolo(elena, `Consegna registrata · ricevuta n. 1/${ANNO}`)).toBeFocused();
    // I soldi sono già dati: niente «Consegna 895,00 €», solo le due copie da ristampare se ne manca una.
    const riaperta = elena.getByRole("region", { name: "Consegna registrata" });
    await expect(riaperta).toContainText(`Ritirata da Davide Serra, per delega di Marta Ferri del 4 ${MESE} ${ANNO}.`);
    await expect(riaperta).toContainText(/Registrata da Sara Bianchi alle 11:\d\d\./);
    await expect(iPassi(elena)).toHaveCount(0);
    await expect(riaperta).not.toContainText("Adesso");
    await expect(riaperta).toContainText("Si aprono in un'altra scheda: da lì premi Stampa, senza fronte-retro.");
    await expect(riaperta.getByRole("link", { name: "Stampa di nuovo le due copie" })).toHaveAttribute("href", /\/foglio\.pdf$/);
    await siVede(elena, /^Il foglio della ricevuta della consegna n\. 1\//);
    await guarda(elena, "p6-s2-5-riaperta");
    await altroComputer.close();

    // Ricaricando, tornando indietro e riaprendo dalla casa: sempre quella.
    await page.reload();
    await expect(ilTitolo(page, `Consegna registrata · ricevuta n. 1/${ANNO}`)).toBeVisible();
    await page.getByRole("link", { name: "Torna alla casa" }).click();
    await expect(page.getByRole("link", { name: /^Registra la consegna/ })).toHaveCount(0);
    await page.goBack();
    await expect(ilTitolo(page, `Consegna registrata · ricevuta n. 1/${ANNO}`)).toBeVisible();
    await page.goto(`/lavoro/case/${CASA}/consegna`);
    await expect(page.getByRole("main")).toContainText(`Niente da consegnareQuando ƎE incassa un canone di questa casa, in agenzia o con un bonifico, qui c'è quanto consegnare.L'ultima: 895,00 € a Davide Serra`);
    await guarda(page, "p6-s2-5-niente");
    await page.setViewportSize(COMPUTER);
    await page.goto("/lavoro/coda");
    await expect(page.getByText("Niente in coda")).toBeVisible();
    expect(await consegne(acceso.prova)).toEqual([{ importo: 89_500, fattura: `31/${ANNO}`, delegato: "Davide Serra" }]);
    // Una consegna, una ricevuta, un numero: due invii e due computer non ne hanno fatti altri.
    expect((await acceso.prova.pool.query("select numero from ricevuta where consegna_id is not null")).rows).toEqual([{ numero: 1 }]);
  });

  test("6. Marta riceve il messaggio, e in Connetto legge che ha ritirato Davide, per sua delega, e perché il compenso è di 45,00 €", async ({ browser }) => {
    const marta = await entra(browser, acceso.prova, APP, "marta.ferri@esempio.it");
    // Il messaggio non fa cifre né il nome di chi ha ritirato.
    const messaggio = await ultimoMessaggio(marta, "marta.ferri@esempio.it", "canone-consegnato");
    expect(messaggio).toContain(`Il canone di ${MESE} di Via del Pratello 12, int. 2, è consegnato`);
    expect(messaggio).toContain("l'ha ritirato in agenzia chi ha la tua delega.");
    expect(messaggio).not.toMatch(/€|895|Davide|Serra/);

    await marta.goto(`/casa/${CASA}`);
    const main = marta.getByRole("main");
    await expect(main).toContainText(`Consegnato in agenzia il 5 ${MESE}: 895,00 €.`);
    await expect(main).toContainText(`940,00 € meno il compenso di ƎE, 45,00 €. Il calcolo dava 47,00 €. Perché: sconto di ${MESE}.`);
    await expect(main).toContainText(`Ha ritirato Davide Serra, per tua delega del 4 ${MESE}.`);
    await expect(main).not.toContainText("ti aspettano");
    await guarda(marta, "p6-s2-6-marta");
    await marta.setViewportSize(TELEFONO);
    await marta.getByRole("link", { name: /^Vedi la ricevuta della consegna/ }).click();
    await expect(marta.getByRole("heading", { level: 1, name: new RegExp(`^Ricevuta della consegna n\\.\\s1/${ANNO}$`) })).toBeVisible();
    await expect(main).toContainText(`Consegnati a Davide Serra, per delega di Marta Ferri del 4 ${MESE} ${ANNO}, in contanti, in agenzia`);
    await expect(main).toContainText(`Fattura del compenso di ƎE: n. 31/${ANNO}.`);
    await guarda(marta, "p6-s2-6-ricevuta");
    await marta.context().close();
  });
});

test.describe("Pezzo 6, storia 1. Marta ritira in agenzia, e le case difficili", () => {
  const APP = "http://localhost:3110";
  const LUNGO = "Wolfeschlegelsteinhausenbergerdorff-Pappenheimerstrassenmeier";
  const IL_14 = delMese(14);
  test.use({ baseURL: APP, viewport: COMPUTER });
  test.describe.configure({ mode: "serial" });
  let acceso: Awaited<ReturnType<typeof accendi>>;
  // Typst con un guasto a comando: finché c'è il file «guasto» esce subito, con un errore.
  const CARTELLA = mkdtempSync(join(tmpdir(), "eecard3-typst-"));
  const GUASTO = join(CARTELLA, "guasto");
  test.beforeAll(async () => {
    const programma = join(CARTELLA, "typst");
    writeFileSync(programma, `#!/bin/sh\n[ -e '${GUASTO}' ] && exit 1\nexec '${resolve(TYPST.programma)}' "$@"\n`);
    chmodSync(programma, 0o755);
    process.env.CONNETTO_TYPST = programma;
    acceso = await accendi(IL_14, "10:00", 3110, async (prova) => {
      // La 31 è firmata senza la regola del compenso; la 32 è di una società, che rappresenta Marta.
      await creaCasa(prova.pool, 31, { senzaRegola: true, dal: PRIMO, attivaDal: PRIMO });
      await creaCasa(prova.pool, 32, { dellaSocieta: true, dal: PRIMO, attivaDal: PRIMO });
      await iMesi(prova);
      await paga(prova, { personaId: idDi("inquilino"), casaId: ID_TIGLI }, 127_500, alleOre(delMese(12), "10:40"));
    });
  });
  test.afterAll(async () => {
    await acceso.spegni();
    delete process.env.CONNETTO_TYPST;
    rmSync(CARTELLA, { recursive: true, force: true });
  });

  test("3 e 4. Marta passa: tutto è già spuntato, manca solo il numero della fattura", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${idDi("proprietario")}`);
    const carta = page.getByRole("region", { name: /^Via dei Tigli 14, int\. 3/ }).filter({ hasText: "Da consegnare" });
    await expect(carta).toContainText(`1.211,25 €Da consegnare: ${MESE} ${ANNO}, a ƎE dal 12 ${MESE}`);
    await guarda(page, "p6-s1-3-al-banco");
    await ancheA(page, "p6-s1-3-al-banco");
    await carta.getByRole("link", { name: /^Registra la consegna/ }).click();
    await expect(daConsegnare(page)).toHaveText("Da consegnare a Marta Ferri1.211,25 €in contanti");
    await expect(registra(page)).toHaveAccessibleDescription("Scrivi il numero della fattura del compenso.");
    await guarda(page, "p6-s1-3-modulo");
    await ancheA(page, "p6-s1-3-modulo");
    await page.setViewportSize(COMPUTER);
    // Se la ricevuta non si prepara la consegna non c'è, e il numero nemmeno: si riprova con lo stesso modulo.
    await fattura(page).fill(`8/${ANNO}`);
    await siVede(page, ANTEPRIMA);
    const modulo = page.url();
    writeFileSync(GUASTO, "");
    await registra(page).click();
    const avviso = page.getByRole("alert");
    await expect(avviso).toHaveText(
      "La consegna non è registrata: la ricevuta non si è preparata. Riprova; se non riesce ancora, i soldi restano a ƎE finché non si registra.",
    );
    await expect(avviso).toBeFocused();
    await expect(fattura(page)).toHaveValue(`8/${ANNO}`);
    expect(await consegne(acceso.prova)).toEqual([]);
    await guarda(page, "p6-s1-4-senza-ricevuta");
    await page.setViewportSize(COMPUTER);
    // Un carattere che la ricevuta non può stampare: nel modulo si dice prima di registrare, in un nome già salvato dopo.
    await fattura(page).fill(`8/${ANNO} ✔`);
    await expect(registra(page)).toHaveAccessibleDescription("Togli «✔» dal numero della fattura: sulla ricevuta non si può stampare.");
    await guarda(page, "p6-s1-4-non-si-stampa");
    await page.setViewportSize(COMPUTER);
    rmSync(GUASTO);
    await acceso.prova.pool.query("update persona set nome = '李' where id = $1", [idDi("proprietario")]);
    await fattura(page).fill(`8/${ANNO}`);
    await registra(page).click();
    await expect(avviso).toHaveText(
      "La consegna non è registrata: «李» sulla ricevuta non si può stampare. Riscrivi in lettere latine il nome che lo contiene, poi registra di nuovo.",
    );
    expect(await consegne(acceso.prova)).toEqual([]);
    await guarda(page, "p6-s1-4-nome-da-riscrivere");
    await page.setViewportSize(COMPUTER);
    await acceso.prova.pool.query("update persona set nome = 'Marta' where id = $1", [idDi("proprietario")]);
    writeFileSync(GUASTO, "");
    // Il foglio in piccolo è un di più: se non si disegna, il modulo resta com'è e lo dice.
    await fattura(page).fill(`9/${ANNO}`);
    await expect(page.getByRole("figure")).toHaveText(/Il foglio in piccolo non si è caricato\.$/);
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");
    rmSync(GUASTO);
    expect(existsSync(GUASTO)).toBe(false);
    // Con la sola tastiera: il numero, e Invio registra.
    await fattura(page).fill(`8/${ANNO}`);
    await fattura(page).press("Enter");
    await expect(ilTitolo(page, `Consegna registrata · ricevuta n. 1/${ANNO}`)).toBeFocused();
    expect(page.url()).toBe(modulo);
    await expect(page.getByRole("region", { name: "Consegna registrata" })).toContainText(/1\.211,25 €in contantiRitira Marta Ferri\.Registrata da Sara Bianchi alle 10:\d\d\./);
    await expect(iPassi(page)).toHaveText([
      /^1Stampa le due copieSi aprono in un'altra scheda: da lì premi Stampa, senza fronte-retro\.$/,
      "2Firma per ƎE, su tutte e due.",
      "3Consegna 1.211,25 € a Marta Ferri e fai firmare per ricevuta, su tutte e due.",
      "4Una copia va a Marta Ferri, l'altra resta in agenzia.",
    ]);
    await siVede(page, /^Il foglio della ricevuta della consegna n\. 1\//);
    await guarda(page, "p6-s1-4-registrata");
    await page.setViewportSize(COMPUTER);
    // Il foglio da stampare e la copia in PDF si aprono in un'altra scheda; il nome del file dice di quale ricevuta è.
    for (const [nome, salvato] of [["Stampa le due copie", "-da-firmare"], ["Apri la copia in PDF", ""]] as const) {
      const collegamento = page.getByRole("link", { name: nome });
      await expect(collegamento).toHaveAttribute("target", "_blank");
      const file = await page.request.get((await collegamento.getAttribute("href")) ?? "");
      expect([file.status(), file.headers()["content-type"], file.headers()["cache-control"], file.headers()["content-disposition"]]).toEqual([
        200, "application/pdf", "no-store", `inline; filename="Ricevuta-della-consegna-1-${ANNO}${salvato}.pdf"`,
      ]);
    }
    expect(await consegne(acceso.prova)).toEqual([{ importo: 121_125, fattura: `8/${ANNO}`, delegato: null }]);
  });

  test("5. Marta legge che gennaio è consegnato e apre la ricevuta; Paolo vede lo stesso; Luca e Anna non ne vedono niente", async ({ browser }) => {
    const MARTA = "marta.ferri@esempio.it";
    const marta = await entra(browser, acceso.prova, APP, MARTA);
    // Ha pagato martedì 12 e ritira giovedì 14: il messaggio parte, solo a lei e senza cifre.
    expect(await ultimoMessaggio(marta, MARTA, "canone-consegnato")).toContain(`Il canone di ${MESE} di Via dei Tigli 14, int. 3, è consegnato: l'hai ritirato in agenzia.`);
    await expect(marta.locator('li[data-tipo="canone-consegnato"]')).toHaveCount(1);
    await expect(marta.locator('li[data-tipo="canone-consegnato"]')).not.toContainText("€");

    const file = async (pagina: Page) => (await pagina.getByRole("link", { name: "Scarica" }).getAttribute("href")) ?? "";
    const legge = async (pagina: Page, chi: string) => {
      await pagina.goto(`/casa/${ID_TIGLI}`);
      const main = pagina.getByRole("main");
      await expect(main).toContainText(`Consegnato in agenzia il 14 ${MESE}: 1.211,25 €.`);
      await expect(main).toContainText("1.275,00 € meno il compenso di ƎE, 63,75 €.");
      await expect(main).toContainText(chi);
      await expect(main).not.toContainText(/aspettano|da consegnare/i);
      // Due ricevute con lo stesso numero: ognuna dice di che cosa è.
      await expect(pagina.getByRole("link", { name: "Vedi la ricevuta del canone", exact: true })).toBeVisible();
      await pagina.getByRole("link", { name: /^Vedi la ricevuta della consegna/ }).click();
      await expect(pagina.getByRole("heading", { level: 1, name: new RegExp(`^Ricevuta della consegna n\\.\\s1/${ANNO}$`) })).toBeVisible();
      await expect(main).toContainText("Consegnati a Marta Ferri in contanti, in agenzia, ");
      const pdf = await pagina.request.get(await file(pagina));
      expect([pdf.status(), pdf.headers()["content-type"], pdf.headers()["cache-control"]]).toEqual([200, "application/pdf", "no-store"]);
      return pagina.url();
    };
    await marta.goto("/casa");
    await expect(marta.getByRole("main")).toContainText(`Pagato il 12 ${MESE}, consegnato il 14 ${MESE}`);
    await guarda(marta, "p6-s1-5-le-mie-case");
    const ricevuta = await legge(marta, "L'hai ritirato tu.");
    const pdf = await file(marta);
    await guarda(marta, "p6-s1-5-ricevuta");
    // «ƎE consegna il canone a Marta Ferri» lo leggono da sempre, in «Chi fa cosa»; che sia consegnato no.
    const DELLA_CONSEGNA = /consegnat|ritirat|ricevuta della consegna|compenso|1\.211,25/i;
    await marta.goto(`/casa/${ID_TIGLI}`);
    // Marta le legge: la ricerca le trova, quando ci sono.
    for (const parola of ["compenso", "1.211,25"]) expect(await laPaginaIntera(marta)).toContain(parola);
    await guarda(marta, "p6-s1-5-marta");
    await ancheA(marta, "p6-s1-5-marta");
    // «Ricevute»: la più recente è quella della consegna, quella del canone è fra le altre del mese.
    await marta.goto(`/ricevute?casa=${ID_TIGLI}`);
    await expect(marta.getByRole("heading", { level: 2, name: /^Ricevuta della consegna/ })).toBeVisible();
    await expect(marta.getByRole("region", { name: "Altre ricevute di questo mese" }).getByRole("link")).toHaveCount(1);
    await guarda(marta, "p6-s1-5-ricevute");
    await ancheA(marta, "p6-s1-5-ricevute");

    const paolo = await entra(browser, acceso.prova, APP, "paolo.gentile@esempio.it");
    expect(await legge(paolo, "Ha ritirato Marta Ferri.")).toBe(ricevuta);
    await paolo.context().close();

    for (const email of ["luca.benassi@esempio.it", "anna.galli@esempio.it"]) {
      const chi = await entra(browser, acceso.prova, APP, email);
      const main = chi.getByRole("main");
      await expect(main).toContainText(`${ilMese(PRIMO)} è pagato`);
      expect(await laPaginaIntera(chi)).not.toMatch(DELLA_CONSEGNA);
      await chi.goto("/ricevute");
      await expect(chi.getByRole("heading", { level: 2, name: /^Ricevuta n\./ })).toBeVisible();
      expect(await laPaginaIntera(chi)).not.toMatch(DELLA_CONSEGNA);
      // Con l'indirizzo scritto a mano: come una ricevuta che non esiste.
      expect((await chi.goto(ricevuta))?.status()).toBe(404);
      expect((await chi.request.get(pdf)).status()).toBe(404);
      await chi.context().close();
    }
    await marta.context().close();
  });

  test("senza la regola del compenso: il pulsante spento, il perché e la strada per aggiungerla (scelta K)", async ({ page, context }) => {
    await incassaIn(acceso.prova.pool, 31, { parti: [[PRIMO, 91_000]], giorno: delMese(4) });
    await saraEntra(page, context);
    await page.goto("/lavoro/coda");
    const voce = page.getByRole("region", { name: "Consegne da fare" }).getByRole("link");
    await expect(voce).toContainText("manca la regola del compenso");
    await page.goto(`/lavoro/case/${casaN(31)}`);
    // Senza la regola la cifra è quella incassata, e lo dice.
    await expect(page.getByRole("region", { name: "A Marta Ferri" })).toContainText(`910,00 €Incassato, da consegnare: ${MESE} ${ANNO}`);
    await expect(page.getByRole("group", { name: "Dall'incarico" })).toContainText(
      "Senza la regola del compenso, chi possiede non legge quanto riceverà e la consegna non si registra.",
    );
    await guarda(page, "p6-k-scheda");
    await page.setViewportSize(COMPUTER);
    await page.getByRole("link", { name: /^Registra la consegna/ }).click();
    await expect(registra(page)).toHaveAttribute("aria-disabled", "true");
    await expect(registra(page)).toHaveAccessibleDescription("Manca la regola del compenso: senza, non si sa quanto consegnare.");
    await expect(daConsegnare(page)).toContainText("Da calcolare");
    await guarda(page, "p6-k-modulo");
    await ancheA(page, "p6-k-modulo");
    await page.getByRole("link", { name: "Aggiungi la regola del compenso" }).click();
    await expect(page.getByRole("dialog", { name: "Aggiungi la regola del compenso" })).toBeVisible();
  });

  test("la casa di una società: ritira chi la rappresenta oggi, o chi ha la sua delega", async ({ page, context }) => {
    await incassaIn(acceso.prova.pool, 32, { parti: [[PRIMO, 91_000]], giorno: delMese(5) });
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${idDi("proprietario")}`);
    await expect(page.getByRole("region", { name: "Via del Pratello 32, int. 2, Bologna · per Glicini Immobiliare S.r.l." })).toContainText("864,50 €");
    await page.goto(`/lavoro/case/${casaN(32)}/consegna`);
    await expect(page.getByRole("group", { name: "Chi ritira" })).toContainText("Marta Ferri, che rappresenta Glicini Immobiliare S.r.l.");
    await fattura(page).fill("9");
    await page.getByRole("checkbox", { name: "Ritira un'altra persona" }).check();
    await expect(page.getByText("Con una delega scritta di Marta Ferri. Vale per un ritiro solo.")).toBeVisible();
    await page.getByLabel("Nome e cognome di chi ritira").fill("Davide Serra");
    await page.getByLabel("Data della delega").fill("2018-12-31");
    await expect(registra(page)).toHaveAccessibleDescription(
      "La delega è di prima del 1° gennaio 2019, quando Marta Ferri ha cominciato a rappresentare Glicini Immobiliare S.r.l.: ne serve una nuova.",
    );
    await page.getByLabel("Data della delega").fill(delMese(10));
    await page.getByRole("checkbox", { name: "Ho controllato la delega e il documento d'identità" }).check();
    await guarda(page, "p6-societa-modulo");
    await page.setViewportSize(COMPUTER);
    await registra(page).click();
    await expect(page.getByRole("region", { name: "Consegna registrata" })).toContainText(
      `Ritira Davide Serra, per Glicini Immobiliare S.r.l., per delega di Marta Ferri del 10 ${MESE} ${ANNO}.`,
    );
    await guarda(page, "p6-societa-registrata");
  });

  test("dati limite: un nome senza spazi, molti incassi, i contanti sopra la soglia; un incasso tolto dalla spunta", async ({ page, context }) => {
    const { pool } = acceso.prova;
    await creaCasa(pool, 30, { canone: 300_000, oneri: 25_000, parziali: true, dal: PRIMO, attivaDal: PRIMO });
    await pool.query("update persona set cognome = $2 where id = any($1)", [[idDi("proprietario"), personaN(30)], LUNGO]);
    await pool.query("update account_di_lavoro set nome = 'Massimiliana Annunziata', cognome = $2 where id = $1", [idDi("operatore"), LUNGO]);
    const DOPO = `${piuGiorni(PRIMO, 31).slice(0, 7)}-01`;
    await acceso.prova.db.transaction((tx) => canoniDelMese.fai(tx, DOPO));
    for (const n of [1, 2, 3, 4, 5]) await incassaIn(pool, 30, { parti: [[PRIMO, 65_000]], giorno: delMese(n) });
    for (const n of [6, 7, 8]) await incassaIn(pool, 30, { parti: [[DOPO, 65_001]], giorno: delMese(n) });
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${idDi("proprietario")}`);
    await guarda(page, "p6-limite-al-banco");
    await page.setViewportSize(COMPUTER);
    await page.goto(`/lavoro/case/${casaN(30)}/consegna`);
    const spunte = page.getByRole("group", { name: "Che cosa consegni" }).getByRole("checkbox");
    await expect(spunte).toHaveCount(8);
    // 5.200,03 € meno 260,00 €, dopo i 1.211,25 € che Marta ha già ritirato oggi.
    // In contanti non si può: resta il bonifico, con il perché (sessione 6e).
    await expect(page.getByRole("group", { name: "Come li consegni" })).toContainText(
      `In contanti si arriva al massimo a 4.999,99 € al giorno per persona, e oggi Marta ${LUNGO} ha già ricevuto 1.211,25 €. Per questa somma serve un bonifico.`,
    );
    await expect(page.getByRole("radio", { name: /^Contanti/ })).toBeDisabled();
    await expect(page.getByRole("radio", { name: /^Bonifico/ })).toBeChecked();
    await guarda(page, "p6-limite-contanti");
    await ancheA(page, "p6-limite-contanti");
    for (const n of [4, 5, 6, 7]) await spunte.nth(n).uncheck();
    await expect(page.getByRole("radio", { name: /^Contanti/ })).toBeChecked();
    await fattura(page).fill("FATTPA-0000000000000000000000000000001/B");
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");
    await expect(daConsegnare(page)).toContainText("2.470,00 €");
    // Intanto arriva un altro incasso: non ferma la consegna, e resta da consegnare con gli altri quattro.
    await incassaIn(pool, 30, { parti: [[DOPO, 1]], giorno: delMese(13) });
    await registra(page).click();
    await expect(ilTitolo(page, `Consegna registrata · ricevuta n. 3/${ANNO}`)).toBeFocused();
    await siVede(page, /^Il foglio della ricevuta della consegna n\. 3\//);
    await guarda(page, "p6-limite-registrata");
    await ancheA(page, "p6-limite-registrata");
    await page.goto(`/lavoro/case/${casaN(30)}/consegna`);
    await expect(spunte).toHaveCount(5);
  });

  test("senza JavaScript: ciò che manca lo dice il server, il conto cambiato si rilegge, e poi si registra", async ({ page, context, browser }) => {
    // Di Paolo: Marta oggi ha già ricevuto quasi tutto ciò che si può in contanti.
    await creaCasa(acceso.prova.pool, 33, { proprietario: idDi("coproprietario"), parziali: true, dal: PRIMO, attivaDal: PRIMO });
    await iMesi(acceso.prova);
    for (const n of [6, 7]) await incassaIn(acceso.prova.pool, 33, { parti: [[PRIMO, 40_000]], giorno: delMese(n) });
    await saraEntra(page, context);
    const senza = await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await context.storageState() });
    const pagina = await senza.newPage();
    await pagina.goto(`/lavoro/case/${casaN(33)}/consegna`);
    const prima = (await consegne(acceso.prova)).length;
    await registra(pagina).click();
    await expect(pagina.getByText("Scrivi il numero della fattura del compenso.")).toBeVisible();
    await schermata(pagina, "p6-senza-javascript-fattura");
    await fattura(pagina).fill("9");
    await pagina.getByRole("group", { name: "Che cosa consegni" }).getByRole("checkbox").first().uncheck();
    await registra(pagina).click();
    // La spunta tolta cambia la cifra: la pagina la mostra, e chiede di ricontrollare.
    await expect(pagina.getByText("Il conto è cambiato, e la consegna non è registrata.")).toBeVisible();
    await schermata(pagina, "p6-senza-javascript-cambiato");
    expect(await consegne(acceso.prova)).toHaveLength(prima);
    await registra(pagina).click();
    await expect(ilTitolo(pagina, `Consegna registrata · ricevuta n. 4/${ANNO}`)).toBeVisible();
    await expect(pagina.getByRole("link", { name: "Stampa le due copie" })).toBeVisible();
    expect(await consegne(acceso.prova)).toHaveLength(prima + 1);
    await senza.close();
    // L'altro acconto resta, e il conto dice quanto compenso di quel mese è già contato (dopo uno sconto, la cifra piena).
    await page.goto(`/lavoro/case/${casaN(33)}/consegna`);
    await expect(page.getByRole("group", { name: "Il conto" })).toContainText(`5% di canone e spese, IVA compresa: di ${MESE}, 20,00 € già contati`);
  });

  // Le consegne registrate prima della 6c non hanno una ricevuta, e nessuna si inventa dopo: la pagina lo dice.
  test("una consegna di prima della ricevuta: si legge com'è, senza niente da stampare", async ({ page, context }) => {
    const { rows } = await acceso.prova.pool.query<{ id: string }>("select id from consegna where casa_id = $1", [ID_TIGLI]);
    const id = rows[0]?.id ?? "";
    await acceso.prova.pool.query(`begin; set local session_replication_role = replica;
      delete from file_della_ricevuta where ricevuta_id in (select id from ricevuta where consegna_id = '${id}'); delete from ricevuta where consegna_id = '${id}'; commit`);
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${ID_TIGLI}/consegna?modulo=${id}`);
    await expect(ilTitolo(page, "Consegna registrata")).toBeVisible();
    await expect(page.getByRole("main")).toContainText("Quando è stata registrata, Connetto non faceva ancora la ricevuta della consegna: non c'è un foglio da stampare.");
    await expect(page.getByRole("link", { name: /Stampa|PDF/ })).toHaveCount(0);
    await expect(page.getByRole("figure")).toHaveCount(0);
    await guarda(page, "p6-di-prima");
  });
});
