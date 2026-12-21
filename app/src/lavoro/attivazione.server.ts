import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";

// L'attivazione della casa al banco (pezzo 3, sessione 3b; PRODUCT.md §10.2, punto 3; scelta dell'agente E del ticket
// .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md; ARCHITECTURE.md, «Esiti della sessione
// 3b»). La casa si attiva **nella stessa transazione dell'ultima cosa che manca**: una firma dell'incarico, l'adesione o,
// dalla sessione 4a, i dati del canone nella locazione, con la casa bloccata. Ogni richiesta che cambia una casa da
// attivare la blocca all'inizio della sua transazione e legge lì se è già attiva: un proprietario aggiunto nello stesso
// istante dell'ultima firma o aspetta l'attivazione e trova la casa attiva, o passa prima e l'ultima firma lo trova fra
// chi deve ancora firmare. L'ordine dei blocchi è sempre lo stesso: prima la casa (più case insieme, nell'ordine del loro
// id), poi l'incarico, poi la società.

type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// La casa dell'agenzia e se è già attiva, senza bloccarla: solo per una prima risposta prima della transazione, che poi
// la rilegge con bloccaLaCasa.
export async function leggiLaCasa(db: Pick<Database, "execute">, operatore: Operatore, casaId: string, oggi: string) {
  if (!UUID.test(casaId)) return null;
  const { rows } = await db.execute<{ attiva: boolean }>(sql`
    select coalesce(attiva_dal <= ${oggi}::date, false) as attiva from casa where id = ${casaId} and agenzia_id = ${operatore.agenziaId}`);
  const [casa] = rows;
  if (!casa) return null;
  return casa.attiva ? ("attiva" as const) : ("da-attivare" as const);
}

// La casa dell'agenzia, bloccata fino alla fine della transazione (FOR NO KEY UPDATE: si blocca come chi la attiva, e
// un'aggiunta che si limita a nominarla non la blocca abbastanza), e se è già attiva. null se non c'è o non è sua.
export async function bloccaLaCasa(tx: Transazione, operatore: Operatore, casaId: string, oggi: string): Promise<"attiva" | "da-attivare" | null> {
  if (!UUID.test(casaId)) return null;
  const { rows } = await tx.execute<{ attiva: boolean }>(sql`
    select coalesce(attiva_dal <= ${oggi}::date, false) as attiva from casa
    where id = ${casaId} and agenzia_id = ${operatore.agenziaId}
    for no key update`);
  const [casa] = rows;
  if (!casa) return null;
  return casa.attiva ? "attiva" : "da-attivare";
}

// L'adesione vale per tutte le case di chi la firma (scelta F): blocca insieme la casa da cui si firma e le altre sue case
// da attivare, nell'ordine del loro id, così due adesioni nello stesso istante non si aspettano a vicenda. Dà le altre.
export async function bloccaLeCaseDellAdesione(
  tx: Transazione,
  operatore: Operatore,
  casaId: string,
  chi: { personaId: string } | { societaId: string },
  oggi: string,
): Promise<string[]> {
  const { rows } = await tx.execute<{ id: string }>(sql`
    select id from casa
    where agenzia_id = ${operatore.agenziaId} and (id = ${casaId} or (attiva_dal is null and exists (
      select 1 from proprieta p where p.casa_id = casa.id and (p.al is null or p.al >= ${oggi}::date)
        and ${"societaId" in chi ? sql`p.societa_id = ${chi.societaId}` : sql`p.persona_id = ${chi.personaId}`})))
    order by id
    for no key update`);
  return rows.map((r) => r.id).filter((id) => id !== casaId);
}

// Attiva la casa da oggi se è pronta (funzione casa_pronta, migrazioni 0017 e 0019: l'incarico in vigore firmato da tutti
// i proprietari di oggi, anche per delega o dal rappresentante, l'adesione di almeno uno e, dalla sessione 4a, decorrenza,
// canone, oneri e giorno entro cui si paga nella locazione in corso), con il fatto «Casa attivata» nel quaderno, in
// un'istruzione sola. La chiamano l'ultima firma, l'adesione e il salvataggio della locazione: chi porta l'ultima cosa che
// manca. Va chiamata dopo bloccaLaCasa, nella stessa transazione. Dice se l'ha attivata.
export async function attivaSeCompleta(tx: Transazione, operatore: Operatore, casaId: string, oggi: string): Promise<boolean> {
  const fatta = await tx.execute(sql`
    with attivata as (
      update casa set attiva_dal = ${oggi}::date
      where id = ${casaId} and agenzia_id = ${operatore.agenziaId} and attiva_dal is null and casa_pronta(id, ${oggi}::date)
      returning id)
    insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id)
    select 'incarico-di-gestione', 'casa-attivata', 'banco', ${operatore.accountDiLavoroId}, id from attivata`);
  return (fatta.rowCount ?? 0) > 0;
}
