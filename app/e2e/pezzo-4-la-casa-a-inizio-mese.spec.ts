import { expect, type Browser, type Page, test } from "@playwright/test";
import {
  accendiAllOra,
  benvenutoVisto,
  clienteEntra,
  COMPUTER,
  database,
  guarda,
  laPaginaIntera,
  passaIlBenvenuto,
  PIVA_DELLA_GLICINI,
  REGOLA,
  schermata,
  senzaErroriDiAccessibilita,
  TELEFONO,
  togliLaGlicini,
  VIA_DEI_GLICINI,
} from "./aiuto.ts";
import { alleOre, conIlNome, giorniFa, ilGiorno, ilMese, meseEAnno, OGGI, piuGiorni, PRIMO } from "./giorni.ts";
import { AGENZIA, CASA, CHIARA, ID_SARA, laNotte, preparaIlPratello, togliIlPratello } from "./pratello.ts";
import { alGiorno } from "../src/guardiano/parole.ts";

// Il pezzo 4 in docs/storie-di-prova.md, sessione 4c, «la casa a inizio mese»: della storia 1 i passi 6 e 8, della storia 2
// i passi 1–3 e 5, della storia 3 i passi 2, 4 e 5; nella sessione 4d il profilo, storia 2 passo 4 e storia 3 passo 3. L'app è accesa con l'orologio dei giorni delle storie, il
// 1° e il 6 del mese prossimo al posto di lunedì 1° e sabato 6 febbraio 2027 (e2e/giorni.ts), e quel mese lo apre il
// lavoro notturno vero. Ciò che nelle storie è di fine gennaio (attivazione, adesioni, cambio del rappresentante) è di oggi. Differenze con le storie: Via dei Tigli 14 è quella
// dell'ambiente di prova, dove con Luca abita Anna Galli; Marta e Paolo hanno l'adesione del 1° marzo 2016.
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
const IL_PRIMO = "http://localhost:3101";
const IL_SEI = "http://localhost:3102";
// «Febbraio» e «venerdì 5» delle storie.
const MESE = ilMese(PRIMO);
const VENERDI = conIlNome(piuGiorni(PRIMO, 4));
let casaDellaGlicini = "";

// Marta entra più di tre volte in 15 minuti. Il database conta i codici con l'orologio vero e l'app con quello della storia.
const senzaLimiti = () => database((db) => db.query("delete from limite_di_accesso; delete from limite_richieste"));

async function entra(browser: Browser, scritto: string, a = scritto) {
  await senzaLimiti();
  const pagina = await (await browser.newContext({ baseURL: IL_PRIMO, viewport: TELEFONO })).newPage();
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
           left join persona p on p.id = v.persona_id left join societa s on s.id = v.societa_id where v.mese = $1 order by 1, 2`,
        [PRIMO],
      )
    ).rows.map((r) => `${r.chi}, ${r.dove}, ${r.giorno}`),
  );

// Chiara entra con il cellulare, ha già visto il benvenuto e ha la sua tessera.
const preparaChiara = () =>
  database(async (db) => {
    await db.query("update locazione set oneri = 6000, giorno_di_scadenza = 5 where casa_id = $1", [CASA]);
    await db.query("update casa set attiva_dal = $2 where id = $1", [CASA, OGGI]);
    await db.query("update persona set forma = 'femminile' where id = $1", [CHIARA]);
    await db.query(
      `insert into account (tipo, persona_id, email, cellulare, cellulare_verificato, benvenuto_visto_il)
       values ('cliente', $1, 'chiara.monti@senza-email.invalid', $2, true, now())`,
      [CHIARA, IN_RUBRICA],
    );
    await db.query(
      `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
       values ($1, $2, 'inquilino', $4, $1, $3)`,
      [CHIARA, AGENZIA, ID_SARA, OGGI],
    );
  });

// Storia 3, all'inizio: Via dei Glicini 8 della Glicini, di Andrea da sei giorni e prima di Giulia; l'adesione della
// società e l'incarico firmati da Andrea oggi; Davide inquilino dal primo del mese prossimo.
async function preparaLaGlicini() {
  await togliLaGlicini();
  casaDellaGlicini = await database(async (db) => {
    const { rows } = await db.query<{ casa: string }>(
      `with s as (insert into societa (agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
          values ('${AGENZIA}', '${SOCIETA}', '${PIVA_DELLA_GLICINI}', 'Via Riva di Reno', '40', 'Bologna') returning id),
        c as (insert into casa (agenzia_id, via, civico, comune, attiva_dal) values ('${AGENZIA}', '${VIA_DEI_GLICINI}', '8', 'Bologna', '${OGGI}') returning id),
        p as (insert into persona (agenzia_id, nome, cognome) values ('${AGENZIA}', 'Andrea', 'Conti'), ('${AGENZIA}', 'Giulia', 'Neri'), ('${AGENZIA}', 'Davide', 'Russo') returning id, nome),
        k as (insert into account (tipo, persona_id, email, email_verificata)
          select 'cliente', id, case nome when 'Andrea' then '${ANDREA}' when 'Giulia' then '${GIULIA}' else '${DAVIDE}' end, true from p),
        r as (insert into rappresentante (societa_id, persona_id, agenzia_id, dal, al, documento, documento_del)
          select s.id, p.id, '${AGENZIA}', case p.nome when 'Andrea' then '${giorniFa(6)}'::date else '2026-03-01' end,
            case p.nome when 'Andrea' then null else '${giorniFa(7)}'::date end, 'visura-camerale', '${giorniFa(6)}' from s, p where p.nome <> 'Davide'),
        l as (insert into locazione (casa_id, agenzia_id, dal, tipo_di_contratto, canone, oneri, giorno_di_scadenza)
          select c.id, '${AGENZIA}', '${PRIMO}', '4+4', 80000, 0, 5 from c returning id),
        q as (insert into inquilino (locazione_id, persona_id, agenzia_id, dal) select l.id, p.id, '${AGENZIA}', '${PRIMO}' from l, p where p.nome = 'Davide'),
        i as (insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) select c.id, s.id, '${AGENZIA}', '2026-03-01', 'societa' from c, s)
       select id as casa from c`,
    );
    const casa = rows[0]?.casa ?? "";
    await db.query(
      `with r as (select r.* from rappresentante r join societa s on s.id = r.societa_id where s.partita_iva = '${PIVA_DELLA_GLICINI}' and r.al is null),
        i as (insert into incarico (casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_societa_id, salvato_da_lavoro_id)
          select '${casa}', agenzia_id, 1, 10, false, true, 'percentuale-canone-e-spese', 500, 'compresa', 'bonifico-ee', societa_id, '${ID_SARA}' from r),
        a as (insert into adesione (societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id)
          select societa_id, agenzia_id, 'proprietario', '${OGGI}', persona_id, id, '${ID_SARA}' from r)
       insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
       select id, agenzia_id, 'inquilino', '${OGGI}', id, '${ID_SARA}' from persona where nome = 'Davide' and cognome = 'Russo'`,
    );
    return casa;
  });
}

const formaDiMarta = (forma: string | null) =>
  database((db) => db.query("update persona set forma = $1 where id = (select persona_id from account where email = $2)", [forma, MARTA]));

const spegni: (() => Promise<void>)[] = [];

test.describe("Pezzo 4, la casa a inizio mese", () => {
  // L'ultima prova conta le righe lasciate dalle storie.
  test.describe.configure({ mode: "serial" });
  test.beforeAll(async () => {
    await preparaIlPratello();
    await preparaChiara();
    await preparaLaGlicini();
    await benvenutoVisto([PAOLO], false);
    await formaDiMarta("femminile");
    // Il primo del mese, ore 3:00: il lavoro notturno apre il mese per le tre case (storia 1, passo 5).
    laNotte(PRIMO);
    spegni.push(...(await Promise.all([accendiAllOra(alleOre(PRIMO, "08:15"), 3101), accendiAllOra(alleOre(piuGiorni(PRIMO, 5), "10:00"), 3102)])));
  });
  test.afterAll(async () => {
    for (const app of spegni) await app();
    await benvenutoVisto([PAOLO], false);
    await formaDiMarta(null);
    await togliIlPratello();
    await togliLaGlicini();
  });

  test("storia 1, passi 6 e 8: Chiara trova quanto, entro quando e dove; sabato 6 «era da pagare», senza allarmi", async ({ browser }) => {
    const chiara = await entra(browser, CELLULARE_DI_CHIARA, IN_RUBRICA);
    await expect(chiara).toHaveURL(/\/casa$/);
    await titolo(chiara, `${MESE}: paghi entro ${VENERDI}`);
    const pagina = chiara.getByRole("main");
    await expect(pagina.getByText(PRATELLO, { exact: true })).toBeVisible();
    await expect(pagina.getByText("910,00 €", { exact: true })).toBeVisible();
    await expect(pagina.getByRole("listitem").filter({ hasText: "€" })).toHaveText(["canone 850,00 €", "spese 60,00 €"]);
    const dove = chiara.getByRole("region", { name: "Dove pagare" });
    await expect(dove.getByText("In agenzia, Via dell'Indipendenza 21, Bologna, solo contanti")).toBeVisible();
    await expect(dove.getByText("Mostra la tessera: ti trovano subito.")).toBeVisible();
    await expect(fatti(chiara).getByRole("term")).toHaveText(["Proprietà", "In affitto", "ƎE consegna il canone a", "Chi conferma a ƎE di averlo ricevuto"]);
    await expect(fatti(chiara).getByRole("definition")).toHaveText(["Marta FerriPaolo Gentile", "Chiara Monti", "Marta Ferri", "Marta Ferri"]);
    expect(await laPaginaIntera(chiara)).not.toMatch(/ompenso|incasso|10 giorni|@esempio/);
    await guarda(chiara, "p4-s1-6-chiara");
    await dove.getByRole("link", { name: "Apri la tessera" }).click();
    await titolo(chiara, "La tua tessera");

    // 8. Il giorno 6, senza un pagamento registrato: dallo stesso telefono.
    await chiara.goto(`${IL_SEI}/casa`);
    await titolo(chiara, `${MESE}: era da pagare entro il 5`);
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
      `${TIGLI}Luca Benassi e Anna Galli pagano entro ${VENERDI}`,
      `${PRATELLO}Chiara Monti paga entro ${VENERDI}`,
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
    await titolo(marta, `${MESE}: Chiara Monti paga entro ${VENERDI}`);
    expect(new URL(marta.url()).pathname).toBe(`/casa/${CASA}`);
    for (const testo of ["Per ora non devi fare nulla.", "canone 850,00 € e spese 60,00 €", "Quando Chiara Monti ha pagato, ritiri 864,50 € in agenzia. Ti avvisiamo noi.", "910,00 € meno il compenso di ƎE, 45,50 €."]) {
      await expect(marta.getByText(testo, { exact: true })).toBeVisible();
    }

    // 3. Chi fa cosa: nessuna email e nessun telefono.
    await expect(fatti(marta).getByRole("term")).toHaveText(["Proprietà", "In affitto", "ƎE consegna il canone a", "Chi conferma a ƎE di averlo ricevuto", "Compenso di ƎE"]);
    await expect(fatti(marta).getByRole("definition")).toHaveText([
      "Marta FerriPaolo Gentile",
      "Chiara Monti",
      "Marta FerriAnche la parte di Paolo Gentile.Per cambiare chi lo riceve, chiama ƎE.",
      "Marta Ferri",
      `Si trattiene dal canone: ${REGOLA}`,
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
    await titolo(paolo, `${MESE}: Chiara Monti paga entro ${VENERDI}`);
    await expect(paolo.getByText("Quando Chiara Monti ha pagato, Marta Ferri ritira 864,50 € in agenzia.", { exact: true })).toBeVisible();
    await senzaErroriDiAccessibilita(paolo);
    await schermata(paolo, "p4-s2-5-paolo-pratello");

    // Il giorno 6 a Marta: «non ancora pagato», e non deve fare nulla.
    await marta.goto(`${IL_SEI}/casa/${CASA}`);
    await titolo(marta, `${MESE}: non ancora pagato`);
    await expect(marta.getByText("Era da pagare entro il 5.", { exact: false })).toContainText("Non devi fare nulla.");
    await guarda(marta, "p4-s2-marta-non-ancora-pagato");
  });

  test("storia 3, passi 2, 4 e 5: Andrea dritto nella casa della Glicini, Giulia solo il nome e il giorno, Davide con il bonifico", async ({ browser }) => {
    // 2. Una casa sola: Andrea ci entra diretto, per la società.
    const andrea = await entra(browser, ANDREA);
    await passaIlBenvenuto(andrea);
    await titolo(andrea, `${MESE}: Davide Russo paga entro ${VENERDI}`);
    for (const testo of [`${VIA_DEI_GLICINI} 8, Bologna`, `per ${SOCIETA}`, "Per ora non devi fare nulla.", "canone 800,00 €"]) {
      await expect(andrea.getByRole("main").getByText(testo, { exact: true })).toBeVisible();
    }
    await expect(andrea.getByText(`Quando Davide Russo ha pagato, ritiri 760,00 € in agenzia per ${SOCIETA} Ti avvisiamo noi.`)).toBeVisible();
    await expect(andrea.getByRole("region", { name: SOCIETA })).toContainText("La rappresenti tu: vedi i suoi dati.");
    await guarda(andrea, "p4-s3-2-andrea");

    // 4. Giulia: il nome della società e il giorno; l'indirizzo della casa dà «Casa non trovata».
    const giulia = await entra(browser, GIULIA);
    await titolo(giulia, "Ciao Giulia");
    const riga = `Fino ${alGiorno(giorniFa(7))} rappresentavi ${SOCIETA}: da allora le sue case non le vedi più. Se non è giusto, chiama ƎE.`;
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
    await titolo(davide, `${MESE}: paghi entro ${VENERDI}`);
    await expect(davide.getByText("800,00 €", { exact: true })).toBeVisible();
    await expect(davide.getByRole("region", { name: "Dove pagare" })).toContainText(
      "Con bonifico sul conto di ƎE: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.",
    );
    expect(await laPaginaIntera(davide)).not.toMatch(/Andrea|Conti|Giulia|Neri|01234565008|ompenso/);
    await guarda(davide, "p4-s3-5-davide");
  });

  test("storia 2, passo 4: il profilo di Marta, ed «Esci da tutti i dispositivi» chiude telefono e computer, non quello di Paolo", async ({ browser }) => {
    const marta = await entra(browser, MARTA);
    await expect(marta).toHaveURL(/\/casa$/);
    const computer = await entra(browser, MARTA);
    await expect(computer).toHaveURL(/\/casa$/);
    const paolo = await entra(browser, PAOLO);
    await expect(paolo).toHaveURL(/\/casa$/);

    await marta.getByRole("navigation", { name: "Le tue pagine" }).getByRole("link", { name: "Profilo" }).click();
    await titolo(marta, "Marta Ferri");
    const parte = (nome: string) => marta.getByRole("region", { name: nome, exact: true });
    await expect(parte("La tua tessera").getByText(/^Marta Ferri · proprietaria · EE-\d{4}-\d{2} · da marzo 2016$/)).toBeVisible();
    await expect(parte("Adesione").getByText("Vale per le tue 2 case · una tessera sola", { exact: true })).toBeVisible();
    await expect(parte("Adesione").getByText("Prezzo e periodo: da definire.", { exact: true })).toBeVisible();
    await expect(parte("Come entri").getByRole("definition")).toHaveText([MARTA, "347 555 0101"]);
    await expect(parte("Come entri")).toContainText("Si cambiano in agenzia.");
    await expect(parte("Come ti chiama Connetto")).toContainText("Al femminile.");
    await expect(parte("Informativa sui tuoi dati")).toBeVisible();
    expect(await marta.content()).not.toMatch(/paolo\.gentile|Gentile|chiara\.monti|Disdici|impronta/);
    await guarda(marta, "p4-s2-4-marta-profilo");

    // La conferma, con la sola tastiera: si apre sulla domanda, «Annulla» rende il fuoco, e niente si è chiuso.
    const apre = marta.getByRole("link", { name: "Esci da tutti i dispositivi" });
    const domanda = marta.getByRole("heading", { level: 2, name: "Uscire da tutti i dispositivi?" });
    await apre.press("Enter");
    await expect(domanda).toBeFocused();
    await expect(domanda).toBeInViewport();
    await expect(marta.getByRole("button", { name: "Esci", exact: true })).toHaveCount(0);
    await guarda(marta, "p4-s2-4-marta-esci-da-tutti");
    await marta.getByRole("link", { name: "Annulla" }).press("Enter");
    await expect(apre).toBeFocused();
    await computer.goto("/tessera");
    await titolo(computer, "La tua tessera");

    // Confermato dal telefono: il computer non apre più niente, nemmeno la casa; Paolo resta dentro.
    await apre.press("Enter");
    await expect(domanda).toBeFocused();
    await marta.keyboard.press("Tab");
    await expect(marta.getByRole("button", { name: "Esci da tutti" })).toBeFocused();
    await marta.keyboard.press("Enter");
    await expect(marta).toHaveURL(/\/entra\?uscita=tutti$/);
    await expect(marta.getByText("Connetto si è chiuso su tutti i tuoi dispositivi. Per rientrare serve un codice.", { exact: true })).toBeVisible();
    await guarda(marta, "p4-s2-4-marta-chiuso-su-tutti");
    for (const percorso of ["/casa", `/casa/${CASA}`, "/profilo", "/tessera"]) {
      await computer.goto(percorso);
      await expect(computer).toHaveURL(/\/entra/);
      expect(await computer.content()).not.toMatch(/Marta|Ferri|Pratello|EE-\d/);
    }
    await paolo.goto("/profilo");
    await titolo(paolo, "Paolo Gentile");
    // Marta rientra con un codice nuovo.
    await senzaLimiti();
    await clienteEntra(marta, MARTA);
    await expect(marta).toHaveURL(/\/casa$/);
  });

  test("senza JavaScript, «Esci da tutti i dispositivi» chiede conferma e chiude lo stesso", async ({ browser }) => {
    const con = await entra(browser, DAVIDE);
    await expect(con).toHaveURL(/\/casa$/);
    const senza = await (await browser.newContext({ baseURL: IL_PRIMO, viewport: TELEFONO, javaScriptEnabled: false, storageState: await con.context().storageState() })).newPage();
    await senza.goto("/profilo");
    await senza.getByRole("link", { name: "Esci da tutti i dispositivi" }).click();
    await expect(senza.getByRole("heading", { level: 2, name: "Uscire da tutti i dispositivi?" })).toBeInViewport();
    await senza.getByRole("button", { name: "Esci da tutti" }).click();
    await expect(senza.getByText("Connetto si è chiuso su tutti i tuoi dispositivi. Per rientrare serve un codice.", { exact: true })).toBeVisible();
    await con.goto("/casa");
    await expect(con).toHaveURL(/\/entra/);
  });

  test("storia 3, passo 3: nel profilo di Andrea la tessera e l'adesione della Glicini; in quello di Giulia niente", async ({ browser }) => {
    const andrea = await entra(browser, ANDREA);
    await expect(andrea).toHaveURL(/\/casa$/);
    await andrea.goto("/profilo");
    await titolo(andrea, "Andrea Conti");
    await expect(andrea.getByText(new RegExp(`^${SOCIETA} · proprietaria · EE-\\d{4}-\\d{2} · da ${meseEAnno(OGGI)}$`))).toBeVisible();
    const adesione = andrea.getByRole("region", { name: "Adesione", exact: true });
    await expect(adesione.getByText(`Adesione di ${SOCIETA}, firmata da te ${ilGiorno(OGGI)}.`, { exact: true })).toBeVisible();
    await guarda(andrea, "p4-s3-3-andrea-profilo");

    const giulia = await entra(browser, GIULIA);
    await expect(giulia).toHaveURL(/\/casa$/);
    await giulia.goto("/profilo");
    await titolo(giulia, "Giulia Neri");
    await expect(giulia.getByRole("region", { name: "Adesione", exact: true })).toHaveCount(0);
    expect(await giulia.content()).not.toMatch(/Glicini|Andrea|Conti|01234565008|EE-\d/);
    await guarda(giulia, "p4-s3-3-giulia-profilo");
  });

  test("la riga delle misure: una volta per chi possiede, lunedì; mai per chi abita o non vede la casa", async () => {
    // Dalle storie qui sopra, che hanno aperto le pagine più volte: Marta e Paolo per le due case, la Glicini per la sua.
    expect(await statiVisti()).toEqual([
      `${SOCIETA}, ${VIA_DEI_GLICINI}, ${PRIMO}`,
      `Marta, Via dei Tigli, ${PRIMO}`,
      `Marta, Via del Pratello, ${PRIMO}`,
      `Paolo, Via dei Tigli, ${PRIMO}`,
      `Paolo, Via del Pratello, ${PRIMO}`,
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
    await marta.goto(`${IL_PRIMO}/casa/${CASA}`);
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
