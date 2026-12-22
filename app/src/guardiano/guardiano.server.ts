import { sql, type SQL } from "drizzle-orm";
import type { Accesso } from "../accesso/auth.server.ts";
import { lavoroEntrato, richiediLavoro } from "../accesso/lavoro.server.ts";
import { richiediCliente } from "../accesso/sessione.server.ts";
import { inPagina, type Forma, type Tessera, type TesseraLetta } from "../clienti/tessera.ts";
import type { Database } from "../db.server.ts";
import { persona, societa } from "../db/schema.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { accesso } from "../servizi.server.ts";
import {
  decidi,
  NESSUNA_FONTE,
  rapportiDi,
  TABELLA,
  VOCI,
  type Fonti,
  type Periodo,
  type PerLaSocieta,
  type Permesso,
  type Rapporto,
  type Voce,
} from "./tabella.ts";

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
  const { accountId, personaId, nome, cognome, forma, tessere: lette, benvenutoVistoIl } = await richiediCliente(richiesta);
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
// persone per la voce «accesso»). Il rappresentante di oggi la vede nelle pagine dei clienti, con cosaVedeIlCliente: qui,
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

// --- «Cosa vedi»: la pagina provvisoria che mostra, per chi è entrato, le risposte del guardiano.
export type Risposta = { voce: Voce; titolo: string; permesso: Permesso | null };
const risposte = (voci: readonly Voce[], fonti: Fonti, oggi: string): Risposta[] =>
  voci.map((voce) => ({ voce, titolo: TABELLA[voce].titolo, permesso: decidi(voce, fonti, oggi) }));
const vociDi = (...contenitori: string[]) => VOCI.filter((v) => contenitori.includes(TABELLA[v].contenitore));

type Indirizzo = { via: string; civico: string; interno: string | null; comune: string };
export const indirizzo = (c: Indirizzo) => `${c.via} ${c.civico}${c.interno ? `, interno ${c.interno}` : ""}, ${c.comune}`;

// «perLa»: la ragione sociale della società per cui la persona ha il rapporto, se lo ha come suo rappresentante.
export type Rapportino = { rapporto: Rapporto; dal: string | null; al: string | null; finoAl: string | null; perLa: string | null };
export type CasaVista = { id: string; indirizzo: string; rapporti: Rapportino[] };

// I rapporti di oggi di un cliente con una casa, uno per periodo: proprietario dalla proprietà; inquilino o ex inquilino
// dalla sua locazione. Con «perLa» quelli di una società che rappresenta: valgono se la rappresenta oggi.
function rapportiDelCliente(proprieta: Periodo[], inquilino: Periodo[], oggi: string, perLa: { ragioneSociale: string; rappresentanza: Periodo } | null = null): Rapportino[] {
  // Chiamata solo per le case attive oggi (cosaVedeIlCliente e casaDaVicino le scelgono così).
  const fonti = (p: Periodo[], i: Periodo[]): Fonti =>
    perLa
      ? { ...NESSUNA_FONTE, casaAttiva: true, perLeSocieta: [{ rappresentanza: perLa.rappresentanza, proprieta: p, inquilino: i }] }
      : { ...NESSUNA_FONTE, casaAttiva: true, proprieta: p, inquilino: i };
  const conChi = (p: Periodo) => (r: { rapporto: Rapporto; finoAl: string | null }) => ({ ...r, dal: p.dal, al: p.al, perLa: perLa?.ragioneSociale ?? null });
  return [
    ...proprieta.flatMap((p) => rapportiDi(fonti([p], []), "casa", oggi).map(conChi(p))),
    ...inquilino.flatMap((p) => rapportiDi(fonti([], [p]), "locazione", oggi).map(conChi(p))),
  ];
}

// I dati di una società che il cliente rappresenta oggi (riga «dati della società» di §10.7): ragione sociale, partita
// IVA, sede e i rappresentanti, il primo quello di oggi, con il documento su cui ƎE li ha controllati.
export type RappresentanteVisto = { nome: string; dal: string; al: string | null; documento: string; documentoDel: string };
export type SocietaVista = { id: string; ragioneSociale: string; partitaIva: string; sede: string; rappresentanti: RappresentanteVisto[] };
type RigaDellaSocietaVista = Omit<SocietaVista, "sede"> & { via: string; civico: string; comune: string; suoi: Periodo[] };
const documentoDi = (r: { documento: "visura-camerale" | "altro"; nota: string | null }) =>
  r.documento === "visura-camerale" ? "visura camerale" : (r.nota ?? "altro documento");
// I rappresentanti della società, dal più recente, come json: per cosaVedeIlCliente, solo con il permesso deciso dopo.
const rappresentantiInJson = sql`(
  select json_agg(json_build_object('nome', p.nome || ' ' || p.cognome, 'dal', x.dal, 'al', x.al,
    'documento', x.documento, 'nota', x.documento_nota, 'documentoDel', x.documento_del) order by x.dal desc)
  from rappresentante x join persona p on p.id = x.persona_id where x.societa_id = s.id)`;

// La ragione sociale della società del rappresentante «rp», cercata per il suo codice: con poche società PostgreSQL
// preferirebbe leggerle tutte, e il controllo della velocità non vuole letture intere.
const ragioneSocialeDi = sql`(select s.ragione_sociale from societa s where s.id = rp.societa_id)`;

// Le case con cui il cliente ha un rapporto che oggi gli dà qualcosa, per sé o per una società che rappresenta oggi, i
// dati delle società che rappresenta oggi e i suoi dati. Una richiesta sola.
type RigaDiCosaVedi = Indirizzo & {
  id: string;
  fonte: "proprieta" | "inquilino";
  dal: string | null;
  al: string | null;
  perLa: string | null;
  rpDal: string | null;
  rpAl: string | null;
};
export async function cosaVedeIlCliente(db: Database, chi: ChiCliente, oggi = oggiARoma()) {
  const me = chi.personaId;
  const [letto] = (
    await db.execute<{ case: RigaDiCosaVedi[]; societa: (Omit<RigaDellaSocietaVista, "rappresentanti"> & { rappresentanti: (Omit<RappresentanteVisto, "documento"> & { documento: "visura-camerale" | "altro"; nota: string | null })[] })[] }>(sql`
      select
        (select coalesce(json_agg(x order by x.via, x.civico, x.id, x.dal), '[]') from (
          select c.id, c.via, c.civico, c.interno, c.comune, 'proprieta' as fonte, r.dal::text as dal, r.al::text as al,
            null::text as "perLa", null::text as "rpDal", null::text as "rpAl"
          from proprieta r join casa c on c.id = r.casa_id where r.persona_id = ${me} and ${attivaOggi(oggi)}
          union all
          select c.id, c.via, c.civico, c.interno, c.comune, 'inquilino', r.dal::text, r.al::text, null, null, null
          from inquilino r join locazione l on l.id = r.locazione_id join casa c on c.id = l.casa_id
          where r.persona_id = ${me} and ${attivaOggi(oggi)}
          union all
          select c.id, c.via, c.civico, c.interno, c.comune, 'proprieta', r.dal::text, r.al::text, ${ragioneSocialeDi}, rp.dal::text, rp.al::text
          from rappresentante rp join proprieta r on r.societa_id = rp.societa_id join casa c on c.id = r.casa_id
          where rp.persona_id = ${me} and ${attivaOggi(oggi)}
          union all
          select c.id, c.via, c.civico, c.interno, c.comune, 'inquilino', r.dal::text, r.al::text, ${ragioneSocialeDi}, rp.dal::text, rp.al::text
          from rappresentante rp join inquilino r on r.societa_id = rp.societa_id join locazione l on l.id = r.locazione_id
            join casa c on c.id = l.casa_id
          where rp.persona_id = ${me} and ${attivaOggi(oggi)}
        ) x) as "case",
        (select coalesce(json_agg(y.societa order by y.societa->>'ragioneSociale', y.societa->>'id'), '[]') from (
          select (select json_build_object('id', s.id, 'ragioneSociale', s.ragione_sociale, 'partitaIva', s.partita_iva,
              'via', s.via, 'civico', s.civico, 'comune', s.comune, 'rappresentanti', ${rappresentantiInJson},
              'suoi', (select json_agg(json_build_object('dal', rp.dal, 'al', rp.al)) from rappresentante rp
                where rp.societa_id = s.id and rp.persona_id = ${me}))
            from societa s where s.id = m.societa_id) as societa
          from (select distinct rp.societa_id from rappresentante rp where rp.persona_id = ${me}) m) y) as societa`)
  ).rows;
  const case_ = new Map<string, CasaVista>();
  for (const riga of letto?.case ?? []) {
    const periodo = [{ dal: riga.dal, al: riga.al }];
    const perLa = riga.perLa && riga.rpDal ? { ragioneSociale: riga.perLa, rappresentanza: { dal: riga.rpDal, al: riga.rpAl } } : null;
    const trovati = riga.fonte === "proprieta" ? rapportiDelCliente(periodo, [], oggi, perLa) : rapportiDelCliente([], periodo, oggi, perLa);
    if (trovati.length === 0) continue;
    const casa = case_.get(riga.id) ?? { id: riga.id, indirizzo: indirizzo(riga), rapporti: [] };
    casa.rapporti.push(...trovati);
    case_.set(riga.id, casa);
  }
  // I dati di una società solo se la tabella li dà oggi: la rappresenta oggi.
  const societa: SocietaVista[] = (letto?.societa ?? []).flatMap((x) =>
    decidi(VOCE_DELLA_SOCIETA, { ...NESSUNA_FONTE, rappresenta: x.suoi }, oggi)
      ? [
          {
            id: x.id,
            ragioneSociale: x.ragioneSociale,
            partitaIva: x.partitaIva,
            sede: indirizzoBreve({ via: x.via, civico: x.civico, interno: null, comune: x.comune }),
            rappresentanti: x.rappresentanti.map((r) => ({ nome: r.nome, dal: r.dal, al: r.al, documento: documentoDi(r), documentoDel: r.documentoDel })),
          },
        ]
      : [],
  );
  const suoi: Fonti = { ...NESSUNA_FONTE, laPersona: true };
  return { case: [...case_.values()], societa, suoi: risposte(vociDi("persona"), suoi, oggi) };
}

export type LocazioneVista = { id: string; dal: string | null; al: string | null; risposte: Risposta[] };
export type CasaDaVicino = CasaVista & { dellaCasa: Risposta[]; locazioni: LocazioneVista[] };

// Le società che il cliente rappresenta o ha rappresentato, con i loro rapporti con questa casa: le proprietà e gli
// inquilini, questi con la loro locazione.
type SocietaDellaCasa = {
  ragioneSociale: string;
  rappresentanza: Periodo;
  proprieta: Periodo[];
  inquilino: (Periodo & { locazioneId: string })[];
};
type RigaDellaCasa = Indirizzo & {
  id: string;
  attiva: boolean;
  proprieta: Periodo[] | null;
  locazioni: { id: string; dal: string | null; al: string | null; inquilino: Periodo[] | null }[] | null;
  societa: SocietaDellaCasa[] | null;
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
        (select json_agg(json_build_object('ragioneSociale', ${ragioneSocialeDi},
            'rappresentanza', json_build_object('dal', rp.dal, 'al', rp.al),
            'proprieta', coalesce((select json_agg(json_build_object('dal', r.dal, 'al', r.al)) from proprieta r
              where r.casa_id = c.id and r.societa_id = rp.societa_id), '[]'),
            'inquilino', coalesce((select json_agg(json_build_object('dal', r.dal, 'al', r.al, 'locazioneId', l.id))
              from inquilino r join locazione l on l.id = r.locazione_id
              where l.casa_id = c.id and r.societa_id = rp.societa_id), '[]')))
          from rappresentante rp where rp.persona_id = ${chi.personaId}) as societa,
        ${attivaOggi(oggi)} as attiva
      from casa c where c.id = ${casaId}`)
  ).rows;
  if (!riga) return null;
  const proprieta = riga.proprieta ?? [];
  const locazioni = riga.locazioni ?? [];
  const delleSocieta = riga.societa ?? [];
  const periodo = (p: Periodo): Periodo => ({ dal: p.dal, al: p.al });
  const perLeSocieta = (locazioneId: string | null): PerLaSocieta[] =>
    delleSocieta.map((x) => ({
      rappresentanza: x.rappresentanza,
      proprieta: x.proprieta,
      inquilino: x.inquilino.filter((i) => locazioneId === null || i.locazioneId === locazioneId).map(periodo),
    }));
  const fontiDellaCasa: Fonti = {
    ...NESSUNA_FONTE,
    proprieta,
    inquilino: locazioni.flatMap((l) => l.inquilino ?? []),
    casaAttiva: riga.attiva,
    perLeSocieta: perLeSocieta(null),
  };
  const dellaCasa = risposte(vociDi("casa", "incarico"), fontiDellaCasa, oggi);
  const viste = locazioni.flatMap((l) => {
    const fonti: Fonti = {
      ...NESSUNA_FONTE,
      proprieta,
      inquilino: l.inquilino ?? [],
      locazioneFinita: l.al !== null && l.al < oggi,
      casaAttiva: riga.attiva,
      perLeSocieta: perLeSocieta(l.id),
    };
    const qui = risposte(vociDi("locazione"), fonti, oggi);
    // Delle locazioni che non vede, nemmeno le date.
    return qui.some((r) => r.permesso) ? [{ id: l.id, dal: l.dal, al: l.al, risposte: qui }] : [];
  });
  if (!dellaCasa.some((r) => r.permesso) && viste.length === 0) return null;
  const rapporti = [
    ...rapportiDelCliente(proprieta, fontiDellaCasa.inquilino, oggi),
    ...delleSocieta.flatMap((x) =>
      rapportiDelCliente(x.proprieta, x.inquilino.map(periodo), oggi, { ragioneSociale: x.ragioneSociale, rappresentanza: x.rappresentanza }),
    ),
  ];
  return { id: riga.id, indirizzo: indirizzo(riga), rapporti, dellaCasa, locazioni: viste };
}

// Quello che vede l'operatore, in tutte le case e per tutte le persone della sua agenzia.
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

