import { type Browser, expect, type Page, test } from "@playwright/test";
import { caricaViaDeiTigli, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn, casaN, creaCasa, GLICINI, locazioneN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, nonEsceDiLato, saraEntra, TELEFONO } from "./aiuto.ts";

// «Sara scrive per Marta» (pezzo 7, sessione 7f; docs/storie-di-prova.md, «Pezzo 7», storia 2, passi 4 e 6, e storia 4, passo 5): i soldi
// arrivati a chi possiede li scrive ƎE, e dice su che cosa si è basata. Lunedì 12 aprile 2027 dalle 10, in un database suo che alla fine
// sparisce; marzo è già pagato. Le stesse cose senza browser sono in tests/sara-scrive-per-marta.test.ts. Solo dati inventati.
const APP = "http://localhost:3132";
const [MARZO, APRILE] = ["2027-03-01", "2027-04-01"] as const;
const [MARTA, LUCA, PAOLO] = ["marta.ferri@esempio.it", "luca.benassi@esempio.it", "paolo.gentile@esempio.it"] as const;
const LA_SCHEDA = `/lavoro/case/${ID_TIGLI}`;
const LA_CASA = `/casa/${ID_TIGLI}`;
const DOPO_GLI_8_SECONDI = { timeout: 12_000 };

test.use({ baseURL: APP });
test.describe.configure({ timeout: 90_000 });
test.describe("Soldi arrivati a Marta Ferri", () => {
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
    await pool.query(`begin; set local session_replication_role = replica; truncate canone_del_mese cascade; update casa set attiva_dal = '${MARZO}';
      update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null; commit`);
    // Un'altra casa di Marta: Chiara Monti, che ci abita, non ha un account. E una di una società.
    await creaCasa(pool, 1, { dovePaga: "bonifico-proprietario", dal: APRILE, attivaDal: MARZO });
    await creaCasa(pool, 3, { dovePaga: "bonifico-proprietario", dal: APRILE, attivaDal: MARZO, dellaSocieta: true });
    for (const mese of [MARZO, APRILE]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
    spegni = await accendiAllOra("2027-04-12T10:00:00+02:00", 3132);
  });
  // Ogni prova riparte da marzo confermato da Marta, e da aprile con i 1.180,00 € che ha confermato mercoledì 7.
  test.beforeEach(async () => {
    await prova.pool.query("begin; set local session_replication_role = replica; truncate arrivo, parte_dell_incasso cascade; delete from limite_di_accesso; delete from limite_richieste; commit");
    await scritto(MARZO, 127_500, "2027-03-04T08:42:00Z");
    await scritto(APRILE, 118_000, "2027-04-07T16:20:00Z");
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const scritto = (mese: string, importo: number, il: string) => arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[mese, importo]], il });
  // Gli arrivi di oggi, 12 aprile: chi li ha scritti, su che cosa, e il giorno della banca.
  const diOggi = async () =>
    (await prova.pool.query<{ r: string }>("select concat_ws(' ', importo, coalesce(base, 'lei'), fonte, accreditato_il) as r from arrivo where registrato_il >= '2027-04-12' order by registrato_il")).rows.map((x) => x.r);
  const banco = async (browser: Browser, misure = COMPUTER) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: misure });
    const pagina = await contesto.newPage();
    await saraEntra(pagina, contesto);
    return pagina;
  };
  const entra = async (browser: Browser, chi: string, indirizzo = LA_CASA) => {
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, chi);
    await pagina.waitForURL(/\/casa(\/|$)/);
    await pagina.goto(indirizzo);
    return pagina;
  };
  const apri = async (pagina: Page, casa: string = ID_TIGLI, aChi = "Marta Ferri") => {
    await pagina.goto(`/lavoro/case/${casa}`);
    await pagina.getByRole("link", { name: `Soldi arrivati a ${aChi}` }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: `Soldi arrivati a ${aChi}` })).toBeVisible();
    await ascolta(pagina);
  };
  // La pagina appena comparsa non ascolta i tocchi per un momento: chi la legge ci mette di più.
  const ascolta = (pagina: Page) => pagina.waitForTimeout(800);
  const registra = (pagina: Page) => pagina.getByRole("button", { name: /^Registra / });
  const perche = (pagina: Page) => pagina.locator("#perche-spento");
  const tutto = (pagina: Page) => pagina.getByRole("radio", { name: /^È arrivato tutto/ });
  const detto = (pagina: Page) => pagina.getByRole("radio", { name: /^Me l'ha detto/ });
  const estratto = (pagina: Page) => pagina.getByRole("radio", { name: "Ho visto l'estratto conto" });
  const altri = (pagina: Page) => pagina.getByRole("group", { name: "Questi soldi sono già scritti?" }).getByRole("checkbox", { name: "Sono altri soldi" });
  const conferma = (pagina: Page) => pagina.getByRole("heading", { level: 1, name: "Registrato: soldi arrivati a Marta Ferri" });

  test("storia 2: i 95,00 € che mancano nella scheda, la telefonata di Marta, e lei che preme «Ricevuto» nello stesso momento: uno solo", async ({ browser }) => {
    const [sara, marta] = await Promise.all([banco(browser), entra(browser, MARTA)]);
    await sara.goto(LA_SCHEDA);
    const carta = sara.getByRole("region", { name: "In affitto: Luca Benassi e Anna Galli" });
    await expect(carta).toContainText("95,00 €");
    await expect(carta).toContainText("Si paga sul conto di Marta Ferri");
    await expect(carta).toContainText("Ultimi soldi scritti: 1.180,00 € arrivati a Marta Ferri, per aprile. Confermato da Marta Ferri il 7 aprile.");
    await guarda(sara, "p7-7f-scheda");
    await sara.setViewportSize(COMPUTER);
    await apri(sara);
    // Niente è già segnato, né quanto né come lo sa, e il pulsante dice che cosa manca.
    await expect(sara.getByRole("radio", { checked: true })).toHaveCount(0);
    await expect(registra(sara)).toHaveAttribute("aria-disabled", "true");
    await guarda(sara, "p7-7f-vuota");
    await sara.setViewportSize(COMPUTER);
    await tutto(sara).check();
    await detto(sara).check();
    await sara.getByRole("radio", { name: "Al telefono" }).check();
    // I 1.180,00 € di cinque giorni fa potrebbero essere questi: lo dice lei.
    await expect(sara.getByRole("group", { name: "Questi soldi sono già scritti?" })).toContainText("1.180,00 € arrivati a Marta Ferri, per aprile");
    await expect(perche(sara)).toContainText("Sono altri soldi");
    await guarda(sara, "p7-7f-altri-soldi");
    await sara.setViewportSize(COMPUTER);
    await altri(sara).check();
    await expect(registra(sara)).toHaveText("Registra 95,00 € arrivati");

    // Marta risponde anche lei, e partono i suoi 8 secondi. Sara registra adesso.
    await marta.getByRole("button", { name: "Ricevuto", exact: true }).click();
    await ascolta(marta);
    await marta.getByRole("button", { name: "Sì, sono altri" }).click();
    await registra(sara).dblclick();
    await expect(conferma(sara)).toBeFocused();
    await expect(sara.getByRole("main")).toContainText("Confermato da Marta Ferri, al telefono, scritto da Sara Bianchi il 12 aprile.");
    await expect(sara.getByRole("main")).toContainText("Aprile 2027 · pagato");
    await guarda(sara, "p7-7f-registrato");
    await expect(marta.getByRole("main")).toContainText("confermato da te, al telefono, scritto da ƎE il 12 aprile", DOPO_GLI_8_SECONDI);
    expect(await diOggi()).toEqual(["9500 detto telefono"]);
    // Lo leggono anche chi abita la casa e l'altro proprietario; nessuno legge il nome di Sara, nemmeno nei dati della pagina.
    for (const chi of [LUCA, PAOLO]) {
      const pagina = await entra(browser, chi);
      await expect(pagina.getByRole("main")).toContainText("95,00 € arrivati a Marta Ferri: confermato da Marta Ferri, al telefono, scritto da ƎE il 12 aprile.");
      expect(await (await pagina.request.get(LA_CASA)).text()).not.toContain("Bianchi");
      await pagina.context().close();
    }
    expect(await marta.content()).not.toContain("Bianchi");
    for (const p of [sara, marta]) await p.context().close();
  });

  test("al contrario: Marta conferma mentre Sara ha la pagina aperta, e Sara legge chi, quando e quanto", async ({ browser }) => {
    const sara = await banco(browser);
    await apri(sara);
    await tutto(sara).check();
    await estratto(sara).check();
    await sara.getByLabel("Giorno dell'accredito").fill("2027-04-12");
    await altri(sara).check();
    await scritto(APRILE, 9_500, "2027-04-12T08:02:00Z");
    await registra(sara).click();
    const avviso = sara.getByRole("alert").first();
    await expect(avviso).toContainText(/Marta Ferri.*95,00\s€/);
    await expect(avviso).toContainText("Quello che hai scritto adesso non è registrato. Se sono gli stessi soldi, non devi fare altro.");
    await guarda(sara, "p7-7f-gia-pagato");
    expect(await diOggi()).toEqual(["9500 lei piattaforma"]);
    await sara.context().close();
  });

  test("storia 4: chi abita non ha un account e Marta non preme niente; l'estratto conto chiude il mese, e Marta legge come", async ({ browser }) => {
    const sara = await banco(browser, TELEFONO);
    await apri(sara, casaN(1));
    await sara.getByRole("radio", { name: "È arrivato di meno" }).check();
    await sara.getByLabel("Quanto", { exact: true }).fill("900");
    await expect(sara.getByRole("status").filter({ hasText: "10,00" })).toBeVisible();
    await tutto(sara).check();
    // Il giorno detto da Marta non resta quando Sara passa all'estratto conto, né tornando indietro.
    await detto(sara).check();
    await sara.getByLabel("Giorno in cui sono arrivati (facoltativo)").fill("2027-04-02");
    await sara.getByRole("radio", { name: "Per email" }).check();
    await estratto(sara).check();
    const giorno = sara.getByLabel("Giorno dell'accredito");
    await expect(giorno).toHaveValue("");
    await expect(perche(sara)).toContainText("giorno");
    await giorno.fill("2027-04-13");
    await expect(perche(sara)).toContainText("non è ancora arrivato");
    await giorno.fill("2027-04-05");
    await detto(sara).check();
    await expect(sara.getByLabel("Giorno in cui sono arrivati (facoltativo)")).toHaveValue("");
    await expect(sara.getByRole("radio", { name: "Per email" })).not.toBeChecked();
    await estratto(sara).check();
    await expect(giorno).toHaveValue("");
    await giorno.fill("2027-04-05");
    await expect(perche(sara)).toHaveCount(0);
    await guarda(sara, "p7-7f-estratto-conto");
    // Invio due volte dal campo del giorno: una registrazione sola.
    await giorno.focus();
    await sara.keyboard.press("Enter");
    await sara.keyboard.press("Enter");
    await expect(conferma(sara)).toBeVisible();
    await expect(sara.getByRole("main")).toContainText("Confermato da Sara Bianchi, visto l'estratto conto, accredito del 5 aprile, scritto il 12 aprile.");
    expect(await diOggi()).toEqual(["91000 estratto-conto estratto-conto 2027-04-05"]);
    const marta = await entra(browser, MARTA, `/casa/${casaN(1)}`);
    await expect(marta.getByRole("heading", { name: "Aprile è pagato" })).toBeVisible();
    await expect(marta.getByRole("main")).toContainText("visto l'estratto conto, accredito del 5 aprile");
    await expect(marta.getByRole("main")).toContainText("Se non ti risulta, chiama ƎE.");
    await guarda(marta, "p7-7f-marta-estratto");
    for (const p of [sara, marta]) await p.context().close();
  });

  // Il browser non manda un modulo con una data a metà; se il campo è nascosto non può nemmeno dire perché, e «Registra» sembra rotto.
  test("una data lasciata a metà nella scelta di prima non resta, e «Registra» funziona", async ({ browser }) => {
    const sara = await banco(browser);
    const [arrivato, accreditato] = [sara.getByLabel("Giorno in cui sono arrivati (facoltativo)"), sara.getByLabel("Giorno dell'accredito")];
    const aMeta = (campo: typeof arrivato) => campo.evaluate((c) => (c as HTMLInputElement).validity.badInput);
    await apri(sara, casaN(1));
    await tutto(sara).check();
    // Nei due versi: dal giorno detto all'estratto conto, e al contrario.
    for (const [prima, campo, poi] of [[estratto(sara), accreditato, detto(sara)], [detto(sara), arrivato, estratto(sara)]] as const) {
      await prima.check();
      await campo.focus();
      await sara.keyboard.type("0203");
      expect(await aMeta(campo)).toBe(true);
      await poi.check();
      expect(await aMeta(campo)).toBe(false);
    }
    await accreditato.fill("2027-04-05");
    await registra(sara).click();
    await expect(conferma(sara)).toBeVisible();
    expect(await diOggi()).toEqual(["91000 estratto-conto estratto-conto 2027-04-05"]);
    await sara.context().close();
  });

  test("cade la rete dopo l'invio: quando torna, Connetto controlla da solo e ne trova uno", async ({ browser }) => {
    const sara = await banco(browser);
    await apri(sara);
    await tutto(sara).check();
    await detto(sara).check();
    await sara.getByRole("radio", { name: "Di persona" }).check();
    await altri(sara).check();
    let ceLa = false;
    let invii = 0;
    await sara.route("**/arrivo*", async (strada) => {
      if (strada.request().method() === "POST") {
        invii += 1;
        if (!ceLa) await strada.fetch();
      }
      await (ceLa ? strada.continue() : strada.abort("internetdisconnected"));
    });
    await registra(sara).dblclick();
    await expect(sara.getByText("Controllo se è registrato…")).toBeVisible();
    await expect.poll(async () => (await diOggi()).length).toBe(1);
    ceLa = true;
    await expect(conferma(sara)).toBeVisible({ timeout: 20_000 });
    expect(invii).toBe(1);
    expect(await diOggi()).toEqual(["9500 detto banco"]);
    await sara.context().close();
  });

  test("senza JavaScript: decide il server, il perché torna scritto con ciò che Sara ha scelto, e poi registra", async ({ browser }) => {
    const con = await banco(browser, TELEFONO);
    const senza = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await con.context().storageState() })).newPage();
    await senza.goto(LA_SCHEDA);
    await senza.getByRole("link", { name: "Soldi arrivati a Marta Ferri" }).click();
    await expect(senza.getByRole("radio", { checked: true })).toHaveCount(0);
    // Con due mesi da spuntare la somma qui non si aggiorna: non si scrive una cifra che può non essere quella che si registra.
    await expect(senza.getByRole("checkbox")).not.toHaveCount(1);
    await expect(senza.getByText("È arrivato tutto", { exact: true })).toBeVisible();
    await registra(senza).click();
    await expect(perche(senza)).toBeVisible();
    expect(await diOggi()).toEqual([]);
    // Senza dire quanto non vale «tutto», anche se il resto c'è.
    await estratto(senza).check();
    await senza.getByLabel("Giorno dell'accredito").fill("2027-04-12");
    await registra(senza).click();
    await expect(perche(senza)).toHaveText("Scegli se è arrivato tutto o di meno.");
    expect(await diOggi()).toEqual([]);
    await tutto(senza).check();
    await senza.getByLabel("Giorno dell'accredito").fill("");
    // I campi della scelta si vedono anche così; quelli dell'altra no.
    await expect(senza.getByLabel("Giorno in cui sono arrivati (facoltativo)")).toBeHidden();
    await registra(senza).click();
    await expect(estratto(senza)).toBeChecked();
    await expect(tutto(senza)).toBeChecked();
    await expect(perche(senza)).toContainText("giorno");
    await senza.getByLabel("Giorno dell'accredito").fill("2027-04-12");
    await altri(senza).check();
    await registra(senza).click();
    await expect(conferma(senza)).toBeVisible();
    expect(await diOggi()).toEqual(["9500 estratto-conto estratto-conto 2027-04-12"]);
    for (const p of [con, senza]) await p.context().close();
  });

  // La pagina compare dov'era il pulsante che la apre: due o tre tocchi veloci non devono dire al posto di Sara come lo sa, né che sono altri soldi.
  test("due e tre tocchi veloci non scelgono niente, a ogni altezza e larghezza", async ({ browser }) => {
    const sara = await banco(browser);
    const segnati = () => sara.locator("main input:checked").evaluateAll((tutti) => tutti.map((c) => `${(c as HTMLInputElement).name}=${(c as HTMLInputElement).value}`));
    let provati = 0;
    for (const misure of [{ width: 360, height: 640 }, TELEFONO, { width: 768, height: 1024 }, COMPUTER]) {
      await sara.setViewportSize(misure);
      for (const scelto of ["Ho visto l'estratto conto", "Me l'ha detto", "È arrivato tutto", "Sono altri soldi"]) {
        await sara.goto(LA_SCHEDA);
        await expect(sara.getByRole("link", { name: "Soldi arrivati a Marta Ferri" })).toBeVisible();
        const presi = await sara.evaluate(async (testo) => {
          const aspetta = (ms: number) => new Promise((fatto) => setTimeout(fatto, ms));
          [...document.querySelectorAll("a")].find((a) => a.textContent.startsWith("Soldi arrivati a"))?.click();
          const cerca = () => [...document.querySelectorAll("main label")].find((l) => l.textContent.startsWith(testo));
          while (!cerca()) await aspetta(5);
          cerca()?.scrollIntoView({ block: "center" });
          let presi = 0;
          for (const attesa of [40, 400, 500]) {
            await aspetta(attesa);
            const { left, top, height } = (cerca() as HTMLElement).getBoundingClientRect();
            const li = document.elementFromPoint(left + 20, top + height / 2) as HTMLElement | null;
            if (li && cerca()?.contains(li)) presi += 1;
            li?.click();
          }
          return presi;
        }, scelto);
        // I tocchi sono caduti davvero sulla scelta: se no la prova sarebbe verde senza guardare niente.
        expect(presi, `${scelto} a ${String(misure.width)}`).toBe(3);
        expect(await segnati(), `${scelto} a ${String(misure.width)}`).toEqual([`mesi=${APRILE}/9500`]);
        provati += 1;
      }
      await nonEsceDiLato(sara);
    }
    expect(provati).toBe(16);
    // La domanda cambia anche dopo, a pagina ferma da un pezzo: con il giorno dell'accredito entrano i soldi di marzo. Una risposta data in
    // quel momento è per la domanda di prima: non vale.
    await ascolta(sara);
    await estratto(sara).click();
    const domanda = sara.getByRole("group", { name: "Questi soldi sono già scritti?" });
    await expect(domanda.getByRole("listitem")).toHaveCount(1);
    await sara.getByLabel("Giorno dell'accredito").fill("2027-03-08");
    await altri(sara).click();
    await expect(domanda.getByRole("listitem")).toHaveCount(2);
    await expect(altri(sara)).not.toBeChecked();
    // Chi la legge e risponde va avanti come sempre.
    await ascolta(sara);
    await altri(sara).click();
    await expect(altri(sara)).toBeChecked();
    await estratto(sara).click();
    await expect(estratto(sara)).toBeChecked();
    expect(await diOggi()).toEqual([]);
    await sara.context().close();
  });

  // Per ultima: la società resta senza chi la rappresenta.
  test("una società: chi la rappresenta l'ha detto; se nessuno la rappresenta resta solo l'estratto conto", async ({ browser }) => {
    const sara = await banco(browser);
    await apri(sara, casaN(3), "Glicini Immobiliare S.r.l.");
    await expect(sara.getByRole("radio", { name: "Me l'ha detto Marta Ferri, che rappresenta Glicini Immobiliare S.r.l." })).not.toBeChecked();
    await guarda(sara, "p7-7f-societa");
    await sara.setViewportSize(COMPUTER);
    const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
    // Con la pagina aperta comincia a rappresentarla un altro: non si registra, e chi l'ha detto si sceglie di nuovo.
    await aMano(`update rappresentante set al = '2027-04-01' where societa_id = '${GLICINI}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) select '${GLICINI}', '${idDi("coproprietario")}', agenzia_id, '2027-04-02', 'visura-camerale', '2027-04-02' from societa where id = '${GLICINI}'`);
    await tutto(sara).check();
    await detto(sara).check();
    await sara.getByRole("radio", { name: "Al telefono" }).check();
    await registra(sara).click();
    await expect(sara.getByRole("radio", { name: "Me l'ha detto Paolo Gentile, che rappresenta Glicini Immobiliare S.r.l." })).not.toBeChecked();
    await expect(tutto(sara)).toBeChecked();
    await ascolta(sara);
    // E poi più nessuno: legge perché.
    await aMano(`update rappresentante set al = '2027-04-02' where societa_id = '${GLICINI}'`);
    await detto(sara).check();
    await sara.getByRole("radio", { name: "Al telefono" }).check();
    await registra(sara).click();
    await expect(sara.getByRole("alert").first()).toContainText("Oggi nessuno rappresenta Glicini Immobiliare S.r.l., e nessuno può averlo detto. Non è registrato niente: serve l'estratto conto.");
    await expect(detto(sara)).toHaveCount(0);
    await expect(estratto(sara)).not.toBeChecked();
    await guarda(sara, "p7-7f-senza-rappresentante");
    await sara.setViewportSize(COMPUTER);
    await estratto(sara).check();
    await sara.getByLabel("Giorno dell'accredito").fill("2027-04-06");
    await registra(sara).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Registrato: soldi arrivati a Glicini Immobiliare S.r.l." })).toBeVisible();
    const [suo] = (await prova.pool.query<{ r: string | null }>("select rappresentante_id::text as r from arrivo where locazione_id = $1", [locazioneN(3)])).rows;
    expect(suo).toEqual({ r: null });
    await sara.context().close();
  });
});
