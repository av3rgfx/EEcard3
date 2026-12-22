import { randomBytes } from "node:crypto";
import pg from "pg";
import { creaDatabase } from "../src/db.server";

// L'anno delle storie del pezzo 3, con le firme fra il 14 e il 29 gennaio: quello del prossimo 14 gennaio, oggi compreso.
// Il giorno in cui i dati dell'incarico sono scritti lo mette il database, con l'orologio vero, e non può venire dopo
// quello della firma.
const OGGI_A_ROMA = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
export const ANNO = String(Number(OGGI_A_ROMA.slice(0, 4)) + (OGGI_A_ROMA.slice(5) > "01-14" ? 1 : 0));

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
