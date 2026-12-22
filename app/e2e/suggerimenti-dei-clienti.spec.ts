import { expect, type Page, test } from "@playwright/test";
import {
  apriLaPersona,
  benvenutoVisto,
  chiediIlCodice,
  database,
  saraEntra,
  senzaErroriDiAccessibilita,
  ultimoCodice,
} from "./aiuto.ts";

// I cinque suggerimenti dei clienti simulati alla fine delle fondamenta (ticket «Revisione dell'attivazione in ufficio»,
// proposta 7, scelta dell'utente del 19/12/2026; DESIGN.md, «Accesso» e «Cambio di email e cellulare al banco»), nel
// browser, sull'app costruita (build-prova) e su Via dei Tigli 14. I codici si leggono nella pagina della prova.
const PAOLO = "paolo.gentile@esempio.it";
const ANNA = "anna.galli@esempio.it";
const GIORGIO = "giorgio.valli@esempio.it";
const MARTA = "marta.ferri@esempio.it";
const VECCHIO = "+393475550101";
const NUOVO = "+393475550182";

test.use({ baseURL: "http://localhost:3100" });

// Marta torna con il numero di sempre e senza cambi in corso, prima e dopo: la storia 3 cambia lo stesso numero.
async function martaComePrima() {
  await database(async (db) => {
    const marta = "(select id from account where email = $1)";
    for (const tabella of ["sessione", "cambio_di_recapito"]) {
      await db.query(`delete from ${tabella} where account_id = ${marta}`, [MARTA]);
    }
    await db.query("delete from verifica where identificativo in ($1, $2)", [`phone-number-otp-${VECCHIO}`, `phone-number-otp-${NUOVO}`]);
    await db.query("update account set cellulare = $2, cellulare_verificato = true, fermato_il = null where email = $1", [
      MARTA,
      VECCHIO,
    ]);
  });
}

test.beforeAll(async () => {
  await database(async (db) => {
    await db.query("delete from sms_del_giorno; delete from limite_richieste");
    await db.query("delete from limite_di_accesso where account_id in (select id from account where email = any($1))", [
      [PAOLO, ANNA, GIORGIO, MARTA],
    ]);
  });
  await martaComePrima();
  // Paolo il benvenuto lo trova nella storia 2 del pezzo 4: qui è già passato.
  await benvenutoVisto([PAOLO], true);
});

test.afterAll(async () => {
  await martaComePrima();
  await benvenutoVisto([PAOLO], false);
});

// Un cliente entra con il codice; la posta è un'altra pagina, come il telefono accanto.
async function entra(pagina: Page, email: string) {
  const posta = await pagina.context().newPage();
  await pagina.goto("/entra");
  await chiediIlCodice(pagina, email);
  await pagina.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, email));
  await pagina.getByRole("button", { name: "Entra" }).click();
  await expect(pagina).toHaveURL(/\/casa$/);
  await posta.close();
}

test.describe("I suggerimenti dei clienti simulati", () => {
  test("1. dopo «Esci» la pagina d'entrata dice che Connetto si è chiuso e che per rientrare serve un codice", async ({ page }) => {
    await entra(page, PAOLO);
    await page.getByRole("link", { name: "Profilo" }).click();
    await page.getByRole("button", { name: "Esci" }).click();
    await expect(page).toHaveURL(/\/entra\?uscita=1$/);
    await expect(page.getByText("Connetto si è chiuso su questo dispositivo. Per rientrare serve un codice.")).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    // Detto una volta: dopo «Chiedi il codice» resta solo il passo del codice.
    await chiediIlCodice(page, PAOLO);
    await expect(page.getByText("Connetto si è chiuso su questo dispositivo.", { exact: false })).toHaveCount(0);
  });

  test("2. dopo «Chiedi il codice» il fuoco è nel campo del codice", async ({ page }) => {
    await page.goto("/entra");
    await chiediIlCodice(page, ANNA);
    await expect(page.getByLabel("Codice di 6 cifre")).toBeFocused();
  });

  test("3. nel cambio al banco il numero di prima, coperto, accanto a quello nuovo mentre Sara lo scrive", async ({ page, context }) => {
    await saraEntra(page, context);
    await apriLaPersona(page, "Ferri", "Marta Ferri");
    await page.getByRole("region", { name: "Accesso" }).getByRole("link", { name: "Cambia il cellulare" }).click();
    const cambia = page.getByRole("dialog", { name: "Cambia il numero di Marta Ferri" });
    const campo = cambia.getByLabel("Numero nuovo");
    await expect(cambia.getByText("Prima: 347 •••• 101", { exact: true })).toBeVisible();
    await campo.fill("347 555 0182");
    await expect(cambia.getByText("Prima: 347 •••• 101 → nuovo: 347 555 0182", { exact: true })).toBeVisible();
    await expect(campo).toHaveAccessibleDescription("Prima: 347 •••• 101 → nuovo: 347 555 0182");
    await senzaErroriDiAccessibilita(page);
  });

  test("4. con un codice del cambio in attesa, la pagina di Marta dice da quando e fino a quando, e «Continua il cambio»", async ({
    page,
    context,
  }) => {
    await saraEntra(page, context);
    await apriLaPersona(page, "Ferri", "Marta Ferri");
    const carta = page.getByRole("region", { name: "Accesso" });
    await expect(carta.getByText(/^Un codice per il numero nuovo/)).toHaveCount(0);
    await carta.getByRole("link", { name: "Cambia il cellulare" }).click();
    const cambia = page.getByRole("dialog", { name: "Cambia il numero di Marta Ferri" });
    await cambia.getByRole("checkbox", { name: "Ho controllato il documento d'identità di Marta Ferri" }).check();
    await cambia.getByLabel("Numero nuovo").fill("347 555 0182");
    await cambia.getByRole("button", { name: "Manda il codice" }).click();
    await expect(cambia.getByText("Il codice è partito verso 347 555 0182.", { exact: false })).toBeVisible();

    // Sara chiude e torna alla pagina di Marta più tardi: il codice partito non si perde.
    await apriLaPersona(page, "Ferri", "Marta Ferri");
    const attesa = carta.getByText(/^Un codice per il numero nuovo è partito alle/);
    // La riga del design: «Un codice per il numero nuovo è partito alle 18:15 e vale fino alle 18:25. Continua il cambio»,
    // con «Continua il cambio» sotto la frase.
    await expect(attesa).toHaveText(/^Un codice per il numero nuovo è partito alle \d{2}:\d{2} e vale fino alle \d{2}:\d{2}\.$/);
    const [, ora, minuti, oraFine, minutiFine] = /(\d{2}):(\d{2}) e vale fino alle (\d{2}):(\d{2})/.exec((await attesa.textContent()) ?? "") ?? [];
    const daMezzanotte = (o?: string, m?: string) => Number(o) * 60 + Number(m);
    expect((daMezzanotte(oraFine, minutiFine) - daMezzanotte(ora, minuti) + 1440) % 1440).toBe(10);
    await senzaErroriDiAccessibilita(page);

    // Difetto basso della revisione della 2c, corretto nella 2d: chiuso il foglio, il fuoco torna su «Continua il
    // cambio», da dove era partito, e non su «Cambia».
    const continua = carta.getByRole("link", { name: "Continua il cambio" });
    await continua.click();
    await expect(cambia).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cambia).toHaveCount(0);
    await expect(continua).toBeFocused();
    // Revisione OCR della 2d: chiuso con «Indietro», il foglio aperto da «Continua il cambio» non resta in memoria,
    // e il foglio aperto dopo da «Cambia il cellulare» riporta lì il fuoco.
    await continua.click();
    await expect(cambia).toBeVisible();
    await page.goBack();
    await expect(cambia).toHaveCount(0);
    const cambiaCellulare = carta.getByRole("link", { name: "Cambia il cellulare" });
    await cambiaCellulare.click();
    await expect(cambia).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cambia).toHaveCount(0);
    await expect(cambiaCellulare).toBeFocused();

    await continua.click();
    await expect(cambia.getByText("Il codice è partito verso 347 555 0182.", { exact: false })).toBeVisible();
    const posta = await context.newPage();
    await cambia.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, NUOVO, "codice-cambio"));
    await cambia.getByRole("button", { name: "Conferma il numero" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Numero cambiato" })).toBeVisible();
    await expect(carta.getByText(/^Un codice per il numero nuovo/)).toHaveCount(0);
  });

  test("5. un indirizzo /lavoro/… che non c'è: per un cliente la «Pagina non trovata» dei clienti", async ({ page, browser }) => {
    await entra(page, GIORGIO);
    const risposta = await page.goto("/lavoro/non-esiste");
    expect(risposta?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1, name: "Pagina non trovata" })).toBeVisible();
    await expect(page.getByText("Connetto", { exact: true })).toBeVisible();
    await expect(page.getByText("ƎE · spazio di lavoro")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Pagina iniziale" })).toHaveAttribute("href", "/");
    await senzaErroriDiAccessibilita(page);

    // Chi lavora in agenzia vede invece la sua, con «Oggi».
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    expect((await sara.goto("/lavoro/non-esiste"))?.status()).toBe(404);
    await expect(sara.getByText("ƎE · spazio di lavoro")).toBeVisible();
    await expect(sara.getByRole("link", { name: "Oggi" })).toHaveAttribute("href", "/lavoro");
    await banco.close();
  });
});
