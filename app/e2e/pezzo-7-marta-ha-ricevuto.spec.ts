import { type Browser, expect, type Page, test } from "@playwright/test";
import { caricaViaDeiTigli, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import type { Operatore } from "../src/accesso/banco.server.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { aggiungiIlMese } from "../src/lavoro/mese-da-prima.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { arrivaIn, casaN, creaCasa } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, schermata, TELEFONO } from "./aiuto.ts";

// «Marta ha ricevuto» (pezzo 7, sessione 7e; docs/storie-di-prova.md, «Pezzo 7», storie 1, 2 e 4): il canone va sul conto di Marta, e chi
// abita la casa non fa niente. Martedì 9 marzo 2027 dalle 10, in un database suo che alla fine sparisce; ogni prova riparte da marzo non
// ancora confermato. Le stesse cose senza browser sono in tests/marta-ha-ricevuto.test.ts e tests/arrivo.test.ts. Solo dati inventati.
const APP = "http://localhost:3130";
const [MARZO, MARTA, LUCA, PAOLO] = ["2027-03-01", "marta.ferri@esempio.it", "luca.benassi@esempio.it", "paolo.gentile@esempio.it"] as const;
const LA_CASA = `/casa/${ID_TIGLI}`;
const FATTO = "Hai confermato 1.275,00 € per marzo, il 9 marzo. Lo vede anche ƎE.";
const DOPO_GLI_8_SECONDI = { timeout: 12_000 };

test.use({ baseURL: APP });
test.describe.configure({ timeout: 90_000 });
test.describe("«Ricevuto» di Marta, sul suo conto", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    const { pool, db } = prova;
    await applicaMigrazioni(db);
    await caricaViaDeiTigli(db);
    await pool.query("update account set benvenuto_visto_il = now()");
    await pool.query(`begin; set local session_replication_role = replica; truncate canone_del_mese cascade; update casa set attiva_dal = '${MARZO}';
      update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null; commit`);
    // Un'altra casa di Marta, in un altro affitto: «Le mie case» e «Da fare».
    await creaCasa(pool, 1, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    spegni = await accendiAllOra("2027-03-09T10:00:00+01:00", 3130);
  });
  // Ogni storia riparte senza soldi arrivati e senza i codici d'accesso chiesti da quelle prima.
  test.beforeEach(() => prova.pool.query("begin; set local session_replication_role = replica; truncate arrivo, parte_dell_incasso cascade; delete from limite_di_accesso; delete from limite_richieste; commit"));
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const arrivi = async () => (await prova.pool.query<{ importo: number }>("select importo::int as importo from arrivo order by registrato_il")).rows.map((r) => r.importo);
  const entra = async (browser: Browser, chi: string, indirizzo = LA_CASA) => {
    const contesto = await browser.newContext({ baseURL: APP, viewport: TELEFONO });
    const pagina = await contesto.newPage();
    await clienteEntra(pagina, chi);
    await pagina.waitForURL(/\/casa(\/|$)/);
    await pagina.goto(indirizzo);
    return pagina;
  };
  const ricevuto = (pagina: Page) => pagina.getByRole("button", { name: "Ricevuto", exact: true });
  const annulla = (pagina: Page) => pagina.getByRole("main").getByRole("button", { name: "Annulla" });
  const cifra = (pagina: Page) => pagina.getByRole("textbox", { name: "Quanto è arrivato sul conto?" });

  test("da «Da fare» alla casa: «Annulla» non manda niente, poi preme e lo leggono tutti", async ({ browser }) => {
    const marta = await entra(browser, MARTA, "/casa");
    await expect(marta.getByRole("heading", { name: "Da fare" })).toBeVisible();
    await guarda(marta, "p7-7e-le-mie-case");
    await marta.setViewportSize(TELEFONO);
    await marta.getByRole("listitem").filter({ hasText: "Via dei Tigli 14" }).filter({ hasText: "Hai visto i soldi" }).getByRole("link").click();
    await expect(marta).toHaveURL(new RegExp(LA_CASA));
    await expect(marta.getByRole("heading", { name: "Hai visto i soldi di marzo sul tuo conto?" })).toBeVisible();
    await guarda(marta, "p7-7e-da-confermare");
    // Su un telefono piccolo «Annulla» è tutto in vista, sopra la barra in basso.
    await marta.setViewportSize({ width: 360, height: 640 });
    const inviati: string[] = [];
    marta.on("request", (r) => {
      if (r.method() === "POST") inviati.push(r.url());
    });
    await ricevuto(marta).click();
    await expect(annulla(marta)).toBeFocused();
    await expect(annulla(marta)).toHaveAccessibleDescription(/Confermi 1\.275,00\s€ per marzo\./);
    const [bottone, barra] = [await annulla(marta).boundingBox(), await marta.getByRole("navigation").last().boundingBox()];
    expect((bottone?.y ?? 0) + (bottone?.height ?? 999)).toBeLessThanOrEqual(barra?.y ?? 0);
    await schermata(marta, "p7-7e-annulla");
    await annulla(marta).click();
    await expect(ricevuto(marta)).toBeFocused();
    await marta.waitForTimeout(8_500);
    expect(inviati).toEqual([]);
    expect(await arrivi()).toEqual([]);

    await ricevuto(marta).dblclick();
    const conferma = marta.getByRole("status").filter({ hasText: FATTO });
    await expect(conferma).toBeVisible(DOPO_GLI_8_SECONDI);
    await expect(conferma).toBeFocused();
    await expect(marta.getByRole("heading", { name: "Marzo è pagato" })).toBeVisible();
    await expect(marta.getByRole("heading", { name: "Hai visto i soldi di marzo sul tuo conto?" })).toHaveCount(0);
    await guarda(marta, "p7-7e-confermato");
    expect(inviati).toHaveLength(1);
    expect(await arrivi()).toEqual([127_500]);
    // Resta scritto anche riaprendo la pagina, senza la conferma verde.
    await marta.reload();
    await expect(marta.getByRole("main")).toContainText("Hai confermato 1.275,00 € il 9 marzo.");
    for (const [chi, nome] of [[LUCA, "luca"], [PAOLO, "paolo"]] as const) {
      const altri = await entra(browser, chi);
      await expect(altri.getByRole("heading", { name: "Marzo è pagato" })).toBeVisible();
      await expect(altri.getByRole("main")).toContainText("Marta Ferri ha confermato 1.275,00 € il 9 marzo.");
      await expect(ricevuto(altri)).toHaveCount(0);
      await guarda(altri, `p7-7e-dopo-${nome}`);
      await altri.context().close();
    }
    await marta.context().close();
  });

  test("«È arrivato di meno»: legge quanto manca prima di confermare, e per il resto dice se sono altri soldi", async ({ browser }) => {
    const marta = await entra(browser, MARTA);
    await marta.getByRole("link", { name: "È arrivato di meno" }).click();
    await expect(cifra(marta)).toBeFocused();
    await cifra(marta).pressSequentially("1300");
    await expect(marta.getByRole("main")).toContainText("Per marzo mancano 1.275,00 €: qui non si scrive di più. Se è arrivato di più, conferma il mese e chiama ƎE.");
    await guarda(marta, "p7-7e-di-meno-troppo");
    await cifra(marta).fill("1180");
    await expect(marta.getByRole("status").filter({ hasText: "mancano ancora" })).toContainText(/Per marzo mancano ancora\s*95,00\s€/);
    await cifra(marta).blur();
    await expect(cifra(marta)).toHaveValue("1.180,00");
    await guarda(marta, "p7-7e-di-meno");
    await cifra(marta).press("Enter");
    await expect(annulla(marta)).toHaveAccessibleDescription(/Confermi 1\.180,00\s€ per marzo\./);
    await expect(marta.getByRole("main").getByText("Hai confermato 1.180,00 € per marzo, il 9 marzo.")).toBeVisible(DOPO_GLI_8_SECONDI);
    await expect(marta.getByRole("heading", { name: "Vedi altri 95,00 € di marzo sul tuo conto?" })).toBeVisible();
    await guarda(marta, "p7-7e-resto");
    const luca = await entra(browser, LUCA);
    await expect(luca.getByRole("heading", { name: "Marzo: manca ancora una parte" })).toBeVisible();
    await guarda(luca, "p7-7e-resto-luca");
    await luca.context().close();

    await ricevuto(marta).click();
    const domanda = marta.getByRole("group", { name: "Questi sono altri soldi?" });
    await expect(domanda).toContainText("Hai già confermato 1.180,00 € per marzo, il 9 marzo.");
    await expect(domanda.getByText("Questi sono altri soldi?")).toBeFocused();
    await expect(marta.getByText("L'ultimo che hai confermato")).toHaveCount(0);
    await guarda(marta, "p7-7e-altri-soldi");
    await domanda.getByRole("button", { name: "No, sono gli stessi" }).click();
    await expect(ricevuto(marta)).toBeFocused();
    await marta.waitForTimeout(8_500);
    expect(await arrivi()).toEqual([118_000]);
    await ricevuto(marta).click();
    // Il tempo di leggerla: prima il tocco non conta.
    await marta.waitForTimeout(800);
    await domanda.getByRole("button", { name: "Sì, sono altri" }).click();
    await expect(annulla(marta)).toBeFocused();
    await expect(marta.getByRole("heading", { name: "Marzo è pagato" })).toBeVisible(DOPO_GLI_8_SECONDI);
    expect(await arrivi()).toEqual([118_000, 9_500]);
    await marta.context().close();
  });

  // Il pulsante sparisce sotto il dito e al suo posto compaiono le risposte: i tocchi dopo il primo non devono rispondere da soli, anche se
  // sono tre, o se il secondo arriva quando la domanda è già lì da mezzo secondo (sessione 7f).
  for (const [quali, attese] of [
    ["due tocchi, il secondo subito", [150]],
    ["due tocchi, il secondo dopo mezzo secondo", [550]],
    ["tre tocchi, uno ogni 450 ms", [450, 450]],
  ] as const) {
    test(`${quali}, in fondo a «Ricevuto»: non rispondono alla domanda «Questi sono altri soldi?»`, async ({ browser }) => {
      await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-08T08:42:00Z" });
      const marta = await entra(browser, MARTA);
      await expect(marta.getByRole("heading", { name: "Marzo è pagato" })).toBeVisible();
      await ricevuto(marta).scrollIntoViewIfNeeded();
      const dove = await ricevuto(marta).boundingBox();
      if (!dove) throw new Error("«Ricevuto» non si vede");
      const punto = { x: dove.x + dove.width / 2, y: dove.y + dove.height - 5 };
      const domanda = marta.getByRole("group", { name: "Questi sono altri soldi?" });
      const si = domanda.getByRole("button", { name: "Sì, sono altri" });
      // I tocchi partono dalla pagina, con il suo orologio: contati da qui, con la macchina lenta, l'intervallo non sarebbe quello.
      const sotto = await marta.evaluate(
        async ({ x, y, attese }) => {
          const tocca = () => {
            const li = document.elementFromPoint(x, y);
            li?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, clientX: x, clientY: y }));
            return li?.closest("button")?.textContent ?? "";
          };
          const toccati = [tocca()];
          for (const attesa of attese) {
            await new Promise((fatto) => setTimeout(fatto, attesa));
            toccati.push(tocca());
          }
          return toccati;
        },
        { ...punto, attese: [...attese] },
      );
      // In quel punto c'è davvero la risposta: se no la prova sarebbe verde senza guardare niente.
      expect(sotto).toEqual(["Ricevuto", ...attese.map(() => "Sì, sono altri")]);
      await expect(domanda).toContainText("Hai già confermato 1.275,00 € per marzo");
      await marta.waitForTimeout(8_500);
      await expect(domanda).toBeVisible();
      expect(await arrivi()).toEqual([127_500]);
      // Il pulsante non è mai spento: non c'è un perché da dire, e con Tab ci si arriva subito.
      await expect(si).toBeEnabled();
      // Chi la legge e risponde va avanti come prima.
      await si.click();
      await expect(annulla(marta)).toBeFocused();
      await marta.context().close();
    });
  }

  test("la domanda appena comparsa: «Sì, sono altri» si raggiunge subito con Tab", async ({ browser }) => {
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-08T08:42:00Z" });
    const marta = await entra(browser, MARTA);
    await ricevuto(marta).focus();
    // Nello stesso momento: il pulsante che c'era e quello che compare.
    const spento = await marta.evaluate(async () => {
      [...document.querySelectorAll("button")].find((b) => b.textContent === "Ricevuto")?.click();
      await new Promise((fatto) => setTimeout(fatto, 50));
      return [...document.querySelectorAll("button")].find((b) => b.textContent === "Sì, sono altri")?.disabled;
    });
    expect(spento).toBe(false);
    await marta.keyboard.press("Tab");
    await expect(marta.getByRole("button", { name: "Sì, sono altri" })).toBeFocused();
    await marta.context().close();
  });

  test("la rete cade dopo che il server ha registrato, con due telefoni: ne resta uno, e si legge ciò che è scritto", async ({ browser }) => {
    const marta = await entra(browser, MARTA);
    const computer = await browser.newContext({ baseURL: APP, viewport: COMPUTER, storageState: await marta.context().storageState() });
    const altra = await computer.newPage();
    await altra.goto(LA_CASA);
    let ceLa = false;
    let invii = 0;
    await marta.route("**/casa/**", async (route) => {
      if (route.request().method() === "POST") {
        invii += 1;
        if (!ceLa) await route.fetch();
      }
      await (ceLa ? route.continue() : route.abort("internetdisconnected"));
    });
    await ricevuto(marta).click();
    await expect(marta.getByRole("status").filter({ hasText: "Controllo se il «Ricevuto» è arrivato…" })).toBeVisible(DOPO_GLI_8_SECONDI);
    await guarda(marta, "p7-7e-controllo");
    // Intanto, dall'altro telefono che ha ancora la pagina di prima.
    await ricevuto(altra).click();
    const perche = altra.getByRole("alert").filter({ hasText: "Non si è registrato niente di nuovo" });
    await expect(perche).toHaveText(/per marzo hai già confermato 1\.275,00\s€ alle 10:0\d\./, DOPO_GLI_8_SECONDI);
    await expect(perche).toBeFocused();
    await expect(altra.getByRole("heading", { name: "Marzo è pagato" })).toBeVisible();
    await guarda(altra, "p7-7e-gia-confermato");
    ceLa = true;
    await expect(marta.getByRole("main").getByText(FATTO)).toBeVisible(DOPO_GLI_8_SECONDI);
    expect(invii).toBe(1);
    expect(await arrivi()).toEqual([127_500]);
    for (const pagina of [marta, altra]) await pagina.context().close();
  });

  test("la rete cade prima che arrivi: lo dice, e premendo di nuovo ne parte uno solo; senza rete il pulsante aspetta", async ({ browser }) => {
    const marta = await entra(browser, MARTA);
    await marta.route("**/casa/**", (route) => (route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue()));
    await ricevuto(marta).click();
    const perche = marta.getByRole("alert").filter({ hasText: "Non è registrato: la rete si è interrotta prima che arrivasse." });
    await expect(perche).toBeVisible({ timeout: 20_000 });
    expect(await arrivi()).toEqual([]);
    await guarda(marta, "p7-7e-non-arrivato");
    await marta.unroute("**/casa/**");
    // Senza rete non parte niente, nemmeno alla fine degli 8 secondi.
    await ricevuto(marta).click();
    await expect(perche).toHaveCount(0);
    await marta.context().setOffline(true);
    await expect(ricevuto(marta)).toHaveAttribute("aria-disabled", "true", DOPO_GLI_8_SECONDI);
    await marta.context().setOffline(false);
    await expect(ricevuto(marta)).not.toHaveAttribute("aria-disabled", "true");
    expect(await arrivi()).toEqual([]);
    await ricevuto(marta).click();
    await expect(marta.getByRole("main").getByText(FATTO)).toBeVisible(DOPO_GLI_8_SECONDI);
    expect(await arrivi()).toEqual([127_500]);
    await marta.context().close();
  });

  test("ƎE scrive una parte mentre la pagina è aperta: niente si registra, si legge che cosa è cambiato e si conferma la cifra nuova", async ({ browser }) => {
    const marta = await entra(browser, MARTA);
    await ricevuto(marta).click();
    const sara = (await prova.pool.query<{ id: string }>("select id from account_di_lavoro limit 1")).rows[0]?.id ?? "";
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 50_000]], daLavoro: sara, il: "2027-03-09T08:30:00Z" });
    const perche = marta.getByRole("alert").filter({ hasText: "mentre la pagina era aperta" });
    await expect(perche).toContainText(/ƎE ha già scritto 500,00\s€ alle 9:30/, DOPO_GLI_8_SECONDI);
    await expect(perche).toBeFocused();
    await expect(marta.getByRole("heading", { name: "Vedi altri 775,00 € di marzo sul tuo conto?" })).toBeVisible();
    await guarda(marta, "p7-7e-cambiato");
    expect(await arrivi()).toEqual([50_000]);
    await marta.context().close();
  });

  test("senza JavaScript: la domanda al posto degli 8 secondi, «di meno» con il resto prima di confermare, e gli errori", async ({ browser }) => {
    const con = await entra(browser, MARTA);
    const senza = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await con.context().storageState() })).newPage();
    await senza.goto(LA_CASA);
    await senza.getByRole("link", { name: "È arrivato di meno" }).click();
    await cifra(senza).fill("1300");
    await senza.getByRole("button", { name: "Continua" }).click();
    await expect(senza.getByRole("main")).toContainText("Per marzo mancano 1.275,00 €: qui non si scrive di più.");
    await cifra(senza).fill("1180");
    await senza.getByRole("button", { name: "Continua" }).click();
    await expect(senza.getByRole("main")).toContainText(/Per marzo mancano ancora\s*95,00\s€/);
    await schermata(senza, "p7-7e-senza-js-di-meno");
    await senza.getByRole("button", { name: "Conferma 1.180,00 €" }).click();
    await expect(senza.getByRole("main")).toContainText("Hai confermato 1.180,00 € per marzo, il 9 marzo.");
    await ricevuto(senza).click();
    await expect(senza.getByRole("main")).toContainText("Conferma solo se questi sono altri soldi.");
    await schermata(senza, "p7-7e-senza-js-altri");
    await senza.getByRole("button", { name: "Sì, sono altri soldi" }).click();
    await expect(senza.getByRole("heading", { name: "Marzo è pagato" })).toBeVisible();
    expect(await arrivi()).toEqual([118_000, 9_500]);
    for (const pagina of [con, senza]) await pagina.context().close();
  });

  // Per ultima: aggiunge una casa a Marta.
  test("un mese da prima di Connetto ancora aperto si legge prima di confermare quello dopo", async ({ browser }) => {
    const { pool, db } = prova;
    await creaCasa(pool, 2, { dovePaga: "bonifico-proprietario", dal: "2027-01-01", attivaDal: "2027-02-10" });
    const operatore = await pool.query<Operatore>(
      `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
      [idDi("operatore")],
    );
    expect(await aggiungiIlMese(db, operatore.rows[0] as Operatore, casaN(2), { mese: "2027-02-01", canone: "850,00", oneri: "60,00" }, new Date("2027-02-11T10:00:00+01:00"))).toMatchObject({ esito: "aggiunto" });
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    const marta = await entra(browser, MARTA, `/casa/${casaN(2)}`);
    await expect(ricevuto(marta)).toBeVisible();
    await expect(marta.getByText("Resta aperto anche febbraio (910,00 €): se i soldi sono di febbraio, chiama ƎE.")).toBeVisible();
  });
});
