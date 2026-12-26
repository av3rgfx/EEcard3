import type pg from "pg";

// Gli IBAN inventati delle prove (sessione 7d): le due cifre di controllo sono giuste, ma la banca non esiste. Il codice ABI
// 99999 non è di nessuna, e nemmeno lo sportello: un IBAN di queste prove non può essere di una persona vera.
const BANCA = "X9999999999";

// Dodici caratteri al massimo per il numero del conto: «MARTA 1» diventa «0000000MARTA1».
export const ibanInventato = (conto: string) => conLeCifre(`${BANCA}${conto.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(-12).padStart(12, "0")}`);
// Con le due cifre giuste davanti a qualunque resto: anche a uno che non ha la forma di un IBAN italiano.
export function conLeCifre(resto: string) {
  const numeri = `${resto}IT00`.replace(/[A-Z]/g, (c) => String(parseInt(c, 36)));
  return `IT${String(98n - (BigInt(numeri) % 97n)).padStart(2, "0")}${resto}`;
}

// Un conto scritto senza passare dalle pagine: di una persona o di una società con chi la rappresenta, davanti a un operatore; senza
// nessuno dei due è quello di ƎE. Ogni chiamata è un cambio in più.
type DiChi = { persona: string } | { societa: string; davanti: string } | "ƎE";
export async function contoInventato(pool: pg.Pool, agenzia: string, di: DiChi, { iban, intestatario, giorno, da }: { iban: string; intestatario: string; giorno: string; da: string }) {
  const [persona, societa, davanti] = di === "ƎE" ? [null, null, null] : "persona" in di ? [di.persona, null, di.persona] : [null, di.societa, di.davanti];
  const base = di === "ƎE" ? [null, null, "Il contratto del conto", "Chi mantiene Connetto"] : ["foglio-della-banca", da, null, null];
  const { rows } = await pool.query<{ id: string }>(
    `insert into conto_bancario (agenzia_id, persona_id, societa_id, davanti_persona_id, iban, intestatario, giorno, verificato_con, da_lavoro_id, verifica, scritto_da, numero)
     select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1 + coalesce((select max(k.numero) from conto_bancario k where k.agenzia_id = $1 and (k.persona_id, k.societa_id) is not distinct from ($2::uuid, $3::uuid)), 0)
     returning id`,
    [agenzia, persona, societa, davanti, iban, intestatario, giorno, ...base],
  );
  return rows[0]?.id ?? "";
}
