import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { UUID } from "./case.server.ts";
import type { Preferenza } from "./consegna.ts";

// «Cambia» (pezzo 6, sessione 6e; PRODUCT.md §10.3; scelta E del ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md):
// come chi riceve vuole i soldi, «in agenzia» o «con bonifico». Lo cambia chi riceve, dalla sua casa, o l'operatore, che dice
// da dove l'ha saputo. Ogni cambio resta nel quaderno con la data, chi e com'era prima, e vale per le consegne non ancora
// fatte: chi registra legge la preferenza di adesso (consegna.server.ts).
export const FONTI_DELLA_PREFERENZA = ["banco", "telefono", "email"] as const;
export type FonteDellaPreferenza = (typeof FONTI_DELLA_PREFERENZA)[number];
type DaChi = { personaId: string } | { operatore: Operatore; fonte: FonteDellaPreferenza };

export async function cambiaLaPreferenza(db: Database, casaId: string, dopo: Preferenza, da: DaChi, adesso = new Date()): Promise<{ esito: "cambiata" | "uguale" | "non-trovata" }> {
  if (!UUID.test(casaId) || ("personaId" in da && !UUID.test(da.personaId))) return { esito: "non-trovata" };
  const oggi = oggiARoma(adesso);
  const valido = (r: string) => sql`${sql.raw(r)}.dal <= ${oggi}::date and (${sql.raw(r)}.al is null or ${sql.raw(r)}.al >= ${oggi}::date)`;
  // Una casa attiva di cui ƎE consegna il canone; per un cliente, solo se l'incarico in vigore indica lui, o la società che
  // rappresenta oggi, e la casa è ancora sua. Se no, è come se non ci fosse.
  const chiPuo =
    "personaId" in da
      ? sql`(x.indicata_persona_id = ${da.personaId} or exists (select from rappresentante r where r.societa_id = x.indicata_societa_id and r.persona_id = ${da.personaId} and ${valido("r")}))
          and exists (select from proprieta p where p.casa_id = c.id and (p.persona_id = x.indicata_persona_id or p.societa_id = x.indicata_societa_id) and ${valido("p")})`
      : sql`c.agenzia_id = ${da.operatore.agenziaId}`;
  const laCasa = sql`from casa c join lateral (select * from incarico i where i.casa_id = c.id order by i.versione desc limit 1) x on true
    where c.id = ${casaId} and c.attiva_dal <= ${oggi}::date and x.dove_paga <> 'bonifico-proprietario' and ${chiPuo}`;
  return db.transaction(async (tx) => {
    if ((await tx.execute(sql`select 1 ${laCasa} for no key update of c`)).rows.length === 0) return { esito: "non-trovata" } as const;
    // Riletta con la casa bloccata: chi ha aspettato vede il cambio di chi è arrivato prima. Senza una scelta è «in agenzia».
    const [ora] = (await tx.execute<{ come: Preferenza }>(sql`select coalesce(c.consegna_preferita, 'agenzia') as come ${laCasa}`)).rows;
    if (!ora) return { esito: "non-trovata" } as const;
    if (ora.come === dopo) return { esito: "uguale" } as const;
    const [persona, lavoro, fonte] = "personaId" in da ? [da.personaId, null, "piattaforma"] : [null, da.operatore.accountDiLavoroId, da.fonte];
    // «adesso» è di quando la richiesta è arrivata: se ha aspettato la casa, un cambio arrivato dopo può essere già scritto. L'ora
    // non viene mai prima di quella del cambio che segue, se no lo storico li direbbe al contrario.
    await tx.execute(sql`
      with cambiata as (update casa set consegna_preferita = ${dopo} where id = ${casaId})
      insert into fatto (voce, tipo, fonte, persona_id, da_lavoro_id, casa_id, prima, dopo, il)
      values ('consegna', 'preferenza-cambiata', ${fonte}, ${persona}, ${lavoro}, ${casaId}, ${ora.come}, ${dopo}, greatest(${adesso.toISOString()}::timestamptz,
        (select max(f.il) + interval '1 millisecond' from fatto f where f.casa_id = ${casaId} and f.tipo = 'preferenza-cambiata')))`);
    return { esito: "cambiata" } as const;
  });
}
