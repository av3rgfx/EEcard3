import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { AMBIENTE_DELLA_PROVA } from "../prova/ambiente-app.ts";
import { ibanInventato } from "../prova/iban-inventati.ts";
import { caricaLeSocieta, ID_GLICINI_8, ID_LOCAZIONE_GLICINI } from "../prova/societa-di-prova.ts";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { aGruppi } from "../src/lavoro/iban.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { accendiAllOra, clienteEntra, COMPUTER, dopoAverGuardato, guarda, saraEntra, TELEFONO } from "./aiuto.ts";
import { ELENA, giaPagati } from "./incassi.ts";

// Storia 3 del pezzo 7 (docs/storie-di-prova.md): Davide paga sul conto di ƎE, e mancano 10 euro. Il conto di ƎE lo scrive il comando di
// chi mantiene Connetto, e Davide lo copia in «Dove pagare» (sessione 7d). Lunedì 1°, venerdì 5 e lunedì 8 marzo 2027, in un database suo. Le regole, senza
// browser, sono in tests/bonifico.test.ts e tests/bonifico-che-cosa-si-legge.test.ts. Solo dati inventati.
const PORTA = 3117;
const APP = `http://localhost:${String(PORTA)}`;
const DAVIDE = "davide.russo@esempio.it";
const PERSONA_DAVIDE = "00000000-0000-4000-8000-000000000535";
const MARZO = "2027-03-01";
const IBAN_DI_EE = ibanInventato("EE 2027");

test.use({ baseURL: APP });

test.describe("Storia 3: il bonifico sul conto di ƎE", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  const quando = async (ora: string) => {
    await spegni();
    spegni = await accendiAllOra(ora, PORTA);
  };
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await caricaLeSocieta(db);
    // Il compenso della storia, 5% compresa IVA, e i mesi prima di marzo già pagati da tempo.
    await pool.query(`begin; set local session_replication_role = replica;
      update incarico set compenso_come = 'percentuale-canone-e-spese', compenso_valore = 500, compenso_iva = 'compresa' where casa_id = '${ID_GLICINI_8}'; commit`);
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    await giaPagati(ID_LOCAZIONE_GLICINI, PERSONA_DAVIDE, MARZO);
    await pool.query("update account set benvenuto_visto_il = now()");
    await pool.query("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('00000000-0000-4000-8000-0000000000e1', $1, 'Elena', 'Riva')", [ID_AGENZIA]);
    await pool.query("insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '00000000-0000-4000-8000-0000000000e1', $1, true)", [ELENA]);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const incassi = async () => (await prova.pool.query<{ importo: number; giorno: string; mezzo: string }>(`select importo, giorno::text, mezzo from incasso where giorno >= '${MARZO}' order by registrato_il`)).rows;
  const bottone = (pagina: Page) => pagina.getByRole("button", { name: "Registra il bonifico" });
  const perche = (pagina: Page) => pagina.locator("#perche-spento");
  const cliente = async (browser: Browser, chi: string) => {
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, chi);
    await expect(pagina).toHaveURL(/\/casa(\/|$)/);
    return pagina;
  };
  // Dalla ricerca per nome alla pagina di Davide, e da lì al modulo.
  const apriIlModulo = async (pagina: Page) => {
    await pagina.goto(`/lavoro/persone/${PERSONA_DAVIDE}`);
    await pagina.getByRole("link", { name: "Registra il bonifico" }).click();
    await expect(pagina.getByRole("heading", { level: 1, name: "Registra il bonifico" })).toBeVisible();
  };

  test("1. Lunedì 1° marzo Davide legge dove pagare, e che dopo il bonifico non deve fare altro", async ({ browser }) => {
    await quando("2027-03-01T09:00:00+01:00");
    // Finché manca, la frase di prima; poi il comando di chi mantiene Connetto lo scrive, con la verifica.
    const davide = await cliente(browser, DAVIDE);
    const dove = davide.getByRole("main");
    await expect(dove).toContainText("i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.");
    const comando = ["--disable-warning=ExperimentalWarning", fileURLToPath(new URL("../comandi/lavoro.ts", import.meta.url)), "iban-ee", "--intestatario", "ƎE Gestioni S.r.l."];
    const scrivi = (...altro: string[]) => execFileSync(process.execPath, [...comando, ...altro], { encoding: "utf8", input: `${IBAN_DI_EE}\n`, stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, ...AMBIENTE_DELLA_PROVA } });
    expect(() => scrivi("--chi", "Franco Sole")).toThrow(/Manca --verifica/);
    expect(scrivi("--chi", "Franco Sole", "--verifica", "Contratto del conto, letto con il titolare")).toContain("Davide Russo");
    await davide.reload();
    await expect(dove).toContainText("Dove pagare: con bonifico a ƎE");
    await expect(dove).toContainText("ƎE Gestioni S.r.l.");
    await expect(dove).toContainText(aGruppi(IBAN_DI_EE));
    await expect(dove).toContainText(/Affitto marzo 2027, Via dei Glicini 8/);
    await expect(dove).toContainText("ƎE non ti chiede mai per email o SMS di pagare su un altro conto.");
    await expect(dove).toContainText("Marzo: paghi entro venerdì 5");
    await expect(dove).toContainText("Se hai già fatto il bonifico non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi.");
    await expect(davide.getByText("Carica la contabile")).toHaveCount(0);
    await expect(davide.getByText(/in contanti/)).toHaveCount(0);
    await guarda(davide, "p7-s3-1-davide");
  });

  test("3 e 4. Venerdì 5 Sara registra i 790 € arrivati giovedì 4; preme due volte e cade la rete: uno solo", async ({ page, context, browser }) => {
    await quando("2027-03-05T10:00:00+01:00");
    await page.setViewportSize(COMPUTER);
    await saraEntra(page, context);
    const altroComputer = await browser.newContext({ baseURL: APP, viewport: COMPUTER });
    const elena = await altroComputer.newPage();
    await saraEntra(elena, altroComputer, ELENA);
    // Tutte e due aprono il modulo: Elena lo lascia aperto.
    for (const pagina of [page, elena]) await apriIlModulo(pagina);
    await expect(page.getByRole("checkbox", { name: /^Marzo 2027/ })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: /^Aprile 2027/ })).not.toBeChecked();
    await expect(page.getByLabel("Quanto è arrivato")).toHaveValue("");

    await page.getByLabel("Quanto è arrivato").fill("790,00");
    await expect(page.getByText("Mancheranno 10,00 €. L'incarico non ammette i parziali, ma questi soldi sono già arrivati: si registrano così, e il resto resta da pagare.")).toBeVisible();
    // Senza il giorno il pulsante è spento, e dice perché.
    await expect(bottone(page)).toHaveAttribute("aria-disabled", "true");
    await expect(perche(page)).toHaveText("Scrivi il giorno in cui è arrivato sul conto.");
    await guarda(page, "p7-s3-3-senza-giorno");
    await page.setViewportSize(COMPUTER);
    const giorno = page.getByLabel("Giorno in cui è arrivato sul conto");
    await giorno.fill("2027-03-06");
    await expect(perche(page)).toHaveText("Questo giorno non è ancora arrivato: ricontrolla la data sull'estratto conto.");
    // Più di quanto manca non si registra, e non si dice di scrivere un'altra cifra.
    await giorno.fill("2027-03-04");
    await page.getByLabel("Quanto è arrivato").fill("810,00");
    await expect(perche(page)).toContainText("Sono 10,00 € più di quanto manca: mancano 800,00 €. Non scrivere una cifra diversa da quella della banca.");
    await guarda(page, "p7-s3-3-di-piu");
    await page.setViewportSize(COMPUTER);
    await page.getByLabel("Quanto è arrivato").fill("790,00");
    await expect(perche(page)).toHaveCount(0);

    // La rete cade: l'invio arriva al server, la sua risposta no. Sara preme due volte.
    let ceLa = false;
    let invii = 0;
    await page.route("**/bonifico*", async (route) => {
      if (route.request().method() === "POST") {
        invii += 1;
        if (!ceLa) await route.fetch();
      }
      await (ceLa ? route.continue() : route.abort("internetdisconnected"));
    });
    await bottone(page).dblclick();
    await expect(page.getByText("Controllo se il bonifico è registrato…")).toBeVisible();
    await expect.poll(async () => (await incassi()).length).toBe(1);
    ceLa = true;
    const titolo = page.getByRole("heading", { level: 1, name: "Bonifico registrato · ricevuta n. 3/2027" });
    await expect(titolo).toBeVisible();
    await expect(titolo).toBeFocused();
    expect(invii).toBe(1);
    expect(await incassi()).toEqual([{ importo: 79000, giorno: "2027-03-04", mezzo: "bonifico" }]);
    const conferma = page.getByRole("main");
    await expect(conferma).toContainText("Arrivato sul conto di ƎE il 4 marzo 2027.");
    await expect(conferma).toContainText("Registrato da Sara Bianchi");
    await expect(conferma).toContainText("mancano 10,00 €");
    await expect(conferma).not.toContainText("Consegna il foglio a");
    await guarda(page, "p7-s3-4-registrato");

    // Elena, che aveva il modulo aperto da prima: legge chi l'ha già scritto, quando e quanto, e la sua cifra resta lì.
    await elena.getByLabel("Quanto è arrivato").fill("790,00");
    await elena.getByLabel("Giorno in cui è arrivato sul conto").fill("2027-03-04");
    await bottone(elena).click();
    const avviso = elena.getByRole("alert").filter({ hasText: "Intanto quanto manca è cambiato" });
    await expect(avviso).toContainText("Sara Bianchi");
    await expect(avviso).toContainText("790,00 €");
    await expect(avviso).toBeFocused();
    await expect(elena.getByLabel("Quanto è arrivato")).toHaveValue("790,00");
    await expect(elena.getByText("Questi soldi li hai già scritti?")).toBeVisible();
    await guarda(elena, "p7-s3-4-elena-insieme");
    expect(await incassi()).toHaveLength(1);
    await altroComputer.close();
  });

  test("5. Lunedì 8 Elena rilegge il conto: Connetto le dice che Sara l'ha già fatto, anche senza JavaScript", async ({ page, context, browser }) => {
    await quando("2027-03-08T10:00:00+01:00");
    await page.setViewportSize(COMPUTER);
    await saraEntra(page, context, ELENA);
    // Questa volta parte dalla casa: «Annulla» torna lì.
    await page.goto(`/lavoro/case/${ID_GLICINI_8}`);
    await page.getByRole("link", { name: "Registra il bonifico" }).click();
    await page.getByLabel("Quanto è arrivato").fill("790,00");
    await page.getByLabel("Giorno in cui è arrivato sul conto").fill("2027-03-04");
    const domanda = page.getByRole("group", { name: "Questi soldi li hai già scritti?" });
    await expect(domanda).toContainText("790,00 € con un bonifico arrivato il 4 marzo, per marzo 2027");
    await expect(domanda).toContainText("Da Davide Russo · scritto da Sara Bianchi il 5 marzo · ricevuta n. 3/2027");
    await expect(domanda.getByRole("checkbox", { name: "Sono altri soldi" })).not.toBeChecked();
    await expect(perche(page)).toHaveText("Guarda i soldi già scritti qui sopra. Se questi sono altri, spunta «Sono altri soldi»; se sono gli stessi, non registrarli.");
    await guarda(page, "p7-s3-5-elena");
    await page.setViewportSize(COMPUTER);

    // Senza JavaScript il pulsante c'è: la stessa risposta la dà il server, e ciò che ha scritto resta.
    const senza = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await context.storageState() })).newPage();
    await senza.goto(page.url());
    await senza.getByLabel("Quanto è arrivato").fill("10,00");
    await senza.getByLabel("Giorno in cui è arrivato sul conto").fill("2027-03-04");
    await bottone(senza).click();
    await expect(senza.getByRole("group", { name: "Questi soldi li hai già scritti?" })).toContainText("scritto da Sara Bianchi");
    await expect(perche(senza)).toContainText("se sono gli stessi, non registrarli.");
    await expect(senza.getByLabel("Quanto è arrivato")).toHaveValue("10,00");
    expect(await incassi()).toHaveLength(1);

    // Anche la conferma torna da dove si è partiti.
    const [suo] = (await prova.pool.query<{ id: string }>("select id from incasso where importo = 79000")).rows;
    await senza.goto(page.url().replace(/modulo=[^&]+/, `modulo=${suo?.id ?? ""}`));
    await expect(senza.getByRole("heading", { level: 1 })).toContainText("Bonifico registrato");
    await expect(senza.getByRole("link", { name: "Torna alla casa" })).toHaveAttribute("href", `/lavoro/case/${ID_GLICINI_8}`);
    await senza.close();

    await dopoAverGuardato(page);
    await page.getByRole("link", { name: "Annulla" }).click();
    await expect(page).toHaveURL(new RegExp(`/lavoro/case/${ID_GLICINI_8}$`));
  });

  test("6. Davide legge che mancano 10 €, Andrea che 750,50 € lo aspettano; Giulia niente", async ({ browser }) => {
    const davide = await cliente(browser, DAVIDE);
    const casa = davide.getByRole("main");
    await expect(casa).toContainText("Marzo: manca ancora una parte");
    await expect(casa).toContainText("10,00 €");
    await expect(casa).toContainText("790,00 € pagati con bonifico, arrivato a ƎE giovedì 4 marzo. Ricevuta n. 3/2027.");
    await expect(casa).toContainText("Se hai già mandato anche il resto non devi fare altro");
    await expect(casa).toContainText(aGruppi(IBAN_DI_EE));
    await guarda(davide, "p7-s3-6-davide");
    await davide.goto("/ricevute");
    await davide.getByRole("link", { name: /Marzo/ }).first().click();
    await expect(davide.getByRole("main")).toContainText("con bonifico, arrivato sul conto di ƎE giovedì 4 marzo 2027");
    await guarda(davide, "p7-s3-6-davide-ricevuta");

    const andrea = await cliente(browser, "andrea.conti@esempio.it");
    await andrea.goto(`/casa/${ID_GLICINI_8}`);
    await expect(andrea.getByRole("main")).toContainText("Marzo: pagato in parte");
    await expect(andrea.getByRole("main")).toContainText("750,50 €");
    await expect(andrea.getByRole("main")).toContainText("ti aspettano in agenzia");
    await guarda(andrea, "p7-s3-6-andrea");

    const giulia = await cliente(browser, "giulia.neri@esempio.it");
    expect((await giulia.goto(`/casa/${ID_GLICINI_8}`))?.status()).toBe(404);
    await expect(giulia.locator("body")).not.toContainText("790,00");
    expect(await incassi()).toHaveLength(1);
  });
});
