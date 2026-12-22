import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { apriLaPersona, benvenutoVisto, chiediIlCodice, clienteEntra, database, nonEsceDiLato, saraEntra, senzaErroriDiAccessibilita } from "./aiuto.ts";
import { OGGI } from "./giorni.ts";
import { AGENZIA, CASA, LOCAZIONE, MARTA, preparaIlPratello, togliIlPratello } from "./pratello.ts";

// Difetti trovati nei controlli di fine pezzo 4 (sessione 4e, 22/12/2026) con il giro delle larghezze e i dati limite, e
// con i clienti simulati. Ognuna di queste prove è stata vista rossa prima della correzione.
const EMAIL_DI_MARTA = "marta.ferri@esempio.it";

test.use({ baseURL: "http://localhost:3100" });

const testoAlDoppio = (pagina: Page) => pagina.addStyleTag({ content: "html { font-size: 200% !important; }" });

// Le iniziali stanno dentro il loro cerchietto: con il testo al 200% il cerchio restava di 36 px e le lettere ne uscivano.
async function inizialiNelCerchio(pagina: Page, lettere: string) {
  const cerchio = pagina.getByRole("banner").locator("[aria-hidden=true]", { hasText: new RegExp(`^${lettere}$`) });
  const [largo, testo] = await cerchio.evaluate((e) => {
    const scritta = document.createRange();
    scritta.selectNodeContents(e);
    return [e.getBoundingClientRect().width, scritta.getBoundingClientRect().width] as const;
  });
  expect(testo).toBeLessThan(largo - 8);
}

test("con il testo al 200% le iniziali del cliente restano nel cerchietto", async ({ page }) => {
  await benvenutoVisto([EMAIL_DI_MARTA], true);
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste"));
  await page.setViewportSize({ width: 360, height: 780 });
  await clienteEntra(page, EMAIL_DI_MARTA);
  await expect(page).toHaveURL(/\/casa$/);
  await testoAlDoppio(page);
  await inizialiNelCerchio(page, "MF");
  await nonEsceDiLato(page);
});

// Marta simulata, con il testo ingrandito, ha perso il tablet: i pulsanti della conferma restavano sotto le schede in
// basso, e la frase parlava solo del telefono, mentre il codice arriva anche nella posta. Lei e Chiara hanno toccato due
// volte il cerchietto con le iniziali, che non apriva niente.
test("dal cerchietto si apre il profilo; «Esci da tutti i dispositivi» mostra subito i suoi pulsanti e parla anche della posta", async ({ page }) => {
  await benvenutoVisto([EMAIL_DI_MARTA], true);
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste"));
  await page.setViewportSize({ width: 360, height: 740 });
  await clienteEntra(page, EMAIL_DI_MARTA);
  const cerchietto = page.getByRole("banner").getByRole("link", { name: "Marta Ferri, il tuo profilo" });
  expect((await cerchietto.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await cerchietto.click();
  await expect(page).toHaveURL(/\/profilo$/);
  await page.addStyleTag({ content: "html { font-size: 150% !important; }" });
  await page.getByRole("link", { name: "Esci da tutti i dispositivi" }).click();
  await expect(page.getByRole("heading", { name: "Uscire da tutti i dispositivi?" })).toBeFocused();
  await expect(page.getByText("Se hai perso un dispositivo che riceve i codici, per SMS o email, non basta: chiama ƎE, che ferma l'accesso.")).toBeVisible();
  const schede = await page.getByRole("navigation", { name: "Le tue pagine" }).boundingBox();
  const pulsante = await page.getByRole("button", { name: "Esci da tutti" }).boundingBox();
  expect((pulsante?.y ?? 0) + (pulsante?.height ?? 0)).toBeLessThanOrEqual(schede?.y ?? 0);
});

// Chiara simulata: con il codice via SMS sopra c'è un numero, non un indirizzo.
test("«Il codice non arriva?» parla del numero a chi lo riceve via SMS, dell'indirizzo a chi lo riceve via email", async ({ page }) => {
  await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste"));
  for (const [scritto, cosa] of [["348 555 0199", "il numero"], ["nessuno.qui@esempio.it", "l'indirizzo"]] as const) {
    await page.goto("/entra");
    if (cosa === "l'indirizzo") await page.getByRole("button", { name: "Cambia email o cellulare" }).click();
    await chiediIlCodice(page, scritto);
    await page.getByText("Il codice non arriva?").click();
    await expect(page.getByText(`Controlla ${cosa} qui sopra: se non è quello lasciato in agenzia, cambialo.`)).toBeVisible();
  }
});

test.describe("nello spazio di lavoro", () => {
  const SOCIETA = randomUUID();
  const togli = () =>
    database(async (db) => {
      await db.query("begin");
      await db.query("alter table rappresentante disable trigger rappresentanza_conservata");
      await db.query("delete from rappresentante where societa_id = $1", [SOCIETA]);
      await db.query("alter table rappresentante enable trigger rappresentanza_conservata");
      await db.query("delete from societa where id = $1", [SOCIETA]);
      await db.query("commit");
    });
  test.afterAll(togli);

  test("a 320 px con il testo al 200% l'intestazione resta nella pagina; il collegamento alla società è alto almeno 44 px", async ({ page, context }) => {
    await database(async (db) => {
      await db.query(
        `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
         values ($1, $2, 'Alfa del Limite S.r.l.', '05555565000', 'Via Riva di Reno', '41', 'Bologna')`,
        [SOCIETA, AGENZIA],
      );
      await db.query(
        `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del)
         values ($1, $2, $3, '2026-03-01', 'visura-camerale', '2026-03-01')`,
        [SOCIETA, MARTA, AGENZIA],
      );
    });
    await saraEntra(page, context);
    await page.setViewportSize({ width: 390, height: 844 });
    await apriLaPersona(page, "Ferri", "Marta Ferri");
    const collegamento = page.getByRole("region", { name: "Cosa vede Marta in Connetto" }).getByRole("link", { name: /^Alfa del Limite/ });
    expect((await collegamento.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.setViewportSize({ width: 320, height: 700 });
    await testoAlDoppio(page);
    await inizialiNelCerchio(page, "SB");
    await nonEsceDiLato(page);
  });
});

test.describe("Via del Pratello 12, attiva", () => {
  test.beforeAll(preparaIlPratello);
  test.afterAll(togliIlPratello);

  // Sara simulata: con tutto il resto già scritto, il rimborso di 96 € all'anno non aveva più un posto; l'avviso di
  // ricontrollare stava in cima al foglio, lontano da «Salva».
  test("a casa attiva il rimborso dell'assicurazione si aggiunge anche dopo tutto il resto", async ({ page, context }) => {
    await database(async (db) => {
      await db.query("update proprieta set regime_fiscale = 'cedolare' where casa_id = $1", [CASA]);
      await db.query(
        `update locazione set oneri = 6000, giorno_di_scadenza = 5, stipula = $2, durata_mesi = 48, registro = 'annuale', registrazione = 'n. 1234 serie 3T', istat = 0, deposito = 0
         where id = $1`,
        [LOCAZIONE, OGGI],
      );
      await db.query("update casa set attiva_dal = $2 where id = $1", [CASA, OGGI]);
    });
    await saraEntra(page, context);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/lavoro/case/${CASA}`);
    const locazione = page.getByRole("region", { name: "Locazione" });
    await expect(locazione.getByText("da inserire")).toHaveCount(0);
    await expect(locazione.getByText("Casa attiva. Si aggiunge il rimborso dell'assicurazione, se il contratto lo prevede. Canone, oneri e giorno si correggono; il resto per ora non si cambia da qui.")).toBeVisible();
    await locazione.getByRole("link", { name: "Aggiungi il rimborso dell'assicurazione" }).click();
    const foglio = page.getByRole("dialog", { name: "Aggiungi il rimborso dell'assicurazione" });
    await expect(foglio.getByText("resta «da inserire»")).toHaveCount(0);
    const importo = foglio.getByLabel("Rimborso dell'assicurazione (se c'è)");
    await expect(importo).toHaveAccessibleDescription("L'importo intero, da pagare nel mese scelto qui sotto.");
    await importo.fill("96");
    // Il mese con la tastiera, come chi non prende il mouse: passando oltre resta quello scelto.
    const mese = foglio.getByLabel("Mese del rimborso dell'assicurazione");
    await importo.press("Tab");
    await expect(mese).toBeFocused();
    await page.keyboard.type("Marz");
    await page.keyboard.press("Tab");
    await expect(mese).toHaveValue("3");
    await senzaErroriDiAccessibilita(page);
    const salva = foglio.getByRole("button", { name: "Salva" });
    const avviso = foglio.getByText("Ricontrolla prima di salvare: a casa attiva quello che scrivi, per ora, non si cambia più da qui.");
    const [sopra, sotto] = [await avviso.boundingBox(), await salva.boundingBox()];
    expect((sotto?.y ?? 0) - ((sopra?.y ?? 0) + (sopra?.height ?? 0))).toBeLessThan(40);
    await salva.click();
    await expect(foglio).toHaveCount(0);
    await expect(locazione.getByText("96,00 €, a marzo")).toBeVisible();
    await expect(locazione.getByText("Casa attiva. Canone, oneri e giorno si correggono; il resto per ora non si cambia da qui.", { exact: true })).toBeVisible();
    await expect(locazione.getByRole("link", { name: /Aggiungi il rimborso|Completa la locazione/ })).toHaveCount(0);
  });
});
