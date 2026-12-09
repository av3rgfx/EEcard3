import { randomBytes } from "node:crypto";
import pg from "pg";
import { creaDatabase } from "../src/db.server";

// Un database nuovo e vuoto per ogni file di prove, cancellato alla fine: le prove non si pestano i piedi.
export async function databaseVuoto() {
  const indirizzo = process.env.DATABASE_URL;
  if (!indirizzo) throw new Error("DATABASE_URL non è impostata: serve l'indirizzo di PostgreSQL 17");
  const nome = `eecard_prova_${randomBytes(4).toString("hex")}`;
  const amministrazione = new pg.Client({ connectionString: indirizzo });
  await amministrazione.connect();
  await amministrazione.query(`create database ${nome}`);
  await amministrazione.end();

  const url = new URL(indirizzo);
  url.pathname = `/${nome}`;
  const collegamento = creaDatabase(url.toString());
  return {
    ...collegamento,
    url: url.toString(),
    async chiudi() {
      await collegamento.chiudi();
      const fine = new pg.Client({ connectionString: indirizzo });
      await fine.connect();
      await fine.query(`drop database if exists ${nome} with (force)`);
      await fine.end();
    },
  };
}
