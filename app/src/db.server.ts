import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";

// Collegamento a PostgreSQL 17 con Drizzle (ARCHITECTURE.md, «Verifica operativa»).
export function creaDatabase(indirizzo: string | undefined) {
  if (!indirizzo) {
    throw new Error("DATABASE_URL non è impostata: serve l'indirizzo di PostgreSQL 17");
  }
  const pool = new pg.Pool({ connectionString: indirizzo });
  return { db: drizzle(pool), chiudi: () => pool.end() };
}

export async function versionePrincipale(db: NodePgDatabase): Promise<number> {
  const risposta = await db.execute<{ server_version_num: string }>(sql`show server_version_num`);
  const numero = Number(risposta.rows[0]?.server_version_num);
  if (!Number.isInteger(numero)) {
    throw new Error("PostgreSQL non ha detto la sua versione");
  }
  return Math.floor(numero / 10000);
}
