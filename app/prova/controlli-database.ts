import { pushSchema } from "drizzle-kit/api";
import { drizzle } from "drizzle-orm/node-postgres";
import type pg from "pg";
import type { Database } from "../src/db.server.ts";

// Controlli sulla forma del database, usati dal comando unico dell'ambiente di prova e dalle prove.

// Il database costruito dalle migrazioni coincide con la descrizione dei dati? Restituisce le istruzioni che
// mancherebbero per farli coincidere: nessuna vuol dire che coincidono. Non cambia niente nel database.
export async function differenzeDallaDescrizione(db: Database, descrizione: Record<string, unknown>) {
  const silenzio = console.log;
  console.log = () => undefined; // drizzle-kit racconta ciò che legge; qui conta solo l'esito.
  try {
    // drizzle-kit legge il database da sé: gli basta il collegamento, senza la descrizione già caricata.
    const { statementsToExecute } = await pushSchema(descrizione, drizzle(db.$client));
    return statementsToExecute;
  } finally {
    console.log = silenzio;
  }
}

export type ChiaveSenzaIndice = { tabella: string; vincolo: string; colonne: string[] };

// Ogni chiave esterna ha il suo indice: un indice intero (non parziale) che comincia con le colonne della chiave,
// in qualsiasi ordine (ARCHITECTURE.md, «Velocità con molti utenti»; docs/rules/BACKEND.md).
export async function chiaviEsterneSenzaIndice(pool: pg.Pool): Promise<ChiaveSenzaIndice[]> {
  const risposta = await pool.query<ChiaveSenzaIndice>(`
    select c.conrelid::regclass::text as tabella, c.conname as vincolo,
      array(select a.attname::text from unnest(c.conkey) with ordinality k(numero, posto)
            join pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.numero order by k.posto) as colonne
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    where c.contype = 'f' and n.nspname = 'public'
      and not exists (
        select 1 from pg_index i
        where i.indrelid = c.conrelid and i.indpred is null
          and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(c.conkey)] @> c.conkey
          and (string_to_array(i.indkey::text, ' ')::int2[])[1:cardinality(c.conkey)] <@ c.conkey
      )
    order by 1, 2`);
  return risposta.rows;
}
