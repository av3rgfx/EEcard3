import { type Browser, expect, type Page, test } from "@playwright/test";
import { contoInventato, ibanInventato } from "../prova/iban-inventati.ts";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, PERSONE } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { aGruppi } from "../src/lavoro/iban.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, saraEntra, schermata, TELEFONO } from "./aiuto.ts";
import { giaPagati } from "./incassi.ts";

// «Dove si paga» (pezzo 7, sessione 7d): in Via dei Tigli 14 si paga con bonifico a Marta. Sara scrive il suo IBAN con lei davanti, chi
// abita lo copia, e quando il conto cambia il foglio torna da consegnare, anche a chi in agenzia non viene mai. Mercoledì 3 marzo 2027,
// in un database suo. Le regole, senza browser, sono in tests/conto-bancario.test.ts, tests/foglio-del-conto.test.ts e
// tests/chi-legge-il-conto.test.ts. Solo dati e IBAN inventati, di una banca che non esiste.
const PORTA = 3118;
const APP = `http://localhost:${String(PORTA)}`;
const MARZO = "2027-03-01";
const idDi = (tipo: string) => PERSONE.find((p) => p.tipo === tipo)?.id ?? "";
const [MARTA, LUCA, SARA] = ["proprietario", "inquilino", "operatore"].map(idDi) as [string, string, string];
const PRIMO = ibanInventato("MARTA 1");
const SECONDO = ibanInventato("MARTA 2");
const TERZO = ibanInventato("MARTA 3");
const QUARTO = ibanInventato("MARTA 4");

test.use({ baseURL: APP });

test.describe.serial("Dove si paga: il conto di Marta", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    await giaPagati(ID_LOCAZIONE_IN_CORSO, LUCA, MARZO);
    // I mesi prima si sono pagati in agenzia; da marzo, sul conto di Marta.
    await pool.query(`begin; set local session_replication_role = replica;
      update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null; commit`);
    await pool.query("update account set benvenuto_visto_il = now()");
    spegni = await accendiAllOra("2027-03-03T10:00:00+01:00", PORTA);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const cliente = async (browser: Browser, chi: string) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: TELEFONO, permissions: ["clipboard-read", "clipboard-write"] });
    const pagina = await contesto.newPage();
    await clienteEntra(pagina, chi);
    await expect(pagina).toHaveURL(/\/casa(\/|$)/);
    return pagina;
  };
  const conti = async () => Number((await prova.pool.query<{ n: string }>("select count(*) as n from conto_bancario")).rows[0]?.n);
  const cambiaDaUnAltroComputer = (iban: string) => contoInventato(prova.pool, ID_AGENZIA, { persona: MARTA }, { iban, intestatario: "Marta Ferri", giorno: "2027-03-03", da: SARA });
  const foglio = (pagina: Page) => pagina.getByRole("dialog", { name: /il conto di Marta Ferri$/ });
  const main = (pagina: Page) => pagina.getByRole("main");

  test("Sara scrive il conto con Marta davanti: una cifra sbagliata o senza dire dove l'ha letto non salva", async ({ page, context, browser }) => {
    const luca = await cliente(browser, "luca.benassi@esempio.it");
    await expect(main(luca)).toContainText("i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.");

    await page.setViewportSize(COMPUTER);
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${ID_TIGLI}`);
    await expect(main(page)).toContainText("L'IBAN di Marta Ferri non è ancora in Connetto");
    await guarda(page, "p7d-casa-senza-iban");
    await page.setViewportSize(COMPUTER);
    await page.getByRole("region", { name: "«Dove si paga»" }).getByRole("link", { name: "Marta Ferri" }).click();
    await expect(page.getByRole("region", { name: "Conto per i bonifici" })).toContainText("Non c'è ancora");
    await guarda(page, "p7d-marta-senza-conto");
    await page.setViewportSize(COMPUTER);

    await page.getByRole("link", { name: "Scrivi il conto" }).click();
    await expect(foglio(page).getByLabel("Intestato a")).toHaveValue("Marta Ferri");
    await guarda(page, "p7d-scrivi-il-conto");
    await page.setViewportSize(COMPUTER);
    // Un IBAN con una cifra sbagliata, senza il documento e senza dire dove l'ha letto: tre cose da correggere, e ciò che ha scritto resta.
    const sbagliato = `${PRIMO.slice(0, -1)}2`;
    await foglio(page).getByLabel("IBAN").fill(aGruppi(sbagliato));
    await foglio(page).getByRole("button", { name: "Salva il conto" }).click();
    await expect(foglio(page)).toContainText("C'è una cifra o una lettera sbagliata: rileggilo un gruppo alla volta.");
    await expect(foglio(page)).toContainText("Controlla il documento e spunta la casella.");
    await expect(foglio(page)).toContainText("Scegli dove li hai letti: resta scritto accanto al conto.");
    await expect(foglio(page).getByLabel("IBAN")).toHaveValue(aGruppi(sbagliato));
    await guarda(page, "p7d-scrivi-il-conto-da-correggere");
    await page.setViewportSize(COMPUTER);
    expect(await conti()).toBe(0);

    await foglio(page).getByLabel("IBAN").fill(aGruppi(PRIMO).toLowerCase());
    await foglio(page).getByLabel("Ho controllato il documento d'identità di Marta Ferri").check();
    await foglio(page).getByLabel("Su un foglio della banca").check();
    await foglio(page).getByRole("button", { name: "Salva il conto" }).dblclick();
    await expect(page.getByText("Conto scritto. Rileggilo qui sotto insieme, un gruppo alla volta.")).toBeVisible();
    expect(await conti()).toBe(1);
    const daDare = page.getByRole("region", { name: "«Dove si paga» con questo conto va dato a chi paga qui" });
    await expect(daDare).toContainText("Luca Benassi, Anna Galli");
    await expect(page.getByRole("region", { name: "Conto per i bonifici" })).toContainText(aGruppi(PRIMO));
    await expect(page.getByRole("region", { name: "Conto per i bonifici" })).toContainText("Scritto il 3 marzo 2027 da Sara Bianchi con Marta Ferri in agenzia, controllato su un foglio della banca.");
    // L'IBAN non finisce nell'indirizzo né nel titolo.
    expect(`${page.url()} ${await page.title()}`).not.toContain(PRIMO.slice(-6));
    await guarda(page, "p7d-conto-scritto");

    await luca.reload();
    await expect(main(luca)).toContainText("Dove pagare: con bonifico a Marta Ferri");
    await expect(main(luca)).toContainText(aGruppi(PRIMO));
    await luca.context().close();
  });

  test("Luca copia intestatario, IBAN e causale; Marta legge il suo conto, Paolo solo il nome", async ({ browser }) => {
    const luca = await cliente(browser, "luca.benassi@esempio.it");
    await guarda(luca, "p7d-luca-dove-pagare");
    for (const [voce, testo] of [
      ["Intestato a", "Marta Ferri"],
      ["IBAN", PRIMO],
      ["Causale", "Affitto marzo 2027, Via dei Tigli 14 int. 3"],
    ] as const) {
      await luca.getByRole("button", { name: `Copia: ${voce}` }).click();
      await expect(luca.getByRole("status").filter({ hasText: `Copiato: ${voce}` })).toBeVisible();
      expect(await luca.evaluate(() => navigator.clipboard.readText())).toBe(testo);
    }
    await expect(main(luca)).toContainText("ƎE non ti chiede mai per email o SMS di pagare su un altro conto.");
    await expect(main(luca)).not.toContainText("Conto cambiato");

    // La rete cade subito dopo aver copiato, a metà del controllo: la pagina non sparisce, perché finché il conto è quello non si rilegge.
    const riletture: string[] = [];
    luca.on("request", (r) => {
      if (r.url().includes(".data")) riletture.push(r.url());
    });
    // Nell'ascensore la rete cade, o Connetto per un momento non risponde: copia, va nell'app della banca, torna, e i dati sono ancora lì.
    for (const [cade, torna] of [
      [() => luca.context().setOffline(true), () => luca.context().setOffline(false)],
      [() => luca.route(`${APP}/casa**`, (r) => r.fulfill({ status: 503 })), () => luca.unroute(`${APP}/casa**`)],
    ] as const) {
      const risposta = () => Promise.race([luca.waitForEvent("requestfailed"), luca.waitForResponse((r) => r.status() === 503)]);
      await cade();
      for (const fa of [() => luca.getByRole("button", { name: "Copia: IBAN" }).click(), () => luca.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))]) {
        const chiesto = risposta();
        await fa();
        await chiesto;
      }
      await luca.getByRole("button", { name: "Copia: Causale" }).click();
      await expect(luca.getByRole("status").filter({ hasText: "Copiato: Causale" })).toBeVisible();
      await expect(main(luca)).toContainText(aGruppi(PRIMO));
      await torna();
    }
    expect(riletture).toEqual([]);

    // Cambia solo il nome, che nella pagina è scritto anche in «Chi fa cosa»; poi la cifra: quella da pagare è sempre quella di adesso.
    await contoInventato(prova.pool, ID_AGENZIA, { persona: MARTA }, { iban: PRIMO, intestatario: "Marta Ferri e Rosa Ferri", giorno: "2027-03-03", da: SARA });
    await luca.getByRole("button", { name: "Copia: Intestato a" }).click();
    await expect(luca.getByRole("status").filter({ hasText: "Intestato a è appena cambiato: copialo di nuovo." })).toBeVisible();
    const cento = (segno: "+" | "-") =>
      prova.pool.query(`begin; set local session_replication_role = replica; update riga_del_canone set importo = importo ${segno} 10000 where voce = 'canone'; commit`);
    await expect(main(luca)).toContainText("1.275,00");
    await cento("+");
    await luca.getByRole("button", { name: "Copia: Causale" }).click();
    await expect(main(luca)).toContainText("1.375,00");
    await expect(main(luca)).not.toContainText("1.275,00");
    await cento("-");

    // Esce mentre si controlla: la pagina dove va si legge una volta sola.
    let lascia: () => void = () => undefined;
    const intanto = new Promise<void>((fatto) => (lascia = fatto));
    await luca.route(`${APP}/casa`, async (r) => {
      await intanto;
      await r.continue().catch(() => undefined);
    });
    riletture.length = 0;
    // I cento euro in più mancavano anche ai mesi di prima: una causale per ognuno.
    await luca.getByRole("button", { name: "Copia: Causale per marzo", exact: true }).click();
    await luca.getByRole("link", { name: "Ricevute" }).first().click();
    await expect(luca).toHaveURL(/\/ricevute$/);
    lascia();
    // Il tempo di una rilettura di troppo.
    await luca.waitForTimeout(500);
    await luca.unroute(`${APP}/casa`);
    await luca.goto("/casa");
    expect(riletture.map((u) => new URL(u).pathname)).toEqual(["/ricevute.data"]);

    // Il conto cambia mentre la pagina di Luca è aperta: quello che copia è quello di prima, e la pagina glielo dice.
    await cambiaDaUnAltroComputer(SECONDO);
    await luca.getByRole("button", { name: "Copia: IBAN" }).click();
    await expect(luca.getByRole("status").filter({ hasText: "IBAN è appena cambiato: copialo di nuovo." })).toBeVisible();
    await expect(main(luca)).toContainText(aGruppi(SECONDO));
    await expect(main(luca)).toContainText("Conto cambiato il 3 marzo 2027: se in banca hai salvato quello di prima, cambialo.");
    await guarda(luca, "p7d-luca-conto-cambiato");
    const controllata = luca.waitForResponse((r) => new URL(r.url()).pathname === "/casa");
    await luca.getByRole("button", { name: "Copia: IBAN" }).click();
    expect(await luca.evaluate(() => navigator.clipboard.readText())).toBe(SECONDO);
    await (await controllata).finished();
    // Cambia mentre è senza rete: copia quello di prima, e lo sa appena la rete torna, senza uscire dalla pagina.
    await luca.context().setOffline(true);
    await cambiaDaUnAltroComputer(QUARTO);
    const senzaRete = luca.waitForEvent("requestfailed");
    await luca.getByRole("button", { name: "Copia: IBAN" }).click();
    await senzaRete;
    await expect(luca.getByRole("status").filter({ hasText: "Copiato: IBAN" })).toBeVisible();
    await luca.context().setOffline(false);
    await expect(luca.getByRole("status").filter({ hasText: "IBAN è appena cambiato: copialo di nuovo." })).toBeVisible();
    await expect(main(luca)).toContainText(aGruppi(QUARTO));
    await cambiaDaUnAltroComputer(SECONDO);

    const marta = await cliente(browser, "marta.ferri@esempio.it");
    await expect(main(marta)).toContainText(aGruppi(SECONDO));
    await guarda(marta, "p7d-marta");
    const paolo = await cliente(browser, "paolo.gentile@esempio.it");
    await expect(main(paolo)).toContainText("Marta Ferri");
    expect((await paolo.content()).replace(/\s/g, "")).not.toContain(SECONDO);
    expect((await paolo.content()).replace(/\s/g, "")).not.toContain(PRIMO);
    await guarda(paolo, "p7d-paolo");
  });

  test("Il conto cambia mentre Sara consegna il foglio: quello stampato non vale; Anna, che non viene mai, lo riceve con raccomandata", async ({ page, context }) => {
    await page.setViewportSize(COMPUTER);
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${LUCA}`);
    const carta = page.getByRole("region", { name: /^Da chiudere con Luca Benassi/ });
    await expect(carta).toContainText(`con bonifico sul conto della proprietà, che finisce con ${SECONDO.slice(-4)}`);
    expect((await page.content()).replace(/\s/g, "")).not.toContain(SECONDO);
    await guarda(page, "p7d-luca-al-banco");
    await page.setViewportSize(COMPUTER);
    const [stampato] = await Promise.all([page.waitForEvent("popup"), carta.getByRole("link", { name: "Stampa «Dove si paga»" }).click()]);
    await expect(main(stampato)).toContainText(aGruppi(SECONDO));
    await expect(main(stampato)).not.toContainText("scritto a mano");
    // Un intestatario solo, com'è in banca: la riga sopra dice di chi è il conto, e i due nomi possono essere diversi.
    await expect(main(stampato)).toContainText("Con bonifico sul conto di Marta Ferri");
    await expect(main(stampato).getByText(/intestato a/i)).toHaveCount(1);
    // Il foglio basta a chi non usa Connetto: che cosa fare del bonifico automatico, e dove chiedere (sessione 7m).
    await expect(main(stampato)).toContainText("Se hai un bonifico che parte da solo ogni mese, in banca ferma quello vecchio e fanne uno nuovo con questi dati. Nella causale di quello non scrivere il mese.");
    await expect(main(stampato)).toContainText("non pagare e chiama ƎE, o passa in agenzia.");
    await guarda(stampato, "p7d-foglio");
    await stampato.close();

    await cambiaDaUnAltroComputer(TERZO);
    await carta.getByRole("button", { name: "Consegnato in agenzia" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Il conto è cambiato mentre consegnavi" })).toContainText("Stampa quello nuovo e consegna quello.");
    await expect(carta).toContainText(`che finisce con ${TERZO.slice(-4)}`);
    await guarda(page, "p7d-foglio-da-ristampare");
    await page.setViewportSize(COMPUTER);
    const consegne = async () => (await prova.pool.query<{ come: string; giorno: string; finale: string }>(
      "select d.come, d.giorno::text, right(k.iban, 4) as finale from dove_si_paga d join conto_bancario k on k.id = d.conto_id order by d.creata_il",
    )).rows;
    expect(await consegne()).toEqual([]);
    await carta.getByRole("button", { name: "Consegnato in agenzia" }).click();
    await expect(page.getByText(/«Dove si paga» per .* consegnato a Luca Benassi\./)).toBeVisible();

    // Resta da fare per Anna, ed è scritto nella scheda della casa.
    await page.goto(`/lavoro/case/${ID_TIGLI}`);
    const inCasa = page.getByRole("region", { name: "«Dove si paga» da consegnare" });
    await expect(inCasa.getByRole("listitem").filter({ hasText: "Anna Galli" })).toContainText("Da ridare: il foglio che ha è di prima");
    await expect(inCasa.getByRole("listitem").filter({ hasText: "Luca Benassi" })).toContainText("Consegnato il 03/03/2027, al banco");
    await guarda(page, "p7d-casa-da-consegnare");
    await page.setViewportSize(COMPUTER);
    await inCasa.getByRole("link", { name: "Apri «Al banco» di Anna Galli" }).click();
    const diAnna = page.getByRole("region", { name: /^Da chiudere con Anna Galli/ });
    await diAnna.locator("summary").filter({ hasText: "Comunicato in un altro modo" }).first().click();
    const altroModo = diAnna.getByRole("form", { name: /comunicato in un altro modo$/ });
    await altroModo.getByRole("button", { name: "Segna che è arrivato così" }).click();
    await expect(altroModo).toContainText("Scegli come.");
    await guarda(page, "p7d-in-un-altro-modo");
    await page.setViewportSize(COMPUTER);
    await altroModo.getByLabel(/raccomandata/i).check();
    await altroModo.getByLabel("Che giorno").fill("2027-03-03");
    await altroModo.getByRole("button", { name: "Segna che è arrivato così" }).click();
    await expect(page.getByText(/«Dove si paga» per .* Anna Galli/).first()).toBeVisible();
    await guarda(page, "p7d-anna-comunicato");
    expect(await consegne()).toEqual([
      { come: "in-agenzia", giorno: "2027-03-03", finale: TERZO.slice(-4) },
      { come: "raccomandata", giorno: "2027-03-03", finale: TERZO.slice(-4) },
    ]);
    await page.setViewportSize(COMPUTER);
    await page.goto(`/lavoro/case/${ID_TIGLI}`);
    await expect(page.getByRole("region", { name: "«Dove si paga» da consegnare" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "«Dove si paga»" })).toContainText("raccomandata");
    // In «Registrato oggi» per Anna non c'è scritto «al banco». Il database ha l'ora vera: i fatti di qui diventano del giorno della storia.
    await prova.pool.query("begin; set local session_replication_role = replica; update fatto set il = '2027-03-03T09:00:00Z' where tipo in ('conto-scritto', 'dove-si-paga-consegnato') and il > now() - interval '1 hour'; commit");
    await page.goto("/lavoro/coda");
    const riga = page.getByRole("link").filter({ hasText: "«Dove si paga»" }).filter({ hasText: "raccomandata" });
    await expect(riga.first()).toBeVisible();
    await expect(riga.first()).not.toContainText("banco");
    await schermata(page, "p7d-registrato-oggi");
  });

  test("Sara cambia il conto, e non scrive sopra quello di un'altra; quelli di prima restano, senza l'IBAN intero", async ({ page, context }) => {
    await page.setViewportSize(TELEFONO);
    await saraEntra(page, context);
    const scrivi = async (iban: string) => {
      await foglio(page).getByLabel("IBAN nuovo").fill(iban);
      await foglio(page).getByLabel("Ho controllato il documento d'identità di Marta Ferri").check();
      await foglio(page).getByLabel("Nell'app della banca, sul suo telefono").check();
      await foglio(page).getByRole("button", { name: "Cambia il conto" }).click();
    };
    await page.goto(`/lavoro/persone/${MARTA}?foglio=conto`);
    await cambiaDaUnAltroComputer(PRIMO);
    const prima = await conti();
    await scrivi(SECONDO);
    await expect(foglio(page)).toContainText("Mentre scrivevi è cambiato qualcosa");
    await expect(foglio(page)).toContainText(`Il conto di adesso finisce con ${PRIMO.slice(-4)}.`);
    expect(await conti()).toBe(prima);
    await guarda(page, "p7d-cambiato-intanto");
    await scrivi(SECONDO);
    await expect(page.getByText("Conto cambiato. Rileggilo qui sotto insieme, un gruppo alla volta.")).toBeVisible();
    await expect(page.getByRole("region", { name: "«Dove si paga» con questo conto va ridato a chi paga qui" })).toContainText("Luca Benassi, Anna Galli");
    expect(await conti()).toBe(prima + 1);
    await guarda(page, "p7d-conto-cambiato");
    await page.goto(`/lavoro/persone/${MARTA}`);
    const carta = page.getByRole("region", { name: "Conto per i bonifici" });
    await carta.locator("summary").click();
    await expect(carta).toContainText(`IBAN che finisce con ${TERZO.slice(-4)}`);
    await guarda(page, "p7d-conti-di-prima");
  });
});
