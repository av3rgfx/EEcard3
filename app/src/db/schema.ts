import { sql } from "drizzle-orm";
import { type AnyPgColumn, check, date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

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

// La persona cliente; il suo account per entrare arriva con l'accesso (pezzo 1.4).
export const persona = pgTable(
  "persona",
  {
  id: id(),
  agenziaId: uuid("agenzia_id")
    .notNull()
    .references(() => agenzia.id),
  nome: text("nome").notNull(),
  cognome: text("cognome").notNull(),
  email: text("email"),
  cellulare: text("cellulare"),
  creataIl: creatoIl("creata_il"),
  },
  (t) => [indice("persona", t.agenziaId)],
);

// L'account di lavoro dell'operatore, a parte dalle persone cliente; la passkey arriva con l'accesso (pezzo 1.4).
export const accountDiLavoro = pgTable(
  "account_di_lavoro",
  {
  id: id(),
  agenziaId: uuid("agenzia_id")
    .notNull()
    .references(() => agenzia.id),
  nome: text("nome").notNull(),
  cognome: text("cognome").notNull(),
  email: text("email").notNull().unique(),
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
