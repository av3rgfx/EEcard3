import { sql, type SQL } from "drizzle-orm";
import type { Indirizzo } from "../lavoro/chi-e-dove.ts";
import type { NumeroDellaRicevuta } from "../lavoro/incasso.ts";
import { fontiDi, I_SUOI_RAPPORTI, nomeDi, RAPPORTI_IN_JSON, type RapportoLetto } from "./case-del-cliente.server.ts";
import { leggeIlMese, leggeLaRicevuta, rappresentaOggi } from "./tabella.ts";

// Le ricevute di un cliente (sessione 5d; PRODUCT.md §10.3 e §10.7, riga «Canone»; ARCHITECTURE.md, «Esiti della sessione
// 5d»): come le case, una lettura sola dentro quella di chi è entrato, poi leRicevuteDelCliente tiene solo quelle che la
// tabella gli dà oggi. L'elenco, la pagina di una ricevuta e il suo PDF passano tutti da qui: la decisione è una.

type RicevutaLetta = NumeroDellaRicevuta & {
  id: string;
  agenziaId: string;
  casaId: string;
  locazioneId: string;
  personaId: string | null;
  societaId: string | null;
  giorno: string;
  // Il giorno in cui è stata registrata: di una ricevuta di carta può venire dopo.
  registrata: string;
  importo: number;
  // Chi ha pagato, e chi l'ha registrato per ƎE: tutti e due sono anche sul foglio.
  chi: string;
  da: string;
  casa: Indirizzo;
  mesi: { mese: string; aggiunto: string | null; importo: number; scadenza: string; dovuto: number; pagato: number }[];
};
export type LeRicevuteLette = { rapporti: RapportoLetto[]; ricevute: RicevutaLetta[] };

// Di chi possiede, quelle di ogni affitto della casa; di chi abita o abitava, quelle del suo. Solo case attive (§10.7).
// «solo»: chi ne apre una legge quella, non le altre centinaia (sessione 5f). Chi può leggerla lo decide sempre
// leRicevuteDelCliente. Il carattere nullo («%00» nell'indirizzo) si toglie: il database lo rifiuta.
export const leRicevuteInSql = (oggi: string, solo?: string): SQL<LeRicevuteLette> => sql<LeRicevuteLette>`(
  with ${I_SUOI_RAPPORTI}
  select json_build_object('rapporti', ${RAPPORTI_IN_JSON},
    'ricevute', (select coalesce(json_agg(json_build_object('id', r.id, 'numero', r.numero, 'anno', r.anno, 'carta', r.carta, 'blocchetto', r.blocchetto, 'agenziaId', r.agenzia_id,
        'casaId', l.casa_id, 'locazioneId', l.id, 'personaId', i.persona_id, 'societaId', i.societa_id, 'giorno', i.giorno,
        'registrata', (i.registrato_il at time zone 'Europe/Rome')::date, 'importo', i.importo,
        'chi', ${nomeDi(sql`i.persona_id`, sql`i.societa_id`)},
        'da', (select a.nome || ' ' || a.cognome from account_di_lavoro a where a.id = i.da_lavoro_id),
        'casa', (select json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune) from casa c where c.id = l.casa_id),
        'mesi', (select coalesce(json_agg(json_build_object('mese', k.mese, 'aggiunto', k.aggiunto_il, 'importo', p.importo, 'scadenza', t.scadenza, 'dovuto', t.dovuto, 'pagato', t.pagato) order by k.mese), '[]')
          from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id cross join lateral conto_del_mese(k.id) t
          where p.incasso_id = i.id)) order by i.giorno desc, i.registrato_il desc, r.numero desc), '[]')
      from (
        select l.id, l.casa_id from locazione l where l.casa_id = any(array(select x.casa_id from rapporti x where x.tipo = 'proprieta'))
        union
        select l.id, l.casa_id from locazione l where l.id = any(array(select x.locazione_id from rapporti x where x.tipo = 'inquilino'))) l
        join incasso i on i.locazione_id = l.id join ricevuta r on r.incasso_id = i.id
      where l.casa_id = any(array(select c.id from casa c where c.id = any(array(select x.casa_id from rapporti x)) and c.attiva_dal <= ${oggi}::date))
        ${solo === undefined ? sql`` : sql`and r.id::text = ${solo.replaceAll("\0", "")}`})))`;

export type RicevutaDelCliente = Omit<RicevutaLetta, "locazioneId" | "personaId" | "societaId" | "mesi"> & {
  // Quanto è andato a ogni mese, e com'è il mese adesso. «conto» è vuoto per un mese che non è suo, in una ricevuta pagata da lui.
  mesi: { mese: string; aggiunto: string | null; importo: number; conto: { scadenza: string; dovuto: number; manca: number } | null }[];
};

export function leRicevuteDelCliente({ rapporti, ricevute }: LeRicevuteLette, personaId: string, oggi: string): RicevutaDelCliente[] {
  return ricevute.flatMap(({ locazioneId, personaId: chiPaga, societaId, mesi, ...ricevuta }) => {
    const sulla = rapporti.filter((r) => (r.tipo === "proprieta" ? r.casaId === ricevuta.casaId : r.locazioneId === locazioneId));
    const fonti = fontiDi(sulla);
    const haPagato =
      chiPaga === personaId ||
      (societaId !== null && sulla.some((r) => r.societaId === societaId && r.rappresentanza !== null && rappresentaOggi(r.rappresentanza, oggi)));
    if (!leggeLaRicevuta(fonti, { mesi: mesi.map((m) => m.mese), haPagato }, oggi)) return [];
    return [
      {
        ...ricevuta,
        mesi: mesi.map(({ mese, aggiunto, importo, scadenza, dovuto, pagato }) => ({
          mese,
          aggiunto,
          importo,
          conto: leggeIlMese(fonti, mese, oggi) ? { scadenza, dovuto, manca: dovuto - pagato } : null,
        })),
      },
    ];
  });
}
