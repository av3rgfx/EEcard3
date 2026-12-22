import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  accendiAllOra,
  benvenutoVisto,
  clienteEntra,
  COMPUTER,
  database,
  guarda,
  nonEsceDiLato,
  saraEntra,
  schermata,
  senzaErroriDiAccessibilita,
  TELEFONO,
} from "./aiuto.ts";
import { alleOre, ilMese, meseEAnno, OGGI, piuGiorni, PRIMO } from "./giorni.ts";
import { togliElena, preparaElena, ELENA, ultimaRicevuta } from "./incassi.ts";
import { AGENZIA, CASA, CHIARA, ID_SARA, laNotte, LOCAZIONE, preparaIlPratello, togliIlPratello } from "./pratello.ts";

// Storia 2 del pezzo 5 in docs/storie-di-prova.md, «Il canone di Chiara scritto male, e la rete che cade»: nella sessione
// 5a i passi 2 e 3; nella 5b l'incasso, passi 1 e 4–6, con la rete che cade e Elena Riva all'altro computer. L'app è
// accesa con l'orologio di mercoledì 3 febbraio 2027, qui il 3 del mese prossimo (e2e/giorni.ts); febbraio l'ha aperto il
// lavoro notturno vero.
const IL_TRE = piuGiorni(PRIMO, 2);
const APP = "http://localhost:3103";
const MESE = ilMese(PRIMO);
const DOPO = `${piuGiorni(PRIMO, 31).slice(0, 7)}-01`;
const CORRETTO = `Corretto da ƎE il 3 ${MESE.toLowerCase()}: prima era 910,00 €.`;
const MARTA = "marta.ferri@esempio.it";
const CELLULARE = "347 555 0182";
const IN_RUBRICA = "+393475550182";

const cliente = async (browser: Browser, scritto: string, a = scritto) => {
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste"));
  const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
  await clienteEntra(pagina, scritto, a);
  await expect(pagina).toHaveURL(/\/casa$/);
  return pagina;
};
const foglioDi = (pagina: Page) => pagina.getByRole("dialog", { name: "Correggi il canone" });
const gruppo = (pagina: Page) => pagina.getByRole("region", { name: "Locazione" });

test.use({ baseURL: APP, viewport: COMPUTER });

test.describe("Pezzo 5, storia 2. Il canone di Chiara scritto male", () => {
  // Un passo dopo l'altro: ognuno trova il canone com'è rimasto.
  test.describe.configure({ mode: "serial" });
  let spegni = () => Promise.resolve();
  test.beforeAll(async () => {
    await preparaIlPratello();
    await database(async (db) => {
      await db.query("update locazione set oneri = 6000, giorno_di_scadenza = 5 where id = $1", [LOCAZIONE]);
      await db.query("update casa set attiva_dal = $2 where id = $1", [CASA, OGGI]);
      await db.query(
        `insert into account (tipo, persona_id, email, cellulare, cellulare_verificato, benvenuto_visto_il)
         values ('cliente', $1, 'chiara.monti@senza-email.invalid', $2, true, now())`,
        [CHIARA, IN_RUBRICA],
      );
      await db.query(
        `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id) values ($1, $2, 'inquilino', $4, $1, $3)`,
        [CHIARA, AGENZIA, ID_SARA, OGGI],
      );
    });
    await preparaElena();
    await benvenutoVisto([MARTA], true);
    laNotte(PRIMO);
    spegni = await accendiAllOra(alleOre(IL_TRE, "09:30"), 3103);
  });
  test.afterAll(async () => {
    await spegni();
    await togliIlPratello();
    await togliElena();
  });

  test("1. Al banco Connetto chiede 910,00 €, la cifra sbagliata; la legge anche Chiara", async ({ page, context, browser }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${CHIARA}`);
    const carta = page.getByRole("region", { name: /^Via del Pratello 12, int. 2/ });
    await expect(carta).toContainText(`910,00 €${meseConAnno(PRIMO)}, entro il 5`);
    await guarda(page, "p5-s2-1-al-banco");
    await page.setViewportSize(COMPUTER);
    await carta.getByRole("link", { name: "Registra l'incasso" }).click();
    await expect(page.getByLabel("Quanto ricevi in contanti")).toHaveValue("910,00");

    const chiara = await cliente(browser, CELLULARE, IN_RUBRICA);
    await expect(chiara.getByText("910,00 €", { exact: true })).toBeVisible();
    await expect(chiara.getByText(/^Corretto da/)).toHaveCount(0);
  });

  test("2. Sara corregge 850 in 880: vede prima che cosa cambia, senza motivo non si salva", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${CASA}`);
    await expect(page.getByRole("region", { name: "Storico" })).toHaveCount(0);
    const correggi = gruppo(page).getByRole("link", { name: "Correggi il canone" });
    await guarda(page, "p5-s2-2-scheda");
    await page.setViewportSize(COMPUTER);

    // Con la tastiera: si apre, si chiude rendendo il fuoco, si riapre.
    const foglio = foglioDi(page);
    await correggi.press("Enter");
    await expect(foglio).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(correggi).toBeFocused();
    await correggi.press("Enter");
    await expect(foglio.getByText("Un aumento (ISTAT o nuovo accordo) non si scrive da qui.")).toBeVisible();
    const cambia = foglio.getByRole("region", { name: "Che cosa cambia" });
    const salva = foglio.getByRole("button", { name: "Salva la correzione" });
    await expect(foglio.getByLabel("Canone", { exact: true })).toHaveValue("850,00");
    await expect(cambia).toContainText("Ancora niente: canone, oneri e giorno sono quelli di prima.");
    await guarda(page, "p5-s2-2-foglio");
    await page.setViewportSize(COMPUTER);

    // Uguale a prima, con il motivo: non si salva.
    await foglio.getByLabel("Motivo").fill("copiato male dal contratto");
    await salva.click();
    const uguale = foglio.getByRole("alert");
    await expect(uguale).toHaveText("Non hai cambiato niente: canone, oneri e giorno sono quelli di prima.");
    await expect(uguale).toBeFocused();

    // Appena un dato cambia l'avviso non è più vero, e sparisce.
    await foglio.getByLabel("Canone", { exact: true }).fill("88o");
    await expect(uguale).toHaveCount(0);
    await expect(cambia).toContainText("Scrivi canone, oneri e giorno: qui vedi che cosa cambia.");
    await foglio.getByLabel("Canone", { exact: true }).fill("880");
    await expect(cambia.getByRole("listitem")).toHaveText([`${meseConAnno(PRIMO)}: da 910,00 € a 940,00 €`, "I mesi dopo: 940,00 € entro il 5"]);
    await expect(cambia).toContainText(`I clienti leggono: «${CORRETTO}»`);
    // Al computer si vede tutto insieme: ciò che si scrive, che cosa cambia e il pulsante (revisione delle schermate, 5a).
    await foglio.evaluate((e) => { e.scrollTo(0, 0); });
    await expect(salva).toBeInViewport({ ratio: 1 });
    await foglio.getByLabel("Motivo").fill("");
    await salva.click();
    await expect(foglio.getByRole("alert")).toHaveText("C'è un campo da correggere: è segnato qui sotto.");
    await expect(foglio.getByLabel("Motivo")).toHaveAccessibleDescription(
      "Resta nello storico della casa: i clienti non lo leggono. Scrivi perché lo correggi, per esempio «copiato male dal contratto».",
    );
    // Quello che era scritto resta.
    await expect(foglio.getByLabel("Canone", { exact: true })).toHaveValue("880");
    await guarda(page, "p5-s2-2-senza-motivo");
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(page);
      await schermata(page, `p5-s2-2-senza-motivo-${String(width)}`);
    }
    await page.setViewportSize(COMPUTER);

    await foglio.getByLabel("Motivo").fill("copiato male dal contratto");
    await salva.click();
    const conferma = page.getByRole("status").filter({ hasText: "Canone corretto: da 910,00 € a 940,00 € al mese." });
    await expect(conferma).toBeFocused();
    await expect(foglio).toHaveCount(0);
    await expect(gruppo(page).getByText("880,00 €")).toBeVisible();
    const storico = page.getByRole("region", { name: "Storico" });
    await expect(storico).toContainText(`3 ${MESE.toLowerCase()} ${PRIMO.slice(0, 4)}, Sara Bianchi`);
    for (const riga of ["Canone da 850,00 € a 880,00 €", "In tutto da 910,00 € a 940,00 € al mese", "Motivo: copiato male dal contratto"]) {
      await expect(storico.getByText(riga)).toBeVisible();
    }
    await guarda(page, "p5-s2-3-storico");
    for (const width of [360, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(page);
      await schermata(page, `p5-s2-3-storico-${String(width)}`);
    }

    // Il quaderno: una riga in «Registrato oggi».
    await page.goto("/lavoro/coda");
    await senzaErroriDiAccessibilita(page);
  });

  test("3. Chiara e Marta leggono la cifra giusta e com'era prima, non il motivo", async ({ browser }) => {
    const chiara = await cliente(browser, CELLULARE, IN_RUBRICA);
    await expect(chiara.getByText("940,00 €", { exact: true })).toBeVisible();
    await expect(chiara.getByText(CORRETTO)).toBeVisible();
    await expect(chiara.getByText("copiato male")).toHaveCount(0);
    await guarda(chiara, "p5-s2-3-chiara");
    for (const width of [360, 768]) {
      await chiara.setViewportSize({ width, height: 900 });
      await nonEsceDiLato(chiara);
      await schermata(chiara, `p5-s2-3-chiara-${String(width)}`);
    }
    const marta = await cliente(browser, MARTA);
    await marta.getByRole("link", { name: /^Via del Pratello 12/ }).click();
    await expect(marta.getByText(CORRETTO)).toBeVisible();
    await expect(marta.getByText("Dopo il pagamento ti arrivano 940,00 €, meno il compenso di ƎE.")).toBeVisible();
    await expect(marta.getByText("copiato male")).toHaveCount(0);
    await guarda(marta, "p5-s2-3-marta");
  });

  test("chi salva per secondo, con la pagina aperta da prima, rilegge i dati nuovi e chi li ha scritti", async ({ page, context }) => {
    await saraEntra(page, context);
    const altra = await context.newPage();
    await altra.goto(`/lavoro/case/${CASA}?foglio=canone`);
    await page.goto(`/lavoro/case/${CASA}?foglio=canone`);
    await foglioDi(page).getByLabel("Si paga entro il giorno").fill("10");
    await foglioDi(page).getByLabel("Motivo").fill("riletto il contratto");
    await expect(foglioDi(page).getByRole("region", { name: "Che cosa cambia" }).getByRole("listitem").first()).toHaveText(
      `${meseConAnno(PRIMO)}: 940,00 € entro il 10, non più il 5`,
    );
    await foglioDi(page).getByRole("button", { name: "Salva la correzione" }).click();
    await expect(page.getByText("Giorno corretto: si paga entro il 10, non più il 5.")).toBeVisible();

    await foglioDi(altra).getByLabel("Canone", { exact: true }).fill("890");
    await foglioDi(altra).getByLabel("Motivo").fill("copiato male anche qui");
    await foglioDi(altra).getByRole("button", { name: "Salva la correzione" }).click();
    const avviso = foglioDi(altra).getByRole("alert");
    await expect(avviso).toHaveText(
      `Intanto Sara Bianchi ha corretto il canone il 3 ${MESE.toLowerCase()}: ora è 940,00 € al mese, entro il 10. Qui sotto ci sono i dati nuovi: se non sono ancora giusti, correggili.`,
    );
    await expect(avviso).toBeFocused();
    await expect(foglioDi(altra).getByLabel("Canone", { exact: true })).toHaveValue("880,00");
    await expect(foglioDi(altra).getByLabel("Si paga entro il giorno")).toHaveValue("10");
    await guarda(altra, "p5-s2-secondo");
    expect(await database(async (db) => (await db.query("select 1 from versione_del_canone where locazione_id = $1", [LOCAZIONE])).rowCount)).toBe(2);
  });

  // La rete del banco: «cade» finché non torna. L'invio in corso arriva al server o no, ma la sua risposta si perde.
  const laRete = async (pagina: Page) => {
    const rete = { ceLa: true, linvioArriva: true, invii: 0 };
    await pagina.route("**/incasso*", async (route) => {
      if (route.request().method() === "POST") {
        rete.invii += 1;
        if (!rete.ceLa && rete.linvioArriva) await route.fetch();
      }
      await (rete.ceLa ? route.continue() : route.abort("internetdisconnected"));
    });
    return rete;
  };
  const quantiIncassi = () =>
    database(async (db) => (await db.query<{ importo: number }>("select importo from incasso where locazione_id = $1 order by registrato_il", [LOCAZIONE])).rows.map((r) => r.importo));
  const registra = (pagina: Page) => pagina.getByRole("button", { name: "Registra l'incasso" });
  const ANNO = PRIMO.slice(0, 4);
  let modulo = "";

  test("4–6. Sara preme due volte e cade la rete: un incasso solo. Elena, all'altro computer, legge chi l'ha già registrato", async ({ page, context, browser }) => {
    await ultimaRicevuta(ANNO, 1);
    await saraEntra(page, context);
    const altroComputer = await browser.newContext({ baseURL: APP, viewport: COMPUTER });
    const elena = await altroComputer.newPage();
    await saraEntra(elena, altroComputer, ELENA);
    for (const pagina of [page, elena]) {
      await pagina.goto(`/lavoro/persone/${CHIARA}`);
      await pagina.getByRole("link", { name: "Registra l'incasso" }).click();
      await expect(pagina.getByRole("checkbox", { name: new RegExp(`^${meseConAnno(PRIMO)}`) })).toBeChecked();
      await expect(pagina.getByLabel("Quanto ricevi in contanti")).toHaveValue("940,00");
    }
    await guarda(page, "p5-s2-4-modulo");
    await page.setViewportSize(COMPUTER);

    const rete = await laRete(page);
    rete.ceLa = false;
    modulo = page.url();
    await registra(page).dblclick();
    const controllo = page.getByRole("status").filter({ hasText: "Controllo se l'incasso è registrato…" });
    await expect(controllo).toBeFocused();
    await expect(registra(page)).toHaveCount(0);
    await guarda(page, "p5-s2-4-controllo");
    await page.setViewportSize(COMPUTER);
    rete.ceLa = true;
    const titolo = page.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta n. 2/${ANNO}` });
    await expect(titolo).toBeFocused();
    expect(rete.invii).toBe(1);
    expect(page.url()).toBe(modulo);
    await expect(page.getByText("940,00 €", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Registrato da Sara Bianchi alle 9:\d\d\.$/)).toBeVisible();
    await expect(page.getByText(/stampa|PDF/i)).toHaveCount(0);
    await guarda(page, "p5-s2-4-registrato");

    // 5. Elena aveva già la pagina aperta.
    await registra(elena).click();
    const avviso = elena.getByRole("alert");
    await expect(avviso).toContainText(new RegExp(`^${MESE} è già pagato: l'ha registrato Sara Bianchi alle 9:\\d\\d, ricevuta n\\.\\s2/${ANNO}\\.`));
    await expect(avviso).toBeFocused();
    await guarda(elena, "p5-s2-5-gia-pagato");
    await elena.setViewportSize(COMPUTER);
    await avviso.getByRole("link", { name: /^Apri l'incasso/ }).click();
    await expect(elena.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta n. 2/${ANNO}` })).toBeFocused();
    await altroComputer.close();

    // 6. Un incasso solo, anche ricaricando e tornando indietro.
    await page.setViewportSize(COMPUTER);
    await page.reload();
    await expect(titolo).toBeVisible();
    await page.getByRole("link", { name: "Torna alla persona" }).click();
    await expect(page.getByText("Nessun mese da pagare")).toBeVisible();
    await guarda(page, "p5-s2-6-tutto-pagato");
    await page.goBack();
    await expect(titolo).toBeVisible();
    // «Registrato oggi» della coda conta con l'orologio del database, che qui non è quello della storia: tests/incasso.test.ts.
    expect(await quantiIncassi()).toEqual([94000]);
  });

  test("la rete cade prima che l'invio arrivi: «Non è registrato: riprova», con lo stesso numero di modulo", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/persone/${CHIARA}`);
    await page.getByRole("link", { name: "Incassa in anticipo" }).click();
    // Il mese che viene non è già spuntato: il pulsante dice perché è spento, anche da tastiera.
    const mese = page.getByRole("checkbox", { name: new RegExp(`^${meseConAnno(DOPO)}`) });
    await expect(mese).not.toBeChecked();
    await expect(registra(page)).toHaveAttribute("aria-disabled", "true");
    await expect(registra(page)).toHaveAccessibleDescription("Spunta il mese che paga.");
    await guarda(page, "p5-s2-anticipo");
    await page.setViewportSize(COMPUTER);
    await registra(page).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Spunta il mese che paga." })).toBeVisible();
    await mese.press("Space");
    await expect(page.getByLabel("Quanto ricevi in contanti")).toHaveValue("940,00");
    // Stessa casa, stesso giorno, stessa cifra: un avviso, e si può registrare.
    await expect(page.getByRole("status").filter({ hasText: `Oggi per questa casa c'è già un incasso di 940,00 €, ricevuta n. 2/${ANNO}.` })).toBeVisible();
    await expect(registra(page)).not.toHaveAttribute("aria-disabled", "true");
    await guarda(page, "p5-s2-uguale");
    await page.setViewportSize(COMPUTER);

    const rete = await laRete(page);
    rete.ceLa = false;
    rete.linvioArriva = false;
    const prima = page.url();
    await registra(page).press("Enter");
    await expect(page.getByText("Controllo se l'incasso è registrato…")).toBeVisible();
    rete.ceLa = true;
    const avviso = page.getByRole("alert");
    await expect(avviso).toHaveText("Non è registrato: riprova. La rete si è interrotta prima che arrivasse.");
    await expect(avviso).toBeFocused();
    expect(await quantiIncassi()).toEqual([94000]);
    await guarda(page, "p5-s2-riprova");
    // Cade una seconda volta: si controlla di nuovo.
    rete.ceLa = false;
    await page.getByRole("button", { name: "Riprova" }).click();
    await expect(page.getByText("Controllo se l'incasso è registrato…")).toBeVisible();
    rete.ceLa = true;
    await expect(avviso).toBeFocused();
    expect(await quantiIncassi()).toEqual([94000]);
    await page.getByRole("button", { name: "Riprova" }).click();
    // Il numero 3: quello che non è arrivato non ne ha usato uno.
    await expect(page.getByRole("heading", { level: 1, name: `Incasso registrato · ricevuta n. 3/${ANNO}` })).toBeFocused();
    expect(page.url()).toBe(prima);
    expect(await quantiIncassi()).toEqual([94000, 94000]);
  });

  test("con due mesi già pagati, «Correggi il canone» dice che restano com'erano", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${CASA}?foglio=canone`);
    const foglio = foglioDi(page);
    await foglio.getByLabel("Canone", { exact: true }).fill("890");
    const cambia = foglio.getByRole("region", { name: "Che cosa cambia" }).getByRole("listitem");
    await expect(cambia.first()).toHaveText(new RegExp(`^${MESE} e ${ilMese(DOPO).toLowerCase()} ${DOPO.slice(0, 4)}: già pagati, restano di 940,00 € al mese $`));
    await expect(cambia.nth(1)).toHaveText("I mesi dopo: 950,00 € entro il 10");
    await expect(foglio.getByText(/^I clienti leggono/)).toHaveCount(0);
    await guarda(page, "p5-s2-mesi-pagati");
  });

  test("il mese dopo si apre con la cifra e il giorno giusti", async () => {
    laNotte(DOPO);
    const mesi = await database(
      async (db) =>
        (
          await db.query<{ scadenza: string; totale: number }>(
            `select v.scadenza::text, v.canone + v.oneri as totale from canone_del_mese k cross join lateral versioni_del_mese(k.id) v
             where k.locazione_id = $1 and k.mese = $2`,
            [LOCAZIONE, DOPO],
          )
        ).rows,
    );
    expect(mesi).toEqual([{ scadenza: piuGiorni(DOPO, 9), totale: 94000 }]);
  });
});

function meseConAnno(giorno: string) {
  return meseEAnno(giorno).replace(/^./, (l) => l.toUpperCase());
}
