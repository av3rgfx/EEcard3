import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import pg from "pg";

// Storia 1 di docs/storie-di-prova.md, nel browser, sull'app costruita (build-prova) e su Via dei Tigli 14.
// I codici si leggono nella pagina della prova, dove arrivano i messaggi del finto servizio.
const LUCA = "luca.benassi@esempio.it";

async function ultimoMessaggio(pagina: Page, a: string, tipo: "codice" | "avviso-accesso") {
  await pagina.goto("/prova/codici");
  return (await pagina.locator(`li[data-a="${a}"][data-tipo="${tipo}"]`).first().textContent()) ?? "";
}

async function ultimoCodice(pagina: Page, a: string) {
  const codice = /\b(\d{6})\b/.exec(await ultimoMessaggio(pagina, a, "codice"))?.[1];
  if (!codice) throw new Error(`nessun codice arrivato a ${a}`);
  return codice;
}

async function senzaErroriDiAccessibilita(pagina: Page) {
  const esito = await new AxeBuilder({ page: pagina })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(esito.violations).toEqual([]);
}

async function database<T>(fai: (client: pg.Client) => Promise<T>) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await fai(client);
  } finally {
    await client.end();
  }
}

test.describe("Storia 1. Luca entra con il codice, e qualcuno prova a indovinarlo", () => {
  test.describe.configure({ mode: "serial" });

  test("passi 1–5: Luca chiede il codice, torna dalla posta, sbaglia una volta ed entra", async ({ page, context }) => {
    // 1–2. Apre Connetto, scrive l'email e chiede il codice.
    await page.goto("/entra");
    await expect(page.getByRole("heading", { level: 1, name: "La tua casa, a portata di mano" })).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    // Il testo secondario è più piccolo e grigio (DESIGN.md, 14,5 px), non solo di un altro colore.
    const nota = page.getByText("Ricevi un codice via email o SMS. Niente password da ricordare.");
    await expect(nota).toHaveCSS("font-size", "14.5px");
    await expect(nota).toHaveCSS("color", "rgb(93, 85, 78)");
    await page.getByLabel("Email o numero di cellulare").fill(LUCA);
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(page.getByText(`Il codice di 6 cifre parte verso ${LUCA} se è l'email che hai lasciato in agenzia.`)).toBeVisible();

    // 3. Apre la posta e torna su Connetto: ritrova il campo del codice.
    const posta = await context.newPage();
    const codice = await ultimoCodice(posta, LUCA);
    await page.reload();
    await expect(page.getByLabel("Codice di 6 cifre")).toBeVisible();
    await senzaErroriDiAccessibilita(page);

    // 4. Un codice sbagliato: il conto onesto dei tentativi.
    await page.getByLabel("Codice di 6 cifre").fill(codice === "000000" ? "111111" : "000000");
    await page.getByRole("button", { name: "Entra" }).click();
    await expect(page.getByRole("alert")).toHaveText(
      "Il codice non corrisponde. Controlla l'ultimo messaggio arrivato: ogni nuovo codice sostituisce quello prima. Ti restano 2 tentativi con questo codice.",
    );
    await senzaErroriDiAccessibilita(page);

    // 5. Quello giusto: entra. Il benvenuto con la tessera e la casa arrivano nella 1.5.
    await page.getByLabel("Codice di 6 cifre").fill(codice);
    await page.getByRole("button", { name: "Entra" }).click();
    await expect(page).toHaveURL(/\/casa$/);
    await expect(page.getByRole("heading", { level: 1, name: "Ciao Luca" })).toBeVisible();

    // L'avviso dopo l'accesso è arrivato all'email di Luca.
    expect(await ultimoMessaggio(posta, LUCA, "avviso-accesso")).toContain("Non sei tu? Chiama ƎE.");
  });

  test("passo 6: un'email sconosciuta legge la stessa frase e non parte nessun codice", async ({ page }) => {
    await page.goto("/entra");
    await page.getByLabel("Email o numero di cellulare").fill("nessuno@esempio.it");
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(
      page.getByText("Il codice di 6 cifre parte verso nessuno@esempio.it se è l'email che hai lasciato in agenzia."),
    ).toBeVisible();
    await page.goto("/prova/codici");
    await expect(page.locator('li[data-a="nessuno@esempio.it"]')).toHaveCount(0);
  });

  test.fixme("passo 7: chi prova a indovinare sbaglia 5 volte, poi 10, e l'entrata con il codice si ferma (1.4b)", () => {});
  test.fixme("passo 8: Sara richiama Luca e riapre; Luca entra con un codice nuovo (1.4d)", () => {});

  test("passo 9: trenta giorni dopo serve un codice nuovo, e si torna alla pagina di prima", async ({ page, context }) => {
    await page.goto("/entra");
    await page.getByLabel("Email o numero di cellulare").fill("+39 349 555 0103");
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(page.getByText("parte verso 349 555 0103 se è il numero che hai lasciato in agenzia")).toBeVisible();
    const posta = await context.newPage();
    await page.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, "+393495550103"));
    await page.getByRole("button", { name: "Entra" }).click();
    await expect(page).toHaveURL(/\/casa$/);

    // Passano 30 giorni: la sessione è scaduta.
    await database((db) =>
      db.query(
        "update sessione set scade_il = now() - interval '1 second' where account_id = (select a.id from account a join persona p on p.id = a.persona_id where p.nome = 'Luca' and p.cognome = 'Benassi')",
      ),
    );
    await page.goto("/casa");
    await expect(page).toHaveURL(/\/entra\?torna=%2Fcasa$/);
    await expect(page.getByText("Per sicurezza ogni 30 giorni serve un codice nuovo. Poi torni dove eri.")).toBeVisible();
    await page.getByLabel("Email o numero di cellulare").fill(LUCA);
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(page.getByText(`parte verso ${LUCA}`)).toBeVisible();
    await page.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, LUCA));
    await page.getByRole("button", { name: "Entra" }).click();
    await expect(page).toHaveURL(/\/casa$/);

    // Chi esce da sé, la volta dopo non legge dei 30 giorni.
    await page.getByRole("button", { name: "Esci" }).click();
    await expect(page).toHaveURL(/\/entra$/);
    await expect(page.getByText("Per sicurezza ogni 30 giorni serve un codice nuovo.")).toHaveCount(0);
    await page.goto("/casa");
    await expect(page).toHaveURL(/\/entra\?torna=%2Fcasa$/);
  });
});
