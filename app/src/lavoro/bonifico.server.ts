import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { finoAlPrimoMese, mesiCheMancano } from "../notte/canoni.server.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { cosaImpedisceIlBonifico, forseGiaContati, GIORNI_DEGLI_STESSI_SOLDI, GIORNI_INDIETRO, leggiLArrivo, type CampiDelBonifico, type ImpedimentoDelBonifico, type SoldiScritti } from "./bonifico.ts";
import { UUID } from "./case.server.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import type { GiaPagato } from "./incasso.ts";
import {
  avvisaDelPagamento,
  chiLiHaPagati,
  eAppenaEntrata,
  importoScritto,
  mesiScelti,
  registratoIn,
  registratoInJson,
  scriviLIncasso,
  valido,
  type DiChi,
  type MeseDellIncasso,
  type Registrato,
} from "./incasso.server.ts";
import { parteDellAgenzia } from "./persone.server.ts";
import { conLaSuaRicevuta, type SenzaRicevuta } from "./ricevuta.server.ts";
import { registratoAdesso, unaVoltaSola } from "./una-volta-sola.server.ts";

// «Registra il bonifico», arrivato sul conto di ƎE (pezzo 7, sessione 7b; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione
// 7b»). È un incasso come quello al banco: le tre difese, la divisione sui mesi, la ricevuta numerata e la consegna sono le stesse
// (incasso.server.ts). Di diverso ha chi paga, il giorno, il di meno e la domanda «questi soldi li ho già contati?», che qui si
// rilegge con la casa e chi paga bloccati. Non conta nei contanti della giornata.
// Ogni lettura tocca solo l'agenzia di chi lavora; ciò che non c'è e ciò che non è suo danno la stessa risposta.

// «locazioneId»: l'affitto, se nella stessa casa ne ha avuti più d'uno. Null: quello di oggi, se no il più recente.
// «societaId»: per quale società paga, se la rappresenta. Null: la persona, se è in quell'affitto; se no la sua società.
export type DelBonifico = DiChi & { locazioneId: string | null; societaId: string | null };

const rappresentaOggi = (oggi: string) => sql`r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)`;

// Chi paga è un inquilino di quell'affitto, anche già finito o non ancora cominciato (scelta D), o la società inquilina che
// rappresenta oggi. Le date non contano: il bonifico dell'ultimo mese può arrivare dopo l'uscita.
const chiPaga = (operatore: Operatore, { personaId, casaId, locazioneId, societaId }: Omit<DelBonifico, "modulo">, oggi: string) => sql`
  select x.persona_id, x.societa_id, x.locazione_id, x.dal, x.al, parte.chi
  from locazione l join inquilino x on x.locazione_id = l.id
    cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
  where l.casa_id = ${casaId} and l.agenzia_id = ${operatore.agenziaId} and (${locazioneId}::uuid is null or l.id = ${locazioneId}::uuid)
    and (${societaId}::uuid is null or x.societa_id = ${societaId}::uuid)
    and (x.persona_id = ${personaId} or x.societa_id in (select r.societa_id from rappresentante r where r.persona_id = ${personaId}::uuid and ${rappresentaOggi(oggi)}))
  order by (${locazioneId}::uuid is not null and x.persona_id is null), (x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)) desc nulls last, l.dal desc nulls last, x.persona_id nulls last, x.creato_il, x.id
  limit 1`;

// Gli affitti della casa; e, fra questi inquilini, le persone e chi rappresenta oggi le società.
const affittiDi = (casa: string) => sql`(select id from locazione where casa_id = ${casa})`;
const lePersone = (inquilini: SQL, oggi: string) => sql`
  select d.persona_id as id, d.da, d.fino from ${inquilini} d where d.persona_id is not null
  union all select r.persona_id, d.da, d.fino from ${inquilini} d join rappresentante r on r.societa_id = d.societa_id and ${rappresentaOggi(oggi)}`;
// Due affitti della stessa casa con qualcuno in comune: chi ci abita ancora non è uscito, anche se adesso l'affitto è della sua società.
// Senza nessuno in comune, chi esce e chi entra dopo non si sono mai incontrati.
const gente = (affitto: SQL, oggi: string) => sql`(
  select coalesce(g.persona_id, g.societa_id) from inquilino g where g.locazione_id = ${affitto}
  union all select r.persona_id from inquilino g join rappresentante r on r.societa_id = g.societa_id and ${rappresentaOggi(oggi)} where g.locazione_id = ${affitto})`;
const inComune = (uno: SQL, altro: SQL, oggi: string) => sql`(${uno} = ${altro} or exists (${gente(uno, oggi)} intersect ${gente(altro, oggi)}))`;
// Fra quali giorni i bonifici di un affitto possono essere dell'inquilino «x»: da poco prima che entri a poco dopo che esce. Quelli del
// suo affitto anche molto prima, perché il primo mese si paga spesso alla firma. Se il giorno d'ingresso è ancora vuoto vale quello in cui
// comincia il suo affitto «l» (sessione 7e); se manca anche quello, solo i soldi del suo affitto.
const daQuando = (affitto: SQL) => sql`case when x.locazione_id = ${affitto} then '-infinity' else coalesce(x.dal, l.dal) - ${GIORNI_DEGLI_STESSI_SOLDI}::integer end`;
const finoAQuando = sql`coalesce(x.al + ${GIORNI_DEGLI_STESSI_SOLDI}::integer, 'infinity')`;

type Situazione = Indirizzo & {
  personaId: string | null;
  societaId: string | null;
  locazioneId: string;
  chi: string;
  // Di chi paga: per dire «finito il …» o «comincia il …».
  dal: string;
  al: string | null;
  // La casa è attiva e l'incarico in vigore, firmato da tutti, fa passare i soldi da ƎE: in agenzia o sul suo conto.
  siRegistra: boolean;
  dovePaga: "agenzia" | "bonifico-ee" | "bonifico-proprietario" | null;
  versione: number | null;
  parziali: boolean;
  // Entro quanti giorni dall'arrivo ƎE consegna.
  termine: number | null;
  appenaEntrata: boolean;
  // Ha, o ha avuto, un mese suo da pagare: se no non si dice che sono tutti pagati.
  haMesi: boolean;
  mesi: MeseDellIncasso[];
  scritti: SoldiScritti[];
};

// Quanto indietro si guardano i soldi già scritti: l'anno in cui può cadere il giorno d'arrivo, più i giorni della domanda. Quelli
// dei mesi ancora aperti si leggono tutti, di qualunque giorno.
const INDIETRO = GIORNI_INDIETRO + GIORNI_DEGLI_STESSI_SOLDI;
// Di chi è uscito prima degli altri inquilini, solo i mesi fino alla sua uscita.
const entroLUscita = (mese: string) => sql.raw(`coalesce(${mese} <= (select al from paga), true)`);
const aRoma = (quando: string) => sql.raw(`(${quando} at time zone 'Europe/Rome')::date`);
const situazione = (operatore: Operatore, di: Omit<DelBonifico, "modulo">, oggi: string) => sql`
  with paga as (${chiPaga(operatore, di, oggi)}),
    -- Chi paga, chi abita con lui, anche una società che oggi nessuno rappresenta, e le società che rappresentano oggi: sull'estratto conto
    -- i loro bonifici si confondono. «offset 0»: le società si cercano persona per persona, con l'indice; senza, il database legge tutti i
    -- rappresentanti.
    inquilini as (
      select x.persona_id, x.societa_id, ${daQuando(sql`paga.locazione_id`)} as da, ${finoAQuando} as fino
      from paga join locazione l on l.casa_id = ${di.casaId} and ${inComune(sql`l.id`, sql`paga.locazione_id`, oggi)} join inquilino x on x.locazione_id = l.id),
    persone as (select ${di.personaId}::uuid as id, '-infinity'::date as da, 'infinity'::date as fino union all ${lePersone(sql`inquilini`, oggi)}),
    insieme as (
      select id as persona_id, null::uuid as societa_id, da, fino from persone
      union all select null, societa_id, da, fino from inquilini where societa_id is not null
      union all select null, r.societa_id, p.da, p.fino from persone p cross join lateral (select r.societa_id from rappresentante r where r.persona_id = p.id and ${rappresentaOggi(oggi)} offset 0) r),
    ${mesiCheMancano(oggi, { fino: finoAlPrimoMese(oggi, sql`(select locazione_id from paga)`), soloDi: sql`(select locazione_id from paga)` })},
    aperti as (
      select k.id, k.mese, t.scadenza, t.dovuto, t.pagato, k.aggiunto_il
      from canone_del_mese k cross join lateral conto_del_mese(k.id) t
      where k.locazione_id = (select locazione_id from paga) and ${entroLUscita("k.mese")} and t.pagato < t.dovuto),
    -- I soldi già scritti per questa casa, di chiunque, su tutti e due i conti; e i bonifici per le altre case di chi è «insieme», a nome
    -- di chiunque, nei giorni in cui può essere stato lui; quelli a nome suo sempre.
    soldi as (
      select i.id, i.mezzo as come, i.giorno as arrivato, ${aRoma("i.registrato_il")} as scritto, i.registrato_il as il, i.importo, i.locazione_id,
        i.persona_id, i.societa_id, i.da_lavoro_id, i.id as incasso_id, null::uuid as arrivo_id
      from incasso i
      where i.locazione_id in ${affittiDi(di.casaId)}
        and (i.giorno > ${oggi}::date - ${INDIETRO}::integer or i.id in (select p.incasso_id from aperti a join parte_dell_incasso p on p.canone_del_mese_id = a.id))
      union all
      select i.id, i.mezzo, i.giorno, ${aRoma("i.registrato_il")}, i.registrato_il, i.importo, i.locazione_id, i.persona_id, i.societa_id, i.da_lavoro_id, i.id, null
      from incasso i
      where i.id in (
        select y.id from insieme n join inquilino x on (x.persona_id = n.persona_id or x.societa_id = n.societa_id)
          join locazione l on l.id = x.locazione_id and l.casa_id <> ${di.casaId} join locazione w on w.casa_id = l.casa_id and ${inComune(sql`w.id`, sql`l.id`, oggi)} join incasso y on y.locazione_id = w.id
        where y.mezzo = 'bonifico' and y.giorno > ${oggi}::date - ${INDIETRO}::integer and y.giorno > n.da and y.giorno < n.fino
          and (y.giorno > ${daQuando(sql`y.locazione_id`)} and y.giorno < ${finoAQuando} or y.persona_id = n.persona_id or y.societa_id = n.societa_id))
      union all
      select a.id, 'a-chi-possiede', a.accreditato_il, ${aRoma("a.registrato_il")}, a.registrato_il, a.importo, a.locazione_id, a.persona_id, a.societa_id, a.da_lavoro_id, null, a.id
      from arrivo a
      where a.locazione_id in ${affittiDi(di.casaId)}
        and (a.registrato_il > ${oggi}::date - ${INDIETRO}::integer or a.id in (select p.arrivo_id from aperti x join parte_dell_incasso p on p.canone_del_mese_id = x.id))
      union all
      select c.id, 'mandato', c.giorno, ${aRoma("c.registrata_il")}, c.registrata_il, c.importo, null, c.persona_id, c.societa_id, c.da_lavoro_id, null, null
      from consegna c
      where c.casa_id = ${di.casaId} and c.mezzo = 'bonifico' and c.giorno > ${oggi}::date - ${INDIETRO}::integer)
  select paga.persona_id as "personaId", paga.societa_id as "societaId", paga.locazione_id as "locazioneId", paga.chi, paga.dal, paga.al,
    c.via, c.civico, c.interno, c.comune,
    coalesce(c.attiva_dal <= ${oggi}::date and i.dove_paga in ('agenzia', 'bonifico-ee') and incarico_firmato_da_tutti(c.id, ${oggi}::date), false) as "siRegistra",
    i.dove_paga as "dovePaga", i.versione, coalesce(i.parziali, false) as parziali, i.termine_giorni as termine, ${eAppenaEntrata(sql`paga.dal`, oggi)} as "appenaEntrata",
    exists (select from canone_del_mese k where k.locazione_id = paga.locazione_id and k.mese + interval '1 month' > paga.dal and ${entroLUscita("k.mese")}) as "haMesi",
    (select coalesce(json_agg(m order by m.mese), '[]') from (
      select a.mese, a.scadenza, a.dovuto, a.pagato, true as aperto, v.canone, v.oneri, a.aggiunto_il as "daPrima"
      from aperti a cross join lateral (select canone, oneri from versioni_del_mese(a.id) order by posto desc limit 1) v
      union all
      select mese, scadenza, canone + oneri, 0, false, canone, oneri, null from mesi where ${entroLUscita("mese")}) m) as mesi,
    (select coalesce(json_agg(json_build_object('id', x.id, 'come', x.come, 'arrivato', x.arrivato, 'scritto', x.scritto, 'importo', x.importo,
        'mesi', case when x.come = 'mandato'
          then (select coalesce(json_agg(distinct k.mese order by k.mese), '[]') from incasso y join parte_dell_incasso p on p.incasso_id = y.id join canone_del_mese k on k.id = p.canone_del_mese_id where y.consegna_id = x.id)
          else (select coalesce(json_agg(k.mese order by k.mese), '[]') from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id where p.incasso_id = x.incasso_id or p.arrivo_id = x.arrivo_id) end,
        'stessoAffitto', coalesce(x.locazione_id = paga.locazione_id, false), 'chi', parte.chi, 'da', d.nome || ' ' || d.cognome,
        'altraCasa', (select json_build_object('via', q.via, 'civico', q.civico, 'interno', q.interno, 'comune', q.comune) from locazione l join casa q on q.id = l.casa_id where l.id = x.locazione_id and q.id <> c.id),
        'ricevuta', case when r.id is not null then json_build_object('numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto) end)
        order by coalesce(x.arrivato, x.scritto) desc, x.il desc), '[]')
      from soldi x cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
        left join account_di_lavoro d on d.id = x.da_lavoro_id left join ricevuta r on r.incasso_id = x.incasso_id) as scritti
  from paga join casa c on c.id = ${di.casaId}
    left join lateral (select versione, dove_paga, parziali, termine_giorni from incarico where casa_id = c.id order by versione desc limit 1) i on true`;

export type PaginaDelBonifico = Omit<Situazione, "personaId" | "societaId">;
const delBonifico = (di: DelBonifico) => valido(di) && [di.locazioneId, di.societaId].every((id) => id === null || UUID.test(id));

// La pagina: i mesi che può pagare e i soldi già scritti, o il bonifico già registrato con questo modulo. Una richiesta sola; null se la persona non è, e non è stata, in affitto in questa casa.
export async function bonificoDaRegistrare(db: Database, operatore: Operatore, di: DelBonifico, oggi = oggiARoma()): Promise<{ registrato: Registrato } | { registrato: null; daPagare: PaginaDelBonifico } | null> {
  if (!delBonifico(di)) return null;
  const [riga] = (
    await db.execute<{ registrato: Registrato | null; daPagare: Situazione | null }>(sql`
      select ${registratoInJson(operatore, di)} as registrato,
        (select to_json(s) from (${situazione(operatore, di, oggi)}) s) as "daPagare"`)
  ).rows;
  if (riga?.registrato) return { registrato: riga.registrato };
  if (!riga?.daPagare) return null;
  const { locazioneId, chi, dal, al, via, civico, interno, comune, siRegistra, dovePaga, versione, parziali, termine, appenaEntrata, haMesi, mesi, scritti } = riga.daPagare;
  return { registrato: null, daPagare: { locazioneId, chi, dal, al, via, civico, interno, comune, siRegistra, dovePaga, versione, parziali, termine, appenaEntrata, haMesi, mesi, scritti } };
}

export type EsitoDelBonifico =
  // Anche lo stesso modulo inviato di nuovo.
  | { esito: "registrato" }
  | { esito: "gia-pagato"; mesi: GiaPagato[] }
  | { esito: "cambiato"; mesi: GiaPagato[] }
  // Potrebbero essere soldi già scritti: serve la risposta per ognuna di queste righe.
  | { esito: "altri-soldi"; scritti: SoldiScritti[] }
  | { esito: "impedito"; impedimento: ImpedimentoDelBonifico }
  | { esito: "non-si-registra" }
  | SenzaRicevuta
  | { esito: "non-trovata" };

export async function registraIlBonifico(db: Database, operatore: Operatore, di: DelBonifico, campi: CampiDelBonifico, adesso = new Date()): Promise<EsitoDelBonifico> {
  if (!delBonifico(di)) return { esito: "non-trovata" };
  const esito = await conLaSuaRicevuta(di.modulo, () => registraUnaVolta(db, operatore, di, campi, adesso));
  if (registratoAdesso(esito)) await avvisaDelPagamento(db, operatore, di.modulo, oggiARoma(adesso));
  return esito;
}

function registraUnaVolta(db: Database, operatore: Operatore, di: DelBonifico, campi: CampiDelBonifico, adesso: Date) {
  const oggi = oggiARoma(adesso);
  return unaVoltaSola<EsitoDelBonifico>(db, {
    blocca: async (tx) => (await bloccaLaCasa(tx, operatore, di.casaId, oggi)) !== null,
    giaArrivato: async (esecutore) => (await esecutore.execute(sql`select 1 ${registratoIn(operatore, di)}`)).rows.length > 0,
    async registra(tx) {
      if ((await tx.execute(chiPaga(operatore, di, oggi))).rows.length === 0) return { esito: "non-trovata" };
      // Bloccate le persone di quella casa, stanno fermi anche i bonifici per le altre case loro e delle società che rappresentano.
      // Prima le società inquiline: chi le rappresenta non cambia più, e si legge dopo. Sempre in ordine: due bonifici che si incrociano
      // non si aspettano a vicenda.
      const inquilini = sql`(select persona_id, societa_id, dal as da, al as fino from inquilino where locazione_id in ${affittiDi(di.casaId)})`;
      await tx.execute(sql`select 1 from societa where id in (select societa_id from ${inquilini} i) order by id for no key update`);
      await tx.execute(sql`select 1 from persona where id in (select ${di.personaId}::uuid union all select id from (${lePersone(inquilini, oggi)}) p) order by id for no key update`);
      const [ora] = (await tx.execute<Situazione>(situazione(operatore, di, oggi))).rows;
      if (!ora) return { esito: "non-trovata" };
      if (!ora.siRegistra) return { esito: "non-si-registra" };

      const { mesi, spariti, cambiati } = mesiScelti(ora, campi.mesi);
      if (spariti.length > 0) {
        const giaPagati = await chiLiHaPagati(tx, ora.locazioneId, spariti);
        return { esito: giaPagati.length > 0 ? "gia-pagato" : "cambiato", mesi: giaPagati };
      }
      if (cambiati.length > 0) return { esito: "cambiato", mesi: await chiLiHaPagati(tx, ora.locazioneId, cambiati) };

      const importo = importoScritto(campi.importo);
      const arrivato = leggiLArrivo(campi.arrivato, oggi);
      const forse = forseGiaContati(ora.scritti, { mesi: mesi.map((m) => m.mese), importo, arrivato: arrivato.arrivato, oggi });
      const impedimento = cosaImpedisceIlBonifico({ mesi, importo, arrivato, daGuardare: forse.some((s) => !campi.visti.includes(s.id)) });
      if (impedimento?.perche === "altri-soldi") return { esito: "altri-soldi", scritti: forse };
      if (impedimento || importo === null || arrivato.arrivato === null) return { esito: "impedito", impedimento: impedimento ?? { perche: "importo" } };

      await scriviLIncasso(tx, operatore, { modulo: di.modulo, casaId: di.casaId, da: ora, mesi, importo, giorno: arrivato.arrivato, mezzo: "bonifico", altriSoldi: forse.length > 0, oggi, adesso });
      return { esito: "registrato" };
    },
  });
}
