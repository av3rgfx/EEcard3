import { request as chiedi } from "node:http";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { unPdf } from "../prova/pdf-finti.ts";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, incassaIn } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, nonEsceDiLato, saraEntra, TELEFONO } from "./aiuto.ts";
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
    for (const mese of [PRIMA, PRIMO]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
    const diCarta = await incassaIn(pool, 1, { parti: [[PRIMA, 94000]], giorno: delMese(2) });
    await incassaIn(pool, 1, { parti: [[PRIMO, 94000]], giorno: delMese(3) });
    await incassaIn(pool, 2, { parti: [[PRIMO, 94000]], giorno: delMese(3) });
    await aMano(`update canone_del_mese set aggiunto_il = '${delMese(1)}' where mese = '${PRIMA}' and locazione_id = (select id from locazione where casa_id = '${casaN(1)}');
      update ricevuta set numero = null, carta = 12 where incasso_id = '${diCarta}'; update casa set consegna_preferita = 'bonifico'`);
    spegni = await accendiAllOra(alleOre(delMese(4), "09:30"), 3115);
  });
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
    await page.getByLabel("Contabile del bonifico").setInputFiles({ name: "contabile.pdf", mimeType: "application/pdf", buffer: unPdf() });
    await expect(page.getByRole("status").filter({ hasText: "La contabile è caricata." })).toBeVisible();
    await expect(modulo.getByText(/Sara Bianchi.*contabile/)).toHaveCount(0);
    await page.getByRole("button", { name: "Registra la consegna" }).click();
    await expect(page.getByRole("heading", { level: 1, name: /^Consegna registrata/ })).toBeVisible();
    const questa = page.url();

    await page.goto(`/lavoro/case/${casaN(2)}/consegna`);
    await page.getByLabel("Contabile del bonifico").setInputFiles({ name: "contabile.pdf", mimeType: "application/pdf", buffer: unPdf() });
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
