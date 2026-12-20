import { sql, type SQL } from "drizzle-orm";
import type { Accesso } from "../accesso/auth.server.ts";
import { lavoroEntrato, richiediLavoro } from "../accesso/lavoro.server.ts";
import { richiediCliente } from "../accesso/sessione.server.ts";
import type { Database } from "../db.server.ts";
import { persona, societa } from "../db/schema.ts";
import { accesso } from "../servizi.server.ts";
import { decidi, rapportiDi, TABELLA, VOCI, type Fonti, type Periodo, type Permesso, type Rapporto, type Voce } from "./tabella.ts";

// Il guardiano (ARCHITECTURE.md, «Dati e autorizzazioni» e «Dati e permessi», «Guardiano»; ADR 0003): un solo punto
// del codice da cui passano pagine, ricerche, anteprime, file, PDF ed esportazioni, che chiede «quale fonte di
// accesso ti dà accesso, valida oggi?». Le fonti sono il rapporto con la casa (proprietà, inquilino, con le date) e
// l'account di lavoro dell'agenzia; mai un ruolo. La tabella e la decisione sono in src/guardiano/tabella.ts.
//
// Le pagine chiedono qui chi è entrato (cliente o lavoro) prima di fare qualsiasi altra cosa, e non leggono il database
// da sé: lo controlla tests/pagine-guardiano.test.ts. Chi non ha una fonte riceve la stessa risposta di una cosa che non
// esiste («non trovata»), senza dire quale dei due.

export type ChiCliente = { tipo: "cliente"; accountId: string; personaId: string; nome: string; cognome: string };
export type ChiLavoro = {
  tipo: "lavoro";
  accountId: string;
  accountDiLavoroId: string;
  agenziaId: string;
  nome: string;
  cognome: string;
  passkey: number;
};
export type Chi = ChiCliente | ChiLavoro;

// Le pagine che non chiedono chi sei, ciascuna con il perché. Tutte le altre passano dal guardiano.
export const PAGINE_APERTE: Readonly<Record<string, string>> = {
  "/": "l'indirizzo base: manda all'entrata, o chi è già entrato alla sua pagina, senza mostrare dati di nessuno",
  "/entra": "l'accesso dei clienti con il codice: chi non è ancora entrato deve poterla aprire",
  "/lavoro/entra": "l'entrata dello spazio di lavoro con la passkey o il codice d'invito, prima di essere dentro",
  "/prova/codici": "solo nella costruzione di prova, con i messaggi del finto servizio; in produzione non esiste",
};

// Il giorno di oggi a Roma, «AAAA-MM-GG»: i rapporti valgono a giorni interi, nell'ora italiana.
export const oggiARoma = (adesso = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(adesso);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// --- Chi è entrato, per le pagine. Senza sessione, o con l'accesso fermo, si va all'entrata giusta.
export async function cliente(richiesta: Request): Promise<{ chi: ChiCliente; accesso: Accesso }> {
  const chi = await richiediCliente(richiesta);
  return { chi: { tipo: "cliente", ...chi }, accesso: accesso() };
}

// «uso: false» per le richieste che la pagina fa da sola (il rinnovo delle opzioni della passkey): non fanno ripartire
// l'ora senza uso dello spazio di lavoro.
export async function lavoro(richiesta: Request, { uso = true } = {}): Promise<{ chi: ChiLavoro; accesso: Accesso }> {
  const dentro = await richiediLavoro(accesso(), richiesta, { uso });
  const { accountId, accountDiLavoroId, agenziaId, nome, cognome, passkey } = dentro;
  return { chi: { tipo: "lavoro", accountId, accountDiLavoroId, agenziaId, nome, cognome, passkey }, accesso: accesso() };
}

// Per un indirizzo /lavoro/… che non c'è: lo spazio di chi chiede, per la sua «Pagina non trovata». Chi ha una sessione
// dello spazio di lavoro, anche scaduta, vede quella dello spazio di lavoro; un cliente, o chi non è entrato, quella dei
// clienti (suggerimento dei clienti simulati, 19/12/2026). Non apre niente e non fa ripartire l'ora senza uso.
export async function spazioDi(richiesta: Request): Promise<"lavoro" | "clienti"> {
  const chi = await lavoroEntrato(accesso(), richiesta, { uso: false });
  return chi.esito === "fuori" ? "clienti" : "lavoro";
}

// --- Le fonti di chi chiede su un contenitore, lette con una richiesta sola, e la decisione.
type Righe = { agenzia_id: string; proprieta: Periodo[] | null; inquilino: Periodo[] | null; finita: boolean | null; attiva: boolean | null };
// La casa è attiva oggi (PRODUCT.md §10.7, «Casa non ancora attiva»).
const attivaOggi = (oggi: string) => sql`(c.attiva_dal is not null and c.attiva_dal <= ${oggi}::date)`;

async function fontiSul(db: Database, chi: Chi, voce: Voce, id: string, oggi: string): Promise<Fonti | null> {
  const personaId = chi.tipo === "cliente" ? chi.personaId : null;
  const periodi = (da: SQL) => sql`(select json_agg(json_build_object('dal', r.dal, 'al', r.al)) from ${da})`;
  let richiesta: SQL;
  switch (TABELLA[voce].contenitore) {
    case "persona":
      richiesta = sql`select agenzia_id, null as proprieta, null as inquilino, null as finita, null as attiva from persona where id = ${id}`;
      break;
    // L'incarico di gestione arriva con il pezzo 3: fino ad allora è quello della casa, e si chiede con la casa.
    case "casa":
    case "incarico":
      richiesta = sql`select c.agenzia_id,
          ${periodi(sql`proprieta r where r.casa_id = c.id and r.persona_id = ${personaId}`)} as proprieta,
          ${periodi(sql`inquilino r join locazione l on l.id = r.locazione_id where l.casa_id = c.id and r.persona_id = ${personaId}`)} as inquilino,
          null as finita, ${attivaOggi(oggi)} as attiva
        from casa c where c.id = ${id}`;
      break;
    case "locazione":
      richiesta = sql`select c.agenzia_id,
          ${periodi(sql`proprieta r where r.casa_id = c.id and r.persona_id = ${personaId}`)} as proprieta,
          ${periodi(sql`inquilino r where r.locazione_id = l.id and r.persona_id = ${personaId}`)} as inquilino,
          (l.al is not null and l.al < ${oggi}::date) as finita, ${attivaOggi(oggi)} as attiva
        from locazione l join casa c on c.id = l.casa_id where l.id = ${id}`;
      break;
  }
  const [riga] = (await db.execute<Righe>(richiesta)).rows;
  if (!riga) return null;
  return {
    stessaAgenzia: chi.tipo === "lavoro" && chi.agenziaId === riga.agenzia_id,
    laPersona: TABELLA[voce].contenitore === "persona" && personaId === id,
    proprieta: riga.proprieta ?? [],
    inquilino: riga.inquilino ?? [],
    locazioneFinita: riga.finita === true,
    casaAttiva: riga.attiva === true,
  };
}

// «Quale fonte di accesso ti dà questa voce di questo contenitore, oggi?» Nessuna: null.
export async function permesso(db: Database, chi: Chi, { voce, id }: { voce: Voce; id: string }, oggi = oggiARoma()) {
  if (!UUID.test(id)) return null;
  const fonti = await fontiSul(db, chi, voce, id, oggi);
  return fonti ? decidi(voce, fonti, oggi) : null;
}

// --- Le persone nelle ricerche e nelle pagine dell'operatore, con la stessa regola dentro la richiesta che le legge:
// le voci della persona (TABELLA, contenitore «persona») dicono chi le vede, qui come condizione su «persona».
export function filtroDellePersone(chi: Pick<ChiLavoro, "tipo" | "agenziaId"> | Pick<ChiCliente, "tipo" | "personaId">, voce: Voce): SQL {
  const riga = TABELLA[voce];
  if (riga.contenitore !== "persona") throw new Error(`${voce} non è una voce della persona`);
  const puo = (rapporto: Rapporto) => Boolean(riga.vede[rapporto]) && !riga.mai?.includes(rapporto);
  if (chi.tipo === "lavoro") return puo("operatore") ? sql`${persona.agenziaId} = ${chi.agenziaId}` : sql`false`;
  return puo("la-persona") ? sql`${persona.id} = ${chi.personaId}` : sql`false`;
}

// --- Le società (pezzo 2-bis; ARCHITECTURE.md, «Esiti della sessione 2-bis a»). Fino alla sessione 2-bis c, quando
// §10.7 avrà la riga «dati della società» e il guardiano il rappresentante, la società la vede solo l'operatore della
// sua agenzia (la regola «stessaAgenzia», come le persone per la voce «accesso»); un cliente mai. I fatti dei suoi dati
// stanno in una voce del quaderno che per ora non è nella tabella e che legge solo l'operatore.
export const VOCE_DELLA_SOCIETA = "dati-della-societa";
export function filtroDelleSocieta(chi: Pick<ChiLavoro, "tipo" | "agenziaId"> | Pick<ChiCliente, "tipo">): SQL {
  return chi.tipo === "lavoro" ? sql`${societa.agenziaId} = ${chi.agenziaId}` : sql`false`;
}

// Le voci della persona che chi chiede può leggere nel quaderno dei fatti di una persona che già vede: per l'operatore
// mai quelle dello spazio delle bollette (voce 3 di «Cosa chiede il percorso 3 alle fondamenta»).
export function vociDelQuaderno(chi: { tipo: Chi["tipo"] }): Voce[] {
  const rapporto: Rapporto = chi.tipo === "lavoro" ? "operatore" : "la-persona";
  return VOCI.filter((v) => TABELLA[v].contenitore === "persona" && TABELLA[v].vede[rapporto] && !TABELLA[v].mai?.includes(rapporto));
}

// Le voci del quaderno che un operatore legge per tutta la sua agenzia («registrato oggi» della coda): tutte quelle che
// la tabella gli dà, mai quelle dello spazio delle bollette.
export function vociDelLavoro(): Voce[] {
  return VOCI.filter((v) => TABELLA[v].vede.operatore && !TABELLA[v].mai?.includes("operatore"));
}

// --- «Cosa vedi»: la pagina provvisoria che mostra, per chi è entrato, le risposte del guardiano.
export type Risposta = { voce: Voce; titolo: string; permesso: Permesso | null };
const risposte = (voci: readonly Voce[], fonti: Fonti, oggi: string): Risposta[] =>
  voci.map((voce) => ({ voce, titolo: TABELLA[voce].titolo, permesso: decidi(voce, fonti, oggi) }));
const vociDi = (...contenitori: string[]) => VOCI.filter((v) => contenitori.includes(TABELLA[v].contenitore));

type Indirizzo = { via: string; civico: string; interno: string | null; comune: string };
export const indirizzo = (c: Indirizzo) => `${c.via} ${c.civico}${c.interno ? `, interno ${c.interno}` : ""}, ${c.comune}`;

export type Rapportino = { rapporto: Rapporto; dal: string | null; al: string | null; finoAl: string | null };
export type CasaVista = { id: string; indirizzo: string; rapporti: Rapportino[] };

// I rapporti di oggi di un cliente con una casa, uno per periodo: proprietario dalla proprietà; inquilino o ex inquilino
// dalla sua locazione.
function rapportiDelCliente(proprieta: Periodo[], inquilino: Periodo[], oggi: string): Rapportino[] {
  // Chiamata solo per le case attive oggi (cosaVedeIlCliente e casaDaVicino le scelgono così).
  const nessuna: Fonti = { stessaAgenzia: false, laPersona: false, proprieta: [], inquilino: [], locazioneFinita: false, casaAttiva: true };
  return [
    ...proprieta.flatMap((p) => rapportiDi({ ...nessuna, proprieta: [p] }, "casa", oggi).map((r) => ({ ...r, dal: p.dal, al: p.al }))),
    ...inquilino.flatMap((p) => rapportiDi({ ...nessuna, inquilino: [p] }, "locazione", oggi).map((r) => ({ ...r, dal: p.dal, al: p.al }))),
  ];
}

// Le case con cui il cliente ha un rapporto che oggi gli dà qualcosa, e i suoi dati.
export async function cosaVedeIlCliente(db: Database, chi: ChiCliente, oggi = oggiARoma()) {
  const righe = (
    await db.execute<Indirizzo & { id: string; fonte: "proprieta" | "inquilino"; dal: string | null; al: string | null }>(sql`
      select c.id, c.via, c.civico, c.interno, c.comune, 'proprieta' as fonte, r.dal::text, r.al::text
      from proprieta r join casa c on c.id = r.casa_id where r.persona_id = ${chi.personaId} and ${attivaOggi(oggi)}
      union all
      select c.id, c.via, c.civico, c.interno, c.comune, 'inquilino' as fonte, r.dal::text, r.al::text
      from inquilino r join locazione l on l.id = r.locazione_id join casa c on c.id = l.casa_id
      where r.persona_id = ${chi.personaId} and ${attivaOggi(oggi)}
      order by via, civico, id, dal`)
  ).rows;
  const case_ = new Map<string, CasaVista>();
  for (const riga of righe) {
    const periodo = [{ dal: riga.dal, al: riga.al }];
    const trovati = riga.fonte === "proprieta" ? rapportiDelCliente(periodo, [], oggi) : rapportiDelCliente([], periodo, oggi);
    if (trovati.length === 0) continue;
    const casa = case_.get(riga.id) ?? { id: riga.id, indirizzo: indirizzo(riga), rapporti: [] };
    casa.rapporti.push(...trovati);
    case_.set(riga.id, casa);
  }
  const suoi: Fonti = { stessaAgenzia: false, laPersona: true, proprieta: [], inquilino: [], locazioneFinita: false, casaAttiva: false };
  return { case: [...case_.values()], suoi: risposte(vociDi("persona"), suoi, oggi) };
}

export type LocazioneVista = { id: string; dal: string | null; al: string | null; risposte: Risposta[] };
export type CasaDaVicino = CasaVista & { dellaCasa: Risposta[]; locazioni: LocazioneVista[] };

type RigaDellaCasa = Indirizzo & {
  id: string;
  attiva: boolean;
  proprieta: Periodo[] | null;
  locazioni: { id: string; dal: string | null; al: string | null; inquilino: Periodo[] | null }[] | null;
};

// Una casa da vicino: per ogni voce della casa, dell'incarico e di ogni locazione, la risposta del guardiano. Null se il
// cliente non vede niente di quella casa (o se la casa non c'è): la pagina dice «non trovata» in tutti e due i casi.
export async function casaDaVicino(db: Database, chi: ChiCliente, casaId: string, oggi = oggiARoma()): Promise<CasaDaVicino | null> {
  if (!UUID.test(casaId)) return null;
  const [riga] = (
    await db.execute<RigaDellaCasa>(sql`
      select c.id, c.via, c.civico, c.interno, c.comune,
        (select json_agg(json_build_object('dal', r.dal, 'al', r.al)) from proprieta r
          where r.casa_id = c.id and r.persona_id = ${chi.personaId}) as proprieta,
        (select json_agg(json_build_object('id', l.id, 'dal', l.dal, 'al', l.al,
            'inquilino', (select json_agg(json_build_object('dal', r.dal, 'al', r.al)) from inquilino r
              where r.locazione_id = l.id and r.persona_id = ${chi.personaId})) order by l.dal desc)
          from locazione l where l.casa_id = c.id) as locazioni,
        ${attivaOggi(oggi)} as attiva
      from casa c where c.id = ${casaId}`)
  ).rows;
  if (!riga) return null;
  const proprieta = riga.proprieta ?? [];
  const locazioni = riga.locazioni ?? [];
  const fontiDellaCasa: Fonti = {
    stessaAgenzia: false,
    laPersona: false,
    proprieta,
    inquilino: locazioni.flatMap((l) => l.inquilino ?? []),
    locazioneFinita: false,
    casaAttiva: riga.attiva,
  };
  const dellaCasa = risposte(vociDi("casa", "incarico"), fontiDellaCasa, oggi);
  const viste = locazioni.flatMap((l) => {
    const fonti: Fonti = {
      stessaAgenzia: false,
      laPersona: false,
      proprieta,
      inquilino: l.inquilino ?? [],
      locazioneFinita: l.al !== null && l.al < oggi,
      casaAttiva: riga.attiva,
    };
    const qui = risposte(vociDi("locazione"), fonti, oggi);
    // Delle locazioni che non vede, nemmeno le date.
    return qui.some((r) => r.permesso) ? [{ id: l.id, dal: l.dal, al: l.al, risposte: qui }] : [];
  });
  if (!dellaCasa.some((r) => r.permesso) && viste.length === 0) return null;
  const rapporti = rapportiDelCliente(proprieta, fontiDellaCasa.inquilino, oggi);
  return { id: riga.id, indirizzo: indirizzo(riga), rapporti, dellaCasa, locazioni: viste };
}

// Quello che vede l'operatore, in tutte le case e per tutte le persone della sua agenzia.
export function cosaVedeLOperatore(oggi = oggiARoma()) {
  const fonti: Fonti = { stessaAgenzia: true, laPersona: false, proprieta: [], inquilino: [], locazioneFinita: false, casaAttiva: false };
  return VOCI.map((voce) => ({
    voce,
    titolo: TABELLA[voce].titolo,
    permesso: decidi(voce, fonti, oggi),
    mai: Boolean(TABELLA[voce].mai?.includes("operatore")),
  }));
}

// Per le pagine con un identificativo nell'indirizzo: la stessa risposta per «non c'è» e «non è tua».
export function nonTrovata(): never {
  throw new Response(null, { status: 404 });
}

