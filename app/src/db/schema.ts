import { sql } from "drizzle-orm";
import { MOTIVI_DEL_FERMO } from "../accesso/motivi.ts";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Descrizione dei dati, scritta una volta (ARCHITECTURE.md, «Verifica operativa»); le parole sono quelle di GLOSSARY.md.
// Le fondamenta hanno solo le radici e i rapporti con le date («Dati e permessi»): ogni pezzo aggiunge le sue tabelle.
// Regola: ogni chiave esterna ha il suo indice, e il controllo diventa rosso se manca (docs/rules/BACKEND.md).
const indice = (tabella: string, colonna: AnyPgColumn) => index(`${tabella}_${colonna.name}_indice`).on(colonna);

const id = () => uuid("id").primaryKey().defaultRandom();
const creatoIl = (nome: string) => timestamp(nome, { withTimezone: true }).notNull().defaultNow();
// Un rapporto vale dal giorno «dal» al giorno «al» compresi; «al» vuoto vuol dire che dura ancora.
const dalAl = () => ({ dal: date("dal", { mode: "string" }).notNull(), al: date("al", { mode: "string" }) });
const alDopoDal = (nome: string, t: { dal: AnyPgColumn; al: AnyPgColumn }) =>
  check(nome, sql`${t.al} is null or ${t.al} >= ${t.dal}`);

export const agenzia = pgTable("agenzia", {
  id: id(),
  nome: text("nome").notNull(),
  creataIl: creatoIl("creata_il"),
});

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
  creataIl: creatoIl("creata_il"),
  },
  (t) => [indice("casa", t.agenziaId)],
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
  creataIl: creatoIl("creata_il"),
  },
  (t) => [
    indice("persona", t.agenziaId),
    // «Trova una persona» (1.4d): nome e cognome che cominciano con quello scritto, nei due ordini, senza leggere
    // tutta la tabella. Provvisoria fino alla ricerca del pezzo 2.
    index("persona_nome_cognome_indice").on(sql`lower(${t.nome} || ' ' || ${t.cognome}) text_pattern_ops`),
    index("persona_cognome_nome_indice").on(sql`lower(${t.cognome} || ' ' || ${t.nome}) text_pattern_ops`),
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
  },
  (t) => [indice("account_di_lavoro", t.agenziaId)],
);

// Rapporto di proprietà: chi possiede la casa, dal giorno al giorno.
export const proprieta = pgTable(
  "proprieta",
  {
    id: id(),
    casaId: uuid("casa_id")
      .notNull()
      .references(() => casa.id),
    personaId: uuid("persona_id")
      .notNull()
      .references(() => persona.id),
    ...dalAl(),
  },
  (t) => [alDopoDal("proprieta_al_dopo_dal", t), indice("proprieta", t.casaId), indice("proprieta", t.personaId)],
);

export const locazione = pgTable(
  "locazione",
  {
    id: id(),
    casaId: uuid("casa_id")
      .notNull()
      .references(() => casa.id),
    ...dalAl(),
  },
  (t) => [alDopoDal("locazione_al_dopo_dal", t), indice("locazione", t.casaId)],
);

// Ogni inquilino della locazione ha le sue date, dentro quelle della locazione.
export const inquilino = pgTable(
  "inquilino",
  {
    id: id(),
    locazioneId: uuid("locazione_id")
      .notNull()
      .references(() => locazione.id),
    personaId: uuid("persona_id")
      .notNull()
      .references(() => persona.id),
    ...dalAl(),
  },
  (t) => [
    alDopoDal("inquilino_al_dopo_dal", t),
    indice("inquilino", t.locazioneId),
    indice("inquilino", t.personaId),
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
    // «Ferma l'accesso» (1.4d): da quando ƎE ha fermato ogni modo di entrare. Chi, perché e quando stanno nei fatti
    // dell'accesso; vuoto vuol dire che l'accesso è aperto. Il database rifiuta una sessione nuova se è pieno.
    fermatoIl: timestamp("fermato_il", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("account_email_unica").on(t.email),
    // «Trova una persona»: l'email che comincia con quello scritto.
    index("account_email_inizio_indice").on(t.email.op("text_pattern_ops")),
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
// Oggi ci sono i fatti dell'accesso fatti al banco (1.4d): fermato, riaperto, recapito cambiato. Il cambio di recapito
// conserva quello di prima, così un avviso al vecchio recapito resta possibile (voce 2). Le voci, i tipi, i contenitori
// (casa, locazione) e chi li fa (persona cliente, Connetto da sé) si aggiungono con i pezzi che li creano.
export const fatto = pgTable(
  "fatto",
  {
    id: id(),
    // L'ora vera di ogni riga, non quella d'inizio della transazione: due fatti scritti insieme (un cambio di recapito
    // che riapre) restano nell'ordine in cui sono avvenuti.
    il: timestamp("il", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
    voce: text("voce", { enum: ["accesso"] }).notNull(),
    tipo: text("tipo", { enum: ["fermato", "riaperto", "recapito-cambiato"] }).notNull(),
    // Da dove arriva: piattaforma, banco, telefono, email, piano carta.
    fonte: text("fonte", { enum: ["piattaforma", "banco", "telefono", "email", "piano-carta"] }).notNull(),
    daLavoroId: uuid("da_lavoro_id")
      .notNull()
      .references(() => accountDiLavoro.id),
    // Il contenitore: la persona.
    personaId: uuid("persona_id")
      .notNull()
      .references(() => persona.id),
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
    indice("fatto", t.daLavoroId),
    check("fatto_voce_e_tipo", sql`${t.voce} = 'accesso' and ${t.tipo} in ('fermato', 'riaperto', 'recapito-cambiato')`),
    check("fatto_fonte", sql`${t.fonte} in ('piattaforma', 'banco', 'telefono', 'email', 'piano-carta')`),
    check(
      "fatto_accesso_completo",
      sql`${t.voce} <> 'accesso'
        or (${t.tipo} = 'fermato' and ${t.motivo} is not null and ${t.motivo} <> 'fermo-da-solo'
            and (${t.motivo} <> 'altro' or ${t.nota} is not null) and ${t.canale} is null)
        or (${t.tipo} = 'riaperto' and ${t.motivo} is not null and ${t.canale} is null)
        or (${t.tipo} = 'recapito-cambiato' and ${t.canale} is not null and ${t.dopo} is not null and ${t.motivo} is null)`,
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
