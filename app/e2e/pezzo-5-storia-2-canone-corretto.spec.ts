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
import { AGENZIA, CASA, CHIARA, ID_SARA, laNotte, LOCAZIONE, preparaIlPratello, togliIlPratello } from "./pratello.ts";

// Storia 2 del pezzo 5 in docs/storie-di-prova.md, «Il canone di Chiara scritto male, e la rete che cade»: nella sessione
// 5a i passi 2 e 3, e del passo 1 la cifra sbagliata che Chiara legge; l'incasso (passi 1 e 4–6) arriva con la 5b. L'app è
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
    await benvenutoVisto([MARTA], true);
    laNotte(PRIMO);
    spegni = await accendiAllOra(alleOre(IL_TRE, "09:30"), 3103);
  });
  test.afterAll(async () => {
    await spegni();
    await togliIlPratello();
  });

  test("1. Chiara legge 910,00 €, la cifra sbagliata", async ({ browser }) => {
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
