import { sql, type SQL } from "drizzle-orm";
import type { RispostaAllaContabile } from "../lavoro/contabile-di-chi-abita.ts";
import { chiRappresenta } from "../lavoro/avvisi-del-canone.server.ts";
import { ULTIMI_GIORNI } from "../lavoro/soldi-gia-scritti.server.ts";
import { fontiDi, I_SUOI_RAPPORTI, nomeDi, RAPPORTI_IN_JSON, type RapportoLetto } from "./case-del-cliente.server.ts";
import { apreLaContabileDiChiAbita, leggeIlMese, NESSUNA_FONTE, type Fonti } from "./tabella.ts";

// Le contabili di chi abita la casa (pezzo 7, sessione 7h; ARCHITECTURE.md, «Esiti della sessione 7h»): che cosa se ne legge, e a chi. Il
// file, il suo peso e la sua impronta da qui non escono mai: il file lo dà solo la sua strada, che chiede di nuovo se si può. Chi può
// aprirla legge anche il giorno; gli altri che leggono quel mese sanno che c'è e di chi è finché aspetta una risposta, e nient'altro:
// nemmeno il suo numero, che non serve a niente ma non è cosa loro.

export type ContabileLetta = {
  id: string;
  agenziaId: string;
  casaId: string;
  locazioneId: string;
  // Chi l'ha caricata, o la società che abita; e chi riceveva quei soldi quando è partita.
  diId: string;
  di: string;
  aId: string;
  a: string;
  inviata: string;
  sostituisce: string | null;
  sostituita: boolean;
  abitaAncora: boolean;
  risposta: RispostaAllaContabile | null;
  risposto: string | null;
  arrivoId: string | null;
  mesi: string[];
  // I suoi mesi non ancora tutti pagati, o non ancora nati; «puo»: chi la riceve può ancora confermarli.
  aperti: { mese: string; puo: boolean }[];
  // Chi la deve confermare entra in Connetto, da solo: se no lo conferma tramite ƎE.
  daSolo: boolean;
};
const A_ROMA = (quando: SQL) => sql`(${quando} at time zone 'Europe/Rome')::date`;
// Entra in Connetto da solo, con un recapito controllato: la persona, o chi rappresenta oggi la società.
export const ENTRA_DA_SOLO = (persona: SQL, societa: SQL, oggi: string) => sql`exists (select from account t where t.persona_id = coalesce(${persona}, ${chiRappresenta(societa, oggi)}) and t.tipo = 'cliente' and t.fermato_il is null and (t.email_verificata or t.cellulare_verificato))`;
// «quali»: la condizione su «b», la contabile, su «r», la sua risposta, e su «affitto». Chi la usa dentro un'altra richiesta ha già un «l»: con lo
// stesso nome qui dentro, «b.locazione_id = l.id» sarebbe vero sempre, e ogni casa leggerebbe le contabili di tutte.
export const LE_CONTABILI = (quali: SQL, oggi: string) => sql`(select coalesce(json_agg(json_build_object('id', b.id, 'agenziaId', b.agenzia_id, 'casaId', affitto.casa_id, 'locazioneId', b.locazione_id,
    'diId', coalesce(b.persona_id, b.societa_id), 'di', ${nomeDi(sql`b.persona_id`, sql`b.societa_id`)}, 'aId', coalesce(b.a_persona_id, b.a_societa_id), 'a', ${nomeDi(sql`b.a_persona_id`, sql`b.a_societa_id`)},
    'inviata', ${A_ROMA(sql`b.inviata_il`)}, 'sostituisce', b.sostituisce_id, 'sostituita', exists (select from contabile_di_chi_abita z where z.sostituisce_id = b.id),
    'abitaAncora', exists (select from inquilino q where q.locazione_id = b.locazione_id and (q.persona_id = b.persona_id or q.societa_id = b.societa_id) and q.dal <= ${oggi}::date and (q.al is null or q.al >= ${oggi}::date)),
    'risposta', r.risposta, 'risposto', ${A_ROMA(sql`r.il`)}, 'arrivoId', r.arrivo_id,
    'mesi', (select json_agg(m.mese order by m.mese) from mese_della_contabile m where m.contabile_id = b.id),
    'aperti', (select coalesce(json_agg(json_build_object('mese', m.mese, 'puo', puo_ricevere_il_canone(affitto.casa_id, m.mese, b.a_persona_id, b.a_societa_id, ${oggi}::date)) order by m.mese), '[]')
      from mese_della_contabile m left join canone_del_mese k on k.locazione_id = b.locazione_id and k.mese = m.mese
      where m.contabile_id = b.id and (k.id is null or exists (select from conto_del_mese(k.id) t where t.pagato < t.dovuto))),
    'daSolo', ${ENTRA_DA_SOLO(sql`b.a_persona_id`, sql`b.a_societa_id`, oggi)}
  ) order by b.inviata_il, b.id), '[]')
  from contabile_di_chi_abita b join locazione affitto on affitto.id = b.locazione_id left join risposta_alla_contabile r on r.contabile_id = b.id where ${quali})`;
// Quelle che la casa può dover dire: del mese in corso o di quello che viene, di un mese di prima ancora aperto, e quelle mandate o confermate
// da poco, che la domanda «sono gli stessi soldi?» guarda. Le altre stanno in «Ricevute». «v.mesi»: i mesi di prima ancora aperti, già letti.
export const CONTABILI_DELLA_CASA = (oggi: string) =>
  LE_CONTABILI(
    sql`b.locazione_id = l.id and (b.inviata_il > ${oggi}::date - ${ULTIMI_GIORNI}::integer or r.il > ${oggi}::date - ${ULTIMI_GIORNI}::integer
      or exists (select from mese_della_contabile m left join canone_del_mese k on k.locazione_id = l.id and k.mese = m.mese
        where m.contabile_id = b.id and (m.mese >= ${`${oggi.slice(0, 7)}-01`}::date or k.id = any(v.mesi))))`,
    oggi,
  );

// «Da confermare» (scelta N): non sostituita, senza risposta, e con un mese che chi la riceve può ancora confermare. Non è scritto da nessuna
// parte: quando i suoi mesi sono pagati, per qualunque strada, smette da sé. Se la persona che la riceveva non può più confermare niente non
// aspetta nessuno, e chi abita ne può mandare una a chi riceve adesso.
export const mesiCheAspettano = (c: Pick<ContabileLetta, "sostituita" | "risposta" | "aperti">) => (c.sostituita || c.risposta !== null ? [] : c.aperti.filter((m) => m.puo).map((m) => m.mese));

export type ContabileDelCliente = {
  // Solo se la può aprire: il numero, il giorno, e la risposta con i soldi.
  siApre: { id: string; aId: string; inviata: string; sostituisce: string | null; risposta: RispostaAllaContabile | null; risposto: string | null; arrivoId: string | null } | null;
  locazioneId: string;
  di: string;
  sua: boolean;
  a: string;
  aLui: boolean;
  mesi: string[];
  aspettano: string[];
  aperti: string[];
  sostituita: boolean;
  daSolo: boolean;
};
export const siApreLaContabile = (c: ContabileLetta, fonti: Fonti, chi: string, oggi: string) =>
  apreLaContabileDiChiAbita(fonti, chi, { diId: c.diId, aId: c.aId, sostituita: c.sostituita, abitaAncora: c.abitaAncora, mesiAperti: c.aperti.length > 0 }, oggi);
export function contabiliDelCliente(lette: readonly ContabileLetta[], fonti: Fonti, chi: string, oggi: string): ContabileDelCliente[] {
  return lette.flatMap((c) => {
    const apre = siApreLaContabile(c, fonti, chi, oggi);
    const suoi = (mesi: readonly string[]) => mesi.filter((m) => leggeIlMese(fonti, m, oggi));
    const aspettano = suoi(mesiCheAspettano(c));
    if (!apre && aspettano.length === 0) return [];
    const { id, aId, inviata, sostituisce, risposta, risposto, arrivoId } = c;
    return [
      {
        siApre: apre ? { id, aId, inviata, sostituisce, risposta, risposto, arrivoId } : null,
        locazioneId: c.locazioneId,
        di: c.di,
        sua: c.diId === chi,
        a: c.a,
        aLui: c.aId === chi,
        mesi: suoi(c.mesi),
        aspettano,
        aperti: suoi(c.aperti.map((m) => m.mese)),
        sostituita: c.sostituita,
        daSolo: c.daSolo,
      },
    ];
  });
}

// --- Il file: una contabile sola, cercata per numero, ogni volta che si apre. Chi non la può aprire trova la risposta di una che non c'è.
export type ContabileDaAprire = { id: string; mesi: string[]; peso: number };
export type UnaContabile = { contabili: ContabileLetta[]; peso: number | null };
type UnaLetta = UnaContabile & { rapporti: RapportoLetto[] };
const PESO = (id: string | null) => sql`(select octet_length(b.contenuto) from contabile_di_chi_abita b where b.id = ${id}::uuid)`;
export const unaContabileInSql = (oggi: string, id: string | null): SQL<UnaLetta> => sql<UnaLetta>`(with ${I_SUOI_RAPPORTI} select json_build_object('rapporti', ${RAPPORTI_IN_JSON}, 'peso', ${PESO(id)}, 'contabili',
  ${LE_CONTABILI(sql`b.id = ${id}::uuid and affitto.casa_id = any(array(select c.id from casa c where c.id = any(array(select x.casa_id from rapporti x)) and c.attiva_dal <= ${oggi}::date))`, oggi)}))`;
// Per sé, e per ogni società che rappresenta: ciascuna con i suoi rapporti, mai mischiati.
export function apreUnaContabile(rapporti: readonly RapportoLetto[], c: ContabileLetta, personaId: string, oggi: string): boolean {
  const sulla = rapporti.filter((r) => (r.tipo === "proprieta" ? r.casaId === c.casaId : r.locazioneId === c.locazioneId));
  return [...new Set(sulla.map((r) => r.societaId))].some((societaId) => siApreLaContabile(c, fontiDi(sulla.filter((r) => r.societaId === societaId)), societaId ?? personaId, oggi));
}
export function laContabileDelCliente({ rapporti, contabili, peso }: UnaLetta, personaId: string, oggi: string): ContabileDaAprire | null {
  const [c] = contabili;
  return c && peso !== null && apreUnaContabile(rapporti, c, personaId, oggi) ? { id: c.id, mesi: c.mesi, peso } : null;
}
// Nella scheda della casa di ƎE: quelle degli ultimi giorni, anche sostituite, e quelle ancora senza risposta con un mese aperto.
export const CONTABILI_PER_EE = (casa: SQL, oggi: string) =>
  LE_CONTABILI(
    sql`b.locazione_id = any(array(select z.id from locazione z where z.casa_id = ${casa})) and (b.inviata_il > ${oggi}::date - ${ULTIMI_GIORNI}::integer
      or (r.contabile_id is null and exists (select from mese_della_contabile m left join canone_del_mese k on k.locazione_id = b.locazione_id and k.mese = m.mese
        where m.contabile_id = b.id and (k.id is null or exists (select from conto_del_mese(k.id) t where t.pagato < t.dovuto)))))`,
    oggi,
  );
// Per chi lavora in agenzia: solo quelle della sua.
export const unaContabilePerEE = (oggi: string, id: string) => sql`select ${LE_CONTABILI(sql`b.id = ${id}::uuid`, oggi)} as contabili, ${PESO(id)} as peso`;
export function laContabilePerEE({ contabili: [c], peso }: UnaContabile, agenziaId: string, oggi: string): ContabileDaAprire | null {
  if (!c || peso === null || !siApreLaContabile(c, { ...NESSUNA_FONTE, stessaAgenzia: c.agenziaId === agenziaId }, "", oggi)) return null;
  return { id: c.id, mesi: c.mesi, peso };
}
