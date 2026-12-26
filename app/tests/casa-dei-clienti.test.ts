import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaLeSocieta, ID_GLICINI, ID_GLICINI_10, ID_GLICINI_8, ID_LOCAZIONE_GLICINI, idDella } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_IN_CORSO, ID_SAN_VITALE, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import { applicaMigrazioni } from "../src/db.server";
import type { RegolaDelCompenso } from "../src/lavoro/compenso";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { iDispositivi, type RispostaDellaPagina } from "./pagine-dei-clienti";

// La casa a inizio mese nelle pagine dei clienti (pezzo 4, sessione 4c; storie 1, 2 e 3 del pezzo 4 e le loro prove
// automatiche normali; scelte dell'agente B, C, D, F, G, K e P e proposta 2 del ticket
// .scratch/benvenuto-tessera-casa/01-revisione-benvenuto-tessera-casa.md). Si guarda ciò che la pagina riceve, tutto:
// quello che uno non può vedere non deve nemmeno arrivare al suo browser. Solo l'orologio di JavaScript si sposta.

const [MARTA, PAOLO, LUCA, MARCO, GIORGIO] = [
  "marta.ferri@esempio.it",
  "paolo.gentile@esempio.it",
  "luca.benassi@esempio.it",
  "marco.rinaldi@esempio.it",
  "giorgio.valli@esempio.it",
] as const;
const [ANDREA, GIULIA, ELENA, DAVIDE, TERESA] = [
  "andrea.conti@esempio.it",
  "giulia.neri@esempio.it",
  "elena.fabbri@esempio.it",
  "davide.russo@esempio.it",
  "teresa.bassi@esempio.it",
] as const;
const CHIARA = "chiara.monti@esempio.it";
const ID_CHIARA = "00000000-0000-4000-8000-0000000003c1";
const ID_SARA = idDi("operatore");
const ID_MARTA = idDi("proprietario");
const ID_PAOLO = idDi("coproprietario");
const ID_GIORGIO = idDi("proprietario di un'altra casa");
const ID_PRATELLO = "00000000-0000-4000-8000-0000000001c1";
// La regola inventata delle storie del pezzo 6, e il conto quando il compenso non si trattiene.
const CINQUE_PER_CENTO: RegolaDelCompenso = { come: "percentuale-canone-e-spese", valore: 500, iva: "compresa" };
const INTERO = "Il compenso di ƎE non si trattiene dal canone.";

type Risposta = RispostaDellaPagina<LeCaseInPagina & { casa: CasaInPagina | null }>;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let dispositivo: (email: string) => Promise<(indirizzo: string) => Promise<Risposta>>;

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const il = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T09:00:00Z`));

const apre = async (email: string, indirizzo = "/casa") => (await dispositivo(email))(indirizzo);

// Una casa attiva con la sua locazione, l'incarico e il canone del mese, senza passare dal banco.
type Chi = { persona: string } | { societa: string };
async function nuovaCasa(casa: {
  id?: string;
  civico: string;
  interno?: string;
  attivaDal?: string | null;
  proprietari: Chi[];
  inquilini?: Chi[];
  dal?: string;
  canone?: number;
  oneri?: number;
  incarico?: { dove: "agenzia" | "bonifico-ee" | "bonifico-proprietario"; trattenuto?: boolean; indicata: Chi; regola?: RegolaDelCompenso | null } | null;
}) {
  const id = casa.id ?? randomUUID();
  const locazione = randomUUID();
  const dal = casa.dal ?? "2026-02-01";
  const di = (chi: Chi) => ("persona" in chi ? [chi.persona, null] : [null, chi.societa]);
  await prova.pool.query("insert into casa (id, agenzia_id, via, civico, interno, comune, attiva_dal) values ($1, $2, 'Via del Pratello', $3, $4, 'Bologna', $5)", [
    id,
    ID_AGENZIA,
    casa.civico,
    casa.interno ?? null,
    casa.attivaDal === undefined ? "2026-01-15" : casa.attivaDal,
  ]);
  for (const chi of casa.proprietari) {
    await prova.pool.query("insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, $4, '2026-01-10', $5)", [
      id,
      ...di(chi),
      ID_AGENZIA,
      "societa" in chi ? "societa" : null,
    ]);
  }
  if (casa.inquilini) {
    await prova.pool.query("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, $4, $5, $6, 5)", [
      locazione,
      id,
      ID_AGENZIA,
      dal,
      casa.canone ?? 85_000,
      casa.oneri ?? 6_000,
    ]);
    for (const chi of casa.inquilini) {
      await prova.pool.query("insert into inquilino (locazione_id, persona_id, societa_id, agenzia_id, dal) values ($1, $2, $3, $4, $5)", [locazione, ...di(chi), ID_AGENZIA, dal]);
    }
  }
  if (casa.incarico) {
    const alProprietario = casa.incarico.dove === "bonifico-proprietario";
    const trattenuto = alProprietario ? null : (casa.incarico.trattenuto ?? true);
    // Senza dirlo, il 5% di canone e spese; «null»: firmato prima che l'incarico avesse la regola (sessione 6a, scelta K).
    const regola = trattenuto ? (casa.incarico.regola === undefined ? CINQUE_PER_CENTO : casa.incarico.regola) : null;
    await prova.pool.query(
      `insert into incarico (casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, dove_paga, indicata_persona_id, indicata_societa_id, numero_visibile, salvato_da_lavoro_id, compenso_come, compenso_valore, compenso_iva)
       values ($1, $2, 1, $3, false, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [id, ID_AGENZIA, alProprietario ? null : 10, trattenuto, casa.incarico.dove, ...di(casa.incarico.indicata), alProprietario ? false : null, ID_SARA, regola?.come, regola?.valore, regola?.iva],
    );
  }
  return { id, locazione };
}
const apriIMesi = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const visti = () =>
  righe<{ chi: string; casa: string; mese: string; giorno: string }>(
    "select coalesce(persona_id, societa_id)::text as chi, casa_id::text as casa, mese::text, giorno::text from stato_visto order by mese, casa_id, chi",
  );
const fatto = (casa: CasaInPagina | null, nome: string) => casa?.chiFaCosa.find((f) => f.nome === nome)?.righe;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2026-12-03");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Chiara', 'Monti')", [ID_CHIARA, ID_AGENZIA]);
  await prova.pool.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [ID_CHIARA, CHIARA]);
  // Via del Pratello 12, int. 2, di Marta e Paolo: attiva, con Chiara dal 1° febbraio 2027 (storie 1 e 2).
  await nuovaCasa({
    id: ID_PRATELLO,
    civico: "12",
    interno: "2",
    proprietari: [{ persona: ID_MARTA }, { persona: ID_PAOLO }],
    inquilini: [{ persona: ID_CHIARA }],
    dal: "2027-02-01",
    incarico: { dove: "agenzia", indicata: { persona: ID_MARTA } },
  });
  await apriIMesi("2027-02-01");
  process.env.DATABASE_URL = prova.url;
  dispositivo = await iDispositivi(prova);
});
beforeEach(async () => {
  il("2027-02-01");
  await prova.pool.query("delete from stato_visto");
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("chi non vede la casa (proposta 2 del 21/12/2026)", () => {
  test("Giulia, che rappresentava la Glicini, legge solo il nome della società e la data; la casa non si apre", async () => {
    il("2026-12-11");
    const giulia = await dispositivo(GIULIA);
    const { dati, testo } = await giulia("/casa");
    expect(dati.righe).toEqual([
      "Fino al 10 dicembre 2026 rappresentavi Glicini Immobiliare S.r.l.: da allora le sue case non le vedi più. Se non è giusto, chiama ƎE.",
    ]);
    expect([dati.casa, dati.gruppi, dati.abitate, dati.societa]).toEqual([null, [], [], []]);
    expect(testo).not.toMatch(/Via dei Glicini|Davide|Andrea|01234565008|Riva di Reno|800/);
    expect(testo).not.toContain(ID_GLICINI_8);
    expect((await giulia(`/casa/${ID_GLICINI_8}`)).stato).toBe(404);
    // L'ultimo giorno la rappresenta ancora: vede la casa, e la riga non c'è.
    il("2026-12-10");
    const prima = await apre(GIULIA);
    expect([prima.dati.casa?.id, prima.dati.righe]).toEqual([ID_GLICINI_8, []]);
  });

  test("Chiara, prima del suo affitto, legge solo la casa e la data; dal primo giorno la vede", async () => {
    il("2027-01-31");
    const chiara = await dispositivo(CHIARA);
    const { dati, testo } = await chiara("/casa");
    expect(dati.righe).toEqual(["Via del Pratello 12 la vedrai dal 1° febbraio 2027, il primo giorno del tuo affitto."]);
    expect([dati.casa, dati.gruppi, dati.abitate, dati.societa]).toEqual([null, [], [], []]);
    expect(testo).not.toMatch(/int\. 2|Bologna|Marta|Paolo|850|910|60,00|Indipendenza/);
    expect(testo).not.toContain(ID_PRATELLO);
    expect((await chiara(`/casa/${ID_PRATELLO}`)).stato).toBe(404);
    il("2027-02-01");
    const dopo = await apre(CHIARA);
    expect([dopo.dati.casa?.id, dopo.dati.righe]).toEqual([ID_PRATELLO, []]);
  });

  test("con la casa non ancora attiva Chiara non legge niente, nemmeno che c'è", async () => {
    il("2027-01-31");
    await prova.pool.query("update casa set attiva_dal = null where id = $1", [ID_PRATELLO]);
    try {
      const { dati, testo } = await apre(CHIARA);
      expect([dati.casa, dati.gruppi, dati.righe]).toEqual([null, [], []]);
      expect(testo).not.toContain("Pratello");
    } finally {
      await prova.pool.query(`begin;
        alter table casa disable trigger casa_attivata_con_firme_e_adesione;
        update casa set attiva_dal = '2026-01-15' where id = '${ID_PRATELLO}';
        alter table casa enable trigger casa_attivata_con_firme_e_adesione;
        commit;`);
    }
  });

  test("la riga «la vedrai dal …» non esce per una società che non rappresenta più, né per chi abita già lì", async () => {
    // La Glicini prende in affitto una casa da marzo: lo legge Andrea, che la rappresenta oggi; Giulia no.
    const { id } = await nuovaCasa({ civico: "30", proprietari: [{ persona: ID_GIORGIO }], inquilini: [{ societa: ID_GLICINI }], dal: "2027-03-08" });
    // Un'altra nello stesso palazzo, dallo stesso giorno: la riga è la stessa, e si legge una volta sola.
    const { id: accanto } = await nuovaCasa({ civico: "30", interno: "4", proprietari: [{ persona: ID_GIORGIO }], inquilini: [{ societa: ID_GLICINI }], dal: "2027-03-08" });
    try {
      expect((await apre(ANDREA)).dati.righe).toEqual(["Via del Pratello 30 la vedrai dall'8 marzo 2027, il primo giorno dell'affitto di Glicini Immobiliare S.r.l."]);
      expect((await apre(GIULIA)).testo).not.toContain("Pratello");
      // Chi la possiede sa già da quando è in affitto, e a chi.
      expect((await (await dispositivo(GIORGIO))(`/casa/${id}`)).dati.casa).toMatchObject({
        titolo: "In affitto dall'8 marzo 2027: Glicini Immobiliare S.r.l.",
        calma: "Per ora non devi fare nulla.",
      });
    } finally {
      await togli(id);
      await togli(accanto);
    }
    // Davide rinnova: una locazione nuova dal giorno dopo la fine di quella di oggi. Abita già lì: la casa la vede.
    await prova.pool.query(
      `begin;
       update locazione set al = '2027-02-28' where id = '${ID_LOCAZIONE_GLICINI}';
       update inquilino set al = '2027-02-28' where locazione_id = '${ID_LOCAZIONE_GLICINI}';
       insert into locazione (id, casa_id, agenzia_id, dal) values ('00000000-0000-4000-8000-0000000002c2', '${ID_GLICINI_8}', '${ID_AGENZIA}', '2027-03-01');
       insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('00000000-0000-4000-8000-0000000002c2', '${idDella("inquilino della società")}', '${ID_AGENZIA}', '2027-03-01');
       commit;`,
    );
    try {
      const { dati } = await apre(DAVIDE);
      expect([dati.casa?.id, dati.righe]).toEqual([ID_GLICINI_8, []]);
    } finally {
      await prova.pool.query(
        `begin;
         delete from inquilino where locazione_id = '00000000-0000-4000-8000-0000000002c2';
         delete from locazione where id = '00000000-0000-4000-8000-0000000002c2';
         update locazione set al = null where id = '${ID_LOCAZIONE_GLICINI}';
         update inquilino set al = null where locazione_id = '${ID_LOCAZIONE_GLICINI}';
         commit;`,
      );
    }
  });

  test("Teresa, senza rapporti, non legge niente di nessuno", async () => {
    const { dati } = await apre(TERESA);
    expect([dati.casa, dati.gruppi, dati.righe, dati.abitate, dati.societa]).toEqual([null, [], [], [], []]);
  });
});

describe("la casa dell'inquilino", () => {
  test("a inizio mese: quanto, entro quando, canone e spese separati, e dove pagare con la tessera", async () => {
    const { dati } = await apre(CHIARA);
    expect(dati.casa).toMatchObject({
      indirizzo: "Via del Pratello 12, int. 2, Bologna",
      ruolo: "inquilino",
      perLa: null,
      occhiello: "Prossimo pagamento",
      titolo: "Febbraio: paghi entro venerdì 5",
      totale: "910,00 €",
      importi: ["canone 850,00 €", "spese 60,00 €"],
      consegna: null,
      dove: { testo: "In agenzia, Via dell'Indipendenza 21, Bologna, solo contanti", inAgenzia: true },
      giaPagato: null,
    });
  });

  test("dal giorno dopo la scadenza «era da pagare entro il 5», con dove pagare", async () => {
    il("2027-02-05");
    expect((await apre(CHIARA)).dati.casa?.titolo).toBe("Febbraio: paghi entro venerdì 5");
    il("2027-02-06");
    const { casa } = (await apre(CHIARA)).dati;
    expect([casa?.occhiello, casa?.titolo]).toEqual(["Febbraio 2027", "Febbraio: era da pagare entro il 5"]);
    expect(casa?.dove?.inAgenzia).toBe(true);
    expect(casa?.giaPagato).toBe("Se hai pagato in agenzia e qui non risulta, chiama ƎE: controllano la ricevuta con te.");
  });

  test("non vede il compenso, il termine di consegna né chi rappresenta la società; il proprietario sì", async () => {
    const { dati, testo } = await apre(DAVIDE);
    expect(dati.casa).toMatchObject({
      titolo: "Febbraio: paghi entro venerdì 5",
      totale: "800,00 €",
      importi: ["canone 800,00 €"],
      dove: {
        testo: "Con bonifico sul conto di ƎE: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.",
        inAgenzia: false,
        // Sessione 7b: che cosa succede dopo il bonifico.
        ricevuta: "Se hai già fatto il bonifico non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi.",
      },
    });
    // «giorni» può esserci solo lì: i giorni della consegna sono di chi possiede.
    expect(testo.replaceAll("di solito entro due giorni lavorativi", "")).not.toMatch(/compenso|trattien|giorni|Andrea|Giulia|01234565008|Riva di Reno/i);
    expect(dati.societa).toEqual([]);
    expect(dati.casa?.chiFaCosa.map((f) => f.nome)).toEqual(["Proprietà", "In affitto", "ƎE consegna il canone a", "Chi conferma a ƎE di averlo ricevuto"]);
    // Le stesse parole, nella stessa casa, arrivano a chi rappresenta la proprietà.
    const andrea = async () => (await (await dispositivo(ANDREA))(`/casa/${ID_GLICINI_8}`)).testo;
    expect(await andrea()).toMatch(/compenso/);
    // Il termine solo con il bonifico: chi ritira in agenzia passa quando vuole (scelta dell'utente, 24/12/2026).
    expect(await andrea()).not.toMatch(/entro 10 giorni/);
    await prova.pool.query("update casa set consegna_preferita = 'bonifico' where id = $1", [ID_GLICINI_8]);
    expect(await andrea()).toMatch(/entro 10 giorni/);
    await prova.pool.query("update casa set consegna_preferita = null where id = $1", [ID_GLICINI_8]);
    for (const testoDi of [(await apre(LUCA)).testo, (await apre(CHIARA)).testo]) expect(testoDi).not.toMatch(/compenso|trattien|10 giorni/i);
  });

  test("con più inquilini l'importo è di tutta la casa, e lo dice", async () => {
    const { casa } = (await apre(LUCA)).dati;
    expect(casa?.totale).toBe("1.275,00 €");
    expect(casa?.nota).toBe("È l'importo per tutta la casa, non a testa.");
    expect((await apre(CHIARA)).dati.casa?.nota).toBeNull();
  });
});

describe("la casa del proprietario", () => {
  test("Marta: «Le mie case» senza somme, poi Via del Pratello 12 con la consegna e «Chi fa cosa»", async () => {
    const marta = await dispositivo(MARTA);
    const { dati } = await marta("/casa");
    expect(dati.casa).toBeNull();
    expect(dati.gruppi.map((g) => [g.titolo, g.case.map((c) => [c.indirizzo, c.stato])])).toEqual([
      [
        "Le tue case",
        [
          ["Via dei Tigli 14, int. 3, Bologna", "Luca Benassi e Anna Galli pagano entro venerdì 5"],
          ["Via del Pratello 12, int. 2, Bologna", "Chiara Monti paga entro venerdì 5"],
        ],
      ],
    ]);
    expect(dati.calma).toBe("Per ora non devi fare nulla.");
    // Nessuna somma: né di una casa né delle due insieme (910,00 + 1.275,00).
    expect(JSON.stringify(dati.gruppi)).not.toMatch(/€/);
    const { casa } = (await marta(dati.gruppi[0]?.case[1]?.href ?? "")).dati;
    expect(casa).toMatchObject({
      id: ID_PRATELLO,
      ruolo: "proprietario",
      occhiello: "Febbraio 2027",
      titolo: "Febbraio: Chiara Monti paga entro venerdì 5",
      calma: "Per ora non devi fare nulla.",
      totale: null,
      importi: ["canone 850,00 €", "spese 60,00 €"],
      consegna: { frase: "Quando Chiara Monti ha pagato, ritiri 864,50 € in agenzia. Ti avvisiamo noi.", conto: "910,00 € meno il compenso di ƎE, 45,50 €." },
      dove: null,
    });
    expect(casa?.chiFaCosa).toEqual([
      { nome: "Proprietà", righe: ["Marta Ferri", "Paolo Gentile"] },
      { nome: "In affitto", righe: ["Chiara Monti"] },
      { nome: "ƎE consegna il canone a", righe: ["Marta Ferri", "Anche la parte di Paolo Gentile.", "Per cambiare chi lo riceve, chiama ƎE."] },
      { nome: "Chi conferma a ƎE di averlo ricevuto", righe: ["Marta Ferri"] },
      { nome: "Compenso di ƎE", righe: ["Si trattiene dal canone: 5% di canone e spese, IVA compresa"] },
    ]);
    // La cifra comprende le spese (1.180,00 + 95,00): Marta simulata contava solo il canone (scelta dell'utente, 22/12/2026).
    const tigli = (await marta(dati.gruppi[0]?.case[0]?.href ?? "")).dati.casa;
    expect(tigli?.consegna).toEqual({
      frase: "Quando Luca Benassi e Anna Galli hanno pagato, ritiri 1.211,25 € in agenzia. Ti avvisiamo noi.",
      conto: "1.275,00 € meno il compenso di ƎE, 63,75 €.",
    });
  });

  test("Paolo legge quanto ritira Marta Ferri, con lo stesso conto", async () => {
    const { casa } = (await (await dispositivo(PAOLO))(`/casa/${ID_PRATELLO}`)).dati;
    expect(casa?.titolo).toBe("Febbraio: Chiara Monti paga entro venerdì 5");
    expect(casa?.consegna).toEqual({ frase: "Quando Chiara Monti ha pagato, Marta Ferri ritira 864,50 € in agenzia.", conto: "910,00 € meno il compenso di ƎE, 45,50 €." });
  });

  test("dopo la scadenza «Non ancora pagato», e non deve fare nulla", async () => {
    il("2027-02-06");
    const marta = await dispositivo(MARTA);
    const { dati } = await marta("/casa");
    expect(dati.gruppi[0]?.case[1]?.stato).toBe("Non ancora pagato: era da pagare entro il 5");
    const { casa } = (await marta(`/casa/${ID_PRATELLO}`)).dati;
    expect(casa?.titolo).toBe("Febbraio: non ancora pagato");
    expect(casa?.calma).toBe("Era da pagare entro il 5. Connetto non manda solleciti all'inquilino: se serve, è ƎE a sentire l'inquilino. Non devi fare nulla.");
  });

  test("con una casa sola si entra diretti: Giorgio nella sua, senza affitto e senza canone", async () => {
    const { dati, testo } = await apre(GIORGIO);
    expect(dati.gruppi).toEqual([]);
    expect(dati.casa).toMatchObject({ id: ID_SAN_VITALE, occhiello: null, titolo: "Oggi la casa non è in affitto", importi: [], consegna: null });
    expect(testo).not.toContain("€");
  });

  test("con il bonifico al proprietario nessuna riga della consegna, per nessuno dei due", async () => {
    const { id } = await nuovaCasa({
      civico: "20",
      proprietari: [{ persona: ID_GIORGIO }],
      inquilini: [{ persona: idDella("senza rapporti") }],
      incarico: { dove: "bonifico-proprietario", indicata: { persona: ID_GIORGIO } },
    });
    await apriIMesi("2027-02-01");
    try {
      const giorgio = (await (await dispositivo(GIORGIO))(`/casa/${id}`)).dati.casa;
      expect(giorgio?.titolo).toBe("Febbraio: Teresa Bassi paga entro venerdì 5");
      expect(giorgio?.consegna).toBeNull();
      expect(giorgio?.chiFaCosa.map((f) => f.nome)).toEqual(["Proprietà", "In affitto", "Il bonifico va a"]);
      const teresa = (await apre(TERESA)).dati.casa;
      expect(teresa?.dove).toEqual({
        titolo: "Dove pagare",
        conto: null,
        testo: "Con bonifico sul conto di Giorgio Valli: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.",
        orari: null,
        inAgenzia: false,
        ricevuta: null,
      });
      expect(fatto(teresa ?? null, "ƎE consegna il canone a")).toBeUndefined();
    } finally {
      await togli(id);
    }
  });

  test("se il compenso non si trattiene, arriva l'importo intero", async () => {
    const { id } = await nuovaCasa({
      civico: "22",
      proprietari: [{ persona: ID_GIORGIO }, { persona: ID_PAOLO }],
      inquilini: [{ persona: idDella("senza rapporti") }],
      incarico: { dove: "agenzia", trattenuto: false, indicata: { persona: ID_GIORGIO } },
    });
    await apriIMesi("2027-02-01");
    try {
      const giorgio = (await (await dispositivo(GIORGIO))(`/casa/${id}`)).dati.casa;
      expect(giorgio?.consegna).toEqual({ frase: "Quando Teresa Bassi ha pagato, ritiri 910,00 € in agenzia. Ti avvisiamo noi.", conto: INTERO });
      expect(fatto(giorgio ?? null, "Compenso di ƎE")).toEqual(["Non si trattiene dal canone"]);
      const paolo = (await (await dispositivo(PAOLO))(`/casa/${id}`)).dati.casa;
      expect(paolo?.consegna).toEqual({ frase: "Quando Teresa Bassi ha pagato, Giorgio Valli ritira 910,00 € in agenzia.", conto: INTERO });
    } finally {
      await togli(id);
    }
  });

  test("la consegna a una società: la frase finisce con un punto solo", async () => {
    for (const [trattenuto, preferita, frase] of [
      [true, "agenzia", "Quando Teresa Bassi ha pagato, Glicini Immobiliare S.r.l. ritira 864,50 € in agenzia."],
      [false, "bonifico", "Quando Teresa Bassi ha pagato, ƎE manda 910,00 € con bonifico a Glicini Immobiliare S.r.l., entro 10 giorni."],
    ] as const) {
      const { id } = await nuovaCasa({
        civico: "26",
        proprietari: [{ persona: ID_GIORGIO }, { societa: ID_GLICINI }],
        inquilini: [{ persona: idDella("senza rapporti") }],
        incarico: { dove: "agenzia", trattenuto, indicata: { societa: ID_GLICINI } },
      });
      await prova.pool.query("update casa set consegna_preferita = $2 where id = $1", [id, preferita]);
      await apriIMesi("2027-02-01");
      try {
        expect((await (await dispositivo(GIORGIO))(`/casa/${id}`)).dati.casa?.consegna?.frase).toBe(frase);
      } finally {
        await togli(id);
      }
    }
  });

  // La regola com'è scritta nell'incarico, il conto e che cosa si legge (sessione 6a; canone 850,00 €, spese 60,00 €).
  test.each([
    [{ come: "percentuale-canone", valore: 825, iva: "da-aggiungere" }, "824,45 €", "85,55 €", "8,25% del canone, senza le spese, più IVA al 22%"],
    [{ come: "percentuale-canone-e-spese", valore: 500, iva: "da-aggiungere" }, "854,49 €", "55,51 €", "5% di canone e spese, più IVA al 22%"],
    [{ come: "fisso", valore: 5_000, iva: "compresa" }, "860,00 €", "50,00 €", "50,00 € al mese, IVA compresa"],
  ] as const)("la regola %o: a Giorgio restano %s", async (regola, netto, compenso, inParole) => {
    const { id } = await nuovaCasa({
      civico: "28",
      proprietari: [{ persona: ID_GIORGIO }],
      inquilini: [{ persona: idDella("senza rapporti") }],
      incarico: { dove: "bonifico-ee", regola, indicata: { persona: ID_GIORGIO } },
    });
    await apriIMesi("2027-02-01");
    try {
      const giorgio = (await (await dispositivo(GIORGIO))(`/casa/${id}`)).dati.casa;
      expect(giorgio?.consegna).toEqual({
        frase: `Quando Teresa Bassi ha pagato, ritiri ${netto} in agenzia. Ti avvisiamo noi.`,
        conto: `910,00 € meno il compenso di ƎE, ${compenso}.`,
      });
      expect(fatto(giorgio ?? null, "Compenso di ƎE")).toEqual([`Si trattiene dal canone: ${inParole}`]);
      expect((await apre(TERESA)).testo).not.toMatch(/compenso|percentuale|\bIVA\b|ritiri/i);
    } finally {
      await togli(id);
    }
  });

  test("una casa già attiva senza la regola: «meno il compenso di ƎE», senza una cifra (scelta K)", async () => {
    const { id } = await nuovaCasa({
      civico: "30",
      proprietari: [{ persona: ID_GIORGIO }],
      inquilini: [{ persona: idDella("senza rapporti") }],
      incarico: { dove: "agenzia", regola: null, indicata: { persona: ID_GIORGIO } },
    });
    await apriIMesi("2027-02-01");
    const giorgio = async () => (await (await dispositivo(GIORGIO))(`/casa/${id}`)).dati.casa;
    try {
      expect((await giorgio())?.consegna).toEqual({ frase: "Quando Teresa Bassi ha pagato, ritiri 910,00 €, meno il compenso di ƎE, in agenzia. Ti avvisiamo noi.", conto: null });
      expect(fatto(await giorgio(), "Compenso di ƎE")).toEqual(["Si trattiene dal canone"]);
      await prova.pool.query("update casa set consegna_preferita = 'bonifico' where id = $1", [id]);
      expect((await giorgio())?.consegna).toEqual({ frase: "Quando Teresa Bassi ha pagato, ƎE ti manda 910,00 €, meno il compenso di ƎE, con bonifico, entro 10 giorni.", conto: null });
    } finally {
      await togli(id);
    }
  });

  test("un affitto in corso senza il canone di questo mese non inventa un importo né una scadenza", async () => {
    const { id } = await nuovaCasa({ civico: "24", proprietari: [{ persona: ID_GIORGIO }], inquilini: [{ persona: idDella("senza rapporti") }] });
    try {
      const giorgio = await (await dispositivo(GIORGIO))(`/casa/${id}`);
      expect(giorgio.dati.casa).toMatchObject({ titolo: "Febbraio: nessun canone in Connetto", importi: [], consegna: null });
      expect((await apre(TERESA)).dati.casa).toMatchObject({ titolo: "Febbraio: nessun canone in Connetto", totale: null, dove: null });
      // Senza lo stato di un canone non si conta niente (scelta K).
      expect((await visti()).filter((v) => v.casa === id)).toEqual([]);
    } finally {
      await togli(id);
    }
  });
});

// Pezzo 5, sessione 5a (storia 2, passo 3; PRODUCT.md §10.3): il mese aperto dice che cosa è cambiato e com'era prima.
describe("il canone corretto dopo l'apertura del mese", () => {
  const MOTIVO = "copiato male dal contratto";
  const correggi = async (campi: Record<string, string>, oggi = "2027-02-03") => {
    const [sara] = await righe<{ accountId: string }>("select id as \"accountId\" from account where account_di_lavoro_id = $1", [ID_SARA]);
    const operatore = { accountId: sara?.accountId ?? "", accountDiLavoroId: ID_SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Conti" };
    const dati = { canone: "880", oneri: "60", giornoDiScadenza: "5", motivo: MOTIVO, versione: "1", ...campi };
    expect(await correggiIlCanone(prova.db, operatore, ID_PRATELLO, dati, oggi)).toEqual({ esito: "corretta" });
  };
  beforeEach(() => {
    il("2027-02-03");
  });
  afterEach(async () => {
    await prova.pool.query("truncate fatto, mese_corretto, versione_del_canone");
  });

  test("Chiara legge la cifra giusta e «Corretto da ƎE il 3 febbraio: prima era 910,00 €»; prima, niente", async () => {
    expect((await apre(CHIARA)).dati.casa?.corretto).toBeNull();
    await correggi({});
    expect((await apre(CHIARA)).dati.casa).toMatchObject({
      titolo: "Febbraio: paghi entro venerdì 5",
      totale: "940,00 €",
      importi: ["canone 880,00 €", "spese 60,00 €"],
      corretto: "Corretto da ƎE il 3 febbraio: prima era 910,00 €.",
    });
  });

  test("Marta e Paolo leggono la stessa riga, e la consegna con la cifra nuova", async () => {
    await correggi({});
    for (const [email, frase] of [
      [MARTA, "Quando Chiara Monti ha pagato, ritiri 893,00 € in agenzia. Ti avvisiamo noi."],
      [PAOLO, "Quando Chiara Monti ha pagato, Marta Ferri ritira 893,00 € in agenzia."],
    ] as const) {
      const { casa } = (await (await dispositivo(email))(`/casa/${ID_PRATELLO}`)).dati;
      expect(casa).toMatchObject({ importi: ["canone 880,00 €", "spese 60,00 €"], corretto: "Corretto da ƎE il 3 febbraio: prima era 910,00 €.", consegna: { frase, conto: "940,00 € meno il compenso di ƎE, 47,00 €." } });
    }
  });

  test("il motivo e chi ha corretto non arrivano al browser di nessun cliente", async () => {
    await correggi({});
    for (const email of [CHIARA, MARTA, PAOLO]) {
      const { testo } = await (await dispositivo(email))(`/casa/${ID_PRATELLO}`);
      expect(testo).toContain("Corretto da ƎE");
      expect(testo).not.toMatch(/copiato male|motivo|Sara|Conti/);
    }
  });

  test("il giorno da 5 a 10: il titolo dice il giorno nuovo, la riga quello di prima", async () => {
    await correggi({ canone: "850", giornoDiScadenza: "10" });
    expect((await apre(CHIARA)).dati.casa).toMatchObject({
      titolo: "Febbraio: paghi entro mercoledì 10",
      totale: "910,00 €",
      corretto: "Corretto da ƎE il 3 febbraio: prima era da pagare entro il 5.",
    });
  });

  test("una seconda correzione dice la cifra appena prima; una che in questo mese non cambia niente lascia la riga di prima", async () => {
    await correggi({ giornoDiScadenza: "30" });
    await correggi({ canone: "890", giornoDiScadenza: "30", versione: "2" }, "2027-02-04");
    expect((await apre(CHIARA)).dati.casa?.corretto).toBe("Corretto da ƎE il 4 febbraio: prima era 940,00 €.");
    // Dal 30 al 31: a febbraio è sempre il 28.
    await correggi({ canone: "890", giornoDiScadenza: "31", versione: "3" }, "2027-02-05");
    expect((await apre(CHIARA)).dati.casa).toMatchObject({ totale: "950,00 €", corretto: "Corretto da ƎE il 4 febbraio: prima era 940,00 €." });
  });

  test("il mese che si apre dopo è già giusto, e non dice niente", async () => {
    await correggi({});
    await apriIMesi("2027-03-01");
    il("2027-03-01");
    expect((await apre(CHIARA)).dati.casa).toMatchObject({ titolo: "Marzo: paghi entro venerdì 5", totale: "940,00 €", corretto: null });
  });
});

describe("la casa di una società (scelta P)", () => {
  test("il giorno del documento con l'articolo giusto: «dell'11 dicembre», «del 14 dicembre»", async () => {
    const documento = async (giorno: string) => {
      await prova.pool.query(`
        begin;
        alter table rappresentante disable trigger rappresentanza_conservata;
        update rappresentante set documento_del = '${giorno}' where persona_id = '${idDella("rappresentante di oggi")}';
        alter table rappresentante enable trigger rappresentanza_conservata;
        commit;
      `);
      return (await (await dispositivo(ANDREA))("/casa")).dati.societa[0]?.rappresentanti[0]?.documento;
    };
    expect(await documento("2026-12-11")).toBe("controllata su visura camerale dell'11 dicembre 2026");
    expect(await documento("2026-12-14")).toBe("controllata su visura camerale del 14 dicembre 2026");
  });

  test("Andrea trova la casa della Glicini sotto il suo nome, e la sua sotto «Le tue case»", async () => {
    const andrea = await dispositivo(ANDREA);
    const { dati } = await andrea("/casa");
    expect(dati.gruppi.map((g) => [g.titolo, g.case.map((c) => [c.id, c.stato])])).toEqual([
      ["Le tue case", [[ID_GLICINI_10, "Oggi la casa non è in affitto"]]],
      ["Per Glicini Immobiliare S.r.l. · la rappresenti tu", [[ID_GLICINI_8, "Davide Russo paga entro venerdì 5"]]],
    ]);
    expect(dati.societa).toEqual([
      {
        id: ID_GLICINI,
        ragioneSociale: "Glicini Immobiliare S.r.l.",
        partitaIva: "01234565008",
        sede: "Via Riva di Reno 40, Bologna",
        rappresentanti: [
          { nome: "Andrea Conti", quando: "dall'11 dicembre 2026", documento: "controllata su visura camerale del 14 dicembre 2026" },
          { nome: "Giulia Neri", quando: "dal 1° marzo 2026 al 10 dicembre 2026", documento: "controllata su visura camerale del 1° marzo 2026" },
        ],
      },
    ]);
    const { casa } = (await andrea(`/casa/${ID_GLICINI_8}`)).dati;
    expect(casa).toMatchObject({
      perLa: "Glicini Immobiliare S.r.l.",
      titolo: "Febbraio: Davide Russo paga entro venerdì 5",
      consegna: { frase: "Quando Davide Russo ha pagato, ritiri 800,00 €, meno il compenso di ƎE, in agenzia per Glicini Immobiliare S.r.l. Ti avvisiamo noi.", conto: null },
    });
    expect(fatto(casa, "Proprietà")).toEqual(["Glicini Immobiliare S.r.l."]);
  });

  test("con la sola casa della società entra diretto", async () => {
    await prova.pool.query("update proprieta set al = '2027-01-31' where casa_id = $1", [ID_GLICINI_10]);
    try {
      const { dati } = await apre(ANDREA);
      expect([dati.casa?.id, dati.casa?.perLa, dati.gruppi]).toEqual([ID_GLICINI_8, "Glicini Immobiliare S.r.l.", []]);
    } finally {
      await prova.pool.query("update proprieta set al = null where casa_id = $1", [ID_GLICINI_10]);
    }
  });
});

describe("chi ha due ruoli, e chi abitava una casa", () => {
  test("«Le mie case» divise per ruolo; niente somma fra ciò che paga e ciò che riceve", async () => {
    const { id } = await nuovaCasa({
      civico: "26",
      proprietari: [{ persona: ID_GIORGIO }],
      inquilini: [{ persona: ID_MARTA }],
      incarico: { dove: "agenzia", indicata: { persona: ID_GIORGIO } },
    });
    await apriIMesi("2027-02-01");
    try {
      const { dati } = await apre(MARTA);
      expect(dati.gruppi.map((g) => [g.titolo, g.case.map((c) => c.stato)])).toEqual([
        ["Dove abiti", ["Paghi entro venerdì 5"]],
        ["Le tue case", ["Luca Benassi e Anna Galli pagano entro venerdì 5", "Chiara Monti paga entro venerdì 5"]],
      ]);
      // «Per ora non devi fare nulla» non è vero per chi deve pagare il suo affitto.
      expect(dati.calma).toBeNull();
      // Conta la casa che possiede, non quella dove abita.
      expect((await visti()).map((v) => v.casa)).not.toContain(id);
    } finally {
      await togli(id);
    }
  });

  test("chi possiede e abita la stessa casa la apre nei due modi", async () => {
    const { id } = await nuovaCasa({
      civico: "28",
      proprietari: [{ persona: ID_GIORGIO }, { persona: ID_PAOLO }],
      inquilini: [{ persona: ID_PAOLO }],
      incarico: { dove: "agenzia", indicata: { persona: ID_GIORGIO } },
    });
    await apriIMesi("2027-02-01");
    try {
      const paolo = await dispositivo(PAOLO);
      const indirizzi = (await paolo("/casa")).dati.gruppi.flatMap((g) => g.case.filter((c) => c.id === id).map((c) => c.href));
      expect(new Set(indirizzi).size).toBe(2);
      const ruoli = await Promise.all(indirizzi.map(async (href) => (await paolo(href)).dati.casa?.ruolo));
      expect(ruoli).toEqual(["inquilino", "proprietario"]);
    } finally {
      await togli(id);
    }
  });

  test("Marco ritrova dove abitava, senza poterci entrare e senza chi ci abita oggi", async () => {
    const marco = await dispositivo(MARCO);
    const { dati, testo } = await marco("/casa");
    expect(dati.abitate).toEqual([
      {
        indirizzo: "Via dei Tigli 14, int. 3, Bologna",
        testo: "In affitto fino al 31 dicembre 2023: il tuo contratto e le tue ricevute restano da leggere fino al 31 dicembre 2028",
        aperti: null,
      },
    ]);
    expect([dati.casa, dati.gruppi]).toEqual([null, []]);
    expect(testo).not.toMatch(/Luca|Marta|Paolo|€/);
    expect((await marco(`/casa/${ID_TIGLI}`)).stato).toBe(404);
    // Elena, per la società che abitava Via dei Glicini 8.
    const elena = (await apre(ELENA)).dati;
    expect(elena.abitate.map((a) => a.testo)).toEqual([
      "In affitto fino al 31 dicembre 2025, per Studio Verdi S.a.s.: il contratto e le ricevute restano da leggere fino al 31 dicembre 2030",
    ]);
    expect(elena.societa.map((s) => s.ragioneSociale)).toEqual(["Studio Verdi S.a.s."]);
  });
});

describe("con l'indirizzo cambiato a mano", () => {
  test("una casa o una locazione di altri, inventata o scritta male: la stessa risposta, «non trovata»", async () => {
    const giorgio = await dispositivo(GIORGIO);
    const provati = [ID_TIGLI, ID_PRATELLO, ID_GLICINI_8, ID_LOCAZIONE_IN_CORSO, ID_LOCAZIONE_GLICINI, ID_GLICINI, ID_MARTA, randomUUID(), "1 or 1=1", "%00"];
    const risposte = new Set<string>();
    for (const id of provati) {
      const { stato, testo } = await giorgio(`/casa/${encodeURIComponent(id)}`);
      risposte.add(`${String(stato)} ${testo}`);
    }
    expect([...risposte]).toEqual(["404 "]);
    expect((await giorgio(`/casa/${ID_SAN_VITALE}`)).stato).toBe(200);
    // Nemmeno chiedendo di vederla in un altro modo.
    expect((await giorgio(`/casa/${ID_TIGLI}?come=inquilino`)).stato).toBe(404);
    expect((await giorgio(`/casa/${ID_SAN_VITALE}?come=inquilino`)).dati.casa?.ruolo).toBe("proprietario");
  });

  test("«Cosa vedi» dei clienti non c'è più: porta alla casa (scelta F)", async () => {
    const marta = await dispositivo(MARTA);
    expect((await marta("/cosa-vedi")).verso).toBe("/casa");
    expect((await marta(`/cosa-vedi/${ID_TIGLI}`)).verso).toBe(`/casa/${ID_TIGLI}`);
    // Un indirizzo scritto per portare altrove resta dentro Connetto.
    expect((await marta(`/cosa-vedi/${encodeURIComponent("//altro.example")}`)).verso).toBe("/casa/%2F%2Faltro.example");
  });
});

describe("la riga delle misure (scelta K)", () => {
  test("alla prima apertura del mese, una volta sola, per ogni casa con un canone del mese", async () => {
    const marta = await dispositivo(MARTA);
    await marta(`/casa/${ID_PRATELLO}`);
    expect(await visti()).toEqual([{ chi: ID_MARTA, casa: ID_PRATELLO, mese: "2027-02-01", giorno: "2027-02-01" }]);
    il("2027-02-03");
    // «Le mie case» mostra lo stato di tutte e due: si aggiunge solo quella che manca, l'altra resta com'era.
    await marta("/casa");
    await marta("/casa");
    expect(await visti()).toEqual([
      { chi: ID_MARTA, casa: ID_TIGLI, mese: "2027-02-01", giorno: "2027-02-03" },
      { chi: ID_MARTA, casa: ID_PRATELLO, mese: "2027-02-01", giorno: "2027-02-01" },
    ].sort((a, b) => a.casa.localeCompare(b.casa)));
    // Paolo conta per conto suo.
    await apre(PAOLO);
    expect((await visti()).filter((v) => v.chi === ID_PAOLO)).toHaveLength(2);
  });

  test("anche con due aperture insieme", async () => {
    const [telefono, computer] = [await dispositivo(MARTA), await dispositivo(MARTA)];
    const aperte = await Promise.all([telefono("/casa"), computer("/casa"), telefono(`/casa/${ID_PRATELLO}`), computer(`/casa/${ID_PRATELLO}`)]);
    expect(aperte.map((a) => a.stato)).toEqual([200, 200, 200, 200]);
    expect(await visti()).toHaveLength(2);
  });

  test("per la società, dal suo rappresentante di oggi; non da chi la rappresentava", async () => {
    await apre(GIULIA);
    expect(await visti()).toEqual([]);
    await apre(ANDREA);
    expect(await visti()).toEqual([{ chi: ID_GLICINI, casa: ID_GLICINI_8, mese: "2027-02-01", giorno: "2027-02-01" }]);
  });

  test("mai per inquilini, ex inquilini e chi non vede la casa", async () => {
    for (const email of [LUCA, CHIARA, DAVIDE, MARCO, ELENA, TERESA]) await apre(email);
    const giorgio = await dispositivo(GIORGIO);
    await giorgio("/casa");
    await giorgio(`/casa/${ID_PRATELLO}`);
    expect(await visti()).toEqual([]);
  });
});

describe("il telefono di ƎE e gli orari del banco (scelta D)", () => {
  test("vuoti non si nominano; quando ƎE li dà, arrivano con la pagina", async () => {
    const senza = await apre(CHIARA);
    expect(senza.dati.telefono).toBeNull();
    expect(senza.dati.casa?.dove?.orari).toBeNull();
    await prova.pool.query("update agenzia set telefono = '051 555 0100', orari = 'dal lunedì al venerdì, 9–13 e 15–18' where id = $1", [ID_AGENZIA]);
    try {
      const { dati } = await apre(CHIARA);
      expect([dati.telefono, dati.casa?.dove?.orari]).toEqual(["051 555 0100", "dal lunedì al venerdì, 9–13 e 15–18"]);
    } finally {
      await prova.pool.query("update agenzia set telefono = null, orari = null");
    }
  });
});

// Toglie una casa di una sola prova; i mesi non si cancellano, tranne qui.
async function togli(casa: string) {
  const tabelle = ["riga_del_canone", "canone_del_mese"];
  await prova.pool.query(`begin;
    ${tabelle.map((t) => `alter table ${t} disable trigger ${t}_conservata;`).join("\n")}
    delete from stato_visto where casa_id = '${casa}';
    delete from riga_del_canone where canone_del_mese_id in (select k.id from canone_del_mese k join locazione l on l.id = k.locazione_id where l.casa_id = '${casa}');
    delete from canone_del_mese where locazione_id in (select id from locazione where casa_id = '${casa}');
    ${tabelle.map((t) => `alter table ${t} enable trigger ${t}_conservata;`).join("\n")}
    delete from incarico where casa_id = '${casa}';
    delete from inquilino where locazione_id in (select id from locazione where casa_id = '${casa}');
    delete from locazione where casa_id = '${casa}';
    delete from proprieta where casa_id = '${casa}';
    delete from casa where id = '${casa}';
    commit;`);
}
