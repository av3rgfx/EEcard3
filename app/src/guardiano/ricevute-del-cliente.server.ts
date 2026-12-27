import { sql, type SQL } from "drizzle-orm";
import { inizioDelleRicevuteInSql, type InizioDelleRicevute } from "../clienti/tessera.server.ts";
import type { Database } from "../db.server.ts";
import type { Indirizzo } from "../lavoro/chi-e-dove.ts";
import type { NumeroDellaRicevuta } from "../lavoro/incasso.ts";
import type { MezzoDellaConsegna, MezzoDellIncasso } from "../lavoro/ricevuta.ts";
import { CHI_RICEVE, fontiDi, I_SUOI_RAPPORTI, LA_CONFERMA, nomeDi, RAPPORTI_IN_JSON, type ConfermaLetta, type ContoDellaConsegna, type RapportoLetto } from "./case-del-cliente.server.ts";
import { apreUnaContabile, LE_CONTABILI, type ContabileLetta } from "./contabili-di-chi-abita.server.ts";
import type { Verificato } from "../lavoro/arrivo.ts";
import { decidi, leggeIlMese, leggeLaContabile, leggeLaRicevuta, rappresentaOggi, type Fonti } from "./tabella.ts";

// Le ricevute di un cliente (sessioni 5d e 6d; PRODUCT.md §10.3 e §10.7, righe «Canone» e «Consegna e riepilogo»;
// ARCHITECTURE.md, «Esiti della sessione 6d»): quelle del canone e quelle della consegna. Come le case, si leggono dentro la
// richiesta di chi è entrato, poi si tiene solo ciò che la tabella gli dà oggi. L'elenco, la pagina di una ricevuta e il suo
// PDF passano tutti da «fontiSeLaLegge»: la decisione è una.
// La scheda «Ricevute» legge in due tempi: prima l'elenco di quelle del canone, con ciò che serve a decidere e a scegliere
// casa e anno; poi quelle dell'anno aperto, con le consegne di quei pagamenti. Chi ne apre una legge quella sola.

// Ciò che serve a decidere. «personaId» e «societaId»: chi ha pagato o, di una consegna, a chi sono andati i soldi. Una consegna
// non ha una locazione sola.
type DaDecidere = { di: "canone" | "consegna" | "arrivo"; casaId: string; locazioneId: string | null; personaId: string | null; societaId: string | null };
// Dalla sessione 7h ci sono anche i soldi arrivati sul conto di chi possiede («arrivo»): non hanno una ricevuta di ƎE. Di questi «personaId» e
// «societaId» sono chi li ha avuti.
type VoceLetta = DaDecidere & { di: "canone" | "arrivo"; id: string; mesi: string[]; carta: boolean };
export type ElencoLetto = { rapporti: RapportoLetto[]; case: (Indirizzo & { id: string })[]; voci: VoceLetta[] };

// «registrata»: il giorno in cui è stata registrata; di una ricevuta di carta può venire dopo. «da»: chi l'ha registrata per ƎE.
type Comune = { agenziaId: string; giorno: string; registrata: string; importo: number; da: string; casa: Indirizzo };
type MeseLetto = { mese: string; aggiunto: string | null; importo: number; scadenza: string; dovuto: number; pagato: number; aEE: number | null; aChi: string[] };
type DelCanoneLetta = NumeroDellaRicevuta & DaDecidere & Comune & { di: "canone"; id: string; chi: string; mezzo: MezzoDellIncasso; mesi: MeseLetto[] };
type ArrivoLetto = DaDecidere & Verificato & { di: "arrivo"; id: string; aChi: string; confermatoDa: string | null; daEE: boolean; mesi: MeseLetto[] };
// «id» e il numero sono vuoti se la consegna non ha una ricevuta. «chi»: la persona che ha ritirato, o che ha dato la delega.
type DellaConsegnaLetta = DaDecidere &
  Comune & {
    di: "consegna";
    id: string | null;
    numero: number | null;
    anno: number;
    chi: string;
    societa: string | null;
    delegato: string | null;
    delegaDel: string | null;
    mezzo: MezzoDellaConsegna;
    conferma: ConfermaLetta | null;
    fattura: string | null;
    // «giaPreso»: di quel mese il compenso era già in un'altra consegna.
    mesi: (ContoDellaConsegna & { mese: string; giaPreso: boolean })[];
  };
export type RicevutaLetta = DelCanoneLetta | DellaConsegnaLetta;
export type LeRicevuteLette = { rapporti: RapportoLetto[]; ricevute: RicevutaLetta[] };
export type GliArriviLetti = { rapporti: RapportoLetto[]; arrivi: ArrivoLetto[]; contabili: ContabileLetta[] };

const IN_CASE_ATTIVE = (oggi: string) => sql`any(array(select c.id from casa c where c.id = any(array(select x.casa_id from rapporti x)) and c.attiva_dal <= ${oggi}::date))`;
const DELLE_CASE_CHE_POSSIEDE = sql`any(array(select x.casa_id from rapporti x where x.tipo = 'proprieta'))`;
const LA_CASA = (id: SQL) => sql`(select json_build_object('id', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune) from casa c where c.id = ${id})`;
const CHI_REGISTRA = (id: SQL) => sql`(select a.nome || ' ' || a.cognome from account_di_lavoro a where a.id = ${id})`;

// L'elenco delle ricevute del canone, dalla più recente: di chi possiede, quelle di ogni affitto della casa; di chi abita o
// abitava, quelle del suo. Solo case attive (§10.7).
export const lElencoInSql = (oggi: string): SQL<ElencoLetto> => sql<ElencoLetto>`(
  with ${I_SUOI_RAPPORTI}
  select json_build_object('rapporti', ${RAPPORTI_IN_JSON},
    'case', (select coalesce(json_agg(${LA_CASA(sql`x.casa_id`)}), '[]') from (select distinct casa_id from rapporti) x),
    'voci', (select coalesce(json_agg(v.voce order by v.giorno desc, v.registrato_il desc, v.numero desc), '[]')
      from (
        select l.id, l.casa_id from locazione l where l.casa_id = ${DELLE_CASE_CHE_POSSIEDE}
        union
        select l.id, l.casa_id from locazione l where l.id = any(array(select x.locazione_id from rapporti x where x.tipo = 'inquilino'))) l
        cross join lateral (
          select i.giorno, i.registrato_il, r.numero, json_build_object('di', 'canone', 'id', r.id, 'casaId', l.casa_id, 'locazioneId', l.id, 'personaId', i.persona_id, 'societaId', i.societa_id, 'carta', r.carta is not null,
            'mesi', array(select k.mese from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id where p.incasso_id = i.id)) as voce
          from incasso i join ricevuta r on r.incasso_id = i.id where i.locazione_id = l.id
          union all
          select (a.registrato_il at time zone 'Europe/Rome')::date, a.registrato_il, null, json_build_object('di', 'arrivo', 'id', a.id, 'casaId', l.casa_id, 'locazioneId', l.id, 'personaId', a.persona_id, 'societaId', a.societa_id, 'carta', false,
            'mesi', array(select k.mese from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id where p.arrivo_id = a.id))
          from arrivo a where a.locazione_id = l.id) v
      where l.casa_id = ${IN_CASE_ATTIVE(oggi)})))`;

// I mesi di un pagamento, ognuno con il suo conto di adesso.
const I_MESI = (quali: SQL) => sql`(select coalesce(json_agg(json_build_object('mese', k.mese, 'aggiunto', k.aggiunto_il, 'importo', p.importo, 'scadenza', t.scadenza, 'dovuto', t.dovuto, 'pagato', t.pagato,
          'aEE', (select sum(w.importo) from parte_dell_incasso w where w.canone_del_mese_id = k.id and w.incasso_id is not null),
          'aChi', array(select distinct ${nomeDi(sql`a.persona_id`, sql`a.societa_id`)} from parte_dell_incasso w join arrivo a on a.id = w.arrivo_id where w.canone_del_mese_id = k.id order by 1)) order by k.mese), '[]')
        from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) t where ${quali})`;
// I soldi arrivati a chi possiede, dal primo.
const gliArrivi = (quali: SQL) => sql`(select coalesce(json_agg(json_build_object('di', 'arrivo', 'id', a.id, 'casaId', l.casa_id, 'locazioneId', l.id, 'personaId', a.persona_id, 'societaId', a.societa_id,
      'aChi', ${nomeDi(sql`a.persona_id`, sql`a.societa_id`)}, 'confermatoDa', coalesce(a.persona_id, (select rp.persona_id from rappresentante rp where rp.id = a.rappresentante_id)),
      'daEE', a.da_lavoro_id is not null, 'base', a.base, 'fonte', a.fonte, 'accreditato', a.accreditato_il, 'scritto', (a.registrato_il at time zone 'Europe/Rome')::date, 'mesi', ${I_MESI(sql`p.arrivo_id = a.id`)}) order by a.registrato_il, a.id), '[]')
  from arrivo a join locazione l on l.id = a.locazione_id where ${quali})`;

// Le ricevute per intero, da dove dice «canone» e «consegna», dalla più recente.
const perIntero = (canone: SQL, consegna: SQL) => sql`(select coalesce(json_agg(x.ricevuta order by x.giorno desc, x.registrato_il desc, x.di desc, x.numero desc), '[]') from (
  select 'canone' as di, i.giorno, i.registrato_il, r.numero, json_build_object('di', 'canone', 'id', r.id, 'numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto,
      'agenziaId', r.agenzia_id, 'casaId', l.casa_id, 'locazioneId', l.id, 'personaId', i.persona_id, 'societaId', i.societa_id, 'giorno', i.giorno, 'mezzo', i.mezzo,
      'registrata', (i.registrato_il at time zone 'Europe/Rome')::date, 'importo', i.importo, 'chi', ${nomeDi(sql`i.persona_id`, sql`i.societa_id`)},
      'da', ${CHI_REGISTRA(sql`i.da_lavoro_id`)}, 'casa', ${LA_CASA(sql`l.casa_id`)},
      'mesi', ${I_MESI(sql`p.incasso_id = i.id`)}) as ricevuta
  from ricevuta r join incasso i on i.id = r.incasso_id join locazione l on l.id = i.locazione_id where ${canone}
  union all
  select 'consegna', u.giorno, u.registrata_il, r.numero, json_build_object('di', 'consegna', 'id', r.id, 'numero', r.numero, 'anno', r.anno,
      'agenziaId', u.agenzia_id, 'casaId', u.casa_id, 'locazioneId', null, 'personaId', u.persona_id, 'societaId', u.societa_id, 'giorno', u.giorno, 'registrata', u.giorno, 'importo', u.importo,
      'chi', (select n.nome || ' ' || n.cognome from persona n where n.id = ${CHI_RICEVE}), 'societa', (select s.ragione_sociale from societa s where s.id = u.societa_id),
      'delegato', u.delegato, 'delegaDel', u.delega_del, 'mezzo', u.mezzo, 'conferma', ${LA_CONFERMA}, 'fattura', u.fattura, 'da', ${CHI_REGISTRA(sql`u.da_lavoro_id`)}, 'casa', ${LA_CASA(sql`u.casa_id`)},
      'mesi', (select json_agg(json_build_object('mese', k.mese, 'trattenuto', n.compenso_trattenuto, 'incassato', p.incassato, 'calcolato', p.calcolato, 'compenso', p.compenso, 'motivo', p.motivo,
          'giaPreso', exists(select from parte_della_consegna z where z.canone_del_mese_id = k.id and z.consegna_id <> u.id and z.compenso > 0)) order by k.mese)
        from parte_della_consegna p join canone_del_mese k on k.id = p.canone_del_mese_id where p.consegna_id = u.id)) as ricevuta
  from consegna u join incarico n on n.id = u.incarico_id left join ricevuta r on r.consegna_id = u.id where ${consegna}) x)`;

// Una ricevuta sola, del canone o della consegna, cercata per codice fra quelle delle sue case attive.
// «id» vuoto: l'indirizzo non è un codice, e non se ne trova nessuna.
export const unaRicevutaInSql = (oggi: string, id: string | null): SQL<LeRicevuteLette> =>
  sql<LeRicevuteLette>`(with ${I_SUOI_RAPPORTI} select json_build_object('rapporti', ${RAPPORTI_IN_JSON}, 'ricevute', ${perIntero(
    sql`r.id = ${id}::uuid and l.casa_id = ${IN_CASE_ATTIVE(oggi)}`,
    sql`r.id = ${id}::uuid and u.casa_id = ${DELLE_CASE_CHE_POSSIEDE} and u.casa_id = ${IN_CASE_ATTIVE(oggi)}`,
  )}))`;

// --- Che cosa ne legge oggi. Le ricevute del canone con la riga «Canone», mese per mese; quelle della consegna con la riga
// «Consegna e riepilogo»: chi possiede la casa oggi le legge tutte, chi la abita nessuna, neanche se quel mese l'ha pagato lui.
// I soldi pagati, o ricevuti con una consegna, sono suoi, o di una società che rappresenta oggi.
const sonoSuoi = (rapporti: readonly RapportoLetto[], r: DaDecidere, personaId: string, oggi: string) =>
  r.personaId === personaId ||
  (r.societaId !== null && rapporti.some((x) => x.societaId === r.societaId && x.rappresentanza !== null && rappresentaOggi(x.rappresentanza, oggi)));
function fontiSeLaLegge(rapporti: readonly RapportoLetto[], r: DaDecidere, mesi: readonly string[], personaId: string, oggi: string): Fonti | null {
  const sulla = rapporti.filter((x) => (x.tipo === "proprieta" ? x.casaId === r.casaId : x.locazioneId !== null && x.locazioneId === r.locazioneId));
  const fonti = fontiDi(sulla);
  if (r.di === "consegna") return decidi("consegna", fonti, oggi) ? fonti : null;
  // I soldi arrivati a chi possiede si leggono mese per mese, come nella casa: basta che uno sia suo.
  if (r.di === "arrivo") return mesi.some((m) => leggeIlMese(fonti, m, oggi)) ? fonti : null;
  return leggeLaRicevuta(fonti, { mesi, haPagato: sonoSuoi(rapporti, r, personaId, oggi) }, oggi) ? fonti : null;
}

export type VoceDelCliente = VoceLetta;
export type ElencoDelCliente = { case: ElencoLetto["case"]; voci: VoceDelCliente[] };

export function lElencoDelCliente({ rapporti, case: lette, voci }: ElencoLetto, personaId: string, oggi: string): ElencoDelCliente {
  const sue = voci.flatMap((v): VoceDelCliente[] => {
    const fonti = fontiSeLaLegge(rapporti, v, v.mesi, personaId, oggi);
    return fonti ? [v.di === "arrivo" ? { ...v, mesi: v.mesi.filter((m) => leggeIlMese(fonti, m, oggi)) } : v] : [];
  });
  // Le case delle sole ricevute che legge, da quella con la più recente.
  const ordine = [...new Set(sue.map((v) => v.casaId))];
  return { case: ordine.flatMap((id) => lette.find((c) => c.id === id) ?? []), voci: sue };
}

// Com'è letta, senza ciò che non è suo. Alle pagine ne arrivano solo le parole (src/clienti/ricevute.ts).
export type RicevutaDelCanone = Omit<DelCanoneLetta, "mesi"> & {
  // Quanto è andato a ogni mese, e com'è il mese adesso: quanto manca, e quanto ne è arrivato a ƎE; il resto è arrivato a chi
  // possiede (sessione 7a). «conto» è vuoto per un mese che non è suo, in una ricevuta pagata da lui.
  mesi: MeseDiUnPagamento[];
};
type MeseDiUnPagamento = { mese: string; aggiunto: string | null; importo: number; conto: { scadenza: string; dovuto: number; manca: number; aEE: number; aChi: string[] } | null };
const conIlConto = ({ mese, aggiunto, importo, scadenza, dovuto, pagato, aEE, aChi }: MeseLetto): MeseDiUnPagamento => ({ mese, aggiunto, importo, conto: { scadenza, dovuto, manca: dovuto - pagato, aEE: aEE ?? 0, aChi } });
// I soldi arrivati a chi possiede (sessione 7h): solo i mesi suoi. «tu» e «suoi» come nella casa (case-del-cliente.server.ts); «chiedeLaRicevuta»:
// chi guarda abita o abitava lì, e una ricevuta firmata la chiede a chi ha avuto i soldi.
export type ArrivoDelCliente = Verificato & { id: string; casaId: string; aChi: string; daEE: boolean; tu: boolean; aTe: boolean; suoi: boolean; chiedeLaRicevuta: boolean; mesi: MeseDiUnPagamento[] };
// Le contabili di chi abita che chi guarda può aprire, con i soldi a cui rispondono.
export type ContabileInRicevute = Pick<ContabileLetta, "id" | "casaId" | "di" | "inviata" | "sostituita" | "risposta" | "arrivoId" | "mesi"> & { sua: boolean };
// «contabile»: del bonifico, se chi guarda la può aprire.
// «chi» e «conferma.da» sono vuoti, e «pdf» è falso, se i soldi sono di una società che non è sua: il nome di chi la rappresenta lo
// legge solo il suo rappresentante, e il PDF, che non si rifà mai, lo porta scritto (sessione 7e).
export type ConsegnaDelCliente = Omit<DellaConsegnaLetta, "chi" | "conferma"> & {
  chi: string | null;
  conferma: (Omit<ConfermaLetta, "da"> & { da: string | null }) | null;
  contabile: boolean;
  pdf: boolean;
};
export type RicevutaDelCliente = RicevutaDelCanone | ConsegnaDelCliente;

export function leRicevuteDelCliente({ rapporti, ricevute }: LeRicevuteLette, personaId: string, oggi: string): RicevutaDelCliente[] {
  return ricevute.flatMap((letta): RicevutaDelCliente[] => {
    const fonti = fontiSeLaLegge(rapporti, letta, letta.mesi.map((m) => m.mese), personaId, oggi);
    if (!fonti) return [];
    if (letta.di === "consegna") {
      const suoi = sonoSuoi(rapporti, letta, personaId, oggi);
      const siDice = letta.societa === null || suoi;
      const { conferma } = letta;
      return [
        {
          ...letta,
          chi: siDice ? letta.chi : null,
          conferma: conferma && { ...conferma, da: siDice ? conferma.da : null },
          contabile: letta.mezzo === "bonifico" && leggeLaContabile(fonti, suoi, oggi),
          pdf: siDice,
        },
      ];
    }
    return [
      {
        ...letta,
        mesi: letta.mesi.map((m) => (leggeIlMese(fonti, m.mese, oggi) ? conIlConto(m) : { mese: m.mese, aggiunto: m.aggiunto, importo: m.importo, conto: null })),
      },
    ];
  });
}

export function gliArriviDelCliente({ rapporti, arrivi, contabili }: GliArriviLetti, personaId: string, oggi: string): { arrivi: ArrivoDelCliente[]; contabili: ContabileInRicevute[] } {
  return {
    arrivi: arrivi.flatMap((a) => {
      const fonti = fontiSeLaLegge(rapporti, a, a.mesi.map((m) => m.mese), personaId, oggi);
      if (!fonti) return [];
      const { id, casaId, aChi, daEE, base, fonte, accreditato, scritto, confermatoDa } = a;
      return [
        {
          ...{ id, casaId, aChi, daEE, base, fonte, accreditato, scritto },
          tu: daEE ? a.personaId === personaId : confermatoDa === personaId,
          aTe: a.personaId === personaId,
          suoi: sonoSuoi(rapporti, a, personaId, oggi),
          chiedeLaRicevuta: decidi("canone", fonti, oggi)?.rapporto !== "proprietario",
          mesi: a.mesi.filter((m) => leggeIlMese(fonti, m.mese, oggi)).map(conIlConto),
        },
      ];
    }),
    // La stessa regola del file (tabella.ts): un collegamento c'è solo se si apre.
    contabili: contabili
      .filter((c) => apreUnaContabile(rapporti, c, personaId, oggi))
      .map(({ id, casaId, di, diId, inviata, sostituita, risposta, arrivoId, mesi }) => ({ id, casaId, di, inviata, sostituita, risposta, arrivoId, mesi, sua: sonoSuoi(rapporti, { di: "arrivo", casaId, locazioneId: null, personaId: diId, societaId: diId }, personaId, oggi) })),
  };
}

// Quelle dell'elenco che si aprono, con le consegne dei loro incassi per chi le legge, e da quando le ricevute stanno in
// Connetto: una richiesta sola per tutto.
export async function leAperte(
  db: Database,
  aperte: readonly VoceDelCliente[],
  rapporti: RapportoLetto[],
  personaId: string,
  oggi: string,
): Promise<{ ricevute: RicevutaDelCliente[]; arrivi: ArrivoDelCliente[]; contabili: ContabileInRicevute[]; inizio: InizioDelleRicevute }> {
  const queste = (id: readonly (string | null)[]) => sql`any(${sql.param(id)}::uuid[])`;
  const una = (quali: readonly VoceDelCliente[]) => queste(quali.map((v) => v.id));
  const delCanone = aperte.filter((v) => v.di === "canone");
  const arrivati = aperte.filter((v) => v.di === "arrivo");
  const mesiArrivati = [...new Set(arrivati.flatMap((v) => v.mesi))];
  const conLaConsegna = delCanone.filter((v) => fontiSeLaLegge(rapporti, { ...v, di: "consegna" }, v.mesi, personaId, oggi));
  const intere = perIntero(
    sql`r.id = ${una(delCanone)}`,
    sql`u.id = any(array(select i.consegna_id from ricevuta r join incasso i on i.id = r.incasso_id where r.id = ${una(conLaConsegna)}))`,
  );
  const { rows } = await db.execute<{ mese: string | null; primaDiCarta: boolean | null; daEE: boolean; daChiPossiede: boolean; ricevute: RicevutaLetta[]; arrivi: ArrivoLetto[]; contabili: ContabileLetta[] }>(
    sql`select q.*, ${intere} as ricevute, ${arrivati.length > 0 ? gliArrivi(sql`a.id = ${una(arrivati)}`) : sql`'[]'::json`} as arrivi,
      ${arrivati.length > 0 ? LE_CONTABILI(sql`b.locazione_id = ${queste(arrivati.map((v) => v.locazioneId))} and (select bool_or(m.mese = any(${sql.param(mesiArrivati)}::date[])) from mese_della_contabile m where m.contabile_id = b.id)`, oggi) : sql`'[]'::json`} as contabili
    from (${inizioDelleRicevuteInSql(personaId, oggi)}) q`,
  );
  const [riga] = rows;
  return {
    ricevute: leRicevuteDelCliente({ rapporti, ricevute: riga?.ricevute ?? [] }, personaId, oggi),
    ...gliArriviDelCliente({ rapporti, arrivi: riga?.arrivi ?? [], contabili: riga?.contabili ?? [] }, personaId, oggi),
    inizio: riga?.mese ? { mese: riga.mese, primaDiCarta: riga.primaDiCarta === true, daEE: riga.daEE, daChiPossiede: riga.daChiPossiede } : null,
  };
}
