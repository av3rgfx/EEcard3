import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import pg from "pg";
import { chiediIlCodice, saraEntra } from "./aiuto.ts";

// Storia 1 di docs/storie-di-prova.md, nel browser, sull'app costruita (build-prova) e su Via dei Tigli 14.
// I codici si leggono nella pagina della prova, dove arrivano i messaggi del finto servizio.
const LUCA = "luca.benassi@esempio.it";

async function ultimoMessaggio(pagina: Page, a: string, tipo: "codice" | "avviso-accesso" | "accesso-fermo") {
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

  // Ogni giro della storia parte senza limiti in corso: il database della prova resta fra un giro e l'altro.
  test.beforeAll(async () => {
    await database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste; delete from sms_del_giorno"));
  });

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

    // 5. Quello giusto: entra. Il benvenuto l'ha già visto (pezzo 4, sessione 4b).
    await page.getByLabel("Codice di 6 cifre").fill(codice);
    await page.getByRole("button", { name: "Entra" }).click();
    await expect(page).toHaveURL(/\/casa$/);
    // La sua casa, subito; il titolo è il fatto del mese, che cambia con il giorno vero.
    await expect(page.getByRole("main").getByText("Via dei Tigli 14, int. 3, Bologna", { exact: true })).toBeVisible();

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

  test("passo 7: chi prova a indovinare sbaglia 5 volte, poi 10, e l'entrata con il codice si ferma", async ({ browser }) => {
    // Un'altra persona, su un altro dispositivo: non ha la posta di Luca. La pagina dei messaggi serve solo alla
    // prova, per scrivere di sicuro un codice sbagliato.
    const suo = await browser.newContext();
    const page = await suo.newPage();
    const oracolo = await (await browser.newContext()).newPage();
    const sbagliato = async () => ((await ultimoCodice(oracolo, LUCA)) === "000000" ? "111111" : "000000");
    const riquadro = page.getByRole("alert");
    const prova = async (atteso: string) => {
      await page.getByLabel("Codice di 6 cifre").fill(await sbagliato());
      await page.getByRole("button", { name: "Entra" }).click();
      await expect(riquadro).toHaveText(atteso);
    };
    const NON_CORRISPONDE =
      "Il codice non corrisponde. Controlla l'ultimo messaggio arrivato: ogni nuovo codice sostituisce quello prima.";
    const codiceNuovo = async () => {
      await page.getByRole("button", { name: "Chiedi un codice nuovo" }).first().click();
      await expect(page.getByLabel("Codice di 6 cifre")).toBeVisible();
    };

    await page.goto("/entra");
    await page.getByLabel("Email o numero di cellulare").fill(LUCA);
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await prova(`${NON_CORRISPONDE} Ti restano 2 tentativi con questo codice.`);
    await prova(`${NON_CORRISPONDE} Ti resta 1 tentativo con questo codice.`);
    await prova("Questo codice non vale più dopo 3 tentativi.");
    await codiceNuovo();
    await prova(`${NON_CORRISPONDE} Ti resta 1 tentativo, poi una pausa di 15 minuti.`);

    // Al quinto errore di fila: la pausa, con l'ora scritta come la scrive Connetto.
    await page.getByLabel("Codice di 6 cifre").fill(await sbagliato());
    await page.getByRole("button", { name: "Entra" }).click();
    // Prima la risposta nella pagina, poi l'ora dal database: letta prima, la pausa potrebbe non esserci ancora.
    await expect(riquadro).toContainText("Troppi codici sbagliati di fila.");
    const alle = await database(async (db) => {
      const { rows } = await db.query<{ alle: string }>(
        "select to_char(date_trunc('minute', pausa_fino_al + interval '59.999 seconds') at time zone 'Europe/Rome', 'FMHH24:MI') as alle from limite_di_accesso where pausa_fino_al is not null",
      );
      return rows[0]?.alle ?? "";
    });
    await expect(riquadro).toHaveText(`Troppi codici sbagliati di fila. Per sicurezza puoi riprovare alle ${alle}.`);
    await expect(page.getByRole("button", { name: "Entra" })).toBeDisabled();
    await expect(page.getByText(`Torna attivo da solo alle ${alle}.`)).toBeVisible();
    await senzaErroriDiAccessibilita(page);

    // Passano i 15 minuti: chi prova a indovinare chiede un codice nuovo e sbaglia ancora, fino a 10 di fila.
    await database((db) =>
      db.query(
        "update limite_di_accesso set pausa_fino_al = now() - interval '1 second', codici_chiesti = array(select t - interval '16 minutes' from unnest(codici_chiesti) t)",
      ),
    );
    await page.reload();
    await page.getByText("Il codice non arriva?").click();
    await codiceNuovo();
    await prova(`${NON_CORRISPONDE} Ti restano 2 tentativi con questo codice.`);
    await prova(`${NON_CORRISPONDE} Ti resta 1 tentativo con questo codice.`);
    await prova("Questo codice non vale più dopo 3 tentativi.");
    await codiceNuovo();
    await prova(`${NON_CORRISPONDE} Ti resta 1 tentativo, poi l'entrata con il codice si ferma.`);
    await prova(
      "Per sicurezza l'entrata con il codice è ferma, dopo 10 codici sbagliati di fila. La riapre ƎE: chiama o passa in agenzia.",
    );
    await expect(page.getByRole("button", { name: "Entra" })).toHaveCount(0);
    // Nessun pulsante che ripeterebbe solo la frase: niente «Il codice non arriva?» con «Chiedi un codice nuovo».
    await expect(page.getByText("Il codice non arriva?")).toHaveCount(0);
    await senzaErroriDiAccessibilita(page);

    // A Luca arriva l'avviso. La voce in «Oggi» di Sara arriva con la 1.5.
    expect(await ultimoMessaggio(oracolo, LUCA, "accesso-fermo")).toContain("10 codici sbagliati di fila");

    // Anche chiedere un codice dice che l'entrata è ferma.
    await page.getByRole("button", { name: "Cambia email o cellulare" }).click();
    await page.getByLabel("Email o numero di cellulare").fill(LUCA);
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(riquadro).toHaveText(
      "Per sicurezza l'entrata con il codice è ferma, dopo 10 codici sbagliati di fila. La riapre ƎE: chiama o passa in agenzia.",
    );
    await suo.close();
  });

  test("passo 8: Sara richiama Luca e riapre; Luca entra con un codice nuovo", async ({ browser }) => {
    // Sara, al computer del banco, trova Luca in «Oggi», fra i fermi da soli, e apre la sua pagina: «Fermo da solo»,
    // con quando.
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    const fermi = sara.getByRole("region", { name: "Fermi da soli" });
    // Con la riga «chi è e dove» (decisione dell'utente del 19/12/2026): quale Luca Benassi è.
    const luca = fermi.getByRole("link", {
      name: /^Luca Benassi in affitto · Via dei Tigli 14, int\. 3, Bologna 10 codici sbagliati di fila · oggi alle \d{2}:\d{2}$/,
    });
    await expect(luca).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await luca.click();
    await expect(sara.getByRole("heading", { level: 1, name: "Luca Benassi" })).toBeVisible();
    const carta = sara.getByRole("region", { name: "Accesso" });
    await expect(carta.getByText("Fermo da solo")).toBeVisible();
    await expect(carta.getByText(/^10 codici sbagliati di fila · oggi alle \d{2}:\d{2}$/)).toBeVisible();
    await senzaErroriDiAccessibilita(sara);

    // Lo richiama al numero che ha in Connetto e riapre: il foglio le ricorda di controllare che sia lui.
    await sara.getByRole("link", { name: "Riapri l'accesso" }).click();
    const riapri = sara.getByRole("dialog", { name: "Riaprire l'accesso di Luca Benassi?" });
    await expect(riapri.getByText("Luca può entrare di nuovo con il codice.")).toBeVisible();
    await expect(
      riapri.getByText(
        "Prima di riaprire, controlla che sia davvero Luca: in agenzia con un documento, o richiamando il numero che ha in Connetto.",
      ),
    ).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await riapri.getByRole("button", { name: "Riapri l'accesso" }).click();
    await expect(sara.getByRole("status")).toHaveText("Accesso riaperto. Luca può entrare di nuovo con il codice.");
    await expect(carta.getByText("Attivo")).toBeVisible();
    await expect(sara.getByRole("region", { name: "Modifiche" }).getByRole("listitem").first()).toHaveText(
      /^Entrata con il codice riaperta da Sara Bianchi, oggi alle \d{2}:\d{2}\.$/,
    );
    await senzaErroriDiAccessibilita(sara);
    await banco.close();

    // Luca entra con un codice nuovo.
    const contesto = await browser.newContext({ baseURL: "http://localhost:3100" });
    const page = await contesto.newPage();
    const posta = await contesto.newPage();
    await page.goto("/entra");
    await chiediIlCodice(page, LUCA);
    await page.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, LUCA));
    await page.getByRole("button", { name: "Entra" }).click();
    await expect(page).toHaveURL(/\/casa$/);
    await contesto.close();
  });

  test("passo 9: trenta giorni dopo serve un codice nuovo, e si torna alla pagina di prima", async ({ page, context }) => {
    await page.goto("/entra");
    await page.getByLabel("Email o numero di cellulare").fill("+39 349 555 0103");
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(page.getByText("parte verso 349 555 0103 se è il numero che hai lasciato in agenzia")).toBeVisible();
    const posta = await context.newPage();
    await page.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, "+393495550103"));
    await page.getByRole("button", { name: "Entra" }).click();
    await expect(page).toHaveURL(/\/casa$/);

    // Passano 30 giorni: la sessione è scaduta, e il dispositivo ricorda quando è entrato.
    const dentro = (await context.cookies()).filter((c) => c.name === "connetto.era_dentro");
    expect(dentro).toHaveLength(1);
    await context.addCookies(dentro.map((c) => ({ ...c, value: String(Number(c.value) - 30 * 86_400_000) })));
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
    await page.getByRole("link", { name: "Profilo" }).click();
    await page.getByRole("button", { name: "Esci" }).click();
    await expect(page).toHaveURL(/\/entra\?uscita=1$/);
    await expect(page.getByText("Per sicurezza ogni 30 giorni serve un codice nuovo.")).toHaveCount(0);
    await page.goto("/casa");
    await expect(page).toHaveURL(/\/entra\?torna=%2Fcasa$/);
  });
});
