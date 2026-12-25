import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from "@simplewebauthn/browser";
import { redirect } from "react-router";
import type { Database } from "../db.server.ts";
import { account, accountDiLavoro, casa, passkey, sessione } from "../db/schema.ts";
import { tutteDaConsegnare } from "../lavoro/consegna.server.ts";
import { invia } from "../messaggi.server.ts";
import { cerimonia, type Accesso, type Cerimonia } from "./auth.server.ts";
import { allaLibreria, dopoIlFreno } from "./entrata.server.ts";
import { esisteInvito, improntaDellInvito, invitoValido, leggiInvito, restituisciInvito } from "./inviti.server.ts";
import { eSegnaposto } from "./recapiti.ts";
import { paginaDellaRichiesta, percorsoSicuro } from "./sessione.server.ts";
import { avvisoDiLavoro, type AvvisoDiLavoro } from "./testi.server.ts";

export { controllaVerificaDellUtente } from "./auth.server.ts";
export { creaInvito, leggiInvito, mostraInvito } from "./inviti.server.ts";

// Lo spazio di lavoro: l'account di lavoro entra solo con la passkey (ARCHITECTURE.md, «Accesso», «Sessioni» e
// «Account di lavoro»; DESIGN.md, «Accesso, tessera e situazioni comuni»; storia 2 in docs/storie-di-prova.md).
// Come per i clienti, le pagine chiamano solo queste funzioni, che chiamano la libreria con una richiesta interna:
// valgono i suoi controlli e il suo freno per connessione, e le regole nostre stanno sopra (src/accesso/auth.server.ts).
export const MINUTI_SENZA_USO = 60;

type Opzioni = PublicKeyCredentialCreationOptionsJSON;
type Connessione = { esito: "connessione"; alle: Date };

export type EsitoInvito =
  | { esito: "valido"; nome: string; scadeIl: Date; opzioni: Opzioni; intestazioni: Headers }
  | { esito: "non-corrisponde" }
  | { esito: "non-vale-piu" }
  | Connessione;
export type EsitoCreazione = { esito: "creata"; intestazioni: Headers } | { esito: "non-creata" } | { esito: "non-vale-piu" } | Connessione;
// «scaduta»: la sessione c'era, ma è passata l'ora senza uso; la pagina porta all'entrata con la spiegazione.
type Fuori = { esito: "non-permesso" } | { esito: "scaduta" };
export type EsitoAggiunta = { esito: "creata"; intestazioni: Headers } | { esito: "non-creata" } | Fuori | Connessione;
export type EsitoEntrata = { esito: "entrato"; intestazioni: Headers } | { esito: "non-riuscita" } | Connessione;
export type Lavoro =
  | { esito: "dentro"; accountId: string; accountDiLavoroId: string; agenziaId: string; nome: string; cognome: string; passkey: number; inCoda: number }
  | { esito: "scaduta" }
  | { esito: "fuori" };

// Il cookie della sfida della passkey (5 minuti), l'unico che passa alla libreria quando si entra o si usa un invito:
// una sessione già aperta nel browser, magari di un cliente, non deve decidere di chi è la passkey.
const SFIDA = /^(?:__Secure-)?connetto\.passkey_sfida$/;

function soloLaSfida(richiesta: Request) {
  return (richiesta.headers.get("cookie") ?? "")
    .split(";")
    .map((parte) => parte.trim())
    .filter((parte) => SFIDA.test(parte.split("=")[0] ?? ""))
    .join("; ");
}

function cookieDa(risposta: Response) {
  const intestazioni = new Headers();
  for (const cookie of risposta.headers.getSetCookie()) intestazioni.append("set-cookie", cookie);
  return intestazioni;
}

// Una cerimonia della passkey: la richiesta alla libreria dentro il suo contesto (src/accesso/auth.server.ts).
async function conCerimonia(stato: Cerimonia, chiama: () => Promise<Response>) {
  return cerimonia.run(stato, chiama);
}

// Il codice d'invito scritto: se vale, chi è e le opzioni per il computer. Anche un codice scritto male passa dalla
// libreria, così il freno per connessione conta ogni tentativo di indovinare.
export async function apriInvito(accesso: Accesso, richiesta: Request, scritto: string): Promise<EsitoInvito> {
  const codice = leggiInvito(scritto);
  const impronta = codice ? improntaDellInvito(codice) : "nessun-invito";
  const risposta = await conCerimonia({ via: "invito" }, () =>
    allaLibreria(accesso, richiesta, "/passkey/generate-register-options", { context: impronta }, {
      metodo: "GET",
      cookie: soloLaSfida(richiesta),
    }),
  );
  if (risposta.status === 429) return { esito: "connessione", alle: dopoIlFreno(risposta) };
  if (risposta.status >= 500) throw new Error(`Opzioni della passkey non riuscite (${String(risposta.status)})`);
  const invito = risposta.ok ? await invitoValido(accesso.db, impronta) : null;
  if (!invito) {
    return codice && (await esisteInvito(accesso.db, impronta)) ? { esito: "non-vale-piu" } : { esito: "non-corrisponde" };
  }
  return {
    esito: "valido",
    nome: `${invito.nome} ${invito.cognome}`,
    scadeIl: invito.scadeIl,
    opzioni: (await risposta.json()) as Opzioni,
    intestazioni: cookieDa(risposta),
  };
}

// La risposta del computer alle opzioni dell'invito: la passkey nasce, l'invito si consuma e Sara entra.
export async function creaPasskeyConInvito(accesso: Accesso, richiesta: Request, risposta: unknown): Promise<EsitoCreazione> {
  const stato: Cerimonia = { via: "invito" };
  let esito: Response | undefined;
  let salvata: boolean;
  try {
    esito = await conCerimonia(stato, () =>
      allaLibreria(accesso, richiesta, "/passkey/verify-registration", { response: risposta, createSession: true }, {
        cookie: soloLaSfida(richiesta),
      }),
    );
  } finally {
    // L'invito è usato solo se la passkey c'è: altrimenti torna valido.
    salvata = Boolean(esito?.ok) || (await passkeySalvata(accesso.db, risposta, stato.accountId));
    if (stato.invitoUsato && !salvata) await restituisciInvito(accesso.db, stato.invitoUsato);
  }
  // Una passkey nata dall'invito si annuncia sempre, anche se dopo (la sessione) qualcosa è andato storto.
  if (salvata && stato.accountId) await avvisa(accesso.db, stato.accountId, "invito-usato", richiesta);
  if (esito.status === 429) return { esito: "connessione", alle: dopoIlFreno(esito) };
  if (!esito.ok) {
    if (esito.status >= 500) console.error(`Passkey non creata: risposta ${String(esito.status)} della libreria`);
    return stato.invitoNonValido ? { esito: "non-vale-piu" } : { esito: "non-creata" };
  }
  return { esito: "creata", intestazioni: cookieDa(esito) };
}

async function passkeySalvata(db: Database, risposta: unknown, accountId: string | undefined) {
  const id = (risposta as { id?: unknown } | null)?.id;
  if (typeof id !== "string" || !accountId) return false;
  const [trovata] = await db
    .select({ id: passkey.id })
    .from(passkey)
    .where(and(eq(passkey.idCredenziale, id), eq(passkey.accountId, accountId)));
  return trovata !== undefined;
}

// La seconda passkey (o una in più), da dentro, con la sessione di lavoro.
export async function opzioniPerAggiungere(
  accesso: Accesso,
  richiesta: Request,
): Promise<{ esito: "pronte"; opzioni: Opzioni; intestazioni: Headers } | Fuori | Connessione> {
  // La pagina aperta le rinnova da sola ogni 4 minuti: non è uso, altrimenti la sessione non scadrebbe mai.
  const chi = await lavoroEntrato(accesso, richiesta, { uso: false });
  if (chi.esito !== "dentro") return fuoriDa(chi);
  const risposta = await conCerimonia({ via: "dentro" }, () =>
    allaLibreria(accesso, richiesta, "/passkey/generate-register-options", {}, { metodo: "GET" }),
  );
  if (risposta.status === 429) return { esito: "connessione", alle: dopoIlFreno(risposta) };
  if (!risposta.ok) throw new Error(`Opzioni della passkey non riuscite (${String(risposta.status)})`);
  return { esito: "pronte", opzioni: (await risposta.json()) as Opzioni, intestazioni: cookieDa(risposta) };
}

export async function aggiungiPasskey(accesso: Accesso, richiesta: Request, risposta: unknown): Promise<EsitoAggiunta> {
  const chi = await lavoroEntrato(accesso, richiesta);
  if (chi.esito !== "dentro") return fuoriDa(chi);
  const stato: Cerimonia = { via: "dentro" };
  const esito = await conCerimonia(stato, () =>
    allaLibreria(accesso, richiesta, "/passkey/verify-registration", { response: risposta }),
  );
  // Come per l'invito: una passkey salvata si annuncia sempre.
  if (stato.accountId && (esito.ok || (await passkeySalvata(accesso.db, risposta, stato.accountId)))) {
    await avvisa(accesso.db, stato.accountId, "passkey-aggiunta", richiesta);
  }
  if (esito.status === 429) return { esito: "connessione", alle: dopoIlFreno(esito) };
  if (!esito.ok) {
    if (esito.status >= 500) console.error(`Passkey non aggiunta: risposta ${String(esito.status)} della libreria`);
    return { esito: "non-creata" };
  }
  return { esito: "creata", intestazioni: cookieDa(esito) };
}

// «Entra con la passkey»: le opzioni senza dire chi (la passkey si trova da sola), poi la risposta del computer.
export async function opzioniPerEntrare(
  accesso: Accesso,
  richiesta: Request,
): Promise<{ esito: "pronte"; opzioni: PublicKeyCredentialRequestOptionsJSON; intestazioni: Headers } | Connessione> {
  const risposta = await allaLibreria(accesso, richiesta, "/passkey/generate-authenticate-options", {}, {
    metodo: "GET",
    cookie: soloLaSfida(richiesta),
  });
  if (risposta.status === 429) return { esito: "connessione", alle: dopoIlFreno(risposta) };
  if (!risposta.ok) throw new Error(`Opzioni della passkey non riuscite (${String(risposta.status)})`);
  return { esito: "pronte", opzioni: (await risposta.json()) as PublicKeyCredentialRequestOptionsJSON, intestazioni: cookieDa(risposta) };
}

export async function entraConLaPasskey(accesso: Accesso, richiesta: Request, risposta: unknown): Promise<EsitoEntrata> {
  const esito = await conCerimonia({ via: "lavoro" }, () =>
    allaLibreria(accesso, richiesta, "/passkey/verify-authentication", { response: risposta }, {
      cookie: soloLaSfida(richiesta),
    }),
  );
  if (esito.status === 429) return { esito: "connessione", alle: dopoIlFreno(esito) };
  if (!esito.ok) {
    if (esito.status >= 500) console.error(`Entrata con la passkey non riuscita: risposta ${String(esito.status)} della libreria`);
    return { esito: "non-riuscita" };
  }
  return { esito: "entrato", intestazioni: cookieDa(esito) };
}

// Chi è entrato nello spazio di lavoro, letto a ogni richiesta. La sessione finisce dopo un'ora senza uso (controllata
// qui, con una sola istruzione che guarda e aggiorna insieme) o 12 ore dopo l'entrata (decisa quando nasce).
// Con uso: false controlla senza far ripartire l'ora (le richieste che la pagina fa da sola). Un account fermo non è
// dentro, come per i clienti (src/accesso/sessione.server.ts). Con conta: false non conta le voci in coda: le conta già la
// pagina «Coda», e due volte nella stessa richiesta costano (sessione 6b). Con daSola: true (l'anteprima, che la pagina chiede
// da sola) una sessione scaduta non apre niente ma resta scritta, e la risposta è 401 senza rinvio: il browser lo seguirebbe, e
// l'entrata chiuderebbe la sessione senza che nessuno legga perché. Lo legge chi poi registra (sessione 6c).
export async function lavoroEntrato(accesso: Accesso, richiesta: Request, { uso = true, conta = true, daSola = false } = {}): Promise<Lavoro> {
  const { auth, db } = accesso;
  const letta = await auth.api.getSession({ headers: richiesta.headers });
  if (letta?.user.tipo !== "lavoro" || !letta.user.accountDiLavoroId) return { esito: "fuori" };
  const questa = and(eq(sessione.id, letta.session.id), sql`${sessione.ultimoUso} > now() - make_interval(mins => ${MINUTI_SENZA_USO})`);
  const [usata] = uso
    ? await db.update(sessione).set({ ultimoUso: sql`now()` }).where(questa).returning({ id: sessione.id })
    : await db.select({ id: sessione.id }).from(sessione).where(questa);
  if (!usata) {
    if (!daSola) await db.delete(sessione).where(eq(sessione.id, letta.session.id));
    return { esito: "scaduta" };
  }
  const [chi] = await db
    .select({
      accountDiLavoroId: accountDiLavoro.id,
      agenziaId: accountDiLavoro.agenziaId,
      nome: accountDiLavoro.nome,
      cognome: accountDiLavoro.cognome,
      passkey: sql<number>`(select count(*)::int from ${passkey} where ${passkey.accountId} = ${letta.user.id})`,
      // Il numero accanto a «Coda», in ogni pagina di lavoro: in questa stessa richiesta non ne aggiunge una (sessione
      // 5d). Conta come laCoda (src/lavoro/coda.server.ts), con gli indici casa_da_attivare_indice e, dalla sessione 6b,
      // incasso_da_consegnare_indice.
      inCoda: conta ? sql<number>`(select count(*)::int from ${casa} where ${casa.agenziaId} = ${accountDiLavoro.agenziaId} and ${casa.attivaDal} is null)
        + (select count(*)::int from (${tutteDaConsegnare(sql`${accountDiLavoro.agenziaId}`)}) da_consegnare)` : sql<number>`0`,
    })
    .from(accountDiLavoro)
    .innerJoin(account, and(eq(account.accountDiLavoroId, accountDiLavoro.id), eq(account.id, letta.user.id), isNull(account.fermatoIl)))
    .where(eq(accountDiLavoro.id, letta.user.accountDiLavoroId));
  return chi ? { esito: "dentro", accountId: letta.user.id, ...chi } : { esito: "fuori" };
}

// Dopo l'entrata si torna alla pagina di lavoro dove si era; mai di nuovo all'entrata, mai fuori dallo spazio di lavoro.
const DI_LAVORO = /^\/lavoro(?:[/?#]|$)/;
const L_ENTRATA = /^\/lavoro\/entra(?:[/?#.]|$)/;

export function percorsoDiLavoro(torna: string | null | undefined) {
  const sicuro = percorsoSicuro(torna, "");
  return DI_LAVORO.test(sicuro) && !L_ENTRATA.test(sicuro) ? sicuro : "/lavoro";
}

// Le passkey di un account di lavoro, per il comando di chi mantiene (npm run lavoro), dalla più vecchia.
export async function passkeyDi(db: Database, email: string) {
  return db
    .select({ id: passkey.id, nome: passkey.nome, creataIl: passkey.creataIl })
    .from(passkey)
    .innerJoin(account, eq(account.id, passkey.accountId))
    .where(and(eq(account.email, email.trim().toLowerCase()), eq(account.tipo, "lavoro")))
    .orderBy(asc(passkey.creataIl), asc(passkey.id));
}

// Toglie la passkey numero «numero» dell'elenco: per un dispositivo perso. Chiude anche le sessioni aperte di
// quell'account, così un computer perso con la sessione aperta non resta dentro; si rientra con l'altra passkey.
export async function togliPasskey(db: Database, email: string, numero: number): Promise<{ esito: "tolta" | "non-trovata" }> {
  const scelta = (await passkeyDi(db, email))[numero - 1];
  if (!scelta) return { esito: "non-trovata" };
  const [tolta] = await db.delete(passkey).where(eq(passkey.id, scelta.id)).returning({ accountId: passkey.accountId });
  if (!tolta) return { esito: "non-trovata" };
  await db.delete(sessione).where(eq(sessione.accountId, tolta.accountId));
  await avvisa(db, tolta.accountId, "passkey-tolta", null, scelta.nome ?? "senza nome");
  return { esito: "tolta" };
}

// Gli avvisi all'operatore (all'email di lavoro) e a chi mantiene. Un avviso che non parte non annulla niente: nel
// registro solo il tipo dell'errore.
async function avvisa(db: Database, accountId: string, tipo: AvvisoDiLavoro, richiesta: Request | null, nomePasskey?: string) {
  const [chi] = await db
    .select({ email: account.email, nome: accountDiLavoro.nome, cognome: accountDiLavoro.cognome })
    .from(account)
    .innerJoin(accountDiLavoro, eq(accountDiLavoro.id, account.accountDiLavoroId))
    .where(eq(account.id, accountId));
  if (!chi) return;
  const testo = avvisoDiLavoro(tipo, {
    chi: `${chi.nome} ${chi.cognome}`,
    il: new Date(),
    programma: richiesta?.headers.get("user-agent") ?? "",
    passkey: nomePasskey,
  });
  const manutenzione = process.env.CONNETTO_EMAIL_MANUTENZIONE;
  if (!manutenzione) console.error(`Avviso ${tipo} a chi mantiene non partito: CONNETTO_EMAIL_MANUTENZIONE non è impostata`);
  const invii = [
    ...(eSegnaposto(chi.email) ? [] : [{ a: chi.email, testo: testo.operatore }]),
    ...(manutenzione ? [{ a: manutenzione, testo: testo.manutenzione }] : []),
  ];
  for (const { a, testo: corpo } of invii) {
    try {
      await invia({ canale: "email", a, tipo, oggetto: testo.oggetto, testo: corpo });
    } catch (errore) {
      console.error(`Avviso ${tipo} non partito: ${errore instanceof Error ? errore.name : "errore"}`);
    }
  }
}

// Per le pagine di lavoro: chi non è dentro va all'entrata, che dopo la passkey riporta alla pagina dove era (scelta
// dell'agente B: i dati di un modulo non salvato non si conservano). Dopo l'ora senza uso l'entrata dice perché.
const fuoriDa = (chi: { esito: "scaduta" | "fuori" }): Fuori =>
  chi.esito === "scaduta" ? { esito: "scaduta" } : { esito: "non-permesso" };

export async function richiediLavoro(accesso: Accesso, richiesta: Request, opzioni: { uso?: boolean; conta?: boolean; daSola?: boolean } = {}) {
  const chi = await lavoroEntrato(accesso, richiesta, opzioni);
  if (chi.esito === "dentro") return chi;
  if (opzioni.daSola) throw new Response(null, { status: 401 });
  const uscita = chi.esito === "scaduta" ? "&uscita=1" : "";
  throw redirect(`/lavoro/entra?torna=${encodeURIComponent(paginaDellaRichiesta(richiesta))}${uscita}`);
}

// La risposta del computer arriva dal modulo come testo JSON: al massimo 32 KB, altrimenti non è una passkey.
export function rispostaDelComputer(scritto: FormDataEntryValue | null): unknown {
  if (typeof scritto !== "string" || scritto.length > 32_000) return null;
  try {
    return JSON.parse(scritto) as unknown;
  } catch {
    return null;
  }
}
