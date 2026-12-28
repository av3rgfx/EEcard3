import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { request as chiedi } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn, creaCasa } from "../tests/incassi.ts";
import { accendiAllOra, chiediIlCodice, clienteEntra, dopoAverGuardato, guarda, saraEntra, schermata, TELEFONO, ultimoCodice, ultimoMessaggio } from "./aiuto.ts";

// «La contabile di Luca» (pezzo 7, sessione 7h; docs/storie-di-prova.md, «Pezzo 7», storia 2): Luca manda il PDF della banca, se vuole, e
// Marta lo guarda accanto a «Ricevuto». Mercoledì 3 marzo 2027 dalle 10, in un database suo che alla fine sparisce; ogni prova riparte da
// marzo da pagare e senza contabili. Le stesse cose senza browser sono in tests/contabile-di-chi-abita.test.ts. Solo dati inventati.
const APP = "http://localhost:3134";
const [MARZO, MARTA, LUCA, ANNA, PAOLO] = ["2027-03-01", "marta.ferri@esempio.it", "luca.benassi@esempio.it", "anna.galli@esempio.it", "paolo.gentile@esempio.it"] as const;
const LA_CASA = `/casa/${ID_TIGLI}`;
const ID_MARTA = idDi("proprietario");
const DOPO_GLI_8_SECONDI = { timeout: 12_000 };
// Chi legge ci mette un momento: prima i pulsanti appena comparsi non ascoltano.
const IL_TEMPO_DI_LEGGERE = 900;

test.use({ baseURL: APP });
test.describe.configure({ timeout: 90_000 });
test.describe("la contabile di Luca", () => {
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
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    spegni = await accendiAllOra("2027-03-03T10:00:00+01:00", 3134);
  });
  test.beforeEach(() =>
    prova.pool.query(`begin; set local session_replication_role = replica; truncate risposta_alla_contabile, mese_della_contabile, contabile_di_chi_abita, arrivo, parte_dell_incasso cascade;
      delete from limite_di_accesso; delete from limite_richieste; commit`),
  );
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const contabili = async () => (await prova.pool.query<{ risposta: string | null }>("select r.risposta from contabile_di_chi_abita b left join risposta_alla_contabile r on r.contabile_id = b.id order by b.inviata_il")).rows.map((r) => r.risposta);
  const arrivi = async () => (await prova.pool.query<{ importo: number }>("select importo::int as importo from arrivo order by registrato_il")).rows.map((r) => r.importo);
  const entra = async (browser: Browser, chi: string, indirizzo = LA_CASA, javaScriptEnabled = true) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled });
    const pagina = await contesto.newPage();
    await clienteEntra(pagina, chi);
    await pagina.waitForURL(/\/casa(\/|$)/);
    await pagina.goto(indirizzo);
    return pagina;
  };
  const scegliIlFile = (pagina: Page, buffer: Buffer, name = "bonifico marzo.pdf") => pagina.locator("input[type=file]").setInputFiles({ name, mimeType: "application/pdf", buffer });
  const invia = (pagina: Page) => pagina.getByRole("button", { name: /^(Invia|Sostituisci)/ });
  const ricevuto = (pagina: Page) => pagina.getByRole("button", { name: "Ricevuto", exact: true });
  // Luca la manda, dalla sua casa. Resta sulla pagina che dice com'è andata.
  const manda = async (pagina: Page, testo = "Bonifico di prova di 1.275,00 EUR per marzo, a Marta Ferri") => {
    await pagina.goto(LA_CASA);
    await pagina.getByRole("link", { name: "Carica la contabile" }).click();
    await scegliIlFile(pagina, unPdf({ testo }));
    await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await invia(pagina).click();
    await expect(pagina.getByText("Contabile inviata a Marta Ferri.")).toBeVisible();
  };
  const apre = async (pagina: Page, indirizzo: string) => (await pagina.request.get(indirizzo)).status();

  test("la guarda e la manda; Anna e Paolo leggono che c'è, Marta la apre e preme «Ricevuto»; in «Ricevute» resta con i soldi", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    await guarda(luca, "p7-7h-casa-di-luca");
    await luca.getByRole("link", { name: "Carica la contabile" }).click();
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Contabile del bonifico");
    await expect(luca.getByRole("radio", { name: /^marzo · 1\.275,00/ })).toBeChecked();
    await guarda(luca, "p7-7h-carica");
    const partiti: string[] = [];
    luca.on("request", (r) => {
      if (r.method() === "POST") partiti.push(r.url());
    });
    await scegliIlFile(luca, unPdf());
    await expect(luca.getByRole("link", { name: "Guarda il file" })).toHaveAttribute("href", /^blob:/);
    await expect(luca.getByText("bonifico marzo.pdf")).toBeVisible();
    await guarda(luca, "p7-7h-scelta");
    // Scegliere non manda niente: parte solo con il pulsante, e una volta sola anche con due tocchi.
    expect(partiti).toEqual([]);
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await invia(luca).dblclick();
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Contabile di marzo");
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible();
    await guarda(luca, "p7-7h-inviata");
    expect(partiti.filter((u) => u.includes("/contabile/file"))).toHaveLength(1);
    // Il nome del file non è partito.
    expect(partiti.join()).not.toContain("marzo.pdf");
    expect(await contabili()).toEqual([null]);
    // Ricaricare la pagina dice la stessa cosa, e non ne manda un'altra.
    await luca.reload();
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible();
    expect(await contabili()).toEqual([null]);
    await luca.getByRole("link", { name: "Torna alla casa" }).click();
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Marzo: contabile inviata a Marta Ferri");
    await guarda(luca, "p7-7h-casa-di-luca-inviata");
    const suo = (await luca.getByRole("link", { name: "Vedi la contabile" }).getAttribute("href")) ?? "";
    expect(await apre(luca, suo)).toBe(200);

    const posta = await browser.newPage({ baseURL: APP });
    const messaggio = await ultimoMessaggio(posta, MARTA, "contabile-da-confermare");
    expect(messaggio).toContain("Via dei Tigli 14");
    expect(messaggio).not.toMatch(/\d,\d\d|IBAN|Luca/);
    await posta.close();

    for (const [chi, nome] of [[ANNA, "anna"], [PAOLO, "paolo"]] as const) {
      const altri = await entra(browser, chi);
      await expect(altri.getByRole("main")).toContainText("Luca Benassi ha mandato la contabile di marzo.");
      await expect(altri.getByRole("link", { name: /Vedi la contabile/ })).toHaveCount(0);
      expect(await altri.content()).not.toContain(suo.split("/")[2] ?? "manca");
      expect(await apre(altri, suo)).toBe(404);
      await guarda(altri, `p7-7h-casa-di-${nome}`);
      await altri.context().close();
    }

    const marta = await entra(browser, MARTA);
    await expect(marta.getByRole("main")).toContainText("dice che il bonifico è partito, non che è arrivato.");
    await guarda(marta, "p7-7h-casa-di-marta");
    const file = await marta.request.get(suo);
    expect(file.headers()).toMatchObject({ "cache-control": "no-store", "content-type": "application/pdf" });
    expect((await file.body()).subarray(0, 5).toString()).toBe("%PDF-");
    await ricevuto(marta).click();
    await expect(marta.getByRole("status").filter({ hasText: "Hai confermato 1.275,00 € per marzo, il 3 marzo." })).toBeVisible(DOPO_GLI_8_SECONDI);
    expect(await contabili()).toEqual(["arrivato"]);
    expect(await arrivi()).toEqual([127_500]);
    await marta.context().close();

    await luca.goto("/ricevute");
    await expect(luca.getByRole("main")).toContainText("Marta Ferri ha confermato 1.275,00 € il 3 marzo.");
    await expect(luca.getByRole("main")).toContainText("Se ti serve una ricevuta firmata, chiedila a Marta Ferri.");
    await expect(luca.getByRole("link", { name: /Vedi la tua contabile/ })).toHaveAttribute("href", suo);
    await guarda(luca, "p7-7h-ricevute");
    await luca.context().close();
  });

  test("la sostituisce: Marta vede solo la nuova", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    await manda(luca, "La prima: bonifico di 1.275,00 EUR a Marta Ferri");
    await luca.getByRole("link", { name: "Torna alla casa" }).click();
    const prima = (await luca.getByRole("link", { name: "Vedi la contabile" }).getAttribute("href")) ?? "";
    await luca.getByRole("link", { name: "Sostituisci" }).click();
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Sostituisci la contabile di marzo");
    await guarda(luca, "p7-7h-sostituisci");
    await scegliIlFile(luca, unPdf({ testo: "Quella giusta: bonifico di 1.275,00 EUR a Marta Ferri" }));
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await luca.getByRole("button", { name: "Sostituisci la contabile" }).click();
    await expect(luca.getByText("Contabile sostituita. Quella di prima la apri solo tu, e ƎE.")).toBeVisible();
    const marta = await entra(browser, MARTA);
    const nuova = (await marta.getByRole("link", { name: "Vedi la contabile" }).getAttribute("href")) ?? "";
    expect(nuova).not.toBe(prima);
    expect([await apre(marta, prima), await apre(marta, nuova), await apre(luca, prima)]).toEqual([404, 200, 200]);
    await marta.context().close();
    await luca.context().close();
  });

  // Difetto trovato dai lettori della 7m: la contabile di prima, sostituita davvero, non si può più sostituire; mentre si chiede se quella nuova
  // è arrivata si leggeva «Questa contabile non si può sostituire».
  test("la sostituisce, e la risposta si perde: mentre controlla non dice il contrario di ciò che è successo", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    await manda(luca, "La prima: bonifico di 1.275,00 EUR a Marta Ferri");
    await luca.getByRole("link", { name: "Torna alla casa" }).click();
    await luca.getByRole("link", { name: "Sostituisci" }).click();
    await scegliIlFile(luca, unPdf({ testo: "Quella giusta: bonifico di 1.275,00 EUR a Marta Ferri" }));
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    // La prima risposta si perde; la seconda, che dice com'è andata, ci mette tre secondi.
    let giro = 0;
    await luca.route("**/contabile/file?**", async (r) => {
      giro += 1;
      const risposta = await r.fetch();
      if (giro === 1) return r.abort("connectionreset");
      await luca.waitForTimeout(3_000);
      return r.fulfill({ response: risposta });
    });
    const letto = await luca.evaluateHandle(() => {
      const tutto: string[] = [];
      new MutationObserver(() => tutto.push(document.querySelector("main")?.textContent ?? "")).observe(document.body, { childList: true, subtree: true, characterData: true });
      return tutto;
    });
    await luca.getByRole("button", { name: "Sostituisci la contabile" }).click();
    await expect(luca.getByText("Controllo se la contabile è arrivata…")).toBeVisible();
    await expect(luca.getByText("Contabile sostituita. Quella di prima la apri solo tu, e ƎE.")).toBeVisible({ timeout: 20_000 });
    const frasi = (await letto.jsonValue()).join("\n");
    expect(giro).toBe(2);
    expect(frasi).toContain("Controllo se la contabile è arrivata…");
    expect(frasi).not.toMatch(/non si può sostituire|non c'è nessun canone/);
    expect(await contabili()).toEqual([null, null]);
    await luca.context().close();
  });

  test("un file che non va dice perché, e niente parte; se la rete cade a metà si preme di nuovo, e se ne salva una", async ({ browser }) => {
    const luca = await entra(browser, LUCA, `${LA_CASA}/contabile`);
    const partiti: string[] = [];
    luca.on("request", (r) => {
      if (r.method() === "POST") partiti.push(r.url());
    });
    const rifiuto = luca.getByRole("alert");
    // Questi li ferma già la pagina.
    for (const [file, perche] of [
      // Il nome dice PDF, ma dentro c'è un'immagine rovinata: si guarda che cos'è, non come si chiama.
      [Buffer.from("\u0089PNG una foto con il nome di un PDF", "latin1"), /^Questa foto non si apre/],
      [Buffer.alloc(0), /^Questo file non va bene. Serve il PDF della banca/],
      [unPdf({ peso: 20 * 1024 * 1024 + 1 }), /20.MB/],
    ] as const) {
      await scegliIlFile(luca, file);
      await expect(rifiuto).toHaveText(perche);
      await expect(invia(luca)).toHaveCount(0);
    }
    await guarda(luca, "p7-7h-rifiutata");
    expect(partiti).toEqual([]);
    // Questi li apre il server. Se qui non si aprono non c'è niente da controllare, e non si dice che li vedrà qualcuno.
    for (const [file, perche] of [
      [unPdf({ pagine: 21 }), /troppo lungo: al massimo 20 pagine/],
      [unPdf({ protetto: true }), /non si apre/],
      [unPdf().subarray(0, 400), /non si apre/],
    ] as const) {
      await scegliIlFile(luca, file);
      await expect(luca.getByText("Controlliamo che ci sia l'importo…")).toHaveCount(0, { timeout: 20_000 });
      await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      await expect(luca.locator("#cifra-avviso")).toHaveCount(0);
      await invia(luca).click();
      await expect(rifiuto).toHaveText(perche);
    }
    expect(await contabili()).toEqual([]);

    // La rete cade: il file resta scelto, e con lo stesso numero non se ne salvano due. Pesa quanto si può: nessun altro massimo lo ferma.
    await scegliIlFile(luca, unPdf({ pagine: 20, peso: 20 * 1024 * 1024 }));
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await luca.route("**/contabile/file?**", (r) => r.abort("connectionfailed"), { times: 1 });
    await invia(luca).click();
    await expect(rifiuto).toHaveText("La contabile non è arrivata: la rete si è interrotta, o qui va troppo piano. Il file è ancora qui: premi di nuovo dove prende meglio.", { timeout: 20_000 });
    await guarda(luca, "p7-7h-rete-caduta");
    // Poi il file arriva e si perde la risposta: la pagina lo scopre da sé.
    await luca.route("**/contabile/file?**", async (r) => {
      await r.fetch();
      await r.abort("connectionreset");
    }, { times: 1 });
    await invia(luca).click();
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible({ timeout: 20_000 });
    expect(await contabili()).toEqual([null]);
    await luca.context().close();
  });

  test("marzo è pagato mentre Luca ha il file davanti: la pagina lo dice, e non passa da sola ad aprile", async ({ browser }) => {
    const luca = await entra(browser, LUCA, `${LA_CASA}/contabile`);
    await luca.getByRole("radio", { name: /^marzo e aprile/ }).check();
    await scegliIlFile(luca, unPdf({ testo: "Bonifico di prova di 2.550,00 EUR per marzo e aprile, a Marta Ferri" }));
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-03T08:42:00Z" });
    await invia(luca).click();
    await expect(luca.getByRole("alert")).toHaveText(/^La contabile non è partita: per marzo Marta Ferri ha già confermato 1\.275,00\s€ .*\. Per aprile la puoi ancora mandare: scegli il canone e premi di nuovo\.$/);
    // Il file è ancora qui, e per quale canone lo deve dire lui.
    await expect(luca.getByText("bonifico marzo.pdf")).toBeVisible();
    await expect(luca.getByRole("radio", { checked: true })).toHaveCount(0);
    await guarda(luca, "p7-7m-marzo-e-pagato");
    await expect(invia(luca)).toBeDisabled();
    await expect(luca.getByText("Scegli per quale canone è il bonifico.")).toBeVisible();
    expect(await contabili()).toEqual([]);
    await luca.getByRole("radio", { name: /^aprile · 1\.275,00/ }).check();
    // Nel documento c'è la cifra dei due mesi: per aprile da solo si chiede, e decide lui.
    await expect(luca.getByRole("status").filter({ hasText: "Non troviamo l'importo dell'affitto di aprile" })).toBeVisible();
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await luca.getByRole("button", { name: "Carica comunque" }).click();
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Contabile di aprile");
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible();
    expect(await contabili()).toEqual([null]);
    await luca.context().close();
  });

  test("due schede con due file, e la risposta della seconda si perde: non dice «inviata» di quella dell'altra", async ({ browser }) => {
    const luca = await entra(browser, LUCA, `${LA_CASA}/contabile`);
    const altra = await luca.context().newPage();
    await altra.goto(luca.url());
    await scegliIlFile(luca, unPdf({ testo: "Bonifico di prova di 1.275,00 EUR, il primo" }));
    await scegliIlFile(altra, unPdf({ testo: "Bonifico di prova di 1.275,00 EUR, il secondo" }));
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await invia(luca).click();
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible();
    const siPerde = (pagina: Page, times = 1) => pagina.route("**/contabile/file?**", async (r) => {
      await r.fetch();
      await r.abort("connectionreset");
    }, { times });
    await siPerde(altra);
    await invia(altra).click();
    await expect(altra.getByRole("alert")).toHaveText(/^Questa contabile non è partita: la contabile di marzo c'è già, mandata da un'altra pagina\./, { timeout: 20_000 });
    await expect(altra.getByText("Contabile inviata a Marta Ferri.")).toHaveCount(0);
    await expect(altra.getByRole("alert")).toBeFocused();
    expect(await contabili()).toEqual([null]);

    // Se si perde anche la seconda risposta non si indovina: si dice di guardarla.
    await altra.goto(`${LA_CASA}/contabile`);
    await prova.pool.query("begin; set local session_replication_role = replica; truncate mese_della_contabile, contabile_di_chi_abita cascade; commit");
    await altra.reload();
    await scegliIlFile(altra, unPdf({ testo: "Bonifico di prova di 1.275,00 EUR, il terzo" }));
    await altra.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await siPerde(altra, 2);
    await invia(altra).click();
    await expect(altra.getByRole("alert")).toHaveText("C'è una contabile di marzo già inviata, ma non sappiamo se è quella che hai scelto adesso. Guardala: se non è quella, dalla casa la puoi sostituire.", { timeout: 20_000 });
    await expect(altra.getByRole("link", { name: "Vedi la contabile" })).toBeVisible();
    expect(await contabili()).toEqual([null]);
    await luca.context().close();
  });

  test("Marta aveva già confermato una parte: «È quello che ho già confermato» chiude la contabile, e non aggiunge soldi", async ({ browser }) => {
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 118_000]], il: "2027-03-02T08:42:00Z" });
    const luca = await entra(browser, LUCA);
    await manda(luca);
    const marta = await entra(browser, MARTA);
    const domanda = marta.getByRole("group", { name: "Sono gli stessi soldi?" });
    await expect(domanda).toContainText("Hai già confermato 1.180,00 € per marzo, il 2 marzo.");
    await guarda(marta, "p7-7h-sono-gli-stessi");
    // «Sono arrivati altri soldi» lascia il posto a «Ricevuto»: due tocchi, o tre, non confermano niente da soli.
    await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await domanda.getByRole("link", { name: "Sono arrivati altri soldi" }).click({ clickCount: 3, delay: 120 });
    await marta.waitForTimeout(9_000);
    expect(await arrivi()).toEqual([118_000]);
    expect(await contabili()).toEqual([null]);

    await marta.goto(LA_CASA);
    await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await domanda.getByRole("button", { name: "È quello che ho già confermato" }).click();
    await expect(marta.getByRole("main").getByRole("button", { name: "Annulla" })).toBeFocused();
    await expect(marta.getByRole("heading", { name: "Luca Benassi ha mandato una contabile il 3 marzo" })).toBeVisible();
    await guarda(marta, "p7-7h-gia-confermato-annulla");
    await expect.poll(contabili, DOPO_GLI_8_SECONDI).toEqual(["gia-confermato"]);
    await expect(domanda).toHaveCount(0);
    await expect(marta.getByRole("status").filter({ hasText: /contabile/i })).toBeVisible();
    await guarda(marta, "p7-7h-gia-confermato");
    expect(await arrivi()).toEqual([118_000]);
    await luca.goto(LA_CASA);
    await expect(luca.getByRole("main")).toContainText("Marta Ferri ha risposto che sono soldi già confermati.");
    await guarda(luca, "p7-7h-gia-confermato-luca");
    await luca.context().close();
    await marta.context().close();
  });

  // «Sono arrivati altri soldi» sparisce, e al suo posto possono comparire «Ricevuto» o «Vedi la contabile»: chi tocca tre volte, in qualunque
  // punto del pulsante e a qualunque larghezza, non conferma niente. Ciò che parte davvero mostra «Parte tra pochi secondi».
  test("tre tocchi veloci su «Sono arrivati altri soldi», a varie altezze e larghezze: non confermano niente da soli", async ({ browser }) => {
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 60_000]], il: "2027-03-02T08:42:00Z" });
    const luca = await entra(browser, LUCA);
    await manda(luca);
    await luca.context().close();
    const marta = await entra(browser, MARTA);
    const sotto = new Set<string>();
    for (const [width, height] of [[320, 568], [390, 844], [768, 1024], [1280, 800]] as const)
      for (const [punto, attesa] of [[0.08, 450], [0.5, 150], [0.92, 450]] as const) {
        await marta.setViewportSize({ width, height });
        await marta.goto(LA_CASA);
        await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
        // I tocchi partono dalla pagina, con il suo orologio.
        const toccati = await marta.evaluate(
          async ({ punto, attesa }) => {
            const primo = [...document.querySelectorAll("main a")].find((a) => a.textContent === "Sono arrivati altri soldi");
            primo?.scrollIntoView({ block: "center" });
            const { x = 0, y = 0, width = 0, height = 0 } = primo?.getBoundingClientRect() ?? {};
            const dove = { clientX: x + width / 2, clientY: y + height * punto };
            const nomi: string[] = [];
            for (let volta = 0; volta < 3; volta += 1) {
              if (volta > 0) await new Promise((fatto) => setTimeout(fatto, attesa));
              const li = document.elementFromPoint(dove.clientX, dove.clientY);
              nomi.push(li?.closest("button, a")?.textContent ?? "");
              li?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...dove }));
            }
            return nomi;
          },
          { punto, attesa },
        );
        const come = `${String(width)}×${String(height)}, a ${String(punto)} del pulsante`;
        expect(toccati[0], come).toBe("Sono arrivati altri soldi");
        for (const nome of toccati.slice(1)) sotto.add(nome);
        await expect(ricevuto(marta), come).toBeVisible();
        await expect(marta.getByText("Parte tra pochi secondi"), come).toHaveCount(0);
        for (const altra of marta.context().pages().filter((x) => x !== marta)) await altra.close();
      }
    // In quei punti c'è davvero «Ricevuto»: se no la prova sarebbe verde senza guardare niente.
    expect([...sotto]).toContain("Ricevuto");
    expect(await arrivi()).toEqual([60_000]);
    expect(await contabili()).toEqual([null]);
    await marta.context().close();
  });

  test("due contabili: di quale sono i soldi lo dice Marta, e l'altra resta da confermare", async ({ browser }) => {
    for (const chi of [LUCA, ANNA]) {
      const pagina = await entra(browser, chi);
      await manda(pagina, `Bonifico di 1.275,00 EUR da ${chi}`);
      await pagina.context().close();
    }
    const marta = await entra(browser, MARTA);
    await expect(marta.getByRole("link", { name: /^Vedi la contabile di (Luca Benassi|Anna Galli)$/ })).toHaveCount(2);
    await guarda(marta, "p7-7h-due-contabili");
    await marta.getByRole("link", { name: "È arrivato di meno" }).click();
    await marta.getByRole("textbox", { name: "Quanto è arrivato sul conto?" }).fill("637,50");
    await dopoAverGuardato(marta);
    await marta.getByRole("radio", { name: "Luca Benassi, contabile inviata il 3 marzo" }).check();
    await guarda(marta, "p7-7h-di-chi-sono");
    // Dalla tastiera. Un secondo Invio, appena c'è «Annulla», non lo preme; dopo averlo guardato sì, e non si registra niente: la cifra e la scelta restano.
    await marta.getByRole("textbox", { name: "Quanto è arrivato sul conto?" }).focus();
    await marta.keyboard.press("Enter");
    const annulla = marta.getByRole("main").getByRole("button", { name: "Annulla" });
    await expect(annulla).toBeFocused();
    await marta.keyboard.press("Enter");
    await expect(annulla).toBeFocused();
    await dopoAverGuardato(marta);
    await marta.keyboard.press("Enter");
    await expect(annulla).toHaveCount(0);
    await marta.waitForTimeout(8_500);
    expect(await arrivi()).toEqual([]);
    await expect(marta.getByRole("radio", { name: "Luca Benassi, contabile inviata il 3 marzo" })).toBeChecked();
    await marta.getByRole("textbox", { name: "Quanto è arrivato sul conto?" }).press("Enter");
    await expect.poll(arrivi, DOPO_GLI_8_SECONDI).toEqual([63_750]);
    await expect.poll(async () => (await contabili()).toSorted()).toEqual(["di-meno", null]);
    await expect(marta.getByRole("heading", { level: 1 })).toHaveText("Marzo: Anna Galli ti ha mandato la contabile");
    await expect(marta.getByRole("group", { name: "Sono gli stessi soldi?" })).toHaveCount(0);
    await schermata(marta, "p7-7h-resta-anna");
    // Quei soldi li ha già dati a Luca: la domanda lo dice, prima di qualunque risposta.
    await ricevuto(marta).click();
    await expect(marta.getByRole("group", { name: "Questi sono altri soldi?" })).toContainText("Erano della contabile di Luca Benassi.");
    await marta.context().close();
  });

  test("una contabile sola, ma in casa sono in due: se è arrivato il bonifico di Anna, quella di Luca resta da confermare", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    await manda(luca);
    const marta = await entra(browser, MARTA);
    await marta.getByRole("link", { name: "È arrivato di meno" }).click();
    await marta.getByRole("textbox", { name: "Quanto è arrivato sul conto?" }).fill("637,50");
    // Prima di dirlo non si conferma.
    await expect(marta.getByText("Scegli di chi sono i soldi arrivati.")).toBeVisible();
    await expect(marta.getByRole("radio")).toHaveCount(2);
    await dopoAverGuardato(marta);
    await marta.getByRole("radio", { name: "Di un altro, o non lo so" }).check();
    await guarda(marta, "p7-7h-una-sola-di-chi-sono");
    await marta.getByRole("button", { name: "Conferma 637,50\u00a0€" }).click();
    await expect.poll(arrivi, DOPO_GLI_8_SECONDI).toEqual([63_750]);
    expect(await contabili()).toEqual([null]);
    await expect(marta.getByRole("main")).not.toContainText("Erano della contabile");
    await luca.goto(LA_CASA);
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Marzo: manca ancora una parte");
    await expect(luca.getByRole("main")).not.toContainText("ha confermato una parte dei soldi");
    await guarda(luca, "p7-7h-casa-di-luca-una-parte");
    await marta.context().close();
    await luca.context().close();
  });

  test("senza JavaScript: Luca legge che può farne a meno, e Marta risponde lo stesso", async ({ browser }) => {
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 118_000]], il: "2027-03-02T08:42:00Z" });
    const luca = await entra(browser, LUCA);
    await manda(luca);
    await luca.context().close();
    const senza = await entra(browser, ANNA, `${LA_CASA}/contabile`, false);
    // Il browser della prova non mostra «noscript»: si guarda la pagina com'è arrivata.
    expect(await (await senza.request.get(`${LA_CASA}/contabile`)).text()).toContain("Puoi farne a meno: il canone si conferma lo stesso quando i soldi arrivano sul conto.");
    await senza.context().close();
    const marta = await entra(browser, MARTA, LA_CASA, false);
    await marta.getByRole("button", { name: "È quello che ho già confermato" }).click();
    await expect(marta.getByRole("main")).toContainText("Contabile chiusa: sono i 1.180,00\u00a0€ già confermati il 2 marzo, e non se ne sono aggiunti altri.");
    expect(await contabili()).toEqual(["gia-confermato"]);
    expect(await arrivi()).toEqual([118_000]);
    await marta.context().close();
  });

  // La risposta «Sono arrivati altri soldi» sta nell'indirizzo: se si perde, la stessa domanda torna sempre e non si conferma più niente.
  for (const quanto of ["tutto", "di meno"] as const) {
    test(`senza JavaScript, sono altri soldi: Marta lo dice una volta e conferma ${quanto}`, async ({ browser }) => {
      await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 118_000]], il: "2027-03-02T08:42:00Z" });
      const luca = await entra(browser, LUCA);
      await manda(luca);
      await luca.context().close();
      const marta = await entra(browser, MARTA, LA_CASA, false);
      const domanda = marta.getByRole("group", { name: "Sono gli stessi soldi?" });
      await domanda.getByRole("link", { name: "Sono arrivati altri soldi" }).click();
      if (quanto === "tutto") {
        await ricevuto(marta).click();
      } else {
        await marta.getByRole("link", { name: "È arrivato di meno" }).click();
        // «Annulla» torna all'inizio, con la domanda: chi ha toccato la risposta sbagliata la può cambiare.
        await marta.getByRole("link", { name: "Annulla" }).click();
        await domanda.getByRole("link", { name: "Sono arrivati altri soldi" }).click();
        await marta.getByRole("link", { name: "È arrivato di meno" }).click();
        await marta.getByRole("textbox", { name: "Quanto è arrivato sul conto?" }).fill("50");
        await marta.getByRole("button", { name: "Continua" }).click();
      }
      await expect(domanda).toHaveCount(0);
      await expect(marta.getByRole("main")).toContainText("Hai già confermato 1.180,00\u00a0€ per marzo, il 2 marzo.");
      await marta.getByRole("button", { name: "Sì, sono altri soldi" }).click();
      await expect(marta.getByRole("main")).toContainText(quanto === "tutto" ? "Marzo è pagato" : "mancano 45,00\u00a0€");
      expect(await arrivi()).toEqual([118_000, quanto === "tutto" ? 9_500 : 5_000]);
      // In casa sono in due, e senza JavaScript non si chiede di chi sono: la contabile di Luca resta da confermare.
      expect(await contabili()).toEqual([quanto === "tutto" ? "arrivato" : null]);
      await marta.context().close();
    });
  }

  // Il secondo di due tocchi su una casa cade sulla pagina che si apre, dove può esserci «Ricevuto».
  test("due tocchi veloci su una casa in «Le mie case» non premono «Ricevuto»; aperta dal messaggio, il primo tocco conta subito", async ({ browser }) => {
    await creaCasa(prova.pool, 3, { dal: "2027-04-01", attivaDal: MARZO });
    const luca = await entra(browser, LUCA);
    await manda(luca);
    await luca.context().close();
    const marta = await entra(browser, MARTA, "/casa");
    await marta.getByRole("link", { name: /Contabile da confermare/ }).first().click();
    await ricevuto(marta).click();
    await expect(marta.getByText("Parte tra pochi secondi")).toHaveCount(0);
    await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await ricevuto(marta).click();
    await expect(marta.getByText("Parte tra pochi secondi")).toBeVisible();
    await marta.goto(LA_CASA);
    await ricevuto(marta).click();
    await expect(marta.getByText("Parte tra pochi secondi")).toBeVisible();
    expect(await arrivi()).toEqual([]);
    await marta.context().close();
  });

  test("il file cancellato o cambiato dopo averlo scelto: si dice che non si legge più, non che è caduta la rete; e si può riscegliere", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    const partiti: string[] = [];
    luca.on("request", (r) => {
      if (r.method() === "POST") partiti.push(r.url());
    });
    await luca.getByRole("link", { name: "Carica la contabile" }).click();
    const cartella = await mkdtemp(path.join(tmpdir(), "connetto-prova-"));
    const file = path.join(cartella, "bonifico.pdf");
    const scegli = async () => {
      await writeFile(file, unPdf());
      // Il clic su «Scegli un altro file» svuota il campo: qui lo fa la prova.
      await luca.locator("input[type=file]").setInputFiles([]);
      await luca.locator("input[type=file]").setInputFiles(file);
      await expect(luca.getByText("bonifico.pdf")).toBeVisible();
      await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    };
    for (const succede of [() => rm(file), () => writeFile(file, unPdf({ pagine: 3 }))]) {
      await scegli();
      await succede();
      await invia(luca).click();
      await expect(luca.getByRole("alert")).toHaveText("Questo file non si legge più. Sceglilo di nuovo.");
      await expect(luca.getByRole("alert")).toBeFocused();
      await expect(invia(luca)).toHaveCount(0);
    }
    await guarda(luca, "p7-7h-file-che-non-si-legge");
    expect(partiti).toEqual([]);
    expect(await contabili()).toEqual([]);
    await scegli();
    await invia(luca).click();
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible();
    await luca.context().close();
    await rm(cartella, { recursive: true });
  });

  test("chi preme e torna subito alla casa, mentre il file si rilegge, non manda niente", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    const partiti: string[] = [];
    luca.on("request", (r) => {
      if (r.method() === "POST") partiti.push(r.url());
    });
    await luca.getByRole("link", { name: "Carica la contabile" }).click();
    await scegliIlFile(luca, unPdf());
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    // Un disco lento: il file si rilegge quando lo dice la prova.
    await luca.evaluate(() => {
      Blob.prototype.arrayBuffer = async function (this: Blob) {
        await new Promise((poi) => {
          addEventListener("letto", poi, { once: true });
        });
        return new Response(this).arrayBuffer();
      };
    });
    // Due tocchi: il secondo non fa niente nemmeno adesso.
    await invia(luca).dblclick();
    await luca.goBack();
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText(/^Marzo/);
    await luca.evaluate(() => dispatchEvent(new Event("letto")));
    await luca.waitForTimeout(500);
    expect(partiti).toEqual([]);
    expect(await contabili()).toEqual([]);
    await luca.context().close();
  });

  // Dopo l'entrata si torna a un file, che non è una pagina dell'app: se non si ricarica, resta una pagina vuota.
  const chiudiLeSessioni = () => prova.pool.query("delete from sessione");
  const documenti = (pagina: Page) => {
    const aperti: string[] = [];
    pagina.on("response", (r) => {
      // Il visore di Chromium apre anche una pagina sua, e il file un'altra volta.
      if (r.request().resourceType() === "document" && r.headers()["content-type"] === "application/pdf") aperti.push(new URL(r.url()).pathname);
    });
    return aperti;
  };
  test("sessione scaduta, «Vedi la contabile»: dopo il codice Luca la apre; e dopo un'entrata normale «indietro» non riporta al codice", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    await manda(luca);
    await luca.goto(LA_CASA);
    const suo = (await luca.getByRole("link", { name: "Vedi la contabile" }).getAttribute("href")) ?? "";
    await chiudiLeSessioni();
    const [scheda] = await Promise.all([luca.waitForEvent("popup"), luca.getByRole("link", { name: "Vedi la contabile" }).click()]);
    const aperti = documenti(scheda);
    const conIlCodice = async (pagina: Page) => {
      await chiediIlCodice(pagina, LUCA);
      const posta = await browser.newPage({ baseURL: APP });
      const codice = await ultimoCodice(posta, LUCA);
      await posta.close();
      await pagina.getByLabel("Codice di 6 cifre").fill(codice);
      await pagina.getByRole("button", { name: "Entra" }).click();
    };
    await expect(scheda).toHaveURL(/\/entra\?torna=/);
    await conIlCodice(scheda);
    await expect.poll(() => aperti).toEqual([suo]);

    await chiudiLeSessioni();
    await luca.goto(LA_CASA);
    await conIlCodice(luca);
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Marzo: contabile inviata a Marta Ferri");
    await luca.goBack();
    await expect(luca).toHaveURL(new RegExp(`${LA_CASA}$`));
    await expect(luca.getByRole("heading", { level: 1 })).toHaveText("Marzo: contabile inviata a Marta Ferri");
    await luca.context().close();
  });

  test("sessione scaduta anche per Sara: dopo la passkey, o con «Più tardi», la contabile si apre", async ({ browser, page, context }) => {
    const luca = await entra(browser, LUCA);
    await manda(luca);
    await luca.context().close();
    const [c] = (await prova.pool.query<{ id: string }>("select id from contabile_di_chi_abita")).rows;
    const file = `/lavoro/contabili/${c?.id ?? ""}/contabile.pdf`;
    await saraEntra(page, context);
    await chiudiLeSessioni();
    await page.goto(file);
    const aperti = documenti(page);
    await expect(page).toHaveURL(/\/lavoro\/entra\?torna=/);
    await page.getByRole("button", { name: "Entra con la passkey" }).click();
    await expect.poll(() => aperti).toEqual([file]);
    await page.goto(`/lavoro/passkey?torna=${encodeURIComponent(file)}`);
    aperti.length = 0;
    await page.getByRole("link", { name: "Più tardi" }).click();
    await expect.poll(() => aperti).toEqual([file]);
  });

  // La stessa strada con «.data» in fondo la chiede la navigazione dell'app, che i file non li apre mai: darebbe il PDF intero in memoria, e senza
  // «no-store».
  test("un file si apre solo con il suo indirizzo: come dati di una pagina non c'è, per nessuna strada", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    await manda(luca);
    const [c] = (await prova.pool.query<{ id: string }>("select id from contabile_di_chi_abita")).rows;
    const suo = `/contabili/${c?.id ?? ""}/contabile.pdf`;
    expect(await apre(luca, suo)).toBe(200);
    for (const come of [`${suo}.data`, `${suo}/_.data`, `${suo.replace(".pdf", "%2Epdf")}.data`, `${suo.replace(".pdf", ".PDF")}.data`, "/ricevute/1/ricevuta.pdf.data", "/ricevute/1/contabile.pdf.data", "/lavoro/ricevute/1/foglio.pdf.data", "/lavoro/contabili/1/contabile.pdf.data", "/lavoro/ricevute/1/anteprima.png.data", "/lavoro/ricevute/1/anteprima.png/_.data"]) {
      const r = await luca.request.get(come);
      expect(r.status(), come).toBe(404);
      expect((await r.body()).length, come).toBeLessThan(200);
    }
    // Scritti a mano, come un browser non li manderebbe: chi li legge li mette in ordine, e il risultato è lo stesso file.
    const cookie = (await luca.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
    for (const come of ["/./_.data", "/%2e/_.data", "\\_.data", "/x/../_.data"]) {
      const stato = await new Promise((detto, no) => chiedi(APP, { path: suo + come, headers: { cookie } }, (r) => { r.resume(); detto(r.statusCode); }).on("error", no).end());
      expect(stato, come).toBe(404);
    }
    // Le pagine dell'app li chiedono ancora.
    expect(await apre(luca, `${LA_CASA}.data`)).toBe(200);
    await luca.context().close();
  });

  // Sessione 7j: il no arriva prima che il server legga il file. Chi manda deve vedere la frase, non una rete caduta, anche con un file grande.
  test("con cinque file di Luca già in viaggio, il sesto riceve la sua frase subito; finiti quelli, lo sceglie di nuovo e parte", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    const cookie = (await luca.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
    const inViaggio = Array.from({ length: 5 }, () => {
      const invio = chiedi(APP, { method: "POST", path: `${LA_CASA}/contabile/file?modulo=${crypto.randomUUID()}&a=${ID_MARTA}&mesi=${MARZO}`, headers: { cookie, origin: APP, "content-length": 1_000_000 } });
      invio.on("error", () => undefined).write("%PDF-1.7\n");
      return invio;
    });
    await luca.waitForTimeout(1000);
    await luca.getByRole("link", { name: "Carica la contabile" }).click();
    const grande = unPdf({ peso: 19 * 1024 * 1024 });
    await scegliIlFile(luca, grande);
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await invia(luca).click();
    await expect(luca.getByRole("alert").filter({ hasText: "Stai già mandando altri file. Aspetta che finiscano, poi scegli di nuovo questo." })).toBeVisible();
    expect(await contabili()).toEqual([]);
    for (const invio of inViaggio) invio.destroy();
    await luca.waitForTimeout(500);
    await scegliIlFile(luca, grande);
    await luca.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await invia(luca).click();
    await expect(luca.getByText("Contabile inviata a Marta Ferri.")).toBeVisible();
    expect(await contabili()).toEqual([null]);
    await luca.context().close();
  });

  // Lo stesso per ogni no detto prima di leggere: una casa che non è più sua, la sessione scaduta. Prima della 7j restava fermo a metà finché il collegamento non cadeva.
  test("un file grande per una casa che non c'è, o con la sessione scaduta: la risposta arriva, e non resta a metà", async ({ browser }) => {
    const luca = await entra(browser, LUCA);
    const spedisce = (dove: string) =>
      luca.evaluate(async (indirizzo) => {
        const inizio = performance.now();
        const risposta = await fetch(indirizzo, { method: "POST", body: new Uint8Array(19 * 1024 * 1024), redirect: "manual", signal: AbortSignal.timeout(10_000) }).then((r) => r.status || r.type, String);
        return { risposta, subito: performance.now() - inizio < 3000 };
      }, dove);
    const dove = (casa: string) => `/casa/${casa}/contabile/file?modulo=${crypto.randomUUID()}&a=${ID_MARTA}&mesi=${MARZO}`;
    expect(await spedisce(dove(crypto.randomUUID()))).toEqual({ risposta: 404, subito: true });
    await luca.context().clearCookies();
    expect(await spedisce(dove(ID_TIGLI))).toEqual({ risposta: "opaqueredirect", subito: true });
    await luca.context().close();
  });

  // Le pagine manderanno le foto dalla 7k; la strada c'è già. Qui le fa il browser, come farà il telefono: ridotte a 2000 punti e in JPEG.
  test("due foto fatte dal browser passano dal server vero, oltre 100 KB, e diventano la contabile che Marta apre; anche quella di Sara passa", async ({ browser, page, context }) => {
    const spedisce = (pagina: Page, dove: string, larga = 1414, alta = 2000) =>
      pagina.evaluate(
        async ({ dove, larga, alta }) => {
          const foglio = new OffscreenCanvas(larga, alta);
          const penna = foglio.getContext("2d");
          if (!penna) throw new Error("niente da disegnare");
          // Tanti segni su un foglio bianco, perché pesi come una foto.
          for (let n = 0; n < 12_000; n += 1) {
            penna.fillStyle = n === 0 ? "#fff" : `hsl(${String((n * 37) % 360)} 60% 45%)`;
            penna.fillRect(n && (n * 7919) % larga, n && (n * 104_729) % alta, n ? 9 : larga, n ? 3 : alta);
          }
          const foto = await foglio.convertToBlob({ type: "image/jpeg", quality: 0.92 });
          const risposta = await fetch(dove, { method: "POST", body: foto });
          return { peso: foto.size, stato: risposta.status, ...((await risposta.json()) as { id?: string; rifiuto?: string }) };
        },
        { dove, larga, alta },
      );
    const luca = await entra(browser, LUCA);
    const foto = [await spedisce(luca, `${LA_CASA}/contabile/foto`), await spedisce(luca, `${LA_CASA}/contabile/foto`, 2000, 2000)];
    for (const f of foto) expect([f.stato, f.peso > 200 * 1024], JSON.stringify(f)).toEqual([200, true]);
    expect(await spedisce(luca, `${LA_CASA}/contabile/foto`, 2000, 2001)).toMatchObject({ stato: 422, rifiuto: "Non riusciamo a preparare questa foto. Rifalla, manda il PDF della banca o prova da un altro telefono." });
    expect(await contabili()).toEqual([]);
    const unite = `${LA_CASA}/contabile/file?modulo=${crypto.randomUUID()}&a=${ID_MARTA}&mesi=${MARZO}&foto=${foto.map((f) => f.id ?? "").join(",")}`;
    expect(await luca.evaluate((dove) => fetch(dove, { method: "POST" }).then((r) => r.status), unite)).toBe(200);
    expect(await contabili()).toEqual([null]);
    const [c] = (await prova.pool.query<{ id: string }>("select id from contabile_di_chi_abita")).rows;
    const marta = await entra(browser, MARTA);
    await expect(marta.getByRole("link", { name: "Vedi la contabile" })).toBeVisible();
    const aperta = await marta.request.get(`/contabili/${c?.id ?? ""}/contabile.pdf`);
    expect([aperta.status(), (await aperta.body()).subarray(0, 5).toString()]).toEqual([200, "%PDF-"]);
    for (const pagina of [luca, marta]) await pagina.context().close();
    await saraEntra(page, context);
    expect(await spedisce(page, `/lavoro/case/${ID_TIGLI}/consegna/contabile/foto`)).toMatchObject({ stato: 200, id: expect.any(String) });
  });
});
