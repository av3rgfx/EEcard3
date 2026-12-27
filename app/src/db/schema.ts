import { sql } from "drizzle-orm";
import { MOTIVI_DEL_FERMO } from "../accesso/motivi.ts";
import { COME_SI_CALCOLA, IVA_DEL_COMPENSO } from "../lavoro/compenso.ts";
import { RISPOSTE_ALLA_CONTABILE } from "../lavoro/contabile-di-chi-abita.ts";
import { COME_ARRIVA_IL_FOGLIO, COME_ARRIVA_L_INFORMATIVA, CON_CHE_COSA_SI_VERIFICA } from "../lavoro/conto.ts";
import { TIPI_DI_FILE } from "../lavoro/ricevuta.ts";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Descrizione dei dati, scritta una volta (ARCHITECTURE.md, «Verifica operativa»); le parole sono quelle di GLOSSARY.md.
// Le fondamenta hanno solo le radici e i rapporti con le date («Dati e permessi»): ogni pezzo aggiunge le sue tabelle.
// Regola: ogni chiave esterna ha il suo indice, e il controllo diventa rosso se manca (docs/rules/BACKEND.md).
const indice = (tabella: string, colonna: AnyPgColumn) => index(`${tabella}_${colonna.name}_indice`).on(colonna);

// Un file dentro il database (ARCHITECTURE.md, «Decisioni confermate», «File»).
const file = customType<{ data: Buffer }>({ dataType: () => "bytea" });

const id = () => uuid("id").primaryKey().defaultRandom();
const creatoIl = (nome: string) => timestamp(nome, { withTimezone: true }).notNull().defaultNow();
// Un rapporto vale dal giorno «dal» al giorno «al» compresi; «al» vuoto vuol dire che dura ancora.
const dalAl = () => ({ dal: date("dal", { mode: "string" }).notNull(), al: date("al", { mode: "string" }) });
const alDopoDal = (nome: string, t: { dal: AnyPgColumn; al: AnyPgColumn }) =>
  check(nome, sql`${t.al} is null or ${t.al} >= ${t.dal}`);
// Nella casa in preparazione (pezzo 2, sessione 2b) la decorrenza della locazione e l'ingresso di un inquilino possono
// essere «da inserire»: vuoti, e allora anche la fine è vuota. Un rapporto senza «dal» non dà niente a nessuno
// (src/guardiano/tabella.ts), e la casa non ancora attiva la vede solo ƎE.
const dalForseAl = () => ({ dal: date("dal", { mode: "string" }), al: date("al", { mode: "string" }) });
const alDopoDalForse = (nome: string, t: { dal: AnyPgColumn; al: AnyPgColumn }) =>
  check(nome, sql`${t.al} is null or (${t.dal} is not null and ${t.al} >= ${t.dal})`);
// Un rapporto lega una persona e una casa della stessa agenzia (ARCHITECTURE.md, «Esiti della sessione 2b»): ogni
// rapporto porta l'agenzia, e le chiavi esterne la confrontano con quella della casa e della persona. Né un'istruzione
// scritta male né una casa che cambia agenzia possono legare due agenzie.
const agenziaDelRapporto = () => uuid("agenzia_id").notNull();

export const agenzia = pgTable("agenzia", {
  id: id(),
  nome: text("nome").notNull(),
  // L'indirizzo dell'agenzia, per «Dove si paga» quando l'inquilino paga in agenzia (sessione 3c): «Via
  // dell'Indipendenza 21, Bologna». Vuoto, il foglio dice solo «in agenzia».
  indirizzo: text("indirizzo"),
  // Il telefono e gli orari del banco (sessione 4c, scelta dell'agente D del pezzo 4): vuoti finché ƎE non li dà; da quel
  // giorno le pagine della casa li dicono dove dicono «chiama ƎE» e «Dove pagare».
  telefono: text("telefono"),
  orari: text("orari"),
  // In testa alla ricevuta (sessione 5c, scelta I del pezzo 5): vuoti finché ƎE non li dà, e il foglio li segna «da
  // inserire». Una ricevuta già fatta tiene quelli del suo giorno.
  ragioneSociale: text("ragione_sociale"),
  partitaIva: text("partita_iva"),
  sede: text("sede"),
  creataIl: creatoIl("creata_il"),
}, (t) => [check("agenzia_partita_iva_valida", sql`${t.partitaIva} is null or partita_iva_valida(${t.partitaIva})`)]);

export const casa = pgTable(
  "casa",
  {
  id: id(),
  agenziaId: uuid("agenzia_id")
    .notNull()
    .references(() => agenzia.id),
  via: text("via").notNull(),
  civico: text("civico").notNull(),
  interno: text("interno"),
  comune: text("comune").notNull(),
  // Facoltativo (sessione 5c, scelta I del pezzo 5): lo scrive la ricevuta. Non conta per riconoscere la stessa casa.
  cap: text("cap"),
  // L'indirizzo come lo confronta Connetto per non avere due volte la stessa casa (proposta 3 del pezzo 2): senza
  // maiuscole, accenti, segni, «int.» e spazi in più; la via resta intera (funzione chiave_dell_indirizzo, migrazione 0011).
  chiaveDellIndirizzo: text("chiave_dell_indirizzo")
    .notNull()
    .generatedAlwaysAs(sql`chiave_dell_indirizzo(via, civico, interno, comune)`),
  // Il giorno da cui la casa è attiva (PRODUCT.md §10.2, punto 3: incarico firmato da tutti, adesione di un proprietario
  // e dati del canone); vuoto finché non lo è. Finché è vuoto la casa la vede solo ƎE (§10.7, «Casa non ancora attiva»).
  // La scrive attivaSeCompleta (src/lavoro/attivazione.server.ts), con l'ultima cosa che mancava.
  attivaDal: date("attiva_dal", { mode: "string" }),
  // Come il proprietario preferisce ricevere la consegna (PRODUCT.md §10.3, 11/12/2026): una preferenza della casa,
  // fuori dall'incarico, che si segna al banco con i dati dell'incarico (sessione 3a) e si cambia senza firmare di nuovo;
  // vuota finché non si sa, e senza senso quando l'inquilino paga con bonifico al proprietario. Il «Cambia», con lo
  // storico, arriva con la consegna (pezzo 6).
  consegnaPreferita: text("consegna_preferita", { enum: ["agenzia", "bonifico"] }),
  creataIl: creatoIl("creata_il"),
  },
  (t) => [
    indice("casa", t.agenziaId),
    unique("casa_id_agenzia_unica").on(t.id, t.agenziaId),
    uniqueIndex("casa_indirizzo_unico").on(t.agenziaId, t.chiaveDellIndirizzo),
    // Le «Attivazioni da completare» della coda: poche, lette per agenzia.
    index("casa_da_attivare_indice").on(t.agenziaId, t.creataIl).where(sql`${t.attivaDal} is null`),
    check("casa_cap", sql`${t.cap} ~ '^[0-9]{5}$'`),
    check("casa_consegna_preferita", sql`${t.consegnaPreferita} in ('agenzia', 'bonifico')`),
  ],
);

// La persona cliente. Email e cellulare con cui entra stanno nel suo account da cliente (tabella «account»).
export const persona = pgTable(
  "persona",
  {
  id: id(),
  agenziaId: uuid("agenzia_id")
    .notNull()
    .references(() => agenzia.id),
  nome: text("nome").notNull(),
  cognome: text("cognome").notNull(),
  // La forma con cui Connetto scrive il ruolo e i saluti, scelta dalla persona (DESIGN.md, «Testi dell'interfaccia»,
  // «Maschile e femminile»); vuota finché non l'ha detta: i testi restano senza genere (scelta dell'agente E, pezzo 2).
  forma: text("forma", { enum: ["femminile", "maschile"] }),
  creataIl: creatoIl("creata_il"),
  },
  (t) => [
    indice("persona", t.agenziaId),
    unique("persona_id_agenzia_unica").on(t.id, t.agenziaId),
    check("persona_forma", sql`${t.forma} in ('femminile', 'maschile')`),
  ],
);

// La società proprietaria o inquilina di una casa (PRODUCT.md §10.2, 20/12/2026; GLOSSARY.md, «Società»): una radice
// come la casa e la persona, con l'agenzia (ARCHITECTURE.md, «Esiti della sessione 2-bis a»). Non entra in Connetto: per
// lei agisce il suo rappresentante (sessione 2-bis c). La partita IVA si scrive con le sole 11 cifre, con la cifra di
// controllo (funzione partita_iva_valida, migrazione 0013), ed è una sola per agenzia: nessuna società doppia, anche
// con due richieste insieme (scelta dell'agente A del pezzo 2-bis). La sede è via, civico e comune (scelta B).
export const societa = pgTable(
  "societa",
  {
    id: id(),
    agenziaId: uuid("agenzia_id")
      .notNull()
      .references(() => agenzia.id),
    ragioneSociale: text("ragione_sociale").notNull(),
    partitaIva: text("partita_iva").notNull(),
    via: text("via").notNull(),
    civico: text("civico").notNull(),
    comune: text("comune").notNull(),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    indice("societa", t.agenziaId),
    unique("societa_id_agenzia_unica").on(t.id, t.agenziaId),
    uniqueIndex("societa_partita_iva_unica").on(t.agenziaId, t.partitaIva),
    check("societa_partita_iva_valida", sql`partita_iva_valida(${t.partitaIva})`),
  ],
);

// Il rappresentante di una società (PRODUCT.md §10.2 e §10.7, decisioni dell'utente del 20/12/2026; GLOSSARY.md,
// «Rappresentante della società»; ARCHITECTURE.md, «Esiti della sessione 2-bis c»): la persona che agisce per la
// società, dal giorno al giorno compresi, controllata dall'operatore su un documento (scelta dell'agente C del pezzo
// 2-bis): «visura-camerale» o «altro» con una riga, e la data del documento. **Uno alla volta**: periodi della stessa
// società mai sovrapposti (trigger rappresentanti_uno_alla_volta, migrazione 0015) e uno solo senza fine. Persona e
// società della stessa agenzia della riga (scelta K). Una riga non si cancella e cambia solo una volta, quando si chiude
// (trigger rappresentanza_conservata): lo storico resta com'era. «Mai dopo oggi» lo controlla Connetto con il giorno di
// Roma (src/lavoro/rappresentante.server.ts), non il database, che tiene il suo orologio.
export const rappresentante = pgTable(
  "rappresentante",
  {
    id: id(),
    societaId: uuid("societa_id").notNull(),
    personaId: uuid("persona_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    ...dalAl(),
    documento: text("documento", { enum: ["visura-camerale", "altro"] }).notNull(),
    // Con «altro», quale documento, in una riga.
    documentoNota: text("documento_nota"),
    documentoDel: date("documento_del", { mode: "string" }).notNull(),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    alDopoDal("rappresentante_al_dopo_dal", t),
    foreignKey({
      name: "rappresentante_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    foreignKey({
      name: "rappresentante_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    index("rappresentante_societa_id_indice").on(t.societaId, t.agenziaId),
    index("rappresentante_persona_id_indice").on(t.personaId, t.agenziaId),
    uniqueIndex("rappresentante_uno_in_corso").on(t.societaId).where(sql`${t.al} is null`),
    check(
      "rappresentante_documento",
      sql`(${t.documento} = 'visura-camerale' and ${t.documentoNota} is null)
        or (${t.documento} = 'altro' and ${t.documentoNota} is not null and length(btrim(${t.documentoNota})) > 0)`,
    ),
  ],
);

// Chi lavora per l'agenzia, a parte dalle persone cliente. Entra con il suo account di lavoro (tabella «account»,
// tipo «lavoro»), solo con la passkey (sessione 1.4c).
export const accountDiLavoro = pgTable(
  "account_di_lavoro",
  {
  id: id(),
  agenziaId: uuid("agenzia_id")
    .notNull()
    .references(() => agenzia.id),
  nome: text("nome").notNull(),
  cognome: text("cognome").notNull(),
  creatoIl: creatoIl("creato_il"),
  // «Aperti di recente» della ricerca (DESIGN.md, «Ricerca dell'operatore»; scelta dell'agente B del pezzo 2): le ultime
  // 8 persone aperte con questo account, dalla più recente, sul server, così non restano sul computer del banco. Solo
  // gli identificativi: mai il testo scritto, che qui non ha un posto. «Svuota» la lascia vuota. Le case arrivano con
  // la loro scheda (2b). Sta nella riga dell'account: una richiesta sola per leggerla o cambiarla, e non cresce con le
  // case. Vuota finché non si apre nessuno, e dopo «Svuota».
  apertiDiRecente: uuid("aperti_di_recente").array(),
  },
  (t) => [
    indice("account_di_lavoro", t.agenziaId),
    check("account_di_lavoro_aperti_di_recente", sql`cardinality(${t.apertiDiRecente}) <= 8`),
  ],
);

// Un rapporto con la casa è di una persona o di una società, mai di tutte e due e mai di nessuno (pezzo 2-bis;
// ARCHITECTURE.md, «Esiti della sessione 2-bis a»): ciascuna con la sua chiave esterna composta con l'agenzia.
const diUnaPersonaODiUnaSocieta = (nome: string, t: { personaId: AnyPgColumn; societaId: AnyPgColumn }) =>
  check(nome, sql`(${t.personaId} is null) <> (${t.societaId} is null)`);

// Rapporto di proprietà: chi possiede la casa, dal giorno al giorno, con il suo regime fiscale (PRODUCT.md §10.2,
// «regime fiscale di ciascun locatore»; per una persona vuoto finché è «da inserire»). Per una società il regime è
// «società», senza cedolare, scritto da Connetto e fisso (decisione dell'utente del 20/12/2026, proposta 5 del pezzo
// 2-bis): lo garantisce il database, anche contro il vuoto (un confronto con il vuoto non è «falso», e un controllo
// lo lascerebbe passare: per questo coalesce).
export const proprieta = pgTable(
  "proprieta",
  {
    id: id(),
    casaId: uuid("casa_id").notNull(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    agenziaId: agenziaDelRapporto(),
    ...dalAl(),
    regimeFiscale: text("regime_fiscale", { enum: ["cedolare", "ordinario", "societa"] }),
    // L'ordine in cui le persone sono state aggiunte alla casa: la prima è quella che la coda nomina.
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    alDopoDal("proprieta_al_dopo_dal", t),
    diUnaPersonaODiUnaSocieta("proprieta_di_una_persona_o_di_una_societa", t),
    foreignKey({ name: "proprieta_casa_della_stessa_agenzia", columns: [t.casaId, t.agenziaId], foreignColumns: [casa.id, casa.agenziaId] }),
    foreignKey({
      name: "proprieta_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "proprieta_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    index("proprieta_casa_id_indice").on(t.casaId, t.agenziaId),
    index("proprieta_persona_id_indice").on(t.personaId, t.agenziaId),
    index("proprieta_societa_id_indice").on(t.societaId, t.agenziaId),
    // Una persona, o una società, possiede una casa una volta alla volta.
    uniqueIndex("proprieta_una_in_corso").on(t.casaId, t.personaId).where(sql`${t.al} is null`),
    uniqueIndex("proprieta_una_in_corso_della_societa").on(t.casaId, t.societaId).where(sql`${t.al} is null`),
    check(
      "proprieta_regime_fiscale",
      sql`(${t.personaId} is not null and (${t.regimeFiscale} is null or ${t.regimeFiscale} in ('cedolare', 'ordinario')))
        or (${t.societaId} is not null and coalesce(${t.regimeFiscale} = 'societa', false))`,
    ),
  ],
);

// La locazione con i dati del contratto (PRODUCT.md §10.2). All'attivazione si inserisce solo quella in corso (scelta
// dell'agente L del pezzo 2). Importi in centesimi esatti; un dato vuoto è «da inserire». Canone, oneri e giorno qui sono
// quelli di partenza: a casa attiva non si riscrivono più (trigger canone_di_partenza_conservato, migrazione 0023), e una
// correzione aggiunge una riga a «versione_del_canone». Quelli che valgono li dà la funzione canone_in_vigore.
// Le date le controlla il database (scelta G, migrazione 0011): locazioni della stessa casa separate, inquilini dentro.
export const locazione = pgTable(
  "locazione",
  {
    id: id(),
    casaId: uuid("casa_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    // «dal» è la decorrenza; «al» la fine della locazione, vuota finché dura.
    ...dalForseAl(),
    tipoDiContratto: text("tipo_di_contratto", { enum: ["4+4", "3+2", "transitorio", "studenti"] }),
    stipula: date("stipula", { mode: "string" }),
    durataMesi: integer("durata_mesi"),
    canone: integer("canone"),
    oneri: integer("oneri"),
    // «Si paga entro il giorno … del mese», copiato dal contratto (decisione dell'utente del 21/12/2026; sessione 4a).
    // Vuoto è «da inserire»: senza, come senza decorrenza, canone o oneri, la casa non si attiva e nessun mese si apre
    // (funzioni mancano_per_il_mese e casa_pronta, migrazione 0019).
    // Nei mesi più corti vale l'ultimo giorno: 31 vuol dire «entro la fine del mese».
    giornoDiScadenza: integer("giorno_di_scadenza"),
    registro: text("registro", { enum: ["annuale", "intera-durata"] }),
    registrazione: text("registrazione"),
    // La clausola ISTAT: 0 senza clausola, altrimenti la misura in percento (75, 100).
    istat: integer("istat"),
    // Il deposito: 0 senza deposito; presso chi si trova, solo se c'è.
    deposito: integer("deposito"),
    depositoPresso: text("deposito_presso", { enum: ["proprietario", "agenzia"] }),
    // L'eventuale rimborso dell'assicurazione a carico dell'inquilino (§10.4): importo e mese in cui si paga.
    assicurazione: integer("assicurazione"),
    assicurazioneMese: integer("assicurazione_mese"),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    alDopoDalForse("locazione_al_dopo_dal", t),
    foreignKey({ name: "locazione_casa_della_stessa_agenzia", columns: [t.casaId, t.agenziaId], foreignColumns: [casa.id, casa.agenziaId] }),
    unique("locazione_id_agenzia_unica").on(t.id, t.agenziaId),
    index("locazione_casa_id_indice").on(t.casaId, t.agenziaId),
    // Una sola locazione in preparazione, senza decorrenza, per casa.
    uniqueIndex("locazione_una_senza_decorrenza").on(t.casaId).where(sql`${t.dal} is null`),
    check("locazione_tipo_di_contratto", sql`${t.tipoDiContratto} in ('4+4', '3+2', 'transitorio', 'studenti')`),
    check("locazione_importi", sql`${t.canone} > 0 and ${t.oneri} >= 0 and ${t.deposito} >= 0 and ${t.assicurazione} > 0`),
    check("locazione_giorno_di_scadenza", sql`${t.giornoDiScadenza} between 1 and 31`),
    check("locazione_durata", sql`${t.durataMesi} between 1 and 600`),
    check("locazione_registro", sql`${t.registro} in ('annuale', 'intera-durata')`),
    check("locazione_istat", sql`${t.istat} between 0 and 100`),
    // Presso chi sta il deposito e il mese dell'assicurazione si scrivono solo con il loro importo (il deposito, se c'è).
    check(
      "locazione_deposito_presso",
      sql`${t.depositoPresso} is null or (${t.depositoPresso} in ('proprietario', 'agenzia') and ${t.deposito} is not null and ${t.deposito} > 0)`,
    ),
    check(
      "locazione_assicurazione_mese",
      sql`${t.assicurazioneMese} is null or (${t.assicurazioneMese} between 1 and 12 and ${t.assicurazione} is not null)`,
    ),
  ],
);

// Ogni inquilino della locazione ha le sue date, dentro quelle della locazione (le controlla il database). Anche
// l'inquilino è una persona o una società (pezzo 2-bis); una società inquilina non ha regime fiscale.
export const inquilino = pgTable(
  "inquilino",
  {
    id: id(),
    locazioneId: uuid("locazione_id").notNull(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    agenziaId: agenziaDelRapporto(),
    ...dalForseAl(),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    alDopoDalForse("inquilino_al_dopo_dal", t),
    diUnaPersonaODiUnaSocieta("inquilino_di_una_persona_o_di_una_societa", t),
    foreignKey({
      name: "inquilino_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    index("inquilino_societa_id_indice").on(t.societaId, t.agenziaId),
    uniqueIndex("inquilino_una_societa_per_locazione").on(t.locazioneId, t.societaId),
    foreignKey({
      name: "inquilino_locazione_della_stessa_agenzia",
      columns: [t.locazioneId, t.agenziaId],
      foreignColumns: [locazione.id, locazione.agenziaId],
    }),
    foreignKey({
      name: "inquilino_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    index("inquilino_locazione_id_indice").on(t.locazioneId, t.agenziaId),
    index("inquilino_persona_id_indice").on(t.personaId, t.agenziaId),
    uniqueIndex("inquilino_uno_per_locazione").on(t.locazioneId, t.personaId),
  ],
);

// L'incarico di gestione (PRODUCT.md §10.2; GLOSSARY.md; ARCHITECTURE.md, «Esiti della sessione 3a»): una riga per
// versione, numerate per casa dalla prima; quella in vigore è la più alta. I sei dati del design (scelta dell'agente A
// del pezzo 3) sono vuoti finché non si scrivono: «Stampa l'incarico» e «Firmato» li vogliono tutti (funzione
// incarico_completo, migrazione 0016). Prima della prima firma si cambiano liberamente (nessun cliente vede la casa);
// dalla prima firma non cambiano più, e un cambio è una versione nuova da firmare di nuovo (scelta D; trigger
// incarico_bloccato_dalla_prima_firma). Con il bonifico al proprietario il denaro non passa da ƎE: niente termine né
// compenso; il numero del proprietario visibile all'inquilino si sceglie solo lì. La persona indicata (D6) è uno dei
// proprietari, persona o società: riceve le consegne, conferma i bonifici e approva i nuovi canoni.
export const DOVE_PAGA = ["agenzia", "bonifico-ee", "bonifico-proprietario"] as const;
export const incarico = pgTable(
  "incarico",
  {
    id: id(),
    casaId: uuid("casa_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    versione: integer("versione").notNull(),
    // Entro quanti giorni dall'incasso ƎE consegna il canone.
    termineGiorni: integer("termine_giorni"),
    parziali: boolean("parziali"),
    compensoTrattenuto: boolean("compenso_trattenuto"),
    // Come si calcola il compenso trattenuto (sessione 6a; src/lavoro/compenso.ts): percentuale, in centesimi di punto, o
    // cifra fissa al mese, in centesimi; con l'IVA compresa o da aggiungere. Un incarico firmato prima resta senza: la
    // regola arriva con una versione nuova, firmata da tutti (scelta K del pezzo 6).
    compensoCome: text("compenso_come", { enum: COME_SI_CALCOLA }),
    compensoValore: integer("compenso_valore"),
    compensoIva: text("compenso_iva", { enum: IVA_DEL_COMPENSO }),
    dovePaga: text("dove_paga", { enum: DOVE_PAGA }),
    indicataPersonaId: uuid("indicata_persona_id"),
    indicataSocietaId: uuid("indicata_societa_id"),
    numeroVisibile: boolean("numero_visibile"),
    // Quando e da chi i dati sono stati scritti l'ultima volta: il foglio stampato e «Firmato» li confrontano, così una
    // firma non vale mai per dati diversi da quelli del foglio.
    salvatoIl: timestamp("salvato_il", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    salvatoDaLavoroId: uuid("salvato_da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    foreignKey({ name: "incarico_casa_della_stessa_agenzia", columns: [t.casaId, t.agenziaId], foreignColumns: [casa.id, casa.agenziaId] }),
    foreignKey({
      name: "incarico_indicata_persona_della_stessa_agenzia",
      columns: [t.indicataPersonaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "incarico_indicata_societa_della_stessa_agenzia",
      columns: [t.indicataSocietaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    unique("incarico_id_agenzia_unica").on(t.id, t.agenziaId),
    index("incarico_casa_id_indice").on(t.casaId, t.agenziaId),
    uniqueIndex("incarico_versione_unica").on(t.casaId, t.versione),
    index("incarico_indicata_persona_id_indice").on(t.indicataPersonaId, t.agenziaId),
    index("incarico_indicata_societa_id_indice").on(t.indicataSocietaId, t.agenziaId),
    indice("incarico", t.salvatoDaLavoroId),
    check("incarico_versione", sql`${t.versione} >= 1`),
    check("incarico_termine", sql`${t.termineGiorni} between 1 and 60`),
    check("incarico_compenso_come", sql`${t.compensoCome} in ('percentuale-canone', 'percentuale-canone-e-spese', 'fisso')`),
    check("incarico_compenso_iva", sql`${t.compensoIva} in ('compresa', 'da-aggiungere')`),
    check(
      "incarico_regola_del_compenso",
      sql`(${t.compensoTrattenuto} is true or (${t.compensoCome} is null and ${t.compensoValore} is null and ${t.compensoIva} is null))
        and (${t.compensoValore} is null
          or (${t.compensoCome} is not null and ${t.compensoValore} > 0 and (${t.compensoCome} = 'fisso' or ${t.compensoValore} <= 10000)))`,
    ),
    check("incarico_dove_paga", sql`${t.dovePaga} in ('agenzia', 'bonifico-ee', 'bonifico-proprietario')`),
    check("incarico_una_persona_indicata", sql`${t.indicataPersonaId} is null or ${t.indicataSocietaId} is null`),
    check(
      "incarico_bonifico_al_proprietario",
      sql`(${t.dovePaga} = 'bonifico-proprietario' and ${t.termineGiorni} is null and ${t.compensoTrattenuto} is null)
        or (${t.dovePaga} is distinct from 'bonifico-proprietario' and ${t.numeroVisibile} is null)`,
    ),
  ],
);

// Le firme dell'incarico (PRODUCT.md §10.2 e §12, 21/12/2026; scelte dell'agente C e M del pezzo 3): una per proprietario
// e per versione, persona o società («per»), con chi ha firmato il foglio («firmata da»), il giorno scritto sul foglio
// (mai dopo oggi, lo controlla Connetto con il giorno di Roma) e la fonte: al banco, o il foglio firmato a casa e
// riportato, con chi l'ha portato se lo si sa. Chi firma per un altro proprietario ha la sua delega scritta, con la
// data; per una società firma il suo rappresentante di quel giorno, con la riga della rappresentanza. Il database
// controlla tutto alla scrittura (trigger firma_valida, migrazione 0016) e non lascia cambiare né cancellare una firma.
// Due «Firmato» insieme per lo stesso proprietario danno una firma sola (indici unici).
export const firmaDellIncarico = pgTable(
  "firma_dell_incarico",
  {
    id: id(),
    incaricoId: uuid("incarico_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    perPersonaId: uuid("per_persona_id"),
    perSocietaId: uuid("per_societa_id"),
    firmataDaPersonaId: uuid("firmata_da_persona_id").notNull(),
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    delegaDel: date("delega_del", { mode: "string" }),
    giorno: date("giorno", { mode: "string" }).notNull(),
    fonte: text("fonte", { enum: ["banco", "foglio-riportato"] }).notNull(),
    portatoDa: text("portato_da"),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    foreignKey({
      name: "firma_incarico_della_stessa_agenzia",
      columns: [t.incaricoId, t.agenziaId],
      foreignColumns: [incarico.id, incarico.agenziaId],
    }),
    foreignKey({
      name: "firma_per_persona_della_stessa_agenzia",
      columns: [t.perPersonaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "firma_per_societa_della_stessa_agenzia",
      columns: [t.perSocietaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    foreignKey({
      name: "firma_firmata_da_persona_della_stessa_agenzia",
      columns: [t.firmataDaPersonaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    index("firma_dell_incarico_incarico_id_indice").on(t.incaricoId, t.agenziaId),
    uniqueIndex("firma_una_per_proprietario").on(t.incaricoId, t.perPersonaId),
    uniqueIndex("firma_una_per_societa").on(t.incaricoId, t.perSocietaId),
    index("firma_dell_incarico_per_persona_id_indice").on(t.perPersonaId, t.agenziaId),
    index("firma_dell_incarico_per_societa_id_indice").on(t.perSocietaId, t.agenziaId),
    index("firma_dell_incarico_firmata_da_persona_id_indice").on(t.firmataDaPersonaId, t.agenziaId),
    indice("firma_dell_incarico", t.rappresentanteId),
    indice("firma_dell_incarico", t.daLavoroId),
    diUnaPersonaODiUnaSocieta("firma_per_una_persona_o_per_una_societa", { personaId: t.perPersonaId, societaId: t.perSocietaId }),
    check("firma_fonte", sql`${t.fonte} in ('banco', 'foglio-riportato')`),
    check("firma_portato_da", sql`${t.portatoDa} is null or (${t.fonte} = 'foglio-riportato' and length(btrim(${t.portatoDa})) > 0)`),
    // Per sé, per delega di un altro proprietario (con la data della delega) o per la società (con il suo rappresentante).
    check(
      "firma_per_chi",
      sql`(${t.perPersonaId} = ${t.firmataDaPersonaId} and ${t.delegaDel} is null and ${t.rappresentanteId} is null)
        or (${t.perPersonaId} <> ${t.firmataDaPersonaId} and ${t.delegaDel} is not null and ${t.rappresentanteId} is null)
        or (${t.perSocietaId} is not null and ${t.rappresentanteId} is not null and ${t.delegaDel} is null)`,
    ),
    check("firma_delega_prima_della_firma", sql`${t.delegaDel} is null or ${t.delegaDel} <= ${t.giorno}`),
  ],
);

// L'adesione al servizio (PRODUCT.md §10.2, punto 3, e §12, 21/12/2026; scelte dell'agente B e F del pezzo 3;
// ARCHITECTURE.md, «Esiti della sessione 3b»): **una per persona, o per società, e per ruolo**, con il giorno scritto sul
// foglio firmato. Vale per tutte le case dove ha quel ruolo: chi ha già aderito come proprietaria non firma di nuovo per
// una casa nuova. Per una società firma il suo rappresentante di quel giorno, con la riga della rappresentanza;
// l'adesione resta della società anche quando il rappresentante cambia. Prezzo e periodo sono da definire (§11): qui non
// ci sono. Il database controlla ruolo e rappresentante alla scrittura (trigger adesione_valida, migrazione 0017) e non
// la lascia cambiare né cancellare; due «Firmato» insieme danno un'adesione sola (indici unici).
export const RUOLI_DELL_ADESIONE = ["proprietario", "inquilino"] as const;
export const adesione = pgTable(
  "adesione",
  {
    id: id(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    agenziaId: agenziaDelRapporto(),
    ruolo: text("ruolo", { enum: RUOLI_DELL_ADESIONE }).notNull(),
    giorno: date("giorno", { mode: "string" }).notNull(),
    firmataDaPersonaId: uuid("firmata_da_persona_id").notNull(),
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    diUnaPersonaODiUnaSocieta("adesione_di_una_persona_o_di_una_societa", t),
    foreignKey({
      name: "adesione_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "adesione_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    foreignKey({
      name: "adesione_firmata_da_persona_della_stessa_agenzia",
      columns: [t.firmataDaPersonaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    index("adesione_persona_id_indice").on(t.personaId, t.agenziaId),
    index("adesione_societa_id_indice").on(t.societaId, t.agenziaId),
    index("adesione_firmata_da_persona_id_indice").on(t.firmataDaPersonaId, t.agenziaId),
    indice("adesione", t.rappresentanteId),
    indice("adesione", t.daLavoroId),
    uniqueIndex("adesione_una_per_persona_e_ruolo").on(t.personaId, t.ruolo),
    uniqueIndex("adesione_una_per_societa_e_ruolo").on(t.societaId, t.ruolo),
    check("adesione_ruolo", sql`${t.ruolo} in ('proprietario', 'inquilino')`),
    // La persona firma per sé; per la società firma il suo rappresentante, con la riga della rappresentanza.
    check(
      "adesione_chi_firma",
      sql`(${t.personaId} = ${t.firmataDaPersonaId} and ${t.rappresentanteId} is null)
        or (${t.societaId} is not null and ${t.rappresentanteId} is not null)`,
    ),
  ],
);

// La tessera digitale (PRODUCT.md §10.2, «Tessera», e §12, 21/12/2026; scelta dell'agente H del pezzo 4; ARCHITECTURE.md,
// «Esiti della sessione 4b»): **una per adesione**, nata con lei nella stessa istruzione (trigger adesione_con_la_tessera,
// migrazione 0020), quindi da ogni strada e anche nei dati di prova; per le adesioni già firmate l'ha creata la
// migrazione. Porta solo il codice, «EE-1234-56» con cifre casuali: di chi è, il ruolo e «da» stanno nell'adesione, che
// non cambia. Per questo la tessera di una società resta la stessa quando cambia il rappresentante. Il codice è unico fra
// tutte le agenzie, e non torna mai libero: la riga non cambia e non si cancella (trigger tessera_conservata). Il codice
// non apre niente: serve all'operatore per trovare la persona o la società.
export const tessera = pgTable(
  "tessera",
  {
    id: id(),
    adesioneId: uuid("adesione_id")
      .notNull()
      .references(() => adesione.id),
    codice: text("codice").notNull(),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    uniqueIndex("tessera_una_per_adesione").on(t.adesioneId),
    uniqueIndex("tessera_codice_unico").on(t.codice),
    check("tessera_codice_forma", sql`${t.codice} ~ '^EE-[0-9]{4}-[0-9]{2}$'`),
  ],
);

// L'informativa sul trattamento dei dati consegnata al banco (PRODUCT.md §10.2; scelta dell'agente G del pezzo 3): una
// volta per persona, con il giorno; il testo aspetta il parere sulla privacy. Non cambia e non si cancella.
export const informativa = pgTable(
  "informativa",
  {
    id: id(),
    personaId: uuid("persona_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    giorno: date("giorno", { mode: "string" }).notNull(),
    // In agenzia, oppure in un altro modo (sessione 7d): chi abita può non venire mai.
    come: text("come", { enum: COME_ARRIVA_L_INFORMATIVA }).notNull(),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    check("informativa_come", sql`${t.come} in ('in-agenzia', 'raccomandata', 'a-mano', 'email')`),
    foreignKey({
      name: "informativa_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    uniqueIndex("informativa_una_per_persona").on(t.personaId, t.agenziaId),
    indice("informativa", t.daLavoroId),
  ],
);

// Il conto su cui si fa un bonifico (sessione 7d; PRODUCT.md §12, 26/12/2026): della persona o della società che riceve i soldi, o
// di ƎE (persona e società vuote), uno per tutte le case. Vale quello con il numero più alto; quelli di prima restano, ognuno con
// il giorno, chi l'ha scritto e la base della verifica: per una persona o una società, con che cosa l'operatore ha controllato
// nome e IBAN e chi aveva davanti; per ƎE, la verifica scritta da chi mantiene Connetto. Il database controlla le cifre dell'IBAN
// (iban_valido) e che davanti ci fosse chi rappresentava la società (trigger conto_bancario_valido, migrazione 0035); una riga
// non cambia e non si cancella. Quale conto valga per una casa lo dice conto_della_casa.
export const contoBancario = pgTable(
  "conto_bancario",
  {
    id: id(),
    agenziaId: uuid("agenzia_id")
      .notNull()
      .references(() => agenzia.id),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    numero: integer("numero").notNull(),
    // Com'è in banca: chi fa il bonifico deve scriverlo uguale.
    intestatario: text("intestatario").notNull(),
    iban: text("iban").notNull(),
    giorno: date("giorno", { mode: "string" }).notNull(),
    verificatoCon: text("verificato_con", { enum: CON_CHE_COSA_SI_VERIFICA }),
    davantiPersonaId: uuid("davanti_persona_id"),
    daLavoroId: uuid("da_lavoro_id").references(() => accountDiLavoro.id),
    // Solo per quello di ƎE.
    verifica: text("verifica"),
    scrittoDa: text("scritto_da"),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    unique("conto_bancario_id_agenzia_unica").on(t.id, t.agenziaId),
    foreignKey({
      name: "conto_bancario_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "conto_bancario_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    foreignKey({
      name: "conto_bancario_davanti_della_stessa_agenzia",
      columns: [t.davantiPersonaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    // Un cambio per volta, per ognuno; gli stessi indici servono alle chiavi esterne e a trovare il conto in vigore.
    uniqueIndex("conto_bancario_uno_per_volta").on(t.agenziaId, t.personaId, t.numero),
    uniqueIndex("conto_bancario_uno_per_volta_della_societa").on(t.agenziaId, t.societaId, t.numero),
    uniqueIndex("conto_bancario_uno_per_volta_di_ee").on(t.agenziaId, t.numero).where(sql`${t.personaId} is null and ${t.societaId} is null`),
    index("conto_bancario_davanti_persona_id_indice").on(t.davantiPersonaId, t.agenziaId),
    indice("conto_bancario", t.daLavoroId),
    check("conto_bancario_iban", sql`iban_valido(${t.iban})`),
    check("conto_bancario_intestatario", sql`length(btrim(${t.intestatario})) between 2 and 100 and ${t.numero} > 0`),
    check(
      "conto_bancario_verificato",
      sql`case when num_nonnulls(${t.personaId}, ${t.societaId}) = 1
          then coalesce(${t.verificatoCon}, '') in ('foglio-della-banca', 'app-della-banca') and ${t.davantiPersonaId} is not null and ${t.daLavoroId} is not null
            and ${t.davantiPersonaId} = coalesce(${t.personaId}, ${t.davantiPersonaId}) and num_nonnulls(${t.verifica}, ${t.scrittoDa}) = 0
          else num_nonnulls(${t.personaId}, ${t.societaId}, ${t.verificatoCon}, ${t.davantiPersonaId}, ${t.daLavoroId}) = 0
            and length(btrim(coalesce(${t.verifica}, ''))) > 0 and length(btrim(coalesce(${t.scrittoDa}, ''))) > 0 end`,
    ),
  ],
);

// «Dove si paga» consegnato all'inquilino al banco (PRODUCT.md §10.2, punto 2; proposta 3 e scelta B del pezzo 3;
// sessione 3c): la comunicazione scritta, da ƎE per conto della proprietà, di dove si paga il canone, presa dalla
// versione dell'incarico in vigore, firmata da tutti i proprietari. Una per inquilino, versione e conto: con un incarico
// nuovo (pezzo 17-bis), o con un conto nuovo (sessione 7d), si consegna di nuovo. Il database controlla la versione, le firme e
// il conto alla scrittura (trigger dove_si_paga_valido, migrazioni 0018 e 0035) e non la lascia cambiare né cancellare.
export const doveSiPaga = pgTable(
  "dove_si_paga",
  {
    id: id(),
    inquilinoId: uuid("inquilino_id")
      .notNull()
      .references(() => inquilino.id),
    incaricoId: uuid("incarico_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    // Il conto scritto sul foglio. Vuoto se si paga in agenzia, o se il conto non era in Connetto e si è scritto a mano.
    contoId: uuid("conto_id"),
    // In agenzia, oppure in un altro modo: con raccomandata o a mano fuori dall'agenzia. Mai per email o SMS.
    come: text("come", { enum: COME_ARRIVA_IL_FOGLIO }).notNull(),
    giorno: date("giorno", { mode: "string" }).notNull(),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    foreignKey({
      name: "dove_si_paga_incarico_della_stessa_agenzia",
      columns: [t.incaricoId, t.agenziaId],
      foreignColumns: [incarico.id, incarico.agenziaId],
    }),
    foreignKey({
      name: "dove_si_paga_conto_della_stessa_agenzia",
      columns: [t.contoId, t.agenziaId],
      foreignColumns: [contoBancario.id, contoBancario.agenziaId],
    }),
    check("dove_si_paga_come", sql`${t.come} in ('in-agenzia', 'raccomandata', 'a-mano')`),
    uniqueIndex("dove_si_paga_uno_per_conto").on(t.inquilinoId, t.incaricoId, t.contoId),
    uniqueIndex("dove_si_paga_uno_senza_conto").on(t.inquilinoId, t.incaricoId).where(sql`${t.contoId} is null`),
    index("dove_si_paga_conto_id_indice").on(t.contoId, t.agenziaId),
    index("dove_si_paga_incarico_id_indice").on(t.incaricoId, t.agenziaId),
    indice("dove_si_paga", t.daLavoroId),
  ],
);

// --- Il mese e la notte (pezzo 4, sessione 4a; ARCHITECTURE.md, «Esiti della sessione 4a»; scelte dell'agente A, K e L del
// ticket .scratch/benvenuto-tessera-casa/01-revisione-benvenuto-tessera-casa.md).

// Il canone del mese (GLOSSARY.md): uno per locazione e per mese, con la scadenza presa dal giorno della locazione. Lo apre
// il lavoro notturno il primo giorno del mese; l'indice unico impedisce il doppione anche se due giri scrivessero insieme.
// «mese» è il primo giorno del mese. Non cambia e non si cancella (trigger canone_del_mese_conservata, migrazione 0019).
// Un mese «da prima di Connetto» (sessione 5e) lo aggiunge l'operatore: è uno di quelli che il lavoro notturno non apre, perché
// scadeva quando la casa non era ancora attiva (trigger mese_da_prima_valido, migrazione 0026).
export const canoneDelMese = pgTable(
  "canone_del_mese",
  {
    id: id(),
    locazioneId: uuid("locazione_id")
      .notNull()
      .references(() => locazione.id),
    mese: date("mese", { mode: "string" }).notNull(),
    scadenza: date("scadenza", { mode: "string" }).notNull(),
    // Il giorno, a Roma, in cui ƎE l'ha aggiunto; vuoto per i mesi che apre Connetto. Chi l'ha aggiunto sta nel fatto.
    aggiuntoIl: date("aggiunto_il", { mode: "string" }),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    uniqueIndex("canone_del_mese_uno_per_locazione_e_mese").on(t.locazioneId, t.mese),
    // Tutti i canoni di un mese, per il conteggio delle misure.
    index("canone_del_mese_mese_indice").on(t.mese),
    check("canone_del_mese_primo_giorno", sql`extract(day from ${t.mese}) = 1`),
    check("canone_del_mese_scadenza_nel_mese", sql`${t.scadenza} >= ${t.mese} and ${t.scadenza} < ${t.mese} + interval '1 month'`),
  ],
);

// Le righe del canone del mese: canone e oneri separati, in centesimi. Ciascuna voce una volta sola; una voce a zero non ha
// riga. Le somme una tantum (registro, assicurazione) saranno voci in più, con il pezzo che le costruisce.
export const rigaDelCanone = pgTable(
  "riga_del_canone",
  {
    id: id(),
    canoneDelMeseId: uuid("canone_del_mese_id")
      .notNull()
      .references(() => canoneDelMese.id),
    voce: text("voce", { enum: ["canone", "oneri"] }).notNull(),
    importo: integer("importo").notNull(),
  },
  (t) => [
    uniqueIndex("riga_del_canone_una_per_voce").on(t.canoneDelMeseId, t.voce),
    check("riga_del_canone_voce", sql`${t.voce} in ('canone', 'oneri')`),
    check("riga_del_canone_importo", sql`${t.importo} > 0`),
  ],
);

// --- Il canone corretto (pezzo 5, sessione 5a; PRODUCT.md §10.3, «Canone scritto male»; ARCHITECTURE.md, «Esiti della
// sessione 5a»).

// Una correzione di canone, oneri o giorno, copiati male dal contratto: la versione nuova intera, con chi, quando e il
// motivo, che leggono solo gli operatori. La versione 1 sono i dati della locazione; da 2 in poi stanno qui e non cambiano
// (trigger versione_del_canone_conservata). L'indice unico lascia una sola fra due correzioni della stessa versione.
export const versioneDelCanone = pgTable(
  "versione_del_canone",
  {
    id: id(),
    locazioneId: uuid("locazione_id")
      .notNull()
      .references(() => locazione.id),
    versione: integer("versione").notNull(),
    canone: integer("canone").notNull(),
    oneri: integer("oneri").notNull(),
    giornoDiScadenza: integer("giorno_di_scadenza").notNull(),
    motivo: text("motivo").notNull(),
    // Il giorno della correzione, a Roma: lo leggono anche i clienti.
    giorno: date("giorno", { mode: "string" }).notNull(),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [
    uniqueIndex("versione_del_canone_una_per_numero").on(t.locazioneId, t.versione),
    indice("versione_del_canone", t.daLavoroId),
    check("versione_del_canone_numero", sql`${t.versione} >= 2`),
    check("versione_del_canone_importi", sql`${t.canone} > 0 and ${t.oneri} >= 0`),
    check("versione_del_canone_giorno_di_scadenza", sql`${t.giornoDiScadenza} between 1 and 31`),
    check("versione_del_canone_motivo", sql`length(btrim(${t.motivo})) between 1 and 200`),
  ],
);

// Quale versione vale per un mese già aperto: canone, oneri e scadenza si ricavano dalla versione, e il mese di partenza
// resta com'era. Vale l'ultima. Un mese pagato non prende righe: il posto dove dirlo, con le parti dell'incasso della
// sessione 5b, è il trigger mese_corretto_valido. La storia intera di un mese la dà la funzione versioni_del_mese.
export const meseCorretto = pgTable(
  "mese_corretto",
  {
    id: id(),
    canoneDelMeseId: uuid("canone_del_mese_id")
      .notNull()
      .references(() => canoneDelMese.id),
    versioneId: uuid("versione_id")
      .notNull()
      .references(() => versioneDelCanone.id),
  },
  (t) => [uniqueIndex("mese_corretto_una_volta").on(t.canoneDelMeseId, t.versioneId), indice("mese_corretto", t.versioneId)],
);

// --- L'incasso al banco (pezzo 5, sessione 5b; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione 5b»; scelte
// dell'agente A–G del ticket .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md).

// Un incasso: quanto è arrivato, quando, da chi e chi l'ha registrato. Il suo id è il numero del modulo, che nasce quando la
// pagina si apre: la chiave primaria lo accetta una volta sola, ed è la prima difesa contro il doppio pagamento. Chi paga è
// una persona o una società inquilina. Non cambia e non si cancella (trigger incasso_conservata); alla conferma le sue parti
// fanno il totale al centesimo e la sua ricevuta c'è (trigger incasso_completo, migrazione 0024). Dalla sessione 6b si scrive
// una volta sola, e poi non cambia più, con quale consegna è andato a chi possiede: vuoto vuol dire «da consegnare».
// Un bonifico sul conto di ƎE (sessione 7b) è un incasso come gli altri, con due differenze: «giorno» è quello che scrive la
// banca, e la ricevuta prende il numero dell'anno in cui si registra.
export const MEZZI_DELL_INCASSO = ["contanti", "bonifico"] as const;
export const incasso = pgTable(
  "incasso",
  {
    // Senza valore di partenza: lo porta il modulo.
    id: uuid("id").primaryKey(),
    locazioneId: uuid("locazione_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    // Il giorno in cui è arrivato, a Roma: dà l'anno del numero e il conto dei contanti. Con una ricevuta di carta è quello
    // scritto sul foglio, e «registrato_il» dice quando si è segnato.
    giorno: date("giorno", { mode: "string" }).notNull(),
    importo: integer("importo").notNull(),
    mezzo: text("mezzo", { enum: MEZZI_DELL_INCASSO }).notNull(),
    fonte: text("fonte", { enum: ["banco", "piano-carta"] }).notNull(),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    registratoIl: creatoIl("registrato_il"),
    consegnaId: uuid("consegna_id").references((): AnyPgColumn => consegna.id),
    // Chi ha registrato un bonifico aveva davanti altri soldi già scritti che potevano essere gli stessi, e ha risposto «Sono
    // altri soldi» (sessione 7b, scelta C). Chi e quando sono quelli dell'incasso.
    altriSoldi: boolean("altri_soldi").notNull().default(false),
  },
  (t) => [
    diUnaPersonaODiUnaSocieta("incasso_di_una_persona_o_di_una_societa", t),
    foreignKey({
      name: "incasso_locazione_della_stessa_agenzia",
      columns: [t.locazioneId, t.agenziaId],
      foreignColumns: [locazione.id, locazione.agenziaId],
    }),
    foreignKey({
      name: "incasso_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "incasso_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    // I contanti di chi paga in un giorno si leggono dagli stessi indici.
    index("incasso_persona_id_indice").on(t.personaId, t.agenziaId, t.giorno),
    index("incasso_societa_id_indice").on(t.societaId, t.agenziaId, t.giorno),
    index("incasso_locazione_id_indice").on(t.locazioneId, t.agenziaId),
    indice("incasso", t.daLavoroId),
    indice("incasso", t.consegnaId),
    // Le «Consegne da fare» della coda: pochi, letti per agenzia.
    index("incasso_da_consegnare_indice").on(t.agenziaId, t.locazioneId).where(sql`${t.consegnaId} is null`),
    check("incasso_importo", sql`${t.importo} > 0`),
    check("incasso_mezzo", sql`${t.mezzo} in ('contanti', 'bonifico')`),
    check("incasso_fonte", sql`${t.fonte} in ('banco', 'piano-carta')`),
    check("incasso_altri_soldi", sql`${t.mezzo} = 'bonifico' or not ${t.altriSoldi}`),
  ],
);

// --- I soldi arrivati a chi possiede (pezzo 7, sessione 7a; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione 7a»).

// Un arrivo: soldi del canone andati direttamente sul conto di chi possiede. Il nome è solo del codice e dei documenti. Non è un
// incasso di ƎE: niente ricevuta, numero, consegna o contanti del giorno. L'id è il numero del modulo, come per l'incasso. «A
// chi» sono arrivati si scrive sempre: la persona indicata nell'incarico o la società, con chi la rappresentava quel giorno.
// «fonte»: dalla piattaforma l'ha confermato chi li ha ricevuti; se no l'ha detto a ƎE, a voce o per email, e l'ha scritto
// «da_lavoro_id». Non cambia e non si cancella; le sue parti fanno il totale (trigger arrivo_completo, migrazione 0033).
// «base»: su che cosa si è basato chi lavora in agenzia (sessione 7f; PRODUCT.md §7, regola 13): «detto», gliel'ha detto chi ha
// ricevuto i soldi, o chi rappresenta la società, e «fonte» dice come; «estratto-conto», ha visto l'estratto del conto che riceve, e il
// giorno dell'accredito è obbligatorio. Vuota se ha confermato chi li ha ricevuti, e negli arrivi scritti prima della 7f: che ogni
// arrivo nuovo scritto da ƎE ce l'abbia lo vuole il trigger arrivo_valido (0037). La contabile di chi paga non è una base.
export const FONTI_DELL_ARRIVO = ["piattaforma", "banco", "telefono", "email", "estratto-conto"] as const;
export const BASI_DELLA_VERIFICA = ["detto", "estratto-conto"] as const;
export const arrivo = pgTable(
  "arrivo",
  {
    // Senza valore di partenza: lo porta il modulo.
    id: uuid("id").primaryKey(),
    locazioneId: uuid("locazione_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    importo: integer("importo").notNull(),
    fonte: text("fonte", { enum: FONTI_DELL_ARRIVO }).notNull(),
    daLavoroId: uuid("da_lavoro_id").references(() => accountDiLavoro.id),
    base: text("base", { enum: BASI_DELLA_VERIFICA }),
    // Il giorno che scrive la banca, non quello in cui l'arrivo è stato scritto qui (registrato_il).
    accreditatoIl: date("accreditato_il", { mode: "string" }),
    // Chi l'ha scritto ha risposto «Sono altri soldi» (sessione 7e), come per il bonifico su ƎE.
    altriSoldi: boolean("altri_soldi").notNull().default(false),
    registratoIl: creatoIl("registrato_il"),
  },
  (t) => [
    diUnaPersonaODiUnaSocieta("arrivo_a_una_persona_o_a_una_societa", t),
    foreignKey({
      name: "arrivo_locazione_della_stessa_agenzia",
      columns: [t.locazioneId, t.agenziaId],
      foreignColumns: [locazione.id, locazione.agenziaId],
    }),
    foreignKey({
      name: "arrivo_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "arrivo_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    index("arrivo_locazione_id_indice").on(t.locazioneId, t.agenziaId),
    index("arrivo_persona_id_indice").on(t.personaId, t.agenziaId),
    index("arrivo_societa_id_indice").on(t.societaId, t.agenziaId),
    indice("arrivo", t.rappresentanteId),
    indice("arrivo", t.daLavoroId),
    check("arrivo_importo", sql`${t.importo} > 0`),
    check("arrivo_fonte", sql`${t.fonte} in ('piattaforma', 'banco', 'telefono', 'email', 'estratto-conto')`),
    check("arrivo_chi_lo_scrive", sql`(${t.daLavoroId} is null) = (${t.fonte} = 'piattaforma')`),
    check("arrivo_base", sql`${t.base} in ('detto', 'estratto-conto')`),
    // Ogni base con i suoi campi, e mai con quelli dell'altra.
    check(
      "arrivo_base_con_i_suoi_campi",
      sql`case ${t.base}
        when 'detto' then ${t.fonte} in ('banco', 'telefono', 'email')
        when 'estratto-conto' then ${t.fonte} = 'estratto-conto' and ${t.accreditatoIl} is not null
        else ${t.fonte} <> 'estratto-conto' and ${t.accreditatoIl} is null end`,
    ),
    // Chi l'ha detto per la società. Con l'estratto conto non l'ha detto nessuno, e vale anche se oggi nessuno la rappresenta.
    check("arrivo_chi_rappresenta_la_societa", sql`(${t.rappresentanteId} is null) = (${t.societaId} is null or ${t.base} is not distinct from 'estratto-conto')`),
  ],
);

// Quanto di un incasso, o di un arrivo, va a un mese. «Pagato», «pagato in parte» e «da pagare» si ricavano sempre da qui e dal
// dovuto (funzione conto_del_mese), mai scritti a mano e mai rifatti da una pagina. Le parti di un mese non superano il dovuto,
// che si legge da versioni_del_mese: è la terza difesa (trigger parte_dell_incasso_valida), una sola per i due modi di pagare.
// «mancava»: quanto mancava a quel mese un momento prima, cioè la cifra che chi conferma aveva davanti. Per un arrivo c'è
// sempre, e il database la controlla: si conferma solo la cifra che si è vista. Per un incasso è facoltativa.
export const parteDellIncasso = pgTable(
  "parte_dell_incasso",
  {
    id: id(),
    incassoId: uuid("incasso_id").references(() => incasso.id),
    arrivoId: uuid("arrivo_id").references(() => arrivo.id),
    canoneDelMeseId: uuid("canone_del_mese_id")
      .notNull()
      .references(() => canoneDelMese.id),
    importo: integer("importo").notNull(),
    mancava: integer("mancava"),
  },
  (t) => [
    uniqueIndex("parte_dell_incasso_una_per_mese").on(t.incassoId, t.canoneDelMeseId),
    uniqueIndex("parte_dell_arrivo_una_per_mese").on(t.arrivoId, t.canoneDelMeseId),
    indice("parte_dell_incasso", t.canoneDelMeseId),
    check("parte_dell_incasso_importo", sql`${t.importo} > 0`),
    check("parte_di_un_incasso_o_di_un_arrivo", sql`(${t.incassoId} is null) <> (${t.arrivoId} is null)`),
    check("parte_dell_arrivo_con_la_cifra_vista", sql`${t.arrivoId} is null or ${t.mancava} is not null`),
  ],
);

// L'ultimo numero dato, per agenzia e per anno: la riga resta bloccata fino alla fine della transazione dell'incasso, così
// se qualcosa fallisce torna indietro anche il numero. Una sequenza del database ne salterebbe uno a ogni errore. Le ricevute
// della consegna hanno una serie loro (sessione 6c; DESIGN.md, «Numeri»): incassi e consegne non si aspettano a vicenda.
export const SERIE_DELLE_RICEVUTE = ["canone", "consegna"] as const;
export const serieDelleRicevute = pgTable(
  "serie_delle_ricevute",
  {
    id: id(),
    agenziaId: uuid("agenzia_id")
      .notNull()
      .references(() => agenzia.id),
    di: text("di", { enum: SERIE_DELLE_RICEVUTE }).notNull().default("canone"),
    anno: integer("anno").notNull(),
    ultimo: integer("ultimo").notNull(),
  },
  (t) => [
    uniqueIndex("serie_delle_ricevute_una_per_anno").on(t.agenziaId, t.di, t.anno),
    check("serie_delle_ricevute_di", sql`${t.di} in ('canone', 'consegna')`),
    check("serie_delle_ricevute_ultimo", sql`${t.ultimo} >= 1`),
  ],
);

// La ricevuta numerata di un incasso o di una consegna (sessione 6c), «n. 1/2027», ognuna nella sua serie. Agenzia, anno e numero li scrive il database (trigger ricevuta_numerata),
// chiunque la inserisca. Il foglio e il PDF stanno in fileDellaRicevuta, nella stessa transazione. Non cambia e non si
// cancella.
// Una ricevuta di carta (sessione 5e) ha il numero del foglio, «di carta n. 12», e non prende quello di Connetto. Lo stesso
// foglio non si segna due volte: numero e, se c'è, blocchetto, nell'anno scritto sul foglio. Come ƎE numera il blocchetto non
// si sa ancora: così passano un numero che riparte ogni anno e uno che riparte a ogni blocchetto (ARCHITECTURE.md, «Esiti
// della sessione 5e»). Una consegna non ha ricevute di carta. Quelle registrate prima della 6c restano senza ricevuta: le
// regole del database valgono per ciò che si scrive da allora (ARCHITECTURE.md, «Esiti della sessione 6c»).
export const ricevuta = pgTable(
  "ricevuta",
  {
    id: id(),
    incassoId: uuid("incasso_id").references(() => incasso.id),
    consegnaId: uuid("consegna_id").references((): AnyPgColumn => consegna.id),
    agenziaId: uuid("agenzia_id")
      .notNull()
      .references(() => agenzia.id),
    anno: integer("anno").notNull(),
    numero: integer("numero"),
    carta: integer("carta"),
    // Quale blocchetto, quando serve dirlo: «A», «3».
    blocchetto: text("blocchetto"),
    // Di una consegna con bonifico (sessione 6e): le cifre e i nomi con cui è nata (DatiDellaConsegna). Quando chi riceve la
    // conferma il PDF si rifà da qui, e dice le stesse cose anche se intanto un nome o un indirizzo è cambiato.
    dati: jsonb("dati"),
  },
  (t) => [
    uniqueIndex("ricevuta_una_per_incasso").on(t.incassoId),
    uniqueIndex("ricevuta_una_per_consegna").on(t.consegnaId),
    index("ricevuta_agenzia_id_indice").on(t.agenziaId),
    // Lo stesso numero può esserci una volta per serie.
    uniqueIndex("ricevuta_numero_unico").on(t.agenziaId, t.anno, t.numero).where(sql`${t.incassoId} is not null`),
    uniqueIndex("ricevuta_della_consegna_numero_unico").on(t.agenziaId, t.anno, t.numero).where(sql`${t.consegnaId} is not null`),
    // Senza blocchetto due fogli con lo stesso numero sono lo stesso: la migrazione 0026 aggiunge «nulls not distinct», che
    // drizzle-kit non sa scrivere.
    uniqueIndex("ricevuta_di_carta_unica").on(t.agenziaId, t.anno, t.carta, t.blocchetto).where(sql`${t.carta} is not null`),
    check("ricevuta_di_un_incasso_o_di_una_consegna", sql`(${t.incassoId} is null) <> (${t.consegnaId} is null)`),
    check("ricevuta_numero", sql`${t.numero} >= 1`),
    check("ricevuta_carta", sql`${t.carta} >= 1`),
    check("ricevuta_blocchetto", sql`${t.blocchetto} is null or (${t.blocchetto} ~ '^[0-9A-Z]{1,10}$' and ${t.carta} is not null)`),
    check("ricevuta_un_numero_solo", sql`(${t.numero} is null) <> (${t.carta} is null)`),
    check("ricevuta_dati", sql`${t.dati} is null or ${t.consegnaId} is not null`),
  ],
);

// I due file di una ricevuta (pezzo 5, sessione 5c; ARCHITECTURE.md, «Esiti della sessione 5c»): il foglio da stampare e il
// PDF da scaricare, fatti una volta sola nella transazione dell'incasso o della consegna, che senza non si conferma (trigger
// incasso_completo, migrazione 0025, e consegna_completa, migrazione 0029). Una ricevuta di carta ha solo il PDF, la copia: il
// foglio firmato c'è già. Una consegna con bonifico ne prende un altro, «confermata», quando chi riceve preme «Ricevuto»
// (sessione 6e): il primo PDF resta. Non cambiano e non si cancellano, qualunque cosa cambi dopo; l'impronta SHA-256 la calcola
// il database da ciò che ha salvato.
export const fileDellaRicevuta = pgTable(
  "file_della_ricevuta",
  {
    id: id(),
    ricevutaId: uuid("ricevuta_id")
      .notNull()
      .references(() => ricevuta.id),
    tipo: text("tipo", { enum: TIPI_DI_FILE }).notNull(),
    contenuto: file("contenuto").notNull(),
    impronta: text("impronta")
      .notNull()
      .generatedAlwaysAs(sql`encode(sha256(contenuto), 'hex')`),
  },
  (t) => [
    uniqueIndex("file_della_ricevuta_uno_per_tipo").on(t.ricevutaId, t.tipo),
    check("file_della_ricevuta_tipo", sql`${t.tipo} in ('foglio', 'pdf', 'confermata')`),
  ],
);

// --- La consegna a chi possiede (pezzo 6, sessione 6b; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione 6b»; scelte
// A–C, J, K e L e proposte 6 e 9 del ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md).

// Una consegna: quanto è andato alla persona indicata nell'incarico (o alla società), quando e chi l'ha registrata. Come per
// l'incasso, il suo id è il numero del modulo. «importo» è il netto. Resta scritto con quale versione dell'incarico è stata
// fatta: il conto si salva qui e nelle sue parti, e non si rifà più. Se ritira un'altra persona, il suo nome e la data della
// delega scritta; per una società c'è sempre chi la rappresentava quel giorno. Non cambia e non si cancella. Il database
// controlla tutto alla scrittura (consegna_valida, migrazione 0028) e alla conferma (consegna_completa), che dalla sessione 6c
// vuole anche la sua ricevuta con i due file (migrazione 0029). Con bonifico (sessione 6e) vuole anche la contabile, e non c'è
// una delega: i soldi vanno sul conto di chi riceve (migrazione 0030).
export const MEZZI_DELLA_CONSEGNA = ["contanti", "bonifico"] as const;
export const consegna = pgTable(
  "consegna",
  {
    // Senza valore di partenza: lo porta il modulo.
    id: uuid("id").primaryKey(),
    casaId: uuid("casa_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    incaricoId: uuid("incarico_id").notNull(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    giorno: date("giorno", { mode: "string" }).notNull(),
    importo: integer("importo").notNull(),
    mezzo: text("mezzo", { enum: MEZZI_DELLA_CONSEGNA }).notNull(),
    // Il numero della fattura del compenso, se se ne trattiene (scelta L).
    fattura: text("fattura"),
    delegato: text("delegato"),
    delegaDel: date("delega_del", { mode: "string" }),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    registrataIl: creatoIl("registrata_il"),
  },
  (t) => [
    diUnaPersonaODiUnaSocieta("consegna_a_una_persona_o_a_una_societa", t),
    foreignKey({ name: "consegna_casa_della_stessa_agenzia", columns: [t.casaId, t.agenziaId], foreignColumns: [casa.id, casa.agenziaId] }),
    foreignKey({ name: "consegna_incarico_della_stessa_agenzia", columns: [t.incaricoId, t.agenziaId], foreignColumns: [incarico.id, incarico.agenziaId] }),
    foreignKey({ name: "consegna_persona_della_stessa_agenzia", columns: [t.personaId, t.agenziaId], foreignColumns: [persona.id, persona.agenziaId] }),
    foreignKey({ name: "consegna_societa_della_stessa_agenzia", columns: [t.societaId, t.agenziaId], foreignColumns: [societa.id, societa.agenziaId] }),
    index("consegna_casa_id_indice").on(t.casaId, t.agenziaId, t.giorno),
    index("consegna_incarico_id_indice").on(t.incaricoId, t.agenziaId),
    // I contanti ritirati in un giorno si leggono dagli stessi indici.
    index("consegna_persona_id_indice").on(t.personaId, t.agenziaId, t.giorno),
    index("consegna_societa_id_indice").on(t.societaId, t.agenziaId, t.giorno),
    indice("consegna", t.rappresentanteId),
    indice("consegna", t.daLavoroId),
    // I «Bonifici senza «Ricevuto»» di «Oggi»: quelli recenti di un'agenzia (fine del pezzo 6).
    index("consegna_bonifico_giorno_indice").on(t.agenziaId, t.giorno).where(sql`${t.mezzo} = 'bonifico'`),
    check("consegna_importo", sql`${t.importo} > 0`),
    check("consegna_mezzo", sql`${t.mezzo} in ('contanti', 'bonifico')`),
    check("consegna_bonifico_senza_delega", sql`${t.mezzo} = 'contanti' or ${t.delegato} is null`),
    check("consegna_fattura", sql`length(btrim(${t.fattura})) between 1 and 40`),
    check("consegna_rappresentante", sql`(${t.societaId} is null) = (${t.rappresentanteId} is null)`),
    check(
      "consegna_delega",
      sql`(${t.delegato} is null) = (${t.delegaDel} is null) and (${t.delegato} is null or (length(btrim(${t.delegato})) between 3 and 120 and ${t.delegaDel} <= ${t.giorno}))`,
    ),
  ],
);

// Quanto di una consegna riguarda un mese: l'incassato, il compenso calcolato dalla regola (src/lavoro/compenso.ts) e quello
// trattenuto davvero. Se sono diversi c'è il motivo, che vale solo per quel mese (storia 2 del pezzo 6).
export const parteDellaConsegna = pgTable(
  "parte_della_consegna",
  {
    id: id(),
    consegnaId: uuid("consegna_id")
      .notNull()
      .references(() => consegna.id),
    canoneDelMeseId: uuid("canone_del_mese_id")
      .notNull()
      .references(() => canoneDelMese.id),
    incassato: integer("incassato").notNull(),
    calcolato: integer("calcolato").notNull(),
    compenso: integer("compenso").notNull(),
    motivo: text("motivo"),
  },
  (t) => [
    uniqueIndex("parte_della_consegna_una_per_mese").on(t.consegnaId, t.canoneDelMeseId),
    indice("parte_della_consegna", t.canoneDelMeseId),
    check("parte_della_consegna_importi", sql`${t.incassato} > 0 and ${t.calcolato} between 0 and ${t.incassato} and ${t.compenso} between 0 and ${t.incassato}`),
    check("parte_della_consegna_motivo", sql`(${t.motivo} is null) = (${t.compenso} = ${t.calcolato}) and length(btrim(${t.motivo})) between 1 and 200`),
  ],
);

// La contabile del bonifico con cui ƎE manda i soldi a chi possiede (sessione 6e): il PDF della banca, com'è arrivato. È il
// primo file che entra da fuori: src/lavoro/contabile.server.ts lo controlla prima di salvarlo. Si carica prima di registrare,
// e «consegna_id» si scrive una volta sola, insieme alla consegna; da lì non cambia e non si cancella. Una che non è servita
// la toglie il lavoro notturno. Il nome del file non si salva: lo scrive chi carica, e può dire qualunque cosa.
export const contabileDellaConsegna = pgTable(
  "contabile_della_consegna",
  {
    id: id(),
    casaId: uuid("casa_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    caricataIl: creatoIl("caricata_il"),
    consegnaId: uuid("consegna_id").references(() => consegna.id),
    contenuto: file("contenuto").notNull(),
    // Del file com'è arrivato (sessione 7j, scelta J): di una contabile fotografata, delle foto prima di riscriverle (foto.server.ts). La scrive chi
    // salva; se manca, il database la calcola da «contenuto», ed è la stessa cosa per un PDF (migrazione 0039).
    impronta: text("impronta").notNull(),
  },
  (t) => [
    foreignKey({ name: "contabile_casa_della_stessa_agenzia", columns: [t.casaId, t.agenziaId], foreignColumns: [casa.id, casa.agenziaId] }),
    uniqueIndex("contabile_una_per_consegna").on(t.consegnaId),
    index("contabile_della_consegna_casa_id_indice").on(t.casaId, t.agenziaId),
    indice("contabile_della_consegna", t.daLavoroId),
    // Lo stesso file in un'altra consegna (contabile.server.ts, fine del pezzo 6).
    index("contabile_della_consegna_impronta_indice").on(t.agenziaId, t.impronta),
    // 20 MB (src/lavoro/contabile.ts).
    check("contabile_peso", sql`octet_length(${t.contenuto}) between 1 and 20971520`),
  ],
);

// Le foto di un foglio che aspettano di diventare un PDF solo (pezzo 7, sessione 7j; foto.server.ts): ciascuna già riscritta, quindi senza il
// luogo, l'ora e il telefono. È di chi l'ha mandata e di quella casa, e nessun altro la apre o la unisce. Unita resta fino al lavoro
// notturno, che le toglie tutte: così lo stesso invio, ripetuto dopo una rete caduta, dà lo stesso file. «impronta»: della foto com'è arrivata.
export const paginaFotografata = pgTable(
  "pagina_fotografata",
  {
    id: id(),
    casaId: uuid("casa_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    personaId: uuid("persona_id"),
    daLavoroId: uuid("da_lavoro_id").references(() => accountDiLavoro.id),
    inviataIl: creatoIl("inviata_il"),
    contenuto: file("contenuto").notNull(),
    impronta: text("impronta").notNull(),
  },
  (t) => [
    check("pagina_fotografata_di_uno_solo", sql`(${t.personaId} is null) <> (${t.daLavoroId} is null)`),
    foreignKey({ name: "pagina_fotografata_casa_della_stessa_agenzia", columns: [t.casaId, t.agenziaId], foreignColumns: [casa.id, casa.agenziaId] }),
    foreignKey({ name: "pagina_fotografata_persona_della_stessa_agenzia", columns: [t.personaId, t.agenziaId], foreignColumns: [persona.id, persona.agenziaId] }),
    index("pagina_fotografata_casa_id_indice").on(t.casaId, t.agenziaId),
    index("pagina_fotografata_persona_id_indice").on(t.personaId, t.agenziaId),
    indice("pagina_fotografata", t.daLavoroId),
    check("pagina_fotografata_peso", sql`octet_length(${t.contenuto}) between 1 and 20971520`),
  ],
);

// Il «Ricevuto» di una consegna con bonifico (sessione 6e; PRODUCT.md §10.3): chi l'ha premuto e quando. Una riga per consegna,
// quindi una volta sola, anche da due dispositivi insieme. Lo preme la persona a cui è andata o, per una società, chi la
// rappresenta quel giorno (trigger conferma_valida, migrazione 0030). Finché non c'è, la consegna è «inviata». Non cambia e non
// si cancella.
export const confermaDellaConsegna = pgTable(
  "conferma_della_consegna",
  {
    consegnaId: uuid("consegna_id")
      .primaryKey()
      .references(() => consegna.id),
    personaId: uuid("persona_id")
      .notNull()
      .references(() => persona.id),
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    confermataIl: creatoIl("confermata_il"),
  },
  (t) => [indice("conferma_della_consegna", t.personaId), indice("conferma_della_consegna", t.rappresentanteId)],
);

// La contabile di chi abita (pezzo 7, sessione 7h; ARCHITECTURE.md, «Esiti della sessione 7h»): il PDF della banca che dice che il suo
// bonifico è partito. È una prova e non un incasso: non è una parte del canone, non cambia quanto manca e non è mai la base di una
// conferma di ƎE. Facoltativa: nessun passaggio la aspetta. L'id è il numero del modulo, come per l'incasso e l'arrivo.
// «Di chi è» (persona_id o societa_id: chi abita) e «chi l'ha caricata» (caricata_da, con la rappresentanza per una società) si salvano
// separati. «a_persona_id» o «a_societa_id»: chi riceveva quel canone quando è partita, scelto da chi la manda; decide chi la apre, e non
// cambia se poi cambia l'incarico. «sostituisce_id»: quella di prima, che resta e la aprono solo chi l'ha caricata e ƎE. Non cambia e non si
// cancella. Il nome del file non si salva. «impronta»: del file com'è arrivato, per riconoscere lo stesso file (scelta J; l'avviso è del
// pezzo 12). «Da confermare» non è scritto: è una contabile non sostituita, senza risposta e con almeno un mese non tutto pagato.
export const contabileDiChiAbita = pgTable(
  "contabile_di_chi_abita",
  {
    // Senza valore di partenza: lo porta il modulo.
    id: uuid("id").primaryKey(),
    locazioneId: uuid("locazione_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    caricataDa: uuid("caricata_da")
      .notNull()
      .references(() => persona.id),
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    aPersonaId: uuid("a_persona_id"),
    aSocietaId: uuid("a_societa_id"),
    inviataIl: creatoIl("inviata_il"),
    sostituisceId: uuid("sostituisce_id"),
    contenuto: file("contenuto").notNull(),
    // Come per quella di ƎE, qui sopra.
    impronta: text("impronta").notNull(),
  },
  (t) => [
    diUnaPersonaODiUnaSocieta("contabile_di_chi_abita_di_una_persona_o_di_una_societa", t),
    check("contabile_di_chi_abita_a_una_persona_o_a_una_societa", sql`(${t.aPersonaId} is null) <> (${t.aSocietaId} is null)`),
    // Una persona carica solo la sua; per una società la carica chi la rappresenta.
    check("contabile_di_chi_abita_chi_la_carica", sql`case when ${t.societaId} is null then ${t.caricataDa} = ${t.personaId} and ${t.rappresentanteId} is null else ${t.rappresentanteId} is not null end`),
    foreignKey({ name: "contabile_di_chi_abita_locazione_della_stessa_agenzia", columns: [t.locazioneId, t.agenziaId], foreignColumns: [locazione.id, locazione.agenziaId] }),
    foreignKey({ name: "contabile_di_chi_abita_persona_della_stessa_agenzia", columns: [t.personaId, t.agenziaId], foreignColumns: [persona.id, persona.agenziaId] }),
    foreignKey({ name: "contabile_di_chi_abita_societa_della_stessa_agenzia", columns: [t.societaId, t.agenziaId], foreignColumns: [societa.id, societa.agenziaId] }),
    foreignKey({ name: "contabile_di_chi_abita_a_persona_della_stessa_agenzia", columns: [t.aPersonaId, t.agenziaId], foreignColumns: [persona.id, persona.agenziaId] }),
    foreignKey({ name: "contabile_di_chi_abita_a_societa_della_stessa_agenzia", columns: [t.aSocietaId, t.agenziaId], foreignColumns: [societa.id, societa.agenziaId] }),
    foreignKey({ name: "contabile_di_chi_abita_al_posto_di", columns: [t.sostituisceId], foreignColumns: [t.id] }),
    index("contabile_di_chi_abita_locazione_id_indice").on(t.locazioneId, t.agenziaId),
    index("contabile_di_chi_abita_persona_id_indice").on(t.personaId, t.agenziaId),
    index("contabile_di_chi_abita_societa_id_indice").on(t.societaId, t.agenziaId),
    index("contabile_di_chi_abita_a_persona_id_indice").on(t.aPersonaId, t.agenziaId),
    index("contabile_di_chi_abita_a_societa_id_indice").on(t.aSocietaId, t.agenziaId),
    indice("contabile_di_chi_abita", t.caricataDa),
    indice("contabile_di_chi_abita", t.rappresentanteId),
    // Una contabile si sostituisce una volta sola: due telefoni insieme non ne lasciano due.
    uniqueIndex("contabile_di_chi_abita_sostituita_una_volta").on(t.sostituisceId),
    index("contabile_di_chi_abita_impronta_indice").on(t.agenziaId, t.impronta),
    check("contabile_di_chi_abita_peso", sql`octet_length(${t.contenuto}) between 1 and 20971520`),
  ],
);

// I mesi di una contabile di chi abita: il primo giorno del mese, e non la riga del canone, perché il mese che viene può non essere ancora
// nato e una contabile non apre un mese. Al massimo una in attesa per persona e per mese (trigger mese_della_contabile_valido, 0038).
export const meseDellaContabile = pgTable(
  "mese_della_contabile",
  {
    id: id(),
    contabileId: uuid("contabile_id")
      .notNull()
      .references(() => contabileDiChiAbita.id),
    mese: date("mese", { mode: "string" }).notNull(),
  },
  (t) => [uniqueIndex("mese_della_contabile_una_volta").on(t.contabileId, t.mese), check("mese_della_contabile_primo_giorno", sql`extract(day from ${t.mese}) = 1`)],
);

// La risposta a una contabile di chi abita, una volta sola (scelta N): «arrivato» e «di-meno» nascono con l'arrivo che le chiude;
// «gia-confermato» la dà chi riceve i soldi, e non ne aggiunge: «arrivo_id» è quello che aveva già confermato, se è uno solo. Chi ha risposto
// lo dice l'arrivo o, per «gia-confermato», persona_id. «Non è arrivato» (pezzo 9) e «arrivato a ƎE» (17-bis) si aggiungono qui.
export const rispostaAllaContabile = pgTable(
  "risposta_alla_contabile",
  {
    contabileId: uuid("contabile_id").primaryKey(),
    risposta: text("risposta", { enum: RISPOSTE_ALLA_CONTABILE }).notNull(),
    arrivoId: uuid("arrivo_id").references(() => arrivo.id),
    personaId: uuid("persona_id").references(() => persona.id),
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    il: creatoIl("il"),
  },
  (t) => [
    foreignKey({ name: "risposta_alla_contabile_di_chi_abita", columns: [t.contabileId], foreignColumns: [contabileDiChiAbita.id] }),
    indice("risposta_alla_contabile", t.arrivoId),
    indice("risposta_alla_contabile", t.personaId),
    indice("risposta_alla_contabile", t.rappresentanteId),
    check("risposta_alla_contabile_quale", sql`${t.risposta} in ('arrivato', 'di-meno', 'gia-confermato')`),
    check("risposta_alla_contabile_chi", sql`case when ${t.risposta} = 'gia-confermato' then ${t.personaId} is not null else ${t.arrivoId} is not null and ${t.personaId} is null and ${t.rappresentanteId} is null end`),
  ],
);

// Un giro del lavoro notturno, con l'esito di ogni compito. «finito_il» vuoto: il giro si è fermato a metà, e per la pagina
// «salute» non ha girato. Il nome del compito è testo libero: un compito nuovo non chiede una migrazione (vincolo 5 del
// percorso 3). Solo conteggi, mai nomi né messaggi d'errore (ARCHITECTURE.md, «Registri»).
export const giroDellaNotte = pgTable(
  "giro_della_notte",
  {
    id: id(),
    // Il giorno per cui il giro ha guardato cosa è dovuto; nelle prove lo dice «--oggi».
    giorno: date("giorno", { mode: "string" }).notNull(),
    iniziatoIl: creatoIl("iniziato_il"),
    finitoIl: timestamp("finito_il", { withTimezone: true }),
  },
  (t) => [index("giro_della_notte_finito_il_indice").on(t.finitoIl)],
);
export const ESITI_DEL_COMPITO = ["fatto", "niente-da-fare", "errore"] as const;
export const esitoDelCompito = pgTable(
  "esito_del_compito",
  {
    id: id(),
    giroId: uuid("giro_id")
      .notNull()
      .references(() => giroDellaNotte.id),
    compito: text("compito").notNull(),
    esito: text("esito", { enum: ESITI_DEL_COMPITO }).notNull(),
    // Quante cose ha fatto (canoni aperti, mesi contati) e quante ne ha dovute lasciare perché manca un dato.
    quante: integer("quante").notNull().default(0),
    lasciate: integer("lasciate").notNull().default(0),
    il: timestamp("il", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  },
  (t) => [
    uniqueIndex("esito_del_compito_uno_per_giro").on(t.giroId, t.compito),
    check("esito_del_compito_esito", sql`${t.esito} in ('fatto', 'niente-da-fare', 'errore')`),
  ],
);

// Le misure del pilota (PRODUCT.md §13; scelta K). Una riga dice che chi possiede la casa, persona o società, ha visto lo
// stato del canone quel mese: una sola per casa, mese e proprietario, scritta alla prima apertura (dalla sessione 4c).
// Dura al massimo fino al giorno 10 del mese dopo: il lavoro notturno scrive il numero e cancella le righe insieme.
export const statoVisto = pgTable(
  "stato_visto",
  {
    id: id(),
    personaId: uuid("persona_id"),
    societaId: uuid("societa_id"),
    casaId: uuid("casa_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    mese: date("mese", { mode: "string" }).notNull(),
    giorno: date("giorno", { mode: "string" }).notNull(),
  },
  (t) => [
    diUnaPersonaODiUnaSocieta("stato_visto_da_una_persona_o_da_una_societa", t),
    foreignKey({ name: "stato_visto_casa_della_stessa_agenzia", columns: [t.casaId, t.agenziaId], foreignColumns: [casa.id, casa.agenziaId] }),
    foreignKey({
      name: "stato_visto_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    foreignKey({
      name: "stato_visto_societa_della_stessa_agenzia",
      columns: [t.societaId, t.agenziaId],
      foreignColumns: [societa.id, societa.agenziaId],
    }),
    uniqueIndex("stato_visto_una_volta_dalla_persona").on(t.mese, t.casaId, t.personaId).where(sql`${t.personaId} is not null`),
    uniqueIndex("stato_visto_una_volta_dalla_societa").on(t.mese, t.casaId, t.societaId).where(sql`${t.societaId} is not null`),
    index("stato_visto_casa_id_indice").on(t.casaId, t.agenziaId),
    index("stato_visto_persona_id_indice").on(t.personaId, t.agenziaId),
    index("stato_visto_societa_id_indice").on(t.societaId, t.agenziaId),
    check("stato_visto_giorno_del_mese", sql`extract(day from ${t.mese}) = 1 and ${t.giorno} >= ${t.mese} and ${t.giorno} < ${t.mese} + interval '1 month'`),
  ],
);

// Quello che resta del mese: quanti proprietari hanno visto lo stato del canone, su quanti avevano una casa attiva con un
// canone del mese. Il mese è la chiave: due numeri per lo stesso mese non possono esistere, e il numero scritto non cambia
// più (trigger numero_del_mese_conservata), perché le righe da cui veniva non ci sono più. Mai per operatore.
export const numeroDelMese = pgTable(
  "numero_del_mese",
  {
    mese: date("mese", { mode: "string" }).primaryKey(),
    hannoVisto: integer("hanno_visto").notNull(),
    proprietari: integer("proprietari").notNull(),
    contatoIl: creatoIl("contato_il"),
  },
  (t) => [
    check("numero_del_mese_primo_giorno", sql`extract(day from ${t.mese}) = 1`),
    check("numero_del_mese_conteggi", sql`${t.hannoVisto} between 0 and ${t.proprietari}`),
  ],
);

// --- Accesso (ARCHITECTURE.md, «Accesso»). Le quattro tabelle che chiede Better Auth, con i nomi nostri
// (src/accesso/auth.server.ts le collega alla libreria).

// L'account per entrare: uno per persona cliente («cliente») o per chi lavora nell'agenzia («lavoro»), mai
// tutti e due (GLOSSARY.md). Email e cellulare sono verificati al banco e ciascuno appartiene a un solo account;
// si scrivono già normalizzati (email minuscola, cellulare internazionale, src/accesso/recapiti.ts).
// Chi ha solo il cellulare ha un'email segnaposto in «.invalid», che non riceve mai niente: la libreria la vuole.
export const account = pgTable(
  "account",
  {
    id: id(),
    tipo: text("tipo", { enum: ["cliente", "lavoro"] }).notNull(),
    personaId: uuid("persona_id").references(() => persona.id),
    accountDiLavoroId: uuid("account_di_lavoro_id").references(() => accountDiLavoro.id),
    email: text("email").notNull(),
    emailVerificata: boolean("email_verificata").notNull().default(false),
    cellulare: text("cellulare"),
    cellulareVerificato: boolean("cellulare_verificato").notNull().default(false),
    // La libreria chiede un nome e un'immagine: restano vuoti, il nome sta nella persona o nell'account di lavoro.
    nome: text("nome").notNull().default(""),
    immagine: text("immagine"),
    creatoIl: creatoIl("creato_il"),
    aggiornatoIl: creatoIl("aggiornato_il"),
    // L'ultima entrata di un cliente, per la carta «Accesso» dell'operatore (pezzo 2): la scrive la nascita della sessione.
    ultimoAccesso: timestamp("ultimo_accesso", { withTimezone: true }),
    // «Ferma l'accesso» (1.4d): da quando ƎE ha fermato ogni modo di entrare. Chi, perché e quando stanno nei fatti
    // dell'accesso; vuoto vuol dire che l'accesso è aperto. Il database rifiuta una sessione nuova se è pieno.
    fermatoIl: timestamp("fermato_il", { withTimezone: true }),
    // Quando la persona ha visto il benvenuto con la sua tessera (pezzo 4, sessione 4b; scelta dell'agente I): una volta
    // per account, non per dispositivo. Vuoto finché non l'ha visto; lo riempie una sola istruzione che lo cerca vuoto
    // (src/clienti/tessera.server.ts), così di due aperture insieme una sola lo mostra.
    benvenutoVistoIl: timestamp("benvenuto_visto_il", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("account_email_unica").on(t.email),
    uniqueIndex("account_cellulare_unico").on(t.cellulare),
    uniqueIndex("account_persona_id_unico").on(t.personaId),
    uniqueIndex("account_account_di_lavoro_id_unico").on(t.accountDiLavoroId),
    check("account_email_minuscola", sql`${t.email} = lower(${t.email})`),
    check("account_cellulare_internazionale", sql`${t.cellulare} ~ '^\\+[1-9][0-9]{7,14}$'`),
    check(
      "account_di_chi",
      sql`(${t.tipo} = 'cliente' and ${t.personaId} is not null and ${t.accountDiLavoroId} is null)
        or (${t.tipo} = 'lavoro' and ${t.accountDiLavoroId} is not null and ${t.personaId} is null)`,
    ),
  ],
);

// I collegamenti «manca un passo» del messaggio «Adesione attiva» (pezzo 4, sessione 4b; scelta dell'agente J;
// ARCHITECTURE.md, «Esiti della sessione 4b»): portano all'accesso con il solo nome e il recapito coperto; il codice
// d'accesso serve comunque. Qui solo l'impronta del codice casuale, mai il codice né il recapito. Un account ne può avere
// più di uno (un messaggio per adesione). Valgono 30 giorni e fino al primo accesso riuscito: li cancella il database
// quando l'account entra, viene fermato o cambia recapito (trigger account_spegne_i_collegamenti, migrazione 0020).
export const collegamentoDiPrimoAccesso = pgTable(
  "collegamento_di_primo_accesso",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    impronta: text("impronta").notNull(),
    scadeIl: timestamp("scade_il", { withTimezone: true }).notNull(),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [indice("collegamento_di_primo_accesso", t.accountId), uniqueIndex("collegamento_di_primo_accesso_impronta_unica").on(t.impronta)],
);

// Una sessione per dispositivo; scade alla data scritta quando nasce (30 giorni fissi per i clienti).
export const sessione = pgTable(
  "sessione",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    scadeIl: timestamp("scade_il", { withTimezone: true }).notNull(),
    indirizzoIp: text("indirizzo_ip"),
    programma: text("programma"),
    creataIl: creatoIl("creata_il"),
    aggiornataIl: creatoIl("aggiornata_il"),
    // L'ultima pagina chiesta con questa sessione: l'account di lavoro esce dopo un'ora senza uso (src/accesso/lavoro.server.ts).
    ultimoUso: creatoIl("ultimo_uso"),
  },
  (t) => [indice("sessione", t.accountId)],
);

// Le passkey (plugin della libreria): per entrare le usa solo l'account di lavoro; quelle facoltative dei clienti
// arriveranno con il profilo. L'identificativo della credenziale è unico:
// due passkey con lo stesso identificativo non si salvano.
export const passkey = pgTable(
  "passkey",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    // Da cosa è stata creata, in parole semplici («Chrome su Windows»), per riconoscerla quando si toglie.
    nome: text("nome"),
    chiavePubblica: text("chiave_pubblica").notNull(),
    idCredenziale: text("id_credenziale").notNull(),
    // Il contatore delle entrate del dispositivo arriva fino a 2^32 - 1: oltre «integer».
    contatore: bigint("contatore", { mode: "number" }).notNull(),
    tipoDispositivo: text("tipo_dispositivo").notNull(),
    salvataAltrove: boolean("salvata_altrove").notNull(),
    trasporti: text("trasporti"),
    aaguid: text("aaguid"),
    creataIl: creatoIl("creata_il"),
  },
  (t) => [indice("passkey", t.accountId), uniqueIndex("passkey_id_credenziale_unico").on(t.idCredenziale)],
);

// L'invito per la prima passkey di un account di lavoro (o per un dispositivo nuovo): lo crea chi mantiene con un
// comando, vale un'ora e una volta. Si salva solo l'impronta del codice; si consuma quando la passkey è creata.
export const invito = pgTable(
  "invito",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    impronta: text("impronta").notNull(),
    scadeIl: timestamp("scade_il", { withTimezone: true }).notNull(),
    usatoIl: timestamp("usato_il", { withTimezone: true }),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [indice("invito", t.accountId), uniqueIndex("invito_impronta_unica").on(t.impronta)],
);

// Per la libreria: password e accessi da altri servizi. Resta vuota (niente password né OAuth, «Accesso»).
export const credenziale = pgTable(
  "credenziale",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    idPresso: text("id_presso").notNull(),
    fornitore: text("fornitore").notNull(),
    tokenAccesso: text("token_accesso"),
    tokenRinnovo: text("token_rinnovo"),
    tokenIdentita: text("token_identita"),
    tokenAccessoScadeIl: timestamp("token_accesso_scade_il", { withTimezone: true }),
    tokenRinnovoScadeIl: timestamp("token_rinnovo_scade_il", { withTimezone: true }),
    ambito: text("ambito"),
    password: text("password"),
    creataIl: creatoIl("creata_il"),
    aggiornataIl: creatoIl("aggiornata_il"),
  },
  (t) => [indice("credenziale", t.accountId)],
);

// I codici d'accesso in corso: email come impronta, SMS com'è (la libreria non offre l'impronta). Un codice usato
// sparisce; quelli scaduti li cancella la richiesta di un codice nuovo (src/accesso/entrata.server.ts).
export const verifica = pgTable(
  "verifica",
  {
    id: id(),
    identificativo: text("identificativo").notNull(),
    valore: text("valore").notNull(),
    scadeIl: timestamp("scade_il", { withTimezone: true }).notNull(),
    creataIl: creatoIl("creata_il"),
    aggiornataIl: creatoIl("aggiornata_il"),
  },
  (t) => [index("verifica_identificativo_indice").on(t.identificativo), index("verifica_scade_il_indice").on(t.scadeIl)],
);

// I limiti dell'entrata con il codice (ARCHITECTURE.md, «Accesso»; src/accesso/limiti.server.ts). Una riga per
// persona cliente (account) o, per un indirizzo che non è di un cliente, per l'impronta dell'indirizzo scritto
// (scelta dell'agente E): così un indirizzo sconosciuto legge le stesse frasi, senza che si salvi in chiaro.
export const limiteDiAccesso = pgTable(
  "limite_di_accesso",
  {
    id: id(),
    accountId: uuid("account_id").references(() => account.id, { onDelete: "cascade" }),
    impronta: text("impronta"),
    // Errori di fila su tutti i codici: pausa al quinto, entrata ferma al decimo; li azzera solo un accesso riuscito.
    erroriDiFila: integer("errori_di_fila").notNull().default(0),
    pausaFinoAl: timestamp("pausa_fino_al", { withTimezone: true }),
    fermoIl: timestamp("fermo_il", { withTimezone: true }),
    // Il codice in corso, contato da noi per tutti (anche per chi non riceve niente): scadenza, tentativi, strada.
    codiceScadeIl: timestamp("codice_scade_il", { withTimezone: true }),
    tentativiSulCodice: integer("tentativi_sul_codice").notNull().default(0),
    canale: text("canale", { enum: ["email", "sms"] }),
    // Quando sono stati chiesti i codici delle ultime 24 ore: 3 ogni 15 minuti, 10 al giorno.
    codiciChiesti: timestamp("codici_chiesti", { withTimezone: true }).array().notNull().default(sql`'{}'`),
    aggiornatoIl: creatoIl("aggiornato_il"),
  },
  (t) => [
    uniqueIndex("limite_di_accesso_account_id_unico").on(t.accountId),
    uniqueIndex("limite_di_accesso_impronta_unica").on(t.impronta),
    index("limite_di_accesso_aggiornato_il_indice").on(t.aggiornatoIl),
    // Le entrate ferme da sole, per la voce di «Oggi»: poche righe, lette dalla più recente.
    index("limite_di_accesso_fermo_il_indice").on(t.fermoIl).where(sql`${t.fermoIl} is not null`),
    check("limite_di_accesso_di_chi", sql`(${t.accountId} is null) <> (${t.impronta} is null)`),
  ],
);

// Il tetto degli SMS d'accesso (codici e avvisi) per tutta la piattaforma: una riga per giorno, ora di Roma.
export const smsDelGiorno = pgTable("sms_del_giorno", {
  giorno: date("giorno", { mode: "string" }).primaryKey(),
  quanti: integer("quanti").notNull().default(0),
});

// Per la libreria: il freno per connessione (indirizzo e percorso), con le richieste nell'ultima finestra.
export const limiteRichieste = pgTable("limite_richieste", {
  id: id(),
  chiave: text("chiave").notNull().unique(),
  quante: integer("quante").notNull(),
  ultima: bigint("ultima", { mode: "number" }).notNull(),
});

// Il quaderno dei fatti (ARCHITECTURE.md, «Dati e permessi», «Versioni e quaderno»): chi ha fatto cosa, quando, da
// quale fonte e dove, anche per le azioni che non sono versioni; il fatto, mai il contenuto né un codice. Si aggiunge e
// non si cambia: lo rifiuta il database (migrazione 0007). Ogni fatto sta in un contenitore e appartiene a una voce del
// guardiano (src/guardiano/tabella.ts), che decide chi lo legge: un fatto dello spazio delle bollette, quando ci sarà,
// non arriverà mai all'operatore (voce 3 di «Cosa chiede il percorso 3 alle fondamenta»).
// I fatti dell'accesso fatti al banco (1.4d): fermato, riaperto, recapito cambiato; dal pezzo 2 anche nome e forma per
// ruolo e saluti cambiati con «Modifica», nella stessa voce: li legge chi legge l'accesso della persona. Il cambio di
// recapito conserva quello di prima, così un avviso al vecchio recapito resta possibile (voce 2).
// Dalla sessione 2c anche i fatti della casa in preparazione (ARCHITECTURE.md, «Esiti della sessione 2c»): scheda creata e
// proprietario aggiunto nella voce «incarico-di-gestione» (il contenitore è la casa fino al pezzo 3), inquilino aggiunto e
// locazione salvata nella voce «contratto» (il contenitore è la locazione); «persona_id» lì è la persona aggiunta.
// «Registrato oggi» della coda li conta. Altre voci, tipi e chi li fa (persona cliente, Connetto da sé) si aggiungono
// con i pezzi che li creano.
// Dalla sessione 2-bis a i fatti della società (ARCHITECTURE.md, «Esiti della sessione 2-bis a»): società creata e
// ragione sociale, partita IVA o sede cambiate, nella voce «dati-della-societa» (il contenitore è la società); la riga
// del guardiano arriva con la 2-bis c, con il rappresentante. Dalla 2-bis c anche il rappresentante scritto
// («rappresentante-dal») e chiuso («rappresentante-fino-al»), con la sua riga («rappresentante_id»). Nei fatti della casa e della locazione la parte aggiunta
// è una persona («persona_id») o una società («societa_id»), mai tutte e due.
// Dalla sessione 3b (ARCHITECTURE.md, «Esiti della sessione 3b»; scelta dell'agente K del pezzo 3): «adesione-firmata»
// con la sua riga («adesione_id»), della persona nella voce «adesione-e-documento» o della società nella voce
// «dati-della-societa»; «informativa-consegnata» della persona nella voce «adesione-e-documento»; «casa-attivata» della
// casa nella voce «incarico-di-gestione».
// Dalla sessione 4d il primo fatto di un cliente (ARCHITECTURE.md, «Esiti della sessione 4d»): «uscita-da-tutti», quando
// chiude Connetto su tutti i suoi dispositivi dal profilo. L'ha fatto la persona del contenitore: «da_lavoro_id» è vuoto.
// Dalla sessione 5a (scelta dell'agente L del pezzo 5): «canone-corretto» della locazione nella voce «canone», con la sua
// riga («versione_del_canone_id»), dove stanno le cifre e il motivo. Dalla 5b «incasso-registrato», con il suo incasso
// («incasso_id»): chi ha pagato, quanto e il giorno stanno lì. Dalla 7a «arrivo-registrato», con il suo arrivo («arrivo_id»):
// a chi sono arrivati i soldi, quanti e chi l'ha detto stanno lì; «da_lavoro_id» è vuoto se l'ha confermato chi li ha ricevuti.
// Dalla sessione 6b «consegna-registrata» della casa nella voce «consegna», con la sua consegna («consegna_id»): l'inquilino
// quella voce non la legge mai.
// Dalla sessione 7d «conto-scritto» e «conto-cambiato», della persona nella voce «adesione-e-documento» o della società nella voce
// «dati-della-societa»: solo che è successo, chi e quando. L'IBAN sta nella tabella conto_bancario e in nessun altro posto.
export const VOCI_DEI_FATTI = ["accesso", "incarico-di-gestione", "contratto", "dati-della-societa", "adesione-e-documento", "canone", "consegna"] as const;
export const TIPI_DEI_FATTI = [
  "fermato",
  "riaperto",
  "recapito-cambiato",
  "nome-cambiato",
  "forma-cambiata",
  "casa-creata",
  "proprietario-aggiunto",
  "inquilino-aggiunto",
  "locazione-salvata",
  "societa-creata",
  "ragione-sociale-cambiata",
  "partita-iva-cambiata",
  "sede-cambiata",
  "rappresentante-dal",
  "rappresentante-fino-al",
  "incarico-firmato",
  "adesione-firmata",
  "informativa-consegnata",
  "casa-attivata",
  "account-creato",
  "dove-si-paga-consegnato",
  "conto-scritto",
  "conto-cambiato",
  "uscita-da-tutti",
  "canone-corretto",
  "incasso-registrato",
  "arrivo-registrato",
  "mese-aggiunto",
  "consegna-registrata",
  "consegna-ricevuta",
  "preferenza-cambiata",
] as const;
export const fatto = pgTable(
  "fatto",
  {
    id: id(),
    // L'ora vera di ogni riga, non quella d'inizio della transazione: due fatti scritti insieme (un cambio di recapito
    // che riapre) restano nell'ordine in cui sono avvenuti.
    il: timestamp("il", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    voce: text("voce", { enum: VOCI_DEI_FATTI }).notNull(),
    tipo: text("tipo", { enum: TIPI_DEI_FATTI }).notNull(),
    // Da dove arriva: piattaforma, banco, telefono, email, piano carta. Dalla sessione 7d «Dove si paga» e l'informativa possono
    // arrivare anche con raccomandata o a mano fuori dall'agenzia: allora non è mai «banco». «estratto-conto» solo per un arrivo (7f).
    fonte: text("fonte", { enum: ["piattaforma", "banco", "telefono", "email", "piano-carta", "raccomandata", "a-mano", "estratto-conto"] }).notNull(),
    // Chi l'ha fatto in agenzia. Vuoto solo per ciò che fa la persona da sé (controllo «fatto_chi_lo_fa»).
    daLavoroId: uuid("da_lavoro_id").references(() => accountDiLavoro.id),
    // Il contenitore, secondo la voce: la persona (accesso), la casa (incarico di gestione) o la locazione (contratto).
    // Nei fatti della casa e della locazione «persona_id» è la persona aggiunta.
    personaId: uuid("persona_id").references(() => persona.id),
    casaId: uuid("casa_id").references(() => casa.id),
    locazioneId: uuid("locazione_id").references(() => locazione.id),
    // La società: il contenitore dei suoi dati, o la società aggiunta a una casa o a una locazione.
    societaId: uuid("societa_id").references(() => societa.id),
    // Il rappresentante scritto o chiuso (sessione 2-bis c): chi, da quando, fino a quando e su quale documento stanno
    // nella sua riga, che non cambia più dopo la chiusura.
    rappresentanteId: uuid("rappresentante_id").references(() => rappresentante.id),
    // La firma dell'incarico registrata (sessione 3a): per chi, chi ha firmato, il giorno e la fonte stanno nella sua
    // riga, che non cambia mai. «persona_id» o «societa_id» è il proprietario per cui vale.
    firmaId: uuid("firma_id").references(() => firmaDellIncarico.id),
    // L'adesione firmata (sessione 3b): chi, per chi, il ruolo e il giorno stanno nella sua riga, che non cambia mai.
    adesioneId: uuid("adesione_id").references(() => adesione.id),
    // Il canone corretto (sessione 5a): cifre, giorno e motivo stanno nella sua riga, che non cambia mai.
    versioneDelCanoneId: uuid("versione_del_canone_id").references(() => versioneDelCanone.id),
    // L'incasso registrato (sessione 5b).
    incassoId: uuid("incasso_id").references(() => incasso.id),
    // I soldi arrivati a chi possiede (sessione 7a).
    arrivoId: uuid("arrivo_id").references(() => arrivo.id),
    // Il mese aggiunto da prima di Connetto (sessione 5e).
    canoneDelMeseId: uuid("canone_del_mese_id").references(() => canoneDelMese.id),
    // La consegna registrata (sessione 6b) o ricevuta (sessione 6e): qui «persona_id» è chi ha premuto «Ricevuto».
    consegnaId: uuid("consegna_id").references(() => consegna.id),
    // I dettagli dei fatti dell'accesso. Per «fermato» il motivo scelto (con «altro» la riga scritta); per «riaperto»
    // il motivo del blocco tolto, o «fermo-da-solo» dopo 10 codici sbagliati di fila.
    motivo: text("motivo", { enum: [...MOTIVI_DEL_FERMO, "fermo-da-solo"] }),
    nota: text("nota"),
    canale: text("canale", { enum: ["email", "cellulare"] }),
    prima: text("prima"),
    dopo: text("dopo"),
    passkeyCancellate: integer("passkey_cancellate"),
  },
  (t) => [
    index("fatto_persona_id_il_indice").on(t.personaId, t.il),
    index("fatto_casa_id_il_indice").on(t.casaId, t.il),
    index("fatto_locazione_id_il_indice").on(t.locazioneId, t.il),
    index("fatto_societa_id_il_indice").on(t.societaId, t.il),
    indice("fatto", t.rappresentanteId),
    indice("fatto", t.firmaId),
    indice("fatto", t.adesioneId),
    indice("fatto", t.versioneDelCanoneId),
    indice("fatto", t.incassoId),
    indice("fatto", t.arrivoId),
    indice("fatto", t.canoneDelMeseId),
    indice("fatto", t.consegnaId),
    // «Registrato oggi»: i fatti del giorno degli operatori di un'agenzia, letti per operatore e ora.
    index("fatto_da_lavoro_id_il_indice").on(t.daLavoroId, t.il),
    check(
      "fatto_voce_e_tipo",
      sql`(${t.rappresentanteId} is null or ${t.voce} = 'dati-della-societa') and (${t.firmaId} is null) = (${t.tipo} <> 'incarico-firmato')
        and (${t.adesioneId} is null) = (${t.tipo} <> 'adesione-firmata')
        and (${t.versioneDelCanoneId} is null) = (${t.tipo} <> 'canone-corretto')
        and (${t.incassoId} is null) = (${t.tipo} <> 'incasso-registrato')
        and (${t.arrivoId} is null) = (${t.tipo} <> 'arrivo-registrato')
        and (${t.canoneDelMeseId} is null) = (${t.tipo} <> 'mese-aggiunto')
        and (${t.consegnaId} is null) = (${t.tipo} not in ('consegna-registrata', 'consegna-ricevuta')) and (
        (${t.voce} = 'accesso' and ${t.tipo} in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata', 'account-creato', 'uscita-da-tutti')
            and ${t.personaId} is not null and ${t.casaId} is null and ${t.locazioneId} is null and ${t.societaId} is null)
        or (${t.voce} = 'incarico-di-gestione' and ${t.casaId} is not null and ${t.locazioneId} is null
            and ((${t.tipo} in ('casa-creata', 'casa-attivata') and ${t.personaId} is null and ${t.societaId} is null)
              or (${t.tipo} in ('proprietario-aggiunto', 'incarico-firmato') and (${t.personaId} is null) <> (${t.societaId} is null))))
        or (${t.voce} = 'contratto' and ${t.locazioneId} is not null and ${t.casaId} is null
            and ((${t.tipo} = 'locazione-salvata' and ${t.personaId} is null and ${t.societaId} is null)
              or (${t.tipo} in ('inquilino-aggiunto', 'dove-si-paga-consegnato') and (${t.personaId} is null) <> (${t.societaId} is null))))
        or (${t.voce} = 'canone' and ${t.tipo} in ('canone-corretto', 'incasso-registrato', 'arrivo-registrato', 'mese-aggiunto') and ${t.locazioneId} is not null
            and ${t.casaId} is null and ${t.personaId} is null and ${t.societaId} is null)
        or (${t.voce} = 'consegna' and ${t.casaId} is not null and ${t.locazioneId} is null and ${t.societaId} is null
            and ((${t.tipo} = 'consegna-registrata' and ${t.personaId} is null)
              or (${t.tipo} = 'consegna-ricevuta' and ${t.personaId} is not null and ${t.fonte} = 'piattaforma')
              or (${t.tipo} = 'preferenza-cambiata' and (${t.personaId} is null) = (${t.fonte} <> 'piattaforma'))))
        or (${t.voce} = 'dati-della-societa'
            and ${t.tipo} in ('societa-creata', 'ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata', 'conto-scritto', 'conto-cambiato')
            and ${t.societaId} is not null and ${t.personaId} is null and ${t.casaId} is null and ${t.locazioneId} is null
            and ${t.rappresentanteId} is null)
        or (${t.voce} = 'dati-della-societa' and ${t.tipo} in ('rappresentante-dal', 'rappresentante-fino-al')
            and ${t.societaId} is not null and ${t.rappresentanteId} is not null
            and ${t.personaId} is null and ${t.casaId} is null and ${t.locazioneId} is null)
        or (${t.voce} = 'dati-della-societa' and ${t.tipo} = 'adesione-firmata'
            and ${t.societaId} is not null and ${t.rappresentanteId} is null
            and ${t.personaId} is null and ${t.casaId} is null and ${t.locazioneId} is null)
        or (${t.voce} = 'adesione-e-documento' and ${t.tipo} in ('adesione-firmata', 'informativa-consegnata', 'conto-scritto', 'conto-cambiato')
            and ${t.personaId} is not null and ${t.casaId} is null and ${t.locazioneId} is null and ${t.societaId} is null))`,
    ),
    check(
      "fatto_fonte",
      sql`${t.fonte} in ('piattaforma', 'banco', 'telefono', 'email', 'piano-carta')
        or (${t.fonte} in ('raccomandata', 'a-mano') and ${t.tipo} in ('dove-si-paga-consegnato', 'informativa-consegnata'))
        or (${t.fonte} = 'estratto-conto' and ${t.tipo} = 'arrivo-registrato')`,
    ),
    // Da sé, dalla piattaforma: «esci da tutti i dispositivi», i due «Ricevuto» e il «Cambia» di chi riceve.
    check(
      "fatto_chi_lo_fa",
      sql`(${t.daLavoroId} is null) = (${t.tipo} in ('uscita-da-tutti', 'consegna-ricevuta') or (${t.tipo} in ('preferenza-cambiata', 'arrivo-registrato') and ${t.fonte} = 'piattaforma'))`,
    ),
    check(
      "fatto_accesso_completo",
      sql`${t.voce} <> 'accesso'
        or (${t.tipo} = 'fermato' and ${t.motivo} is not null and ${t.motivo} <> 'fermo-da-solo'
            and (${t.motivo} <> 'altro' or ${t.nota} is not null) and ${t.canale} is null)
        or (${t.tipo} = 'riaperto' and ${t.motivo} is not null and ${t.canale} is null)
        or (${t.tipo} = 'recapito-cambiato' and ${t.canale} is not null and ${t.dopo} is not null and ${t.motivo} is null)
        or (${t.tipo} = 'nome-cambiato' and ${t.prima} is not null and ${t.dopo} is not null and ${t.motivo} is null and ${t.canale} is null)
        or (${t.tipo} = 'forma-cambiata' and ${t.prima} is distinct from ${t.dopo} and ${t.motivo} is null and ${t.canale} is null)
        or (${t.tipo} = 'account-creato' and ${t.canale} is not null and ${t.dopo} is not null and ${t.prima} is null and ${t.motivo} is null)
        or (${t.tipo} = 'uscita-da-tutti' and ${t.fonte} = 'piattaforma' and ${t.motivo} is null and ${t.nota} is null and ${t.canale} is null
            and ${t.prima} is null and ${t.dopo} is null and ${t.passkeyCancellate} is null)`,
    ),
    check(
      "fatto_della_casa_senza_dettagli",
      sql`${t.voce} = 'accesso' or (${t.motivo} is null and ${t.nota} is null and ${t.canale} is null
        and ${t.passkeyCancellate} is null and (${t.voce} = 'dati-della-societa' or ${t.tipo} = 'preferenza-cambiata' or (${t.prima} is null and ${t.dopo} is null)))`,
    ),
    // Come chi riceve vuole i soldi (sessione 6e): com'era e com'è, e cambia davvero. «prima» è vuoto se non era scritto.
    check(
      "fatto_della_preferenza_completo",
      sql`${t.tipo} <> 'preferenza-cambiata' or (${t.dopo} is not null and ${t.dopo} in ('agenzia', 'bonifico')
        and coalesce(${t.prima}, 'bonifico') in ('agenzia', 'bonifico') and ${t.prima} is distinct from ${t.dopo})`,
    ),
    // Un dato della società cambiato conserva com'era prima e com'è dopo, e cambia davvero; la società creata no.
    check(
      "fatto_della_societa_completo",
      sql`${t.voce} <> 'dati-della-societa'
        or (${t.tipo} in ('societa-creata', 'rappresentante-dal', 'rappresentante-fino-al', 'adesione-firmata', 'conto-scritto', 'conto-cambiato') and ${t.prima} is null and ${t.dopo} is null)
        or (${t.tipo} in ('ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata')
            and ${t.prima} is not null and ${t.dopo} is not null and ${t.prima} <> ${t.dopo})`,
    ),
  ],
);

// Il cambio di email o cellulare in corso al banco: il codice è partito verso il recapito nuovo e aspetta che la
// persona lo legga all'operatore. Uno per persona e per strada: un cambio nuovo sostituisce quello prima. Si salva
// solo l'impronta del codice; la riga sparisce quando il cambio è fatto.
export const cambioDiRecapito = pgTable(
  "cambio_di_recapito",
  {
    id: id(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => account.id, { onDelete: "cascade" }),
    canale: text("canale", { enum: ["email", "cellulare"] }).notNull(),
    nuovo: text("nuovo").notNull(),
    impronta: text("impronta").notNull(),
    scadeIl: timestamp("scade_il", { withTimezone: true }).notNull(),
    tentativi: integer("tentativi").notNull().default(0),
    // Partito dal foglio di «Riapri l'accesso»: alla fine riapre.
    riapre: boolean("riapre").notNull().default(false),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    uniqueIndex("cambio_di_recapito_account_canale_unico").on(t.accountId, t.canale),
    indice("cambio_di_recapito", t.daLavoroId),
  ],
);

// «Crea l'account» in corso al banco (scelta dell'agente H del pezzo 3; sessione 3c): come il cambio di recapito, il
// codice è partito verso l'email o il cellulare scritti e aspetta che la persona lo legga all'operatore. Una per persona:
// un codice nuovo sostituisce quello prima. Si salva solo l'impronta del codice; la riga sparisce quando l'account nasce.
export const creazioneDiAccount = pgTable(
  "creazione_di_account",
  {
    id: id(),
    personaId: uuid("persona_id").notNull(),
    agenziaId: agenziaDelRapporto(),
    canale: text("canale", { enum: ["email", "cellulare"] }).notNull(),
    nuovo: text("nuovo").notNull(),
    impronta: text("impronta").notNull(),
    scadeIl: timestamp("scade_il", { withTimezone: true }).notNull(),
    tentativi: integer("tentativi").notNull().default(0),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    creatoIl: creatoIl("creato_il"),
  },
  (t) => [
    foreignKey({
      name: "creazione_di_account_persona_della_stessa_agenzia",
      columns: [t.personaId, t.agenziaId],
      foreignColumns: [persona.id, persona.agenziaId],
    }),
    uniqueIndex("creazione_di_account_una_per_persona").on(t.personaId),
    index("creazione_di_account_persona_id_indice").on(t.personaId, t.agenziaId),
    indice("creazione_di_account", t.daLavoroId),
    check("creazione_di_account_canale", sql`${t.canale} in ('email', 'cellulare')`),
  ],
);

// Le parole di nomi e indirizzi per la ricerca dell'operatore (scelta dell'agente A del pezzo 2): ogni parola del nome e
// cognome di una persona o dell'indirizzo di una casa, in minuscolo e senza accenti, con l'inizio che si cerca da un
// indice. Le scrive il database da sé quando una persona o una casa nasce o cambia (migrazione 0010), con la stessa
// funzione che spezza il testo cercato: non si scrivono mai a mano. Dalla sessione 2-bis b anche le parole della ragione
// sociale di una società, senza la forma («S.r.l.», «srl»), che si scrive o no (migrazione 0014).
export const parolaDiRicerca = pgTable(
  "parola_di_ricerca",
  {
    id: id(),
    parola: text("parola").notNull(),
    personaId: uuid("persona_id").references(() => persona.id, { onDelete: "cascade" }),
    casaId: uuid("casa_id").references(() => casa.id, { onDelete: "cascade" }),
    societaId: uuid("societa_id").references(() => societa.id, { onDelete: "cascade" }),
  },
  (t) => [
    index("parola_di_ricerca_persona_indice").on(t.parola.op("text_pattern_ops"), t.personaId).where(sql`${t.personaId} is not null`),
    index("parola_di_ricerca_casa_indice").on(t.parola.op("text_pattern_ops"), t.casaId).where(sql`${t.casaId} is not null`),
    index("parola_di_ricerca_societa_indice").on(t.parola.op("text_pattern_ops"), t.societaId).where(sql`${t.societaId} is not null`),
    indice("parola_di_ricerca", t.personaId),
    indice("parola_di_ricerca", t.casaId),
    indice("parola_di_ricerca", t.societaId),
    check("parola_di_ricerca_di_chi", sql`num_nonnulls(${t.personaId}, ${t.casaId}, ${t.societaId}) = 1`),
  ],
);
