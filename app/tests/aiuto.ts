import { randomBytes } from "node:crypto";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { caricaViaDeiTigli } from "../prova/via-dei-tigli";
import { creaDatabase, type Database } from "../src/db.server";

// L'anno delle storie del pezzo 3, con le firme fra il 14 e il 29 gennaio: quello del prossimo 14 gennaio, oggi compreso.
// Il giorno in cui i dati dell'incarico sono scritti lo mette il database, con l'orologio vero, e non può venire dopo
// quello della firma.
const OGGI_A_ROMA = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
export const ANNO = String(Number(OGGI_A_ROMA.slice(0, 4)) + (OGGI_A_ROMA.slice(5) > "01-14" ? 1 : 0));

// Dove l'app posa per un momento le contabili che arrivano. Ogni file di prove ha la sua cartella: quelle di un altro, che gira nello stesso
// momento, non sono «lasciate in sospeso» (sessione 7h). Da chiamare all'inizio del file; «via» alla fine.
export function contabiliInArrivo() {
  const [prima, cartella] = [process.env.TMPDIR, mkdtempSync(join(tmpdir(), "eecard3-in-arrivo-"))];
  process.env.TMPDIR = cartella;
  return {
    inSospeso: () => readdirSync(cartella).filter((nome) => nome.startsWith("connetto-contabile-")),
    via: () => {
      if (prima === undefined) delete process.env.TMPDIR;
      else process.env.TMPDIR = prima;
      rmSync(cartella, { recursive: true, force: true });
    },
  };
}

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

// Via dei Tigli 14 in un database fermo a una migrazione prima della 0035 (sessione 7d): i dati di prova si scrivono con la descrizione di
// oggi, e lì queste tre colonne non ci sono ancora. Nascono per scriverli e se ne vanno subito: resta il database com'era.
export async function viaDeiTigliDiPrima({ db, pool }: { db: Database; pool: pg.Pool }) {
  await pool.query("alter table dove_si_paga add column conto_id uuid, add column come text; alter table informativa add column come text");
  await caricaViaDeiTigli(db);
  await pool.query("alter table dove_si_paga drop column conto_id, drop column come; alter table informativa drop column come");
}
