import { sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import type { Compito } from "./notte.server.ts";

// Le misure del pilota (scelta K; PRODUCT.md §13; ARCHITECTURE.md, «Misure del pilota»). Dal giorno 10 del mese dopo resta
// solo il numero del mese: quanti proprietari (persone e società, ciascuno una volta anche con più case) hanno visto lo
// stato del canone, su quanti avevano una casa con un canone del mese. Il numero si scrive e le righe si cancellano nella
// transazione del compito: tutte e due le cose, o nessuna. Un mese già contato non si conta di nuovo; una sua riga arrivata
// tardi si cancella soltanto.
const CONTABILE = (oggi: string) => sql`(mese + interval '1 month 9 days')::date <= ${oggi}::date`;

export const misureDelPilota: Compito = {
  nome: "misure-del-pilota",
  async fai(tx, oggi) {
    const contati = await tx.execute(sql`
      with da_contare as (
        (select mese from canone_del_mese where aggiunto_il is null and ${CONTABILE(oggi)} union select mese from stato_visto where ${CONTABILE(oggi)})
        except select mese from numero_del_mese
      ), proprietari as (
        select distinct d.mese, p.persona_id, p.societa_id
        from da_contare d
          join canone_del_mese k on k.mese = d.mese and k.aggiunto_il is null
          join locazione l on l.id = k.locazione_id
          join proprieta p on p.casa_id = l.casa_id and p.dal < d.mese + interval '1 month' and (p.al is null or p.al >= d.mese)
      )
      insert into numero_del_mese (mese, hanno_visto, proprietari)
      select d.mese,
        count(*) filter (where exists (
          select 1 from stato_visto v where v.mese = p.mese and (v.persona_id = p.persona_id or v.societa_id = p.societa_id))),
        count(p.mese)
      from da_contare d left join proprietari p on p.mese = d.mese
      group by d.mese
      on conflict (mese) do nothing`);
    await tx.execute(sql`delete from stato_visto where ${CONTABILE(oggi)}`);
    return { quante: contati.rowCount ?? 0 };
  },
};

// I numeri dei mesi contati, dal più recente: li legge solo «npm run misure», mai una pagina (scelta K).
export async function numeriDeiMesi(db: Database) {
  const { rows } = await db.execute<{ mese: string; hannoVisto: number; proprietari: number }>(
    sql`select mese::text as mese, hanno_visto as "hannoVisto", proprietari from numero_del_mese order by mese desc`,
  );
  return rows;
}
