import { createHmac, randomInt } from "node:crypto";
import { and, eq, gt, isNull, lt, sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { account, accountDiLavoro, invito } from "../db/schema.ts";
import { segreto } from "./segreto.server.ts";

// L'invito per la prima passkey di un account di lavoro (ARCHITECTURE.md, «Accesso», «Account di lavoro»; DESIGN.md,
// «Accesso, tessera e situazioni comuni»): un codice di 8 caratteri da dettare, creato da chi mantiene con un comando,
// valido un'ora e una volta, legato all'account, consumato solo quando la passkey è creata (scelta dell'agente D).
// Serve anche per un dispositivo nuovo o una passkey persa: il recupero è un nuovo invito.
export const MINUTI_DELL_INVITO = 60;

// Lettere e cifre senza quelle che si confondono a voce o a occhio: niente 0 e O, 1, I e L.
const ALFABETO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const LUNGHEZZA = 8;
const INVITO = new RegExp(`^[${ALFABETO}]{${String(LUNGHEZZA)}}$`);

// Come l'operatrice lo scrive: maiuscole o minuscole, con spazi o un trattino in mezzo.
export function leggiInvito(scritto: string): string | null {
  const codice = scritto.replace(/[\s-]/g, "").toUpperCase();
  return INVITO.test(codice) ? codice : null;
}

// Come si detta: due gruppi di 4, «K7P4-9QXM».
export const mostraInvito = (codice: string) => `${codice.slice(0, 4)}-${codice.slice(4)}`;

// Nel database solo l'impronta del codice, con il segreto dell'app: chi legge il database non trova inviti da usare.
export const improntaDellInvito = (codice: string) =>
  createHmac("sha256", segreto()).update(`invito:${codice}`).digest("base64url");

const valido = and(isNull(invito.usatoIl), gt(invito.scadeIl, sql`now()`));

export type InvitoCreato = { esito: "creato"; codice: string; scadeIl: Date; nome: string } | { esito: "nessun-account" };

// Un invito nuovo per l'account di lavoro con questa email; quello di prima, se non è stato usato, non vale più.
export async function creaInvito(db: Database, email: string): Promise<InvitoCreato> {
  const [chi] = await db
    .select({ id: account.id, nome: accountDiLavoro.nome, cognome: accountDiLavoro.cognome })
    .from(account)
    .innerJoin(accountDiLavoro, eq(accountDiLavoro.id, account.accountDiLavoroId))
    .where(and(eq(account.email, email.trim().toLowerCase()), eq(account.tipo, "lavoro")));
  if (!chi) return { esito: "nessun-account" };
  const codice = Array.from({ length: LUNGHEZZA }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");
  const scadeIl = await db.transaction(async (tx) => {
    // Quello di prima scade subito: chi lo scrive legge che non vale più. Gli inviti finiti da un giorno si cancellano.
    await tx.update(invito).set({ scadeIl: sql`now()` }).where(and(eq(invito.accountId, chi.id), valido));
    await tx.delete(invito).where(lt(invito.scadeIl, sql`now() - interval '1 day'`));
    const [nuovo] = await tx
      .insert(invito)
      .values({
        accountId: chi.id,
        impronta: improntaDellInvito(codice),
        scadeIl: sql`now() + make_interval(mins => ${MINUTI_DELL_INVITO})`,
      })
      .returning({ scadeIl: invito.scadeIl });
    if (!nuovo) throw new Error("Invito non salvato");
    return nuovo.scadeIl;
  });
  return { esito: "creato", codice: mostraInvito(codice), scadeIl, nome: `${chi.nome} ${chi.cognome}` };
}

// L'invito ancora valido con questa impronta, con l'account di lavoro a cui è legato.
export async function invitoValido(db: Database, impronta: string) {
  const [trovato] = await db
    .select({
      accountId: invito.accountId,
      email: account.email,
      scadeIl: invito.scadeIl,
      nome: accountDiLavoro.nome,
      cognome: accountDiLavoro.cognome,
    })
    .from(invito)
    .innerJoin(account, eq(account.id, invito.accountId))
    .innerJoin(accountDiLavoro, eq(accountDiLavoro.id, account.accountDiLavoroId))
    .where(and(eq(invito.impronta, impronta), eq(account.tipo, "lavoro"), valido));
  return trovato ?? null;
}

export async function esisteInvito(db: Database, impronta: string) {
  const [trovato] = await db.select({ id: invito.id }).from(invito).where(eq(invito.impronta, impronta));
  return trovato !== undefined;
}

// Consumare l'invito è una sola istruzione che controlla e scrive insieme: con lo stesso invito usato due volte
// insieme, una sola passa.
export async function consumaInvito(db: Database, impronta: string, accountId: string) {
  const [usato] = await db
    .update(invito)
    .set({ usatoIl: sql`now()` })
    .where(and(eq(invito.impronta, impronta), eq(invito.accountId, accountId), valido))
    .returning({ id: invito.id });
  return usato?.id ?? null;
}

// Se la passkey alla fine non si salva, l'invito torna com'era: si consuma solo con la passkey creata.
export async function restituisciInvito(db: Database, id: string) {
  await db.update(invito).set({ usatoIl: null }).where(eq(invito.id, id));
}
