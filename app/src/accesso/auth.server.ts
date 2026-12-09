import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { emailOTP, phoneNumber } from "better-auth/plugins";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { account, credenziale, sessione, verifica } from "../db/schema.ts";
import { invia } from "../messaggi.server.ts";
import { avvisoDiAccesso, testoDelCodice } from "./testi.server.ts";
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
export async function eDiUnCliente(db: Database, recapito: { email: string } | { cellulare: string }) {
  const condizione =
    "email" in recapito
      ? and(eq(account.email, recapito.email), eq(account.emailVerificata, true))
      : and(eq(account.cellulare, recapito.cellulare), eq(account.cellulareVerificato, true));
  const [trovato] = await db
    .select({ tipo: account.tipo, email: account.email })
    .from(account)
    .where(condizione)
    .limit(1);
  return trovato?.tipo === "cliente" && !("email" in recapito && eSegnaposto(trovato.email));
}

export function creaAccesso(db: Database) {
  const auth = betterAuth({
    appName: "Connetto",
    secret: segreto(),
    telemetry: { enabled: false },
    database: drizzleAdapter(db, { provider: "pg", schema: { account, sessione, credenziale, verifica } }),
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
    },
    // I limiti della libreria si accendono nella sessione 1.4b, salvati nel database e con trustedProxies: senza,
    // metterebbero tutte le richieste in un solo contatore (esiti del pezzo 0).
    rateLimit: { enabled: false },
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
                await invia({ canale: "sms", a: chi.cellulare, tipo: "avviso-accesso", testo: testo.sms });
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
          if (type !== "sign-in" || !(await eDiUnCliente(db, { email }))) return;
          const testo = testoDelCodice(otp);
          await invia({ canale: "email", a: email, tipo: "codice", oggetto: testo.oggetto, testo: testo.email });
        },
      }),
      phoneNumber({
        otpLength: 6,
        expiresIn: MINUTI_DEL_CODICE * 60,
        allowedAttempts: TENTATIVI_PER_CODICE,
        phoneNumberValidator: (numero) => /^\+[1-9]\d{7,14}$/.test(numero),
        async sendOTP({ phoneNumber: cellulare, code }) {
          if (!(await eDiUnCliente(db, { cellulare }))) return;
          await invia({ canale: "sms", a: cellulare, tipo: "codice", testo: testoDelCodice(code).sms });
        },
        schema: { user: { fields: { phoneNumber: "cellulare", phoneNumberVerified: "cellulareVerificato" } } },
      }),
    ],
  });
  return { auth, db };
}

export type Accesso = ReturnType<typeof creaAccesso>;
