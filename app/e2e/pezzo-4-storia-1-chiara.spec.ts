import { expect, test } from "@playwright/test";
import {
  clienteEntra,
  database,
  guarda,
  laPaginaIntera,
  nonEsceDiLato,
  saraEntra,
  schermata,
  senzaErroriDiAccessibilita,
  senzaNumeriACaso,
  ultimoCodice,
  ultimoMessaggio,
} from "./aiuto.ts";
import { ilGiorno, inLettere, meseEAnno, OGGI, piuGiorni, PRIMO } from "./giorni.ts";
import { AGENZIA, CASA, CHIARA, ID_SARA, laNotte, LOCAZIONE, MARTA, preparaIlPratello, togliIlPratello } from "./pratello.ts";
import { giorno as inPagina } from "../src/guardiano/parole.ts";

// Storia 1 del pezzo 4 in docs/storie-di-prova.md, «Chiara entra prima del 1° febbraio, e il 1° febbraio trova il suo
// mese». Nella sessione 4a il passo 5, con il lavoro notturno vero (npm run notte -- --prova --oggi AAAA-MM-GG), e ciò che
// viene prima: la casa con tutte le firme che si attiva solo quando Sara copia dal contratto i dati del canone che mancano.
// Nella sessione 4b i passi 1–4 e 7: il collegamento «manca un passo», il benvenuto, la tessera e la ricerca di Sara; dalla
// 4c il passo 3 con la riga della casa che ancora non vede. I passi 6 e 8 sono in pezzo-4-la-casa-a-inizio-mese.spec.ts.
// L'orologio è quello vero: il 1° febbraio 2027 è il primo del mese prossimo (e2e/giorni.ts); l'attivazione del 25
// gennaio, l'adesione e l'account del 29 sono oggi. All'inizio c'è solo la casa di e2e/pratello.ts.
const LA_CASA = "Via del Pratello 12, int. 2";
const CELLULARE = "347 555 0182";
const IN_RUBRICA = "+393475550182";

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
    await expect(perAttivarla.getByText("Il resto si completa anche dopo l'attivazione.")).toBeVisible();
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
      foglio.getByText("Appena ci sono, la casa si attiva: da lì si aggiunge quello che manca e si correggono solo canone, oneri e giorno."),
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

  // Prova normale della 4d (PRODUCT.md §12, 21/12/2026): i dati ancora vuoti si aggiungono a casa attiva. Qui manca anche
  // l'ingresso di Chiara, che la prova toglie e Sara riscrive.
  test("a casa attiva Sara completa la locazione: solo i campi vuoti, e chi arriva dopo non cambia quello che è scritto", async ({ page, context }) => {
    await database((db) => db.query("update inquilino set dal = null where locazione_id = $1", [LOCAZIONE]));
    await saraEntra(page, context);
    await page.goto(`/lavoro/case/${CASA}`);
    const locazione = page.getByRole("region", { name: "Locazione" });
    const completa = locazione.getByRole("link", { name: "Completa la locazione" });
    await expect(locazione.getByText("Casa attiva: si scrive quello che è ancora da inserire e, se c'è, il rimborso dell'assicurazione. Canone, oneri e giorno si correggono; il resto per ora non si cambia da qui.")).toBeVisible();
    await expect(locazione.getByRole("link", { name: "Modifica" })).toHaveCount(0);
    await guarda(page, "p4-4d-casa-attiva-da-completare");

    // Con la sola tastiera: si apre, si chiude rendendo il fuoco, si riapre.
    const foglio = page.getByRole("dialog", { name: "Completa la locazione" });
    await completa.press("Enter");
    await expect(foglio).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(new RegExp(`/lavoro/case/${CASA}$`));
    await expect(completa).toBeFocused();
    await completa.press("Enter");
    await expect(foglio.getByText("Ricontrolla prima di salvare: a casa attiva quello che scrivi, per ora, non si cambia più da qui.")).toBeVisible();
    for (const scritto of ["Tipo di contratto", "Decorrenza", "Canone", "Oneri accessori in acconto", "Si paga entro il giorno"]) {
      await expect(foglio.getByLabel(scritto, { exact: true })).toHaveCount(0);
    }
    await guarda(page, "p4-4d-foglio-completa");
    const ingresso = foglio.getByLabel("Ingresso di Chiara Monti");
    await expect(ingresso).toHaveAccessibleDescription("Da questo giorno vede la casa in Connetto, se ha già l'account.");
    // Un giorno prima della decorrenza: il foglio resta aperto e dice perché.
    await ingresso.fill(piuGiorni(PRIMO, -1));
    await foglio.getByRole("button", { name: "Salva" }).press("Enter");
    await expect(foglio.getByRole("alert")).toHaveText("C'è un campo da correggere: è segnato qui sotto.");
    await guarda(page, "p4-4d-foglio-da-correggere");
    await ingresso.fill(PRIMO);
    await foglio.getByLabel("Estremi della registrazione").fill("n. 1234 serie 3T");

    // Intanto da un altro computer qualcuno ha già scritto la registrazione: resta la sua, e la pagina lo dice.
    await database((db) => db.query("update locazione set registrazione = 'n. 9876 serie 3T' where id = $1", [LOCAZIONE]));
    await foglio.getByRole("button", { name: "Salva" }).press("Enter");
    await expect(foglio).toHaveCount(0);
    await expect(page.getByRole("status")).toContainText("già scritt");
    await expect(locazione.getByText("n. 9876 serie 3T")).toBeVisible();
    await expect(page.getByText("n. 1234 serie 3T")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Persone" }).getByText(`Ingresso: ${inPagina(PRIMO)}`)).toBeVisible();
    await guarda(page, "p4-4d-completata-in-parte");
  });

  test("passi 1–4 e 7: Chiara apre il collegamento dell'SMS, entra, trova il benvenuto e la tessera; Sara la trova dal codice", async ({ browser }) => {
    // Venerdì 29 gennaio: l'adesione gratuita firmata, la forma al femminile. L'account lo crea Sara al banco, con il solo
    // cellulare: è lì che parte l'SMS «Adesione attiva».
    await database(async (db) => {
      await db.query("update persona set forma = 'femminile' where id = $1", [CHIARA]);
      await db.query("insert into informativa (persona_id, agenzia_id, come, giorno, da_lavoro_id) values ($1, $2, 'in-agenzia', $4, $3)", [CHIARA, AGENZIA, ID_SARA, OGGI]);
      await db.query(
        `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
         values ($1, $2, 'inquilino', $4, $1, $3)`,
        [CHIARA, AGENZIA, ID_SARA, OGGI],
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
    expect(sms).toContain(`da ${meseEAnno(OGGI)} la tua adesione a ƎE è attiva`);
    const collegamento = /http\S+\/passo#[\w-]{22}/.exec(sms)?.[0] ?? "";
    expect(new URL(collegamento).hash).not.toBe("");
    // Il codice, a caso, può avere «347» da sé: lì si guarda il numero intero.
    expect(collegamento).not.toMatch(/chiara|monti|3475550182/i);
    expect(collegamento.split("#")[0]).not.toMatch(/347|0182/);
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
    expect(senzaNumeriACaso(await laPaginaIntera(telefono))).not.toMatch(/Monti|555|0182/);
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-1-manca-un-passo");
    await telefono.getByRole("button", { name: "Chiedi il codice" }).click();
    await expect(telefono.getByLabel("Codice di 6 cifre")).toBeFocused();
    expect(senzaNumeriACaso(await laPaginaIntera(telefono))).not.toMatch(/Monti|555|0182/);
    await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, IN_RUBRICA));
    await telefono.getByRole("button", { name: "Entra" }).click();

    // 2. Il benvenuto, con la tessera di rame.
    await expect(telefono).toHaveURL(/\/benvenuto$/);
    await expect(telefono.getByRole("heading", { level: 1, name: "Benvenuta in Connetto" })).toBeFocused();
    await expect(telefono.getByText("Ciao Chiara, ecco la tua tessera")).toBeVisible();
    const riga = telefono.getByText(new RegExp(`^Chiara Monti · inquilina · EE-\\d{4}-\\d{2} · da ${meseEAnno(OGGI)}$`));
    await expect(riga).toBeVisible();
    const codice = /EE-\d{4}-\d{2}/.exec((await riga.textContent()) ?? "")?.[0] ?? "";
    await expect(telefono.getByRole("button", { name: "Entra nella tua casa" })).toBeVisible();
    await telefono.waitForTimeout(2200); // le lettere e il riflesso finiscono: axe e la foto guardano la pagina ferma
    await senzaErroriDiAccessibilita(telefono);
    await nonEsceDiLato(telefono);
    await schermata(telefono, "p4-s1-2-benvenuto");
    await telefono.getByRole("button", { name: "Entra nella tua casa" }).click();
    await expect(telefono).toHaveURL(/\/casa$/);
    // 3. In cima, la casa che ancora non vede e il giorno; di quella casa nient'altro, nemmeno nel codice della pagina.
    const daVedere = `Via del Pratello 12 la vedrai dal ${inLettere(PRIMO)}, il primo giorno del tuo affitto.`;
    await expect(telefono.getByText(daVedere, { exact: true })).toBeVisible();
    expect((await telefono.content()).replaceAll(daVedere, "")).not.toMatch(new RegExp(`Pratello|int\\. 2|Marta|Paolo|Gentile|${CASA}|${LOCAZIONE}`));
    // Il canone, 850 €: anche il codice della tessera è a caso.
    expect(senzaNumeriACaso(await laPaginaIntera(telefono)).replaceAll(codice, "")).not.toContain("850");
    // Una volta sola: la riga della schermata Home. Porta alla guida nel profilo.
    const home = telefono.getByRole("link", { name: "Metti Connetto sulla schermata Home" });
    await expect(home).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-3-casa");
    await home.click();
    await expect(telefono).toHaveURL(/\/profilo#schermata-home$/);
    await expect(telefono.getByRole("heading", { level: 2, name: "Connetto sulla schermata Home" })).toBeInViewport();
    // Dal collegamento la guida è già aperta; entrando nel profilo da sé resta chiusa (redesign del 22/12/2026).
    const passi = telefono.getByRole("heading", { level: 3, name: "Con un iPhone, in Safari" });
    await expect(passi).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await telefono.goto("/profilo");
    await expect(passi).toBeHidden();
    await telefono.getByText("Connetto sulla schermata Home").click();
    await expect(passi).toBeVisible();

    // Con l'indirizzo della casa, «Casa non trovata».
    expect((await telefono.goto(`/casa/${CASA}`))?.status()).toBe(404);
    await expect(telefono.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-3-casa-non-trovata");
    await telefono.getByRole("link", { name: "La tua casa" }).click();
    await expect(telefono.getByText(daVedere, { exact: true })).toBeVisible();

    // Le schede: la tessera, e «Ricevute» che dice da quando arriveranno.
    const schede = telefono.getByRole("navigation", { name: "Le tue pagine" });
    await expect(schede.getByRole("link")).toHaveText(["Casa", "Ricevute", "Tessera", "Documenti", "Profilo"]);
    await schede.getByRole("link", { name: "Tessera" }).click();
    await expect(telefono.getByRole("heading", { level: 1, name: "La tua tessera" })).toBeVisible();
    await expect(schede.getByRole("link", { name: "Tessera" })).toHaveAttribute("aria-current", "page");
    await expect(telefono.getByText(`Chiara Monti · inquilina · ${codice} · da ${meseEAnno(OGGI)}`)).toBeVisible();
    await expect(telefono.getByText(`La tua adesione, firmata ${ilGiorno(OGGI)}.`)).toBeVisible();
    await senzaErroriDiAccessibilita(telefono);
    await schermata(telefono, "p4-s1-3-tessera");
    await schede.getByRole("link", { name: "Ricevute" }).click();
    await expect(telefono.getByText(`Si comincia con il canone di ${meseEAnno(PRIMO)}.`)).toBeVisible();
    // Non ha ancora abitato lì: niente ricevute di carta da cercare (Chiara simulata, sessione 4e).
    await expect(telefono.getByText(/di carta/)).toHaveCount(0);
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
    expect(senzaNumeriACaso(await laPaginaIntera(telefono))).not.toMatch(/Chiara|Monti|347/);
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
    laNotte(piuGiorni(PRIMO, -1));
    expect(await mesi()).toEqual([]);
    const febbraio = [
      { mese: PRIMO, scadenza: piuGiorni(PRIMO, 4), voce: "canone", importo: 85_000 },
      { mese: PRIMO, scadenza: piuGiorni(PRIMO, 4), voce: "oneri", importo: 6_000 },
    ];
    expect(laNotte(PRIMO)).toMatch(/canoni-del-mese: fatto, 2$/m); // con Via dei Tigli 14
    expect(await mesi()).toEqual(febbraio);
    expect(laNotte(PRIMO)).toMatch(/canoni-del-mese: niente da fare$/m);
    expect(await mesi()).toEqual(febbraio);

    // Il lavoro notturno è appena arrivato in fondo: la pagina «salute», aperta a tutti, dice sì e nient'altro.
    const risposta = await page.goto("/salute");
    expect(risposta?.status()).toBe(200);
    await expect(page.locator("body")).toHaveText(/^\s*Sì\s*/);
    await senzaErroriDiAccessibilita(page);
  });
});
