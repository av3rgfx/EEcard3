import { createHash, randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { leggiIndirizzo } from "./auth.server.ts";
import { copriRecapito, eSegnaposto } from "./recapiti.ts";

// Il collegamento «manca un passo» del messaggio «Adesione attiva» (pezzo 4, sessione 4b; scelta dell'agente J;
// ARCHITECTURE.md, «Esiti della sessione 4b»). Porta all'accesso con il solo nome e il recapito coperto, e basta: il
// codice d'accesso serve comunque e valgono tutti i suoi limiti (src/accesso/entrata.server.ts). Il codice del
// collegamento è casuale (128 bit) e sta dopo «#»: il browser non lo manda mai al server con l'indirizzo, quindi non
// finisce nei registri, nemmeno in quelli del router di Scalingo, né in «Referer»; la pagina /passo lo manda nel corpo di
// un invio. Nel database c'è solo l'impronta. Lo spegne il database al primo accesso riuscito, quando ƎE ferma l'accesso
// e quando cambia un recapito (migrazione 0020).
const GIORNI = 30;
const FORMA = /^[A-Za-z0-9_-]{22}$/;
const impronta = (codice: string) => createHash("sha256").update(codice).digest("hex");

// Per una persona con l'account, che non è mai entrata e non ha l'accesso fermo: l'indirizzo da mettere nel messaggio.
// Altrimenti null. La riga dell'account resta ferma mentre si scrive: un accesso o un cambio di recapito nello stesso
// momento viene prima o dopo, mai in mezzo. I collegamenti scaduti dello stesso account se ne vanno qui.
export async function creaIlCollegamento(db: Database, personaId: string): Promise<string | null> {
  const codice = randomBytes(16).toString("base64url");
  const creato = await db.execute(sql`
    with chi as (
      select id from account
      where persona_id = ${personaId} and tipo = 'cliente' and ultimo_accesso is null and fermato_il is null for no key update),
    vecchi as (
      delete from collegamento_di_primo_accesso where account_id in (select id from chi) and scade_il <= now())
    insert into collegamento_di_primo_accesso (account_id, impronta, scade_il)
    select id, ${impronta(codice)}, now() + make_interval(days => ${GIORNI}) from chi`);
  if ((creato.rowCount ?? 0) === 0) return null;
  const indirizzo = new URL("/passo", leggiIndirizzo());
  indirizzo.hash = codice;
  return indirizzo.href;
}

// Chi aspetta quel collegamento, se vale ancora. «recapito» resta sul server: nella pagina va solo «verso», coperto.
// È quello a cui parte anche «Adesione attiva»: l'email, o il cellulare per chi non ha l'email.
export type PrimoAccesso = { nome: string; tipo: "email" | "cellulare"; verso: string; recapito: string };

export async function primoAccesso(db: Database, codice: string | null): Promise<PrimoAccesso | null> {
  if (!codice || !FORMA.test(codice)) return null;
  const { rows } = await db.execute<{ nome: string; email: string | null; cellulare: string | null }>(sql`
    select p.nome, case when a.email_verificata then a.email end as email,
      case when a.cellulare_verificato then a.cellulare end as cellulare
    from collegamento_di_primo_accesso c join account a on a.id = c.account_id join persona p on p.id = a.persona_id
    where c.impronta = ${impronta(codice)} and c.scade_il > now() and a.ultimo_accesso is null and a.fermato_il is null`);
  const chi = rows[0];
  const email = chi?.email && !eSegnaposto(chi.email) ? chi.email : null;
  const recapito = email ?? chi?.cellulare;
  if (!chi || !recapito) return null;
  return { nome: chi.nome, tipo: email ? "email" : "cellulare", verso: copriRecapito(recapito), recapito };
}
