import { sql } from "drizzle-orm";
import type { Database } from "../src/db.server.ts";
import { leggiRecapito } from "../src/accesso/recapiti.ts";
import {
  account,
  accountDiLavoro,
  adesione,
  agenzia,
  casa,
  doveSiPaga,
  firmaDellIncarico,
  incarico,
  informativa,
  inquilino,
  locazione,
  persona,
  proprieta,
} from "../src/db/schema.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";

// Dati inventati dell'ambiente di prova (ARCHITECTURE.md, «Verifica operativa», «Ambiente di prova»):
// Via dei Tigli 14 e una persona per ogni tipo, sempre uguali. Accanto ai dati di ciascuna persona il suo carattere
// di base per la prova con i clienti simulati («Prova con i clienti simulati»): il sub-agente lo riceve insieme a uno
// dei cinque modi (di fretta, poco pratica, senza mouse, testo grande o telefono piccolo, curiosa) e a un obiettivo
// preso dalle storie di prova. Nomi delle storie in docs/storie-di-prova.md; gli altri sono scelti dall'agente.

// Il giorno delle storie di prova: i rapporti «di oggi» si leggono a questa data.
export const OGGI = "2026-12-15";

// Le radici e le locazioni, per le prove dei permessi (tests/guardiano.test.ts).
export const ID_AGENZIA = "00000000-0000-4000-8000-000000000001";
export const ID_TIGLI = "00000000-0000-4000-8000-000000000101";
export const ID_SAN_VITALE = "00000000-0000-4000-8000-000000000102";
export const ID_LOCAZIONE_FINITA = "00000000-0000-4000-8000-000000000201";
export const ID_LOCAZIONE_IN_CORSO = "00000000-0000-4000-8000-000000000202";
export const ID_INCARICO_TIGLI = "00000000-0000-4000-8000-000000000601";

export type Tipo =
  | "proprietario"
  | "coproprietario"
  | "inquilino"
  | "coinquilino"
  | "ex inquilino"
  | "proprietario di un'altra casa"
  | "operatore";

export type PersonaDellaProva = {
  tipo: Tipo;
  id: string;
  nome: string;
  cognome: string;
  email: string;
  cellulare: string | null;
  carattere: string;
  obiettivoTipico: string;
};

export const PERSONE: readonly PersonaDellaProva[] = [
  {
    tipo: "proprietario",
    id: "00000000-0000-4000-8000-000000000301",
    nome: "Marta",
    cognome: "Ferri",
    email: "marta.ferri@esempio.it",
    cellulare: "+39 347 555 0101",
    carattere:
      "Possiede Via dei Tigli 14 con Paolo ed è lei che segue l'affitto. Usa soprattutto il telefono. È precisa sui soldi: " +
      "legge tutto prima di confermare e vuole sempre la ricevuta. Si fida di ƎE, ma se una cifra non torna chiama subito.",
    obiettivoTipico: "Capire se il canone del mese è stato pagato e quando le arriva la consegna.",
  },
  {
    tipo: "coproprietario",
    id: "00000000-0000-4000-8000-000000000302",
    nome: "Paolo",
    cognome: "Gentile",
    email: "paolo.gentile@esempio.it",
    cellulare: "+39 348 555 0102",
    carattere:
      "Possiede Via dei Tigli 14 con Marta e lascia fare a lei. Apre Connetto di rado, dal computer del lavoro, " +
      "e legge solo i titoli. Vuole sapere in pochi secondi se è tutto a posto.",
    obiettivoTipico: "Vedere a colpo d'occhio se l'affitto della casa è in regola.",
  },
  {
    tipo: "inquilino",
    id: "00000000-0000-4000-8000-000000000303",
    nome: "Luca",
    cognome: "Benassi",
    email: "luca.benassi@esempio.it",
    cellulare: "+39 349 555 0103",
    carattere:
      "Abita in Via dei Tigli 14 da febbraio 2024. Usa solo il telefono, spesso di corsa fra un impegno e l'altro. " +
      "Paga in agenzia in contanti. Non legge le email lunghe e, se qualcosa non torna, chiama ƎE.",
    obiettivoTipico: "Entrare con il codice e vedere se il canone di questo mese risulta pagato.",
  },
  {
    tipo: "coinquilino",
    id: "00000000-0000-4000-8000-000000000304",
    nome: "Anna",
    cognome: "Galli",
    email: "anna.galli@esempio.it",
    cellulare: "+39 340 555 0104",
    carattere:
      "Abita con Luca da settembre 2025 e non conosce ancora le abitudini con l'agenzia. Usa il telefono con il testo " +
      "ingrandito. Ha paura di toccare per sbaglio qualcosa che riguarda Luca.",
    obiettivoTipico: "Trovare la sua parte del canone e la ricevuta dell'ultimo pagamento.",
  },
  {
    tipo: "ex inquilino",
    id: "00000000-0000-4000-8000-000000000305",
    nome: "Marco",
    cognome: "Rinaldi",
    email: "marco.rinaldi@esempio.it",
    cellulare: "+39 333 555 0105",
    carattere:
      "Ha lasciato Via dei Tigli 14 alla fine del 2023. Torna su Connetto una volta all'anno, per la dichiarazione dei " +
      "redditi, e non ricorda bene con quale email era iscritto. Si aspetta di ritrovare le sue ricevute come le aveva lasciate.",
    obiettivoTipico: "Ritrovare il contratto e le ricevute della casa dove abitava.",
  },
  {
    tipo: "proprietario di un'altra casa",
    id: "00000000-0000-4000-8000-000000000306",
    nome: "Giorgio",
    cognome: "Valli",
    email: "giorgio.valli@esempio.it",
    cellulare: "+39 351 555 0106",
    carattere:
      "Possiede una casa in Via San Vitale 31 e non ha niente a che fare con Via dei Tigli 14. Usa il computer con la " +
      "tastiera ed è pratico: cambia i numeri nell'indirizzo della pagina per vedere cosa succede.",
    obiettivoTipico: "Controllare la sua casa; da curioso, provare ad aprire quella degli altri.",
  },
  {
    tipo: "operatore",
    id: "00000000-0000-4000-8000-000000000307",
    nome: "Sara",
    cognome: "Bianchi",
    email: "sara.bianchi@ee-esempio.it",
    cellulare: null,
    carattere:
      "Lavora al banco di ƎE, sul computer, spesso con persone in coda. Conosce bene i clienti ma non le parole " +
      "tecniche. Vuole fare in fretta senza mai sbagliare i soldi, e ricontrolla prima di confermare un incasso.",
    obiettivoTipico: "Trovare un cliente e vedere a che punto è il canone della sua casa.",
  },
];

const persone = (tipi: Tipo[]) => PERSONE.filter((p) => tipi.includes(p.tipo));
export const idDi = (tipo: Tipo) => {
  const trovata = PERSONE.find((p) => p.tipo === tipo);
  if (!trovata) throw new Error(`Manca la persona di tipo ${tipo}`);
  return trovata.id;
};

// I dati della prova si caricano solo in un database di prova sul computer o nella sessione: mai altrove,
// perché prima si cancella tutto.
export function soloDatabaseDiProva(db: Database) {
  const indirizzo = new URL(db.$client.options.connectionString ?? "postgres://senza-indirizzo/");
  const vicino = ["localhost", "127.0.0.1", "[::1]"].includes(indirizzo.hostname);
  if (!vicino || !/^\/eecard_[a-z0-9_]+$/.test(indirizzo.pathname)) {
    throw new Error("I dati inventati si caricano solo in un database eecard_… su questo computer");
  }
}

export async function svuota(db: Database) {
  soloDatabaseDiProva(db);
  // Tutte le tabelle della descrizione dei dati, anche quelle che arriveranno con i pezzi dopo.
  const tabelle = await db.$client.query<{ nome: string }>(
    "select quote_ident(tablename) as nome from pg_tables where schemaname = 'public'",
  );
  if (tabelle.rows.length > 0) await db.$client.query(`truncate ${tabelle.rows.map((t) => t.nome).join(", ")}`);
}

// Le firme di un incarico con il compenso trattenuto ma senza la regola: nel database vero sono quelle registrate prima
// della sessione 6a. Oggi il trigger firma_valida le rifiuta, e per i dati di prova si spegne solo per questo passo.
export async function firmePrimaDellaRegola(tx: Pick<Database, "execute">, firma: () => Promise<unknown>) {
  await tx.execute(sql`alter table firma_dell_incarico disable trigger firma_valida`);
  await firma();
  await tx.execute(sql`alter table firma_dell_incarico enable trigger firma_valida`);
}

const BENVENUTO_VISTO = new Date("2026-03-02T09:00:00Z");
export function accountDi(p: Pick<PersonaDellaProva, "id" | "tipo" | "email" | "cellulare">) {
  const recapito = p.cellulare ? leggiRecapito(p.cellulare) : null;
  return {
    tipo: p.tipo === "operatore" ? ("lavoro" as const) : ("cliente" as const),
    ...(p.tipo === "operatore" ? { accountDiLavoroId: p.id } : { personaId: p.id }),
    email: p.email,
    emailVerificata: true,
    cellulare: recapito?.tipo === "cellulare" ? recapito.cellulare : null,
    cellulareVerificato: recapito?.tipo === "cellulare",
    // Il benvenuto l'hanno già visto (sessione 4b, scelta dell'agente M): entrano nelle prove da clienti di sempre.
    benvenutoVistoIl: p.tipo === "operatore" ? null : BENVENUTO_VISTO,
  };
}

export async function caricaViaDeiTigli(db: Database) {
  await svuota(db);
  await db.transaction(async (tx) => {
    await tx.insert(agenzia).values({ id: ID_AGENZIA, nome: "ƎE", indirizzo: "Via dell'Indipendenza 21, Bologna" });
    await tx.insert(casa).values([
      // Le case dell'ambiente sono già attive (ARCHITECTURE.md, «Esiti della sessione 2b»), dal primo giorno di Connetto.
      { id: ID_TIGLI, agenziaId: ID_AGENZIA, via: "Via dei Tigli", civico: "14", interno: "3", comune: "Bologna", attivaDal: "2016-03-01" },
      { id: ID_SAN_VITALE, agenziaId: ID_AGENZIA, via: "Via San Vitale", civico: "31", comune: "Bologna", attivaDal: "2020-06-15" },
    ]);
    await tx.insert(persona).values(
      PERSONE.filter((p) => p.tipo !== "operatore").map((p) => ({
        id: p.id,
        agenziaId: ID_AGENZIA,
        nome: p.nome,
        cognome: p.cognome,
      })),
    );
    await tx.insert(accountDiLavoro).values(
      persone(["operatore"]).map((p) => ({ id: p.id, agenziaId: ID_AGENZIA, nome: p.nome, cognome: p.cognome })),
    );
    // Ogni persona ha il suo account per entrare, con email e cellulare verificati al banco.
    // Paolo non l'ha ancora usato: al primo ingresso trova il benvenuto (storia 2 del pezzo 4, passo 5). Giorgio non ha
    // un'adesione, quindi nemmeno una tessera e un benvenuto da vedere.
    await tx.insert(account).values(
      PERSONE.map((p) => ({
        ...accountDi(p),
        ...(p.tipo === "coproprietario" || p.tipo === "proprietario di un'altra casa" ? { benvenutoVistoIl: null } : {}),
      })),
    );
    await tx.insert(proprieta).values([
      { casaId: ID_TIGLI, personaId: idDi("proprietario"), agenziaId: ID_AGENZIA, dal: "2016-03-01" },
      { casaId: ID_TIGLI, personaId: idDi("coproprietario"), agenziaId: ID_AGENZIA, dal: "2016-03-01" },
      { casaId: ID_SAN_VITALE, personaId: idDi("proprietario di un'altra casa"), agenziaId: ID_AGENZIA, dal: "2020-06-15" },
    ]);
    // L'incarico di Via dei Tigli 14 (sessione 3a, scelta dell'agente P): i dati salvati al banco il primo giorno, il
    // canone consegnato a Marta, firmato da Marta e da Paolo quel giorno.
    await tx.insert(incarico).values({
      id: ID_INCARICO_TIGLI,
      casaId: ID_TIGLI,
      agenziaId: ID_AGENZIA,
      versione: 1,
      termineGiorni: 10,
      parziali: false,
      compensoTrattenuto: true,
      // La regola della storia 1 del pezzo 6: il 5% di canone e spese, IVA compresa (sessione 6a).
      compensoCome: "percentuale-canone-e-spese",
      compensoValore: 500,
      compensoIva: "compresa",
      dovePaga: "agenzia",
      indicataPersonaId: idDi("proprietario"),
      salvatoIl: new Date("2016-03-01T09:30:00Z"),
      salvatoDaLavoroId: idDi("operatore"),
    });
    await tx.insert(firmaDellIncarico).values(
      (["proprietario", "coproprietario"] as const).map((tipo) => ({
        incaricoId: ID_INCARICO_TIGLI,
        agenziaId: ID_AGENZIA,
        perPersonaId: idDi(tipo),
        firmataDaPersonaId: idDi(tipo),
        giorno: "2016-03-01",
        fonte: "banco" as const,
        daLavoroId: idDi("operatore"),
      })),
    );
    await tx.insert(locazione).values([
      { id: ID_LOCAZIONE_FINITA, casaId: ID_TIGLI, agenziaId: ID_AGENZIA, dal: "2019-02-01", al: "2023-12-31" },
      {
        id: ID_LOCAZIONE_IN_CORSO,
        casaId: ID_TIGLI,
        agenziaId: ID_AGENZIA,
        dal: "2024-02-01",
        canone: 118_000,
        oneri: 9_500,
        // Dal contratto (sessione 4a, scelta dell'agente M): il canone di Via dei Tigli 14 scade il 5 del mese.
        giornoDiScadenza: 5,
      },
    ]);
    const inquilini = await tx
      .insert(inquilino)
      .values([
        { locazioneId: ID_LOCAZIONE_FINITA, personaId: idDi("ex inquilino"), agenziaId: ID_AGENZIA, dal: "2019-02-01", al: "2023-12-31" },
        { locazioneId: ID_LOCAZIONE_IN_CORSO, personaId: idDi("inquilino"), agenziaId: ID_AGENZIA, dal: "2024-02-01" },
        { locazioneId: ID_LOCAZIONE_IN_CORSO, personaId: idDi("coinquilino"), agenziaId: ID_AGENZIA, dal: "2025-09-01" },
      ])
      .returning({ id: inquilino.id, dal: inquilino.dal, al: inquilino.al });
    // «Dove si paga» consegnato a Luca e Anna il primo giorno della locazione (sessione 3c, scelta dell'agente P).
    await tx.insert(doveSiPaga).values(
      inquilini
        .filter((x) => x.al === null && x.dal !== null)
        .map((x) => ({ inquilinoId: x.id, incaricoId: ID_INCARICO_TIGLI, agenziaId: ID_AGENZIA, come: "in-agenzia" as const, giorno: x.dal ?? "", daLavoroId: idDi("operatore") })),
    );
    // Le adesioni e le informative di chi ha un account a Via dei Tigli 14 (sessione 3b, scelta dell'agente P): firmate e
    // consegnate al banco il primo giorno del rapporto. Marta e Paolo da proprietari; Luca, Anna e Marco da inquilini.
    const aderenti = [
      ["proprietario", "proprietario", "2016-03-01"],
      ["coproprietario", "proprietario", "2016-03-01"],
      ["inquilino", "inquilino", "2024-02-01"],
      ["coinquilino", "inquilino", "2025-09-01"],
      ["ex inquilino", "inquilino", "2019-02-01"],
    ] as const;
    await tx.insert(adesione).values(
      aderenti.map(([tipo, ruolo, giorno]) => ({
        personaId: idDi(tipo),
        agenziaId: ID_AGENZIA,
        ruolo,
        giorno,
        firmataDaPersonaId: idDi(tipo),
        daLavoroId: idDi("operatore"),
      })),
    );
    await tx.insert(informativa).values(
      aderenti.map(([tipo, , giorno]) => ({ personaId: idDi(tipo), agenziaId: ID_AGENZIA, come: "in-agenzia" as const, giorno, daLavoroId: idDi("operatore") })),
    );
    // I canoni dal primo mese della locazione a dicembre 2026, aperti dal compito vero del lavoro notturno (sessione 4a,
    // scelta dell'agente M): il primo giro nell'ambiente trova solo ciò che è dovuto dopo.
    await canoniDelMese.fai(tx, OGGI);
  });
}
