import { AsyncLocalStorage } from "node:async_hooks";
import { createHmac } from "node:crypto";
import { findInvalidTrustedProxies, getIPFromHeader } from "@better-auth/core/utils/ip";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { account, credenziale, limiteRichieste, sessione, verifica } from "../db/schema.ts";
import { invia } from "../messaggi.server.ts";
import { FRENO_RICHIESTE, FRENO_TENTATIVI, inviaAvvisoPerSms } from "./limiti.server.ts";
import { avvisoDiAccesso } from "./testi.server.ts";
import { eSegnaposto } from "./recapiti.ts";

// Better Auth 1.7.29 (ARCHITECTURE.md, «Accesso»; esiti del pezzo 0). Le regole nostre stanno sopra la libreria:
// gli account nascono solo al banco, i codici partono solo verso recapiti verificati di un cliente, l'account di
// lavoro non entra mai con un codice. Le pagine chiamano la libreria attraverso src/accesso/entrata.server.ts:
// nessun percorso della libreria è aperto da fuori.
export const MINUTI_DEL_CODICE = 10;
export const TENTATIVI_PER_CODICE = 3;
export const GIORNI_DELLA_SESSIONE = 30;

function segreto() {
  const valore = process.env.BETTER_AUTH_SECRET;
  if (!valore || valore.length < 32) {
    throw new Error("BETTER_AUTH_SECRET non è impostata o è più corta di 32 caratteri");
  }
  return valore;
}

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

export function creaAccesso(db: Database, { proxyFidati = leggiProxyFidati() }: { proxyFidati?: string[] } = {}) {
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
    database: drizzleAdapter(db, { provider: "pg", schema: { account, sessione, credenziale, verifica, limiteRichieste } }),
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
      },
    },
    databaseHooks: {
      session: {
        create: {
          // Il punto unico dove si rifiuta una sessione: l'account di lavoro entra solo con la passkey (1.4c).
          // Qui arriverà anche «Ferma l'accesso» (1.4d).
          async before(nuova, ctx) {
            const [chi] = await db.select({ tipo: account.tipo }).from(account).where(eq(account.id, nuova.userId));
            if (!chi) throw new APIError("FORBIDDEN", { message: "Accesso non permesso" });
            if (chi.tipo === "lavoro" && !ctx?.path.startsWith("/passkey/")) {
              throw new APIError("FORBIDDEN", { message: "Accesso non permesso" });
            }
          },
          // Avviso al cliente dopo ogni accesso: all'email se c'è, altrimenti per SMS. Un avviso che non parte
          // non annulla l'accesso; nel registro solo il tipo dell'errore.
          async after(nuova) {
            const [chi] = await db
              .select({ tipo: account.tipo, email: account.email, cellulare: account.cellulare })
              .from(account)
              .where(eq(account.id, nuova.userId));
            if (chi?.tipo !== "cliente") return;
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
