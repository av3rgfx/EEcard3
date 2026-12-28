import { and, eq, isNull, sql, type SQL } from "drizzle-orm";
import { redirect, redirectDocument } from "react-router";
import type { Forma, TesseraLetta } from "../clienti/tessera.ts";
import { tessereInSql } from "../clienti/tessera.server.ts";
import { account, persona } from "../db/schema.ts";
import type { Database } from "../db.server.ts";
import { accesso } from "../servizi.server.ts";

// Chi è entrato, letto a ogni richiesta dalla sessione della libreria (ARCHITECTURE.md, «Accesso»). Qui si sa solo se è
// un cliente e chi è; i permessi li decide il guardiano (src/guardiano/guardiano.server.ts), da cui passano le pagine.
// Un account fermo non è entrato, anche se una sessione fosse rimasta: «Ferma l'accesso» le chiude nella stessa
// transazione e il database non ne fa nascere di nuove, e qui si guarda di nuovo, con la stessa richiesta.
export type Cliente = { accountId: string; personaId: string; nome: string; cognome: string };
// Con la stessa richiesta anche ciò che serve al telaio dei clienti in ogni pagina (sessione 4b): la forma, le tessere
// ancora da decidere dal guardiano e se il benvenuto è già stato visto.
// «inPiu»: ciò che serve a una sola pagina e riguarda la stessa persona (le sue case, sessione 4c), per non chiederlo a
// parte; lo decide il guardiano, che lo scrive e lo filtra.
export type ClienteLetto<T = null> = Cliente & { forma: Forma; tessere: TesseraLetta[]; benvenutoVistoIl: Date | null; inPiu: T };
const NIENTE_IN_PIU = sql<null>`null`;

// «preparata»: il nome con cui PostgreSQL tiene pronta la richiesta, una volta per collegamento (sessione 7m), invece di rifarne il piano a ogni
// apertura. Vale solo se il testo di «inPiu» resta sempre lo stesso: ciò che cambia con la persona o il giorno va nei valori.
export async function clienteEntrato(richiesta: Request): Promise<ClienteLetto | null>;
export async function clienteEntrato<T>(richiesta: Request, inPiu: SQL<T>, preparata?: string): Promise<ClienteLetto<T> | null>;
export async function clienteEntrato(richiesta: Request, inPiu: SQL = NIENTE_IN_PIU, preparata?: string): Promise<ClienteLetto<unknown> | null> {
  const { auth, db } = accesso();
  const letta = await auth.api.getSession({ headers: richiesta.headers });
  if (letta?.user.tipo !== "cliente" || !letta.user.personaId) return null;
  return leggiIlCliente(db, { accountId: letta.user.id, personaId: letta.user.personaId }, inPiu, preparata);
}
export async function leggiIlCliente<T>(db: Database, { accountId, personaId }: Pick<Cliente, "accountId" | "personaId">, inPiu: SQL<T>, preparata?: string): Promise<ClienteLetto<T> | null> {
  const richiesta = db
    .select({
      nome: persona.nome,
      cognome: persona.cognome,
      forma: persona.forma,
      benvenutoVistoIl: account.benvenutoVistoIl,
      tessere: tessereInSql(persona.id),
      inPiu,
    })
    .from(persona)
    .innerJoin(account, and(eq(account.personaId, persona.id), eq(account.id, accountId), isNull(account.fermatoIl)))
    .where(eq(persona.id, personaId));
  const [chi] = preparata ? await richiesta.prepare(preparata).execute() : await richiesta;
  return chi ? { accountId, personaId, ...chi } : null;
}

// La pagina di una richiesta, per tornarci dopo l'accesso. Navigando senza ricaricare, React Router chiede i dati della
// pagina a «/pagina.data» (con «_routes» per dire quali): si torna alla pagina, non ai suoi dati.
export function paginaDellaRichiesta(richiesta: Request) {
  const indirizzo = new URL(richiesta.url);
  const percorso = indirizzo.pathname.endsWith("/_.data") ? indirizzo.pathname.slice(0, -"_.data".length) : indirizzo.pathname.replace(/\.data$/, "");
  indirizzo.searchParams.delete("_routes");
  return percorso + (indirizzo.searchParams.size > 0 ? `?${indirizzo.searchParams.toString()}` : "");
}

// Senza sessione si va all'accesso, che dopo il codice riporta alla pagina di prima.
export async function richiediCliente(richiesta: Request): Promise<ClienteLetto>;
export async function richiediCliente<T>(richiesta: Request, inPiu: SQL<T>, preparata?: string): Promise<ClienteLetto<T>>;
export async function richiediCliente(richiesta: Request, inPiu: SQL = NIENTE_IN_PIU, preparata?: string): Promise<ClienteLetto<unknown>> {
  const cliente = await clienteEntrato(richiesta, inPiu, preparata);
  if (cliente) return cliente;
  throw redirect(`/entra?torna=${encodeURIComponent(paginaDellaRichiesta(richiesta))}`);
}

// Solo percorsi di Connetto: niente indirizzi di altri siti nel «torna». Mai di nuovo l'accesso: chi è già dentro
// verrebbe rimandato all'infinito.
const DI_CONNETTO = /^\/(?![/\\])[^\s\\]*$/;
const L_ACCESSO = /^\/entra(?:[/?#.]|$)/;

export function percorsoSicuro(torna: string | null | undefined, altrimenti = "/casa") {
  return torna && torna.length <= 300 && DI_CONNETTO.test(torna) && !L_ACCESSO.test(torna) ? torna : altrimenti;
}

// Dopo l'entrata si torna dove si voleva andare. Un file (la contabile, una ricevuta) non è una pagina dell'app: lo apre il browser, e senza
// ricaricare resterebbe una pagina vuota. Le pagine invece si aprono senza ricaricare, come sempre.
export const eUnFile = (torna: string) => /^[^?#]*\.(?:pdf|png)\/?(?:[?#]|$)/i.test(torna);
export const tornaA = (torna: string, init?: ResponseInit) => (eUnFile(torna) ? redirectDocument : redirect)(torna, init);

// Un modulo che arriva da un'altra origine non si accetta (la protezione dei cookie SameSite=Lax non basta da sola).
export function stessaOrigine(richiesta: Request) {
  const origine = richiesta.headers.get("origin");
  return origine === null || origine === new URL(richiesta.url).origin;
}
