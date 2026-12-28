import { sql, type SQL } from "drizzle-orm";
import { indirizzoBreve, type Indirizzo } from "../lavoro/chi-e-dove.ts";
import { meseDopo, mesiDaAprire, scadenzaDelMese } from "../lavoro/correzione.ts";
import { regolaCompleta, type RegolaDelCompenso, type RegolaScritta } from "../lavoro/compenso.ts";
import type { DovePaga } from "../lavoro/incarico.ts";
import type { SoldiGiaScritti } from "../lavoro/arrivo.ts";
import type { NumeroDellaRicevuta } from "../lavoro/incasso.ts";
import type { MezzoDellaConsegna, MezzoDellIncasso } from "../lavoro/ricevuta.ts";
import { aLui, SOLDI_DI_CHI_RICEVE, type SoldiDiChiRiceve, type SoldiLetti } from "../lavoro/soldi-gia-scritti.server.ts";
import { CONTABILI_DA_DIRE, contabiliDelCliente, ENTRA_DA_SOLO, type ContabileDelCliente, type ContabileLetta, mesiCheAspettano } from "./contabili-di-chi-abita.server.ts";
import { decidi, leggeIlConto, leggeIlMese, leggeLaContabile, leggeLaRicevuta, NESSUNA_FONTE, rapportiDi, rappresentaOggi, type Fonti, type Periodo, type Voce } from "./tabella.ts";

// Le case di un cliente, per le sue pagine (sessione 4c; PRODUCT.md §10.7 e ARCHITECTURE.md, «Esiti della sessione 4c»).
// Una richiesta sola legge tutto ciò che lo riguarda, dentro quella che legge chi è entrato (funzione «clienteConLeCase»
// del guardiano); poi leCaseDelCliente tiene solo ciò che la tabella gli dà oggi, voce per voce. Le pagine ricevono da
// qui, mai le righe lette: il compenso con la sua regola, il termine della consegna e chi rappresenta una società non escono di qui per un
// inquilino.

// --- Come arrivano dal database.
export type RapportoLetto = {
  casaId: string;
  locazioneId: string | null;
  tipo: "proprieta" | "inquilino";
  dal: string | null;
  al: string | null;
  // La società per cui la persona ha il rapporto, con la rappresentanza; vuoti se è suo.
  societaId: string | null;
  rappresentanza: Periodo | null;
};
// «manca» arriva dalla funzione conto_del_mese, come in ogni altra pagina: sommare qui gli incassi dimenticava i soldi arrivati a
// chi possiede (sessione 7a).
// «possono»: le persone e le società che oggi possono dire che il canone di quel mese è arrivato sul loro conto (puo_ricevere_il_canone).
type MeseLetto = { mese: string; aggiunto: string | null; manca: number; versioni: (CifreDelMese & { il: string | null })[]; incassi: IncassoLetto[]; arrivi: ArrivoLetto[]; possono: string[] };
// I soldi di quel mese arrivati a chi possiede (sessione 7e). «personaId»: chi l'ha confermato; per una società, chi la rappresentava.
// Il suo nome la richiesta non lo legge: a un altro cliente si dice la società. Se l'ha scritto ƎE, su che cosa si è basata (sessione 7f):
// chi di ƎE l'ha scritto non si legge.
type ArrivoLetto = { id: string; aChiId: string; aChi: string; personaId: string | null; giorno: string; importo: number; daEE: boolean } & Pick<SoldiLetti, "base" | "fonte" | "accreditato">;
type IncassoLetto = NumeroDellaRicevuta & {
  id: string;
  ricevutaId: string;
  personaId: string | null;
  societaId: string | null;
  chi: string;
  giorno: string;
  mezzo: MezzoDellIncasso;
  // Quanto è andato a questo mese, e tutti i mesi della ricevuta.
  importo: number;
  mesi: string[];
  consegna: ConsegnaLetta | null;
};
// La consegna di quell'incasso (sessione 6d), con il conto salvato per questo mese (parte_della_consegna): non si rifà.
// «personaId» e «chi»: chi l'ha ritirata, o chi ha dato la delega; per una società, chi la rappresentava quel giorno. La
// ricevuta manca per quelle registrate prima della sessione 6c.
type ConsegnaLetta = ContoDellaConsegna & {
  id: string;
  giorno: string;
  mezzo: MezzoDellaConsegna;
  // Quanto in tutto, con ogni suo mese.
  importo: number;
  // La persona o la società a cui è andata: un bonifico lo conferma lei, o chi rappresenta la società quel giorno.
  aChiId: string;
  personaId: string | null;
  chi: string;
  societa: string | null;
  delegato: string | null;
  delegaDel: string | null;
  conferma: ConfermaLetta | null;
  ricevuta: { id: string; numero: number; anno: number } | null;
};
export type ContoDellaConsegna = { trattenuto: boolean; incassato: number; calcolato: number; compenso: number; motivo: string | null };
// Il conto su cui si paga (sessione 7d): esce di qui solo per chi lo può leggere (leggeIlConto).
type ContoLetto = { intestatario: string; iban: string; giorno: string; numero: number };
type CasaLetta = Indirizzo & {
  id: string;
  attivaDal: string;
  // «daSolo»: entra in Connetto da sé; si guarda solo dove il canone va a chi possiede (sessione 7h).
  proprietari: { id: string; nome: string; daSolo: boolean }[];
  incarico: { versione: string; dove: DovePaga | null; termine: number | null; trattenuto: boolean | null; regola: RegolaScritta; indicataId: string | null; indicata: string | null; contoDellaCasa: ContoLetto | null; contoDiChiRiceve: ContoLetto | null } | null;
  // Come chi possiede vuole i soldi (PRODUCT.md §10.3): sta nella casa, non nell'incarico, e può mancare.
  consegnaPreferita: ConsegnaPreferita;
  locazioni: {
    id: string;
    dal: string | null;
    al: string | null;
    // Anche chi c'era prima: un mese ancora aperto resta il suo (sessione 7e).
    inquilini: { nome: string; dal: string | null; al: string | null }[];
    // Il foglio «Dove si paga» che hanno in mano dice un altro conto, e quello di adesso non è scritto: si chiama ƎE.
    foglioSuperato: boolean;
    foglioConUnAltroConto: boolean;
    // Il canone in vigore: il giorno in cui scade ogni mese e quanto si paga, per dire il prossimo.
    inVigore: { giorno: number | null; importo: number | null; canone: number | null; oneri: number | null } | null;
    // Il mese di oggi e quelli dopo già aperti (pagati in anticipo, sessione 5b), con i loro incassi; e quelli di prima con
    // soldi non ancora consegnati (sessione 6d), o con un bonifico da confermare o confermato oggi (6e); e, dove il canone è mai andato a
    // chi possiede, tutti quelli ancora aperti (7e). Ognuno com'è stato aperto e dopo ogni correzione, in ordine: vale l'ultima
    // (sessione 5a).
    mesi: MeseLetto[];
    // Le contabili di chi abita, dove il canone è mai andato a chi possiede (sessione 7h).
    contabili: ContabileLetta[];
  }[];
  // Chi possiede e ha già visto lo stato del canone questo mese (scelta K).
  visti: string[];
  // Dove il canone è andato almeno una volta a chi possiede (sessione 7e): chi può confermare il mese che viene, e i soldi già
  // andati a chi lo riceve.
  diretto: boolean;
  possonoPoi: string[];
  scritti: SoldiDiChiRiceve[];
};
type SocietaLetta = {
  id: string;
  ragioneSociale: string;
  partitaIva: string;
  via: string;
  civico: string;
  comune: string;
  rappresenta: Periodo[];
  rappresentanti: { nome: string; dal: string; al: string | null; documento: "visura-camerale" | "altro"; nota: string | null; documentoDel: string }[];
};
export type LeCaseLette = {
  agenzia: { id: string; indirizzo: string | null; telefono: string | null; orari: string | null };
  rapporti: RapportoLetto[];
  case: CasaLetta[];
  societa: SocietaLetta[];
};

// Un pezzo della richiesta che legge la persona («from persona»). Le case solo se attive (§10.7, «Casa non ancora
// attiva»). Nomi e ragioni sociali si cercano per codice: con poche righe PostgreSQL preferirebbe leggerle tutte, e il
// controllo della velocità non vuole letture intere (prova/velocita.ts).
export const nomeDi = (personaId: SQL, societaId: SQL) => sql`coalesce(
  (select n.nome || ' ' || n.cognome from persona n where n.id = ${personaId}),
  (select s.ragione_sociale from societa s where s.id = ${societaId}))`;
const rappresentanza = sql`json_build_object('dal', rp.dal, 'al', rp.al)`;
// La persona che legge la richiesta di fuori, scritta per intero: qui dentro ci sono altre colonne «id».
const me = sql`persona.id`;

// Tutti i rapporti che la riguardano, anche finiti: i suoi e quelli delle società che rappresenta o ha rappresentato, ognuno
// con la rappresentanza da cui viene. Quali valgono oggi lo decide la tabella.
export const I_SUOI_RAPPORTI = sql`rapporti as materialized (
      select r.casa_id, null::uuid as locazione_id, 'proprieta' as tipo, r.dal, r.al, null::uuid as societa_id, null::json as rappresentanza
      from proprieta r where r.persona_id = ${me}
      union all
      select l.casa_id, l.id, 'inquilino', r.dal, r.al, null, null
      from inquilino r join locazione l on l.id = r.locazione_id where r.persona_id = ${me}
      union all
      select r.casa_id, null, 'proprieta', r.dal, r.al, rp.societa_id, ${rappresentanza}
      from rappresentante rp join proprieta r on r.societa_id = rp.societa_id where rp.persona_id = ${me}
      union all
      select l.casa_id, l.id, 'inquilino', r.dal, r.al, rp.societa_id, ${rappresentanza}
      from rappresentante rp join inquilino r on r.societa_id = rp.societa_id join locazione l on l.id = r.locazione_id
      where rp.persona_id = ${me}
    )`;
export const RAPPORTI_IN_JSON = sql`(select coalesce(json_agg(json_build_object('casaId', x.casa_id, 'locazioneId', x.locazione_id, 'tipo', x.tipo,
        'dal', x.dal, 'al', x.al, 'societaId', x.societa_id, 'rappresentanza', x.rappresentanza)), '[]') from rapporti x)`;

// Di una consegna «u»: la persona indicata nell'incarico o, per una società, chi la rappresentava quel giorno.
export const CHI_RICEVE = sql`coalesce(u.persona_id, (select rp.persona_id from rappresentante rp where rp.id = u.rappresentante_id))`;
// Il suo «Ricevuto», se è un bonifico (sessione 6e): chi l'ha premuto, il giorno e l'ora.
export type ConfermaLetta = { personaId: string; da: string; giorno: string };
export const LA_CONFERMA = sql`(select json_build_object('personaId', z.persona_id, 'da', (select n.nome || ' ' || n.cognome from persona n where n.id = z.persona_id),
    'giorno', to_char(z.confermata_il at time zone 'Europe/Rome', 'YYYY-MM-DD'))
  from conferma_della_consegna z where z.consegna_id = u.id)`;

// Gli incassi di una locazione «l» della casa «c» non ancora consegnati, con il loro indice (migrazione 0028).
const DA_CONSEGNARE = sql`incasso y where y.agenzia_id = c.agenzia_id and y.locazione_id = l.id and y.consegna_id is null`;
// I mesi della casa «c» con un bonifico non ancora confermato, o confermato oggi (sessione 6e).
const DA_CONFERMARE = (oggi: string) => sql`array(select q.canone_del_mese_id from consegna u join parte_della_consegna q on q.consegna_id = u.id
  where u.casa_id = c.id and u.agenzia_id = c.agenzia_id and u.mezzo = 'bonifico'
    and not exists (select from conferma_della_consegna z where z.consegna_id = u.id and z.confermata_il < ${oggi}::timestamp at time zone 'Europe/Rome'))`;

const contoInJson = (id: SQL) => sql`(select json_build_object('intestatario', k.intestatario, 'iban', k.iban, 'giorno', k.giorno, 'numero', k.numero) from conto_bancario k where k.id = ${id})`;
// Il foglio dato a chi abita la locazione «l» della casa «c» è di prima, se dice un conto che non c'è più, o di pagare altrove.
const FOGLIO_SUPERATO = (oggi: string) => sql`exists (select from inquilino q join dove_si_paga dp on dp.inquilino_id = q.id join incarico j on j.id = dp.incarico_id
    join lateral (select * from incarico v where v.casa_id = c.id order by v.versione desc limit 1) ora on true
  where q.locazione_id = l.id and ora.dove_paga <> 'agenzia' and conto_della_casa(c.id, ${oggi}::date) is null
    and (dp.conto_id is not null or (j.dove_paga, j.indicata_persona_id, j.indicata_societa_id) is distinct from (ora.dove_paga, ora.indicata_persona_id, ora.indicata_societa_id)))`;

// Chi abita la locazione «l» ha avuto un foglio con un altro conto, o con l'IBAN scritto a mano: anche prima dell'inizio dell'affitto.
const FOGLIO_CON_UN_ALTRO_CONTO = (oggi: string) => sql`exists (select from inquilino q join dove_si_paga dp on dp.inquilino_id = q.id
  where q.locazione_id = l.id and dp.conto_id is distinct from conto_della_casa(c.id, ${oggi}::date))`;

// Dove il canone va, o è andato, a chi possiede (sessione 7e): i mesi di prima ancora aperti della casa «c», con tutti quelli di un
// affitto finito, e chi può confermarne uno. Quelli da prima di Connetto («aggiunto») si leggono ma non si confermano: li segue ƎE fino
// al pezzo 9, e li scarta mesiAperti.
const DIRETTO = sql`exists(select from incarico i where i.casa_id = c.id and i.dove_paga = 'bonifico-proprietario')`;
// La persona, e le società che rappresenta oggi: solo i loro soldi si leggono anche da un'altra casa dello stesso inquilino (sessione 7m).
const PER_CHI_GUARDA = (oggi: string) => sql`select ${me} union all select rp.societa_id from rappresentante rp where rp.persona_id = ${me} and rp.dal <= ${oggi}::date and (rp.al is null or rp.al >= ${oggi}::date)`;
const DI_PRIMA_APERTI = (mese: string, oggi: string) => sql`case when d.diretto then array(select k.id from locazione l join canone_del_mese k on k.locazione_id = l.id cross join lateral conto_del_mese(k.id) t
  where l.casa_id = c.id and (k.mese < ${mese}::date or l.al < ${oggi}::date) and t.dovuto > t.pagato) else '{}'::uuid[] end`;
const CHI_PUO_CONFERMARE = (mese: SQL, oggi: string) => sql`case when d.diretto then (select coalesce(json_agg(coalesce(x.persona, x.societa)), '[]')
  from (select distinct i.indicata_persona_id as persona, i.indicata_societa_id as societa from incarico i where i.casa_id = c.id and i.dove_paga = 'bonifico-proprietario') x
  where puo_ricevere_il_canone(c.id, ${mese}, x.persona, x.societa, ${oggi}::date)) else '[]'::json end`;
const GLI_ARRIVI = sql`case when d.diretto then (select coalesce(json_agg(json_build_object('id', a.id, 'aChiId', coalesce(a.persona_id, a.societa_id), 'aChi', ${nomeDi(sql`a.persona_id`, sql`a.societa_id`)},
    'personaId', coalesce(a.persona_id, (select rp.persona_id from rappresentante rp where rp.id = a.rappresentante_id)),
    'giorno', (a.registrato_il at time zone 'Europe/Rome')::date, 'importo', p.importo, 'daEE', a.da_lavoro_id is not null, 'base', a.base, 'fonte', a.fonte, 'accreditato', a.accreditato_il) order by a.registrato_il), '[]')
  from parte_dell_incasso p join arrivo a on a.id = p.arrivo_id where p.canone_del_mese_id = k.id) else '[]'::json end`;

const meseDiOggi = (oggi: string) => `${oggi.slice(0, 7)}-01`;
export function leCaseInSql(oggi: string): SQL<LeCaseLette> {
  const mese = meseDiOggi(oggi);
  return sql<LeCaseLette>`(
    with ${I_SUOI_RAPPORTI}
    select json_build_object(
      'agenzia', (select json_build_object('id', a.id, 'indirizzo', a.indirizzo, 'telefono', a.telefono, 'orari', a.orari)
        from agenzia a where a.id = persona.agenzia_id),
      'rapporti', ${RAPPORTI_IN_JSON},
      'case', (select coalesce(json_agg(json_build_object(
          'id', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune,
          'proprietari', (select coalesce(json_agg(json_build_object('id', coalesce(r.persona_id, r.societa_id),
              'nome', ${nomeDi(sql`r.persona_id`, sql`r.societa_id`)}, 'daSolo', d.diretto and ${ENTRA_DA_SOLO(sql`r.persona_id`, sql`r.societa_id`, oggi)}) order by r.dal, r.creato_il, r.id), '[]')
            from proprieta r where r.casa_id = c.id and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)),
          'incarico', (select json_build_object('versione', i.versione::text, 'dove', i.dove_paga, 'termine', i.termine_giorni, 'trattenuto', i.compenso_trattenuto,
              'regola', json_build_object('come', i.compenso_come, 'valore', i.compenso_valore, 'iva', i.compenso_iva),
              'indicataId', coalesce(i.indicata_persona_id, i.indicata_societa_id),
              'indicata', ${nomeDi(sql`i.indicata_persona_id`, sql`i.indicata_societa_id`)}, 'contoDellaCasa', ${contoInJson(sql`conto_della_casa(c.id, ${oggi}::date)`)},
              'contoDiChiRiceve', case when num_nonnulls(i.indicata_persona_id, i.indicata_societa_id) = 1 then ${contoInJson(sql`conto_in_vigore(i.agenzia_id, i.indicata_persona_id, i.indicata_societa_id)`)} end)
            from incarico i where i.casa_id = c.id order by i.versione desc limit 1),
          'consegnaPreferita', c.consegna_preferita,
          'locazioni', (select coalesce(json_agg(json_build_object('id', l.id, 'dal', l.dal, 'al', l.al, 'foglioSuperato', ${FOGLIO_SUPERATO(oggi)}, 'foglioConUnAltroConto', ${FOGLIO_CON_UN_ALTRO_CONTO(oggi)},
              'inVigore', (select json_build_object('giorno', v.giorno_di_scadenza, 'importo', v.canone + v.oneri, 'canone', v.canone, 'oneri', v.oneri) from canone_in_vigore(l.id) v),
              'contabili', case when d.diretto then ${CONTABILI_DA_DIRE(sql`b.locazione_id = l.id`, oggi)} else '[]'::json end,
              'inquilini', (select coalesce(json_agg(json_build_object('dal', q.dal, 'al', q.al, 'nome', ${nomeDi(sql`q.persona_id`, sql`q.societa_id`)})
                  order by q.dal, q.creato_il, q.id), '[]')
                from inquilino q where q.locazione_id = l.id),
              'mesi', (select coalesce(json_agg(json_build_object('mese', k.mese, 'aggiunto', k.aggiunto_il, 'manca', (select t.dovuto - t.pagato from conto_del_mese(k.id) t), 'arrivi', ${GLI_ARRIVI}, 'possono', ${CHI_PUO_CONFERMARE(sql`k.mese`, oggi)},
                  'versioni', (select json_agg(json_build_object('il', v.corretto_il,
                    'scadenza', v.scadenza, 'canone', v.canone, 'oneri', v.oneri) order by v.posto) from versioni_del_mese(k.id) v),
                  'incassi', (select coalesce(json_agg(json_build_object('id', i.id, 'ricevutaId', r.id, 'numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto,
                      'personaId', i.persona_id, 'societaId', i.societa_id, 'chi', ${nomeDi(sql`i.persona_id`, sql`i.societa_id`)},
                      'giorno', i.giorno, 'mezzo', i.mezzo, 'importo', p.importo,
                      'mesi', (select json_agg(km.mese order by km.mese) from parte_dell_incasso pm join canone_del_mese km on km.id = pm.canone_del_mese_id
                        where pm.incasso_id = i.id),
                      'consegna', (select json_build_object('id', u.id, 'giorno', u.giorno, 'mezzo', u.mezzo, 'importo', u.importo, 'aChiId', coalesce(u.persona_id, u.societa_id), 'personaId', ${CHI_RICEVE},
                          'chi', (select n.nome || ' ' || n.cognome from persona n where n.id = ${CHI_RICEVE}),
                          'societa', (select s.ragione_sociale from societa s where s.id = u.societa_id), 'delegato', u.delegato, 'delegaDel', u.delega_del, 'conferma', ${LA_CONFERMA},
                          'trattenuto', (select n.compenso_trattenuto from incarico n where n.id = u.incarico_id),
                          'incassato', q.incassato, 'calcolato', q.calcolato, 'compenso', q.compenso, 'motivo', q.motivo,
                          'ricevuta', (select json_build_object('id', w.id, 'numero', w.numero, 'anno', w.anno) from ricevuta w where w.consegna_id = u.id))
                        from consegna u join parte_della_consegna q on q.consegna_id = u.id and q.canone_del_mese_id = k.id where u.id = i.consegna_id)) order by i.giorno, i.registrato_il, r.numero), '[]')
                    from parte_dell_incasso p join incasso i on i.id = p.incasso_id join ricevuta r on r.incasso_id = i.id
                    where p.canone_del_mese_id = k.id)) order by k.mese), '[]')
                from canone_del_mese k where k.locazione_id = l.id and (k.mese >= ${mese}::date
                  or k.id = any(d.mesi) or k.id = any(v.mesi) or k.id = any(array(select w.canone_del_mese_id from parte_dell_incasso w where w.incasso_id = any(array(select y.id from ${DA_CONSEGNARE}))))))) order by l.dal), '[]')
            from locazione l where l.casa_id = c.id and (l.al is null or l.al >= ${oggi}::date or exists(select from ${DA_CONSEGNARE})
              or exists(select from canone_del_mese k where k.id = any(d.mesi || v.mesi) and k.locazione_id = l.id))),
          'attivaDal', c.attiva_dal, 'diretto', d.diretto, 'possonoPoi', ${CHI_PUO_CONFERMARE(sql`${meseDopo(oggi)}::date`, oggi)},
          'scritti', case when d.diretto then ${SOLDI_DI_CHI_RICEVE(sql`c.id`, oggi, { diChi: PER_CHI_GUARDA(oggi) })} else '[]'::json end,
          'visti', (select coalesce(json_agg(coalesce(v.persona_id, v.societa_id)), '[]') from stato_visto v
            where v.casa_id = c.id and v.mese = ${mese}::date)) order by c.via, c.civico, c.interno, c.id), '[]')
        from casa c cross join lateral (select ${DA_CONFERMARE(oggi)} as mesi, ${DIRETTO} as diretto) d cross join lateral (select ${DI_PRIMA_APERTI(mese, oggi)} as mesi) v
        where c.id = any(array(select x.casa_id from rapporti x)) and c.attiva_dal <= ${oggi}::date),
      'societa', (select coalesce(json_agg(y.societa order by y.societa->>'ragioneSociale', y.societa->>'id'), '[]') from (
        select (select json_build_object('id', s.id, 'ragioneSociale', s.ragione_sociale, 'partitaIva', s.partita_iva,
            'via', s.via, 'civico', s.civico, 'comune', s.comune,
            'rappresenta', (select json_agg(${rappresentanza}) from rappresentante rp where rp.societa_id = s.id and rp.persona_id = ${me}),
            'rappresentanti', (select json_agg(json_build_object('nome', p.nome || ' ' || p.cognome, 'dal', x.dal, 'al', x.al,
                'documento', x.documento, 'nota', x.documento_nota, 'documentoDel', x.documento_del) order by x.dal desc)
              from rappresentante x join persona p on p.id = x.persona_id where x.societa_id = s.id))
          from societa s where s.id = m.societa_id) as societa
        from (select distinct rp.societa_id from rappresentante rp where rp.persona_id = ${me}) m) y)))`;
}

// --- Ciò che il cliente vede oggi.
// «corretto»: il giorno dell'ultima correzione che in questo mese ha cambiato qualcosa, e com'era prima (PRODUCT.md §10.3).
// Chi ha corretto e il motivo restano dell'operatore: la richiesta non li legge nemmeno.
type CifreDelMese = { scadenza: string; canone: number; oneri: number };
// Un pagamento di un mese (sessione 5d), e quanto manca ancora: chi, quando, quanto è andato a quel mese. In contanti, in agenzia, o con un
// bonifico sul conto di ƎE: allora «giorno» è quello in cui è arrivato (sessione 7b). I soldi arrivati a chi possiede stanno in «arrivi». «lui»: ha pagato chi guarda, o la società per cui guarda. La ricevuta
// può mancare: dice anche mesi che chi guarda non può leggere (leggeLaRicevuta, nella tabella).
// «consegna»: quando chi possiede ha avuto quei soldi, e da chi; vuota se aspettano ancora, e sempre per chi abita la casa.
export type PagamentoDelMese = NumeroDellaRicevuta & { id: string; chi: string; lui: boolean; giorno: string; mezzo: MezzoDellIncasso; importo: number; ricevutaId: string | null; consegna: ConsegnaDelMese | null };
// «tu»: chi l'ha ritirata, o ha dato la delega, è la persona che guarda. Di un bonifico (sessione 6e): «aspetta», può ancora
// essere confermato, perché chi l'ha avuto possiede ancora la casa; «tocca», lo può fare chi guarda; «contabile», la può aprire.
// «chi» e «conferma.da» sono vuoti quando i soldi sono di una società che non è di chi guarda: il nome di chi la rappresenta lo legge
// solo il suo rappresentante (PRODUCT.md §10.7, «Dati della società»; sessione 7e), gli altri leggono «societa».
export type ConsegnaDelMese = Omit<ConsegnaLetta, "personaId" | "aChiId" | "conferma" | "chi"> & {
  chi: string | null;
  tu: boolean;
  aspetta: boolean;
  tocca: boolean;
  contabile: boolean;
  conferma: (Omit<ConfermaLetta, "personaId" | "da"> & { da: string | null; tu: boolean }) | null;
};
// «aggiunto»: il giorno in cui ƎE ha aggiunto un mese da prima di Connetto (sessione 5e); chi l'ha aggiunto resta dell'operatore.
// «confermano»: chi può dire che è arrivato sul suo conto, fra chi possiede la casa (sessione 7e): la persona, o la società.
export type MeseDellaCasa = CifreDelMese & { mese: string; aggiunto: string | null; corretto: { il: string; prima: CifreDelMese } | null; pagamenti: PagamentoDelMese[]; arrivi: ArrivoDelMese[]; manca: number; confermano: ChiConferma[] };
// «tu»: l'ha confermato chi guarda, o l'ha scritto ƎE e i soldi li ha avuti chi guarda. «suoi»: li ha avuti chi guarda, o la società per cui
// guarda. «aChi» è la persona o la società che ha avuto i soldi: il nome di chi la rappresenta non esce di qui.
export type ArrivoDelMese = Omit<ArrivoLetto, "aChiId" | "personaId"> & { tu: boolean; suoi: boolean };
// Un affitto con mesi da confermare a chi possiede (sessione 7e), anche finito. «diPrima»: i mesi di prima ancora aperti, dal più
// vecchio, ognuno con chi abitava lì allora. «tocca»: il solo che chi guarda può confermare adesso, il più vecchio aperto o quello che
// viene; con che cosa è già scritto di quel mese e di quei soldi, e gli altri che potrà confermare dopo.
export type MeseAperto = { mese: string; scadenza: string; dovuto: number; manca: number; inquilini: string[]; confermano: ChiConferma[] };
// «daSolo»: entra in Connetto da sé; se no lo conferma tramite ƎE (rilettura della fine del pezzo 7).
type ChiConferma = { nome: string; lui: boolean; daSolo: boolean };
// «mesi»: quel mese e, se una contabile da confermare ne copre altri dopo, anche quelli (sessione 7h): si confermano insieme, dal più vecchio.
export type AffittoAperto = { id: string; diPrima: MeseAperto[]; tocca: (MeseAperto & { mesi: MeseAperto[]; scritti: SoldiGiaScritti[]; dopo: MeseAperto[]; seguitiDaEE: { mese: string; manca: number }[] }) | null };
// A chi si può mandare una contabile, e per quali mesi: dal più vecchio che non ne ha già una da confermare, di fila, fino a quello che
// viene (sessione 7h, scelta E).
export type ContabileDaMandare = { aId: string; a: string; daSolo: boolean; mesi: { mese: string; manca: number }[] };
// Le cifre che può avere la contabile di un mese non ancora pagato (sessione 7l): ciò che manca, tutto il dovuto, il solo canone, i soli oneri.
export type CifreDiUnMese = { mese: string; cifre: number[] };
export type ConsegnaPreferita = "agenzia" | "bonifico" | null;
export type CasaDelCliente = {
  casaId: string;
  indirizzo: Indirizzo;
  ruolo: "proprietario" | "inquilino";
  // La società per cui la vede, se è il suo rappresentante; e chi possiede o abita: la persona o la società.
  perLa: { id: string; ragioneSociale: string } | null;
  proprietari: string[];
  // L'affitto in corso; per chi possiede anche quello che deve cominciare, se la casa è libera.
  // «inAnticipo»: i mesi dopo quello di oggi, già pagati o pagati in parte. «prossimo»: il primo mese dopo quello di oggi
  // non ancora pagato, se l'affitto e il rapporto di chi guarda arrivano fin lì, con quanto manca: tutto il canone in vigore,
  // o il resto se ne è già arrivata una parte. «daScrivere»: il mese in corso è dovuto, e la notte non l'ha ancora scritto; se non è dovuto
  // (la casa attivata dopo la scadenza, l'affitto che comincia o finisce a metà) in Connetto non ci sarà mai.
  affitto: {
    locazioneId: string;
    dal: string;
    cominciato: boolean;
    inquilini: string[];
    mese: MeseDellaCasa | null;
    daScrivere: boolean;
    inAnticipo: MeseDellaCasa[];
    prossimo: { mese: string; scadenza: string; manca: number; inParte: boolean } | null;
  } | null;
  // Gli altri mesi con soldi non ancora consegnati, o con un bonifico da confermare o confermato oggi, dal più vecchio (sessioni 6d e 6e): quelli prima di oggi, e tutti quelli di un
  // affitto finito. Solo a chi legge la consegna: per chi abita la casa è sempre vuoto.
  daPrima: MeseDellaCasa[];
  // Dove il canone va, o è andato, a chi possiede (sessione 7e). «versione»: dell'incarico che lo dice, e «ricevuti» gli ultimi soldi
  // andati a chi guarda per questa casa: vuoti per chi non può confermare. «confermatiDiPrima»: i mesi già finiti che un altro ha
  // confermato da poco, per chi li legge: quelli del mese in corso sono nel mese.
  aperti: AffittoAperto[];
  versione: string | null;
  ricevuti: SoldiGiaScritti[];
  confermatiDiPrima: (SoldiGiaScritti & { aChi: string })[];
  // Le contabili di chi abita (sessione 7h): quelle che chi guarda può aprire, e delle altre che c'è e di chi è, finché aspetta. Solo per
  // chi abita: a chi ne può mandare una, e per quali mesi.
  contabili: ContabileDelCliente[];
  daMandare: ContabileDaMandare[];
  cheBastano: CifreDiUnMese[];
  // Dove si paga e a chi va il canone; la consegna (termine, compenso e come la vuole) solo per chi possiede; la regola manca se
  // l'incarico è stato firmato prima che la chiedesse (sessione 6a, scelta K). «lui»: è chi guarda, o la
  // società per cui guarda.
  dove: DovePaga | null;
  // «daSolo» come per chi conferma: dove il canone va a ƎE non si guarda, e non vuol dire niente.
  aChi: ChiConferma | null;
  // L'IBAN (sessione 7d): per chi abita, quello su cui paga; per chi riceve i soldi, il suo, qualunque sia la strada. Per ogni altro, e se
  // manca, è vuoto. «cambiatoIl»: se è cambiato da quando c'è questo affitto, o dopo un foglio dato prima. «foglioSuperato»: manca, e il foglio dato prima dice un altro conto.
  conto: { intestatario: string; iban: string; scrittoIl: string; cambiatoIl: string | null } | null;
  foglioSuperato: boolean;
  consegna: { termine: number; trattenuto: boolean; regola: RegolaDelCompenso | null; preferita: ConsegnaPreferita } | null;
  // Se chi guarda legge quel mese di questo affitto: chi abita, da quando è entrato (tabella.ts). Per ciò che si chiede fuori da qui.
  leggeIlMese: (mese: string) => boolean;
  // Ha già visto lo stato del canone questo mese (scelta K); per gli inquilini non si guarda.
  visto: boolean;
};
// «aperti»: i suoi mesi non ancora tutti pagati, dove il canone andava a chi possiede: li sistema ƎE (sessione 7e, scelta N).
export type CasaDiPrima = { indirizzo: Indirizzo; al: string; finoAl: string; perLa: string | null; aperti: { mese: string; manca: number }[] };
export type SocietaDelCliente = Omit<SocietaLetta, "via" | "civico" | "comune" | "rappresenta" | "rappresentanti"> & {
  sede: string;
  rappresentanti: { nome: string; dal: string; al: string | null; documento: string; documentoDel: string }[];
};
export type LeCaseDelCliente = {
  agenzia: LeCaseLette["agenzia"];
  case: CasaDelCliente[];
  // Chi non vede la casa (§10.7, decisione dell'utente del 21/12/2026): la casa e il giorno, la società e il giorno.
  // Nient'altro, nemmeno il codice della casa.
  nonAncora: { via: string; civico: string; dal: string; perLa: string | null }[];
  nonPiu: { ragioneSociale: string; al: string }[];
  // Dove abitava: contratto e ricevute per 5 anni (§10.8).
  diPrima: CasaDiPrima[];
  // I dati delle società che rappresenta oggi (riga «dati della società» di §10.7).
  societa: SocietaDelCliente[];
};

const documentoDi = (r: { documento: "visura-camerale" | "altro"; nota: string | null }) =>
  r.documento === "visura-camerale" ? "visura camerale" : (r.nota ?? "altro documento");
const periodo = (r: Periodo): Periodo => ({ dal: r.dal, al: r.al });

// Le fonti per la tabella dai rapporti letti con una casa attiva: i suoi, e quelli di ogni società con la rappresentanza da
// cui vengono.
export function fontiDi(rr: readonly RapportoLetto[]): Fonti {
  const di = (tipo: RapportoLetto["tipo"], quali: readonly RapportoLetto[]) => quali.filter((r) => r.tipo === tipo).map(periodo);
  const suoi = rr.filter((r) => r.rappresentanza === null);
  return {
    ...NESSUNA_FONTE,
    casaAttiva: true,
    proprieta: di("proprieta", suoi),
    inquilino: di("inquilino", suoi),
    perLeSocieta: rr.flatMap((r) =>
      r.rappresentanza ? [{ rappresentanza: r.rappresentanza, proprieta: di("proprieta", [r]), inquilino: di("inquilino", [r]) }] : [],
    ),
  };
}

// «chi»: la persona, o la società per cui guarda. La consegna e il compenso solo a chi li legge oggi (§10.7, «Consegna e
// riepilogo»): mai a chi abita la casa.
type ChiGuarda = { chi: string; personaId: string; proprietari: CasaLetta["proprietari"] };
const chiConferma = (m: Pick<MeseLetto, "possono">, { chi, proprietari }: Pick<ChiGuarda, "chi" | "proprietari">) => proprietari.filter((p) => m.possono.includes(p.id)).map((p) => ({ nome: p.nome, lui: p.id === chi, daSolo: p.daSolo }));
const daConfermare = (c: ConsegnaLetta, proprietari: ChiGuarda["proprietari"]) => c.mezzo === "bonifico" && c.conferma === null && proprietari.some((p) => p.id === c.aChiId);
function meseDellaCasa(letto: MeseLetto | undefined, sue: Fonti, { chi, personaId: chiGuarda, proprietari }: ChiGuarda, oggi: string): MeseDellaCasa | null {
  const ora = letto?.versioni.at(-1);
  if (!letto || !ora) return null;
  const cambiata = letto.versioni.findLastIndex((v, n) => {
    const prima = letto.versioni[n - 1];
    return prima && (v.scadenza !== prima.scadenza || v.canone !== prima.canone || v.oneri !== prima.oneri);
  });
  const il = letto.versioni[cambiata]?.il;
  const prima = letto.versioni[cambiata - 1];
  const cifre = ({ scadenza, canone, oneri }: CifreDelMese): CifreDelMese => ({ scadenza, canone, oneri });
  const leggeLaConsegna = decidi("consegna", sue, oggi) !== null;
  const laConsegna = (letta: ConsegnaLetta): ConsegnaDelMese => {
    const { personaId, aChiId, conferma, chi: persona, ...consegna } = letta;
    const siDice = letta.societa === null || aChiId === chi;
    const aspetta = daConfermare(letta, proprietari);
    return {
      ...consegna,
      tu: personaId === chiGuarda,
      aspetta,
      tocca: aspetta && aChiId === chi,
      contabile: consegna.mezzo === "bonifico" && leggeLaContabile(sue, aChiId === chi, oggi),
      chi: siDice ? persona : null,
      conferma: conferma && { da: siDice ? conferma.da : null, giorno: conferma.giorno, tu: conferma.personaId === chiGuarda },
    };
  };
  return {
    mese: letto.mese,
    aggiunto: letto.aggiunto,
    ...cifre(ora),
    corretto: il && prima ? { il, prima: cifre(prima) } : null,
    manca: letto.manca,
    confermano: letto.manca > 0 && letto.aggiunto === null ? chiConferma(letto, { chi, proprietari }) : [],
    arrivi: letto.arrivi.map(({ aChiId, personaId, ...a }) => ({ ...a, tu: a.daEE ? aChiId === chiGuarda : personaId === chiGuarda, suoi: aChiId === chi })),
    pagamenti: letto.incassi.map(({ ricevutaId, personaId, societaId, mesi, consegna, ...pagamento }) => {
      const lui = (personaId ?? societaId) === chi;
      return { ...pagamento, lui, consegna: consegna && leggeLaConsegna ? laConsegna(consegna) : null, ricevutaId: leggeLaRicevuta(sue, { mesi, haPagato: lui }, oggi) ? ricevutaId : null };
    }),
  };
}

// Il primo mese dopo quello di oggi che non è già pagato per intero, con la regola del lavoro notturno per il giorno
// (src/notte/canoni.server.ts): niente se l'affitto finisce prima, o se quel mese non sarà più di chi guarda.
function prossimoMese(affitto: CasaLetta["locazioni"][number], inAnticipo: readonly MeseDellaCasa[], sue: Fonti, oggi: string) {
  let mese = meseDopo(oggi);
  while (inAnticipo.some((m) => m.mese === mese && m.manca === 0)) mese = meseDopo(mese);
  const aperto = inAnticipo.find((m) => m.mese === mese);
  const { giorno = null, importo = null } = affitto.inVigore ?? {};
  const scadenza = aperto?.scadenza ?? (giorno && scadenzaDelMese(mese, giorno));
  const manca = aperto?.manca ?? importo;
  if (!scadenza || manca === null || (affitto.al !== null && scadenza > affitto.al) || !leggeIlMese(sue, mese, oggi)) return null;
  return { mese, scadenza, manca, inParte: aperto !== undefined && aperto.manca < aperto.canone + aperto.oneri };
}

// I mesi aperti dove il canone va a chi possiede, affitto per affitto (sessione 7e; scelta N): il mese che aspetta resta di chi c'era,
// anche se è cominciato quello dopo o se è cambiato l'inquilino. «corrente»: l'affitto della pagina, con il mese che viene.
const ultimoDelMese = (mese: string) => new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)), 0)).toISOString().slice(0, 10);
function mesiAperti(casa: CasaLetta, sue: Fonti, { chi, proprietari }: ChiGuarda, { corrente, prossimo, possiede, oggi }: { corrente: string | undefined; prossimo: NonNullable<CasaDelCliente["affitto"]>["prossimo"]; possiede: boolean; oggi: string }): AffittoAperto[] {
  if (!casa.diretto) return [];
  const inPagina = casa.locazioni.filter((l) => possiede || l.id === corrente);
  return inPagina.flatMap((l): AffittoAperto[] => {
    const aperto = (m: Pick<MeseLetto, "mese" | "possono">, cifre: { scadenza: string; dovuto: number; manca: number }): MeseAperto => ({
      mese: m.mese,
      ...cifre,
      inquilini: l.inquilini.filter((q) => q.dal !== null && q.dal <= ultimoDelMese(m.mese) && (q.al === null || q.al >= m.mese)).map((q) => q.nome),
      confermano: chiConferma(m, { chi, proprietari }),
    });
    const letti = l.mesi.flatMap((m) => {
      const ora = m.versioni.at(-1);
      return ora && m.manca > 0 && m.aggiunto === null && leggeIlMese(sue, m.mese, oggi) ? [{ letto: m, vista: aperto(m, { scadenza: ora.scadenza, dovuto: ora.canone + ora.oneri, manca: m.manca }) }] : [];
    });
    const diPrima = letti.filter(({ vista }) => vista.mese < meseDiOggi(oggi) || l.id !== corrente);
    const suoi = possiede ? letti.filter(({ letto }) => letto.possono.includes(chi)) : [];
    const [primo] = suoi;
    let tocca = primo;
    // Quello che viene, se non è ancora nato: chi paga prima si può confermare prima. Solo con il mese in corso già pagato: se è aperto, o se
    // la notte non l'ha ancora scritto, quei soldi possono essere i suoi.
    const inCorsoPagato = l.mesi.some((m) => m.mese === meseDiOggi(oggi) && m.manca === 0);
    let cheViene: typeof primo;
    if (possiede && l.id === corrente && prossimo && prossimo.mese === meseDopo(oggi) && casa.possonoPoi.includes(chi) && !l.mesi.some((m) => m.mese === prossimo.mese)) {
      const letto: MeseLetto = { mese: prossimo.mese, aggiunto: null, manca: prossimo.manca, versioni: [], incassi: [], arrivi: [], possono: casa.possonoPoi };
      cheViene = { letto, vista: aperto(letto, { scadenza: prossimo.scadenza, dovuto: prossimo.manca, manca: prossimo.manca }) };
    }
    // O se c'è già la sua contabile: chi riceve la trova subito, anche dove il mese in corso in Connetto non c'è, o lo segue ƎE (sessione 7h).
    const nellaContabile = cheViene && l.contabili.some((c) => c.aId === chi && mesiCheAspettano(c).includes(cheViene.vista.mese));
    if (!tocca && (inCorsoPagato || nellaContabile)) tocca = cheViene;
    if (diPrima.length === 0 && !tocca) return [];
    // Una contabile da confermare può essere di più mesi (sessione 7h): si confermano insieme, fino all'ultimo che copre. Tutti i suoi mesi
    // aperti in mezzo ci sono: la contabile è di mesi di fila, e chi riceve li conferma dal più vecchio.
    const coperti = tocca ? l.contabili.filter((c) => c.aId === chi).map(mesiCheAspettano).filter((mesi) => mesi.includes(tocca.vista.mese)).flat() : [];
    const insieme = tocca ? [tocca, ...[...suoi, ...(cheViene ? [cheViene] : [])].filter(({ vista }) => vista.mese > tocca.vista.mese && coperti.some((m) => m >= vista.mese))] : [];
    // I mesi che segue ƎE, da prima di Connetto, ancora aperti: chi conferma quello dopo deve sapere che i soldi possono essere i loro.
    const seguitiDaEE = l.mesi.filter((m) => m.manca > 0 && m.aggiunto !== null && leggeIlMese(sue, m.mese, oggi)).map(({ mese, manca }) => ({ mese, manca }));
    return [{ id: l.id, diPrima: diPrima.map(({ vista }) => vista), tocca: tocca ? { ...tocca.vista, mesi: insieme.map(({ vista }) => vista), scritti: giaScrittiDi(l.id, insieme.map(({ letto }) => letto), casa.scritti, chi), dopo: suoi.filter((m) => m !== tocca && !insieme.includes(m)).map(({ vista }) => vista), seguitiDaEE } : null }];
  });
}
// Chi ha confermato un mese già finito, per gli altri che lo leggono: chi abita lì, solo del suo affitto. Gli arrivi scritti nell'ultimo
// mese e comunque l'ultimo di ognuno, che è ciò che la domanda «Sono altri soldi?» legge già. Un arrivo per due mesi, uno finito e uno
// no, si dice anche qui, intero: chi ha letto la cifra nel messaggio la ritrova. E se l'ha scritto ƎE lo legge anche chi li ha avuti: non
// l'ha confermato da qui, e se non gli risulta deve poterlo dire (sessione 7f).
const confermatiPrima = (casa: CasaLetta, sue: Fonti, chi: string, { corrente, possiede, oggi }: { corrente: string | undefined; possiede: boolean; oggi: string }): CasaDelCliente["confermatiDiPrima"] =>
  casa.scritti.flatMap(({ aChiId, ...s }) =>
    s.come === "confermati" && !s.altraCasa && (s.daEE || !(possiede && aChiId === chi)) && (possiede || s.locazioneId === corrente) && s.mesi.some((m) => m < meseDiOggi(oggi) || s.locazioneId !== corrente) && s.mesi.every((m) => leggeIlMese(sue, m, oggi))
      ? [{ ...s, aLui: possiede && aChiId === chi }]
      : [],
  );
// Il mese in corso è dovuto, ma la notte non l'ha ancora scritto: succede il primo del mese.
function daScrivereOggi(casa: Pick<CasaLetta, "attivaDal">, l: CasaLetta["locazioni"][number], oggi: string): boolean {
  const giorno = l.inVigore?.giorno;
  return l.dal !== null && !!giorno && mesiDaAprire({ dal: l.dal, al: l.al, attivaDal: casa.attivaDal }, giorno, l.mesi.map((m) => m.mese), oggi).some((m) => m.mese === meseDiOggi(oggi));
}
// A chi si può mandare una contabile (sessione 7h). Le stesse persone di «Ricevuto»: chi oggi può confermare quel mese. I mesi da prima di
// Connetto li segue ƎE, e un mese che ha già una sua contabile da confermare si sostituisce.
function daMandareDi(casa: CasaLetta, l: CasaLetta["locazioni"][number] | undefined, sue: Fonti, chi: string, prossimo: NonNullable<CasaDelCliente["affitto"]>["prossimo"], oggi: string): ContabileDaMandare[] {
  if (!casa.diretto || !l) return [];
  const aperti = l.mesi.filter((m) => m.manca > 0 && m.aggiunto === null && leggeIlMese(sue, m.mese, oggi)).map(({ mese, manca, possono }) => ({ mese, manca, possono }));
  // Il primo del mese la notte può non aver ancora scritto quello in corso: finché manca, quello dopo non si propone, o la contabile di aprile
  // finirebbe su maggio.
  if (prossimo && prossimo.mese === meseDopo(oggi) && !daScrivereOggi(casa, l, oggi) && !l.mesi.some((m) => m.mese === prossimo.mese)) aperti.push({ mese: prossimo.mese, manca: prossimo.manca, possono: casa.possonoPoi });
  const conUna = new Set(l.contabili.filter((c) => c.diId === chi).flatMap(mesiCheAspettano));
  return casa.proprietari.flatMap(({ id, nome, daSolo }) => {
    const puo = aperti.map((m) => m.possono.includes(id) && !conUna.has(m.mese));
    const primo = puo.indexOf(true);
    if (primo < 0) return [];
    const finoA = puo.indexOf(false, primo);
    return [{ aId: id, a: nome, daSolo, mesi: aperti.slice(primo, finoA < 0 ? undefined : finoA).map(({ mese, manca }) => ({ mese, manca })) }];
  });
}
// Solo dei mesi che chi guarda legge: la pagina le confronta con il documento, dentro il telefono (sessione 7l). Chi può mandare una contabile lo
// dice «daMandareDi», e qui valgono le stesse condizioni. «puo("canone")» per chi abita è già vero: chi non ha più un rapporto non arriva fin
// qui, e i mesi li guarda «leggeIlMese». Resta perché a dirlo è la tabella, e se un giorno cambia vale anche per queste cifre.
function cheBastano(l: CasaLetta["locazioni"][number], sue: Fonti, prossimo: NonNullable<CasaDelCliente["affitto"]>["prossimo"], oggi: string): CifreDiUnMese[] {
  const diUno = (mese: string, manca: number, { canone, oneri }: { canone: number; oneri: number }) => ({ mese, cifre: [...new Set([manca, canone + oneri, canone, oneri])].filter((cifra) => cifra > 0) });
  const aperti = l.mesi.flatMap((m) => {
    const ora = m.versioni.at(-1);
    return ora && m.manca > 0 && leggeIlMese(sue, m.mese, oggi) ? [diUno(m.mese, m.manca, ora)] : [];
  });
  const nonAncoraNato = prossimo && !l.mesi.some((m) => m.mese === prossimo.mese);
  return nonAncoraNato ? [...aperti, diUno(prossimo.mese, prossimo.manca, { canone: l.inVigore?.canone ?? 0, oneri: l.inVigore?.oneri ?? 0 })] : aperti;
}
// Ciò che la domanda «Sono altri soldi?» guarda (forseGiaConfermati, in arrivo.ts): i soldi andati a chi conferma, e quelli di quei mesi.
function giaScrittiDi(locazioneId: string, mesi: readonly MeseLetto[], scritti: readonly SoldiLetti[], chi: string): SoldiGiaScritti[] {
  const suoi = scritti.filter((s) => s.aChiId === chi);
  const diQuelMese: SoldiLetti[] = mesi.flatMap((m) => [
    ...m.arrivi.map((a) => ({ id: a.id, come: "confermati" as const, giorno: a.giorno, scritto: a.giorno, importo: a.importo, mesi: [m.mese], locazioneId, aChiId: a.aChiId, daEE: a.daEE, base: a.base, fonte: a.fonte, accreditato: a.accreditato })),
    ...m.incassi.map((i) => ({ id: i.id, come: "a-ee" as const, giorno: i.giorno, scritto: i.giorno, importo: i.importo, mesi: [m.mese], locazioneId, aChiId: null, daEE: true, base: null, fonte: null, accreditato: null })),
  ]);
  return aLui([...suoi, ...diQuelMese.filter((s, n) => !suoi.some((x) => x.id === s.id) && diQuelMese.findIndex((x) => x.id === s.id) === n)], chi);
}

export function leCaseDelCliente(lette: LeCaseLette, personaId: string, oggi: string): LeCaseDelCliente {
  const vista: LeCaseDelCliente = { agenzia: lette.agenzia, case: [], nonAncora: [], nonPiu: [], diPrima: [], societa: [] };
  for (const casa of lette.case) {
    const indirizzo: Indirizzo = { via: casa.via, civico: casa.civico, interno: casa.interno, comune: casa.comune };
    const sulla = lette.rapporti.filter((r) => r.casaId === casa.id);
    // Per sé, e per ogni società che rappresenta o ha rappresentato: ciascuna con le sue fonti, mai mischiate.
    for (const societaId of new Set(sulla.map((r) => r.societaId))) {
      const suoi = sulla.filter((r) => r.societaId === societaId);
      const ragioneSociale = lette.societa.find((s) => s.id === societaId)?.ragioneSociale ?? "";
      const perLa = societaId === null ? null : { id: societaId, ragioneSociale };
      const chi = societaId ?? personaId;
      const locazioni = [...casa.locazioni].sort((a, b) => (a.dal ?? "9999").localeCompare(b.dal ?? "9999"));
      const aperte = locazioni.filter((l) => l.al === null || l.al >= oggi);
      const inCorso = aperte.find((l) => l.dal !== null && l.dal <= oggi);

      const laCasa = (ruolo: CasaDelCliente["ruolo"], sue: Fonti, affitto: (typeof locazioni)[number] | undefined): CasaDelCliente => {
        const puo = (voce: Voce) => decidi(voce, sue, oggi) !== null;
        const cominciato = affitto?.dal != null && affitto.dal <= oggi;
        const { incarico } = casa;
        const letti = (quali: readonly MeseLetto[]) =>
          quali.flatMap((m) => (leggeIlMese(sue, m.mese, oggi) ? (meseDellaCasa(m, sue, { chi, personaId, proprietari: casa.proprietari }, oggi) ?? []) : []));
        const daOggi = cominciato ? affitto.mesi.filter((m) => m.mese >= meseDiOggi(oggi)) : [];
        const mesi = letti(daOggi);
        const inVista = ({ consegna: c }: IncassoLetto) => c === null || daConfermare(c, casa.proprietari) || c.conferma?.giorno === oggi;
        const altriCheAspettano = locazioni.flatMap((l) => l.mesi.filter((m) => !daOggi.includes(m) && m.incassi.some(inVista)));
        const inAnticipo = mesi.filter((m) => m.mese > oggi);
        const eSuo = incarico?.indicataId === chi;
        const prossimo = affitto?.dal && cominciato && puo("canone") ? prossimoMese(affitto, inAnticipo, sue, oggi) : null;
        const possiede = ruolo === "proprietario";
        const aperti = puo("canone") ? mesiAperti(casa, sue, { chi, personaId, proprietari: casa.proprietari }, { corrente: affitto?.id, prossimo, possiede, oggi }) : [];
        const conferma = aperti.some((a) => a.tocca);
        const conto = leggeIlConto(sue, eSuo, oggi) ? (ruolo === "inquilino" ? incarico?.contoDellaCasa : incarico?.contoDiChiRiceve) : null;
        return {
          casaId: casa.id,
          indirizzo,
          ruolo,
          perLa,
          proprietari: puo("chi-fa-cosa") ? casa.proprietari.map((p) => p.nome) : [],
          affitto:
            affitto?.dal && puo("canone")
              ? {
                  locazioneId: affitto.id,
                  dal: affitto.dal,
                  cominciato,
                  inquilini: affitto.inquilini.filter((q) => (q.al === null || q.al >= oggi) && (!cominciato || (q.dal !== null && q.dal <= oggi))).map((q) => q.nome),
                  mese: mesi.find((m) => m.mese <= oggi) ?? null,
                  daScrivere: daScrivereOggi(casa, affitto, oggi),
                  inAnticipo,
                  prossimo,
                }
              : null,
          daPrima: puo("consegna") ? letti(altriCheAspettano).sort((a, b) => a.mese.localeCompare(b.mese)) : [],
          aperti,
          versione: conferma ? (incarico?.versione ?? null) : null,
          ricevuti: possiede ? aLui(casa.scritti.filter((s) => s.aChiId === chi && !s.altraCasa), chi) : [],
          confermatiDiPrima: puo("canone") ? confermatiPrima(casa, sue, chi, { corrente: affitto?.id, possiede, oggi }) : [],
          contabili: puo("canone") ? contabiliDelCliente(locazioni.filter((l) => possiede || l.id === affitto?.id).flatMap((l) => l.contabili), sue, chi, oggi) : [],
          daMandare: !possiede && puo("canone") ? daMandareDi(casa, affitto, sue, chi, prossimo, oggi) : [],
          cheBastano: !possiede && puo("canone") && casa.diretto && affitto ? cheBastano(affitto, sue, prossimo, oggi) : [],
          dove: puo("verbale-e-luogo-del-pagamento") ? (incarico?.dove ?? null) : null,
          aChi: puo("chi-fa-cosa") && incarico?.indicata ? { nome: incarico.indicata, lui: eSuo, daSolo: casa.proprietari.find((p) => p.id === incarico.indicataId)?.daSolo !== false } : null,
          conto: conto
            ? {
                intestatario: conto.intestatario,
                iban: conto.iban,
                scrittoIl: conto.giorno,
                cambiatoIl: conto.numero > 1 && affitto?.dal && (conto.giorno >= affitto.dal || affitto.foglioConUnAltroConto) ? conto.giorno : null,
              }
            : null,
          foglioSuperato: ruolo === "inquilino" && affitto?.foglioSuperato === true,
          consegna:
            puo("consegna") && incarico && incarico.termine !== null && incarico.trattenuto !== null
              ? { termine: incarico.termine, trattenuto: incarico.trattenuto, regola: incarico.trattenuto ? regolaCompleta(incarico.regola) : null, preferita: casa.consegnaPreferita }
              : null,
          leggeIlMese: (mese) => leggeIlMese(sue, mese, oggi),
          visto: ruolo === "proprietario" && casa.visti.includes(chi),
        };
      };

      const proprieta = fontiDi(suoi.filter((r) => r.tipo === "proprieta"));
      if (rapportiDi(proprieta, "casa", oggi).some((r) => r.rapporto === "proprietario")) {
        vista.case.push(laCasa("proprietario", proprieta, inCorso ?? aperte.find((l) => l.dal !== null)));
      }
      const affitti = new Set(suoi.flatMap((r) => r.locazioneId ?? []));
      let abita = false;
      for (const locazioneId of affitti) {
        const rr = suoi.filter((r) => r.locazioneId === locazioneId);
        const sue = fontiDi(rr);
        const oggiE = rapportiDi(sue, "locazione", oggi);
        if (oggiE.some((r) => r.rapporto === "inquilino")) {
          abita = true;
          vista.case.push(laCasa("inquilino", sue, casa.locazioni.find((l) => l.id === locazioneId)));
          continue;
        }
        const finita = oggiE.find((r) => r.rapporto === "ex-inquilino");
        const al = rr.flatMap((r) => (r.al !== null && r.al < oggi ? [r.al] : [])).sort().at(-1);
        if (finita?.finoAl && al) {
          const mesi = casa.diretto ? (casa.locazioni.find((l) => l.id === locazioneId)?.mesi ?? []) : [];
          const suoiAperti = mesi.filter((m) => m.manca > 0 && m.aggiunto === null && leggeIlMese(sue, m.mese, oggi)).map(({ mese, manca }) => ({ mese, manca }));
          vista.diPrima.push({ indirizzo, al, finoAl: finita.finoAl, perLa: perLa?.ragioneSociale ?? null, aperti: suoiAperti });
        }
      }
      // L'affitto che deve cominciare: la casa e il primo giorno. Di una società, solo se la rappresenta oggi; e non a chi
      // abita già lì con un'altra locazione.
      const futuri = suoi.flatMap((r) =>
        r.tipo === "inquilino" && r.dal !== null && r.dal > oggi && (r.rappresentanza === null || rappresentaOggi(r.rappresentanza, oggi)) ? [r.dal] : [],
      );
      const primo = futuri.sort()[0];
      if (primo && !abita) vista.nonAncora.push({ via: casa.via, civico: casa.civico, dal: primo, perLa: perLa?.ragioneSociale ?? null });
    }
  }
  for (const s of lette.societa) {
    if (decidi("dati-della-societa", { ...NESSUNA_FONTE, rappresenta: s.rappresenta }, oggi)) {
      vista.societa.push({
        id: s.id,
        ragioneSociale: s.ragioneSociale,
        partitaIva: s.partitaIva,
        sede: indirizzoBreve({ via: s.via, civico: s.civico, interno: null, comune: s.comune }),
        rappresentanti: s.rappresentanti.map((r) => ({ nome: r.nome, dal: r.dal, al: r.al, documento: documentoDi(r), documentoDel: r.documentoDel })),
      });
      continue;
    }
    // Chi l'ha rappresentata prima: l'ultimo giorno.
    const ultimo = s.rappresenta.flatMap((p) => (p.al !== null && p.al < oggi ? [p.al] : [])).sort().at(-1);
    if (ultimo) vista.nonPiu.push({ ragioneSociale: s.ragioneSociale, al: ultimo });
  }
  return vista;
}
