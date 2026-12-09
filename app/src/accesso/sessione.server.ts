import { eq } from "drizzle-orm";
import { redirect } from "react-router";
import { persona } from "../db/schema.ts";
import { accesso } from "../servizi.server.ts";

// Chi è entrato, letto a ogni richiesta dalla sessione della libreria (ARCHITECTURE.md, «Accesso»). Il guardiano
// con i permessi per casa arriva nella 1.5: qui si sa solo se è un cliente e chi è.
export type Cliente = { accountId: string; personaId: string; nome: string; cognome: string };

export async function clienteEntrato(richiesta: Request): Promise<Cliente | null> {
  const { auth, db } = accesso();
  const letta = await auth.api.getSession({ headers: richiesta.headers });
  if (letta?.user.tipo !== "cliente" || !letta.user.personaId) return null;
  const [chi] = await db
    .select({ nome: persona.nome, cognome: persona.cognome })
    .from(persona)
    .where(eq(persona.id, letta.user.personaId));
  return chi ? { accountId: letta.user.id, personaId: letta.user.personaId, ...chi } : null;
}

// Senza sessione si va all'accesso, che dopo il codice riporta alla pagina di prima.
export async function richiediCliente(richiesta: Request): Promise<Cliente> {
  const cliente = await clienteEntrato(richiesta);
  if (cliente) return cliente;
  const { pathname, search } = new URL(richiesta.url);
  throw redirect(`/entra?torna=${encodeURIComponent(pathname + search)}`);
}

// Solo percorsi di Connetto: niente indirizzi di altri siti nel «torna». Mai di nuovo l'accesso: chi è già dentro
// verrebbe rimandato all'infinito.
const DI_CONNETTO = /^\/(?![/\\])[^\s\\]*$/;
const L_ACCESSO = /^\/entra(?:[/?#.]|$)/;

export function percorsoSicuro(torna: string | null | undefined, altrimenti = "/casa") {
  return torna && torna.length <= 300 && DI_CONNETTO.test(torna) && !L_ACCESSO.test(torna) ? torna : altrimenti;
}

// Un modulo che arriva da un'altra origine non si accetta (la protezione dei cookie SameSite=Lax non basta da sola).
export function stessaOrigine(richiesta: Request) {
  const origine = richiesta.headers.get("origin");
  return origine === null || origine === new URL(richiesta.url).origin;
}
