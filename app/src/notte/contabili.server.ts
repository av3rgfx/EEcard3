import { sql } from "drizzle-orm";
import type { Compito } from "./notte.server.ts";

// Le contabili caricate e mai usate (sessione 6e): Sara ha scelto il file sbagliato, o ha chiuso la pagina prima di registrare.
// Dentro ci sono nomi e conti di una banca, quindi non restano; ma finché ci sono, la pagina della consegna avvisa che quel
// bonifico può essere già partito, e l'avviso deve superare un fine settimana e una festa (fine del pezzo 6). Quella di una
// consegna registrata non si cancella mai (migrazione 0030).
const GIORNI_DI_UNA_MAI_USATA = 7;
export const contabiliMaiUsate: Compito = {
  nome: "contabili-mai-usate",
  async fai(tx, oggi) {
    const { rowCount } = await tx.execute(sql`
      delete from contabile_della_consegna where consegna_id is null and (caricata_il at time zone 'Europe/Rome')::date < ${oggi}::date - ${GIORNI_DI_UNA_MAI_USATA}::integer`);
    return { quante: rowCount ?? 0 };
  },
};

// Le foto dei fogli (sessione 7j): quelle lasciate a metà, e quelle già diventate un PDF, che restavano solo per ripetere un invio dopo una rete
// caduta. Quelle di ieri si lasciano: chi manda a cavallo della notte finisce il suo documento.
export const fotoDeiFogli: Compito = {
  nome: "foto-dei-fogli",
  async fai(tx, oggi) {
    const { rowCount } = await tx.execute(sql`delete from pagina_fotografata where (inviata_il at time zone 'Europe/Rome')::date < ${oggi}::date - 1`);
    return { quante: rowCount ?? 0 };
  },
};
