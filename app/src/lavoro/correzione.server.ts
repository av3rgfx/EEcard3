import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { IN_CORSO, riga } from "./case.server.ts";
import { leggiLaCorrezione, LUNGHEZZA_DEL_MOTIVO, stessiDati, type DatiDelCanone, type ErroriDellaCorrezione } from "./correzione.ts";

// «Correggi il canone» a casa attiva (pezzo 5, sessione 5a; PRODUCT.md §10.3 e §12, 22/12/2026; ARCHITECTURE.md, «Esiti
// della sessione 5a»): solo gli errori di copiatura dal contratto; un aumento ha la sua strada nel pezzo 11. Aggiunge una
// versione intera del canone, che vale per i mesi aperti e non pagati e per quelli che il lavoro notturno aprirà; quella di
// prima resta com'era. Tutto con la casa bloccata: due correzioni si mettono in fila, e il lavoro notturno aspetta.
export type EsitoCorrezione =
  | { esito: "corretta" }
  | { esito: "errori"; errori: ErroriDellaCorrezione }
  // Un altro operatore ha corretto dopo che questa pagina si era aperta: si rileggono i dati nuovi, e non si salva.
  | { esito: "cambiata" }
  // La casa non è ancora attiva, o le manca uno dei tre dati: si scrivono con «Modifica» o «Completa la locazione».
  | { esito: "non-si-corregge" }
  | { esito: "non-trovata" };

export async function correggiIlCanone(
  db: Database,
  operatore: Operatore,
  casaId: string,
  campi: Record<string, string>,
  oggi = oggiARoma(),
): Promise<EsitoCorrezione> {
  const { dati: nuovo, errori } = leggiLaCorrezione(campi);
  const motivo = riga(campi.motivo ?? "", LUNGHEZZA_DEL_MOTIVO);
  if (!motivo) errori.motivo = "manca";
  return db.transaction(async (tx) => {
    const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
    if (!casa) return { esito: "non-trovata" } as const;
    const [ora] = (
      await tx.execute<{ [dato in keyof DatiDelCanone]: number | null } & { id: string; versione: number }>(sql`
        select l.id, v.versione, v.canone, v.oneri, v.giorno_di_scadenza as "giornoDiScadenza"
        from (${IN_CORSO(casaId, operatore, oggi)}) l cross join lateral canone_in_vigore(l.id) v`)
    ).rows;
    if (casa !== "attiva" || !ora || ora.canone === null || ora.oneri === null || ora.giornoDiScadenza === null) {
      return { esito: "non-si-corregge" } as const;
    }
    if (campi.versione !== String(ora.versione)) return { esito: "cambiata" } as const;
    if (!nuovo || !motivo) return { esito: "errori", errori } as const;
    if (stessiDati(nuovo, { canone: ora.canone, oneri: ora.oneri, giornoDiScadenza: ora.giornoDiScadenza })) {
      return { esito: "errori", errori: { niente: "uguale" } } as const;
    }
    await tx.execute(sql`
      with nuova as (
        insert into versione_del_canone (locazione_id, versione, canone, oneri, giorno_di_scadenza, motivo, giorno, da_lavoro_id)
        values (${ora.id}, ${ora.versione + 1}, ${nuovo.canone}, ${nuovo.oneri}, ${nuovo.giornoDiScadenza}, ${motivo}, ${oggi}::date,
          ${operatore.accountDiLavoroId})
        returning id, locazione_id)
      insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, versione_del_canone_id)
      select 'canone', 'canone-corretto', 'banco', ${operatore.accountDiLavoroId}, locazione_id, id from nuova`);
    // I mesi aperti che si correggono: uno già pagato resta com'era (sessione 5b), e il trigger mese_corretto_valido lo
    // rifiuta comunque.
    await tx.execute(sql`
      insert into mese_corretto (canone_del_mese_id, versione_id)
      select k.id, v.id from canone_del_mese k join versione_del_canone v on v.locazione_id = k.locazione_id and v.versione = ${ora.versione + 1}
      where k.locazione_id = ${ora.id} and mese_si_corregge(k.id, ${nuovo.canone + nuovo.oneri})`);
    return { esito: "corretta" } as const;
  });
}
