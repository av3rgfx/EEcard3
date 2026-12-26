// La riga del registro del server per un errore (ARCHITECTURE.md, «Registri»: mai nomi, email, numeri, codici o
// contenuti; solo identificativi e il tipo di evento). Scalingo tiene i registri un anno.
//
// Si scrivono: metodo e percorso senza i parametri (come morgan in server.js), il tipo dell'errore, i codici e i nomi
// dello schema del database (codice, vincolo, tabella, colonna) e dove è successo (le righe «at …» della pila). Mai il
// messaggio: quello di Drizzle porta la richiesta e i suoi parametri (il testo cercato, un'email, un nome), quello di
// PostgreSQL a volte un valore («invalid input syntax for type uuid: "…"»), il dettaglio i valori doppi.

// Un codice (23505, ECONNREFUSED) o un nome dello schema (account_email_unico): solo così, mai un testo qualsiasi.
const CODICE = /^[A-Z0-9_]{2,24}$/;
const NOME = /^[a-z_][a-z0-9_]{0,62}$/i;
const RIGHE_DELLA_PILA = 8;
const CAUSE = 3;

type ErroreConCampi = Error & { code?: unknown; constraint?: unknown; table?: unknown; column?: unknown; routine?: unknown };

// Le righe «at …» della pila, senza la testa «Tipo: messaggio», che può essere lunga più righe (Drizzle) e contenere
// qualunque cosa, anche un finto «at …». Se la pila non comincia con la sua testa, niente righe.
function righeDellaPila(errore: Error): string[] {
  const pila = typeof errore.stack === "string" ? errore.stack : "";
  const testa = errore.message ? `${errore.name}: ${errore.message}` : errore.name;
  if (!pila.startsWith(testa)) return [];
  return pila
    .slice(testa.length)
    .split("\n")
    .filter((riga) => /^\s+at /.test(riga))
    .slice(0, RIGHE_DELLA_PILA)
    .map((riga) => riga.trim());
}

function campi(errore: ErroreConCampi): string[] {
  const fuori: string[] = [];
  if (typeof errore.code === "string" && CODICE.test(errore.code)) fuori.push(`codice=${errore.code}`);
  for (const [chiave, valore] of [
    ["vincolo", errore.constraint],
    ["tabella", errore.table],
    ["colonna", errore.column],
    ["funzione", errore.routine],
  ] as const) {
    if (typeof valore === "string" && NOME.test(valore)) fuori.push(`${chiave}=${valore}`);
  }
  return fuori;
}

// Il tipo: il nome della classe (DrizzleQueryError si chiama «Error», quello di PostgreSQL «error»), se no il nome.
function tipo(errore: unknown): string {
  if (!(errore instanceof Error)) return typeof errore === "object" ? "oggetto" : typeof errore;
  const classe: unknown = errore.constructor.name;
  if (typeof classe === "string" && NOME.test(classe) && classe !== "Error") return classe;
  return NOME.test(errore.name) ? errore.name : "Error";
}

export function rigaDellErrore(errore: unknown, richiesta: Pick<Request, "method" | "url">): string {
  let percorso = "/";
  try {
    percorso = new URL(richiesta.url).pathname;
  } catch {
    // Un indirizzo che non si legge: resta «/».
  }
  return rigaDi(`Errore del server: ${richiesta.method} ${percorso}`, errore);
}

// Lo stesso per un compito del lavoro notturno (sessione 4a), che non ha una richiesta: il nome del compito.
export const rigaDelCompito = (compito: string, errore: unknown) => rigaDi(`Errore del lavoro notturno: ${compito}`, errore);
// E per il comando che scrive il conto di ƎE (sessione 7d): il messaggio del database porterebbe nel terminale l'IBAN.
export const rigaDelComando = (comando: string, errore: unknown) => rigaDi(`Errore del comando: ${comando}`, errore);

function rigaDi(testa: string, errore: unknown): string {
  const parti = [testa, tipo(errore)];
  // La catena delle cause (DrizzleQueryError → l'errore di PostgreSQL o della connessione), poche e senza giri.
  const viste = new Set<unknown>();
  let qui: unknown = errore;
  for (let i = 0; i <= CAUSE && qui instanceof Error && !viste.has(qui); i++) {
    viste.add(qui);
    if (i > 0) parti.push(`causa: ${tipo(qui)}`);
    parti.push(...campi(qui));
    qui = qui.cause;
  }
  const pila = errore instanceof Error ? righeDellaPila(errore) : [];
  return [parti.join(" · "), ...pila.map((riga) => `    ${riga}`)].join("\n");
}
