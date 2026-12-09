import { lt } from "drizzle-orm";
import { verifica } from "../db/schema.ts";
import { eDiUnCliente, TENTATIVI_PER_CODICE, type Accesso } from "./auth.server.ts";
import { leggiRecapito, mostraRecapito, type Recapito } from "./recapiti.ts";

// L'entrata dei clienti con il codice (ARCHITECTURE.md, «Accesso»; DESIGN.md, «Accesso, tessera e situazioni
// comuni» e «Codice sbagliato»). Le pagine chiamano solo queste funzioni; qui si chiama la libreria come farebbe il
// browser, con una richiesta interna al suo gestore, così valgono anche i suoi controlli.
export type EsitoChiedi = { esito: "inviato"; tipo: Recapito["tipo"]; verso: string } | { esito: "non-valido" };

export type EsitoEntra =
  | { esito: "entrato"; intestazioni: Headers }
  | { esito: "sbagliato"; restano: number | null }
  | { esito: "esaurito" }
  | { esito: "scaduto" }
  | { esito: "non-valido" };

const INTESTAZIONI_DA_PASSARE = ["user-agent", "cookie"];

export async function allaLibreria(accesso: Accesso, richiesta: Request, percorso: string, corpo: object) {
  const indirizzo = new URL(`/api/auth${percorso}`, richiesta.url);
  const intestazioni = new Headers({ "content-type": "application/json", origin: indirizzo.origin });
  for (const nome of INTESTAZIONI_DA_PASSARE) {
    const valore = richiesta.headers.get(nome);
    if (valore) intestazioni.set(nome, valore);
  }
  return accesso.auth.handler(
    new Request(indirizzo, { method: "POST", headers: intestazioni, body: JSON.stringify(corpo) }),
  );
}

const diUnCliente = (accesso: Accesso, recapito: Recapito) =>
  eDiUnCliente(accesso.db, recapito.tipo === "email" ? { email: recapito.email } : { cellulare: recapito.cellulare });

// Stessa risposta per indirizzi conosciuti e sconosciuti: così la pagina non dice chi è iscritto.
export async function chiediCodice(accesso: Accesso, richiesta: Request, scritto: string): Promise<EsitoChiedi> {
  const recapito = leggiRecapito(scritto);
  if (!recapito) return { esito: "non-valido" };
  // I codici scaduti non restano nel database (l'SMS è salvato com'è: «Accesso», «Codice»).
  await accesso.db.delete(verifica).where(lt(verifica.scadeIl, new Date()));

  if (await diUnCliente(accesso, recapito)) {
    const risposta =
      recapito.tipo === "email"
        ? await allaLibreria(accesso, richiesta, "/email-otp/send-verification-otp", { email: recapito.email, type: "sign-in" })
        : await allaLibreria(accesso, richiesta, "/phone-number/send-otp", { phoneNumber: recapito.cellulare });
    if (!risposta.ok) throw new Error(`Invio del codice non riuscito (${String(risposta.status)})`);
  }
  return { esito: "inviato", tipo: recapito.tipo, verso: mostraRecapito(recapito) };
}

const identificativo = (recapito: Recapito) =>
  recapito.tipo === "email" ? `sign-in-otp-${recapito.email}` : `phone-number-otp-${recapito.cellulare}`;

// Quanti tentativi restano al codice in corso: la libreria li scrive dopo i due punti del valore («…:2»).
// Formato della libreria, non nostro: lo tengono d'occhio le prove a ogni aggiornamento.
// Senza un codice in corso non c'è un conto: null.
async function tentativiRimasti(accesso: Accesso, recapito: Recapito) {
  const contesto = await accesso.auth.$context;
  const riga = await contesto.internalAdapter.findVerificationValue(identificativo(recapito));
  if (!riga) return null;
  const usati = Number(riga.value.slice(riga.value.lastIndexOf(":") + 1));
  return Number.isInteger(usati) ? Math.max(TENTATIVI_PER_CODICE - usati, 0) : 0;
}

export async function entra(
  accesso: Accesso,
  richiesta: Request,
  scritto: string,
  codice: string,
): Promise<EsitoEntra> {
  const recapito = leggiRecapito(scritto);
  const cifre = codice.replace(/\s/g, "");
  if (!recapito || !/^\d{6}$/.test(cifre)) return { esito: "non-valido" };
  // Un indirizzo che non è di un cliente non ha codici: come un codice sbagliato. Il conto dei tentativi
  // anche sugli indirizzi sconosciuti arriva con i limiti (1.4b, scelta dell'agente E).
  if (!(await diUnCliente(accesso, recapito))) return { esito: "sbagliato", restano: null };

  const risposta =
    recapito.tipo === "email"
      ? await allaLibreria(accesso, richiesta, "/sign-in/email-otp", { email: recapito.email, otp: cifre })
      : await allaLibreria(accesso, richiesta, "/phone-number/verify", { phoneNumber: recapito.cellulare, code: cifre });

  if (risposta.ok) {
    const intestazioni = new Headers();
    for (const cookie of risposta.headers.getSetCookie()) intestazioni.append("set-cookie", cookie);
    return { esito: "entrato", intestazioni };
  }
  const { code } = (await risposta.json().catch(() => ({}))) as { code?: string };
  switch (code) {
    case "OTP_EXPIRED":
      return { esito: "scaduto" };
    case "TOO_MANY_ATTEMPTS":
      return { esito: "esaurito" };
    case "INVALID_OTP":
    case "OTP_NOT_FOUND": {
      const restano = await tentativiRimasti(accesso, recapito);
      return restano === 0 ? { esito: "esaurito" } : { esito: "sbagliato", restano };
    }
    default:
      throw new Error(`Entrata con il codice non riuscita (${String(risposta.status)} ${code ?? "senza codice"})`);
  }
}

export async function esci(accesso: Accesso, richiesta: Request) {
  const risposta = await allaLibreria(accesso, richiesta, "/sign-out", {});
  const intestazioni = new Headers();
  for (const cookie of risposta.headers.getSetCookie()) intestazioni.append("set-cookie", cookie);
  return intestazioni;
}
