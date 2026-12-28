import { randomUUID } from "node:crypto";
import { request as chiedi } from "node:http";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { contoInventato, ibanInventato } from "../prova/iban-inventati.ts";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { registraLaConsegna } from "../src/lavoro/consegna.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, incassaIn, locazioneN, personaN } from "../tests/incassi.ts";
import { accendiAllOra, campoDellaContabile, clienteEntra, COMPUTER, conLImportoSempre, dopoAverGuardato, guarda, nonEsceDiLato, saraEntra, TELEFONO } from "./aiuto.ts";
import { alleOre, ilMese, piuGiorni, PRIMO } from "./giorni.ts";

// Difetti trovati nei controlli di fine pezzo 6 (sessione 6f, 25/12/2026) con la revisione di sicurezza e i clienti simulati. Le
// prove sono state viste rosse prima della correzione. In un database loro, che alla fine sparisce. Le prove senza browser sono in
// tests/consegna-con-bonifico.test.ts, contabile.test.ts e regola-a-casa-attiva.test.ts.
const APP = "http://localhost:3115";
const PRIMA = `${piuGiorni(PRIMO, -1).slice(0, 7)}-01`;
const MESE_PRIMA = ilMese(PRIMA).toLowerCase();
const ANNO = PRIMO.slice(0, 4);
const delMese = (n: number) => piuGiorni(PRIMO, n - 1);
const MARTA = "marta.ferri@esempio.it";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";

test.use({ baseURL: APP, viewport: COMPUTER });

test.describe("Fine del pezzo 6", () => {
  test.describe.configure({ mode: "serial" });
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await pool.query("update account set benvenuto_visto_il = now()");
    await pool.query("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ($1, $2, 'Elena', 'Riva')", [ID_ELENA, ID_AGENZIA]);
    // La casa 1 ha il compenso in cifra fissa e due mesi: quello di prima è stato aggiunto, e pagato con una ricevuta di carta.
    await creaCasa(pool, 1, { dal: PRIMA, attivaDal: PRIMA, canone: 88000, oneri: 6000, regola: { come: "fisso", valore: 5000, iva: "compresa" } });
    await creaCasa(pool, 2, { dal: PRIMO, attivaDal: PRIMO, canone: 88000, oneri: 6000 });
    // Le case 3 e 4 sono per la rete che cade: nella 3 il compenso non si trattiene, e il modulo si può registrare subito.
    await creaCasa(pool, 3, { dal: PRIMA, attivaDal: PRIMA, canone: 90000, oneri: 0, nonTrattenuto: true });
    await creaCasa(pool, 4, { dal: PRIMO, attivaDal: PRIMO, canone: 88000, oneri: 6000 });
    await creaCasa(pool, 5, { dal: PRIMO, attivaDal: PRIMO, canone: 88000, oneri: 6000, parziali: true });
    for (const mese of [PRIMA, PRIMO]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
    const diCarta = await incassaIn(pool, 1, { parti: [[PRIMA, 94000]], giorno: delMese(2) });
    await incassaIn(pool, 1, { parti: [[PRIMO, 94000]], giorno: delMese(3) });
    await incassaIn(pool, 2, { parti: [[PRIMO, 94000]], giorno: delMese(3) });
    await aMano(`update canone_del_mese set aggiunto_il = '${delMese(1)}' where mese = '${PRIMA}' and locazione_id = (select id from locazione where casa_id = '${casaN(1)}');
      update ricevuta set numero = null, carta = 12 where incasso_id = '${diCarta}'; update casa set consegna_preferita = 'bonifico'`);
    spegni = await accendiAllOra(alleOre(delMese(4), "09:30"), 3115);
  });
  // Qui si guarda la consegna: la cifra nella contabile ha le sue prove, in pezzo-7-la-contabile-di-sara.spec.ts.
  test.beforeEach(({ page }) => conLImportoSempre(page));
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  // Revisione di sicurezza: l'app legge in memoria tutto il modulo prima di guardarlo, e ha 256 MB.
  test("un modulo enorme si ferma prima di leggerlo, anche se non dice quanto pesa; la contabile no", async () => {
    const manda = (percorso: string, intestazioni: Record<string, string | number>) =>
      new Promise<number | undefined>((poi, no) => {
        const invio = chiedi(`${APP}${percorso}`, { method: "POST", headers: { origin: APP, "content-type": "application/x-www-form-urlencoded", ...intestazioni } }, (r) => {
          r.resume();
          poi(r.statusCode);
          invio.destroy();
        });
        invio.on("error", no);
        invio.write("a=1");
      });
    for (const percorso of ["/entra", "/casa", `/lavoro/case/${casaN(1)}/consegna`, `/lavoro/case/${casaN(1)}/consegna/anteprima`, "/lavoro/entra.data"]) {
      expect(await manda(percorso, { "content-length": 100 * 1024 + 1 }), percorso).toBe(413);
      expect(await manda(percorso, { "transfer-encoding": "chunked" }), percorso).toBe(411);
    }
    // Senza essere entrati la contabile non si carica, ma non per il peso.
    expect(await manda(`/lavoro/case/${casaN(1)}/consegna/contabile`, { "content-length": 3 })).not.toBe(413);
    expect(await manda(`/lavoro/case/${casaN(1)}/consegna/contabile`, { "content-length": 5_000_000 })).not.toBe(413);
    // Anche quella di chi abita (sessione 7h); la sua pagina, invece, è un modulo come gli altri.
    expect(await manda(`/casa/${casaN(1)}/contabile/file?modulo=${casaN(1)}`, { "content-length": 5_000_000 })).not.toBe(413);
    expect(await manda(`/casa/${casaN(1)}/contabile`, { "content-length": 5_000_000 })).toBe(413);
    expect((await fetch(`${APP}/entra`)).status).toBe(200);
  });

  // Revisione di sicurezza: il bonifico già partito, il canone già dato a mano, il compenso già preso. E lo stesso PDF due volte.
  test("prima di mandare altri soldi Sara legge i dubbi da togliersi, e può registrare lo stesso; poi la consegna si ritrova", async ({ page, context }) => {
    await saraEntra(page, context);
    await prova.pool.query("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, $4)", [casaN(1), ID_AGENZIA, ID_ELENA, unPdf({ pagine: 2 })]);
    await page.goto(`/lavoro/case/${casaN(1)}/consegna`);
    const modulo = page.getByRole("main");
    await expect(modulo.getByText(/Elena Riva.*contabile/)).toBeVisible();
    await expect(modulo.getByText(/ricevuta di carta/)).toBeVisible();
    await expect(modulo.getByText(new RegExp(`${MESE_PRIMA} è un mese da prima di Connetto: se il suo compenso era già stato trattenuto`, "i"))).toBeVisible();
    await guarda(page, "f6-dubbi");
    await page.setViewportSize(COMPUTER);
    // Corretto il compenso, il dubbio è tolto. Senza quel canone, anche l'altro.
    await page.getByRole("checkbox", { name: `Il compenso di ${MESE_PRIMA} in fattura è diverso` }).check();
    await expect(modulo.getByText(/è un mese da prima di Connetto/)).toHaveCount(0);
    await page.getByRole("checkbox", { name: `Il compenso di ${MESE_PRIMA} in fattura è diverso` }).uncheck();
    await page.getByLabel("Fattura del compenso").fill(`31/${ANNO}`);
    // La contabile che carico io adesso è di questa consegna: non è un dubbio.
    await campoDellaContabile(page).setInputFiles({ name: "contabile.pdf", mimeType: "application/pdf", buffer: unPdf() });
    await expect(page.getByRole("status").filter({ hasText: "La contabile è caricata." })).toBeVisible();
    await expect(modulo.getByText(/Sara Bianchi.*contabile/)).toHaveCount(0);
    await page.getByRole("button", { name: "Registra la consegna" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible();
    const questa = page.url();

    await page.goto(`/lavoro/case/${casaN(2)}/consegna`);
    await campoDellaContabile(page).setInputFiles({ name: "contabile.pdf", mimeType: "application/pdf", buffer: unPdf() });
    await expect(page.getByRole("alert")).toContainText(/Questo PDF è già la contabile di un'altra consegna: n\.\s1\/.*Via del Pratello 1, int\. 2, Bologna\./);
    await expect(page.getByRole("status").filter({ hasText: "La contabile è caricata." })).toBeVisible();
    await guarda(page, "f6-stesso-pdf");
    await page.setViewportSize(COMPUTER);
    // Se intanto cambia la regola del compenso la consegna si rifiuta e il modulo riparte: la contabile resta, e il suo avviso anche.
    await aMano(`update incarico set compenso_valore = compenso_valore + 100 where casa_id = '${casaN(2)}'`);
    await page.getByLabel("Fattura del compenso").fill(`32/${ANNO}`);
    await page.getByRole("button", { name: "Registra la consegna" }).click();
    await expect(page.getByText("Il conto è cambiato, e la consegna non è registrata.")).toBeVisible();
    await expect(page.getByRole("main")).toContainText("883,60 €");
    await expect(page.getByRole("status").filter({ hasText: "La contabile è caricata." })).toBeVisible();
    await expect(page.getByText(/^Questo PDF è già la contabile di un'altra consegna/)).toBeVisible();

    // Clienti simulati: Sara al telefono non ritrovava la consegna, né sapeva quali «Ricevuto» mancano.
    await page.goto("/lavoro");
    const bonifici = page.getByRole("region", { name: "Bonifici senza «Ricevuto»" });
    await expect(bonifici.getByRole("link")).toHaveCount(1);
    await expect(bonifici.getByRole("link")).toContainText("Marta Ferri");
    await expect(bonifici).toContainText("Li conferma chi li riceve, dalla sua casa in Connetto: se non ci entra, per ora restano qui.");
    await guarda(page, "f6-oggi");
    await page.setViewportSize(COMPUTER);
    await bonifici.getByRole("link").click();
    await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible();
    await page.goto(`/lavoro/case/${casaN(1)}`);
    const storico = page.getByRole("region", { name: "Storico" });
    await expect(storico).toContainText(/Canone consegnato/);
    // Due cose dello stesso giorno: sopra quella successa dopo, anche se è di un altro tipo.
    await prova.pool.query(
      `insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id, prima, dopo, il)
       select 'consegna', 'preferenza-cambiata', 'telefono', $1, casa_id, 'bonifico', 'agenzia', (giorno + time '23:59') at time zone 'Europe/Rome' from consegna where casa_id = $2`,
      [ID_ELENA, casaN(1)],
    );
    await page.reload();
    await expect(storico).toContainText(/Come si consegna il canone.*Canone consegnato/s);
    await guarda(page, "f6-storico");
    await page.setViewportSize(COMPUTER);
    await storico.getByRole("link", { name: /^Apri la consegna n\.\s1\// }).click();
    await expect(page).toHaveURL(questa.replace(/&.*/, ""));
  });

  // Rilettura indipendente: la rete cadeva, intanto si incassava un altro mese, e il modulo rinasceva con tutto spuntato e la
  // contabile di prima ancora «caricata»: con «Riprova» si registravano 1.800 € mandandone 900.
  test("se la rete cade e intanto il conto cambia, «Riprova» registra ciò che è partito; se la cifra è un'altra, lo dice", async ({ page, context }) => {
    await saraEntra(page, context);
    const caricata = page.getByRole("status").filter({ hasText: "La contabile è caricata." });
    // L'invio non arriva; prima che la rete torni, succede «intanto».
    const cadeLaRete = async (intanto: () => Promise<unknown>) => {
      let ceLa = false;
      await page.route("**/consegna*", (route) => (ceLa ? route.continue() : route.abort("internetdisconnected")));
      await page.getByRole("button", { name: "Registra la consegna" }).click();
      await expect(page.getByText("Controllo se la consegna è registrata…")).toBeVisible();
      await intanto();
      ceLa = true;
      await expect(page.getByText(/^(Non è|La tua consegna non è) registrata/)).toBeVisible();
      await page.unroute("**/consegna*");
    };
    const contabile = (pagine: number) => campoDellaContabile(page).setInputFiles({ name: "contabile.pdf", mimeType: "application/pdf", buffer: unPdf({ pagine }) });

    await incassaIn(prova.pool, 3, { parti: [[PRIMA, 90000]], giorno: delMese(2) });
    await page.goto(`/lavoro/case/${casaN(3)}/consegna`);
    await contabile(3);
    await expect(caricata).toBeVisible();
    await cadeLaRete(() => incassaIn(prova.pool, 3, { parti: [[PRIMO, 90000]], giorno: delMese(3) }));
    await expect(page.getByRole("alert")).toHaveText("Non è registrata: riprova. La rete si è interrotta prima che arrivasse.");
    // Il mese nuovo c'è, ma non si è spuntato da solo: la contabile è di quello di prima.
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${MESE_PRIMA}`, "i") })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: new RegExp(`^${ilMese(PRIMO)}`, "i") })).not.toBeChecked();
    await expect(caricata).toBeVisible();
    await dopoAverGuardato(page);
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible();
    const { rows } = await prova.pool.query("select importo from consegna where casa_id = $1", [casaN(3)]);
    expect(rows).toEqual([{ importo: 90000 }]);

    // Qui cambia la regola del compenso, e con lei la cifra: ciò che Sara aveva scritto resta, e legge che va ricontrollato.
    await incassaIn(prova.pool, 4, { parti: [[PRIMO, 94000]], giorno: delMese(3) });
    await page.goto(`/lavoro/case/${casaN(4)}/consegna`);
    await page.getByLabel("Fattura del compenso").fill(`33/${ANNO}`);
    await contabile(4);
    await expect(caricata).toBeVisible();
    await cadeLaRete(() => aMano(`update incarico set compenso_valore = compenso_valore + 100 where casa_id = '${casaN(4)}'`));
    const cambiato = page.getByRole("alert");
    await expect(cambiato).toHaveText("Non è registrata, e intanto è cambiato il conto: ricontrolla prima di registrare.");
    await expect(cambiato).toBeFocused();
    await expect(page.getByRole("main")).toContainText("883,60 €");
    await expect(page.getByLabel("Fattura del compenso")).toHaveValue(`33/${ANNO}`);
    await expect(caricata).toBeVisible();
    await guarda(page, "f6-rete-e-conto");
    await page.setViewportSize(COMPUTER);
    // Allo stesso modo il conto in banca: il bonifico può essere partito su quello di prima, e «Riprova» lo registrava senza dirlo (sessione 7d).
    await cadeLaRete(() => contoInventato(prova.pool, ID_AGENZIA, { persona: idDi("proprietario") }, { iban: ibanInventato("MARTA 1"), intestatario: "Marta Ferri", giorno: PRIMO, da: ID_ELENA }));
    await expect(cambiato).toHaveText(
      "Non è registrata, e intanto è cambiato il conto in banca di Marta Ferri: ricontrolla prima di registrare. Controlla sulla contabile su quale IBAN hai mandato i soldi: se non è quello di adesso, chiama subito la banca.",
    );
    await expect(page.getByRole("button", { name: "Registra la consegna" })).toBeVisible();
    await aMano("delete from conto_bancario");
    await page.reload();
    await page.getByLabel("Fattura del compenso").fill(`33/${ANNO}`);
    await contabile(4);
    await expect(caricata).toBeVisible();
    // E se intanto Marta ha cambiato come li riceve.
    await cadeLaRete(() => aMano(`update casa set consegna_preferita = 'agenzia' where id = '${casaN(4)}'`));
    await expect(cambiato).toHaveText("Non è registrata, e intanto è cambiato come Marta Ferri riceve i soldi: ricontrolla prima di registrare.");

    // Adesso si può in contanti, ma intanto Marta ne ha avuti altri: il mezzo diventa bonifico, e la contabile c'è già. Lo dice.
    await expect(page.getByRole("radio", { name: "Contanti" })).toBeChecked();
    const altriContanti = (importo: number, mezzo: string) => aMano(`update consegna set importo = ${String(importo)}, mezzo = '${mezzo}' where casa_id = '${casaN(3)}'`);
    await altriContanti(450000, "contanti");
    await page.getByRole("button", { name: "Registra la consegna" }).click();
    await expect(cambiato).toHaveText(
      "La consegna non è registrata. In contanti si arriva al massimo a 4.999,99 € al giorno per persona, e oggi Marta Ferri ha già ricevuto 4.500,00 €. Per questa somma serve un bonifico.",
    );
    await expect(cambiato).toBeFocused();
    await expect(page.getByRole("radio", { name: "Bonifico" })).toBeChecked();
    await altriContanti(90000, "bonifico");

    // E se intanto gli stessi soldi li ha consegnati Elena, lo legge: il modulo non c'è più, e i soldi possono essere usciti due volte.
    await cadeLaRete(async () => {
      const incassi = (await prova.pool.query<{ id: string }>("select id from incasso where locazione_id = $1", [locazioneN(4)])).rows.map((r) => r.id);
      const elena = { accountId: ID_ELENA, accountDiLavoroId: ID_ELENA, agenziaId: ID_AGENZIA, nome: "Elena", cognome: "Riva" };
      const suoi = { incassi, visto: "94000/88360", fattura: `34/${ANNO}`, correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti", contabile: "", conto: "", preferenza: "agenzia" } as const;
      expect(await registraLaConsegna(prova.db, elena, { casaId: casaN(4), modulo: randomUUID() }, { ...suoi, incassi }, new Date(alleOre(delMese(4), "09:40")))).toEqual({ esito: "registrato" });
      // Ed è cambiato anche il conto in banca: Sara deve sapere tutte e due le cose (rilettura delle correzioni della 7d).
      await contoInventato(prova.pool, ID_AGENZIA, { persona: idDi("proprietario") }, { iban: ibanInventato("MARTA 1"), intestatario: "Marta Ferri", giorno: PRIMO, da: ID_ELENA });
    });
    const giaDati = cambiato.filter({ hasText: "La tua consegna non è registrata: intanto questi soldi risultano già consegnati. Controlla che non siano stati dati due volte." });
    await expect(giaDati).toBeFocused();
    await expect(cambiato.filter({ hasText: "Intanto è cambiato il conto in banca di Marta Ferri, e la consegna non è registrata. Controlla sulla contabile su quale IBAN hai mandato i soldi" })).toBeVisible();
    await expect(cambiato).toHaveCount(2);
    await expect(page.getByRole("main")).toContainText("L'ultima: 883,60 € a Marta Ferri");
    await expect(page.getByRole("link", { name: "Apri la consegna" })).toHaveCount(1);
    await guarda(page, "f6-rete-e-gia-consegnati");
    await aMano("delete from conto_bancario");
    await page.setViewportSize(COMPUTER);
  });

  // Lo stesso per l'incasso, che ha lo stesso controllo dal pezzo 5: il modulo rinasceva con un'altra cifra, e diceva solo «riprova».
  test("se la rete cade e intanto cambia quanto manca, l'incasso lo dice prima di registrare", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${personaN(5)}/incasso?casa=${casaN(5)}`);
    const importo = page.locator("input[name=importo]");
    await expect(importo).toHaveValue("940,00");
    await importo.fill("300,00");
    // Sara ha in mano una ricevuta di carta: se il modulo riparte da altre cifre, il foglio resta scritto.
    const diCarta = page.getByRole("checkbox", { name: "Pagato con una ricevuta di carta" });
    await diCarta.check();
    await page.getByLabel("Giorno sul foglio").fill(delMese(3));
    await page.getByLabel("Numero", { exact: true }).fill("31");
    let ceLa = false;
    await page.route("**/incasso*", (route) => (ceLa ? route.continue() : route.abort("internetdisconnected")));
    await page.getByRole("button", { name: "Registra la ricevuta di carta" }).click();
    await expect(page.getByText("Controllo se l'incasso è registrato…")).toBeVisible();
    await incassaIn(prova.pool, 5, { parti: [[PRIMO, 40000]], giorno: delMese(4) });
    ceLa = true;
    const avviso = page.getByRole("alert");
    await expect(avviso).toHaveText("Non è registrato, e intanto quanto manca è cambiato: ricontrolla prima di registrare.");
    await expect(avviso).toBeFocused();
    await expect(importo).toHaveValue("540,00");
    await expect(page.getByLabel("Numero", { exact: true })).toHaveValue("31");
    await expect(page.getByRole("button", { name: "Registra la ricevuta di carta" })).toBeVisible();
    // Lo stesso quando è il server a dire che quanto manca è cambiato.
    await incassaIn(prova.pool, 5, { parti: [[PRIMO, 4000]], giorno: delMese(4) });
    // L'avviso e la cifra sono appena cambiati sotto il dito (sessione 7m).
    await dopoAverGuardato(page);
    await page.getByRole("button", { name: "Registra la ricevuta di carta" }).click();
    await expect(avviso).toContainText("Intanto quanto manca è cambiato, e l'incasso non è registrato.");
    await expect(importo).toHaveValue("500,00");
    await expect(page.getByLabel("Numero", { exact: true })).toHaveValue("31");
    await dopoAverGuardato(page);
    await diCarta.uncheck();
    // Se la rete cade di nuovo e non è cambiato niente, si riprova e basta.
    ceLa = false;
    await importo.fill("300,00");
    await page.getByRole("button", { name: "Registra e prepara la ricevuta" }).click();
    await expect(page.getByText("Controllo se l'incasso è registrato…")).toBeVisible();
    ceLa = true;
    await expect(avviso).toHaveText("Non è registrato: riprova. La rete si è interrotta prima che arrivasse.");
    await expect(importo).toHaveValue("300,00");
    await page.unroute("**/incasso*");
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Incasso registrato/ })).toBeVisible();
    const { rows } = await prova.pool.query("select sum(importo)::int as tutto from incasso where locazione_id = $1", [locazioneN(5)]);
    expect(rows).toEqual([{ tutto: 74000 }]);
  });

  // Clienti simulati: Marta con il testo al 200% apriva «Cambia» e si ritrovava in un altro punto della pagina.
  const marta = async (browser: Browser) => {
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, MARTA);
    await expect(pagina).toHaveURL(/\/casa(\/|$)/);
    await pagina.goto(`/casa/${casaN(1)}`);
    return pagina;
  };
  const inVista = (pagina: Page) => pagina.locator("summary", { hasText: "Come preferisci ricevere i soldi" });
  test("con il testo al 200% «Cambia» si apre sotto il dito; e dice che cosa fare se ƎE non ha l'IBAN", async ({ browser }) => {
    const pagina = await marta(browser);
    const riga = inVista(pagina);
    await expect(pagina.getByRole("main")).toContainText("Premi «Ricevuto» solo quando vedi i soldi sul conto.");
    // Nessuna cifra può andare a capo prima di «€». Playwright legge uguali i due spazi, qui no.
    const testo = await pagina.getByRole("main").evaluate((e) => e.textContent);
    expect(testo).toContain("50,00\u00a0€ al mese");
    expect(testo.match(/.{20}\d €/g)).toBeNull();
    await pagina.setViewportSize({ width: 360, height: 640 });
    await pagina.addStyleTag({ content: "html { font-size: 200% !important; }" });
    // Della riga resta in vista l'ultima parte, e lì si tocca. Con il mouse vero: «click» riporterebbe la riga in vista da sé.
    await riga.evaluate((e) => { window.scrollBy(0, e.getBoundingClientRect().bottom - 60); });
    await pagina.mouse.click(60, 40);
    await expect(pagina.getByRole("radio", { name: /^In agenzia/ })).toBeVisible();
    await expect(riga).toBeInViewport({ ratio: 0.9 });
    await expect.poll(() => riga.evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBeGreaterThanOrEqual(0);
    expect(await riga.evaluate((e) => e.getBoundingClientRect().top < window.innerHeight)).toBe(true);
    await nonEsceDiLato(pagina);
    await expect(pagina.getByRole("main")).toContainText("Se non le hai mai dato l'IBAN, chiama ƎE.");
    await expect(pagina.getByRole("main")).toContainText(`Vale per i soldi che ƎE non ti ha ancora consegnato e per i mesi dopo.`);
    await pagina.context().close();
  });
});
