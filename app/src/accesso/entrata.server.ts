import { eq, lt } from "drizzle-orm";
import { account, fatto as quaderno, sessione, verifica } from "../db/schema.ts";
import { invia } from "../messaggi.server.ts";
import {
  ACCESSO_FERMO,
  clienteDi,
  codiceCreato,
  MINUTI_DEL_CODICE,
  registroDellaLibreria,
  TENTATIVI_PER_CODICE,
  type Accesso,
  type Cliente,
} from "./auth.server.ts";
import {
  azzera,
  type Canale,
  type Chi,
  codiceInCorso,
  dimenticaIndirizziSenzaErrori,
  ERRORI_PRIMA_DEL_FERMO,
  ERRORI_PRIMA_DELLA_PAUSA,
  inviaAvvisoPerSms,
  prenotaUnCodice,
  prenotaUnSms,
  prenotaUnTentativo,
  restituisciUnCodice,
  restituisciUnSms,
  restituisciUnTentativo,
  seEraLUltimoSms,
  smsFinitiOggi,
} from "./limiti.server.ts";
import { eSegnaposto, leggiRecapito, mostraRecapito, type Recapito } from "./recapiti.ts";
import { avvisoDiFermo, testoDelCodice } from "./testi.server.ts";

// L'entrata dei clienti con il codice (ARCHITECTURE.md, «Accesso»; DESIGN.md, «Accesso, tessera e situazioni
// comuni» e «Codice sbagliato»). Le pagine chiamano solo queste funzioni; qui si chiama la libreria come farebbe il
// browser, con una richiesta interna al suo gestore, così valgono anche i suoi controlli e il suo freno per
// connessione. I limiti per persona sono in src/accesso/limiti.server.ts e valgono uguali per gli indirizzi che non
// sono di un cliente (scelta dell'agente E): le risposte non dicono chi è iscritto.
export type EsitoChiedi =
  | { esito: "inviato"; tipo: Recapito["tipo"]; verso: string; smsFiniti: boolean }
  | { esito: "non-valido" }
  | { esito: "fermo" }
  | { esito: "troppi-oggi" }
  | { esito: "troppi-codici"; alle: Date }
  | { esito: "connessione"; alle: Date }
  | { esito: "non-partito" };

export type EsitoEntra =
  | { esito: "entrato"; intestazioni: Headers }
  | { esito: "sbagliato"; restano: number | null; poi?: "pausa" | "fermo" }
  | { esito: "esaurito" }
  | { esito: "scaduto" }
  | { esito: "non-valido" }
  | { esito: "pausa"; alle: Date }
  | { esito: "fermo" }
  // «Ferma l'accesso» (1.4d): solo dopo il codice giusto, con il giorno ma senza il motivo (DESIGN.md, messaggio 8).
  | { esito: "fermato"; il: Date }
  | { esito: "connessione"; alle: Date };

// L'indirizzo di chi chiede passa alla libreria per il freno per connessione (src/accesso/auth.server.ts).
const INTESTAZIONI_DA_PASSARE = ["user-agent", "cookie", "x-forwarded-for"];

// Il codice con cui il database rifiuta una sessione per un accesso fermo (migrazione 0005).
const SESSIONE_RIFIUTATA = "EEF01";

function codiceDelDatabase(errore: unknown): string | null {
  for (let parte = errore, giri = 0; parte instanceof Error && giri < 5; parte = parte.cause, giri += 1) {
    const codice = (parte as { code?: unknown }).code;
    if (typeof codice === "string" && /^[0-9A-Z]{5}$/.test(codice)) return codice;
  }
  return null;
}

// Gli errori che non sono della libreria (il database, un guasto) escono dal suo gestore (onAPIError.throw in
// src/accesso/auth.server.ts) e si fermano qui: altrimenti un suo pezzo li scriverebbe nel registro con la query e i
// valori, compreso il token della sessione. Nel registro restano solo il tipo dell'errore e il codice di PostgreSQL.
async function chiamaLaLibreria(accesso: Accesso, richiesta: Request): Promise<Response> {
  try {
    return await accesso.auth.handler(richiesta);
  } catch (errore) {
    // «Ferma l'accesso» è arrivato mentre la sessione nasceva: è la stessa risposta del controllo prima.
    if (codiceDelDatabase(errore) === SESSIONE_RIFIUTATA) {
      return Response.json({ code: ACCESSO_FERMO, message: "Accesso fermo" }, { status: 403 });
    }
    registroDellaLibreria("error", "Errore dentro la libreria", errore);
    return new Response(null, { status: 500 });
  }
}

// Con «metodo» GET il corpo va nell'indirizzo; con «cookie» passano solo i cookie dati (le passkey: src/accesso/lavoro.server.ts).
export async function allaLibreria(
  accesso: Accesso,
  richiesta: Request,
  percorso: string,
  corpo: Record<string, unknown>,
  { metodo = "POST", cookie }: { metodo?: "GET" | "POST"; cookie?: string } = {},
) {
  const indirizzo = new URL(`/api/auth${percorso}`, richiesta.url);
  const intestazioni = new Headers({ origin: indirizzo.origin });
  for (const nome of INTESTAZIONI_DA_PASSARE) {
    const valore = richiesta.headers.get(nome);
    if (valore) intestazioni.set(nome, valore);
  }
  if (cookie !== undefined) intestazioni.set("cookie", cookie);
  if (metodo === "GET") {
    for (const [nome, valore] of Object.entries(corpo)) indirizzo.searchParams.set(nome, String(valore));
    return chiamaLaLibreria(accesso, new Request(indirizzo, { method: "GET", headers: intestazioni }));
  }
  intestazioni.set("content-type", "application/json");
  return chiamaLaLibreria(accesso, new Request(indirizzo, { method: "POST", headers: intestazioni, body: JSON.stringify(corpo) }));
}

// Fino a quando aspettare dopo il freno per connessione: lo dice la libreria, in secondi.
export const dopoIlFreno = (risposta: Response) =>
  new Date(Date.now() + Math.max(Number(risposta.headers.get("x-retry-after")) || 60, 1) * 1000);

const scrittoCome = (recapito: Recapito) => (recapito.tipo === "email" ? recapito.email : recapito.cellulare);

function contoDi(accesso: Accesso, cliente: Cliente | null, recapito: Recapito): Chi {
  return cliente ? { accountId: cliente.id } : { impronta: accesso.impronta(scrittoCome(recapito)) };
}

// Come la libreria chiama i codici in corso di un indirizzo (tabella «verifica»).
export const IDENTIFICATIVO = {
  email: (email: string) => `sign-in-otp-${email}`,
  sms: (cellulare: string) => `phone-number-otp-${cellulare}`,
};

const percorsoPerChiedere = (canale: Canale, a: string) =>
  canale === "email"
    ? (["/email-otp/send-verification-otp", { email: a, type: "sign-in" }] as const)
    : (["/phone-number/send-otp", { phoneNumber: a }] as const);

type Invio = { esito: "inviato"; canale: Canale; smsFiniti: boolean } | { esito: "connessione"; alle: Date } | { esito: "non-partito" };

// Dove parte il codice: dove è stato scritto; per SMS solo se c'è posto nel tetto del giorno, altrimenti all'email
// del cliente, se l'ha lasciata. Per un indirizzo che non è di un cliente la libreria non crea niente da mandare.
async function mandaIlCodice(accesso: Accesso, richiesta: Request, recapito: Recapito, cliente: Cliente | null): Promise<Invio> {
  const { db } = accesso;
  let canale: Canale = recapito.tipo === "email" ? "email" : "sms";
  let numeroSms: number | null = null;
  let smsFiniti = false;
  if (canale === "sms") {
    if (cliente) {
      numeroSms = await prenotaUnSms(db);
      smsFiniti = numeroSms === null;
    } else {
      smsFiniti = await smsFinitiOggi(db);
    }
    if (smsFiniti) canale = "email";
  }
  let a: string | null;
  if (!cliente) a = smsFiniti ? null : scrittoCome(recapito);
  else if (canale === "sms") a = cliente.cellulare;
  else a = eSegnaposto(cliente.email) ? null : cliente.email;
  if (!a) return { esito: "inviato", canale, smsFiniti };

  const raccolto: { codice?: string } = {};
  const [percorso, corpo] = percorsoPerChiedere(canale, a);
  try {
    const chiedi = () => codiceCreato.run(raccolto, () => allaLibreria(accesso, richiesta, percorso, corpo));
    let risposta = await chiedi();
    // Più richieste della stessa persona nello stesso istante si contendono la riga del codice, e la libreria a volte ne
    // perde una (errore 500, o «fatto» senza codice; circa una volta su dieci con 10 insieme): si richiede, al massimo due volte.
    for (let giro = 0; giro < 2 && (risposta.status === 500 || (risposta.ok && cliente && !raccolto.codice)); giro += 1) risposta = await chiedi();
    if (risposta.status === 429) {
      if (numeroSms !== null) await restituisciUnSms(db);
      return { esito: "connessione", alle: dopoIlFreno(risposta) };
    }
    if (!risposta.ok) throw new Error(`Richiesta del codice non riuscita (${String(risposta.status)})`);
  } catch (errore) {
    if (numeroSms !== null) await restituisciUnSms(db);
    throw errore;
  }

  if (!cliente) {
    // La libreria ha creato un codice per un numero sconosciuto: non parte, e non resta.
    if (canale === "sms") await db.delete(verifica).where(eq(verifica.identificativo, IDENTIFICATIVO.sms(a)));
    return { esito: "inviato", canale, smsFiniti };
  }
  try {
    if (!raccolto.codice) throw new Error("La libreria non ha creato il codice");
    const testo = testoDelCodice(raccolto.codice);
    await (canale === "email"
      ? invia({ canale, a, tipo: "codice", oggetto: testo.oggetto, testo: testo.email })
      : invia({ canale, a, tipo: "codice", testo: testo.sms }));
  } catch (errore) {
    if (numeroSms !== null) await restituisciUnSms(db);
    console.error(`Codice non partito: ${errore instanceof Error ? errore.name : "errore"}`);
    return { esito: "non-partito" };
  }
  await seEraLUltimoSms(numeroSms);
  // Ogni codice nuovo sostituisce quello prima, anche se era partito per l'altra strada.
  let altro: string | null = IDENTIFICATIVO.email(cliente.email);
  if (canale === "email") altro = cliente.cellulare ? IDENTIFICATIVO.sms(cliente.cellulare) : null;
  if (altro) await db.delete(verifica).where(eq(verifica.identificativo, altro));
  return { esito: "inviato", canale, smsFiniti };
}

export async function chiediCodice(accesso: Accesso, richiesta: Request, scritto: string): Promise<EsitoChiedi> {
  const recapito = leggiRecapito(scritto);
  if (!recapito) return { esito: "non-valido" };
  const { db } = accesso;
  // I codici scaduti non restano nel database (l'SMS è salvato com'è: «Accesso», «Codice»).
  await db.delete(verifica).where(lt(verifica.scadeIl, new Date()));
  await dimenticaIndirizziSenzaErrori(db);

  const cliente = await clienteDi(db, recapito.tipo === "email" ? { email: recapito.email } : { cellulare: recapito.cellulare });
  const chi = contoDi(accesso, cliente, recapito);
  const prenotato = await prenotaUnCodice(db, chi);
  if (prenotato.esito !== "si") return prenotato;

  const invio = await mandaIlCodice(accesso, richiesta, recapito, cliente);
  if (invio.esito !== "inviato") {
    await restituisciUnCodice(db, chi, prenotato.il);
    return invio;
  }
  await codiceInCorso(db, chi, invio.canale, MINUTI_DEL_CODICE);
  return { esito: "inviato", tipo: recapito.tipo, verso: mostraRecapito(recapito), smsFiniti: invio.smsFiniti };
}

// Il percorso della libreria per confrontare il codice in corso: per il cliente quello della strada da cui è partito
// il codice (anche l'email, se gli SMS erano finiti), per gli altri quello dell'indirizzo scritto.
function percorsoPerEntrare(cliente: Cliente | null, recapito: Recapito, canale: Canale | null, codice: string) {
  if (!cliente) {
    return recapito.tipo === "email"
      ? (["/sign-in/email-otp", { email: recapito.email, otp: codice }] as const)
      : (["/phone-number/verify", { phoneNumber: recapito.cellulare, code: codice }] as const);
  }
  if (canale === "email") return ["/sign-in/email-otp", { email: cliente.email, otp: codice }] as const;
  if (canale === "sms" && cliente.cellulare) {
    return ["/phone-number/verify", { phoneNumber: cliente.cellulare, code: codice }] as const;
  }
  return null;
}

async function avvisaDelFermo(accesso: Accesso, cliente: Cliente) {
  const testo = avvisoDiFermo(new Date());
  try {
    if (!eSegnaposto(cliente.email)) {
      await invia({ canale: "email", a: cliente.email, tipo: "accesso-fermo", oggetto: testo.oggetto, testo: testo.email });
    } else if (cliente.cellulare) {
      await inviaAvvisoPerSms(accesso.db, { canale: "sms", a: cliente.cellulare, tipo: "accesso-fermo", testo: testo.sms });
    }
  } catch (errore) {
    console.error(`Avviso dell'entrata ferma non partito: ${errore instanceof Error ? errore.name : "errore"}`);
  }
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
  const { db } = accesso;
  const cliente = await clienteDi(db, recapito.tipo === "email" ? { email: recapito.email } : { cellulare: recapito.cellulare });
  const chi = contoDi(accesso, cliente, recapito);

  const tentativo = await prenotaUnTentativo(db, chi, TENTATIVI_PER_CODICE);
  switch (tentativo.esito) {
    case "fermo":
    case "scaduto":
    case "esaurito":
      return { esito: tentativo.esito };
    case "pausa":
      return tentativo;
    case "nessun-codice":
      return { esito: "sbagliato", restano: null };
    case "si":
      break;
  }

  // Si chiede alla libreria anche per chi non è cliente: stesso freno per connessione, e non entra mai nessuno.
  const strada = percorsoPerEntrare(cliente, recapito, tentativo.canale, cifre);
  const risposta = strada ? await allaLibreria(accesso, richiesta, strada[0], strada[1]) : null;
  if (risposta?.status === 429) {
    await restituisciUnTentativo(db, chi);
    return { esito: "connessione", alle: dopoIlFreno(risposta) };
  }
  if (risposta?.ok) {
    await azzera(db, chi);
    const intestazioni = new Headers();
    for (const cookie of risposta.headers.getSetCookie()) intestazioni.append("set-cookie", cookie);
    return { esito: "entrato", intestazioni };
  }
  if (risposta && risposta.status >= 500) {
    throw new Error(`Entrata con il codice non riuscita (${String(risposta.status)})`);
  }
  const { code } = (risposta ? await risposta.json().catch(() => ({})) : {}) as { code?: string };
  // Il codice era giusto, ma ƎE ha fermato l'accesso: nessuna sessione (src/accesso/auth.server.ts). Non è un errore di
  // chi prova a indovinare, quindi il conto riparte.
  if (code === ACCESSO_FERMO && cliente) {
    await azzera(db, chi);
    const [fermato] = await db.select({ il: account.fermatoIl }).from(account).where(eq(account.id, cliente.id));
    return { esito: "fermato", il: fermato?.il ?? new Date() };
  }

  // Sbagliato: il conto dice il primo limite che scatta e cosa succede dopo (DESIGN.md, messaggio 1).
  const { errori, tentativi, pausaFinoAl } = tentativo;
  if (errori >= ERRORI_PRIMA_DEL_FERMO) {
    if (cliente) await avvisaDelFermo(accesso, cliente);
    return { esito: "fermo" };
  }
  if (errori === ERRORI_PRIMA_DELLA_PAUSA && pausaFinoAl) return { esito: "pausa", alle: pausaFinoAl };
  if (code === "OTP_EXPIRED") return { esito: "scaduto" };
  const restano = TENTATIVI_PER_CODICE - tentativi;
  if (restano <= 0 || code === "TOO_MANY_ATTEMPTS") return { esito: "esaurito" };
  if (errori === ERRORI_PRIMA_DELLA_PAUSA - 1) return { esito: "sbagliato", restano, poi: "pausa" };
  if (errori === ERRORI_PRIMA_DEL_FERMO - 1) return { esito: "sbagliato", restano, poi: "fermo" };
  return { esito: "sbagliato", restano };
}

// Se la libreria non chiude la sessione (il suo freno per connessione, 60 uscite al minuto) non si dice «si è chiuso».
export async function esci(accesso: Accesso, richiesta: Request) {
  const risposta = await allaLibreria(accesso, richiesta, "/sign-out", {});
  if (!risposta.ok) throw new Response(null, { status: 503 });
  return cookieDi(risposta);
}
function cookieDi(risposta: Response) {
  const intestazioni = new Headers();
  for (const cookie of risposta.headers.getSetCookie()) intestazioni.append("set-cookie", cookie);
  return intestazioni;
}

// «Esci da tutti i dispositivi» (sessione 4d): chiude tutte le sessioni dell'account, e solo le sue. «chi» viene dalla
// sessione, mai dal modulo. Prima la riga dell'account: un'entrata a metà (il database le fa leggere quella riga, migrazione
// 0005) finisce prima e si chiude anche lei. Il fatto resta nel quaderno solo se si è chiuso qualcosa, così due invii
// insieme ne scrivono uno. Alla fine la libreria cancella il cookie di questo dispositivo, come in «Esci».
export async function esciDaTutti(accesso: Accesso, richiesta: Request, chi: { accountId: string; personaId: string }) {
  await accesso.db.transaction(async (tx) => {
    await tx.select({ id: account.id }).from(account).where(eq(account.id, chi.accountId)).for("no key update");
    const chiuse = await tx.delete(sessione).where(eq(sessione.accountId, chi.accountId));
    if ((chiuse.rowCount ?? 0) === 0) return;
    await tx.insert(quaderno).values({ voce: "accesso", tipo: "uscita-da-tutti", fonte: "piattaforma", personaId: chi.personaId });
  });
  return cookieDi(await allaLibreria(accesso, richiesta, "/sign-out", {}));
}
