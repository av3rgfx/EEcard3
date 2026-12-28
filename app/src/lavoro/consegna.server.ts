import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { avvisoDellaConsegna, type MeseNelMessaggio } from "./avvisi-del-canone.ts";
import { avvisaChiPuo, recapitoInJson, type Recapito } from "./avvisi-del-canone.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { altroConto, CONSEGNE_NELLO_STORICO, cosaImpedisce, GIORNI_DEI_BONIFICI, ilRiepilogo, pulito, type CampiDellaConsegna, type DaConsegnare, type GiaConsegnato, type Impedimento, type RigaDellaConsegna } from "./consegna.ts";
import { leggiData } from "./importi.ts";
import { parteDellAgenzia } from "./persone.server.ts";
import { anteprimaDelFoglio, conLaSuaRicevuta, intestazione, nomeDi, preparaIFile, ricevutaDellaConsegna, type SenzaRicevuta } from "./ricevuta.server.ts";
import type { DatiDellaConsegna, MeseConsegnato } from "./ricevuta-della-consegna.ts";
import type { MezzoDellaConsegna } from "./ricevuta.ts";
import { registratoAdesso, unaVoltaSola } from "./una-volta-sola.server.ts";

// «Registra la consegna», in contanti o con un bonifico (pezzo 6, sessioni 6b e 6e; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione 6b» e «6e»;
// scelte A–C, H, K e L e proposte 6 e 9 del ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md). La
// consegna, il suo conto per mese e gli incassi che ne fanno parte nascono nella stessa transazione, con la casa bloccata e
// poi chi riceve. Dalla sessione 6c lì nascono anche il numero della ricevuta, il foglio e il PDF (ricevuta.server.ts): se non
// si fanno, torna indietro tutto. Ogni lettura tocca solo l'agenzia di chi lavora; ciò che non c'è e ciò che non è suo danno la stessa
// risposta. Con un bonifico, nella stessa transazione, la consegna prende la contabile già caricata (contabile.server.ts).

// L'incarico in vigore di una casa, con chi riceve al posto di «persona_id» e «societa_id» (parteDellAgenzia).
const incaricoInVigore = (casa: SQL) => sql`(
  select i.*, i.indicata_persona_id as persona_id, i.indicata_societa_id as societa_id from incarico i where i.casa_id = ${casa} order by i.versione desc limit 1)`;
const REGOLA = sql`json_build_object('come', x.compenso_come, 'valore', x.compenso_valore, 'iva', x.compenso_iva)`;

// I mesi degli incassi di una casa non ancora consegnati, con le cifre che servono al conto. Del compenso già preso conta la
// cifra più alta fra calcolata e trattenuta: uno sconto resta uno sconto, e ciò che si è preso in più non si riprende.
const mesiInJson = (casa: SQL) => sql`(
  select coalesce(json_agg(json_build_object('id', k.id, 'mese', k.mese, 'canone', v.canone, 'oneri', v.oneri, 'incassato', q.incassato,
    'prima', json_build_object('incassato', coalesce(gia.incassato, 0), 'preso', coalesce(gia.preso, 0)), 'daPrima', k.aggiunto_il is not null) order by k.mese), '[]')
  from (
      select p.canone_del_mese_id as id, sum(p.importo)::integer as incassato
      from locazione l join incasso y on y.locazione_id = l.id and y.agenzia_id = l.agenzia_id and y.consegna_id is null join parte_dell_incasso p on p.incasso_id = y.id
      where l.casa_id = ${casa} group by p.canone_del_mese_id) q
    join canone_del_mese k on k.id = q.id
    cross join lateral (select canone, oneri from versioni_del_mese(k.id) order by posto desc limit 1) v
    cross join lateral (
      select sum(g.incassato)::integer as incassato, sum(greatest(g.calcolato, g.compenso))::integer as preso
      from parte_della_consegna g where g.canone_del_mese_id = k.id) gia)`;

const situazione = (operatore: Operatore, casaId: string, oggi: string) => sql`
  select c.via, c.civico, c.interno, c.comune, parte.chi, x.persona_id as "personaId", x.societa_id as "societaId",
    (select json_build_object('id', r.id, 'chi', p.nome || ' ' || p.cognome, 'personaId', p.id, 'dal', r.dal)
      from rappresentante r join persona p on p.id = r.persona_id
      where r.societa_id = x.societa_id and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)) as rappresentante,
    coalesce(c.attiva_dal <= ${oggi}::date and x.dove_paga <> 'bonifico-proprietario' and incarico_firmato_da_tutti(c.id, ${oggi}::date)
      and exists (select from proprieta q where q.casa_id = c.id and (q.persona_id = x.persona_id or q.societa_id = x.societa_id)
        and q.dal <= ${oggi}::date and (q.al is null or q.al >= ${oggi}::date)), false) as "siConsegna",
    c.consegna_preferita as preferenza, coalesce(x.compenso_trattenuto, false) as trattenuto, ${REGOLA} as regola,
    (select json_build_object('id', k.id, 'intestatario', k.intestatario, 'iban', k.iban, 'giorno', k.giorno) from conto_bancario k
      where k.id = conto_in_vigore(c.agenzia_id, x.persona_id, x.societa_id) and num_nonnulls(x.persona_id, x.societa_id) = 1) as conto,
    contanti_consegnati(x.persona_id, x.societa_id, ${oggi}::date) as "contantiOggi",
    (select coalesce(json_agg(json_build_object('id', y.id, 'giorno', y.giorno, 'chi', coalesce(p.nome || ' ' || p.cognome, s.ragione_sociale),
        'carta', (select r.carta from ricevuta r where r.incasso_id = y.id),
        'parti', (select json_agg(json_build_object('meseId', w.canone_del_mese_id, 'importo', w.importo)) from parte_dell_incasso w where w.incasso_id = y.id))
        order by y.giorno, y.registrato_il), '[]')
      from locazione l join incasso y on y.locazione_id = l.id and y.consegna_id is null
        left join persona p on p.id = y.persona_id left join societa s on s.id = y.societa_id
      where l.casa_id = c.id) as incassi,
    ${mesiInJson(sql`c.id`)} as mesi,
    (select coalesce(json_agg(json_build_object('id', b.id, 'da', d.nome || ' ' || d.cognome, 'mia', d.id = ${operatore.accountDiLavoroId}, 'il', b.caricata_il) order by b.caricata_il), '[]')
      from contabile_della_consegna b join account_di_lavoro d on d.id = b.da_lavoro_id
      where b.casa_id = c.id and b.agenzia_id = c.agenzia_id and b.consegna_id is null
        -- Lo stesso PDF di una consegna già registrata di questa casa: scelto per sbaglio, non è un bonifico in sospeso. Resta un
        -- dubbio se già allora c'era altro da consegnare: un bonifico solo può essere di due mesi, e se n'è registrato uno.
        and not exists (select from contabile_della_consegna g join consegna u on u.id = g.consegna_id
          where g.agenzia_id = b.agenzia_id and g.impronta = b.impronta and g.casa_id = b.casa_id
            and not exists (select from locazione l join incasso y on y.locazione_id = l.id
              where l.casa_id = c.id and y.consegna_id is null and y.registrato_il < u.registrata_il))) as caricate,
    (select json_build_object('modulo', u.id, 'giorno', u.giorno, 'importo', u.importo, 'ritira', ${A_CHI_E_ANDATA})
      from consegna u where u.casa_id = c.id order by u.registrata_il desc limit 1) as ultima
  from casa c join lateral ${incaricoInVigore(sql`c.id`)} x on true cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
  where c.id = ${casaId} and c.agenzia_id = ${operatore.agenziaId}`;

// Chi ha preso i soldi di una consegna «u»: chi ha la delega, la persona indicata o chi rappresentava la società quel giorno.
const CHI_RITIRA = sql.raw(`coalesce(u.delegato, (select p.nome || ' ' || p.cognome from persona p
  where p.id = coalesce(u.persona_id, (select r.persona_id from rappresentante r where r.id = u.rappresentante_id))))`);

// Lo stesso, dove si dice «a»: un bonifico va sul conto della società, non a chi la rappresenta.
export const A_CHI_E_ANDATA = sql`case when u.mezzo = 'bonifico' and u.societa_id is not null then (select s.ragione_sociale from societa s where s.id = u.societa_id) else ${CHI_RITIRA} end`;

// Di una consegna «u»: a chi è andata, chi l'ha presa e per quale delega, e il «Ricevuto» di un bonifico (ConsegnaRegistrata).
const CHI_L_HA_AVUTA = sql`'mezzo', u.mezzo, 'importo', u.importo, 'giorno', u.giorno, 'delegaDel', u.delega_del, 'ritira', ${CHI_RITIRA},
  'chi', coalesce((select s.ragione_sociale from societa s where s.id = u.societa_id), (select p.nome || ' ' || p.cognome from persona p where p.id = u.persona_id)),
  'rappresentante', (select p.nome || ' ' || p.cognome from rappresentante r join persona p on p.id = r.persona_id where r.id = u.rappresentante_id),
  'conferma', (select json_build_object('da', p.nome || ' ' || p.cognome, 'il', k.confermata_il) from conferma_della_consegna k join persona p on p.id = k.persona_id where k.consegna_id = u.id)`;

// Nello «Storico» della scheda della casa: le ultime consegne, dalla più recente, e una in più per sapere se ce ne sono altre
// (fine del pezzo 6).
export type ConsegnaDellaCasa = Pick<ConsegnaRegistrata, "mezzo" | "importo" | "giorno" | "delegaDel" | "ritira" | "chi" | "rappresentante" | "conferma" | "da"> & {
  id: string;
  mesi: string[];
  numero: string | null;
  il: string;
};
export const consegneDellaCasaInJson = (casa: SQL) => sql`(
  select coalesce(json_agg(json_build_object('id', u.id, ${CHI_L_HA_AVUTA}, 'da', (select d.nome || ' ' || d.cognome from account_di_lavoro d where d.id = u.da_lavoro_id), 'il', u.registrata_il,
      'mesi', (select json_agg(k.mese order by k.mese) from parte_della_consegna p join canone_del_mese k on k.id = p.canone_del_mese_id where p.consegna_id = u.id),
      'numero', (select r.numero || '/' || r.anno from ricevuta r where r.consegna_id = u.id)) order by u.giorno desc, u.registrata_il desc), '[]')
  from (select * from consegna where casa_id = ${casa} order by giorno desc, registrata_il desc limit ${CONSEGNE_NELLO_STORICO + 1}) u)`;

// In «Oggi»: i bonifici degli ultimi giorni non ancora confermati, dal più vecchio (fine del pezzo 6). Solo quelli che qualcuno
// può ancora confermare: chi li ha avuti possiede ancora la casa e, se è una società, qualcuno la rappresenta. Le letture sono
// una riga per volta, ognuna con il suo indice: con «exists» e «join» PostgreSQL leggerebbe tutte le conferme e tutte le case.
export type BonificoDaConfermare = Indirizzo & { id: string; casaId: string; chi: string; importo: number; giorno: string; quanti: number };
export const bonificiDaConfermareInJson = (agenziaId: string, oggi: string, quante: number) => sql`(
  select coalesce(json_agg(b order by b.giorno, b.registrata_il), '[]') from (
    select u.id, u.casa_id as "casaId", u.importo, u.giorno, u.registrata_il, u.quanti, c.via, c.civico, c.interno, c.comune, ${A_CHI_E_ANDATA} as chi
    from (
      select u.*, count(*) over ()::integer as quanti from consegna u
      where u.agenzia_id = ${agenziaId} and u.mezzo = 'bonifico' and u.giorno > ${oggi}::date - ${GIORNI_DEI_BONIFICI}::integer
        and (select k.consegna_id from conferma_della_consegna k where k.consegna_id = u.id) is null
        and (select true from proprieta q where q.casa_id = u.casa_id and (q.persona_id = u.persona_id or q.societa_id = u.societa_id)
          and q.dal <= ${oggi}::date and (q.al is null or q.al >= ${oggi}::date) limit 1)
        and (u.societa_id is null or (select true from rappresentante r where r.societa_id = u.societa_id
          and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date) limit 1))
      order by u.giorno, u.registrata_il limit ${quante}) u
    cross join lateral (select * from casa where id = u.casa_id limit 1) c) b)`;

// Le case con qualcosa da consegnare, per la coda, «Al banco» e la scheda della casa (inElenco in consegna.ts le conta).
// «scelte»: una lettura con «casa_id» e «dal», il giorno dell'incasso più vecchio.
const elencoInJson = (scelte: SQL, agenziaId: string) => sql`(
  select coalesce(json_agg(json_build_object('casaId', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune,
    'chi', parte.chi, 'societa', parte.ragione_sociale, 'dal', scelta.dal, 'preferenza', c.consegna_preferita, 'trattenuto', coalesce(x.compenso_trattenuto, false), 'regola', ${REGOLA},
    'mesi', ${mesiInJson(sql`c.id`)}) order by scelta.dal, c.id), '[]')
  from (${scelte}) scelta cross join lateral (select * from casa where id = scelta.casa_id and agenzia_id = ${agenziaId} limit 1) c
    join lateral ${incaricoInVigore(sql`c.id`)} x on true left join lateral ${parteDellAgenzia("x", agenziaId)} parte on true)`;

// «Consegne da fare» della coda (scelta H): tutte le case, che contano anche nel numero accanto a «Coda», e le prime.
// La casa si cerca una locazione per volta, con il suo indice: con un «join» PostgreSQL leggerebbe tutte le locazioni.
export const tutteDaConsegnare = (agenziaId: string | SQL) => sql`
  select (select l.casa_id from locazione l where l.id = y.locazione_id) as casa_id, min(y.giorno) as dal
  from incasso y where y.agenzia_id = ${agenziaId} and y.consegna_id is null group by 1`;
export const primeDaConsegnareInJson = (tutte: SQL, quante: number, agenziaId: string) =>
  elencoInJson(sql`select casa_id, dal from ${tutte} order by dal, casa_id limit ${quante}`, agenziaId);

// Nella scheda della casa.
export const daConsegnareDellaCasaInJson = (casa: SQL, agenziaId: string) =>
  elencoInJson(sql`select l.casa_id, min(y.giorno) as dal from locazione l join incasso y on y.locazione_id = l.id and y.consegna_id is null where l.casa_id = ${casa} group by l.casa_id`, agenziaId);

// In cima ad «Al banco» di chi riceve: le case che l'incarico in vigore indica a suo nome, o a nome della società che
// rappresenta oggi. Due letture, ognuna con il suo indice.
export const daConsegnareAllaPersonaInJson = (persona: SQL, agenziaId: string, oggi: string) =>
  elencoInJson(
    sql`select l.casa_id, min(y.giorno) as dal
      from (
        select i.casa_id, i.versione from incarico i where i.indicata_persona_id = ${persona}
        union all
        select i.casa_id, i.versione from rappresentante r join incarico i on i.indicata_societa_id = r.societa_id
        where r.persona_id = ${persona} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)) i
        join locazione l on l.casa_id = i.casa_id join incasso y on y.locazione_id = l.id and y.consegna_id is null
      where not exists (select from incarico n where n.casa_id = i.casa_id and n.versione > i.versione)
      group by l.casa_id`,
    agenziaId,
  );

export type ConsegnaRegistrata = Indirizzo & {
  mezzo: MezzoDellaConsegna;
  // Il «Ricevuto» di un bonifico: chi l'ha premuto e quando; null finché manca.
  conferma: { da: string; il: string } | null;
  // A chi è andata (la persona o la società indicata) e chi l'ha presa.
  chi: string;
  ritira: string;
  delegaDel: string | null;
  // Per una società, chi la rappresentava quel giorno: è chi ha dato la delega.
  rappresentante: string | null;
  importo: number;
  giorno: string;
  il: string;
  da: string;
  // L'ha registrata chi guarda.
  mia: boolean;
  // Il compenso di quell'incarico si trattiene dal canone, anche se di questi mesi era già stato preso tutto.
  trattenuto: boolean;
  fattura: string | null;
  parti: { mese: string; incassato: number; calcolato: number; compenso: number; motivo: string | null }[];
  // Null per una consegna registrata prima che Connetto facesse la ricevuta (sessione 6c): resta com'era.
  ricevuta: { id: string; numero: number; anno: number } | null;
};

export type DiCasa = { casaId: string; modulo: string };
const valido = (di: DiCasa) => UUID.test(di.casaId) && UUID.test(di.modulo);

// La pagina: che cosa c'è da consegnare, o la consegna già registrata con questo modulo. Una richiesta sola; null se la casa
// non è dell'agenzia o non ha ancora un incarico.
export async function paginaDellaConsegna(
  db: Database,
  operatore: Operatore,
  di: DiCasa,
  oggi = oggiARoma(),
): Promise<{ registrata: ConsegnaRegistrata } | { registrata: null; daConsegnare: DaConsegnare } | null> {
  if (!valido(di)) return null;
  const [riga] = (
    await db.execute<{ registrata: ConsegnaRegistrata | null; daConsegnare: DaConsegnare | null }>(sql`
      select (
        select json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune, ${CHI_L_HA_AVUTA}, 'il', u.registrata_il, 'da', d.nome || ' ' || d.cognome, 'mia', d.id = ${operatore.accountDiLavoroId},
          'trattenuto', (select i.compenso_trattenuto from incarico i where i.id = u.incarico_id), 'fattura', u.fattura,
          'parti', (select json_agg(json_build_object('mese', k.mese, 'incassato', p.incassato, 'calcolato', p.calcolato, 'compenso', p.compenso, 'motivo', p.motivo) order by k.mese)
            from parte_della_consegna p join canone_del_mese k on k.id = p.canone_del_mese_id where p.consegna_id = u.id),
          'ricevuta', (select json_build_object('id', r.id, 'numero', r.numero, 'anno', r.anno) from ricevuta r where r.consegna_id = u.id))
        from consegna u join casa c on c.id = u.casa_id join account_di_lavoro d on d.id = u.da_lavoro_id
        where u.id = ${di.modulo} and u.casa_id = ${di.casaId} and u.agenzia_id = ${operatore.agenziaId}) as registrata,
      (select to_json(s) from (${situazione(operatore, di.casaId, oggi)}) s) as "daConsegnare"`)
  ).rows;
  if (riga?.registrata) return { registrata: riga.registrata };
  return riga?.daConsegnare ? { registrata: null, daConsegnare: riga.daConsegnare } : null;
}

export type EsitoConsegna =
  // Anche lo stesso modulo inviato di nuovo.
  | { esito: "registrato" }
  // Un altro modulo ha già consegnato almeno uno degli incassi scelti.
  | { esito: "gia-consegnato"; consegne: GiaConsegnato[] }
  // Il conto non è più quello che la pagina diceva. Si rilegge, e non si registra.
  | { esito: "cambiato" }
  // Intanto chi riceve ha cambiato come vuole i soldi: si rilegge prima di mandarli.
  | { esito: "preferenza-cambiata" }
  // Intanto è cambiato il suo conto in banca, e il bonifico può essere partito su quello di prima: si legge, e poi si registra (sessione 7d).
  | { esito: "conto-cambiato" }
  | { esito: "impedito"; impedimento: Impedimento }
  // Il foglio o il PDF non si sono fatti: non è registrato niente, e lo stesso modulo si può inviare di nuovo.
  | SenzaRicevuta
  | { esito: "non-trovata" };

// Ciò che il modulo chiede, riletto adesso: il conto da salvare e chi ha la delega, oppure perché così non si registra.
async function controlla(db: Esecutore, casaId: string, ora: DaConsegnare, campi: CampiDellaConsegna, oggi: string) {
  const spariti = campi.incassi.filter((id) => !ora.incassi.some((i) => i.id === id));
  if (spariti.length > 0) return { spariti };
  // Prima il conto: se con lui è cambiato altro, la pagina riletta lo dice da sé, ma una cifra nuova dietro un altro motivo no.
  const { righe, compenso, netto, visto } = ilRiepilogo(ora, campi);
  if (visto !== campi.visto) return { cambiato: true };
  if ((ora.preferenza ?? "agenzia") !== campi.preferenza) return { altraPreferenza: true };
  if (altroConto(ora, campi)) return { contoCambiato: true };
  const impedimento = cosaImpedisce(ora, campi, oggi) ?? (await contabileSparita(db, casaId, campi)) ?? (await delegaGiaUsata(db, casaId, ora, campi, oggi));
  if (impedimento) return { impedimento };
  const { mezzo } = campi;
  return {
    registra: { righe, netto, mezzo, fattura: compenso ? pulito(campi.fattura) : null, delega: conDelega(campi) ? delegaDi(campi) : null, contabile: mezzo === "bonifico" ? campi.contabile : null },
  };
}
type DaRegistrare = NonNullable<Extract<Awaited<ReturnType<typeof controlla>>, { registra: unknown }>["registra"]>;

// La data della ricevuta di un incasso «y»: di un bonifico il giorno in cui si è registrato, degli altri quello dei soldi.
const DATA_DELLA_RICEVUTA = sql.raw("case when y.mezzo = 'bonifico' then (y.registrato_il at time zone 'Europe/Rome')::date else y.giorno end");

// Che cosa va sulla ricevuta: il conto che si salva con la consegna, le ricevute del canone dei suoi mesi e, com'è oggi, a chi
// va, di chi è la casa e i dati di ƎE. Senza il numero e l'ora, che nascono con la consegna.
async function perLaRicevuta(
  db: Esecutore,
  operatore: Operatore,
  casaId: string,
  ora: DaConsegnare,
  incassi: string[],
  { righe, mezzo, fattura, delega }: DaRegistrare,
  oggi: string,
): Promise<DatiDellaConsegna> {
  const { parte: chiRiceve, ...testa } = await intestazione(db, operatore, { casaId, personaId: ora.personaId, societaId: ora.societaId }, oggi);
  const { rows } = await db.execute<{ id: string; ricevute: MeseConsegnato["ricevute"] }>(sql`
    select p.canone_del_mese_id as id,
      json_agg(json_build_object('numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto, 'giorno', ${DATA_DELLA_RICEVUTA}) order by ${DATA_DELLA_RICEVUTA}, y.registrato_il) as ricevute
    from incasso y join parte_dell_incasso p on p.incasso_id = y.id join ricevuta r on r.incasso_id = y.id
    where y.id = any(${sql.param(incassi)}::uuid[]) group by 1`);
  const mese = (r: RigaDellaConsegna): MeseConsegnato => {
    const suo = ora.mesi.find((m) => m.id === r.id);
    return {
      mese: r.mese,
      dovuto: (suo?.canone ?? 0) + (suo?.oneri ?? 0),
      ricevute: rows.find((x) => x.id === r.id)?.ricevute ?? [],
      incassato: r.incassato,
      calcolato: r.calcolato ?? 0,
      compenso: r.compenso ?? 0,
      motivo: r.motivo,
    };
  };
  return {
    ...testa,
    chiRiceve,
    rappresentante: ora.societaId ? (ora.rappresentante?.chi ?? null) : null,
    delega,
    numero: null,
    registrataIl: null,
    giorno: oggi,
    da: nomeDi(operatore),
    mesi: righe.map(mese),
    trattenuto: ora.trattenuto,
    fattura,
    mezzo,
    conferma: null,
  };
}

// Il foglio come verrebbe con questo modulo, in un'immagine (DESIGN.md, «Consegna»). Niente si scrive. Null se così non si
// può registrare: la pagina dice già perché.
export async function anteprimaDellaConsegna(db: Database, operatore: Operatore, casaId: string, campi: CampiDellaConsegna, oggi = oggiARoma()): Promise<Buffer | null> {
  if (!UUID.test(casaId)) return null;
  const [ora] = (await db.execute<DaConsegnare>(situazione(operatore, casaId, oggi))).rows;
  if (!ora) return null;
  const { registra } = await controlla(db, casaId, ora, campi, oggi);
  return registra ? anteprimaDelFoglio(ricevutaDellaConsegna(await perLaRicevuta(db, operatore, casaId, ora, campi.incassi, registra, oggi))) : null;
}

export async function registraLaConsegna(db: Database, operatore: Operatore, di: DiCasa, campi: CampiDellaConsegna, adesso = new Date()): Promise<EsitoConsegna> {
  if (!valido(di)) return { esito: "non-trovata" };
  const esito = await conLaSuaRicevuta(di.modulo, () => registraUnaVolta(db, operatore, di, campi, adesso));
  if (registratoAdesso(esito)) await avvisaDellaConsegna(db, operatore, di.modulo, oggiARoma(adesso));
  return esito;
}

// «Canone consegnato» (sessione 6d; PRODUCT.md §10.5): alla persona indicata, o a chi rappresentava la società quel giorno. Non
// parte se ha ritirato lei, e tutto ciò che ha ritirato è stato registrato lo stesso giorno: ha già avuto «canone pagato». Di un
// bonifico conta il giorno in cui è stato registrato, non quello in cui è arrivato (sessione 7b). Se una parte era già arrivata sul conto di
// chi possiede, che non è un incasso e non si consegna, questo è un acconto e non il canone (sessione 7m).
async function avvisaDellaConsegna(db: Database, operatore: Operatore, modulo: string, oggi: string) {
  await avvisaChiPuo("canone-consegnato", async () => {
    const [u] = (
      await db.execute<Pick<Indirizzo, "via" | "civico" | "interno"> & { mezzo: MezzoDellaConsegna; mesi: MeseNelMessaggio[]; perDelega: boolean; stessoGiorno: boolean; riceve: Recapito | null }>(sql`
        select c.via, c.civico, c.interno, u.mezzo, u.delegato is not null as "perDelega",
          not exists (select from incasso y where y.consegna_id = u.id and ${DATA_DELLA_RICEVUTA} <> u.giorno) as "stessoGiorno",
          (select json_agg(json_build_object('mese', k.mese, 'intero', conto.pagato >= conto.dovuto and not exists (
              select from parte_dell_incasso w left join incasso y on y.id = w.incasso_id where w.canone_del_mese_id = k.id and y.consegna_id is null)) order by k.mese)
            from parte_della_consegna p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) conto
            where p.consegna_id = u.id) as mesi,
          ${recapitoInJson(sql`coalesce(u.persona_id, (select r.persona_id from rappresentante r where r.id = u.rappresentante_id))`)} as riceve
        from consegna u join casa c on c.id = u.casa_id where u.id = ${modulo} and u.agenzia_id = ${operatore.agenziaId}`)
    ).rows;
    if (!u || (u.stessoGiorno && !u.perDelega && u.mezzo === "contanti")) return [];
    return [{ a: u.riceve, avviso: avvisoDellaConsegna({ ...u, oggi }) }];
  });
}

function registraUnaVolta(db: Database, operatore: Operatore, di: DiCasa, campi: CampiDellaConsegna, adesso: Date) {
  const oggi = oggiARoma(adesso);
  return unaVoltaSola<EsitoConsegna>(db, {
    blocca: async (tx) => (await bloccaLaCasa(tx, operatore, di.casaId, oggi)) !== null,
    giaArrivato: async (esecutore) =>
      (await esecutore.execute(sql`select 1 from consegna where id = ${di.modulo} and casa_id = ${di.casaId} and agenzia_id = ${operatore.agenziaId}`)).rows.length > 0,
    async registra(tx) {
      // Chi riceve si blocca dopo la casa e prima di contare i suoi contanti e le sue deleghe: da due computer, per due sue
      // case, il secondo aspetta e conta anche i primi. La casa è bloccata, quindi il suo incarico non cambia più.
      await tx.execute(sql`with x as materialized ${incaricoInVigore(sql`${di.casaId}`)}, una as (select 1 from persona where id = (select persona_id from x) for no key update)
        select 1 from societa where id = (select societa_id from x) and not exists (select from una) for no key update`);
      const [ora] = (await tx.execute<DaConsegnare>(situazione(operatore, di.casaId, oggi))).rows;
      if (!ora) return { esito: "non-trovata" };

      const { spariti, altraPreferenza, contoCambiato, impedimento, registra } = await controlla(tx, di.casaId, ora, campi, oggi);
      if (spariti) {
        const consegne = await chiLiHaConsegnati(tx, di.casaId, spariti);
        return consegne.length > 0 ? { esito: "gia-consegnato", consegne } : { esito: "cambiato" };
      }
      if (altraPreferenza) return { esito: "preferenza-cambiata" };
      if (contoCambiato) return { esito: "conto-cambiato" };
      if (impedimento) return { esito: "impedito", impedimento };
      if (!registra) return { esito: "cambiato" };
      const { righe, netto, mezzo, fattura, delega, contabile } = registra;

      await tx.execute(sql`
        insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, societa_id, rappresentante_id, giorno, importo, mezzo, fattura, delegato, delega_del, da_lavoro_id, registrata_il)
        select ${di.modulo}, ${di.casaId}, ${operatore.agenziaId}, x.id, x.persona_id, x.societa_id, ${ora.rappresentante?.id ?? null}, ${oggi}::date, ${netto}, ${mezzo},
          ${fattura}, ${delega?.nome ?? null}, ${delega?.del ?? null}::date, ${operatore.accountDiLavoroId}, ${adesso.toISOString()}::timestamptz
        from ${incaricoInVigore(sql`${di.casaId}`)} x`);
      await tx.execute(sql`
        with parti as (
          insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso, motivo)
          select ${di.modulo}, r.id, r.incassato, r.calcolato, r.compenso, r.motivo
          from json_to_recordset(${JSON.stringify(righe)}::json) as r(id uuid, incassato integer, calcolato integer, compenso integer, motivo text)),
        provata as (update contabile_della_consegna set consegna_id = ${di.modulo} where id = ${contabile}::uuid)
        update incasso set consegna_id = ${di.modulo} where id = any(${sql.param(campi.incassi)}::uuid[])`);
      // Prima del numero, che ferma le altre consegne dell'agenzia fino alla conferma: in quel tempo resta solo ciò che
      // vuole il numero, cioè i due file.
      const dati = await perLaRicevuta(tx, operatore, di.casaId, ora, campi.incassi, registra, oggi);
      // Di un bonifico restano anche i dati della ricevuta: alla conferma il PDF si rifà da lì, non da com'è la casa quel giorno.
      const daConfermare = mezzo === "bonifico" ? JSON.stringify(dati) : null;
      const [numerata] = (await tx.execute<{ id: string; numero: number; anno: number }>(sql`insert into ricevuta (consegna_id, dati) values (${di.modulo}, ${daConfermare}::jsonb) returning id, numero, anno`)).rows;
      if (!numerata) throw new Error("La ricevuta non ha preso il numero");
      const file = await preparaIFile(ricevutaDellaConsegna({ ...dati, numero: numerata, registrataIl: adesso.toISOString() }), adesso);
      await tx.execute(sql`
        with salvati as (insert into file_della_ricevuta (ricevuta_id, tipo, contenuto)
          values ${sql.join(file.map((f) => sql`(${numerata.id}, ${f.tipo}, ${f.contenuto})`), sql`, `)})
        insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id, consegna_id)
        values ('consegna', 'consegna-registrata', 'banco', ${operatore.accountDiLavoroId}, ${di.casaId}, ${di.modulo})`);
      return { esito: "registrato" };
    },
  });
}

// Solo dopo cosaImpedisce, che ha già letto la data.
function delegaDi({ nome, delegaDel }: CampiDellaConsegna) {
  const letta = leggiData(delegaDel);
  if (!("giorno" in letta)) throw new Error("La data della delega non si legge");
  return { nome: pulito(nome), del: letta.giorno };
}

// Con un bonifico non ritira nessuno: la delega non c'entra, anche se il modulo la porta ancora.
const conDelega = (campi: CampiDellaConsegna) => campi.mezzo === "contanti" && campi.altraPersona;

// La contabile caricata per questa casa e non ancora usata, bloccata fino alla fine: due consegne insieme non prendono la
// stessa, e il lavoro notturno non la toglie a metà.
async function contabileSparita(tx: Esecutore, casaId: string, { mezzo, contabile }: CampiDellaConsegna): Promise<Impedimento | null> {
  if (mezzo !== "bonifico") return null;
  const c = UUID.test(contabile) ? await tx.execute(sql`select 1 from contabile_della_consegna where id = ${contabile} and casa_id = ${casaId} and consegna_id is null for no key update`) : null;
  return c?.rows.length ? null : { perche: "contabile", sparita: true };
}

// Una delega vale per un ritiro solo (delega_gia_usata, migrazione 0028).
async function delegaGiaUsata(tx: Esecutore, casaId: string, ora: DaConsegnare, campi: CampiDellaConsegna, oggi: string): Promise<Impedimento | null> {
  if (!conDelega(campi)) return null;
  const { nome, del } = delegaDi(campi);
  const [usata] = (
    await tx.execute<{ giorno: string | null }>(
      sql`select delega_gia_usata(${ora.personaId}, ${ora.societaId}, ${nome}, ${del}::date, ${casaId}, ${oggi}::date)::text as giorno`,
    )
  ).rows;
  return usata?.giorno ? { perche: "delega-usata", giorno: usata.giorno } : null;
}

// Le consegne in cui sono già finiti questi incassi, dalla più recente. Chi le ha registrate, quando, quanto e a chi.
async function chiLiHaConsegnati(tx: Esecutore, casaId: string, incassi: string[]): Promise<GiaConsegnato[]> {
  const { rows } = await tx.execute<GiaConsegnato>(sql`
    select u.id as modulo, d.nome || ' ' || d.cognome as da, to_json(u.registrata_il) as il, u.importo, u.mezzo, ${A_CHI_E_ANDATA} as ritira
    from consegna u join account_di_lavoro d on d.id = u.da_lavoro_id
    where u.casa_id = ${casaId} and u.id in (select y.consegna_id from incasso y where y.id = any(${sql.param(incassi.filter((id) => UUID.test(id)))}::uuid[]))
    order by u.registrata_il desc`);
  return rows.map((r) => ({ ...r, il: new Date(r.il).toISOString() }));
}
