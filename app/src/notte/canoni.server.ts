import { sql } from "drizzle-orm";
import type { Compito } from "./notte.server.ts";

// Il canone del mese (scelta A; PRODUCT.md §10.3): per ogni locazione di una casa attiva, dal primo giorno di ogni mese,
// con canone e oneri in righe separate presi dalla locazione e la scadenza dal suo giorno (nei mesi più corti l'ultimo).
// - Il primo mese è il primo che scade dopo l'attivazione della casa e da quando l'affitto è cominciato: ciò che scadeva
//   prima, o quel giorno stesso, l'operatore lo inserisce «da prima di Connetto». Il mese che scade il primo giorno
//   dell'affitto c'è: «dal 1° febbraio, entro il 1°» comincia da febbraio.
// - Si aprono tutti i mesi dovuti che mancano, non solo l'ultimo: così una notte saltata si recupera.
// - Una locazione in corso senza decorrenza, giorno, canone o oneri «da inserire» si lascia: un mese senza le spese
//   direbbe all'inquilino un importo sbagliato. L'esito la conta, e il mese si apre quando il dato arriva. Sono gli stessi
//   dati senza i quali la casa non si attiva (funzione mancano_per_il_mese, migrazione 0019).
export const canoniDelMese: Compito = {
  nome: "canoni-del-mese",
  async fai(tx, oggi) {
    const { rows } = await tx.execute<{ aperti: number; lasciate: number }>(sql`
      with affitti as (
        select l.id, l.dal, l.al, l.canone, l.oneri, l.giorno_di_scadenza as giorno, c.attiva_dal,
          mancano_per_il_mese(l) = '{}' as pronto
        from casa c join locazione l on l.casa_id = c.id
        where c.attiva_dal <= ${oggi}::date
      ), mesi as (
        select a.id, a.dal, a.al, a.attiva_dal, m::date as mese,
          least(m::date + a.giorno - 1, (m + interval '1 month')::date - 1) as scadenza
        from affitti a cross join lateral generate_series(
          date_trunc('month', greatest(a.dal, a.attiva_dal)::timestamp), date_trunc('month', ${oggi}::date::timestamp), interval '1 month') m
        where a.pronto
      ), aperti as (
        insert into canone_del_mese (locazione_id, mese, scadenza)
        select x.id, x.mese, x.scadenza from mesi x
        where x.scadenza > x.attiva_dal and x.scadenza >= x.dal and (x.al is null or x.scadenza <= x.al)
          and not exists (select 1 from canone_del_mese k where k.locazione_id = x.id and k.mese = x.mese)
        on conflict (locazione_id, mese) do nothing
        returning id, locazione_id
      ), voci as (
        insert into riga_del_canone (canone_del_mese_id, voce, importo)
        select k.id, v.voce, v.importo
        from aperti k join affitti a on a.id = k.locazione_id
          cross join lateral (values ('canone', a.canone), ('oneri', a.oneri)) v(voce, importo)
        where v.importo > 0
      )
      select (select count(*)::int from aperti) as aperti,
        (select count(*)::int from affitti where not pronto and (al is null or al >= ${oggi}::date)) as lasciate`);
    return { quante: rows[0]?.aperti ?? 0, lasciate: rows[0]?.lasciate ?? 0 };
  },
};
