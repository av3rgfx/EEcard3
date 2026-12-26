import { sql, type SQL } from "drizzle-orm";
import type { SoldiGiaScritti } from "./arrivo.ts";
import { GIORNI_DEGLI_STESSI_SOLDI, GIORNI_INDIETRO } from "./bonifico.ts";

// Che cosa è già scritto di ciò che una casa ha dato a chi riceve il canone (pezzo 7, sessione 7e; scelta C). Lo leggono la pagina di
// chi conferma, dentro la richiesta del guardiano, e la conferma, con la casa bloccata: una lettura sola per tutte e due, così la
// domanda della pagina e quella del server sono la stessa (forseGiaConfermati, in arrivo.ts).
export type SoldiLetti = Omit<SoldiGiaScritti, "aLui"> & { aChiId: string | null };
// Con il nome di chi li ha avuti, per chi legge un mese di prima già confermato: la persona, o la società.
export type SoldiDiChiRiceve = SoldiLetti & { aChi: string };
export const aLui = (letti: readonly SoldiLetti[], chi: string): SoldiGiaScritti[] => letti.map(({ aChiId, ...s }) => ({ ...s, aLui: aChiId === chi }));

const aRoma = (quando: string) => sql.raw(`(${quando} at time zone 'Europe/Rome')::date`);
// I soldi andati a chi riceve il canone di questa casa, di ogni affitto: confermati, o mandati da ƎE con un bonifico. Per ognuno gli
// ultimi, di qualunque giorno, e tutti quelli scritti nell'ultimo mese: prima la domanda non li guarda (20 giorni, o lo stesso mese del
// calendario). «chi»: solo i suoi, e allora il nome non serve. «perEE»: chi lavora in agenzia può scrivere un accredito di un anno fa, e la
// domanda guarda i giorni della banca: si leggono quelli di tutto quell'anno, con chi di ƎE li ha scritti. E lo stesso bonifico può essere già
// scritto per un'altra casa dello stesso inquilino, come in «Registra il bonifico»: si leggono anche gli arrivi di quegli affitti, con la
// casa. Fuori da lì né il nome né l'altra casa si leggono.
export const ULTIMI_GIORNI = 31;
const NELL_ANNO = GIORNI_INDIETRO + GIORNI_DEGLI_STESSI_SOLDI;
const chiHaScritto = (perEE: boolean, quale: string) => (perEE ? sql`, 'da', (select d.nome || ' ' || d.cognome from account_di_lavoro d where d.id = ${sql.raw(quale)})` : sql``);
export const SOLDI_DI_CHI_RICEVE = (casaId: SQL, oggi: string, chi: SQL | null = null, { perEE = false } = {}) => {
  const suoi = (di: "a" | "u") => (chi ? sql`and ${chi} in (${sql.raw(di)}.persona_id, ${sql.raw(di)}.societa_id)` : sql``);
  const suaCasa = sql`select h.id from locazione h where h.casa_id = ${casaId}`;
  const affitti = perEE
    ? sql`${suaCasa} union select y.locazione_id from locazione h join inquilino x on x.locazione_id = h.id join inquilino y on y.persona_id = x.persona_id or y.societa_id = x.societa_id where h.casa_id = ${casaId}`
    : suaCasa;
  const quale = perEE
    ? sql`, 'altraCasa', (select json_build_object('via', q.via, 'civico', q.civico, 'interno', q.interno, 'comune', q.comune) from locazione l join casa q on q.id = l.casa_id where l.id = z.locazione_id and q.id <> ${casaId})`
    : sql``;
  const nome = chi ? sql`` : sql`'aChi', coalesce((select n.nome || ' ' || n.cognome from persona n where n.id = z.chi), (select s.ragione_sociale from societa s where s.id = z.chi)), `;
  return sql`(select coalesce(json_agg(json_build_object('id', z.id, 'come', z.come, 'giorno', z.giorno, 'scritto', z.scritto, 'importo', z.importo, 'locazioneId', z.locazione_id,
        'mesi', case when z.come = 'mandati'
          then (select coalesce(json_agg(distinct k.mese order by k.mese), '[]') from parte_della_consegna q join canone_del_mese k on k.id = q.canone_del_mese_id where q.consegna_id = z.id)
          else (select coalesce(json_agg(k.mese order by k.mese), '[]') from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id where p.arrivo_id = z.id) end,
        'aChiId', z.chi, ${nome}'daEE', z.da_ee, 'base', z.base, 'fonte', z.fonte, 'accreditato', z.accreditato_il${chiHaScritto(perEE, "z.da_lavoro_id")}${quale}) order by z.il desc), '[]')
    from (select y.*, row_number() over (partition by y.chi order by y.il desc) as posto from (
      select a.id, 'confermati' as come, ${aRoma("a.registrato_il")} as giorno, ${aRoma("a.registrato_il")} as scritto, a.registrato_il as il, a.importo, a.locazione_id, coalesce(a.persona_id, a.societa_id) as chi, a.da_lavoro_id is not null as da_ee, a.base, a.fonte, a.accreditato_il, a.da_lavoro_id
      from arrivo a where a.locazione_id = any(array(${affitti})) ${suoi("a")}
      union all
      select u.id, 'mandati', u.giorno, ${aRoma("u.registrata_il")}, u.registrata_il, u.importo, null, coalesce(u.persona_id, u.societa_id), true, null, null, null, u.da_lavoro_id
      from consegna u where u.casa_id = ${casaId} and u.mezzo = 'bonifico' ${suoi("u")}) y) z
    where z.posto = 1 or z.scritto > ${oggi}::date - ${perEE ? NELL_ANNO : ULTIMI_GIORNI}::integer)`;
};

// Tutto ciò che è già scritto di alcuni mesi di un affitto, a chiunque sia arrivato e di qualunque giorno.
export const SOLDI_DI_QUEI_MESI = (locazioneId: string, mesi: string[] | SQL, { perEE = false } = {}) => sql`(select coalesce(json_agg(json_build_object('id', z.id, 'come', z.come, 'giorno', z.giorno, 'scritto', z.scritto, 'importo', z.importo,
      'locazioneId', ${locazioneId}::uuid, 'mesi', z.mesi, 'aChiId', z.chi, 'daEE', z.da_ee, 'base', z.base, 'fonte', z.fonte, 'accreditato', z.accreditato_il${chiHaScritto(perEE, "z.da_lavoro_id")}) order by z.il desc), '[]')
    from (
      select coalesce(a.id, i.id) as id, case when a.id is null then 'a-ee' else 'confermati' end as come, coalesce(i.giorno, ${aRoma("a.registrato_il")}) as giorno,
        ${aRoma("coalesce(a.registrato_il, i.registrato_il)")} as scritto, coalesce(a.registrato_il, i.registrato_il) as il, coalesce(a.importo, i.importo) as importo,
        coalesce(a.persona_id, a.societa_id) as chi, coalesce(a.da_lavoro_id, i.da_lavoro_id) is not null as da_ee, a.base, a.fonte, a.accreditato_il, coalesce(a.da_lavoro_id, i.da_lavoro_id) as da_lavoro_id,
        (select json_agg(m.mese order by m.mese) from parte_dell_incasso q join canone_del_mese m on m.id = q.canone_del_mese_id where q.arrivo_id = a.id or q.incasso_id = i.id) as mesi
      from (select distinct p.arrivo_id, p.incasso_id from canone_del_mese k join parte_dell_incasso p on p.canone_del_mese_id = k.id
          where k.locazione_id = ${locazioneId} and k.mese::text = any(${Array.isArray(mesi) ? sql`${sql.param(mesi)}::text[]` : mesi})) d
        left join arrivo a on a.id = d.arrivo_id left join incasso i on i.id = d.incasso_id) z)`;
