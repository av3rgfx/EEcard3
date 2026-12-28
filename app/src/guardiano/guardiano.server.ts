import { sql, type SQL } from "drizzle-orm";
import type { Accesso } from "../accesso/auth.server.ts";
import { lavoroEntrato, richiediLavoro } from "../accesso/lavoro.server.ts";
import { richiediCliente, type ClienteLetto } from "../accesso/sessione.server.ts";
import { siApre, type RicevutaCheSiApre } from "../clienti/ricevute.ts";
import { inPagina, type Forma, type Tessera, type TesseraLetta } from "../clienti/tessera.ts";
import type { Database } from "../db.server.ts";
import { account, persona, societa } from "../db/schema.ts";
import { accesso } from "../servizi.server.ts";
import { leCaseDelCliente, leCaseInSql, type LeCaseDelCliente, type LeCaseLette } from "./case-del-cliente.server.ts";
import { laContabileDelCliente, laContabilePerEE, unaContabileInSql, unaContabilePerEE, type ContabileDaAprire, type UnaContabile } from "./contabili-di-chi-abita.server.ts";
import {
  leAperte,
  lElencoDelCliente,
  lElencoInSql,
  leRicevuteDelCliente,
  unaRicevutaInSql,
  type ElencoDelCliente,
  type VoceDelCliente,
} from "./ricevute-del-cliente.server.ts";
import { decidi, NESSUNA_FONTE, TABELLA, VOCI, type Fonti, type Periodo, type PerLaSocieta, type Rapporto, type Voce } from "./tabella.ts";

// Il guardiano (ARCHITECTURE.md, «Dati e autorizzazioni» e «Dati e permessi», «Guardiano»; ADR 0003): un solo punto
// del codice da cui passano pagine, ricerche, anteprime, file, PDF ed esportazioni, che chiede «quale fonte di
// accesso ti dà accesso, valida oggi?». Le fonti sono il rapporto con la casa (proprietà, inquilino, con le date), la
// rappresentanza di una società che ha un rapporto con la casa (pezzo 2-bis, sessione 2-bis c) e l'account di lavoro
// dell'agenzia; mai un ruolo. La tabella e la decisione sono in src/guardiano/tabella.ts.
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
  "/passo": "il collegamento «manca un passo» di «Adesione attiva»: porta all'accesso chi non è ancora entrato, senza dire se vale",
  "/lavoro/entra": "l'entrata dello spazio di lavoro con la passkey o il codice d'invito, prima di essere dentro",
  "/salute": "dice solo sì o no al controllo dei guasti, che non ha un account: nessun dato, nemmeno che cosa non va",
  "/prova/codici": "solo nella costruzione di prova, con i messaggi del finto servizio; in produzione non esiste",
};

// Il giorno di oggi a Roma, «AAAA-MM-GG»: i rapporti valgono a giorni interi, nell'ora italiana.
export const oggiARoma = (adesso = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(adesso);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// --- Chi è entrato, per le pagine. Senza sessione, o con l'accesso fermo, si va all'entrata giusta.
export type NelTelaio = { nome: string; cognome: string; tessera: Tessera | null };
export type ClienteDentro = {
  chi: ChiCliente;
  accesso: Accesso;
  forma: Forma;
  // Le tessere che vede oggi, dalla prima adesione (sessione 4b).
  tessere: Tessera[];
  // Ha una tessera e non ha ancora visto il benvenuto.
  daAccogliere: boolean;
  // Quello che mostra il telaio dei clienti in ogni pagina (src/clienti/telaio.tsx).
  telaio: NelTelaio;
};
export async function cliente(richiesta: Request, oggi = oggiARoma()): Promise<ClienteDentro> {
  return dentro(await richiediCliente(richiesta), oggi);
}

// Con le sue case, per le pagine che le mostrano (sessione 4c): lette con la stessa richiesta che legge chi è entrato, che PostgreSQL tiene
// pronta (sessione 7m): rifarne il piano costava più di leggere. Solo questa, la più lunga: ognuna occupa 3,6 MB per collegamento nel database.
export async function clienteConLeCase(richiesta: Request, oggi = oggiARoma()): Promise<ClienteDentro & { oggi: string; viste: LeCaseDelCliente }> {
  const letto = await richiediCliente(richiesta, leCaseInSql(oggi), "casa_del_cliente");
  return { ...dentro(letto, oggi), oggi, viste: leCaseDelCliente(letto.inPiu, letto.personaId, oggi) };
}

// Con le ricevute che legge oggi, per la scheda «Ricevute» (sessioni 5d e 6d): l'elenco di tutte, e per intero solo quelle
// che «quali» ne sceglie.
export async function clienteConLeRicevute(
  richiesta: Request,
  quali: (elenco: ElencoDelCliente) => readonly VoceDelCliente[],
): Promise<ClienteDentro & { oggi: string; elenco: ElencoDelCliente } & Awaited<ReturnType<typeof leAperte>>> {
  const oggi = oggiARoma();
  const letto = await richiediCliente(richiesta, lElencoInSql(oggi));
  const chi = dentro(letto, oggi);
  const elenco = lElencoDelCliente(letto.inPiu, letto.personaId, oggi);
  return { ...chi, oggi, elenco, ...(await leAperte(chi.accesso.db, quali(elenco), letto.inPiu.rapporti, letto.personaId, oggi)) };
}

// Con una ricevuta sola, per la sua pagina e per il suo PDF: null se non c'è, o se oggi non la legge.
export async function clienteConLaRicevuta(richiesta: Request, id: string): Promise<ClienteDentro & { ricevuta: RicevutaCheSiApre | null }> {
  const oggi = oggiARoma();
  const letto = await richiediCliente(richiesta, unaRicevutaInSql(oggi, UUID.test(id) ? id : null));
  return { ...dentro(letto, oggi), ricevuta: leRicevuteDelCliente(letto.inPiu, letto.personaId, oggi).find(siApre) ?? null };
}

// Con una contabile di chi abita (sessione 7h), per il suo file: null se non c'è, o se oggi non la può aprire. Si guarda ogni volta.
export async function clienteConLaContabile(richiesta: Request, id: string): Promise<ClienteDentro & { contabile: ContabileDaAprire | null }> {
  const oggi = oggiARoma();
  const letto = await richiediCliente(richiesta, unaContabileInSql(oggi, UUID.test(id) ? id : null));
  return { ...dentro(letto, oggi), contabile: laContabileDelCliente(letto.inPiu, letto.personaId, oggi) };
}
// Lo stesso per chi lavora in agenzia.
export async function contabilePerEE(db: Database, chi: Pick<ChiLavoro, "agenziaId">, id: string): Promise<ContabileDaAprire | null> {
  if (!UUID.test(id)) return null;
  const oggi = oggiARoma();
  const [letta] = (await db.execute<UnaContabile>(unaContabilePerEE(oggi, id))).rows;
  return letta ? laContabilePerEE(letta, chi.agenziaId, oggi) : null;
}

// Con il suo profilo (sessione 4d): come entra, l'informativa e per quante case vale ogni adesione che vede oggi. Anche
// questo con la stessa richiesta: il profilo è una scheda che si apre spesso solo per uscire.
export type ProfiloDelCliente = {
  email: string | null;
  cellulare: string | null;
  informativa: string | null;
  adesioni: { tessera: Tessera; ruolo: TesseraLetta["ruolo"]; firmataDaTe: boolean; case: number }[];
  // Il numero di ƎE, per «chiama ƎE».
  telefono: string | null;
};
export async function clienteConIlProfilo(richiesta: Request, oggi = oggiARoma()): Promise<ClienteDentro & { profilo: ProfiloDelCliente }> {
  const letto = await richiediCliente(
    richiesta,
    sql<{ lette: LeCaseLette; email: string; cellulare: string | null; informativa: string | null }>`json_build_object(
      'lette', ${leCaseInSql(oggi)}, 'email', ${account.email}, 'cellulare', ${account.cellulare},
      'informativa', (select i.giorno from informativa i where i.persona_id = ${persona.id}))`,
  );
  const { lette, email, cellulare, informativa } = letto.inPiu;
  const { nome, cognome, forma, personaId } = letto;
  // Le voci della persona, come le dice la tabella a lei.
  const puo = (voce: Voce) => decidi(voce, { ...NESSUNA_FONTE, laPersona: true }, oggi) !== null;
  const viste = leCaseDelCliente(lette, personaId, oggi);
  const adesioni = tessereDiOggi(letto.tessere, oggi).map((t) => ({
    tessera: inPagina(t, { nome, cognome, forma }),
    ruolo: t.ruolo,
    firmataDaTe: t.firmataDaTe,
    // Una casa conta una volta; per una società contano le sue, non quelle di chi la rappresenta.
    case: new Set(viste.case.filter((c) => c.ruolo === t.ruolo && (c.perLa?.id ?? null) === t.societaId).map((c) => c.casaId)).size,
  }));
  return {
    ...dentro(letto, oggi),
    profilo: {
      ...(puo("accesso") ? { email, cellulare } : { email: null, cellulare: null }),
      informativa: puo("adesione-e-documento") ? informativa : null,
      adesioni,
      telefono: lette.agenzia.telefono,
    },
  };
}

function dentro({ accountId, personaId, nome, cognome, forma, tessere: lette, benvenutoVistoIl }: ClienteLetto<unknown>, oggi: string): ClienteDentro {
  const tessere = tessereDiOggi(lette, oggi).map((t) => inPagina(t, { nome, cognome, forma }));
  return {
    chi: { tipo: "cliente", accountId, personaId, nome, cognome },
    accesso: accesso(),
    forma,
    tessere,
    daAccogliere: benvenutoVistoIl === null && tessere.length > 0,
    telaio: { nome, cognome, tessera: tessere[0] ?? null },
  };
}

// La tessera segue l'adesione: quella di una persona la vede lei (voce «adesione-e-documento»); quella di una società chi
// la rappresenta oggi (riga «dati della società» di §10.7; PRODUCT.md §12, 21/12/2026).
function tessereDiOggi(lette: TesseraLetta[], oggi: string) {
  return lette.filter((t) =>
    t.ragioneSociale === null
      ? decidi("adesione-e-documento", { ...NESSUNA_FONTE, laPersona: true }, oggi)
      : decidi(VOCE_DELLA_SOCIETA, { ...NESSUNA_FONTE, rappresenta: t.rappresenta ?? [] }, oggi),
  );
}

// «uso: false» per le richieste che la pagina fa da sola (il rinnovo delle opzioni della passkey): non fanno ripartire
// l'ora senza uso dello spazio di lavoro.
// «operatore»: quello che mostra il telaio dello spazio di lavoro in ogni pagina (src/lavoro/telaio.tsx). «conta: false»
// solo per la pagina «Coda», che mette lei il numero delle voci: le ha già contate.
export type NelTelaioDiLavoro = { nome: string; cognome: string; inCoda: number };
export async function lavoro(richiesta: Request, opzioni: { uso?: boolean; conta?: boolean; daSola?: boolean } = {}): Promise<{ chi: ChiLavoro; accesso: Accesso; operatore: NelTelaioDiLavoro }> {
  const dentro = await richiediLavoro(accesso(), richiesta, opzioni);
  const { accountId, accountDiLavoroId, agenziaId, nome, cognome, passkey, inCoda } = dentro;
  return {
    chi: { tipo: "lavoro", accountId, accountDiLavoroId, agenziaId, nome, cognome, passkey },
    accesso: accesso(),
    operatore: { nome, cognome, inCoda },
  };
}

// Per un indirizzo /lavoro/… che non c'è: lo spazio di chi chiede, per la sua «Pagina non trovata». Chi ha una sessione
// dello spazio di lavoro, anche scaduta, vede quella dello spazio di lavoro; un cliente, o chi non è entrato, quella dei
// clienti (suggerimento dei clienti simulati, 19/12/2026). Non apre niente e non fa ripartire l'ora senza uso.
export async function spazioDi(richiesta: Request): Promise<"lavoro" | "clienti"> {
  const chi = await lavoroEntrato(accesso(), richiesta, { uso: false });
  return chi.esito === "fuori" ? "clienti" : "lavoro";
}

// --- Le fonti di chi chiede su un contenitore, lette con una richiesta sola, e la decisione.
type Righe = {
  agenzia_id: string;
  proprieta: Periodo[] | null;
  inquilino: Periodo[] | null;
  finita: boolean | null;
  attiva: boolean | null;
  per_le_societa: PerLaSocieta[] | null;
  rappresenta: Periodo[] | null;
};
// La casa è attiva oggi (PRODUCT.md §10.7, «Casa non ancora attiva»).
const attivaOggi = (oggi: string) => sql`(c.attiva_dal is not null and c.attiva_dal <= ${oggi}::date)`;
const periodi = (da: SQL) => sql`(select json_agg(json_build_object('dal', r.dal, 'al', r.al)) from ${da})`;
// Le società che la persona rappresenta o ha rappresentato, con i rapporti di ciascuna con la casa (o con la sola
// locazione): tutte le rappresentanze, con le loro date; quali valgono oggi lo decide la tabella (rappresentaOggi).
// Per chi lavora in agenzia, nessuna (persona_id vuoto).
const perLeSocieta = (personaId: string | null, proprieta: SQL, inquilino: SQL) => sql`(
  select json_agg(json_build_object('rappresentanza', json_build_object('dal', rp.dal, 'al', rp.al),
    'proprieta', coalesce(${periodi(proprieta)}, '[]'), 'inquilino', coalesce(${periodi(inquilino)}, '[]')))
  from rappresentante rp where rp.persona_id = ${personaId})`;

async function fontiSul(db: Database, chi: Chi, voce: Voce, id: string, oggi: string): Promise<Fonti | null> {
  const personaId = chi.tipo === "cliente" ? chi.personaId : null;
  let richiesta: SQL;
  switch (TABELLA[voce].contenitore) {
    case "persona":
      richiesta = sql`select agenzia_id from persona where id = ${id}`;
      break;
    // I dati della società: chi la rappresenta, con le date (pezzo 2-bis, sessione 2-bis c).
    case "societa":
      richiesta = sql`select s.agenzia_id,
          (select json_agg(json_build_object('dal', rp.dal, 'al', rp.al)) from rappresentante rp
            where rp.societa_id = s.id and rp.persona_id = ${personaId}) as rappresenta
        from societa s where s.id = ${id}`;
      break;
    // L'incarico di gestione arriva con il pezzo 3: fino ad allora è quello della casa, e si chiede con la casa.
    case "casa":
    case "incarico":
      richiesta = sql`select c.agenzia_id,
          ${periodi(sql`proprieta r where r.casa_id = c.id and r.persona_id = ${personaId}`)} as proprieta,
          ${periodi(sql`inquilino r join locazione l on l.id = r.locazione_id where l.casa_id = c.id and r.persona_id = ${personaId}`)} as inquilino,
          ${perLeSocieta(
            personaId,
            sql`proprieta r where r.casa_id = c.id and r.societa_id = rp.societa_id`,
            sql`inquilino r join locazione l on l.id = r.locazione_id where l.casa_id = c.id and r.societa_id = rp.societa_id`,
          )} as per_le_societa,
          ${attivaOggi(oggi)} as attiva
        from casa c where c.id = ${id}`;
      break;
    case "locazione":
      richiesta = sql`select c.agenzia_id,
          ${periodi(sql`proprieta r where r.casa_id = c.id and r.persona_id = ${personaId}`)} as proprieta,
          ${periodi(sql`inquilino r where r.locazione_id = l.id and r.persona_id = ${personaId}`)} as inquilino,
          ${perLeSocieta(
            personaId,
            sql`proprieta r where r.casa_id = c.id and r.societa_id = rp.societa_id`,
            sql`inquilino r where r.locazione_id = l.id and r.societa_id = rp.societa_id`,
          )} as per_le_societa,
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
    perLeSocieta: riga.per_le_societa ?? [],
    rappresenta: riga.rappresenta ?? [],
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

// --- Le società nelle pagine dell'operatore (pezzo 2-bis; ARCHITECTURE.md, «Esiti delle sessioni 2-bis a e 2-bis c»):
// la riga «dati della società» di §10.7 dice che l'operatore della sua agenzia la vede (la regola «stessaAgenzia», come le
// persone per la voce «accesso»). Il rappresentante di oggi la vede nelle pagine dei clienti, con leCaseDelCliente: qui,
// nelle richieste di chi lavora, un cliente non trova niente.
export const VOCE_DELLA_SOCIETA = "dati-della-societa" satisfies Voce;
export function filtroDelleSocieta(chi: Pick<ChiLavoro, "tipo" | "agenziaId"> | Pick<ChiCliente, "tipo">): SQL {
  const puo = Boolean(TABELLA[VOCE_DELLA_SOCIETA].vede.operatore);
  return chi.tipo === "lavoro" && puo ? sql`${societa.agenziaId} = ${chi.agenziaId}` : sql`false`;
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

// --- «Cosa vedi» dell'operatore (provvisoria, 1.5): le risposte del guardiano per la sua agenzia.
export function cosaVedeLOperatore(oggi = oggiARoma()) {
  const fonti: Fonti = { ...NESSUNA_FONTE, stessaAgenzia: true };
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

