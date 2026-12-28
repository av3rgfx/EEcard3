import { randomUUID } from "node:crypto";
import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli.ts";
import type { Operatore } from "../src/accesso/banco.server.ts";
import { applicaMigrazioni, type Database } from "../src/db.server.ts";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server.ts";
import { ilRiepilogo } from "../src/lavoro/consegna.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, incassaIn, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, saraEntra, TELEFONO, toccaLiStesso } from "./aiuto.ts";

// Due tocchi veloci nello stesso punto (pezzo 7, sessione 7m; voci 19, 48, 44 e 27 di docs/PIANO.md). Ciò che compare sotto il dito, al posto
// di ciò che si è toccato, per un momento non ascolta: «Annulla» dopo «Ricevuto», «Ricevuto» dopo «Annulla», «Torna alla casa» dopo «Registra».
// E chi ha guardato e preme davvero ci riesce al primo tocco. Martedì 9 marzo 2027 dalle 10. Case, soldi e persone inventati.
const APP = "http://localhost:3141";
// Due consegne con bonifico di venerdì 5, con la loro contabile, scritte come le scrive l'app.
async function inviaDaEE(db: Database, case_: number[]) {
  const { rows } = await db.$client.query<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = '${idDi("operatore")}'`,
  );
  const [sara] = rows;
  if (!sara) throw new Error("manca Sara");
  for (const n of case_) {
    const dove = { casaId: casaN(n), modulo: randomUUID() };
    const letta = await paginaDellaConsegna(db, sara, dove, "2027-03-05");
    if (!letta || letta.registrata) throw new Error("niente da consegnare");
    const ora = letta.daConsegnare;
    const contabile = await db.$client.query<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, '%PDF-finto') returning id", [casaN(n), ID_AGENZIA, sara.accountDiLavoroId]);
    const campi = { incassi: ora.incassi.map((i) => i.id), visto: "", fattura: "12/2027", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "bonifico" as const, contabile: contabile.rows[0]?.id ?? "", preferenza: ora.preferenza ?? ("agenzia" as const), conto: ora.conto?.id ?? "" };
    expect(await registraLaConsegna(db, sara, dove, { ...campi, visto: ilRiepilogo(ora, campi).visto }, new Date("2027-03-05T10:00:00+01:00"))).toEqual({ esito: "registrato" });
  }
}
const MARZO = "2027-03-01";
const MARTA = "marta.ferri@esempio.it";
const IL_TEMPO_DI_LEGGERE = 900;
const GLI_8_SECONDI = 8_600;

test.use({ baseURL: APP });
test.describe.configure({ timeout: 60_000 });
test.describe("due tocchi veloci nello stesso punto, dal telefono", () => {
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
    // Dalla 1 alla 4 si paga a Marta; la 5 e la 6 pagano a ƎE, che le ha mandato i soldi con un bonifico; la 7, la 8 e la 9 sono da registrare.
    // La 10 e l'11 sono come la 4 e la 6.
    for (const n of [1, 2, 3, 4, 10]) await creaCasa(pool, n, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    for (const n of [5, 6, 7, 8, 9, 11]) await creaCasa(pool, n, { dovePaga: n === 8 ? "bonifico-ee" : "agenzia", dal: MARZO, attivaDal: MARZO });
    await db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
    for (const n of [5, 6, 9, 11]) await incassaIn(pool, n, { parti: [[MARZO, 91_000]], giorno: "2027-03-03" });
    await inviaDaEE(db, [5, 6, 11]);
    spegni = await accendiAllOra("2027-03-09T10:00:00+01:00", 3141);
  });
  test.beforeEach(() => prova.pool.query("begin; set local session_replication_role = replica; delete from limite_di_accesso; delete from limite_richieste; commit"));
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });

  const quanti = async (testo: string, ...valori: string[]) => (await prova.pool.query<{ n: number }>(testo, valori)).rows[0]?.n;
  const arrivi = (casa: number) => quanti("select count(*)::int as n from arrivo a join locazione l on l.id = a.locazione_id where l.casa_id = $1", casaN(casa));
  const confermate = (casa: number) => quanti("select count(*)::int as n from conferma_della_consegna f join consegna c on c.id = f.consegna_id where c.casa_id = $1", casaN(casa));
  const daMarta = async (browser: Browser, dove: string) => {
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, MARTA);
    await pagina.waitForURL(/\/casa(\/|$)/);
    await pagina.goto(dove);
    return pagina;
  };
  const pulsante = (pagina: Page, nome: string) => pagina.getByRole("main").getByRole("button", { name: nome, exact: true });
  const annullaIlModulo = (pagina: Page) => pagina.getByRole("main").getByRole("link", { name: "Annulla", exact: true });
  const parte = (pagina: Page) => pagina.getByText("Parte tra pochi secondi");
  // Un punto che sta in tutti e due, senza che la pagina si muova: si guarda dove compare il secondo, e si torna indietro.
  const puntoComune = async (uno: Locator, fai: () => Promise<void>, altro: Locator) => {
    await uno.evaluate((e) => {
      e.scrollIntoView({ block: "center" });
    });
    const a = await uno.boundingBox();
    await fai();
    const b = await altro.boundingBox();
    if (!a || !b) throw new Error("un pulsante non si vede");
    const [sinistra, destra] = [Math.max(a.x, b.x), Math.min(a.x + a.width, b.x + b.width)];
    const [sopra, sotto] = [Math.max(a.y, b.y), Math.min(a.y + a.height, b.y + b.height)];
    return { punto: { x: (sinistra + destra) / 2, y: (sopra + sotto) / 2 }, insieme: destra - sinistra > 2 && sotto - sopra > 2, a, b };
  };

  // [chi manda i soldi, la casa, lo schermo]: al telefono i soldi che paga l'inquilino, sul tablet quelli mandati da ƎE, dove i due pulsanti si toccano.
  for (const [quali, casa, schermo, quante] of [
    ["i soldi di chi abita, al telefono", 1, TELEFONO, arrivi],
    ["i soldi mandati da ƎE, sul tablet", 5, { width: 768, height: 1024 }, confermate],
  ] as const) {
    test(`${quali}: due tocchi su «Ricevuto» lo mandano, due su «Annulla» no; e al primo tocco, dopo aver guardato, vanno tutti e due`, async ({ browser }) => {
      const marta = await daMarta(browser, `/casa/${casaN(casa)}`);
      await marta.setViewportSize(schermo);
      const [ricevuto, annulla] = [pulsante(marta, "Ricevuto"), pulsante(marta, "Annulla")];
      const daRicevuto = await puntoComune(ricevuto, () => ricevuto.click(), annulla);
      // Chi si accorge subito e preme «Annulla» una volta sola: non parte niente.
      await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      const daAnnulla = await puntoComune(annulla, () => annulla.click(), ricevuto);
      expect([daRicevuto.insieme, daAnnulla.insieme]).toEqual([true, true]);
      await marta.waitForTimeout(GLI_8_SECONDI);
      expect(await quante(casa)).toBe(0);

      // Due tocchi su «Annulla»: il secondo cade su «Ricevuto» appena tornato, e non lo fa ripartire.
      await ricevuto.click();
      await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      await puntoComune(annulla, () => Promise.resolve(), annulla);
      expect(await toccaLiStesso(marta, daAnnulla.punto)).toEqual(["Annulla", "Ricevuto"]);
      await expect(parte(marta)).toHaveCount(0);
      await marta.waitForTimeout(GLI_8_SECONDI);
      expect(await quante(casa)).toBe(0);

      // Due tocchi su «Ricevuto»: il secondo cade su «Annulla», e non lo ferma. Lo stesso con Invio, che ci porta il fuoco.
      await puntoComune(ricevuto, () => Promise.resolve(), ricevuto);
      expect(await toccaLiStesso(marta, daRicevuto.punto)).toEqual(["Ricevuto", "Annulla"]);
      await marta.keyboard.press("Enter");
      await expect(parte(marta)).toBeVisible();
      await expect(annulla).toBeFocused();
      await expect.poll(() => quante(casa), { timeout: 14_000 }).toBe(1);
      await marta.context().close();
    });
  }

  test("«È arrivato di meno», dal computer: due tocchi su «Annulla» chiudono e basta, e la cifra non parte intera", async ({ browser }) => {
    const marta = await daMarta(browser, `/casa/${casaN(2)}`);
    await marta.setViewportSize({ width: 1440, height: 900 });
    const [ricevuto, diMeno] = [pulsante(marta, "Ricevuto"), marta.getByRole("link", { name: "È arrivato di meno" })];
    await diMeno.click();
    await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    const { punto, insieme } = await puntoComune(annullaIlModulo(marta), () => annullaIlModulo(marta).click(), ricevuto);
    expect(insieme).toBe(true);
    await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await diMeno.click();
    await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await puntoComune(annullaIlModulo(marta), () => Promise.resolve(), annullaIlModulo(marta));
    expect(await toccaLiStesso(marta, punto)).toEqual(["Annulla", "Ricevuto"]);
    await expect(parte(marta)).toHaveCount(0);
    await marta.waitForTimeout(GLI_8_SECONDI);
    expect(await arrivi(2)).toBe(0);
    await marta.context().close();
  });

  test("dei soldi mandati da ƎE: due tocchi sulla casa in «Le mie case» non premono «Ricevuto»; aperta dal messaggio, il primo tocco conta subito", async ({ browser }) => {
    const marta = await daMarta(browser, "/casa");
    await toccaAppenaCompare(marta, "main button", "Ricevuto");
    await marta.getByRole("link").filter({ hasText: "Via del Pratello 6" }).first().click();
    await toccato(marta);
    await expect(pulsante(marta, "Ricevuto")).toBeVisible();
    await expect(parte(marta)).toHaveCount(0);
    await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await pulsante(marta, "Ricevuto").click();
    await expect(parte(marta)).toBeVisible();
    await marta.goto(`/casa/${casaN(6)}`);
    await pulsante(marta, "Ricevuto").click();
    await expect(parte(marta)).toBeVisible();
    expect(await confermate(6)).toBe(0);
    await marta.context().close();
  });

  // Tocca, appena compare, ciò che si trova con «quale» («css» e, se serve, il testo): il secondo di due tocchi, dovunque sia caduto.
  const toccaAppenaCompare = (pagina: Page, css: string, testo?: string) =>
    pagina.evaluate(
      ([css = "", testo]) => {
        delete document.body.dataset.toccato;
        const guarda = new MutationObserver(() => {
          const li = [...document.querySelectorAll<HTMLElement>(css)].find((e) => testo === undefined || e.textContent === testo);
          if (!li) return;
          guarda.disconnect();
          requestAnimationFrame(() => {
            document.body.dataset.toccato = "si";
            li.click();
          });
        });
        guarda.observe(document.body, { subtree: true, childList: true, characterData: true });
      },
      [css, ...(testo === undefined ? [] : [testo])],
    );
  const toccato = (pagina: Page) => expect(pagina.locator("body")).toHaveAttribute("data-toccato", "si");

  test("dei soldi di chi abita: il secondo tocco sulla casa in «Le mie case» non preme «Ricevuto» né «È arrivato di meno»", async ({ browser }) => {
    const marta = await daMarta(browser, "/casa");
    for (const [css, testo] of [["main button", "Ricevuto"], ["main a", "È arrivato di meno"]] as const) {
      await marta.goto("/casa");
      await toccaAppenaCompare(marta, css, testo);
      await marta.getByRole("link").filter({ hasText: "Via del Pratello 4" }).first().click();
      await toccato(marta);
      await marta.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      await expect(parte(marta)).toHaveCount(0);
      await expect(pulsante(marta, "Ricevuto")).toBeVisible();
    }
    await pulsante(marta, "Ricevuto").click();
    await expect(parte(marta)).toBeVisible();
    await marta.context().close();
  });

  // Chi ha toccato «Ricevuto» prima che arrivasse JavaScript trova la domanda, e JavaScript intanto c'è: se la rete cade, il fuoco torna lì.
  test("la domanda con JavaScript: se la rete cade il fuoco torna su «Sì, ricevuto»", async ({ browser }) => {
    const marta = await daMarta(browser, "/casa");
    const senza = await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await marta.context().storageState() });
    const pagina = await senza.newPage();
    await pagina.goto(`/casa/${casaN(6)}`);
    await pulsante(pagina, "Ricevuto").click();
    await expect(pagina).toHaveURL(/ricevuto=/);
    await marta.goto(pagina.url());
    await marta.route("**/casa/**", (strada) => (strada.request().method() === "POST" ? strada.abort("internetdisconnected") : strada.continue()));
    await pulsante(marta, "Sì, ricevuto").click();
    await expect(marta.getByRole("alert").filter({ hasText: "Il «Ricevuto» non è partito" })).toBeVisible({ timeout: 20_000 });
    await expect(pulsante(marta, "Sì, ricevuto")).toBeFocused();
    expect(await confermate(6)).toBe(0);
    await senza.close();
    await marta.context().close();
  });

  // Il primo tocco prima che arrivi JavaScript, il secondo appena è arrivato: la domanda è comparsa da un attimo, e «Sì» registra subito (rilettura
  // della fine del pezzo 7). L'attesa si ferma appena comincia, così non finisce mentre JavaScript arriva, anche con la macchina lenta; e si tocca
  // a ogni fotogramma, dalla pagina, per mezzo secondo da quando React ha preso in mano il pulsante.
  for (const [quali, casa, quante] of [["i soldi di chi abita", 10, arrivi], ["i soldi mandati da ƎE", 11, confermate]] as const)
    test(`${quali}: il secondo tocco mentre arriva JavaScript non registra; se arriva tardi, chi ha già letto registra al primo tocco`, async ({ browser }) => {
      const marta = await daMarta(browser, "/casa");
      const senza = await browser.newContext({ baseURL: APP, viewport: TELEFONO, javaScriptEnabled: false, storageState: await marta.context().storageState() });
      const prima = await senza.newPage();
      await prima.goto(`/casa/${casaN(casa)}`);
      await pulsante(prima, "Ricevuto").click();
      await expect(prima).toHaveURL(/ricevuto=/);
      const domanda = prima.url();
      await senza.close();

      const mandati: string[] = [];
      marta.on("request", (r) => (r.method() === "POST" ? mandati.push(r.url()) : 0));
      await marta.addInitScript(() => {
        if (!location.search.includes("ricevuto=")) return;
        let presoDa: number | undefined;
        const fotogramma = () => {
          const si = [...document.querySelectorAll("main form[method=post] button")].find((b) => b.textContent.startsWith("Sì, "));
          for (const a of document.getAnimations()) if (a instanceof CSSAnimation && a.animationName === "non-ancora") a.pause();
          if (si && Object.keys(si).some((k) => k.startsWith("__reactProps"))) presoDa ??= performance.now();
          if (si && presoDa !== undefined) {
            si.scrollIntoView({ block: "center" });
            const { x, y, width, height } = si.getBoundingClientRect();
            const li = document.elementFromPoint(x + width / 2, y + height - 6);
            if (si.contains(li)) {
              (window as { esito?: string }).esito = "ha premuto «Sì»";
              li?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
              return;
            }
            if (performance.now() - presoDa > 500) {
              (window as { esito?: string }).esito = "a vuoto";
              return;
            }
          }
          requestAnimationFrame(fotogramma);
        };
        requestAnimationFrame(fotogramma);
      });
      await marta.goto(domanda);
      const esito = await marta.waitForFunction(() => (window as { esito?: string }).esito);
      expect(await esito.jsonValue()).toBe("a vuoto");
      expect([mandati, await quante(casa)]).toEqual([[], 0]);
      await marta.context().close();

      // JavaScript arriva dopo tre secondi: la domanda è già stata letta, e il primo tocco conta.
      const tardi = await daMarta(browser, "/casa");
      await tardi.route("**/entry.client-*.js", async (strada) => {
        await new Promise((fatto) => setTimeout(fatto, 3_000));
        await strada.continue();
      });
      await tardi.goto(domanda, { waitUntil: "commit" });
      const si = tardi.getByRole("main").locator("form[method=post] button").filter({ hasText: /^Sì, / });
      await si.evaluate(async (e) => {
        while (!Object.keys(e).some((k) => k.startsWith("__reactProps"))) await new Promise((fatto) => requestAnimationFrame(fatto));
        await new Promise((fatto) => setTimeout(fatto, 50));
        const { x, y, width, height } = e.getBoundingClientRect();
        document.elementFromPoint(x + width / 2, y + height - 6)?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      });
      await expect.poll(() => quante(casa)).toBe(1);
      await tardi.context().close();
    });

  // «Sì, ricevuto» registra subito, senza gli 8 secondi: il secondo di due tocchi su «Ricevuto» non deve premerlo, dovunque cada.
  test("senza JavaScript il secondo tocco non preme «Sì, ricevuto»; dopo aver letto la domanda, si preme al primo tocco", async ({ browser }) => {
    const marta = await daMarta(browser, "/casa");
    for (const [viewport, reducedMotion] of [[TELEFONO, "no-preference"], [{ width: 1440, height: 900 }, "reduce"]] as const) {
      const senza = await browser.newContext({ baseURL: APP, viewport, reducedMotion, javaScriptEnabled: false, storageState: await marta.context().storageState() });
      const pagina = await senza.newPage();
      for (const [casa, quante] of [[4, arrivi], [6, confermate]] as const) {
        await pagina.goto(`/casa/${casaN(casa)}`);
        await pulsante(pagina, "Ricevuto").click();
        const si = pagina.getByRole("main").locator("form[method=post] button").filter({ hasText: /^Sì, / });
        // L'attesa si ferma a metà: contata da qui, con la macchina lenta, sarebbe già finita. Se lo è, la domanda si riapre.
        const fermaLAttesa = () =>
          si.evaluate((e) => {
            e.scrollIntoView({ block: "center" });
            const attese = document.getAnimations().filter((a) => a instanceof CSSAnimation && a.animationName === "non-ancora");
            for (const attesa of attese) attesa.pause();
            return attese.length;
          });
        while ((await fermaLAttesa()) === 0) await pagina.reload();
        const dove = await si.boundingBox();
        if (!dove) throw new Error("«Sì, ricevuto» non ha un posto nella pagina");
        const domanda = pagina.url();
        await pagina.mouse.click(dove.x + dove.width / 2, dove.y + dove.height / 2);
        await si.evaluate(() => {
          for (const attesa of document.getAnimations()) attesa.play();
        });
        await pagina.waitForTimeout(IL_TEMPO_DI_LEGGERE);
        expect(pagina.url()).toBe(domanda);
        await expect(si).toBeVisible();
        expect(await quante(casa), "il secondo tocco ha registrato").toBe(0);
        if (reducedMotion === "no-preference") continue;
        await pagina.mouse.click(dove.x + dove.width / 2, dove.y + dove.height / 2);
        await expect(si).toHaveCount(0);
        expect(await quante(casa)).toBe(1);
      }
      await senza.close();
    }
    await marta.context().close();
  });

  for (const [quale, indirizzo, apre, casella] of [
    ["Soldi arrivati a…", `/lavoro/case/${casaN(3)}`, "Soldi arrivati a Marta Ferri", "mesi"],
    ["Registra il bonifico", `/lavoro/case/${casaN(8)}`, "Registra il bonifico", "mesi"],
    ["Registra l'incasso", `/lavoro/persone/${personaN(7)}`, /^Registra l'incasso/, "mesi"],
    ["Registra la consegna", `/lavoro/case/${casaN(9)}`, "Registra la consegna", "incassi"],
  ] as const) {
    test(`Sara, «${quale}»: il secondo tocco sul pulsante della scheda non cambia ciò che è già spuntato`, async ({ page, context }) => {
      await saraEntra(page, context);
      await page.goto(indirizzo);
      await toccaAppenaCompare(page, `input[name=${casella}]`);
      await page.getByRole("main").getByRole("link", { name: apre }).first().click();
      await toccato(page);
      const mese = page.locator(`input[name=${casella}]`).first();
      await expect(mese).toBeChecked();
      await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      await expect(mese).toBeChecked();
      await mese.click();
      await expect(mese).not.toBeChecked();
    });
  }

  // Intanto cambia la regola del compenso: la consegna si rifiuta, e il modulo riparte con un'altra cifra. Il secondo tocco la registrerebbe.
  test("Sara, la cifra cambia mentre registra la consegna: il secondo tocco non registra quella nuova, che non ha ancora letto", async ({ page, context }) => {
    const compenso = (di: number) =>
      prova.pool.query(`begin; set local session_replication_role = replica; update incarico set compenso_valore = compenso_valore + ${String(di)} where casa_id = '${casaN(9)}'; commit`);
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${casaN(9)}/consegna`);
    await page.getByLabel("Fattura del compenso").fill("12/2027");
    await compenso(100);
    await page.evaluate(() => {
      // Il modulo rinasce con la cifra nuova: prima di allora il pulsante è ancora occupato.
      const modulo = () => document.querySelector("form[aria-label=Consegna]");
      const prima = modulo();
      const guarda = new MutationObserver(() => {
        const registra = modulo() !== prima && [...(modulo()?.querySelectorAll("button") ?? [])].find((b) => b.textContent.startsWith("Registra la consegna"));
        if (!registra) return;
        guarda.disconnect();
        requestAnimationFrame(() => {
          document.body.dataset.toccato = "si";
          registra.click();
        });
      });
      guarda.observe(document.body, { subtree: true, childList: true, characterData: true });
    });
    await page.getByRole("button", { name: "Registra la consegna" }).click();
    await expect(page.locator("body")).toHaveAttribute("data-toccato", "si");
    await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
    await expect(page.getByText("Il conto è cambiato, e la consegna non è registrata.")).toBeVisible();
    expect(await quanti("select count(*)::int as n from consegna where casa_id = $1", casaN(9))).toBe(0);
    await compenso(-100);
  });

  // Sara legge la conferma: «Torna alla casa» compare con lei, e un secondo tocco finito lì la porterebbe via prima che l'abbia vista.
  const compila = async (pagina: Page, quale: string) => {
    if (quale === "soldi arrivati a Marta") {
      await pagina.getByRole("radio", { name: /^È arrivato tutto/ }).check();
      await pagina.getByRole("radio", { name: /^Me l'ha detto/ }).check();
      await pagina.getByRole("radio", { name: "Al telefono" }).check();
    }
    if (quale === "bonifico a ƎE") {
      await pagina.getByLabel("Quanto è arrivato").fill("910");
      await pagina.getByLabel("Giorno in cui è arrivato sul conto").fill("2027-03-08");
    }
    if (quale === "contanti") await pagina.getByLabel(/^Quanto/).fill("910");
    if (quale === "consegna") await pagina.getByLabel("Fattura del compenso").fill("12/2027");
  };
  for (const [quale, indirizzo, apre, torna] of [
    ["soldi arrivati a Marta", `/lavoro/case/${casaN(3)}`, "Soldi arrivati a Marta Ferri", "Torna alla casa"],
    ["bonifico a ƎE", `/lavoro/case/${casaN(8)}`, "Registra il bonifico", "Torna alla casa"],
    ["contanti", `/lavoro/persone/${personaN(7)}`, /^Registra l'incasso/, "Torna alla persona"],
    ["consegna", `/lavoro/case/${casaN(9)}`, "Registra la consegna", "Torna alla casa"],
  ] as const) {
    test(`Sara, ${quale}: il secondo tocco su «Registra» non la porta via dalla conferma; dopo averla letta, «${torna}» va al primo tocco`, async ({ page, context }) => {
      await saraEntra(page, context);
      await page.setViewportSize(TELEFONO);
      await page.goto(indirizzo);
      await page.getByRole("main").getByRole("link", { name: apre }).first().click();
      await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      await compila(page, quale);
      const registra = page.getByRole("button", { name: /^Registra / });
      await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      await expect(registra).not.toHaveAttribute("aria-disabled", "true");
      // Il secondo tocco cade sul collegamento nel momento in cui compare.
      await page.evaluate((torna) => {
        const guarda = new MutationObserver(() => {
          const li = [...document.querySelectorAll("a")].find((a) => a.textContent === torna && document.querySelector("#registrato, #registrata"));
          if (!li) return;
          guarda.disconnect();
          requestAnimationFrame(() => {
            document.body.dataset.toccato = "si";
            li.click();
          });
        });
        guarda.observe(document.body, { subtree: true, childList: true, characterData: true });
      }, torna);
      await registra.click();
      const conferma = page.getByRole("heading", { level: 1, name: /registrat/i });
      await expect(conferma).toBeVisible();
      await expect(page.locator("body")).toHaveAttribute("data-toccato", "si");
      await page.waitForTimeout(IL_TEMPO_DI_LEGGERE);
      await expect(conferma).toBeVisible();
      const prima = page.url();
      await page.getByRole("link", { name: torna }).click();
      await expect(conferma).toHaveCount(0);
      expect(page.url()).not.toBe(prima);
    });
  }
});
