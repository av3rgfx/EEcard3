import { and, eq, isNull, sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { limiteDiAccesso, limiteRichieste, smsDelGiorno } from "../db/schema.ts";
import { invia, type Messaggio } from "../messaggi.server.ts";
import { avvisoDelTettoSms } from "./testi.server.ts";

// I limiti dell'entrata con il codice (ARCHITECTURE.md, «Accesso»: errori per persona, invii, tetto degli SMS),
// contati nel database. Ogni passo è una sola istruzione che controlla e conta insieme: con molte richieste
// contemporanee nessuna passa il limite. Le frasi sono in DESIGN.md, «Codice sbagliato», messaggi 1–7.
export const ERRORI_PRIMA_DELLA_PAUSA = 5;
export const MINUTI_DI_PAUSA = 15;
export const ERRORI_PRIMA_DEL_FERMO = 10;
export const CODICI_OGNI_15_MINUTI = 3;
export const CODICI_AL_GIORNO = 10;
export const SMS_AL_GIORNO = 20;
// Il freno della libreria per connessione (indirizzo e percorso): ferma chi prova tanti indirizzi da un solo posto.
// Una persona non lo raggiunge; scelta dell'agente, da rivedere nel pilota con il tetto degli SMS.
export const FRENO_RICHIESTE = { window: 15 * 60, max: 20 };
export const FRENO_TENTATIVI = { window: 15 * 60, max: 30 };
// Gli inviti dell'account di lavoro: ogni codice d'invito scritto, e ogni «Crea la passkey», chiede alla libreria le
// opzioni per il computer; 20 ogni 15 minuti per connessione fermano chi prova a indovinare un invito.
export const FRENO_INVITI = { window: 15 * 60, max: 20 };

// Di chi è il conto: la persona cliente, o l'impronta dell'indirizzo scritto (scelta dell'agente E).
export type Chi = { accountId: string } | { impronta: string };
export type Canale = "email" | "sms";

const t = limiteDiAccesso;
const di = (chi: Chi) => ("accountId" in chi ? eq(t.accountId, chi.accountId) : eq(t.impronta, chi.impronta));
const INIZIO_DI_OGGI = sql`(date_trunc('day', now() at time zone 'Europe/Rome') at time zone 'Europe/Rome')`;
const OGGI = sql`(now() at time zone 'Europe/Rome')::date`;
const comeData = (valore: string | Date | null) => (valore === null ? null : new Date(valore));
const chiestiDopo = (dopo: ReturnType<typeof sql>) =>
  sql`(select count(*) from unnest(${t.codiciChiesti}) as c(il) where c.il > ${dopo})`;

async function riga(db: Database, chi: Chi) {
  const [trovata] = await db.select().from(t).where(di(chi));
  return trovata;
}

// Le righe degli indirizzi sconosciuti senza errori né blocco non servono oltre il giorno: si cancellano.
export async function dimenticaIndirizziSenzaErrori(db: Database) {
  await db.execute(
    sql`delete from ${t} where ${t.impronta} is not null and ${t.erroriDiFila} = 0 and ${t.fermoIl} is null
        and ${t.aggiornatoIl} < now() - interval '1 day'`,
  );
  // Anche i conti del freno per connessione (la libreria non li cancella): servono 15 minuti, si tengono un giorno.
  await db.execute(
    sql`delete from ${limiteRichieste} where ${limiteRichieste.ultima} < (extract(epoch from now()) * 1000)::bigint - 86400000`,
  );
}

export type Prenotazione =
  | { esito: "si"; il: string }
  | { esito: "fermo" }
  | { esito: "troppi-oggi" }
  | { esito: "troppi-codici"; alle: Date };

// Un codice in più fra quelli chiesti, se non è fermo e se c'è posto nei 15 minuti e nel giorno.
export async function prenotaUnCodice(db: Database, chi: Chi): Promise<Prenotazione> {
  for (let giro = 0; giro < 3; giro += 1) {
    // Dentro il giro: un'altra richiesta può aver appena cancellato la riga (dimenticaIndirizziSenzaErrori).
    await db
      .insert(t)
      .values("accountId" in chi ? { accountId: chi.accountId } : { impronta: chi.impronta })
      .onConflictDoNothing();
    const [fatta] = await db
      .update(t)
      .set({
        codiciChiesti: sql`array_append(array(select c.il from unnest(${t.codiciChiesti}) as c(il) where c.il > now() - interval '1 day'), now())`,
        aggiornatoIl: sql`now()`,
      })
      .where(
        and(
          di(chi),
          isNull(t.fermoIl),
          sql`${chiestiDopo(sql`now() - interval '15 minutes'`)} < ${CODICI_OGNI_15_MINUTI}`,
          sql`(select count(*) from unnest(${t.codiciChiesti}) as c(il) where c.il >= ${INIZIO_DI_OGGI}) < ${CODICI_AL_GIORNO}`,
        ),
      )
      .returning({ il: sql<string>`${t.aggiornatoIl}::text` });
    if (fatta) return { esito: "si", il: fatta.il };

    const [perche] = await db
      .select({
        fermo: sql<boolean>`${t.fermoIl} is not null`,
        oggi: sql<number>`(select count(*)::int from unnest(${t.codiciChiesti}) as c(il) where c.il >= ${INIZIO_DI_OGGI})`,
        alle: sql`(select min(c.il) + interval '15 minutes' from unnest(${t.codiciChiesti}) as c(il) where c.il > now() - interval '15 minutes')`.mapWith(
          comeData,
        ),
      })
      .from(t)
      .where(di(chi));
    if (perche?.fermo) return { esito: "fermo" };
    if ((perche?.oggi ?? 0) >= CODICI_AL_GIORNO) return { esito: "troppi-oggi" };
    if (perche?.alle && perche.alle.getTime() > Date.now()) return { esito: "troppi-codici", alle: perche.alle };
    // Nel frattempo il limite è passato: si riprova.
  }
  throw new Error("Limite dei codici: stato non coerente");
}

// La richiesta non è arrivata a nessuno (servizio dei messaggi, freno per connessione): non conta.
export async function restituisciUnCodice(db: Database, chi: Chi, il: string) {
  await db
    .update(t)
    .set({ codiciChiesti: sql`array_remove(${t.codiciChiesti}, ${il}::timestamptz)` })
    .where(di(chi));
}

// Il codice appena partito (o, per chi non riceve niente, quello che si fa finta di mandare): 10 minuti, 3 tentativi.
export async function codiceInCorso(db: Database, chi: Chi, canale: Canale, minuti: number) {
  await db
    .update(t)
    .set({
      codiceScadeIl: sql`now() + make_interval(mins => ${minuti})`,
      tentativiSulCodice: 0,
      canale,
    })
    .where(di(chi));
}

export type Tentativo =
  | { esito: "si"; errori: number; tentativi: number; canale: Canale | null; pausaFinoAl: Date | null }
  | { esito: "fermo" }
  | { esito: "pausa"; alle: Date }
  | { esito: "nessun-codice" }
  | { esito: "scaduto" }
  | { esito: "esaurito" };

// Un tentativo in più, contato prima del confronto come se fosse sbagliato: se è giusto, l'accesso azzera il conto.
// Il quinto errore di fila mette la pausa, il decimo ferma l'entrata con il codice.
export async function prenotaUnTentativo(db: Database, chi: Chi, perCodice: number): Promise<Tentativo> {
  for (let giro = 0; giro < 3; giro += 1) {
    const [fatto] = await db
      .update(t)
      .set({
        erroriDiFila: sql`${t.erroriDiFila} + 1`,
        tentativiSulCodice: sql`${t.tentativiSulCodice} + 1`,
        pausaFinoAl: sql`case when ${t.erroriDiFila} + 1 = ${ERRORI_PRIMA_DELLA_PAUSA}
          then now() + make_interval(mins => ${MINUTI_DI_PAUSA}) else ${t.pausaFinoAl} end`,
        fermoIl: sql`case when ${t.erroriDiFila} + 1 >= ${ERRORI_PRIMA_DEL_FERMO} then now() else ${t.fermoIl} end`,
        aggiornatoIl: sql`now()`,
      })
      .where(
        and(
          di(chi),
          isNull(t.fermoIl),
          sql`(${t.pausaFinoAl} is null or ${t.pausaFinoAl} <= now())`,
          sql`${t.codiceScadeIl} > now()`,
          sql`${t.tentativiSulCodice} < ${perCodice}`,
        ),
      )
      .returning({ errori: t.erroriDiFila, tentativi: t.tentativiSulCodice, canale: t.canale, pausaFinoAl: t.pausaFinoAl });
    if (fatto) return { esito: "si", ...fatto };

    const [perche] = await db
      .select({
        fermo: sql<boolean>`${t.fermoIl} is not null`,
        pausa: sql`case when ${t.pausaFinoAl} > now() then ${t.pausaFinoAl} end`.mapWith(comeData),
        codice: sql<boolean>`${t.codiceScadeIl} is not null`,
        scaduto: sql<boolean>`${t.codiceScadeIl} <= now()`,
        tentativi: t.tentativiSulCodice,
      })
      .from(t)
      .where(di(chi));
    if (!perche) return { esito: "nessun-codice" };
    if (perche.fermo) return { esito: "fermo" };
    if (perche.pausa) return { esito: "pausa", alle: perche.pausa };
    if (!perche.codice) return { esito: "nessun-codice" };
    if (perche.scaduto) return { esito: "scaduto" };
    if (perche.tentativi >= perCodice) return { esito: "esaurito" };
  }
  throw new Error("Limite dei tentativi: stato non coerente");
}

// Il tentativo non è arrivato al confronto (freno per connessione): non conta, e toglie la pausa o il blocco
// che aveva messo lui.
export async function restituisciUnTentativo(db: Database, chi: Chi) {
  await db
    .update(t)
    .set({
      erroriDiFila: sql`greatest(${t.erroriDiFila} - 1, 0)`,
      tentativiSulCodice: sql`greatest(${t.tentativiSulCodice} - 1, 0)`,
      pausaFinoAl: sql`case when ${t.erroriDiFila} = ${ERRORI_PRIMA_DELLA_PAUSA} then null else ${t.pausaFinoAl} end`,
      fermoIl: sql`case when ${t.erroriDiFila} = ${ERRORI_PRIMA_DEL_FERMO} then null else ${t.fermoIl} end`,
    })
    .where(di(chi));
}

// Un accesso riuscito azzera il conto degli errori e chiude il codice. Se il blocco l'ha messo proprio questo
// tentativo (contato prima del confronto, al decimo), non vale: il codice era giusto. Un blocco di prima resta:
// con il blocco nessun tentativo arriva al confronto, e lo toglie solo ƎE («Riapri», 1.4d).
export async function azzera(db: Database, chi: Chi) {
  await db
    .update(t)
    .set({
      erroriDiFila: 0,
      pausaFinoAl: null,
      fermoIl: sql`case when ${t.erroriDiFila} >= ${ERRORI_PRIMA_DEL_FERMO} then null else ${t.fermoIl} end`,
      codiceScadeIl: null,
      tentativiSulCodice: 0,
      canale: null,
    })
    .where(di(chi));
}

export async function eFermo(db: Database, chi: Chi) {
  return Boolean((await riga(db, chi))?.fermoIl);
}

// Il tetto degli SMS d'accesso: un posto in più, se c'è. Restituisce il numero dell'SMS nel giorno, o null.
export async function prenotaUnSms(db: Database): Promise<number | null> {
  const [fatto] = await db
    .insert(smsDelGiorno)
    .values({ giorno: sql`${OGGI}`, quanti: 1 })
    .onConflictDoUpdate({
      target: smsDelGiorno.giorno,
      set: { quanti: sql`${smsDelGiorno.quanti} + 1` },
      setWhere: sql`${smsDelGiorno.quanti} < ${SMS_AL_GIORNO}`,
    })
    .returning({ quanti: smsDelGiorno.quanti });
  return fatto?.quanti ?? null;
}

export async function restituisciUnSms(db: Database) {
  await db
    .update(smsDelGiorno)
    .set({ quanti: sql`${smsDelGiorno.quanti} - 1` })
    .where(and(eq(smsDelGiorno.giorno, sql`${OGGI}`), sql`${smsDelGiorno.quanti} > 0`));
}

export async function smsFinitiOggi(db: Database) {
  const [oggi] = await db.select({ quanti: smsDelGiorno.quanti }).from(smsDelGiorno).where(eq(smsDelGiorno.giorno, sql`${OGGI}`));
  return (oggi?.quanti ?? 0) >= SMS_AL_GIORNO;
}

// Al ventesimo SMS del giorno, una volta sola, un'email a chi tiene in funzione Connetto («Avvisi di guasto»).
// Nel registro solo il tipo dell'errore, come per gli altri invii: niente indirizzi.
export async function seEraLUltimoSms(numero: number | null) {
  if (numero !== SMS_AL_GIORNO) return;
  const a = process.env.CONNETTO_EMAIL_MANUTENZIONE;
  if (!a) {
    console.error("Avviso del tetto degli SMS non partito: CONNETTO_EMAIL_MANUTENZIONE non è impostata");
    return;
  }
  try {
    const testo = avvisoDelTettoSms(SMS_AL_GIORNO);
    await invia({ canale: "email", a, tipo: "tetto-sms", oggetto: testo.oggetto, testo: testo.email });
  } catch (errore) {
    console.error(`Avviso del tetto degli SMS non partito: ${errore instanceof Error ? errore.name : "errore"}`);
  }
}

export class TettoDegliSmsRaggiunto extends Error {
  override name = "TettoDegliSmsRaggiunto";
}

// Un avviso d'accesso per SMS (dopo l'accesso, entrata ferma) passa dal tetto: se è pieno non parte.
export async function inviaAvvisoPerSms(db: Database, messaggio: Messaggio & { canale: "sms" }) {
  const numero = await prenotaUnSms(db);
  if (numero === null) throw new TettoDegliSmsRaggiunto("Tetto degli SMS d'accesso raggiunto");
  try {
    await invia(messaggio);
  } catch (errore) {
    await restituisciUnSms(db);
    throw errore;
  }
  await seEraLUltimoSms(numero);
}
