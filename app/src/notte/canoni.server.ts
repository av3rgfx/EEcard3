import { sql, type SQL } from "drizzle-orm";
import { meseDopo } from "../lavoro/correzione.ts";
import type { Compito } from "./notte.server.ts";

// Il canone del mese (scelta A; PRODUCT.md §10.3): per ogni locazione di una casa attiva, dal primo giorno di ogni mese,
// con canone e oneri in righe separate e la scadenza dal suo giorno (nei mesi più corti l'ultimo), quelli che valgono oggi
// per la locazione, anche dopo una correzione (funzione canone_in_vigore, migrazione 0023).
// - Il primo mese è il primo che scade dopo l'attivazione della casa e da quando l'affitto è cominciato: ciò che scadeva
//   prima, o quel giorno stesso, l'operatore lo inserisce «da prima di Connetto». Il mese che scade il primo giorno
//   dell'affitto c'è: «dal 1° febbraio, entro il 1°» comincia da febbraio.
// - Si aprono tutti i mesi dovuti che mancano, non solo l'ultimo: così una notte saltata si recupera.
// - Una locazione in corso senza decorrenza, giorno, canone o oneri «da inserire» si lascia: un mese senza le spese
//   direbbe all'inquilino un importo sbagliato. L'esito la conta, e il mese si apre quando il dato arriva. Sono gli stessi
//   dati senza i quali la casa non si attiva (funzione mancano_per_il_mese, migrazione 0019).
// - Le case a cui manca un mese si bloccano prima di leggere le cifre, come fa chi corregge il canone (bloccaLaCasa, in
//   src/lavoro/attivazione.server.ts), nell'ordine del loro id: una correzione in corso si aspetta, e il mese si apre con la
//   cifra nuova; una che arriva dopo trova il mese già aperto e lo corregge (sessione 5a). Servono due istruzioni: la
//   seconda legge ciò che chi aspettava ha appena scritto.
// - Il mese che viene si apre prima quando qualcuno lo paga in anticipo (sessione 5b, src/lavoro/incasso.server.ts): la
//   stessa regola fino a un altro mese e per una locazione sola, e la notte poi lo trova già fatto.
type Quali = { fino?: string | SQL; soloDi?: SQL };
export const mesiCheMancano = (oggi: string, { fino = oggi, soloDi }: Quali = {}) => sql`
  affitti as (
    select l.id, l.casa_id, l.dal, l.al, v.canone, v.oneri, v.giorno_di_scadenza as giorno, c.attiva_dal,
      mancano_per_il_mese(l) = '{}' as pronto
    from casa c join locazione l on l.casa_id = c.id cross join lateral canone_in_vigore(l.id) v
    where c.attiva_dal <= ${oggi}::date ${soloDi ? sql`and l.id = ${soloDi}` : sql``}
  ), mesi as (
    select x.* from (
      select a.*, m::date as mese, least(m::date + a.giorno - 1, (m + interval '1 month')::date - 1) as scadenza
      from affitti a cross join lateral generate_series(
        date_trunc('month', greatest(a.dal, a.attiva_dal)::timestamp), date_trunc('month', (${fino})::date::timestamp), interval '1 month') m
      where a.pronto) x
    where x.scadenza > x.attiva_dal and x.scadenza >= x.dal and (x.al is null or x.scadenza <= x.al)
      and not exists (select 1 from canone_del_mese k where k.locazione_id = x.id and k.mese = x.mese))`;

// Fino a che mese può scrivere chi lavora in agenzia: quello che viene, o il primo di un affitto che deve ancora cominciare, pagato alla firma.
// Se l'affitto comincia dopo il giorno in cui si paga («dal 15, entro il 5») il primo è il mese dopo; il giorno è quello in vigore, anche se è
// stato corretto (sessione 7f).
export const finoAlPrimoMese = (oggi: string, affitto: SQL) => sql`
  select greatest(${meseDopo(oggi)}::date, l.dal + case when v.giorno_di_scadenza < extract(day from l.dal) then interval '1 month' else interval '0' end)::date
  from locazione l cross join lateral canone_in_vigore(l.id) v where l.id = ${affitto}`;

// Apre i mesi che mancano, ognuno con le sue righe. Le case vanno bloccate prima.
export const apriIMesi = (oggi: string, quali: Quali, leCase: SQL) => sql`
  with ${mesiCheMancano(oggi, quali)}, aperti as (
    insert into canone_del_mese (locazione_id, mese, scadenza)
    select id, mese, scadenza from mesi where casa_id = any(${leCase})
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
    (select count(*)::int from affitti where not pronto and (al is null or al >= ${oggi}::date)) as lasciate`;

export const canoniDelMese: Compito = {
  nome: "canoni-del-mese",
  async fai(tx, oggi) {
    const { rows: bloccate } = await tx.execute<{ id: string }>(sql`
      with ${mesiCheMancano(oggi)}
      select id from casa where id in (select casa_id from mesi) order by id for no key update`);
    const { rows } = await tx.execute<{ aperti: number; lasciate: number }>(
      apriIMesi(oggi, {}, sql`${sql.param(bloccate.map((c) => c.id))}::uuid[]`),
    );
    return { quante: rows[0]?.aperti ?? 0, lasciate: rows[0]?.lasciate ?? 0 };
  },
};
