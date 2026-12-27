import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./db/schema.ts";

export type Database = NodePgDatabase<typeof schema> & { $client: pg.Pool };

// Collegamento a PostgreSQL 17 con Drizzle (ARCHITECTURE.md, «Verifica operativa»).
export function creaDatabase(indirizzo: string | undefined) {
  if (!indirizzo) {
    throw new Error("DATABASE_URL non è impostata: serve l'indirizzo di PostgreSQL 17");
  }
  // Senza compilare le richieste («jit»): PostgreSQL lo fa quando stima che una richiesta costi molto, e per la casa di un cliente
  // spendeva 200 ms a ogni apertura per una lettura che ne dura 2 (sessione 7e, misurato sui dati grandi). Qui sono tutte brevi.
  const pool = new pg.Pool({ connectionString: indirizzo, options: "-c jit=off" });
  // Un collegamento chiuso dal database (riavvio, manutenzione) non deve fermare l'app: il pool lo scarta e la richiesta
  // dopo ne apre uno nuovo. Nel registro solo il codice, mai l'errore intero, che porta l'indirizzo con la password
  // (ARCHITECTURE.md, «Registri»).
  const chiuso = (errore: Error & { code?: string }) => {
    console.error(`Collegamento al database chiuso: ${errore.code ?? "senza codice"}`);
  };
  pool.on("error", chiuso);
  // Il pool ascolta solo quelli fermi: per chi è a metà di una transazione si ascolta il collegamento, che di errori può darne due.
  pool.on("connect", (collegamento) => {
    collegamento.on("error", chiuso);
  });
  const db: Database = drizzle(pool, { schema });
  return { db, pool, chiudi: () => pool.end() };
}

export async function versionePrincipale(db: Database): Promise<number> {
  const risposta = await db.execute<{ server_version_num: string }>(sql`show server_version_num`);
  const numero = Number(risposta.rows[0]?.server_version_num);
  if (!Number.isInteger(numero)) {
    throw new Error("PostgreSQL non ha detto la sua versione");
  }
  return Math.floor(numero / 10000);
}

// Le migrazioni generate e quelle scritte a mano, nell'ordine, ciascuna una volta sola. Le applicano i programmi
// lanciati dal repository (comando unico, prove; dalla 1.6 la pubblicazione), non l'app costruita: la cartella
// si trova rispetto a questo file.
export const CARTELLA_MIGRAZIONI = fileURLToPath(new URL("../drizzle", import.meta.url));

export async function applicaMigrazioni(db: Database) {
  await migrate(db, { migrationsFolder: CARTELLA_MIGRAZIONI });
}
