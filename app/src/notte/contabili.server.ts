import { sql } from "drizzle-orm";
import type { Compito } from "./notte.server.ts";

// Le contabili caricate e mai usate (sessione 6e): Sara ha scelto il file sbagliato, o ha chiuso la pagina prima di registrare.
// Dentro ci sono nomi e conti di una banca: si tolgono dopo un giorno intero, quando nessun modulo può essere ancora aperto a
// metà. Quella di una consegna registrata non si cancella mai (migrazione 0030).
export const contabiliMaiUsate: Compito = {
  nome: "contabili-mai-usate",
  async fai(tx, oggi) {
    const { rowCount } = await tx.execute(sql`
      delete from contabile_della_consegna where consegna_id is null and (caricata_il at time zone 'Europe/Rome')::date < ${oggi}::date - 1`);
    return { quante: rowCount ?? 0 };
  },
};
