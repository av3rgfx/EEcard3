import { expect, type Browser, type Page, test } from "@playwright/test";
import {
  accendiAllOra,
  benvenutoVisto,
  clienteEntra,
  database,
  nonEsceDiLato,
  passaIlBenvenuto,
  PIVA_DELLA_GLICINI,
  schermata,
  senzaErroriDiAccessibilita,
  togliLaGlicini,
  VIA_DEI_GLICINI,
} from "./aiuto.ts";
import { AGENZIA, CASA, CHIARA, ID_SARA, laNotte, preparaIlPratello, togliIlPratello } from "./pratello.ts";

// Il pezzo 4 in docs/storie-di-prova.md, sessione 4c, «la casa a inizio mese»: della storia 1 i passi 6 e 8, della storia 2
// i passi 1–3 e 5, della storia 3 i passi 2, 4 e 5. L'app è accesa con l'orologio dei giorni delle storie (lunedì 1° e
// sabato 6 febbraio 2027), e febbraio lo apre il lavoro notturno vero. Differenze con le storie: Via dei Tigli 14 è quella
// dell'ambiente di prova, dove con Luca abita Anna Galli; Paolo ha l'adesione del 1° marzo 2016.
const MARTA = "marta.ferri@esempio.it";
const PAOLO = "paolo.gentile@esempio.it";
const ANDREA = "andrea.conti@esempio.it";
const GIULIA = "giulia.neri@esempio.it";
const DAVIDE = "davide.russo@esempio.it";
const CELLULARE_DI_CHIARA = "347 555 0182";
const IN_RUBRICA = "+393475550182";
const SOCIETA = "Glicini Immobiliare S.r.l.";
const PRATELLO = "Via del Pratello 12, int. 2, Bologna";
const TIGLI = "Via dei Tigli 14, int. 3, Bologna";
const LUNEDI = "http://localhost:3101";
const SABATO = "http://localhost:3102";
let casaDellaGlicini = "";

const TELEFONO = { width: 390, height: 844 };
const COMPUTER = { width: 1440, height: 900 };

// La pagina com'è: al telefono e al computer, in chiaro e in scuro, senza errori di accessibilità e senza uscire di lato;
// poi con il testo al 200% sul telefono piccolo.
async function guarda(pagina: Page, nome: string) {
  for (const [dove, misure] of [["telefono", TELEFONO], ["computer", COMPUTER]] as const) {
    await pagina.setViewportSize(misure);
    for (const tema of ["light", "dark"] as const) {
      await pagina.emulateMedia({ colorScheme: tema });
      await senzaErroriDiAccessibilita(pagina);
      await nonEsceDiLato(pagina);
      await schermata(pagina, `${nome}-${dove}-${tema === "light" ? "chiaro" : "scuro"}`);
    }
  }
  await pagina.emulateMedia({ colorScheme: "light" });
  await pagina.setViewportSize({ width: 360, height: 780 });
  const grande = await pagina.addStyleTag({ content: "html { font-size: 200% !important; }" });
  await nonEsceDiLato(pagina);
  await senzaErroriDiAccessibilita(pagina);
  await schermata(pagina, `${nome}-testo-200`);
  await grande.evaluate((stile) => {
    (stile as HTMLStyleElement).remove();
  });
  await pagina.setViewportSize(TELEFONO);
}

async function entra(browser: Browser, scritto: string, a = scritto) {
  const pagina = await (await browser.newContext({ baseURL: LUNEDI, viewport: TELEFONO })).newPage();
  await clienteEntra(pagina, scritto, a);
  return pagina;
}

const fatti = (pagina: Page) => pagina.getByRole("region", { name: "Chi fa cosa in questa casa" });
const titolo = (pagina: Page, nome: string) => expect(pagina.getByRole("heading", { level: 1, name: nome, exact: true })).toBeVisible();
const statiVisti = () =>
  database(async (db) =>
    (
      await db.query<{ chi: string; dove: string; giorno: string }>(
        `select coalesce(p.nome, s.ragione_sociale) as chi, c.via as dove, v.giorno::text as giorno from stato_visto v join casa c on c.id = v.casa_id
           left join persona p on p.id = v.persona_id left join societa s on s.id = v.societa_id where v.mese = '2027-02-01' order by 1, 2`,
      )
    ).rows.map((r) => `${r.chi}, ${r.dove}, ${r.giorno}`),
  );

// Chiara entra con il cellulare, ha già visto il benvenuto il 29 gennaio e ha la sua tessera.
const preparaChiara = () =>
  database(async (db) => {
    await db.query("update locazione set oneri = 6000, giorno_di_scadenza = 5 where casa_id = $1", [CASA]);
    await db.query("update casa set attiva_dal = '2027-01-25' where id = $1", [CASA]);
    await db.query("update persona set forma = 'femminile' where id = $1", [CHIARA]);
    await db.query(
      `insert into account (tipo, persona_id, email, cellulare, cellulare_verificato, benvenuto_visto_il)
       values ('cliente', $1, 'chiara.monti@senza-email.invalid', $2, true, now())`,
      [CHIARA, IN_RUBRICA],
    );
    await db.query(
      `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
       values ($1, $2, 'inquilino', '2027-01-29', $1, $3)`,
      [CHIARA, AGENZIA, ID_SARA],
    );
  });

// Storia 3, all'inizio: Via dei Glicini 8 della Glicini, di Andrea dal 15 gennaio e prima di Giulia; l'adesione della
// società e l'incarico firmati da Andrea; Davide inquilino dal 1° febbraio.
async function preparaLaGlicini() {
  await togliLaGlicini();
  casaDellaGlicini = await database(async (db) => {
    const { rows } = await db.query<{ casa: string }>(
      `with s as (insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
          values ('${AGENZIA}', '${SOCIETA}', '${PIVA_DELLA_GLICINI}', 'Via Riva di Reno', '40', 'Bologna') returning id),
        c as (insert into casa (agenzia_id, via, civico, comune, attiva_dal) values ('${AGENZIA}', '${VIA_DEI_GLICINI}', '8', 'Bologna', '2027-01-22') returning id),
        p as (insert into persona (agenzia_id, nome, cognome) values ('${AGENZIA}', 'Andrea', 'Conti'), ('${AGENZIA}', 'Giulia', 'Neri'), ('${AGENZIA}', 'Davide', 'Russo') returning id, nome),
        k as (insert into account (tipo, persona_id, email, email_verificata)
          select 'cliente', id, case nome when 'Andrea' then '${ANDREA}' when 'Giulia' then '${GIULIA}' else '${DAVIDE}' end, true from p),
        r as (insert into rappresentante (societa_id, persona_id, agenzia_id, dal, al, documento, documento_del)
          select s.id, p.id, '${AGENZIA}', case p.nome when 'Andrea' then '2027-01-15'::date else '2026-03-01' end,
            case p.nome when 'Andrea' then null else '2027-01-14'::date end, 'visura-camerale', '2027-01-15' from s, p where p.nome <> 'Davide'),
        l as (insert into locazione (casa_id, agenzia_id, dal, tipo_di_contratto, canone, oneri, giorno_di_scadenza)
          select c.id, '${AGENZIA}', '2027-02-01', '4+4', 80000, 0, 5 from c returning id),
        q as (insert into inquilino (locazione_id, persona_id, agenzia_id, dal) select l.id, p.id, '${AGENZIA}', '2027-02-01' from l, p where p.nome = 'Davide'),
        i as (insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) select c.id, s.id, '${AGENZIA}', '2026-03-01', 'societa' from c, s)
       select id as casa from c`,
    );
    const casa = rows[0]?.casa ?? "";
    await db.query(
      `with r as (select r.* from rappresentante r join societa s on s.id = r.societa_id where s.partita_iva = '${PIVA_DELLA_GLICINI}' and r.al is null),
        i as (insert into incarico (casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, dove_paga, indicata_societa_id, salvato_da_lavoro_id)
          select '${casa}', agenzia_id, 1, 10, false, true, 'bonifico-ee', societa_id, '${ID_SARA}' from r),
        a as (insert into adesione (societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id)
          select societa_id, agenzia_id, 'proprietario', '2027-01-22', persona_id, id, '${ID_SARA}' from r)
       insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
       select id, agenzia_id, 'inquilino', '2027-01-29', id, '${ID_SARA}' from persona where nome = 'Davide' and cognome = 'Russo'`,
    );
    return casa;
  });
}

const spegni: (() => Promise<void>)[] = [];

test.describe("Pezzo 4, la casa a inizio mese", () => {
  // L'ultima prova conta le righe lasciate dalle storie.
  test.describe.configure({ mode: "serial" });
  test.beforeAll(async () => {
    await preparaIlPratello();
    await preparaChiara();
    await preparaLaGlicini();
    await benvenutoVisto([PAOLO], false);
    // Lunedì 1° febbraio, ore 3:00: il lavoro notturno apre febbraio per le tre case (storia 1, passo 5).
    laNotte("2027-02-01");
    spegni.push(...(await Promise.all([accendiAllOra("2027-02-01T08:15:00+01:00", 3101), accendiAllOra("2027-02-06T10:00:00+01:00", 3102)])));
  });
  test.afterAll(async () => {
    for (const app of spegni) await app();
    await benvenutoVisto([PAOLO], false);
    await togliIlPratello();
    await togliLaGlicini();
  });

  test("storia 1, passi 6 e 8: Chiara trova quanto, entro quando e dove; sabato 6 «era da pagare», senza allarmi", async ({ browser }) => {
    const chiara = await entra(browser, CELLULARE_DI_CHIARA, IN_RUBRICA);
    await expect(chiara).toHaveURL(/\/casa$/);
    await titolo(chiara, "Febbraio: paghi entro venerdì 5");
    const pagina = chiara.getByRole("main");
    await expect(pagina.getByText(PRATELLO, { exact: true })).toBeVisible();
    await expect(pagina.getByText("910,00 €", { exact: true })).toBeVisible();
    await expect(pagina.getByRole("listitem").filter({ hasText: "€" })).toHaveText(["canone 850,00 €", "spese 60,00 €"]);
    const dove = chiara.getByRole("region", { name: "Dove pagare" });
    await expect(dove.getByText("In agenzia, Via dell'Indipendenza 21, Bologna, solo contanti")).toBeVisible();
    await expect(dove.getByText("Mostra la tessera: ti trovano subito.")).toBeVisible();
    await expect(fatti(chiara).getByRole("term")).toHaveText(["Proprietà", "In affitto", "Il canone si consegna a", "Chi conferma di averlo ricevuto"]);
    await expect(fatti(chiara).getByRole("definition")).toHaveText(["Marta FerriPaolo Gentile", "Chiara Monti", "Marta Ferri", "Marta Ferri"]);
    expect(await chiara.content()).not.toMatch(/ompenso|incasso|10 giorni|@esempio/);
    await guarda(chiara, "p4-s1-6-chiara");
    await dove.getByRole("link", { name: "Apri la tessera" }).click();
    await titolo(chiara, "La tua tessera");

    // 8. Sabato 6 febbraio, senza un pagamento registrato: dallo stesso telefono.
    await chiara.goto(`${SABATO}/casa`);
    await titolo(chiara, "Febbraio: era da pagare entro il 5");
    await expect(dove.getByText("In agenzia, Via dell'Indipendenza 21, Bologna, solo contanti")).toBeVisible();
    await expect(chiara.getByRole("region", { name: "Hai già pagato?" })).toContainText(
      "Se hai pagato in agenzia e qui non risulta, chiama ƎE: controllano la ricevuta con te.",
    );
    await expect(chiara.getByRole("alert")).toHaveCount(0);
    await guarda(chiara, "p4-s1-8-chiara");
  });

  test("storia 2, passi 1–3 e 5: Marta e Paolo con due case, senza somme, e chi fa cosa", async ({ browser }) => {
    // 1. Niente benvenuto; «Le mie case» con i due stati del mese.
    const marta = await entra(browser, MARTA);
    await expect(marta).toHaveURL(/\/casa$/);
    await titolo(marta, "Le mie case");
    const sue = marta.getByRole("region", { name: "Le tue case" });
    await expect(sue.getByRole("link")).toHaveText([
      `${TIGLI}Luca Benassi e Anna Galli pagano entro venerdì 5`,
      `${PRATELLO}Chiara Monti paga entro venerdì 5`,
    ]);
    await expect(marta.getByText("Per ora non devi fare nulla.", { exact: true })).toBeVisible();
    await expect(marta.getByRole("main")).not.toContainText("€");
    await guarda(marta, "p4-s2-1-marta-le-mie-case");

    // 2. Via del Pratello 12, con la sola tastiera: dal collegamento che salta la barra alla casa, e indietro.
    await marta.setViewportSize(COMPUTER);
    await marta.reload();
    await marta.keyboard.press("Tab");
    await expect(marta.getByRole("link", { name: "Vai al contenuto" })).toBeFocused();
    await marta.keyboard.press("Enter");
    await marta.keyboard.press("Tab");
    await expect(sue.getByRole("link", { name: /Tigli/ })).toBeFocused();
    await marta.keyboard.press("Tab");
    await expect(sue.getByRole("link", { name: /Pratello/ })).toBeFocused();
    await marta.keyboard.press("Enter");
    await titolo(marta, "Febbraio: Chiara Monti paga entro venerdì 5");
    expect(new URL(marta.url()).pathname).toBe(`/casa/${CASA}`);
    for (const testo of ["Per ora non devi fare nulla.", "canone 850,00 € e spese 60,00 €", "Dopo il pagamento ti arriva il canone meno il compenso di ƎE."]) {
      await expect(marta.getByText(testo, { exact: true })).toBeVisible();
    }

    // 3. Chi fa cosa: nessuna email e nessun telefono.
    await expect(fatti(marta).getByRole("term")).toHaveText(["Proprietà", "In affitto", "Il canone si consegna a", "Chi conferma di averlo ricevuto", "Compenso di ƎE"]);
    await expect(fatti(marta).getByRole("definition")).toHaveText([
      "Marta FerriPaolo Gentile",
      "Chiara Monti",
      "Marta Ferri, entro 10 giorni dall'incasso",
      "Marta Ferri",
      "Si trattiene dal canone",
    ]);
    await expect(marta.getByRole("main")).not.toContainText(/@|\+39|347/);
    await guarda(marta, "p4-s2-2-marta-pratello");
    await marta.getByRole("main").getByRole("link", { name: "Le mie case" }).press("Enter");
    await titolo(marta, "Le mie case");

    // 5. Paolo entra per la prima volta: il benvenuto, poi le sue due case; il canone si consegna a Marta Ferri.
    const paolo = await entra(browser, PAOLO);
    await expect(paolo.getByText("Ciao Paolo, ecco la tua tessera")).toBeVisible();
    await passaIlBenvenuto(paolo);
    await titolo(paolo, "Le mie case");
    await paolo.getByRole("region", { name: "Le tue case" }).getByRole("link", { name: /Pratello/ }).click();
    await titolo(paolo, "Febbraio: Chiara Monti paga entro venerdì 5");
    await expect(paolo.getByText("Dopo il pagamento il canone, meno il compenso di ƎE, si consegna a Marta Ferri.", { exact: true })).toBeVisible();
    await senzaErroriDiAccessibilita(paolo);
    await schermata(paolo, "p4-s2-5-paolo-pratello");

    // Sabato 6 febbraio a Marta: «non ancora pagato», e non deve fare nulla.
    await marta.goto(`${SABATO}/casa/${CASA}`);
    await titolo(marta, "Febbraio: non ancora pagato");
    await expect(marta.getByText("Era da pagare entro il 5.", { exact: false })).toContainText("Non devi fare nulla.");
    await guarda(marta, "p4-s2-marta-non-ancora-pagato");
  });

  test("storia 3, passi 2, 4 e 5: Andrea dritto nella casa della Glicini, Giulia solo il nome e il giorno, Davide con il bonifico", async ({ browser }) => {
    // 2. Una casa sola: Andrea ci entra diretto, per la società.
    const andrea = await entra(browser, ANDREA);
    await passaIlBenvenuto(andrea);
    await titolo(andrea, "Febbraio: Davide Russo paga entro venerdì 5");
    for (const testo of [`${VIA_DEI_GLICINI} 8, Bologna`, `per ${SOCIETA}`, "Per ora non devi fare nulla.", "canone 800,00 €"]) {
      await expect(andrea.getByRole("main").getByText(testo, { exact: true })).toBeVisible();
    }
    await expect(andrea.getByText(`Dopo il pagamento a ${SOCIETA} arriva il canone meno il compenso di ƎE.`)).toBeVisible();
    await expect(andrea.getByRole("region", { name: SOCIETA })).toContainText("La rappresenti tu: vedi i suoi dati.");
    await guarda(andrea, "p4-s3-2-andrea");

    // 4. Giulia: il nome della società e il giorno; l'indirizzo della casa dà «Casa non trovata».
    const giulia = await entra(browser, GIULIA);
    await titolo(giulia, "Ciao Giulia");
    const riga = `Fino al 14 gennaio 2027 rappresentavi ${SOCIETA}: da allora le sue case non le vedi più. Se non è giusto, chiama ƎE.`;
    await expect(giulia.getByText(riga, { exact: true })).toBeVisible();
    expect((await giulia.content()).replaceAll(riga, "")).not.toMatch(/Glicini|Davide|Russo|Andrea|Conti|01234565008|EE-\d/);
    await guarda(giulia, "p4-s3-4-giulia");
    expect((await giulia.goto(`/casa/${casaDellaGlicini}`))?.status()).toBe(404);
    await titolo(giulia, "Casa non trovata");
    expect(await giulia.content()).not.toMatch(/Glicini|Davide|Andrea/);
    await guarda(giulia, "p4-s3-4-casa-non-trovata");

    // 5. Davide paga con bonifico, e non vede chi rappresenta la Glicini.
    const davide = await entra(browser, DAVIDE);
    await passaIlBenvenuto(davide);
    await titolo(davide, "Febbraio: paghi entro venerdì 5");
    await expect(davide.getByText("800,00 €", { exact: true })).toBeVisible();
    await expect(davide.getByRole("region", { name: "Dove pagare" })).toContainText(
      "Con bonifico sul conto di ƎE: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.",
    );
    expect(await davide.content()).not.toMatch(/Andrea|Conti|Giulia|Neri|01234565008|ompenso/);
    await guarda(davide, "p4-s3-5-davide");
  });

  test("la riga delle misure: una volta per chi possiede, lunedì; mai per chi abita o non vede la casa", async () => {
    // Dalle storie qui sopra, che hanno aperto le pagine più volte: Marta e Paolo per le due case, la Glicini per la sua.
    expect(await statiVisti()).toEqual([
      `${SOCIETA}, ${VIA_DEI_GLICINI}, 2027-02-01`,
      "Marta, Via dei Tigli, 2027-02-01",
      "Marta, Via del Pratello, 2027-02-01",
      "Paolo, Via dei Tigli, 2027-02-01",
      "Paolo, Via del Pratello, 2027-02-01",
    ]);
  });

  test("dati limite: nomi e indirizzi lunghi senza spazi vanno a capo, un importo enorme si rimpicciolisce e non si taglia", async ({ browser }) => {
    await database(async (db) => {
      await db.query("begin");
      await db.query("update casa set via = $2 where id = $1", [CASA, "Via" + "Lunghissima".repeat(6)]);
      await db.query("update persona set cognome = $2 where id = $1", [CHIARA, "Monti" + "Aldobrandeschi".repeat(5)]);
      await db.query("alter table riga_del_canone disable trigger riga_del_canone_conservata");
      await db.query(
        "update riga_del_canone set importo = 1234567890 where voce = 'canone' and canone_del_mese_id in (select k.id from canone_del_mese k join locazione l on l.id = k.locazione_id where l.casa_id = $1)",
        [CASA],
      );
      await db.query("alter table riga_del_canone enable trigger riga_del_canone_conservata");
      await db.query("commit");
    });
    const chiara = await entra(browser, CELLULARE_DI_CHIARA, IN_RUBRICA);
    const totale = chiara.getByText("12.345.738,90 €", { exact: true });
    await expect(totale).toBeVisible();
    await guarda(chiara, "p4-limiti-chiara");
    const marta = await entra(browser, MARTA);
    await titolo(marta, "Le mie case");
    await guarda(marta, "p4-limiti-marta-le-mie-case");
    await marta.goto(`${LUNEDI}/casa/${CASA}`);
    await guarda(marta, "p4-limiti-marta-la-casa");
    // Il riquadro taglia ciò che esce: niente deve uscire, a nessuna misura e con il testo al 200%.
    for (const pagina of [chiara, marta]) {
      for (const width of [320, 360, 768, 860, 1120, 1440]) {
        for (const grandezza of ["100%", "200%"]) {
          await pagina.setViewportSize({ width, height: 800 });
          await pagina.evaluate((g) => {
            document.documentElement.style.fontSize = g;
          }, grandezza);
          const fuori = await pagina.getByRole("main").evaluate((main) =>
            [...main.querySelectorAll("*")]
              .filter((e) => {
                const chiuso = e.closest(".overflow-hidden")?.getBoundingClientRect();
                return chiuso !== undefined && e.getBoundingClientRect().right > chiuso.right + 1;
              })
              .map((e) => e.textContent),
          );
          expect(fuori, `${String(width)} px, testo al ${grandezza}`).toEqual([]);
        }
      }
    }
  });
});
