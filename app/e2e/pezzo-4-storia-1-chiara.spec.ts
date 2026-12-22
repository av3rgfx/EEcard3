import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import {
  clienteEntra,
  database,
  nonEsceDiLato,
  saraEntra,
  schermata,
  senzaErroriDiAccessibilita,
  togliAdesioniEInformative,
  togliGliIncarichi,
  ultimoCodice,
  ultimoMessaggio,
} from "./aiuto.ts";

// Storia 1 del pezzo 4 in docs/storie-di-prova.md, «Chiara entra prima del 1° febbraio, e il 1° febbraio trova il suo
// mese». Nella sessione 4a il passo 5, con il lavoro notturno vero (npm run notte -- --prova --oggi 2027-02-01), e ciò che
// viene prima: la casa con tutte le firme che si attiva solo quando Sara copia dal contratto i dati del canone che mancano.
// Nella sessione 4b i passi 1–4 e 7: il collegamento «manca un passo», il benvenuto, la tessera e la ricerca di Sara. Gli
// altri (3 per la casa che ancora non vede, 6 e 8) arrivano con la 4c. L'orologio è quello vero: l'attivazione è oggi, e la prova la sposta al
// 25 gennaio 2027. All'inizio, creati dalla prova senza toccare Via dei Tigli 14: Via del Pratello 12, int. 2, di Marta
// Ferri e Paolo Gentile, con l'incarico firmato da tutti e due, l'adesione di Via dei Tigli 14 e la locazione di Chiara
// Monti dal 1° febbraio 2027 a 850 €, ancora senza gli oneri (60 €) e senza il giorno entro cui si paga.
const AGENZIA = "00000000-0000-4000-8000-000000000001";
const MARTA = "00000000-0000-4000-8000-000000000301";
const PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const CASA = "00000000-0000-4000-8000-0000000004a1";
const LOCAZIONE = "00000000-0000-4000-8000-0000000004b1";
const CHIARA = "00000000-0000-4000-8000-0000000004c1";
const INCARICO = "00000000-0000-4000-8000-0000000004d1";
const LA_CASA = "Via del Pratello 12, int. 2";
const CELLULARE = "347 555 0182";
const IN_RUBRICA = "+393475550182";
const NOTTE = fileURLToPath(new URL("../comandi/notte.ts", import.meta.url));

// Quando comincia la prova: i mesi, i numeri e i giri nati dopo sono i suoi, anche quelli di Via dei Tigli 14.
let inizio = "";

async function togliIlPratello() {
  await database(async (db) => {
    await db.query("begin");
    // I mesi e i numeri non si cancellano: solo qui, nel database di prova e in una transazione.
    for (const tabella of ["riga_del_canone", "canone_del_mese", "numero_del_mese"]) await db.query(`alter table ${tabella} disable trigger ${tabella}_conservata`);
    const mesi = "select id from canone_del_mese where locazione_id = $1 or creato_il >= $2::timestamptz";
    await db.query(`delete from riga_del_canone where canone_del_mese_id in (${mesi})`, [LOCAZIONE, inizio]);
    await db.query(`delete from canone_del_mese where id in (${mesi})`, [LOCAZIONE, inizio]);
    await db.query("delete from numero_del_mese where contato_il >= $1::timestamptz", [inizio]);
    await db.query("delete from esito_del_compito where giro_id in (select id from giro_della_notte where iniziato_il >= $1::timestamptz)", [inizio]);
    await db.query("delete from giro_della_notte where iniziato_il >= $1::timestamptz", [inizio]);
    for (const tabella of ["riga_del_canone", "canone_del_mese", "numero_del_mese"]) await db.query(`alter table ${tabella} enable trigger ${tabella}_conservata`);
    await db.query("commit");
    await togliGliIncarichi(db, `select '${CASA}'::uuid`);
    await db.query("begin");
    await db.query("alter table fatto disable trigger quaderno_fisso");
    await db.query("delete from fatto where casa_id = $1 or locazione_id = $2 or persona_id = $3", [CASA, LOCAZIONE, CHIARA]);
    await togliAdesioniEInformative(db, `select '${CHIARA}'::uuid`, "select null::uuid where false");
    await db.query("alter table fatto enable trigger quaderno_fisso");
    await db.query("delete from creazione_di_account where persona_id = $1", [CHIARA]);
    await db.query("delete from account where persona_id = $1", [CHIARA]);
    await db.query("delete from sms_del_giorno; delete from limite_richieste");
    await db.query("delete from inquilino where locazione_id = $1", [LOCAZIONE]);
    await db.query("delete from locazione where id = $1", [LOCAZIONE]);
    await db.query("delete from proprieta where casa_id = $1", [CASA]);
    await db.query("delete from casa where id = $1", [CASA]);
    await db.query("delete from persona where id = $1", [CHIARA]);
    await db.query("commit");
  });
}

async function preparaIlPratello() {
  inizio = await database(async (db) => (await db.query<{ ora: string }>("select now()::text as ora")).rows[0]?.ora ?? "");
  await togliIlPratello();
  await database(async (db) => {
    await db.query("begin");
    await db.query("insert into casa (id, agenzia_id, via, civico, interno, comune) values ($1, $2, 'Via del Pratello', '12', '2', 'Bologna')", [CASA, AGENZIA]);
    await db.query(
      `insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale, creato_il)
       values ($1, $3, $2, (now() at time zone 'Europe/Rome')::date, 'cedolare', now()),
         ($1, $4, $2, (now() at time zone 'Europe/Rome')::date, 'ordinario', now() + interval '1 second')`,
      [CASA, AGENZIA, MARTA, PAOLO],
    );
    await db.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Chiara', 'Monti')", [CHIARA, AGENZIA]);
    await db.query(
      "insert into locazione (id, casa_id, agenzia_id, dal, tipo_di_contratto, canone) values ($1, $2, $3, '2027-02-01', '4+4', 85000)",
      [LOCAZIONE, CASA, AGENZIA],
    );
    await db.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-02-01')", [LOCAZIONE, CHIARA, AGENZIA]);
    await db.query(
      `insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, dove_paga, indicata_persona_id, salvato_da_lavoro_id)
       values ($1, $2, $3, 1, 10, false, true, 'agenzia', $4, $5)`,
      [INCARICO, CASA, AGENZIA, MARTA, ID_SARA],
    );
    await db.query(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
       select $1, $2, p, p, (now() at time zone 'Europe/Rome')::date, 'banco', $4 from unnest($3::uuid[]) p`,
      [INCARICO, AGENZIA, [MARTA, PAOLO], ID_SARA],
    );
    await db.query("commit");
  });
}

const laNotte = (oggi: string) =>
  execFileSync(process.execPath, ["--disable-warning=ExperimentalWarning", NOTTE, "--prova", "--oggi", oggi], { encoding: "utf8" });

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 4, storia 1. Chiara entra prima del 1° febbraio, e il 1° febbraio trova il suo mese", () => {
  test.beforeAll(preparaIlPratello);
  test.afterAll(togliIlPratello);

  test("prima: con tutte le firme mancano oneri e giorno entro cui si paga, e la casa si attiva quando Sara li ha scritti tutti e due", async ({ page, context }) => {
    await saraEntra(page, context);
    await page.goto("/lavoro/coda");
    const inCoda = page.getByRole("region", { name: "Attivazioni da completare" }).getByRole("link", { name: new RegExp(`^${LA_CASA}`) });
    await expect(inCoda).toContainText("mancano i dati del canone");

    // «Da chiudere» di Marta: le firme ci sono, e una nota in ambra dice quali dati mancano e porta al primo.
    const foglio = page.getByRole("dialog", { name: "Locazione in corso" });
    const oneri = foglio.getByLabel("Oneri accessori in acconto");
    await page.goto(`/lavoro/persone/${MARTA}`);
    const daChiudere = page.getByRole("region", { name: new RegExp(`^Da chiudere con Marta Ferri per ${LA_CASA}`) });
    await expect(daChiudere.getByText("Qui è tutto fatto.", { exact: true })).toBeVisible();
    await expect(
      daChiudere.getByText("Per attivare la casa mancano gli oneri accessori e il giorno entro cui si paga: si copiano dal contratto. Completa la locazione."),
    ).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await schermata(page, "p4-s1-0-da-chiudere");
    await daChiudere.getByRole("link", { name: "Completa la locazione" }).click();
    await expect(oneri).toBeFocused();
    await expect(oneri).toHaveAccessibleDescription("0 se non ci sono.");
    await page.goto("/lavoro/coda");
    await inCoda.click();

    const perAttivarla = page.getByRole("region", { name: "Per attivarla manca 1 cosa" });
    await expect(perAttivarla.getByText("Dati del canone")).toBeVisible();
    await expect(perAttivarla.getByText("Mancano gli oneri accessori e il giorno entro cui si paga: si copiano dal contratto.")).toBeVisible();
    // Le firme ci sono tutte: «Al banco» non ha altro da chiudere.
    await expect(perAttivarla.getByRole("link", { name: /Al banco/ })).toHaveCount(0);
    // Salvando la casa si attiva e la locazione non si cambia più da qui: la carta non promette il contrario, il foglio lo dice.
    await expect(perAttivarla.getByText("Il resto si completa anche dopo l'attivazione.")).toHaveCount(0);
    await senzaErroriDiAccessibilita(page);
    await schermata(page, "p4-s1-0-mancano-i-dati");
    // Al telefono con il testo al 200% non scorre di lato.
    await page.setViewportSize({ width: 360, height: 780 });
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await nonEsceDiLato(page);
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();

    const completa = perAttivarla.getByRole("link", { name: "Completa la locazione" });
    await completa.click();
    // Il foglio è lungo: si apre già sul primo dato che manca, e chiuso rende il fuoco al pulsante che l'ha aperto.
    await expect(oneri).toBeFocused();
    await expect(oneri).toBeInViewport();
    await expect(
      foglio.getByText("Appena ci sono, la casa si attiva e per ora la locazione non si cambia più da qui: scrivi adesso tutto quello che hai."),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(completa).toBeFocused();
    const modifica = page.getByRole("region", { name: "Locazione" }).getByRole("link", { name: "Modifica" });
    await modifica.click();
    await expect(foglio).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modifica).toBeFocused();
    // Scritti solo gli oneri, la casa resta ferma: ora manca il giorno, e il foglio si apre lì.
    await completa.click();
    await oneri.fill("60");
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(page.getByText("Locazione salvata.")).toBeVisible();
    await expect(perAttivarla.getByText("Manca il giorno entro cui si paga: si copia dal contratto.")).toBeVisible();
    await completa.click();
    const giorno = foglio.getByLabel("Si paga entro il giorno");
    await expect(giorno).toBeFocused();
    await expect(giorno).toBeInViewport();
    await giorno.fill("32");
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(foglio.getByRole("alert")).toHaveText("C'è un campo da correggere: è segnato qui sotto.");
    await expect(giorno).toHaveAccessibleDescription(/Scrivi un giorno del mese, da 1 a 31\./);
    await senzaErroriDiAccessibilita(page);
    await schermata(page, "p4-s1-0-giorno-da-correggere");
    await giorno.fill("5");
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(page.getByText("Locazione salvata. La casa è attiva: i clienti la vedono da oggi.")).toBeVisible();
    await expect(page.getByRole("region", { name: /^Per attivarla/ })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Locazione" }).getByText("5 del mese")).toBeVisible();
    await senzaErroriDiAccessibilita(page);
    await schermata(page, "p4-s1-0-attiva");
  });

  test("passi 1–4 e 7: Chiara apre il collegamento dell'SMS, entra, trova il benvenuto e la tessera; Sara la trova dal codice", async ({ browser }) => {
    // Venerdì 29 gennaio: l'adesione gratuita firmata, la forma al femminile. L'account lo crea Sara al banco, con il solo
    // cellulare: è lì che parte l'SMS «Adesione attiva».
    await database(async (db) => {
      await db.query("update casa set attiva_dal = '2027-01-25' where id = $1", [CASA]);
      await db.query("update persona set forma = 'femminile' where id = $1", [CHIARA]);
      await db.query("insert into informativa (persona_id, agenzia_id, giorno, da_lavoro_id) values ($1, $2, '2027-01-29', $3)", [CHIARA, AGENZIA, ID_SARA]);
      await db.query(
        `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
         values ($1, $2, 'inquilino', '2027-01-29', $1, $3)`,
        [CHIARA, AGENZIA, ID_SARA],
      );
    });
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    await saraEntra(sara, banco);
    const posta = await banco.newPage();
    await sara.goto(`/lavoro/persone/${CHIARA}?foglio=account`);
    const crea = sara.getByRole("dialog", { name: "Crea l'account di Chiara Monti" });
    await crea.getByLabel("Ho controllato il documento d'identità di Chiara Monti").check();
    await crea.getByLabel("Email o cellulare").fill(CELLULARE);
    await crea.getByRole("button", { name: "Manda il codice" }).click();
    await expect(crea.getByText(/^Il codice è partito verso/)).toBeVisible();
    await crea.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, IN_RUBRICA, "codice-account"));
    await crea.getByRole("button", { name: "Crea l'account" }).click();
    await expect(sara.getByText(/^Account creato: Chiara entra con un codice al /)).toBeVisible();

    // 1. L'SMS con il collegamento: nell'indirizzo niente nome né numero, e il codice sta dopo «#». Lo apre sul telefono.
    const sms = await ultimoMessaggio(posta, IN_RUBRICA, "adesione-attiva");
    expect(sms).toContain("da gennaio 2027 la tua adesione a ƎE è attiva");
    const collegamento = /http\S+\/passo#[\w-]{22}/.exec(sms)?.[0] ?? "";
    expect(new URL(collegamento).hash).not.toBe("");
    expect(collegamento).not.toMatch(/chiara|monti|347|0182/i);
    const contesto = await browser.newContext({ baseURL: "http://localhost:3100", viewport: { width: 390, height: 844 }, hasTouch: true });
    const telefono = await contesto.newPage();
    const chieste: string[] = [];
    telefono.on("request", (r) => chieste.push(r.url()));
    await telefono.goto(collegamento);
    await expect(telefono.getByRole("heading", { level: 1, name: "Ciao Chiara, manca un passo" })).toBeVisible();
    // Il codice del collegamento non è rimasto nella barra dell'indirizzo, né è partito in un indirizzo.
    expect(telefono.url()).toBe("http://localhost:3100/entra");
    for (const url of chieste) expect(url).not.toContain(new URL(collegamento).hash.slice(1));
    await expect(telefono.getByText("Il codice parte verso 347 •••• 182")).toBeVisible();
    expect(await telefono.content()).not.toMatch(/Monti|555|0182/);
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-1-manca-un-passo");
    await telefono.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(telefono.getByLabel("Codice di 6 cifre")).toBeFocused();
    expect(await telefono.content()).not.toMatch(/Monti|555|0182/);
    await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, IN_RUBRICA));
    await telefono.getByRole("button", { name: "Entra" }).click();

    // 2. Il benvenuto, con la tessera di rame.
    await expect(telefono).toHaveURL(/\/benvenuto$/);
    await expect(telefono.getByRole("heading", { level: 1, name: "Benvenuta in Connetto" })).toBeFocused();
    await expect(telefono.getByText("Ciao Chiara, ecco la tua tessera")).toBeVisible();
    const riga = telefono.getByText(/^Chiara Monti · inquilina · EE-\d{4}-\d{2} · da gennaio 2027$/);
    await expect(riga).toBeVisible();
    const codice = /EE-\d{4}-\d{2}/.exec((await riga.textContent()) ?? "")?.[0] ?? "";
    await expect(telefono.getByRole("button", { name: "Entra nella tua casa" })).toBeVisible();
    await telefono.waitForTimeout(2200); // le lettere e il riflesso finiscono: axe e la foto guardano la pagina ferma
    await senzaErroriDiAccessibilita(telefono);
    await nonEsceDiLato(telefono);
    await schermata(telefono, "p4-s1-2-benvenuto");
    await telefono.getByRole("button", { name: "Entra nella tua casa" }).click();
    await expect(telefono).toHaveURL(/\/casa$/);
    // Una volta sola: la riga della schermata Home. Porta alla guida nel profilo.
    const home = telefono.getByRole("link", { name: "Metti Connetto sulla schermata Home" });
    await expect(home).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-3-casa");
    await home.click();
    await expect(telefono).toHaveURL(/\/profilo#schermata-home$/);
    await expect(telefono.getByRole("heading", { level: 2, name: "Connetto sulla schermata Home" })).toBeInViewport();
    await senzaErroriDiAccessibilita(telefono);

    // 3. Le schede: la tessera, e «Ricevute» che dice da quando arriveranno.
    const schede = telefono.getByRole("navigation", { name: "Le tue pagine" });
    await expect(schede.getByRole("link")).toHaveText(["Casa", "Ricevute", "Tessera", "Documenti", "Profilo"]);
    await schede.getByRole("link", { name: "Tessera" }).click();
    await expect(telefono.getByRole("heading", { level: 1, name: "La tua tessera" })).toBeVisible();
    await expect(schede.getByRole("link", { name: "Tessera" })).toHaveAttribute("aria-current", "page");
    await expect(telefono.getByText(`Chiara Monti · inquilina · ${codice} · da gennaio 2027`)).toBeVisible();
    await expect(telefono.getByText("La tua adesione, firmata il 29 gennaio 2027.")).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-3-tessera");
    await schede.getByRole("link", { name: "Ricevute" }).click();
    await expect(telefono.getByText("Prima di febbraio 2027 le ricevute sono quelle di carta che ti ha dato ƎE: Connetto non le ha.")).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-3-ricevute");
    await schede.getByRole("link", { name: "Documenti" }).click();
    await expect(telefono.getByRole("heading", { level: 1, name: "Documenti" })).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-3-documenti");

    // 4. Esce e rientra con un codice nuovo: il benvenuto non torna, e nemmeno la riga della schermata Home. Il
    // collegamento dell'SMS è finito con il primo ingresso: apre l'accesso normale e non dice più chi è.
    await schede.getByRole("link", { name: "Profilo" }).click();
    await telefono.getByRole("button", { name: "Esci" }).click();
    await expect(telefono).toHaveURL(/\/entra\?uscita=1$/);
    await telefono.goto("about:blank");
    await telefono.goto(collegamento);
    await expect(telefono.getByRole("heading", { level: 1, name: "La tua casa, a portata di mano" })).toBeVisible();
    await expect(telefono.getByLabel("Email o numero di cellulare")).toHaveValue("");
    expect(await telefono.content()).not.toMatch(/Chiara|Monti|347/);
    await clienteEntra(telefono, CELLULARE, IN_RUBRICA);
    await expect(telefono).toHaveURL(/\/casa$/);
    await expect(telefono.getByRole("heading", { level: 1, name: "Ciao Chiara" })).toBeVisible();
    await expect(home).toHaveCount(0);

    // 7. Mercoledì 3 febbraio, al banco: Sara scrive il codice della tessera, senza trattini, e trova Chiara.
    await sara.goto("/lavoro");
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill(codice.replaceAll("-", ""));
    const trovata = sara.getByRole("region", { name: "Risultati della ricerca" }).getByRole("link");
    await expect(trovata).toHaveCount(1);
    await expect(trovata).toContainText("Chiara Monti");
    await expect(trovata).toContainText("Via del Pratello 12, int. 2");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "p4-s1-7-ricerca");
    await trovata.click();
    await expect(sara.getByRole("heading", { level: 1, name: "Chiara Monti" })).toBeVisible();
  });

  test("passo 5: il 1° febbraio il lavoro notturno apre febbraio; ripartito subito, non ne apre un secondo", async ({ page }) => {
    await database((db) => db.query("update casa set attiva_dal = '2027-01-25' where id = $1", [CASA]));
    const mesi = () =>
      database(async (db) =>
        (
          await db.query<{ mese: string; scadenza: string; voce: string; importo: number }>(
            `select k.mese::text as mese, k.scadenza::text as scadenza, r.voce, r.importo from canone_del_mese k
               join riga_del_canone r on r.canone_del_mese_id = k.id where k.locazione_id = $1 order by k.mese, r.voce`,
            [LOCAZIONE],
          )
        ).rows,
      );
    // La notte prima non c'è ancora niente da aprire per questa casa.
    laNotte("2027-01-31");
    expect(await mesi()).toEqual([]);
    const febbraio = [
      { mese: "2027-02-01", scadenza: "2027-02-05", voce: "canone", importo: 85_000 },
      { mese: "2027-02-01", scadenza: "2027-02-05", voce: "oneri", importo: 6_000 },
    ];
    expect(laNotte("2027-02-01")).toMatch(/canoni-del-mese: fatto, 2$/m); // con Via dei Tigli 14
    expect(await mesi()).toEqual(febbraio);
    expect(laNotte("2027-02-01")).toMatch(/canoni-del-mese: niente da fare$/m);
    expect(await mesi()).toEqual(febbraio);

    // Il lavoro notturno è appena arrivato in fondo: la pagina «salute», aperta a tutti, dice sì e nient'altro.
    const risposta = await page.goto("/salute");
    expect(risposta?.status()).toBe(200);
    await expect(page.locator("body")).toHaveText(/^\s*Sì\s*/);
    await senzaErroriDiAccessibilita(page);
  });
});
