import { expect, test, type Page } from "@playwright/test";
import { chiediIlCodice, COMPUTER, database, nonEsceDiLato, saraEntra, schermata, senzaErroriDiAccessibilita, togliGliIncarichi, ultimoCodice } from "./aiuto.ts";
import { PRIMO, piuGiorni } from "./giorni.ts";
import { giorno } from "../src/guardiano/parole.ts";

// Storia 1 del pezzo 2 in docs/storie-di-prova.md, «Sara inserisce in ufficio l'altra casa di Marta», nel browser,
// sull'app costruita (build-prova). Via del Pratello 12 e Chiara Monti le crea la prova stessa, senza toccare Via dei
// Tigli 14; prima toglie quelle di un giro precedente. L'orologio è quello vero: la decorrenza del 1° febbraio 2027
// è il primo del mese prossimo, e l'ingresso sbagliato del 1° gennaio il giorno prima (e2e/giorni.ts). I numeri in cima alla coda arrivano con la sessione 2c:
// «voci in coda» da 0 a 1 (passo 7); «registrato oggi» cresce di 5 (la casa, Marta, Paolo, Chiara e la locazione salvata
// una volta: il salvataggio con l'errore non scrive niente). Le altre prove possono aver registrato qualcosa oggi.
const MARTA = "marta.ferri@esempio.it";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const PRATELLO = "Via del Pratello";
// Il numero accanto a una parola dei numeri del giorno, in cima alla coda.
const numero = async (pagina: Page, testo: string) =>
  Number(await pagina.getByRole("term").filter({ hasText: new RegExp(`^${testo}$`) }).locator("xpath=following-sibling::dd").textContent());

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 2, storia 1. Sara inserisce in ufficio l'altra casa di Marta", () => {
  test.beforeAll(async () => {
    await database(async (db) => {
      const pratello = `select id from casa where via = '${PRATELLO}'`;
      // Dalla 3a la casa di un giro precedente può avere l'incarico firmato (storia 1 del pezzo 3).
      await togliGliIncarichi(db, pratello);
      // Dalla 2c la casa di un giro precedente ha i suoi fatti nel quaderno, che non si cancellano: solo qui, nel
      // database di prova e dentro una transazione, il blocco si sospende per togliere i fatti di quella casa.
      await db.query("begin");
      await db.query("alter table fatto disable trigger quaderno_fisso");
      await db.query(
        `delete from fatto where casa_id in (${pratello}) or locazione_id in (select id from locazione where casa_id in (${pratello}))`,
      );
      await db.query("alter table fatto enable trigger quaderno_fisso");
      await db.query("commit");
      await db.query(`delete from inquilino where locazione_id in (select id from locazione where casa_id in (${pratello}))`);
      await db.query(`delete from locazione where casa_id in (${pratello})`);
      await db.query(`delete from proprieta where casa_id in (${pratello})`);
      await db.query(`delete from casa where via = '${PRATELLO}'`);
      await db.query("delete from persona p where nome = 'Chiara' and cognome = 'Monti' and not exists (select 1 from account a where a.persona_id = p.id)");
      await db.query("delete from sms_del_giorno; delete from limite_richieste; update account_di_lavoro set aperti_di_recente = null");
      await db.query("delete from limite_di_accesso where account_id = (select id from account where persona_id = $1)", [ID_MARTA]);
      await db.query("delete from verifica where identificativo = $1", [`sign-in-otp-${MARTA}`]);
    });
  });

  test("passi 1–8: la casa nasce dall'indirizzo, con le persone e la locazione, e Marta non la vede ancora", async ({ browser }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();

    // 1. Sara apre la coda: niente in coda.
    await saraEntra(sara, banco);
    await sara.getByRole("navigation", { name: "Spazio di lavoro" }).first().getByRole("link", { name: "Coda" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Coda" })).toBeVisible();
    await expect(sara.getByText("Niente in coda")).toBeVisible();
    expect(await numero(sara, "voci in coda")).toBe(0);
    const registratoPrima = await numero(sara, "registrato oggi");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-1-coda-vuota");

    // 2. «Nuova casa»: per sbaglio Via dei Tigli 14, interno 3, che c'è già, con «Aprila»; poi Via del Pratello 12.
    // «Nuova casa» sta nella scheda «Case» e in fondo alla ricerca senza risultati (DESIGN.md, «come nasce una casa»).
    await sara.getByRole("navigation", { name: "Spazio di lavoro" }).first().getByRole("link", { name: "Case" }).click();
    await expect(sara.getByRole("main").getByRole("link", { name: "Nuova casa" })).toBeVisible();
    await sara.getByRole("searchbox", { name: "Trova cliente o casa" }).fill("pratello 12");
    const risultati = sara.getByRole("region", { name: "Risultati della ricerca" });
    await expect(risultati.getByRole("status")).toHaveText("Nessuna casa per «pratello 12».");
    await senzaErroriDiAccessibilita(sara);
    await risultati.getByRole("link", { name: "Nuova casa" }).click();
    const nuova = sara.getByRole("dialog", { name: "Nuova casa" });
    await nuova.getByLabel("Via").fill("Via dei Tigli");
    await nuova.getByLabel("Civico").fill("14");
    await nuova.getByLabel("Interno").fill("3");
    await nuova.getByLabel("Comune").fill("Bologna");
    await senzaErroriDiAccessibilita(sara);
    await nuova.getByRole("button", { name: "Crea la scheda" }).click();
    await expect(nuova.getByText("Via dei Tigli 14, int. 3, Bologna è già in Connetto.")).toBeVisible();
    await expect(nuova.getByRole("link", { name: "Aprila" })).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-2-gia-in-connetto");
    // Un apostrofo incollato da un documento, che le ricevute non sanno stampare: si ferma qui (sessione 6c).
    await nuova.getByLabel("Via").fill("Via dell\u02BCIndipendenza");
    await nuova.getByRole("button", { name: "Crea la scheda" }).click();
    await expect(nuova.getByRole("alert")).toHaveText("Togli «\u02BC» dalla via: sulle ricevute non si può stampare. Se è un apostrofo o un trattino, riscrivilo con la tastiera.");
    await expect(nuova.getByLabel("Via")).toHaveAttribute("aria-invalid", "true");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-2-non-si-stampa");
    await nuova.getByLabel("Via").fill(PRATELLO);
    await nuova.getByLabel("Civico").fill("12");
    await nuova.getByLabel("Interno").fill("2");
    await nuova.getByRole("button", { name: "Crea la scheda" }).click();
    await expect(sara.getByRole("heading", { level: 1, name: "Via del Pratello 12, int. 2" })).toBeVisible();
    await expect(sara.getByRole("heading", { level: 2, name: "Per attivarla mancano 3 cose" })).toBeVisible();
    await expect(sara.getByText("I clienti la vedono dall'attivazione.")).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-2-scheda-nuova");
    const casa = new URL(sara.url()).pathname;
    const persone = sara.getByRole("region", { name: "Persone" });

    // 3. «Aggiungi un proprietario»: scrive «ferri» e sceglie Marta, con la sua riga «chi è e dove».
    await persone.getByRole("link", { name: "Aggiungi un proprietario" }).click();
    const proprietario = sara.getByRole("dialog", { name: "Aggiungi un proprietario" });
    await proprietario.getByLabel("Cerca fra le persone e le società dell'agenzia").fill("ferri");
    const trovate = proprietario.getByRole("list", { name: "Persone trovate" });
    await expect(trovate.getByText(/^Marta Ferri · possiede Via dei Tigli 14, int\. 3/)).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-3-scegli-marta");
    await trovate.getByRole("button", { name: "Scegli Marta Ferri" }).click();
    await expect(sara.getByText("Marta Ferri è fra i proprietari.")).toBeVisible();

    // 4. Per Paolo, di fretta, «Aggiungi una persona nuova»: Connetto chiede se è la stessa persona. Nessun doppione.
    await persone.getByRole("link", { name: "Aggiungi un proprietario" }).click();
    await proprietario.getByText("Non c'è? Aggiungi una persona nuova").click();
    await proprietario.getByLabel("Nome", { exact: true }).fill("Paolo");
    await proprietario.getByLabel("Cognome", { exact: true }).fill("Gentile");
    await proprietario.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(proprietario.getByRole("alert")).toHaveText(
      /^In Connetto c'è già Paolo Gentile · possiede Via dei Tigli 14, int\. 3.*\. È la stessa persona\?$/,
    );
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-4-stessa-persona");
    await proprietario.getByRole("button", { name: "Sì, usa questa" }).click();
    await expect(sara.getByText("Paolo Gentile è fra i proprietari.")).toBeVisible();
    await expect(persone.getByRole("link", { name: /^(Marta Ferri|Paolo Gentile)$/ })).toHaveText(["Marta Ferri", "Paolo Gentile"]);
    expect(await database(async (db) => (await db.query("select 1 from persona where nome = 'Paolo' and cognome = 'Gentile'")).rowCount)).toBe(1);

    // 5. «Aggiungi un inquilino»: «monti» non trova nessuno; Chiara Monti nasce con nome e cognome.
    await persone.getByRole("link", { name: "Aggiungi un inquilino" }).click();
    const inquilino = sara.getByRole("dialog", { name: "Aggiungi un inquilino" });
    await inquilino.getByLabel("Cerca fra le persone e le società dell'agenzia").fill("monti");
    await expect(inquilino.getByRole("status")).toHaveText("Nessuna persona o società per «monti».");
    await expect(inquilino.getByRole("paragraph").filter({ hasText: /^Nessuna persona o società per «monti»\.$/ })).toBeVisible();
    await inquilino.getByText("Non c'è? Aggiungi una persona nuova").click();
    await expect(inquilino.getByText("Email e cellulare si scrivono al banco, con l'account.")).toBeVisible();
    await inquilino.getByLabel("Nome", { exact: true }).fill("Chiara");
    await inquilino.getByLabel("Cognome", { exact: true }).fill("Monti");
    await inquilino.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(sara.getByText("Chiara Monti è fra gli inquilini.")).toBeVisible();

    // 6. La locazione: decorrenza, canone «850», oneri «60,00», i due regimi; la registrazione resta «da inserire».
    // L'ingresso di Chiara il giorno prima è prima della decorrenza: il modulo lo dice, e lei corregge.
    const locazione = sara.getByRole("region", { name: "Locazione" });
    await locazione.getByRole("link", { name: "Modifica" }).click();
    const foglio = sara.getByRole("dialog", { name: "Locazione in corso" });
    await foglio.getByLabel("Decorrenza").fill(PRIMO);
    await foglio.getByLabel("Canone", { exact: true }).fill("850");
    await foglio.getByLabel("Oneri accessori in acconto").fill("60,00");
    // Dalla sessione 4a anche il giorno entro cui si paga: come decorrenza, canone e oneri, serve per attivare la casa.
    await foglio.getByLabel("Si paga entro il giorno").fill("5");
    await foglio.getByLabel("Regime fiscale di Marta Ferri").selectOption({ label: "Cedolare secca" });
    await foglio.getByLabel("Regime fiscale di Paolo Gentile").selectOption({ label: "Ordinario" });
    await foglio.getByLabel("Ingresso di Chiara Monti").fill(piuGiorni(PRIMO, -1));
    await senzaErroriDiAccessibilita(sara);
    // Mancano ancora le firme: salvare non attiva la casa, e il foglio non lo dice.
    await expect(foglio.getByText(/^Appena ci sono, la casa si attiva/)).toHaveCount(0);
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(foglio.getByRole("alert")).toHaveText("C'è un campo da correggere: è segnato qui sotto.");
    await expect(foglio.getByLabel("Ingresso di Chiara Monti")).toHaveAccessibleDescription(
      "L'ingresso è prima della decorrenza: controlla le due date.",
    );
    await expect(foglio.getByLabel("Canone", { exact: true })).toHaveValue("850");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-6-ingresso-prima");
    await foglio.getByLabel("Ingresso di Chiara Monti").fill(PRIMO);
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(sara.getByText("Locazione salvata.")).toBeVisible();
    const dato = (etichetta: string) => locazione.getByRole("term").filter({ hasText: new RegExp(`^${etichetta}$`) }).locator("xpath=following-sibling::dd");
    await expect(dato("Decorrenza")).toHaveText(giorno(PRIMO));
    await expect(dato("Canone")).toHaveText("850,00 €");
    await expect(dato("Oneri accessori in acconto")).toHaveText("60,00 €");
    await expect(dato("Si paga entro il giorno")).toHaveText("5 del mese");
    await expect(dato("Regime di Marta Ferri")).toHaveText("Cedolare secca");
    await expect(dato("Regime di Paolo Gentile")).toHaveText("Ordinario");
    await expect(dato("Estremi della registrazione")).toHaveText("da inserire");
    await expect(dato("Estremi della registrazione").locator("span")).toHaveClass(/text-ambra/);
    await expect(persone.getByText(`Ingresso: ${giorno(PRIMO)}`)).toBeVisible();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-6-locazione-salvata");
    // Un collegamento «Completa la locazione» rimasto aperto, con i dati ormai scritti: chiuso il foglio il fuoco va a «Modifica».
    await sara.goto(`${casa}?foglio=locazione&campo=oneri`);
    await expect(foglio).toBeVisible();
    await sara.keyboard.press("Escape");
    await expect(locazione.getByRole("link", { name: "Modifica" })).toBeFocused();

    // 7. La casa entra in coda fra le «Attivazioni da completare». Le voci in coda passano a 1.
    await sara.getByRole("navigation", { name: "Spazio di lavoro" }).first().getByRole("link", { name: "Coda" }).click();
    const attivazioni = sara.getByRole("region", { name: "Attivazioni da completare" });
    // Dalla 3b Marta ha già l'adesione da proprietaria (dati di Via dei Tigli 14), che vale anche per questa casa.
    await expect(attivazioni.getByRole("link")).toHaveText([/^Via del Pratello 12, int\. 2.*Marta Ferri · manca l'incarico di gestione$/]);
    expect(await numero(sara, "voce in coda")).toBe(1);
    expect(await numero(sara, "registrato oggi")).toBe(registratoPrima + 5);
    await expect(sara.getByText("Niente in coda")).toHaveCount(0);
    await senzaErroriDiAccessibilita(sara);
    // Lo stesso numero accanto a «Coda» (pezzo 5, sessione 5d), nella barra laterale e, sul telefono, nella scheda in basso.
    const accanto = sara.getByRole("navigation", { name: "Spazio di lavoro" }).getByRole("link", { name: /^Coda ?1 voce$/ });
    await expect(accanto).toBeVisible();
    await schermata(sara, "s1-7-coda-con-attivazione");
    const schermo = sara.viewportSize() ?? COMPUTER;
    await sara.setViewportSize({ width: 360, height: 800 });
    await expect(accanto).toBeVisible();
    await nonEsceDiLato(sara);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-7-coda-con-attivazione-360");
    await sara.setViewportSize(schermo);
    await attivazioni.getByRole("link").click();
    await expect(sara.getByRole("heading", { level: 1, name: "Via del Pratello 12, int. 2" })).toBeVisible();
    expect(new URL(sara.url()).pathname).toBe(casa);

    // 8. Marta entra con il codice: vede solo Via dei Tigli 14, e Via del Pratello 12 è «non trovata». Nella sua
    // pagina, Sara legge che la vedrà dall'attivazione.
    const telefono = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    const posta = await (await browser.newContext({ baseURL: "http://localhost:3100" })).newPage();
    await telefono.goto("/entra");
    await chiediIlCodice(telefono, MARTA);
    await telefono.getByLabel("Codice di 6 cifre").fill(await ultimoCodice(posta, MARTA));
    await telefono.getByRole("button", { name: "Entra" }).click();
    await expect(telefono).toHaveURL(/\/casa$/);
    await expect(telefono.getByRole("main").getByText("Via dei Tigli 14, int. 3, Bologna", { exact: true })).toBeVisible();
    expect(await telefono.content()).not.toContain("Pratello");
    await schermata(telefono, "s1-8-marta-la-casa");
    const idPratello = casa.split("/").at(-1) ?? "";
    expect((await telefono.goto(`/casa/${idPratello}`))?.status()).toBe(404);
    await expect(telefono.getByRole("heading", { level: 1, name: "Casa non trovata" })).toBeVisible();

    await sara.goto(`/lavoro/persone/${ID_MARTA}`);
    const cosaVede = sara.getByRole("region", { name: "Cosa vede Marta in Connetto" });
    const riga = cosaVede.getByRole("listitem").filter({ hasText: "Via del Pratello 12" });
    await expect(riga).toContainText("La vedrà dall'attivazione.");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "s1-8-cosa-vede-marta");
  });
});
