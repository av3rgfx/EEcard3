import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { apriIMesi, mesiCheMancano } from "../notte/canoni.server.ts";
import type { Base } from "./arrivo.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { avvisoDelPagamento, type ComeLoRiceve, type MeseNelMessaggio } from "./avvisi-del-canone.ts";
import { avvisaChiPuo, chiRappresenta, recapitoInJson, type Recapito } from "./avvisi-del-canone.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { inElenco, type RigaInElenco } from "./consegna.ts";
import { daConsegnareDellaCasaInJson } from "./consegna.server.ts";
import { meseDopo } from "./correzione.ts";
import {
  SOGLIA_DEI_CONTANTI,
  cosaImpedisce,
  dividi,
  leggiIlFoglio,
  manca,
  type CampiDellaCarta,
  type CartaGiaRegistrata,
  type FoglioDiCarta,
  type GiaPagato,
  type Impedimento,
  type IncassoDiOggi,
  type IncassoGiaScritto,
  type MeseDaIncassare,
  type NumeroDellaRicevuta,
  type Parte,
} from "./incasso.ts";
import { leggiImporto } from "./importi.ts";
import { parteDellAgenzia } from "./persone.server.ts";
import { anteprimaDelFoglio, conLaSuaRicevuta, intestazione, nomeDi, preparaIFile, ricevutaDelCanone, type SenzaRicevuta } from "./ricevuta.server.ts";
import type { MeseInRicevuta, MezzoDellIncasso } from "./ricevuta.ts";
import { registratoAdesso, unaVoltaSola } from "./una-volta-sola.server.ts";

// «Registra l'incasso» (pezzo 5, sessione 5b; PRODUCT.md §10.3 e §12, 22/12/2026; ARCHITECTURE.md, «Esiti della sessione
// 5b»; scelte dell'agente A–G del ticket .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md). Un incasso, le
// sue parti per mese e la ricevuta numerata nascono nella stessa transazione, con la casa bloccata: chi corregge il canone,
// il lavoro notturno e un altro incasso aspettano. Dalla sessione 5c lì nascono anche il foglio e il PDF
// (ricevuta.server.ts): se non si fanno, torna indietro tutto, anche il numero.
// Dalla sessione 5e lo stesso modulo registra anche «Pagato con una ricevuta di carta»: il giorno e il numero sono quelli del
// foglio, Connetto non dà un numero suo e salva solo la copia in PDF (ARCHITECTURE.md, «Esiti della sessione 5e»).
// Ogni lettura tocca solo l'agenzia di chi lavora; ciò che non c'è e ciò che non è suo danno la stessa risposta.

// Chi paga: l'inquilino di oggi di quella casa, o la società inquilina che rappresenta oggi (scelta G).
const chiPaga = (operatore: Operatore, personaId: string, casaId: string, oggi: string) => sql`
  select x.persona_id, x.societa_id, x.locazione_id, x.dal, parte.chi
  from locazione l join inquilino x on x.locazione_id = l.id
    cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
  where l.casa_id = ${casaId} and l.agenzia_id = ${operatore.agenziaId}
    and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)
    and (x.persona_id = ${personaId} or x.societa_id in (
      select r.societa_id from rappresentante r
      where r.persona_id = ${personaId} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)))
  order by x.persona_id nulls last, x.creato_il, x.id
  limit 1`;

// Il dovuto di un mese, diviso: lo scrive la ricevuta. «daPrima»: il giorno in cui ƎE l'ha aggiunto da prima di Connetto.
export type MeseDellIncasso = MeseDaIncassare & { canone: number; oneri: number; daPrima: string | null };
type Situazione = Indirizzo & {
  personaId: string | null;
  societaId: string | null;
  locazioneId: string;
  chi: string;
  // La casa è attiva e il suo incarico in vigore, firmato da tutti, dice «in agenzia».
  inAgenzia: boolean;
  parziali: boolean;
  // Almeno un proprietario di oggi è una società: la fattura, se serve, la fa lei (PRODUCT.md §10.3).
  dellaSocieta: boolean;
  // Da quando chi paga è in affitto: un foglio di carta non può essere di prima.
  dal: string;
  // La casa è attiva da poco e l'affitto c'era già: può mancare un mese da prima di Connetto.
  appenaEntrata: boolean;
  // Ha, o ha avuto, un mese suo da pagare: se no non si dice che sono tutti pagati.
  haMesi: boolean;
  // I contanti di chi paga, giorno per giorno, e gli incassi di questa locazione, nell'ordine in cui sono arrivati:
  // nell'ultimo anno, e nel giorno del foglio di carta.
  contanti: { giorno: string; importo: number }[];
  incassi: (IncassoDiOggi & { giorno: string })[];
  // I mesi che mancano, dal più vecchio: quelli aperti e quelli che l'incasso può aprire, fino al mese che viene.
  mesi: MeseDellIncasso[];
};

// Per quanti giorni dopo l'attivazione la pagina ricorda che può mancare un mese di prima.
const APPENA_ENTRATA = 90;
export const eAppenaEntrata = (dal: SQL, oggi: string) => sql`coalesce(${dal} <= c.attiva_dal and c.attiva_dal > ${oggi}::date - ${APPENA_ENTRATA}::integer, false)`;
const situazione = (operatore: Operatore, personaId: string, casaId: string, oggi: string, giorno = oggi) => {
  const recente = sql`(x.giorno > ${oggi}::date - 366 or x.giorno = ${giorno}::date)`;
  return sql`
  with paga as (${chiPaga(operatore, personaId, casaId, oggi)}),
    ${mesiCheMancano(oggi, { fino: meseDopo(oggi), soloDi: sql`(select locazione_id from paga)` })}
  select paga.persona_id as "personaId", paga.societa_id as "societaId", paga.locazione_id as "locazioneId", paga.chi,
    c.via, c.civico, c.interno, c.comune,
    coalesce(c.attiva_dal <= ${oggi}::date and i.dove_paga = 'agenzia' and incarico_firmato_da_tutti(c.id, ${oggi}::date), false) as "inAgenzia",
    coalesce(i.parziali, false) as parziali,
    exists (select from proprieta x where x.casa_id = c.id and x.societa_id is not null
      and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)) as "dellaSocieta",
    paga.dal, ${eAppenaEntrata(sql`paga.dal`, oggi)} as "appenaEntrata",
    exists (select from canone_del_mese k where k.locazione_id = paga.locazione_id and k.mese + interval '1 month' > paga.dal) as "haMesi",
    (select coalesce(json_agg(x order by x.giorno), '[]') from (
      select x.giorno, sum(x.importo)::integer as importo from incasso x
      where (x.persona_id = paga.persona_id or x.societa_id = paga.societa_id) and x.mezzo = 'contanti' and ${recente}
      group by x.giorno) x) as contanti,
    (select coalesce(json_agg(json_build_object('giorno', x.giorno, 'importo', x.importo, 'numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto)
        order by x.registrato_il), '[]')
      from incasso x join ricevuta r on r.incasso_id = x.id where x.locazione_id = paga.locazione_id and ${recente}) as incassi,
    (select coalesce(json_agg(m order by m.mese), '[]') from (
      select k.mese, t.scadenza, t.dovuto, t.pagato, true as aperto, v.canone, v.oneri, k.aggiunto_il as "daPrima"
      from canone_del_mese k cross join lateral conto_del_mese(k.id) t
        cross join lateral (select canone, oneri from versioni_del_mese(k.id) order by posto desc limit 1) v
      where k.locazione_id = paga.locazione_id and t.pagato < t.dovuto
      union all
      select mese, scadenza, canone + oneri, 0, false, canone, oneri, null from mesi) m) as mesi
  from paga join casa c on c.id = ${casaId}
    left join lateral (select dove_paga, parziali from incarico where casa_id = c.id order by versione desc limit 1) i on true`;
};
const contantiDel = (ora: Situazione, giorno: string) => ora.contanti.find((c) => c.giorno === giorno)?.importo ?? 0;

// Gli affitti di cui si possono registrare dei soldi arrivati a ƎE, in agenzia o sul suo conto: per la pagina della persona e per la
// scheda della casa (sessioni 5b e 7b). Una riga per inquilino, con il mese più vecchio che manca e quanti altri. Di chi è uscito
// solo i mesi ancora aperti fino all'uscita, perché il suo bonifico può arrivare dopo; chi deve ancora entrare c'è, perché può
// arrivare prima. In uno stesso affitto viene prima chi ci abita ancora. Una sottorichiesta della stessa pagina.
export type DaIncassare = Indirizzo & {
  casaId: string;
  societa: string | null;
  mese: { mese: string; scadenza: string; manca: number; pagato: number } | null;
  altri: number;
};
export type AffittoDaPagare = DaIncassare & {
  locazioneId: string;
  chi: string;
  // La pagina da cui si registra: di chi paga o, per una società, di chi la rappresenta oggi. Null se oggi non la rappresenta nessuno.
  personaId: string | null;
  societaId: string | null;
  dal: string;
  al: string | null;
  dovePaga: "agenzia" | "bonifico-ee";
};
export const affittiDaPagareInJson = (di: { persona: SQL } | { casa: SQL }, agenziaId: string, oggi: string) => {
  const oggiLaRappresenta = sql`r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)`;
  const inquilini =
    "persona" in di
      ? // Due letture, ognuna con il suo indice: con un «o» solo PostgreSQL legge tutte le case dell'agenzia.
        sql`select x.*, x.persona_id as da_chi from inquilino x where x.persona_id = ${di.persona}
        union all
        select x.*, r.persona_id from rappresentante r join inquilino x on x.societa_id = r.societa_id where r.persona_id = ${di.persona} and ${oggiLaRappresenta}`
      : sql`select x.*, coalesce(x.persona_id, (select r.persona_id from rappresentante r where r.societa_id = x.societa_id and ${oggiLaRappresenta} order by r.dal limit 1)) as da_chi
        from locazione l join inquilino x on x.locazione_id = l.id where l.casa_id = ${di.casa}`;
  return sql`(
  select coalesce(json_agg(json_build_object('casaId', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune,
    'locazioneId', l.id, 'chi', parte.chi, 'personaId', x.da_chi, 'societaId', parte.societa_id, 'societa', parte.ragione_sociale, 'dal', x.dal, 'al', x.al, 'dovePaga', i.dove_paga,
    'mese', m.mese, 'altri', coalesce(m.quanti - 1, 0)) order by c.creata_il, c.id, l.dal desc, coalesce(x.al < ${oggi}::date, false), x.persona_id nulls last, x.creato_il, x.id), '[]')
  from (${inquilini}) x
    join locazione l on l.id = x.locazione_id
    join casa c on c.id = l.casa_id and c.attiva_dal <= ${oggi}::date
    join lateral (select dove_paga from incarico where casa_id = c.id order by versione desc limit 1) i on i.dove_paga in ('agenzia', 'bonifico-ee')
    cross join lateral ${parteDellAgenzia("x", agenziaId)} parte
    left join lateral (
      select json_build_object('mese', k.mese, 'scadenza', t.scadenza, 'manca', t.dovuto - t.pagato, 'pagato', t.pagato) as mese, count(*) over ()::int as quanti
      from canone_del_mese k cross join lateral conto_del_mese(k.id) t
      where k.locazione_id = l.id and (x.al is null or x.al >= ${oggi}::date or k.mese <= x.al) and t.pagato < t.dovuto
      order by k.mese limit 1) m on true
  where x.agenzia_id = ${agenziaId} and x.dal is not null and (x.al is null or x.al >= ${oggi}::date or m.mese is not null) and incarico_firmato_da_tutti(c.id, ${oggi}::date))`;
};

// «Registra l'incasso» in cima ad «Al banco» (DESIGN.md, «Al banco»): una riga per casa in affitto oggi, dove si paga in agenzia.
export function daIncassareOggi(affitti: readonly AffittoDaPagare[], oggi: string): DaIncassare[] {
  const inAgenzia = affitti.filter((a) => a.dovePaga === "agenzia" && a.dal <= oggi && (a.al === null || a.al >= oggi));
  return inAgenzia
    .filter((a, n) => inAgenzia.findIndex((b) => b.casaId === a.casaId) === n)
    .map(({ casaId, via, civico, interno, comune, societa, mese, altri }) => ({ casaId, via, civico, interno, comune, societa, mese, altri }));
}

// «Ultimi pagamenti» nella pagina della persona (sessione 5d; DESIGN.md, «Al banco»): i suoi e quelli delle società che
// rappresenta oggi, dal più recente, ciascuno con la sua ricevuta. Una sottorichiesta della stessa pagina; due letture,
// ognuna con il suo indice.
const ULTIMI = 5;
export type UltimoPagamento = Indirizzo & NumeroDellaRicevuta & {
  // L'incasso, che apre la pagina della sua ricevuta (paginaDellaRicevuta).
  modulo: string;
  casaId: string;
  mezzo: MezzoDellIncasso;
  giorno: string;
  importo: number;
  mesi: string[];
  societa: string | null;
};
export const ultimiPagamentiInJson = (persona: SQL, agenziaId: string, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object('modulo', u.id, 'casaId', c.id, 'mezzo', u.mezzo, 'giorno', u.giorno, 'importo', u.importo, 'numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto,
    'mesi', (select json_agg(k.mese order by k.mese) from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id where p.incasso_id = u.id),
    'societa', (select s.ragione_sociale from societa s where s.id = u.societa_id),
    'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune) order by u.giorno desc, u.registrato_il desc), '[]')
  from (
    select * from (
      (select i.* from incasso i where i.persona_id = ${persona} and i.agenzia_id = ${agenziaId} order by i.giorno desc, i.registrato_il desc limit ${ULTIMI})
      union all
      (select i.* from rappresentante x join incasso i on i.societa_id = x.societa_id and i.agenzia_id = ${agenziaId}
        where x.persona_id = ${persona} and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)
        order by i.giorno desc, i.registrato_il desc limit ${ULTIMI})) tutti
    order by giorno desc, registrato_il desc limit ${ULTIMI}) u
    join ricevuta r on r.incasso_id = u.id join locazione l on l.id = u.locazione_id join casa c on c.id = l.casa_id)`;

// L'incasso già registrato con quel numero di modulo, per questa casa e questa persona (o la società di cui è l'affitto).
export const registratoIn = (operatore: Operatore, { personaId, casaId, modulo }: DiChi) => sql`
  from incasso i join locazione l on l.id = i.locazione_id
  where i.id = ${modulo} and i.agenzia_id = ${operatore.agenziaId} and l.casa_id = ${casaId}
    and (i.persona_id = ${personaId} or i.societa_id is not null)`;

export type Registrato = Indirizzo & NumeroDellaRicevuta & {
  chi: string;
  casaId: string;
  mezzo: MezzoDellIncasso;
  // Solo di un bonifico non ancora consegnato: il termine parte da quando è arrivato, e può essere già passato (sessione 7b).
  daConsegnareEntro: string | null;
  importo: number;
  giorno: string;
  il: string;
  da: string;
  // Per aprire il foglio e il PDF.
  ricevutaId: string;
  // Quanto è andato a ogni mese, e quanto gli manca ancora adesso.
  parti: { mese: string; importo: number; manca: number }[];
};

export type DiChi = { personaId: string; casaId: string; modulo: string };
export const valido = (di: DiChi) => UUID.test(di.personaId) && UUID.test(di.casaId) && UUID.test(di.modulo);

// Quell'incasso come lo mostra «Incasso registrato», che è anche la pagina della sua ricevuta.
export const registratoInJson = (operatore: Operatore, di: DiChi) => sql`(
    select json_build_object('chi', parte.chi, 'casaId', c.id, 'mezzo', x.mezzo, 'importo', x.importo, 'giorno', x.giorno, 'il', x.registrato_il, 'da', d.nome || ' ' || d.cognome,
      'numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto, 'ricevutaId', r.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune,
      'daConsegnareEntro', case when x.mezzo = 'bonifico' and x.consegna_id is null
        then x.giorno + (select i.termine_giorni from incarico i where i.casa_id = c.id order by i.versione desc limit 1) end,
      'parti', (select json_agg(json_build_object('mese', k.mese, 'importo', p.importo, 'manca', t.dovuto - t.pagato) order by k.mese)
        from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) t
        where p.incasso_id = x.id))
    from incasso x join ricevuta r on r.incasso_id = x.id join account_di_lavoro d on d.id = x.da_lavoro_id
      join locazione y on y.id = x.locazione_id join casa c on c.id = y.casa_id
      cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
    where x.id = (select i.id ${registratoIn(operatore, di)}))`;

export type PaginaDellIncasso = Omit<Situazione, "personaId" | "societaId" | "locazioneId">;

// La pagina: i mesi da incassare, o l'incasso già registrato con questo modulo. Una richiesta sola; null se la persona
// oggi non paga l'affitto di questa casa.
export async function paginaDellIncasso(
  db: Database,
  operatore: Operatore,
  di: DiChi,
  oggi = oggiARoma(),
): Promise<{ registrato: Registrato } | { registrato: null; daPagare: PaginaDellIncasso } | null> {
  if (!valido(di)) return null;
  const [riga] = (
    await db.execute<{ registrato: Registrato | null; daPagare: Situazione | null }>(sql`
      select ${registratoInJson(operatore, di)} as registrato,
      (select to_json(s) from (${situazione(operatore, di.personaId, di.casaId, oggi)}) s) as "daPagare"`)
  ).rows;
  if (riga?.registrato) return { registrato: riga.registrato };
  if (!riga?.daPagare) return null;
  const { chi, via, civico, interno, comune, inAgenzia, parziali, dellaSocieta, dal, appenaEntrata, haMesi, contanti, incassi, mesi } = riga.daPagare;
  return { registrato: null, daPagare: { chi, via, civico, interno, comune, inAgenzia, parziali, dellaSocieta, dal, appenaEntrata, haMesi, contanti, incassi, mesi } };
}

// Il modulo: ogni mese con quanto mancava quando la pagina si è aperta («2027-02-01/91000»), l'importo scritto e, se è pagato
// con una ricevuta di carta, ciò che c'è sul foglio.
export type CampiDellIncasso = { mesi: string[]; importo: string; carta?: CampiDellaCarta | null };
export type EsitoIncasso =
  // Anche lo stesso modulo inviato di nuovo.
  | { esito: "registrato" }
  // Un altro modulo ha già pagato almeno uno dei mesi scelti.
  | { esito: "gia-pagato"; mesi: GiaPagato[] }
  // Lo stesso foglio di carta è già registrato, per questi o per altri mesi.
  | { esito: "carta-gia-registrata"; gia: CartaGiaRegistrata }
  // Quanto manca non è più quello che la pagina diceva: si rilegge, e non si registra. «mesi»: di quelli cambiati, gli ultimi soldi
  // scritti, se ce ne sono (sessione 7b); può essere anche solo il canone corretto.
  | { esito: "cambiato"; mesi: GiaPagato[] }
  | { esito: "impedito"; impedimento: Impedimento }
  | { esito: "non-si-incassa" }
  // Il foglio o il PDF non si sono fatti: non è registrato niente, e lo stesso modulo si può inviare di nuovo.
  | SenzaRicevuta
  | { esito: "non-trovata" };

// I mesi del modulo fra quelli che mancano davvero, e quelli che non ci sono più. «cambiati»: quanto manca non è quello che
// la pagina diceva. Vale anche per i soldi arrivati a chi possiede (arrivo.server.ts).
export function mesiScelti<Mese extends MeseDaIncassare>(ora: { mesi: Mese[] }, scritti: string[]) {
  const scelti = scritti.map((scritto) => scritto.split("/"));
  const mesi = ora.mesi.filter((m) => scelti.some(([mese]) => mese === m.mese));
  return {
    mesi,
    spariti: scelti.flatMap(([mese = ""]) => (mesi.some((m) => m.mese === mese) ? [] : [mese])),
    // Un mese scritto due volte non è una pagina di Connetto: anche lì si rilegge.
    cambiati: mesi.flatMap((m) => {
      const visti = scelti.filter(([mese]) => mese === m.mese);
      return visti.length === 1 && visti[0]?.[1] === String(manca(m)) ? [] : [m.mese];
    }),
  };
}

export const importoScritto = (scritto: string) => {
  const letto = leggiImporto(scritto.slice(0, 200));
  return "centesimi" in letto ? letto.centesimi : null;
};

// Le righe della ricevuta: i mesi a cui arriva la somma, dal più vecchio.
const inRicevuta = (importo: number, mesi: MeseDellIncasso[]): MeseInRicevuta[] =>
  dividi(importo, mesi).flatMap((p) =>
    mesi.filter((m) => m.mese === p.mese).map((m) => ({ mese: m.mese, canone: m.canone, oneri: m.oneri, giaPagato: m.pagato, pagato: p.importo })),
  );

// Il giorno dei contanti: quello del foglio di carta, se è scritto come una data, altrimenti oggi.
const giornoScritto = ({ carta }: CampiDellIncasso, oggi: string) => (carta && leggiIlFoglio({ ...carta, numero: "1", blocchetto: "" }, { oggi, dal: "" }).foglio?.giorno) || oggi;
const delFoglio = (foglio: FoglioDiCarta | null | undefined): NumeroDellaRicevuta | null =>
  foglio ? { numero: null, anno: Number(foglio.giorno.slice(0, 4)), carta: foglio.carta, blocchetto: foglio.blocchetto } : null;

// Il foglio come verrebbe con questi mesi e questo importo, in un'immagine (DESIGN.md, «Incasso al banco»). Niente si
// scrive. Null se così non si può registrare: la pagina dice già perché.
export async function anteprimaDellIncasso(
  db: Database,
  operatore: Operatore,
  di: Omit<DiChi, "modulo">,
  campi: CampiDellIncasso,
  oggi = oggiARoma(),
): Promise<Buffer | null> {
  if (!UUID.test(di.personaId) || !UUID.test(di.casaId)) return null;
  const [ora] = (await db.execute<Situazione>(situazione(operatore, di.personaId, di.casaId, oggi, giornoScritto(campi, oggi)))).rows;
  if (!ora?.inAgenzia) return null;
  const letto = campi.carta ? leggiIlFoglio(campi.carta, { oggi, dal: ora.dal }) : null;
  if (letto && !letto.foglio) return null;
  const giorno = letto?.foglio?.giorno ?? oggi;
  const { mesi, spariti, cambiati } = mesiScelti(ora, campi.mesi);
  const importo = importoScritto(campi.importo);
  if (spariti.length > 0 || cambiati.length > 0 || importo === null || cosaImpedisce({ mesi, importo, parziali: ora.parziali, contantiOggi: contantiDel(ora, giorno) })) return null;
  const { parte, ...testa } = await intestazione(db, operatore, { casaId: di.casaId, personaId: ora.personaId, societaId: ora.societaId }, oggi);
  return anteprimaDelFoglio(
    ricevutaDelCanone({ ...testa, chiPaga: parte, numero: delFoglio(letto?.foglio), registrataIl: null, giorno, segnataIl: oggi, da: nomeDi(operatore), mesi: inRicevuta(importo, mesi) }),
  );
}

export async function registraLIncasso(
  db: Database,
  operatore: Operatore,
  di: DiChi,
  campi: CampiDellIncasso,
  adesso = new Date(),
): Promise<EsitoIncasso> {
  if (!valido(di)) return { esito: "non-trovata" };
  const esito = await conLaSuaRicevuta(di.modulo, () => registraUnaVolta(db, operatore, di, campi, adesso));
  if (registratoAdesso(esito)) await avvisaDelPagamento(db, operatore, di.modulo, oggiARoma(adesso));
  return esito;
}

// «Canone pagato» (sessione 6d; PRODUCT.md §10.5): a chi ha pagato e a chi riceve la consegna, se la casa è ancora sua. Per una
// società a chi la rappresenta oggi. Se sono la stessa persona ne parte uno, quello che dice come riceve i soldi.
export async function avvisaDelPagamento(db: Database, operatore: Operatore, modulo: string, oggi: string) {
  await avvisaChiPuo("canone-pagato", async () => {
    const [y] = (
      await db.execute<Pick<Indirizzo, "via" | "civico" | "interno"> & {
        mesi: MeseNelMessaggio[];
        soloUnaParte: boolean;
        preferita: "agenzia" | "bonifico" | null;
        dellaSocieta: boolean;
        daConsegnare: RigaInElenco[];
        entra: string | null;
        paga: Recapito | null;
        riceve: Recapito | null;
      }>(sql`
        select c.via, c.civico, c.interno, c.consegna_preferita as preferita, x.indicata_societa_id is not null as "dellaSocieta",
          (select json_agg(json_build_object('mese', k.mese, 'intero', conto.pagato >= conto.dovuto) order by k.mese)
            from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) conto
            where p.incasso_id = y.id) as mesi,
          exists (select from parte_dell_incasso p join parte_dell_incasso w on w.canone_del_mese_id = p.canone_del_mese_id and w.arrivo_id is not null
            cross join lateral conto_del_mese(p.canone_del_mese_id) conto where p.incasso_id = y.id and conto.pagato >= conto.dovuto) as "soloUnaParte",
          ${daConsegnareDellaCasaInJson(sql`c.id`, operatore.agenziaId)} as "daConsegnare",
          (select min(q.dal)::text from inquilino q where q.locazione_id = l.id and (q.persona_id = y.persona_id or q.societa_id = y.societa_id) having min(q.dal) > ${oggi}::date) as entra,
          ${recapitoInJson(sql`coalesce(y.persona_id, ${chiRappresenta(sql`y.societa_id`, oggi)})`)} as paga,
          case when exists (select from proprieta q where q.casa_id = c.id and (q.persona_id = x.indicata_persona_id or q.societa_id = x.indicata_societa_id)
              and q.dal <= ${oggi}::date and (q.al is null or q.al >= ${oggi}::date))
            then ${recapitoInJson(sql`coalesce(x.indicata_persona_id, ${chiRappresenta(sql`x.indicata_societa_id`, oggi)})`)} end as riceve
        from incasso y join locazione l on l.id = y.locazione_id join casa c on c.id = l.casa_id
          join lateral (select i.indicata_persona_id, i.indicata_societa_id from incarico i where i.casa_id = c.id order by i.versione desc limit 1) x on true
        where y.id = ${modulo} and y.agenzia_id = ${operatore.agenziaId}`)
    ).rows;
    if (!y) return [];
    const conBonifico = y.dellaSocieta ? "bonifico-alla-societa" : "con-bonifico";
    // Quanto resta dei mesi pagati adesso, non degli altri che aspettano. Solo il fatto, senza «puoi ritirarlo», quando non si
    // può consegnare: tutto al compenso, o la regola del compenso manca. Se nella casa aspettano 5.000 € o più, in contanti non
    // si danno: arrivano con bonifico anche a chi li ritira in agenzia (PRODUCT.md §10.3; sessione 6e).
    const pagatiAdesso = new Set(y.mesi.map((m) => m.mese));
    const resta = y.daConsegnare.reduce((s, casa) => s + (inElenco({ ...casa, mesi: casa.mesi.filter((m) => pagatiAdesso.has(m.mese)) }).netto ?? 0), 0);
    const aspettano = y.daConsegnare.reduce((s, casa) => s + (inElenco(casa).netto ?? 0), 0);
    let comeLoRiceve: ComeLoRiceve | null = null;
    if (resta > 0) comeLoRiceve = y.preferita === "bonifico" || aspettano >= SOGLIA_DEI_CONTANTI ? conBonifico : "in-agenzia";
    const chiRiceve = { a: y.riceve, avviso: avvisoDelPagamento({ ...y, entra: null, oggi, comeLoRiceve }) };
    if (y.paga?.personaId === y.riceve?.personaId) return [chiRiceve];
    return [{ a: y.paga, avviso: avvisoDelPagamento({ ...y, oggi, comeLoRiceve: null }) }, chiRiceve];
  });
}

function registraUnaVolta(db: Database, operatore: Operatore, di: DiChi, campi: CampiDellIncasso, adesso: Date) {
  const oggi = oggiARoma(adesso);
  const giornoDeiContanti = giornoScritto(campi, oggi);
  // Il foglio di carta letto con la casa bloccata: serve ancora se un altro computer lo segna nello stesso istante.
  let foglio: FoglioDiCarta | null = null as FoglioDiCarta | null;
  return unaVoltaSola<EsitoIncasso>(db, {
    blocca: async (tx) => (await bloccaLaCasa(tx, operatore, di.casaId, oggi)) !== null,
    giaArrivato: async (esecutore) => (await esecutore.execute(sql`select 1 ${registratoIn(operatore, di)}`)).rows.length > 0,
    async arrivatoPrima(esecutore) {
      const gia = foglio && (await stessoFoglio(esecutore, operatore, foglio));
      return gia ? { esito: "carta-gia-registrata", gia } : null;
    },
    async registra(tx) {
      const [paga] = (await tx.execute<{ persona_id: string | null; societa_id: string | null }>(chiPaga(operatore, di.personaId, di.casaId, oggi))).rows;
      if (!paga) return { esito: "non-trovata" };
      // Chi paga si blocca dopo la casa e prima di contare i suoi contanti: da due computer, su due sue case, il secondo
      // aspetta e conta anche i primi.
      await tx.execute(
        paga.persona_id
          ? sql`select 1 from persona where id = ${paga.persona_id} for no key update`
          : sql`select 1 from societa where id = ${paga.societa_id} for no key update`,
      );
      const [ora] = (await tx.execute<Situazione>(situazione(operatore, di.personaId, di.casaId, oggi, giornoDeiContanti))).rows;
      if (!ora) return { esito: "non-trovata" };
      if (!ora.inAgenzia) return { esito: "non-si-incassa" };

      // Prima il foglio, poi i mesi: a chi segna di nuovo lo stesso foglio si dice quello, non «già pagato».
      if (campi.carta) {
        const letto = leggiIlFoglio(campi.carta, { oggi, dal: ora.dal });
        if (!letto.foglio) return { esito: "impedito", impedimento: letto.errori[0] ?? { perche: "numero-del-foglio" } };
        foglio = letto.foglio;
        const gia = await stessoFoglio(tx, operatore, letto.foglio);
        if (gia) return { esito: "carta-gia-registrata", gia };
      }
      const giorno = foglio?.giorno ?? oggi;

      const { mesi, spariti, cambiati } = mesiScelti(ora, campi.mesi);
      if (spariti.length > 0) {
        const giaPagati = await chiLiHaPagati(tx, ora.locazioneId, spariti);
        return { esito: giaPagati.length > 0 ? "gia-pagato" : "cambiato", mesi: giaPagati };
      }
      if (cambiati.length > 0) return { esito: "cambiato", mesi: await chiLiHaPagati(tx, ora.locazioneId, cambiati) };
      const importo = importoScritto(campi.importo);
      const impedimento = cosaImpedisce({ mesi, importo, parziali: ora.parziali, contantiOggi: contantiDel(ora, giorno), ...(giorno !== oggi && { foglioDel: giorno }) });
      if (impedimento || importo === null) return { esito: "impedito", impedimento: impedimento ?? { perche: "importo" } };

      await scriviLIncasso(tx, operatore, { modulo: di.modulo, casaId: di.casaId, da: ora, mesi, importo, giorno, mezzo: "contanti", foglio, oggi, adesso });
      return { esito: "registrato" };
    },
  });
}

// L'incasso con le sue parti, la ricevuta numerata, i suoi file e il fatto nel quaderno: uguale per i contanti, il foglio di
// carta e il bonifico sul conto di ƎE (sessione 7b), che nella ricevuta ha due giorni: quando è arrivato e quando si registra.
export async function scriviLIncasso(
  tx: Esecutore,
  operatore: Operatore,
  a: {
    modulo: string;
    casaId: string;
    da: Pick<Situazione, "locazioneId" | "personaId" | "societaId">;
    mesi: MeseDellIncasso[];
    importo: number;
    // Quando sono arrivati i soldi.
    giorno: string;
    mezzo: MezzoDellIncasso;
    foglio?: FoglioDiCarta | null;
    altriSoldi?: boolean;
    oggi: string;
    adesso: Date;
  },
) {
  const { modulo, casaId, da, mesi, importo, giorno, mezzo, foglio, oggi, adesso } = a;
  const fonte = foglio ? "piano-carta" : "banco";
  await tx.execute(sql`
    insert into incasso (id, locazione_id, agenzia_id, persona_id, societa_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il, altri_soldi)
    values (${modulo}, ${da.locazioneId}, ${operatore.agenziaId}, ${da.personaId}, ${da.societaId}, ${giorno}::date, ${importo}, ${mezzo},
      ${fonte}, ${operatore.accountDiLavoroId}, ${adesso.toISOString()}::timestamptz, ${a.altriSoldi ?? false})`);
  await scriviLeParti(tx, { incassoId: modulo }, { casaId, locazioneId: da.locazioneId, mesi, parti: dividi(importo, mesi), oggi });
  // Prima del numero, che ferma gli altri incassi dell'agenzia fino alla conferma: in quel tempo resta solo ciò che
  // vuole il numero, cioè i due file.
  const { parte, ...testa } = await intestazione(tx, operatore, { casaId, personaId: da.personaId, societaId: da.societaId }, oggi);
  const [numerata] = (
    await tx.execute<{ id: string } & NumeroDellaRicevuta>(sql`
      insert into ricevuta (incasso_id, carta, blocchetto) values (${modulo}, ${foglio?.carta ?? null}, ${foglio?.blocchetto ?? null})
      returning id, numero, anno, carta, blocchetto`)
  ).rows;
  if (!numerata) throw new Error("La ricevuta non ha preso il numero");
  const giorni = mezzo === "bonifico" ? { giorno: oggi, arrivatoIl: giorno } : { giorno, segnataIl: oggi };
  const dati = { ...testa, chiPaga: parte, numero: numerata, registrataIl: adesso.toISOString(), ...giorni, da: nomeDi(operatore), mesi: inRicevuta(importo, mesi) };
  const file = await preparaIFile(ricevutaDelCanone(dati), adesso);
  await tx.execute(sql`
    with salvati as (insert into file_della_ricevuta (ricevuta_id, tipo, contenuto)
      values ${sql.join(file.map((f) => sql`(${numerata.id}, ${f.tipo}, ${f.contenuto})`), sql`, `)})
    insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, incasso_id)
    values ('canone', 'incasso-registrato', ${fonte}, ${operatore.accountDiLavoroId}, ${da.locazioneId}, ${modulo})`);
}

// Lo stesso foglio di carta, già registrato da qualcuno dell'agenzia: stesso numero nell'anno del foglio e, se è scritto,
// stesso blocchetto. Senza il blocchetto si ferma anche davanti a uno che ce l'ha: la pagina chiede quale.
async function stessoFoglio(db: Esecutore, operatore: Operatore, { giorno, carta, blocchetto }: FoglioDiCarta): Promise<CartaGiaRegistrata | null> {
  const [gia] = (
    await db.execute<CartaGiaRegistrata>(sql`
      select d.nome || ' ' || d.cognome as chi, to_json(x.registrato_il) as il, r.numero, r.anno, r.carta, r.blocchetto, x.id as modulo,
        x.persona_id as "personaId", l.casa_id as "casaId", parte.chi as paga,
        (select json_agg(k.mese order by k.mese) from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id where p.incasso_id = x.id) as mesi
      from ricevuta r join incasso x on x.id = r.incasso_id join locazione l on l.id = x.locazione_id join account_di_lavoro d on d.id = x.da_lavoro_id
        cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
      where r.agenzia_id = ${operatore.agenziaId} and r.anno = extract(year from ${giorno}::date)::integer and r.carta = ${carta}
        and (${blocchetto}::text is null or r.blocchetto = ${blocchetto})
      order by x.registrato_il desc limit 1`)
  ).rows;
  return gia ? { ...gia, il: new Date(gia.il).toISOString() } : null;
}

// Le parti per mese di un incasso, o dei soldi arrivati a chi possiede, ognuna con quanto mancava prima (sessioni 7a e 7b): il
// database lo controlla. Si aprono i mesi che ricevono qualcosa e non sono ancora aperti, anche uno più vecchio degli altri: uno
// spuntato a cui un acconto non arriva resta da aprire. Dal mese più vecchio, che è l'ordine in cui il database li blocca.
export async function scriviLeParti(
  tx: Esecutore,
  di: { incassoId: string } | { arrivoId: string },
  { casaId, locazioneId, mesi, parti, oggi }: { casaId: string; locazioneId: string; mesi: readonly MeseDaIncassare[]; parti: readonly Parte[]; oggi: string },
) {
  const ricevono = parti.flatMap((p) => mesi.filter((m) => m.mese === p.mese).map((m) => ({ ...m, ...p, mancava: manca(m) })));
  const daAprire = ricevono.findLast((m) => !m.aperto);
  if (daAprire) {
    await tx.execute(apriIMesi(oggi, { fino: daAprire.mese, soloDi: sql`${locazioneId}::uuid` }, sql`array[${casaId}::uuid]`));
  }
  const arrivo = "arrivoId" in di;
  const righe = ricevono.map(({ mese, importo, mancava }) => ({ mese, importo, mancava }));
  await tx.execute(sql`
    insert into parte_dell_incasso (${arrivo ? sql`arrivo_id` : sql`incasso_id`}, canone_del_mese_id, importo, mancava)
    select ${arrivo ? di.arrivoId : di.incassoId}, k.id, p.importo, p.mancava
    from json_to_recordset(${JSON.stringify(righe)}::json) as p(mese date, importo integer, mancava integer)
      join canone_del_mese k on k.locazione_id = ${locazioneId} and k.mese = p.mese
    order by k.mese`);
}

// Per ogni mese, l'ultima volta che sono arrivati dei soldi: a ƎE, o a chi possiede.
export async function chiLiHaPagati(tx: Esecutore, locazioneId: string, mesi: string[]): Promise<GiaPagato[]> {
  const { rows } = await tx.execute<{ mese: string; importo: number; il: string; aChi: string | null; chi: string | null; base: Base | null; incasso: Pick<IncassoGiaScritto, "modulo" | "personaId"> & NumeroDellaRicevuta }>(sql`
    select distinct on (k.mese) k.mese::text, p.importo, to_json(coalesce(i.registrato_il, a.registrato_il)) as il,
      coalesce(n.nome || ' ' || n.cognome, s.ragione_sociale) as "aChi", d.nome || ' ' || d.cognome as chi, a.base,
      json_build_object('numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto, 'modulo', i.id, 'personaId', i.persona_id) as incasso
    from canone_del_mese k join parte_dell_incasso p on p.canone_del_mese_id = k.id
      left join incasso i on i.id = p.incasso_id left join ricevuta r on r.incasso_id = i.id
      left join arrivo a on a.id = p.arrivo_id left join persona n on n.id = a.persona_id left join societa s on s.id = a.societa_id
      left join account_di_lavoro d on d.id = coalesce(i.da_lavoro_id, a.da_lavoro_id)
    where k.locazione_id = ${locazioneId} and k.mese::text = any(${sql.param(mesi)}::text[])
    order by k.mese, coalesce(i.registrato_il, a.registrato_il) desc`);
  return rows.map(({ mese, importo, il, aChi, chi, base, incasso }) => {
    const comune = { mese, importo, il: new Date(il).toISOString() };
    return aChi === null ? { ...comune, chi: chi ?? "", ...incasso } : { ...comune, aChi, chi, ...(base && { base }) };
  });
}
