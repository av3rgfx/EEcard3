import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { IN_CORSO } from "./case.server.ts";
import { leggiIlMeseDaPrima, mesiDaPrima, type ErroriDelMese } from "./correzione.ts";

// «Aggiungi un mese da prima di Connetto» (pezzo 5, sessione 5e; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione
// 5e»): un mese ancora aperto di quando la casa non era in Connetto. Il lavoro notturno non lo apre; aggiunto, si incassa come
// gli altri. La casa resta bloccata fino alla fine: chi incassa, corregge o aggiunge lo stesso mese aspetta.
export type EsitoMeseDaPrima =
  | { esito: "aggiunto" }
  | { esito: "errori"; errori: ErroriDelMese }
  // Il mese c'è già. «chi» e «giorno» sono vuoti se l'ha aperto Connetto.
  | { esito: "gia-c-e"; mese: string; chi: string | null; giorno: string | null }
  // Lo apre Connetto, è fuori dall'affitto, o alla locazione manca un dato.
  | { esito: "non-si-aggiunge" }
  | { esito: "non-trovata" };

export async function aggiungiIlMese(
  db: Database,
  operatore: Operatore,
  casaId: string,
  campi: Record<string, string>,
  adesso = new Date(),
): Promise<EsitoMeseDaPrima> {
  const oggi = oggiARoma(adesso);
  const mese = campi.mese ?? "";
  const { importi, errori } = leggiIlMeseDaPrima(campi);
  return db.transaction(async (tx) => {
    const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
    if (!casa) return { esito: "non-trovata" } as const;
    type Affitto = { id: string; dal: string | null; al: string | null; attivaDal: string | null; giorno: number | null; mesi: { mese: string; giorno: string | null; chi: string | null }[] };
    const [ora] = (
      await tx.execute<Affitto>(sql`
        select l.id, l.dal::text, l.al::text, (select attiva_dal::text from casa where id = l.casa_id) as "attivaDal", v.giorno_di_scadenza as giorno,
          (select coalesce(json_agg(json_build_object('mese', k.mese, 'giorno', k.aggiunto_il, 'chi', (
              select d.nome || ' ' || d.cognome from fatto f join account_di_lavoro d on d.id = f.da_lavoro_id where f.canone_del_mese_id = k.id))), '[]')
            from canone_del_mese k where k.locazione_id = l.id) as mesi
        from (${IN_CORSO(casaId, operatore, oggi)}) l cross join lateral canone_in_vigore(l.id) v`)
    ).rows;
    if (casa !== "attiva" || !ora?.dal || !ora.attivaDal || ora.giorno === null) return { esito: "non-si-aggiunge" } as const;
    const gia = ora.mesi.find((m) => m.mese === mese);
    if (gia) return { esito: "gia-c-e", ...gia } as const;
    const suo = mesiDaPrima({ dal: ora.dal, al: ora.al, attivaDal: ora.attivaDal }, ora.giorno, []).find((m) => m.mese === mese);
    if (!suo) return { esito: "non-si-aggiunge" } as const;
    if (!importi) return { esito: "errori", errori } as const;
    await tx.execute(sql`
      with nuovo as (
        insert into canone_del_mese (locazione_id, mese, scadenza, aggiunto_il)
        values (${ora.id}, ${suo.mese}::date, ${suo.scadenza}::date, ${oggi}::date) returning id, locazione_id
      ), righe as (
        insert into riga_del_canone (canone_del_mese_id, voce, importo)
        select nuovo.id, v.voce, v.importo from nuovo cross join (values ('canone', ${importi.canone}::integer), ('oneri', ${importi.oneri}::integer)) v(voce, importo)
        where v.importo > 0)
      insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, canone_del_mese_id)
      select 'canone', 'mese-aggiunto', 'banco', ${operatore.accountDiLavoroId}, locazione_id, id from nuovo`);
    return { esito: "aggiunto" } as const;
  });
}
