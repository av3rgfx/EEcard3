import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import AxeBuilder from "@axe-core/playwright";
import { type CDPSession, expect, type Locator, type Page, test } from "@playwright/test";
import pg from "pg";

// Storia 2 di docs/storie-di-prova.md, nel browser, sull'app costruita (build-prova) e su Via dei Tigli 14. La passkey
// la crea l'autenticatore virtuale di Chromium, che fa la parte del computer di Sara: verifica dell'utente (il PIN)
// compresa. Le passkey vogliono un nome per l'app, non un indirizzo come 127.0.0.1: qui l'app si apre come localhost.
const SARA = "sara.bianchi@ee-esempio.it";
const MANUTENZIONE = "manutenzione@esempio.it";
const COMANDO = fileURLToPath(new URL("../comandi/lavoro.ts", import.meta.url));

test.use({ baseURL: "http://localhost:3100" });

async function database<T>(fai: (client: pg.Client) => Promise<T>) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await fai(client);
  } finally {
    await client.end();
  }
}

async function senzaErroriDiAccessibilita(pagina: Page) {
  const esito = await new AxeBuilder({ page: pagina })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(esito.violations).toEqual([]);
}

async function messaggi(pagina: Page, a: string, tipo: string) {
  await pagina.goto("/prova/codici");
  return pagina.locator(`li[data-a="${a}"][data-tipo="${tipo}"]`);
}

// Quanti di quei messaggi sono arrivati da quando è cominciata questa storia: anche le storie 1 e 3 fanno entrare Sara
// con un invito, e le storie girano una dopo l'altra sullo stesso server (playwright.config.ts).
let inizio = "";
const arrivatiDopo = (righe: Locator) =>
  righe.evaluateAll(
    (elementi, dal) => elementi.filter((riga) => (riga.querySelector("time")?.getAttribute("datetime") ?? "") >= dal).length,
    inizio,
  );

// I comandi di chi gestisce Connetto, come li userebbe davvero.
function comando(...argomenti: string[]) {
  return execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", COMANDO, "--prova", ...argomenti], {
    encoding: "utf8",
  });
}

function invitoDalComando(email: string) {
  const uscita = comando("invito", email);
  const codice = /: ([A-Z0-9]{4}-[A-Z0-9]{4})$/m.exec(uscita)?.[1];
  if (!codice) throw new Error(`il comando non ha dato un invito: ${uscita}`);
  return codice;
}

// Il computer di Sara, o la chiavetta dell'agenzia: un autenticatore con impronta o PIN. Chi chiude la finestra del
// sistema non dà il PIN: il browser rifiuta come quando la finestra si chiude.
async function computer(
  cdp: CDPSession,
  { pin, trasporto = "internal" }: { pin: boolean; trasporto?: "internal" | "usb" },
) {
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: trasporto,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: pin,
      automaticPresenceSimulation: true,
    },
  });
  return authenticatorId;
}

// La pagina ha finito le sue richieste, compresa la ricarica dei dati che React Router fa dopo un invio.
type Router = { state: { revalidation: string; fetchers: Map<string, { state: string }> } };
function paginaFerma() {
  const router = (window as unknown as { __reactRouterDataRouter: Router }).__reactRouterDataRouter;
  return router.state.revalidation === "idle" && [...router.state.fetchers.values()].every((f) => f.state === "idle");
}

async function passkeyNel(cdp: CDPSession, authenticatorId: string) {
  return (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials;
}

test.describe("Storia 2. Sara entra la prima volta e poi ogni giorno", () => {
  test.describe.configure({ mode: "serial" });

  // La passkey del computer di Sara, per riaverla nella prova dopo (ogni prova ha un browser nuovo).
  let passkeyDelComputer: Awaited<ReturnType<typeof passkeyNel>>[number] | undefined;

  // Ogni giro parte da Sara senza passkey, inviti o sessioni: il database della prova resta fra un giro e l'altro. Dei
  // limiti si tolgono solo i conti degli indirizzi senza account (il passo 7), non quelli di Luca: la storia 1 può
  // girare insieme a questa. Il freno della libreria qui non conta: senza proxy fidato non legge l'indirizzo.
  test.beforeAll(async () => {
    inizio = new Date().toISOString();
    await database(async (db) => {
      for (const tabella of ["passkey", "invito", "sessione"]) {
        await db.query(`delete from ${tabella} where account_id in (select id from account where email = $1)`, [SARA]);
      }
      await db.query("delete from limite_di_accesso where impronta is not null");
    });
  });

  test("passi 1–8: l'invito, la passkey, la seconda più tardi, l'entrata del giorno dopo e l'ora senza uso", async ({
    page,
    context,
    browser,
  }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable", { enableUI: false });

    // 1. Chi gestisce crea l'invito con il comando e glielo detta.
    const invito = invitoDalComando(SARA);

    // 2. Sara apre la pagina di lavoro e scrive il codice, in minuscolo e con uno spazio, come capita.
    await page.goto("/lavoro");
    await expect(page).toHaveURL(/\/lavoro\/entra\?torna=%2Flavoro$/);
    await expect(page.getByRole("heading", { level: 1, name: "Entra in Connetto" })).toBeVisible();
    await expect(page.getByText("ƎE · spazio di lavoro")).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await page.getByRole("button", { name: "Primo accesso o dispositivo nuovo? Scrivi il codice d'invito" }).click();
    await page.getByLabel("Codice d'invito").fill(invito.toLowerCase().replace("-", " "));
    await page.getByRole("button", { name: "Continua" }).click();
    // Il saluto prende il fuoco: chi usa la tastiera o un lettore di schermo sa dove è arrivato.
    await expect(page.getByRole("heading", { level: 2, name: "Ciao Sara Bianchi, crea la tua passkey per Connetto" })).toBeFocused();
    await senzaErroriDiAccessibilita(page);

    // 3. Chiude per sbaglio la finestra del computer: niente passkey, l'invito vale ancora.
    const chiusa = await computer(cdp, { pin: false });
    await page.getByRole("button", { name: "Crea la passkey" }).click();
    await expect(
      page.getByText(
        /^La passkey non è stata creata\. Riprova: quando il computer lo chiede, usa l'impronta, il viso o il PIN\. L'invito vale ancora fino alle \d{1,2}:\d{2}\.$/,
      ),
    ).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId: chiusa });
    // Riprova e crea la passkey con il PIN.
    const pc = await computer(cdp, { pin: true });
    await page.getByRole("button", { name: "Crea la passkey" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "La passkey è pronta" })).toBeVisible();
    const [creata, ...altre] = await passkeyNel(cdp, pc);
    expect(altre).toHaveLength(0);
    expect(creata?.isResidentCredential).toBe(true);

    // 4. Alla seconda passkey sceglie «Più tardi»; in «Oggi» trova la fascia.
    await expect(
      page.getByText("Ora la seconda, sul tuo telefono o sulla chiavetta dell'agenzia: se questo computer si guasta, entri con quella."),
    ).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await page.getByRole("link", { name: "Più tardi" }).click();
    await expect(page).toHaveURL(/\/lavoro$/);
    await expect(page.getByRole("heading", { level: 1, name: "Oggi" })).toBeVisible();
    await expect(page.getByText("Hai una sola passkey: se perdi questo computer non entri.")).toBeVisible();
    await senzaErroriDiAccessibilita(page);

    // 5. A Sara e a chi gestisce arriva l'avviso, senza il codice dentro.
    const posta = await context.newPage();
    for (const a of [SARA, MANUTENZIONE]) {
      const avviso = await messaggi(posta, a, "invito-usato");
      expect(await arrivatiDopo(avviso)).toBe(1);
      await expect(avviso.first()).not.toContainText(invito);
    }
    await posta.close();
    // Lo stesso codice, scritto su un altro computer, non vale più.
    const altro = await browser.newContext({ baseURL: "http://localhost:3100" });
    const altraPagina = await altro.newPage();
    await altraPagina.goto("/lavoro/entra");
    await altraPagina.getByRole("button", { name: "Primo accesso o dispositivo nuovo? Scrivi il codice d'invito" }).click();
    await altraPagina.getByLabel("Codice d'invito").fill(invito);
    await altraPagina.getByRole("button", { name: "Continua" }).click();
    await expect(
      altraPagina.getByText("Questo invito non vale più: dura un'ora e si usa una volta. Chiedi un invito nuovo a chi gestisce Connetto."),
    ).toBeVisible();
    await expect(altraPagina.getByLabel("Codice d'invito")).toHaveAttribute("aria-invalid", "true");
    await senzaErroriDiAccessibilita(altraPagina);
    await altro.close();

    // 6. Martedì: il browser ha dimenticato la sessione, Sara entra con la passkey.
    await context.clearCookies();
    await page.goto("/lavoro");
    await expect(page).toHaveURL(/\/lavoro\/entra\?torna=%2Flavoro$/);
    await page.getByRole("button", { name: "Entra con la passkey" }).click();
    await expect(page).toHaveURL(/\/lavoro$/);
    await expect(page.getByRole("heading", { level: 1, name: "Oggi" })).toBeVisible();

    // 7. Scrive per prova la sua email nella pagina dei clienti: la risposta è quella di sempre, il codice non parte.
    await page.goto("/entra");
    await page.getByLabel("Email o numero di cellulare").fill(SARA);
    await page.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(page.getByText(`Il codice di 6 cifre parte verso ${SARA} se è l'email che hai lasciato in agenzia.`)).toBeVisible();
    await expect(await messaggi(page, SARA, "codice")).toHaveCount(0);

    // 8. Lascia aperta la pagina della seconda passkey. La pagina rinnova da sola le sue opzioni ogni 4 minuti, ma
    // non è uso: senza toccare nulla, passata l'ora, deve rientrare.
    await page.clock.install();
    await page.goto("/lavoro/passkey?torna=%2Flavoro");
    await expect(page.getByRole("button", { name: "Aggiungi la seconda passkey" })).toBeEnabled();
    const fermaDa = (minuti: number) =>
      database((db) =>
        db.query(
          "update sessione set ultimo_uso = now() - make_interval(mins => $2) where account_id in (select id from account where email = $1)",
          [SARA, minuti],
        ),
      );
    const minutiSenzaUso = () =>
      database(async (db) =>
        Number(
          (
            await db.query<{ minuti: string }>(
              "select floor(extract(epoch from now() - max(ultimo_uso)) / 60) as minuti from sessione where account_id in (select id from account where email = $1)",
              [SARA],
            )
          ).rows[0]?.minuti,
        ),
      );
    await fermaDa(57);
    const rinnovo = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/lavoro/passkey"));
    await page.clock.runFor(4 * 60_000);
    await rinnovo;
    await expect.poll(() => page.evaluate(paginaFerma)).toBe(true);
    expect(await minutiSenzaUso()).toBeGreaterThanOrEqual(57);
    await fermaDa(61);
    await page.clock.runFor(4 * 60_000);
    await expect(page).toHaveURL(/\/lavoro\/entra\?torna=.*&uscita=1$/);
    await expect(
      page.getByText("Per sicurezza, dopo un'ora senza usare Connetto si entra di nuovo. Poi torni alla pagina dove eri."),
    ).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await page.getByRole("button", { name: "Entra con la passkey" }).click();
    await expect(page).toHaveURL(/\/lavoro\/passkey\?torna=%2Flavoro$/);
    await expect(page.getByRole("heading", { level: 1, name: "Aggiungi la seconda passkey" })).toBeVisible();

    // Com'è ora, con il contatore delle entrate: una copia rimasta indietro sarebbe rifiutata come passkey clonata.
    passkeyDelComputer = (await passkeyNel(cdp, pc))[0];
  });

  test("dopo la storia: la seconda passkey sulla chiavetta, poi chi gestisce la toglie con il comando", async ({ page, context }) => {
    if (!passkeyDelComputer) throw new Error("serve la passkey della storia");
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable", { enableUI: false });
    const pc = await computer(cdp, { pin: true });
    await cdp.send("WebAuthn.addCredential", { authenticatorId: pc, credential: passkeyDelComputer });

    // Dalla fascia di «Oggi» alla seconda passkey, sulla chiavetta dell'agenzia.
    await page.goto("/lavoro/entra");
    await page.getByRole("button", { name: "Entra con la passkey" }).click();
    await expect(page).toHaveURL(/\/lavoro$/);
    await page.getByRole("link", { name: "Aggiungi la seconda." }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Aggiungi la seconda passkey" })).toBeVisible();
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId: pc });
    const chiavetta = await computer(cdp, { pin: true, trasporto: "usb" });
    await page.getByRole("button", { name: "Aggiungi la seconda passkey" }).click();
    await expect(page).toHaveURL(/\/lavoro$/);
    await expect(page.getByRole("heading", { level: 1, name: "Oggi" })).toBeVisible();
    await expect(page.getByText("Hai una sola passkey")).toHaveCount(0);
    const posta = await context.newPage();
    for (const a of [SARA, MANUTENZIONE]) await expect(await messaggi(posta, a, "passkey-aggiunta")).toHaveCount(1);
    await posta.close();

    // Chi gestisce toglie la seconda: la sessione si chiude e con la chiavetta non si entra più.
    const elenco = comando("passkey", SARA);
    expect(elenco).toMatch(/^ {2}1\. .+\n {2}2\. .+$/m);
    expect(comando("togli", SARA, "2")).toContain(`(prova) avviso «passkey-tolta» a ${SARA}`);
    await page.reload();
    await expect(page).toHaveURL(/\/lavoro\/entra\?torna=%2Flavoro$/);
    await page.getByRole("button", { name: "Entra con la passkey" }).click();
    await expect(
      page.getByText("L'entrata con la passkey non è riuscita. Riprova: quando il computer lo chiede, usa l'impronta, il viso o il PIN."),
    ).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await expect(page).toHaveURL(/\/lavoro\/entra/);
    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId: chiavetta });
  });
});
