import { expect, test, type Page } from "@playwright/test";
import { database, saraEntra, schermata, senzaErroriDiAccessibilita } from "./aiuto.ts";

// Storia 1 del pezzo 2-bis in docs/storie-di-prova.md, «Sara inserisce in ufficio le case della Glicini Immobiliare»,
// passi 1–6, nel browser, sull'app costruita (build-prova). Il passo 7 (la società nella ricerca) arriva con la 2-bis b.
// Via dei Glicini 8 e 10, la Glicini e Davide Russo li crea la prova stessa, senza toccare Via dei Tigli 14, e li toglie
// prima e dopo. La partita IVA 01234565008 ha il codice d'ufficio «500», che non esiste. L'orologio è quello vero: la
// decorrenza del 1° febbraio 2027 resta nel futuro. «Registrato oggi» cresce di 7: la casa 8, la società
// creata, la società e Davide aggiunti, la locazione salvata, la casa 10 e la società aggiunta; gli invii con un errore e
// «è già in Connetto» non scrivono niente. Le altre prove possono aver registrato qualcosa oggi.
const GLICINI = "Via dei Glicini";
const PIVA = "01234565008";
const SOCIETA = "Glicini Immobiliare S.r.l.";
// Il numero accanto a una parola dei numeri del giorno, in cima alla coda.
const numero = async (pagina: Page, testo: string) =>
  Number(await pagina.getByRole("term").filter({ hasText: new RegExp(`^${testo}$`) }).locator("xpath=following-sibling::dd").textContent());

test.use({ baseURL: "http://localhost:3100" });

test.describe("Pezzo 2-bis, storia 1. Sara inserisce in ufficio le case della Glicini Immobiliare", () => {
  // Dopo, perché le altre storie (il Pratello) cominciano con la coda vuota; prima, per un giro interrotto.
  const togliLeCaseDellaGlicini = () =>
    database(async (db) => {
      const glicini = `select id from casa where via = '${GLICINI}'`;
      const societa = `select id from societa where partita_iva = '${PIVA}'`;
      // I fatti del quaderno non si cancellano: solo qui, nel database di prova e dentro una transazione, il blocco si
      // sospende per togliere quelli delle case e della società della prova.
      await db.query("begin");
      await db.query("alter table fatto disable trigger quaderno_fisso");
      await db.query(
        `delete from fatto where casa_id in (${glicini}) or societa_id in (${societa})
           or locazione_id in (select id from locazione where casa_id in (${glicini}))`,
      );
      await db.query("alter table fatto enable trigger quaderno_fisso");
      await db.query("commit");
      await db.query(`delete from inquilino where locazione_id in (select id from locazione where casa_id in (${glicini}))`);
      await db.query(`delete from locazione where casa_id in (${glicini})`);
      await db.query(`delete from proprieta where casa_id in (${glicini})`);
      await db.query(`delete from casa where via = '${GLICINI}'`);
      await db.query(`delete from societa where partita_iva = '${PIVA}'`);
      await db.query("delete from persona p where nome = 'Davide' and cognome = 'Russo' and not exists (select 1 from account a where a.persona_id = p.id)");
      await db.query("delete from sms_del_giorno; delete from limite_richieste; update account_di_lavoro set aperti_di_recente = null");
    });
  test.beforeAll(togliLeCaseDellaGlicini);
  test.afterAll(togliLeCaseDellaGlicini);

  test("passi 1–6: la Glicini nasce una volta sola, con il suo regime, e la casa entra in coda con il suo nome", async ({ browser }) => {
    const banco = await browser.newContext({ baseURL: "http://localhost:3100" });
    const sara = await banco.newPage();
    const navigazione = () => sara.getByRole("navigation", { name: "Spazio di lavoro" }).first();
    const creaLaCasa = async (civico: string) => {
      await navigazione().getByRole("link", { name: "Case" }).click();
      await sara.getByRole("main").getByRole("link", { name: "Nuova casa" }).click();
      const nuova = sara.getByRole("dialog", { name: "Nuova casa" });
      await nuova.getByLabel("Via").fill(GLICINI);
      await nuova.getByLabel("Civico").fill(civico);
      await nuova.getByLabel("Comune").fill("Bologna");
      await nuova.getByRole("button", { name: "Crea la scheda" }).click();
      await expect(sara.getByRole("heading", { level: 1, name: `${GLICINI} ${civico}` })).toBeVisible();
    };

    await saraEntra(sara, banco);
    await navigazione().getByRole("link", { name: "Coda" }).click();
    const registratoPrima = await numero(sara, "registrato oggi");

    // 1. «Nuova casa»: Via dei Glicini 8, Bologna.
    await creaLaCasa("8");
    const casa8 = new URL(sara.url()).pathname;
    const persone = sara.getByRole("region", { name: "Persone" });

    // 2. «Aggiungi un proprietario»: «glicini» non trova nessuno. «Aggiungi una società nuova» con una cifra sbagliata
    // nella partita IVA: Connetto dice di controllarla, e lei la corregge.
    await persone.getByRole("link", { name: "Aggiungi un proprietario" }).click();
    const proprietario = sara.getByRole("dialog", { name: "Aggiungi un proprietario" });
    await proprietario.getByLabel("Cerca fra le persone dell'agenzia").fill("glicini");
    await expect(proprietario.getByRole("status")).toHaveText("Nessuna persona per «glicini».");
    await proprietario.getByText("Aggiungi una società nuova").click();
    await proprietario.getByLabel("Ragione sociale").fill(SOCIETA);
    await proprietario.getByLabel("Partita IVA").fill("01234565003");
    await proprietario.getByLabel("Via").fill("Via Riva di Reno");
    await proprietario.getByLabel("Civico").fill("40");
    await proprietario.getByLabel("Comune").fill("Bologna");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s1-2-societa-nuova");
    await proprietario.getByRole("button", { name: "Aggiungi la società" }).click();
    const riepilogo = proprietario.getByRole("alert");
    await expect(riepilogo).toHaveText("C'è un campo da correggere: è segnato qui sotto.");
    await expect(riepilogo).toBeFocused();
    await expect(proprietario.getByLabel("Partita IVA")).toHaveAccessibleDescription(
      "11 cifre, con o senza «IT». Controlla la partita IVA: una cifra non torna.",
    );
    await expect(proprietario.getByLabel("Ragione sociale")).toHaveValue(SOCIETA);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s1-2-partita-iva-sbagliata");
    await proprietario.getByLabel("Partita IVA").fill(PIVA);
    await proprietario.getByRole("button", { name: "Aggiungi la società" }).click();
    await expect(sara.getByText(`${SOCIETA} è fra i proprietari.`)).toBeVisible();

    // 3. Nella scheda la Glicini è fra i proprietari con il regime della società; nel foglio della locazione il suo
    // regime non si sceglie.
    const proprietari = persone.getByRole("listitem").filter({ has: sara.getByRole("link", { name: SOCIETA }) });
    await expect(proprietari).toHaveText(`${SOCIETA}Regime: Società (senza cedolare)`);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s1-3-scheda-con-la-societa");

    // 4. «Aggiungi un inquilino»: Davide Russo come persona nuova; nella locazione la decorrenza e il canone «800».
    await persone.getByRole("link", { name: "Aggiungi un inquilino" }).click();
    const inquilino = sara.getByRole("dialog", { name: "Aggiungi un inquilino" });
    await inquilino.getByText("Non c'è? Aggiungi una persona nuova").click();
    await inquilino.getByLabel("Nome", { exact: true }).fill("Davide");
    await inquilino.getByLabel("Cognome", { exact: true }).fill("Russo");
    await inquilino.getByRole("button", { name: "Aggiungi", exact: true }).click();
    await expect(sara.getByText("Davide Russo è fra gli inquilini.")).toBeVisible();
    const locazione = sara.getByRole("region", { name: "Locazione" });
    await locazione.getByRole("link", { name: "Modifica" }).click();
    const foglio = sara.getByRole("dialog", { name: "Locazione in corso" });
    await expect(foglio.getByLabel(`Regime fiscale di ${SOCIETA}`)).toHaveCount(0);
    await expect(foglio.getByText("Per una società non si sceglie: la cedolare secca è solo delle persone.")).toBeVisible();
    await foglio.getByLabel("Decorrenza").fill("2027-02-01");
    await foglio.getByLabel("Canone", { exact: true }).fill("800");
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s1-4-locazione-senza-scelta");
    await foglio.getByRole("button", { name: "Salva" }).click();
    await expect(sara.getByText("Locazione salvata.")).toBeVisible();
    const dato = (etichetta: string) => locazione.getByRole("term").filter({ hasText: new RegExp(`^${etichetta}$`) }).locator("xpath=following-sibling::dd");
    await expect(dato("Decorrenza")).toHaveText("1 febbraio 2027");
    await expect(dato("Canone")).toHaveText("800,00 €");
    await expect(dato(`Regime di ${SOCIETA}`)).toHaveText("Società (senza cedolare)");

    // 5. Via dei Glicini 10, della stessa società: di fretta «GLICINI IMMOBILIARE SRL» con «IT 01234565008», senza la
    // sede. Connetto dice che la Glicini è già in Connetto, e lei usa quella. Nessuna società doppia.
    await creaLaCasa("10");
    await persone.getByRole("link", { name: "Aggiungi un proprietario" }).click();
    await proprietario.getByText("Aggiungi una società nuova").click();
    await proprietario.getByLabel("Ragione sociale").fill("GLICINI IMMOBILIARE SRL");
    await proprietario.getByLabel("Partita IVA").fill("IT 01234565008");
    await proprietario.getByRole("button", { name: "Aggiungi la società" }).click();
    const gia = proprietario.getByRole("alert");
    await expect(gia).toHaveText(`${SOCIETA} è già in Connetto, con la partita IVA ${PIVA}.`);
    await expect(gia).toBeFocused();
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s1-5-gia-in-connetto");
    await proprietario.getByRole("button", { name: "Usa questa" }).click();
    await expect(sara.getByText(`${SOCIETA} è fra i proprietari.`)).toBeVisible();
    expect(await database(async (db) => (await db.query(`select 1 from societa where partita_iva = '${PIVA}'`)).rowCount)).toBe(1);

    // 6. Nella coda, fra le «Attivazioni da completare», la casa con il nome della società, e i fatti contati in
    // «registrato oggi». «Apri «Al banco»» dalla scheda apre la pagina della società, con le due case e chi l'ha creata.
    await navigazione().getByRole("link", { name: "Coda" }).click();
    const attivazioni = sara.getByRole("region", { name: "Attivazioni da completare" });
    await expect(attivazioni.getByRole("link").filter({ hasText: `${GLICINI} 8,` })).toHaveText(
      /^Via dei Glicini 8, Bologna.*Glicini Immobiliare S\.r\.l\. · mancano incarico e adesione$/,
    );
    // Le righe di «Registrato oggi» si vedono solo con la coda vuota (sessione 2c): qui il numero; i testi delle righe
    // della società li controlla tests/societa.test.ts.
    expect(await numero(sara, "registrato oggi")).toBe(registratoPrima + 7);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s1-6-coda-con-la-societa");
    await attivazioni.getByRole("link").filter({ hasText: `${GLICINI} 8,` }).click();
    await expect(sara.getByRole("heading", { level: 1, name: `${GLICINI} 8` })).toBeVisible();
    expect(new URL(sara.url()).pathname).toBe(casa8);
    await sara.getByRole("link", { name: `Apri «Al banco» di ${SOCIETA}` }).click();
    await expect(sara.getByRole("heading", { level: 1, name: SOCIETA })).toBeVisible();
    await expect(sara.getByText(`P. IVA ${PIVA} · sede in Via Riva di Reno 40, Bologna`)).toBeVisible();
    await expect(sara.getByRole("region", { name: "Case" }).getByRole("link")).toHaveCount(2);
    await expect(sara.getByRole("region", { name: "Modifiche" }).getByRole("listitem")).toHaveText([/^Società creata da Sara Bianchi il /]);
    await senzaErroriDiAccessibilita(sara);
    await schermata(sara, "2bis-s1-6-pagina-della-societa");
  });
});
