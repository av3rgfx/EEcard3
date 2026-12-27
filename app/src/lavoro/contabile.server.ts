import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { UUID } from "./case.server.ts";
import type { GiaIn, Rifiuto } from "./contabile.ts";
import { daLePagine, riceviUnaFoto, type EsitoDellaFoto } from "./foto.server.ts";
import { conIlPdf, IL_CONTENUTO, rispostaConIlPdf } from "./pdf-da-fuori.server.ts";

// La contabile del bonifico di ƎE (pezzo 6, sessione 6e; ARCHITECTURE.md, «Esiti della sessione 6e»). Si carica appena Sara la
// sceglie, prima di registrare: così un file sbagliato si scopre subito, e «Registra la consegna» manda solo il suo numero.
// Da lì in poi non cambia (migrazione 0030); una che non è servita la toglie il lavoro notturno (contabili.server.ts). Come si riceve, si
// controlla e si apre un PDF è in pdf-da-fuori.server.ts; come lo diventano le foto di un foglio, in foto.server.ts.

export type EsitoDellaContabile = { esito: "caricata"; id: string; giaIn: GiaIn | null } | { esito: "rifiutata"; perche: Rifiuto } | { esito: "non-trovata" };

const eDellAgenzia = async (db: Database, { agenziaId }: Operatore, casaId: string) =>
  UUID.test(casaId) && (await db.execute(sql`select 1 from casa where id = ${casaId} and agenzia_id = ${agenziaId}`)).rows.length > 0;

// «foto»: le pagine già mandate da lui, al posto del file.
export async function riceviLaContabile(
  db: Database,
  operatore: Operatore,
  casaId: string,
  corpo: ReadableStream<Uint8Array> | null,
  dichiarati: number | null,
  foto: string[] | null = null,
): Promise<EsitoDellaContabile> {
  if (!(await eDellAgenzia(db, operatore, casaId))) return { esito: "non-trovata" };
  const chi = operatore.accountDiLavoroId;
  return conIlPdf({ chi: { id: chi, banco: true }, corpo, dichiarati, daFoto: daLePagine(db, { daLavoroId: chi }, casaId, foto) }, async ({ impronta, aPezzi }) => {
    const id = crypto.randomUUID();
    await db.transaction(async (tx) => {
      await aPezzi(tx);
      await tx.execute(sql`
        insert into contabile_della_consegna (id, casa_id, agenzia_id, da_lavoro_id, contenuto, impronta)
        values (${id}, ${casaId}, ${operatore.agenziaId}, ${chi}, ${IL_CONTENUTO}, ${impronta})`);
    });
    return { esito: "caricata" as const, id, giaIn: await eGiaIn(db, operatore, id) };
  });
}

// Una foto di quel foglio, che aspetta le altre.
export async function riceviLaFotoDellaContabile(db: Database, operatore: Operatore, casaId: string, corpo: ReadableStream<Uint8Array> | null, dichiarati: number | null): Promise<EsitoDellaFoto> {
  if (!(await eDellAgenzia(db, operatore, casaId))) return { esito: "non-trovata" };
  return riceviUnaFoto(db, { daLavoroId: operatore.accountDiLavoroId }, casaId, { corpo, dichiarati });
}

// Lo stesso file, byte per byte, in una consegna già registrata dell'agenzia: di solito è il PDF del mese scorso, scelto per
// sbaglio. Si dice e non si ferma: un bonifico solo può pagare due case (fine del pezzo 6).
async function eGiaIn(db: Database, operatore: Operatore, id: string): Promise<GiaIn | null> {
  const { rows } = await db.execute<GiaIn>(sql`
    select c.via, c.civico, c.interno, c.comune, u.giorno, r.numero, r.anno
    from contabile_della_consegna nuova join contabile_della_consegna b on b.impronta = nuova.impronta and b.agenzia_id = nuova.agenzia_id
      join consegna u on u.id = b.consegna_id join casa c on c.id = u.casa_id left join ricevuta r on r.consegna_id = u.id
    where nuova.id = ${id} and nuova.agenzia_id = ${operatore.agenziaId} order by u.registrata_il desc limit 1`);
  return rows[0] ?? null;
}

// La contabile di una consegna, per chi la può aprire: chi lavora nella sua agenzia, o chi ha la ricevuta di quella consegna
// dal guardiano.
export async function rispostaConLaContabile(db: Database, { agenziaId }: Pick<Operatore, "agenziaId">, ricevutaId: string): Promise<Response | null> {
  if (!UUID.test(ricevutaId)) return null;
  const [riga] = (
    await db.execute<{ id: string; peso: number; numero: number; anno: number }>(sql`
      select b.id, octet_length(b.contenuto) as peso, r.numero, r.anno from ricevuta r join contabile_della_consegna b on b.consegna_id = r.consegna_id
      where r.id = ${ricevutaId} and r.agenzia_id = ${agenziaId}`)
  ).rows;
  return riga ? rispostaConIlPdf(db, { tabella: "contabile_della_consegna", id: riga.id, peso: riga.peso, nome: `Contabile-della-consegna-${String(riga.numero)}-${String(riga.anno)}` }) : null;
}
