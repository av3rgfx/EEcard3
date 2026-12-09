import { creaAccesso, type Accesso } from "./accesso/auth.server.ts";
import { creaDatabase } from "./db.server.ts";

// Un solo collegamento al database e un solo accesso per tutto il server, creati alla prima richiesta.
let unico: Accesso | undefined;

export function accesso(): Accesso {
  unico ??= creaAccesso(creaDatabase(process.env.DATABASE_URL).db);
  return unico;
}
