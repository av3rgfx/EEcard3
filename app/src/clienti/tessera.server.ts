import { sql, type SQL, type SQLWrapper } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import type { TesseraLetta } from "./tessera.ts";

// Le tessere della persona, dalla prima adesione: le sue, e quelle delle società che rappresenta o ha rappresentato, con
// le date. Quali vede oggi lo decide il guardiano (funzione «cliente» di src/guardiano/guardiano.server.ts). È un pezzo
// della richiesta che legge chi è entrato (src/accesso/sessione.server.ts): il telaio dei clienti mostra la tessera in
// ogni pagina, e così non serve una richiesta in più. La ragione sociale si cerca per codice (velocità, come nel guardiano).
export const tessereInSql = (personaId: SQLWrapper): SQL<TesseraLetta[]> => sql<TesseraLetta[]>`(
  select coalesce(json_agg(json_build_object('codice', x.codice, 'ruolo', x.ruolo, 'giorno', x.giorno,
    'societaId', x.societa_id, 'ragioneSociale', x.ragione_sociale, 'firmataDaTe', x.firmata_da_persona_id = ${personaId},
    'rappresenta', x.rappresenta) order by x.giorno, x.creata_il, x.id), '[]')
  from (
    select ad.id, ad.creata_il, ad.ruolo, ad.giorno, (select t.codice from tessera t where t.adesione_id = ad.id) as codice,
      ad.societa_id, ad.firmata_da_persona_id, null::text as ragione_sociale, null::json as rappresenta
    from adesione ad where ad.persona_id = ${personaId}
    union all
    select ad.id, ad.creata_il, ad.ruolo, ad.giorno, (select t.codice from tessera t where t.adesione_id = ad.id),
      ad.societa_id, ad.firmata_da_persona_id, (select s.ragione_sociale from societa s where s.id = ad.societa_id),
      (select json_agg(json_build_object('dal', rp.dal, 'al', rp.al)) from rappresentante rp
        where rp.societa_id = ad.societa_id and rp.persona_id = ${personaId})
    from adesione ad where ad.societa_id in (select rp.societa_id from rappresentante rp where rp.persona_id = ${personaId})
  ) x)`;

// Il benvenuto una volta per account (scelta I): una sola istruzione che lo cerca non visto e lo segna, così di due
// aperture insieme, o da due dispositivi, una sola lo mostra. Dice se tocca a questa.
export async function apriIlBenvenuto(db: Database, accountId: string): Promise<boolean> {
  const preso = await db.execute(sql`
    update account set benvenuto_visto_il = now() where id = ${accountId} and benvenuto_visto_il is null returning id`);
  return (preso.rowCount ?? 0) > 0;
}

// Il mese da cui le ricevute stanno in Connetto (DESIGN.md, «Prima di novembre 2026 le ricevute sono quelle di carta…»,
// con il mese d'inizio della casa): il primo canone del mese, con la regola del lavoro notturno
// (src/notte/canoni.server.ts), delle locazioni che oggi riguardano la persona o una società che rappresenta oggi, anche
// quelle che cominciano fra poco. Conta dal giorno del suo rapporto: chi entra in un affitto già in corso, e la casa non la
// vede ancora, non legge da quando ƎE la segue (§10.7); con l'ingresso ancora da scrivere, niente mese. Null se non ce n'è.
// Il giorno è quello che vale oggi (canone_in_vigore); un mese già aperto conta con la scadenza più tarda fra quella con
// cui si è aperto e quella corretta: non si chiude più, e le sue ricevute staranno qui (sessione 5a).
// «primaDiCarta»: il suo rapporto è cominciato prima di quel mese, quindi può avere ricevute di carta.
// Dà una riga sola: si legge con le ricevute dell'anno aperto (src/guardiano/ricevute-del-cliente.server.ts).
// «daEE» e «daChiPossiede»: in quelle case il canone si è mai pagato a ƎE, e a chi le possiede (sessione 7h): solo ƎE ha dato ricevute di carta.
export type InizioDelleRicevute = { mese: string; primaDiCarta: boolean; daEE: boolean; daChiPossiede: boolean } | null;
export function inizioDelleRicevuteInSql(personaId: string, oggi: string): SQL {
  const inCorso = sql`(r.al is null or r.al >= ${oggi}::date)`;
  // Gli elenchi con «any(array(…))»: il database li legge prima e poi va per indice (prova/velocita.ts).
  const societa = sql`any(array(select rp.societa_id from rappresentante rp
    where rp.persona_id = ${personaId} and rp.dal <= ${oggi}::date and (rp.al is null or rp.al >= ${oggi}::date)))`;
  return sql`
    with suoi as (
      select r.casa_id, null::uuid as locazione_id, r.dal from proprieta r where r.persona_id = ${personaId} and ${inCorso}
      union all select r.casa_id, null, r.dal from proprieta r where r.societa_id = ${societa} and ${inCorso}
      union all select null, r.locazione_id, r.dal from inquilino r where r.persona_id = ${personaId} and r.dal is not null and ${inCorso}
      union all select null, r.locazione_id, r.dal from inquilino r where r.societa_id = ${societa} and r.dal is not null and ${inCorso}
    ), sue as (
      select l.id, l.casa_id, x.dal as suo_dal, greatest(l.dal, x.dal) as dal, l.al, v.giorno_di_scadenza, (select c.attiva_dal from casa c where c.id = l.casa_id) as attiva_dal
      from suoi x cross join lateral (
        select * from locazione l where l.casa_id = x.casa_id
        union all select * from locazione l where l.id = x.locazione_id) l
        cross join lateral canone_in_vigore(l.id) v
    ), inizi as (
      select l.id, l.casa_id, l.suo_dal, l.al, l.attiva_dal, l.dal, date_trunc('month', greatest(l.dal, l.attiva_dal)::timestamp) as mese, l.giorno_di_scadenza as giorno
      from sue l where l.attiva_dal is not null and (l.al is null or l.al >= l.attiva_dal)
    ), primi as (
      select casa_id, suo_dal, al, case when s.scadenza > attiva_dal and (dal is null or s.scadenza >= dal) then mese else mese + interval '1 month' end::date as mese
      from inizi cross join lateral (
        select greatest(least(mese::date + coalesce(giorno, 1) - 1, (mese + interval '1 month')::date - 1),
          (select k.scadenza from canone_del_mese k where k.locazione_id = inizi.id and k.mese = inizi.mese::date)) as scadenza) s)
    select min(mese)::text as mese, min(suo_dal) < min(mese) as "primaDiCarta",
      coalesce(bool_or(exists (select from incarico i where i.casa_id = primi.casa_id and i.dove_paga is distinct from 'bonifico-proprietario')), false) as "daEE",
      coalesce(bool_or(exists (select from incarico i where i.casa_id = primi.casa_id and i.dove_paga = 'bonifico-proprietario')), false) as "daChiPossiede"
    from primi where al is null or al >= mese`;
}
