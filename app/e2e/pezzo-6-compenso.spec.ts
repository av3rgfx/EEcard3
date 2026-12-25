import { randomUUID } from "node:crypto";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { caricaLeSocieta, ID_GLICINI_8 } from "../prova/societa-di-prova.ts";
import { caricaViaDeiTigli, ID_TIGLI, idDi } from "../prova/via-dei-tigli.ts";
import { applicaMigrazioni } from "../src/db.server.ts";
import { registraLIncasso } from "../src/lavoro/incasso.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { databaseVuoto } from "../tests/aiuto.ts";
import { casaN, creaCasa, personaN } from "../tests/incassi.ts";
import { accendiAllOra, clienteEntra, COMPUTER, guarda, laPaginaIntera, nonEsceDiLato, REGOLA, saraEntra, schermata, scriviLaRegola, TELEFONO } from "./aiuto.ts";
import { alleOre, conIlNome, ilMese, piuGiorni, PRIMO } from "./giorni.ts";

// La cifra del compenso (pezzo 6, sessione 6a). Due storie, in un database loro che alla fine sparisce: la regola aggiunta
// a una casa già attiva che non ce l'ha (scelta K del ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md),
// Via dei Glicini 8, e i passi 1 e 2 della storia 1 del pezzo 6 (docs/storie-di-prova.md), Via dei Tigli 14.
const APP = "http://localhost:3108";
const IL_TRE = piuGiorni(PRIMO, 2);
const SOCIETA = "Glicini Immobiliare S.r.l.";
const CASA = `/lavoro/case/${ID_GLICINI_8}`;
const DOPO = `${piuGiorni(PRIMO, 31).slice(0, 7)}-01`;
const titolo = (pagina: Page, nome: string) => pagina.getByRole("heading", { level: 1, name: nome, exact: true });
async function ancheA(pagina: Page, nome: string, dopo = COMPUTER) {
  for (const width of [360, 768]) {
    await pagina.setViewportSize({ width, height: 900 });
    await nonEsceDiLato(pagina);
    await schermata(pagina, `${nome}-${String(width)}`);
  }
  await pagina.setViewportSize(dopo);
}

test.use({ baseURL: APP, viewport: COMPUTER });

test.describe("Pezzo 6, la cifra del compenso", () => {
  test.describe.configure({ mode: "serial" });
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let spegni = () => Promise.resolve();
  const diSolito = process.env.DATABASE_URL;
  test.beforeAll(async () => {
    prova = await databaseVuoto();
    process.env.DATABASE_URL = prova.url;
    await applicaMigrazioni(prova.db);
    await caricaViaDeiTigli(prova.db);
    await caricaLeSocieta(prova.db);
    await prova.db.transaction((tx) => canoniDelMese.fai(tx, IL_TRE));
    await prova.pool.query("update account set benvenuto_visto_il = now()");
    spegni = await accendiAllOra(alleOre(IL_TRE, "10:00"), 3108);
  });
  test.afterAll(async () => {
    await spegni();
    process.env.DATABASE_URL = diSolito;
    await prova.chiudi();
  });
  const entra = async (browser: Browser, email: string) => {
    await prova.pool.query("delete from limite_di_accesso; delete from limite_richieste");
    const pagina = await (await browser.newContext({ baseURL: APP, viewport: TELEFONO })).newPage();
    await clienteEntra(pagina, email);
    await expect(pagina).toHaveURL(/\/casa$/);
    return pagina;
  };
  const versioni = async () => (await prova.pool.query<{ n: number }>("select count(*)::int as n from incarico where casa_id = $1", [ID_GLICINI_8])).rows[0]?.n;

  test("la casa firmata prima della regola: Andrea legge «meno il compenso di ƎE», senza una cifra", async ({ browser }) => {
    const andrea = await entra(browser, "andrea.conti@esempio.it");
    await andrea.getByRole("link", { name: /^Via dei Glicini 8/ }).click();
    await expect(andrea.getByText(`Quando Davide Russo ha pagato, ritiri 800,00 €, meno il compenso di ƎE, in agenzia per ${SOCIETA} Ti avvisiamo noi.`)).toBeVisible();
    // Non è la cifra che riceve: non si mette in evidenza.
    await expect(andrea.getByRole("main").getByRole("strong")).toHaveCount(0);
    await expect(andrea.getByRole("region", { name: "Chi fa cosa in questa casa" }).getByText("Si trattiene dal canone", { exact: true })).toBeVisible();
    await guarda(andrea, "p6-a-andrea-senza-regola");
    await andrea.context().close();
  });

  test("Sara aggiunge la regola: il conto mentre scrive, il foglio da firmare, il giorno della firma", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto(CASA);
    const dallIncarico = page.getByRole("group", { name: "Dall'incarico" });
    // Accanto alla riga che completa, con ciò che comporta finché manca.
    await expect(dallIncarico).toContainText(/Compenso di ƎE\s*trattenuto dal canone\s*Come si calcola il compenso\s*da inserire/i);
    await expect(dallIncarico).toContainText("Senza la regola del compenso, chi possiede non legge quanto riceverà e la consegna non si registra.");
    await guarda(page, "p6-a-scheda");
    await page.setViewportSize(COMPUTER);
    const apri = page.getByRole("link", { name: "Aggiungi la regola del compenso" });
    await apri.click();
    const foglio = page.getByRole("dialog", { name: "Aggiungi la regola del compenso" });
    // Chi chiude dopo la stampa non deve credere che la regola sia salvata.
    await expect(foglio).toContainText("Finché non torna firmato, Connetto non salva la regola: quel giorno riscrivila com'è sul foglio.");
    await expect(foglio).toContainText("Quando il foglio torna firmato da tutti, copia qui il giorno scritto accanto a ogni firma.");
    // Spento con il perché: senza la regola intera non c'è niente da stampare.
    await expect(foglio.getByRole("button", { name: "Stampa l'incarico aggiornato" })).toHaveAccessibleDescription("Prima completa la regola, qui sopra.");
    await guarda(page, "p6-a-foglio-vuoto");
    await page.setViewportSize(COMPUTER);

    // Tutto vuoto: ogni cosa che manca è segnata al suo posto, e non si salva niente.
    const salva = foglio.getByRole("button", { name: "Salva l'incarico firmato" });
    await salva.click();
    await expect(foglio.getByRole("group", { name: "Come si calcola il compenso" })).toHaveAccessibleDescription("Scegli come si calcola.");
    await expect(foglio.getByRole("group", { name: "IVA" })).toHaveAccessibleDescription("Scegli una delle due risposte.");
    await expect(foglio.getByLabel(`Firma per ${SOCIETA} del`)).toHaveAccessibleDescription(/^Scrivi il giorno scritto accanto alla firma\./);
    // Tanti quanti sono i campi segnati: quello della percentuale non c'è ancora.
    const daCorreggere = foglio.getByRole("alert").filter({ hasText: "da correggere" });
    await expect(daCorreggere).toHaveText("Ci sono 3 campi da correggere: sono segnati qui sotto.");
    await guarda(page, "p6-a-foglio-errori");
    await ancheA(page, "p6-a-foglio-errori");
    expect(await versioni()).toBe(1);

    // Il conto sul canone di questa casa segue ciò che si scrive; dalla percentuale alla cifra fissa il numero si riscrive.
    const conto = foglio.getByRole("status").filter({ hasText: "alla proprietà" });
    await scriviLaRegola(foglio);
    // Ciò che si corregge non resta segnato come sbagliato.
    await expect(foglio.getByText(/^Scegli |^Scrivi la percentuale/)).toHaveCount(0);
    await expect(daCorreggere).toBeVisible();
    await foglio.getByLabel(`Firma per ${SOCIETA} del`).fill(IL_TRE);
    await expect(daCorreggere).toBeHidden();
    await expect(conto).toHaveText("Con 800,00 € di canone: a ƎE 40,00 €, alla proprietà 760,00 €.");
    await foglio.getByLabel("Da aggiungere, al 22%").check();
    await expect(conto).toHaveText("Con 800,00 € di canone: a ƎE 48,80 €, alla proprietà 751,20 €.");
    await foglio.getByLabel("Cifra fissa al mese").check();
    await expect(foglio.getByLabel("Cifra al mese", { exact: true })).toHaveValue("");
    await foglio.getByLabel("Cifra al mese", { exact: true }).fill("999.999,99");
    await expect(conto).toHaveText("Con 800,00 € di canone: a ƎE 800,00 €, alla proprietà 0,00 €.");
    await scriviLaRegola(foglio);
    await guarda(page, "p6-a-foglio-pieno");
    await ancheA(page, "p6-a-foglio-pieno");

    // Il foglio aggiornato: solo la riga del compenso è nuova, e dice quale versione sostituisce.
    const [stampa] = await Promise.all([page.waitForEvent("popup"), foglio.getByRole("link", { name: "Stampa l'incarico aggiornato" }).click()]);
    expect(new URL(stampa.url()).search).toBe("?come=percentuale-canone-e-spese&valore=5&iva=compresa");
    await expect(titolo(stampa, "Incarico di gestione")).toBeVisible();
    await expect(stampa.getByRole("main")).toContainText("Versione 2");
    await expect(stampa.getByRole("main")).toContainText("sostituisce la versione 1. Cambia solo il compenso di ƎE: come si calcola e da quando vale.");
    await expect(stampa.getByRole("definition").filter({ hasText: "trattenuto" })).toHaveText(`trattenuto dal canone: ${REGOLA}`);
    await expect(stampa.getByTestId("riga-di-firma").locator("p").first()).toContainText("rappresentata da Andrea Conti");
    await guarda(stampa, "p6-a-stampa");
    await stampa.close();
    expect(await versioni()).toBe(1);

    // Un giorno che non è ancora arrivato non è una firma; ciò che è scritto resta.
    const firma = foglio.getByLabel(`Firma per ${SOCIETA} del`);
    await firma.fill(piuGiorni(IL_TRE, 1));
    await salva.click();
    await expect(firma).toHaveAccessibleDescription(/^Il giorno della firma non può essere dopo oggi\./);
    await expect(foglio.getByLabel("Percentuale", { exact: true })).toHaveValue("5");
    await firma.fill(IL_TRE);
    await salva.click();
    await expect(page.getByText(`Regola del compenso aggiunta: ${REGOLA}. Vale dal`, { exact: false })).toBeVisible();
    await expect(foglio).toBeHidden();
    await expect(apri).toHaveCount(0);
    await expect(dallIncarico).toContainText(/Compenso di ƎE\s*trattenuto dal canone: 5% di canone e spese, IVA compresa\s*Il compenso vale\s*dal 3 .*, per i canoni non ancora consegnati/);
    expect(await versioni()).toBe(2);
    await guarda(page, "p6-a-scheda-con-la-regola");
  });

  test("Andrea adesso legge quanto ritira, con il conto; Davide, che ci abita, niente del compenso", async ({ browser }) => {
    const andrea = await entra(browser, "andrea.conti@esempio.it");
    await andrea.getByRole("link", { name: /^Via dei Glicini 8/ }).click();
    const casa = andrea.getByRole("main");
    await expect(casa).toContainText(`Quando Davide Russo ha pagato, ritiri 760,00 € in agenzia per ${SOCIETA} Ti avvisiamo noi.800,00 € meno il compenso di ƎE, 40,00 €.`);
    await expect(casa).toContainText(`Si trattiene dal canone: ${REGOLA}`);
    await guarda(andrea, "p6-a-andrea-con-la-regola");
    await ancheA(andrea, "p6-a-andrea-con-la-regola");
    await andrea.context().close();
    const davide = await entra(browser, "davide.russo@esempio.it");
    await expect(titolo(davide, `${ilMese(PRIMO)}: paghi entro ${conIlNome(piuGiorni(PRIMO, 4))}`)).toBeVisible();
    // Tutto ciò che è arrivato al browser, non solo ciò che si vede.
    expect(await laPaginaIntera(davide)).not.toMatch(/ompenso|ercentuale|760,00|40,00 €/);
    await davide.context().close();
  });

  test("storia 1, passi 1 e 2: Marta legge quanto ritira prima e dopo che Luca paga, Paolo a chi vanno, Luca la cifra del mese dopo", async ({ browser }) => {
    const marta = await entra(browser, "marta.ferri@esempio.it");
    const conto = "1.275,00 € meno il compenso di ƎE, 63,75 €.";
    await expect(marta.getByRole("main")).toContainText(`Quando Luca Benassi e Anna Galli hanno pagato, ritiri 1.211,25 € in agenzia. Ti avvisiamo noi.${conto}`);
    // La cifra che riceve è quella che si vede per prima.
    await expect(marta.getByRole("main").getByRole("strong")).toHaveText("1.211,25\u00a0€");
    await guarda(marta, "p6-s1-1-marta-prima");
    await ancheA(marta, "p6-s1-1-marta-prima", TELEFONO);

    const [sara] = (
      await prova.pool.query<{ accountId: string; accountDiLavoroId: string; agenziaId: string; nome: string; cognome: string }>(
        `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
        [idDi("operatore")],
      )
    ).rows;
    if (!sara) throw new Error("manca Sara");
    const modulo = { personaId: idDi("inquilino"), casaId: ID_TIGLI, modulo: randomUUID() };
    expect(await registraLIncasso(prova.db, sara, modulo, { mesi: [`${PRIMO}/127500`], importo: "1.275,00" }, new Date(alleOre(IL_TRE, "10:40")))).toEqual({ esito: "registrato" });

    const ilTre = `3 ${ilMese(PRIMO).toLowerCase()}`;
    await marta.reload();
    await expect(marta.getByRole("region", { name: "Dove sono i soldi" })).toContainText(`1.211,25 € ti aspettano in agenzia dal ${ilTre}. Passa quando vuoi, negli orari di apertura.${conto}`);
    await expect(marta.getByRole("region", { name: "Dove sono i soldi" }).getByRole("strong")).toHaveText("1.211,25\u00a0€");
    await expect(marta.getByRole("main")).not.toContainText("10 giorni");
    await guarda(marta, "p6-s1-2-marta-dopo");
    await ancheA(marta, "p6-s1-2-marta-dopo", TELEFONO);
    // Con il bonifico si muove ƎE, entro il termine dell'incarico.
    await prova.pool.query("update casa set consegna_preferita = 'bonifico' where id = $1", [ID_TIGLI]);
    await marta.reload();
    await expect(marta.getByRole("main")).toContainText(`ƎE ti manda 1.211,25 € con bonifico entro il 13 ${ilMese(PRIMO).toLowerCase()}. Non devi fare nulla.${conto}`);
    await expect(marta.getByRole("main")).toContainText("Marta Ferri, entro 10 giorni dall'incasso");
    await guarda(marta, "p6-s1-2-marta-bonifico");
    await prova.pool.query("update casa set consegna_preferita = 'agenzia' where id = $1", [ID_TIGLI]);
    await marta.context().close();

    const paolo = await entra(browser, "paolo.gentile@esempio.it");
    await expect(paolo.getByRole("main")).toContainText(`1.211,25 € aspettano Marta Ferri in agenzia dal ${ilTre}.${conto}`);
    await paolo.context().close();

    const luca = await entra(browser, "luca.benassi@esempio.it");
    await expect(titolo(luca, `${ilMese(PRIMO)} è pagato`)).toBeVisible();
    await expect(luca.getByRole("main")).toContainText(`Pagato in contanti, in agenzia, ${conIlNome(IL_TRE)} ${ilMese(PRIMO).toLowerCase()}. Ricevuta n. 1/${PRIMO.slice(0, 4)}.`);
    await expect(luca.getByRole("main")).toContainText(`Prossimo pagamento${ilMese(DOPO)}: 1.275,00 €, entro il 5`);
    expect(await laPaginaIntera(luca)).not.toMatch(/ompenso|63,75|1\.211,25/);
    await guarda(luca, "p6-s1-2-luca");
    await luca.context().close();
  });

  test("dati limite: un nome lunghissimo senza spazi, un canone enorme, una cifra fissa più alta del canone", async ({ page, context, browser }) => {
    const LUNGO = "Wolfeschlegelsteinhausenbergerdorff-Pappenheimerstrassenmeier";
    const casa = casaN(30);
    await creaCasa(prova.pool, 30, { senzaRegola: true, canone: 99_000_000, oneri: 999_999, dal: "2026-12-01", attivaDal: "2026-12-01" });
    await prova.pool.query("update persona set cognome = $2 where id = $1", [idDi("proprietario"), LUNGO]);
    await prova.pool.query("update persona set cognome = $2 where id = $1", [personaN(30), LUNGO]);
    await prova.db.transaction((tx) => canoniDelMese.fai(tx, IL_TRE));
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${casa}?foglio=compenso`);
    const foglio = page.getByRole("dialog", { name: "Aggiungi la regola del compenso" });
    await foglio.getByLabel("Cifra fissa al mese").check();
    await foglio.getByLabel("Cifra al mese", { exact: true }).fill("mille");
    await foglio.getByRole("button", { name: "Salva l'incarico firmato" }).click();
    await expect(foglio.getByLabel("Cifra al mese", { exact: true })).toHaveAccessibleDescription("Scrivi la cifra al mese in euro, per esempio 50 o 50,00.");
    await guarda(page, "p6-limite-foglio-errori");
    await foglio.getByLabel("Cifra al mese", { exact: true }).fill("999.999,99");
    await foglio.getByLabel("Da aggiungere, al 22%").check();
    await expect(foglio.getByRole("status").filter({ hasText: "alla proprietà" })).toHaveText(
      "Con 990.000,00 € di canone e 9.999,99 € di spese: a ƎE 999.999,99 €, alla proprietà 0,00 €.",
    );
    await guarda(page, "p6-limite-foglio");
    await ancheA(page, "p6-limite-foglio");
    const [stampa] = await Promise.all([page.waitForEvent("popup"), foglio.getByRole("link", { name: "Stampa l'incarico aggiornato" }).click()]);
    await expect(stampa.getByRole("definition").filter({ hasText: "trattenuto" })).toHaveText("trattenuto dal canone: 999.999,99 € al mese, più IVA al 22%");
    await guarda(stampa, "p6-limite-stampa");
    await stampa.close();
    // Con la sola tastiera: dal giorno della firma, Invio registra; il foglio si chiude e la conferma si legge.
    await page.setViewportSize(COMPUTER);
    const firma = foglio.getByLabel(new RegExp(`${LUNGO} ha firmato il$`));
    await firma.fill(IL_TRE);
    await firma.press("Enter");
    await expect(page.getByText("Regola del compenso aggiunta: 999.999,99 € al mese, più IVA al 22%.", { exact: false })).toBeVisible();
    await guarda(page, "p6-limite-scheda");

    const marta = await entra(browser, "marta.ferri@esempio.it");
    await marta.goto(`/casa/${casa}`);
    await expect(marta.getByRole("main")).toContainText("999.999,99 € vanno tutti al compenso di ƎE: da consegnare non resta niente.");
    await guarda(marta, "p6-limite-marta");
    await ancheA(marta, "p6-limite-marta", TELEFONO);
    await marta.context().close();
  });
});
