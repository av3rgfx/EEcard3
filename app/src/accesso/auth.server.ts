import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac } from "node:crypto";
import { findInvalidTrustedProxies, getIPFromHeader } from "@better-auth/core/utils/ip";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { passkey as pluginPasskey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { account, credenziale, limiteRichieste, passkey, sessione, verifica } from "../db/schema.ts";
import { invia } from "../messaggi.server.ts";
import { consumaInvito, invitoValido } from "./inviti.server.ts";
import { FRENO_INVITI, FRENO_RICHIESTE, FRENO_TENTATIVI, inviaAvvisoPerSms } from "./limiti.server.ts";
import { segreto } from "./segreto.server.ts";
import { avvisoDiAccesso, daCosa, giornoBreve } from "./testi.server.ts";
import { eSegnaposto } from "./recapiti.ts";

// Better Auth 1.7.29 (ARCHITECTURE.md, «Accesso»; esiti del pezzo 0). Le regole nostre stanno sopra la libreria:
// gli account nascono solo al banco, i codici partono solo verso recapiti verificati di un cliente, l'account di
// lavoro non entra mai con un codice. Le pagine chiamano la libreria attraverso src/accesso/entrata.server.ts:
// nessun percorso della libreria è aperto da fuori.
export const MINUTI_DEL_CODICE = 10;
export const TENTATIVI_PER_CODICE = 3;
export const GIORNI_DELLA_SESSIONE = 30;
// Account di lavoro: la sessione dura al massimo 12 ore dall'entrata; l'ora senza uso la controlla
// src/accesso/lavoro.server.ts.
export const ORE_DELLA_SESSIONE_DI_LAVORO = 12;

// Il codice parte solo se l'indirizzo è di un account da cliente, verificato al banco.
export type Cliente = { id: string; email: string; cellulare: string | null; cellulareVerificato: boolean };

export async function clienteDi(db: Database, recapito: { email: string } | { cellulare: string }): Promise<Cliente | null> {
  const condizione =
    "email" in recapito
      ? and(eq(account.email, recapito.email), eq(account.emailVerificata, true))
      : and(eq(account.cellulare, recapito.cellulare), eq(account.cellulareVerificato, true));
  const [trovato] = await db
    .select({
      id: account.id,
      tipo: account.tipo,
      email: account.email,
      cellulare: account.cellulare,
      cellulareVerificato: account.cellulareVerificato,
    })
    .from(account)
    .where(condizione)
    .limit(1);
  if (trovato?.tipo !== "cliente" || ("email" in recapito && eSegnaposto(trovato.email))) return null;
  return { id: trovato.id, email: trovato.email, cellulare: trovato.cellulare, cellulareVerificato: trovato.cellulareVerificato };
}

export const eDiUnCliente = async (db: Database, recapito: { email: string } | { cellulare: string }) =>
  (await clienteDi(db, recapito)) !== null;

// Il codice creato dalla libreria non parte da lei: lo raccoglie qui, durante la richiesta di
// src/accesso/entrata.server.ts, che lo manda dopo aver guardato i limiti (tetto degli SMS, errori del servizio).
// Fuori da quella richiesta un codice creato non parte mai.
export const codiceCreato = new AsyncLocalStorage<{ codice?: string }>();

// L'indirizzo di chi chiede arriva dal proxy in X-Forwarded-For (ARCHITECTURE.md, «Accesso»; esiti del pezzo 0).
// CONNETTO_PROXY_FIDATI elenca, separati da virgole, gli indirizzi o le reti dei proxy che lo allungano: la catena
// si legge da destra e il primo indirizzo che non è un proxy fidato è chi chiede. Scalingo si prova nella 1.6.
export function leggiProxyFidati() {
  return (process.env.CONNETTO_PROXY_FIDATI ?? "")
    .split(",")
    .map((voce) => voce.trim())
    .filter(Boolean);
}

// L'indirizzo pubblico di Connetto (CONNETTO_INDIRIZZO, per esempio https://connetto.esempio): le passkey sono legate
// al suo nome, e il browser le usa solo lì. Nell'ambiente di prova è http://localhost con la porta: le passkey non
// accettano un indirizzo numerico come 127.0.0.1. Quello vero si fissa nella 1.6.
export function leggiIndirizzo(scritto = process.env.CONNETTO_INDIRIZZO) {
  let indirizzo: URL;
  try {
    indirizzo = new URL(scritto ?? "");
  } catch {
    throw new Error("CONNETTO_INDIRIZZO non è impostata o non è un indirizzo, per esempio https://connetto.esempio");
  }
  if (!["https:", "http:"].includes(indirizzo.protocol) || indirizzo.pathname !== "/" || indirizzo.search) {
    throw new Error("CONNETTO_INDIRIZZO deve essere solo l'indirizzo del sito, senza percorso");
  }
  return indirizzo;
}

// Le passkey passano dalla libreria solo dentro le richieste di src/accesso/lavoro.server.ts, che dicono qui perché
// chiamano: «invito» (la prima passkey, o un dispositivo nuovo), «dentro» (una passkey in più, con la sessione di
// lavoro), «lavoro» (l'entrata nello spazio di lavoro). Fuori da quelle richieste nessuna passkey nasce né apre.
export type Cerimonia = {
  via: "invito" | "dentro" | "lavoro";
  invitoUsato?: string;
  accountId?: string;
  invitoNonValido?: boolean;
};
export const cerimonia = new AsyncLocalStorage<Cerimonia>();

// La verifica dell'utente (impronta, viso o PIN) la controlliamo noi, anche se la libreria la chiede già: senza, la
// passkey è solo un oggetto in mano a chiunque (ARCHITECTURE.md, «Account di lavoro»).
export function controllaVerificaDellUtente(verificato: boolean) {
  if (!verificato) throw new APIError("FORBIDDEN", { message: "Serve la verifica dell'utente" });
}

const nonPermesso = () => new APIError("FORBIDDEN", { message: "Accesso non permesso" });
// «Ferma l'accesso» (1.4d): il codice d'errore con cui la libreria risponde quando la sessione è rifiutata perché ƎE ha
// fermato l'accesso. La pagina dei clienti lo mostra solo dopo il codice giusto (DESIGN.md, messaggio 8).
export const ACCESSO_FERMO = "ACCESSO_FERMO";

// Il registro della libreria: solo la parte fissa del suo messaggio e il tipo dell'errore, con il codice di PostgreSQL
// se c'è. Mai i valori: un errore del database porterebbe con sé la query con il token della sessione, l'email, il
// codice e l'indirizzo (ARCHITECTURE.md, «Registri»).
export function registroDellaLibreria(livello: "debug" | "info" | "warn" | "error", messaggio: string, ...altro: unknown[]) {
  const fisso = messaggio.split(/[:"`]/)[0]?.trim().slice(0, 120) ?? "";
  const tipi = altro
    .filter((parte): parte is Error => parte instanceof Error)
    .map((errore) => {
      const codice = (errore.cause as { code?: unknown } | undefined)?.code;
      return typeof codice === "string" && /^[0-9A-Z]{5}$/.test(codice) ? `${errore.name} ${codice}` : errore.name;
    });
  const riga = `[Better Auth] ${fisso}${tipi.length > 0 ? ` (${tipi.join(", ")})` : ""}`;
  if (livello === "error") console.error(riga);
  else if (livello === "warn") console.warn(riga);
}

export function creaAccesso(
  db: Database,
  { proxyFidati = leggiProxyFidati(), indirizzo = leggiIndirizzo() }: { proxyFidati?: string[]; indirizzo?: URL } = {},
) {
  if (findInvalidTrustedProxies(proxyFidati).length > 0) {
    throw new Error("CONNETTO_PROXY_FIDATI: uno degli indirizzi dei proxy non è un indirizzo né una rete");
  }
  // Il freno per connessione vale solo se l'indirizzo di chi chiede si legge davvero: altrimenti la libreria
  // metterebbe tutti in un solo conto, e chi lo riempie fermerebbe tutti. Restano i limiti per persona.
  const freno = (regola: { window: number; max: number }) => (richiesta: Request) =>
    getIPFromHeader(richiesta.headers.get("x-forwarded-for") ?? "", { trustedProxies: proxyFidati }) ? regola : false;
  const segretoDelleImpronte = segreto();

  const auth = betterAuth({
    appName: "Connetto",
    secret: segreto(),
    telemetry: { enabled: false },
    logger: { log: registroDellaLibreria },
    // Gli errori che non sono della libreria escono dal suo gestore invece di finire nel registro con i valori: li
    // prende src/accesso/entrata.server.ts (chiamaLaLibreria).
    onAPIError: { throw: true },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { account, sessione, credenziale, verifica, limiteRichieste, passkey },
    }),
    user: {
      modelName: "account",
      fields: {
        name: "nome",
        emailVerified: "emailVerificata",
        image: "immagine",
        createdAt: "creatoIl",
        updatedAt: "aggiornatoIl",
      },
      additionalFields: {
        tipo: { type: "string", required: true, input: false },
        personaId: { type: "string", required: false, input: false },
        accountDiLavoroId: { type: "string", required: false, input: false },
      },
    },
    session: {
      modelName: "sessione",
      fields: {
        userId: "accountId",
        expiresAt: "scadeIl",
        ipAddress: "indirizzoIp",
        userAgent: "programma",
        createdAt: "creataIl",
        updatedAt: "aggiornataIl",
      },
      // Clienti: 30 giorni fissi dall'accesso, senza allungarsi e senza uscita per inattività.
      expiresIn: GIORNI_DELLA_SESSIONE * 24 * 60 * 60,
      disableSessionRefresh: true,
    },
    account: {
      modelName: "credenziale",
      fields: {
        accountId: "idPresso",
        providerId: "fornitore",
        userId: "accountId",
        accessToken: "tokenAccesso",
        refreshToken: "tokenRinnovo",
        idToken: "tokenIdentita",
        accessTokenExpiresAt: "tokenAccessoScadeIl",
        refreshTokenExpiresAt: "tokenRinnovoScadeIl",
        scope: "ambito",
        createdAt: "creataIl",
        updatedAt: "aggiornataIl",
      },
    },
    verification: {
      modelName: "verifica",
      fields: {
        identifier: "identificativo",
        value: "valore",
        expiresAt: "scadeIl",
        createdAt: "creataIl",
        updatedAt: "aggiornataIl",
      },
    },
    emailAndPassword: { enabled: false },
    advanced: {
      cookiePrefix: "connetto",
      database: { generateId: "uuid" },
      ipAddress: { trustedProxies: proxyFidati },
    },
    // I limiti della libreria, salvati nel database: il freno per connessione sui percorsi che le pagine usano.
    // I limiti per persona sono nostri (src/accesso/limiti.server.ts).
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "limiteRichieste",
      fields: { key: "chiave", count: "quante", lastRequest: "ultima" },
      customRules: {
        "/email-otp/send-verification-otp": freno(FRENO_RICHIESTE),
        "/phone-number/send-otp": freno(FRENO_RICHIESTE),
        "/sign-in/email-otp": freno(FRENO_TENTATIVI),
        "/phone-number/verify": freno(FRENO_TENTATIVI),
        "/sign-out": freno({ window: 60, max: 60 }),
        "/passkey/generate-register-options": freno(FRENO_INVITI),
        "/passkey/verify-registration": freno(FRENO_TENTATIVI),
        "/passkey/generate-authenticate-options": freno(FRENO_TENTATIVI),
        "/passkey/verify-authentication": freno(FRENO_TENTATIVI),
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Il punto unico dove si rifiuta una sessione: con l'accesso fermato da ƎE non entra nessuno, da nessuna
          // strada (codice, passkey); l'account di lavoro entra solo con la passkey, e la sua sessione dura al
          // massimo 12 ore. Se «Ferma» arriva proprio adesso, lo ferma il database (migrazione 0005).
          async before(nuova, ctx) {
            const [chi] = await db
              .select({ tipo: account.tipo, fermatoIl: account.fermatoIl })
              .from(account)
              .where(eq(account.id, nuova.userId));
            if (!chi) throw nonPermesso();
            if (chi.fermatoIl) throw new APIError("FORBIDDEN", { message: "Accesso fermo", code: ACCESSO_FERMO });
            if (chi.tipo !== "lavoro") return;
            if (!ctx?.path.startsWith("/passkey/")) throw nonPermesso();
            return { data: { expiresAt: new Date(Date.now() + ORE_DELLA_SESSIONE_DI_LAVORO * 60 * 60 * 1000) } };
          },
          // Dopo ogni accesso di un cliente: l'ora dell'ultimo accesso, per la carta «Accesso» dell'operatore (pezzo 2),
          // e l'avviso, all'email se c'è, altrimenti per SMS. Un avviso che non parte non annulla l'accesso; nel
          // registro solo il tipo dell'errore.
          async after(nuova) {
            const [chi] = await db
              .update(account)
              .set({ ultimoAccesso: new Date(nuova.createdAt) })
              .where(and(eq(account.id, nuova.userId), eq(account.tipo, "cliente")))
              .returning({ email: account.email, cellulare: account.cellulare });
            if (!chi) return;
            const testo = avvisoDiAccesso(new Date(nuova.createdAt), nuova.userAgent ?? "");
            try {
              if (!eSegnaposto(chi.email)) {
                await invia({ canale: "email", a: chi.email, tipo: "avviso-accesso", oggetto: testo.oggetto, testo: testo.email });
              } else if (chi.cellulare) {
                await inviaAvvisoPerSms(db, { canale: "sms", a: chi.cellulare, tipo: "avviso-accesso", testo: testo.sms });
              }
            } catch (errore) {
              console.error(`Avviso di accesso non partito: ${errore instanceof Error ? errore.name : "errore"}`);
            }
          },
        },
      },
    },
    plugins: [
      pluginPasskey({
        rpID: indirizzo.hostname,
        rpName: "Connetto",
        origin: indirizzo.origin,
        authenticatorSelection: { userVerification: "required", residentKey: "required" },
        advanced: { webAuthnChallengeCookie: "passkey_sfida" },
        schema: {
          passkey: {
            modelName: "passkey",
            fields: {
              name: "nome",
              publicKey: "chiavePubblica",
              userId: "accountId",
              credentialID: "idCredenziale",
              counter: "contatore",
              deviceType: "tipoDispositivo",
              backedUp: "salvataAltrove",
              transports: "trasporti",
              createdAt: "creataIl",
            },
          },
        },
        registration: {
          // Senza sessione, la passkey nasce solo da un invito valido: l'account è quello dell'invito, mai un altro.
          requireSession: false,
          async resolveUser({ context }) {
            const invito = cerimonia.getStore()?.via === "invito" && context ? await invitoValido(db, context) : null;
            if (!invito) throw new APIError("BAD_REQUEST", { message: "Invito non valido" });
            return { id: invito.accountId, name: invito.email, displayName: `${invito.nome} ${invito.cognome}` };
          },
          async afterVerification({ ctx, verification, user, context }) {
            const stato = cerimonia.getStore();
            controllaVerificaDellUtente(verification.registrationInfo?.userVerified === true);
            const [chi] = await db.select({ tipo: account.tipo }).from(account).where(eq(account.id, user.id));
            if (!stato || stato.via === "lavoro" || chi?.tipo !== "lavoro") throw nonPermesso();
            if (stato.via === "invito") {
              // L'invito si consuma qui, dopo le verifiche della libreria e prima di salvare la passkey.
              const usato = context ? await consumaInvito(db, context, user.id) : null;
              if (!usato) {
                stato.invitoNonValido = true;
                throw new APIError("BAD_REQUEST", { message: "Invito non valido" });
              }
              stato.invitoUsato = usato;
            } else if (context) {
              throw nonPermesso();
            }
            stato.accountId = user.id;
            const programma = ctx.request?.headers.get("user-agent") ?? "";
            return { name: `${daCosa(programma)}, ${giornoBreve(new Date())}` };
          },
        },
        authentication: {
          async afterVerification({ verification, clientData }) {
            controllaVerificaDellUtente(verification.authenticationInfo.userVerified);
            // Lo spazio di lavoro si apre solo con la passkey di un account di lavoro.
            const [chi] = await db
              .select({ tipo: account.tipo })
              .from(passkey)
              .innerJoin(account, eq(account.id, passkey.accountId))
              .where(eq(passkey.idCredenziale, clientData.id));
            if (cerimonia.getStore()?.via !== "lavoro" || chi?.tipo !== "lavoro") throw nonPermesso();
          },
        },
      }),
      emailOTP({
        otpLength: 6,
        expiresIn: MINUTI_DEL_CODICE * 60,
        allowedAttempts: TENTATIVI_PER_CODICE,
        storeOTP: "hashed",
        disableSignUp: true,
        async sendVerificationOTP({ email, otp, type }) {
          const raccolto = codiceCreato.getStore();
          if (raccolto && type === "sign-in" && (await eDiUnCliente(db, { email }))) raccolto.codice = otp;
        },
      }),
      phoneNumber({
        otpLength: 6,
        expiresIn: MINUTI_DEL_CODICE * 60,
        allowedAttempts: TENTATIVI_PER_CODICE,
        phoneNumberValidator: (numero) => /^\+[1-9]\d{7,14}$/.test(numero),
        async sendOTP({ phoneNumber: cellulare, code }) {
          const raccolto = codiceCreato.getStore();
          if (raccolto && (await eDiUnCliente(db, { cellulare }))) raccolto.codice = code;
        },
        schema: { user: { fields: { phoneNumber: "cellulare", phoneNumberVerified: "cellulareVerificato" } } },
      }),
    ],
  });
  // L'impronta di un indirizzo scritto che non è di un cliente: per contarne i limiti senza salvarlo in chiaro.
  const impronta = (recapito: string) => createHmac("sha256", segretoDelleImpronte).update(`limite:${recapito}`).digest("base64url");
  return { auth, db, impronta };
}

export type Accesso = ReturnType<typeof creaAccesso>;
