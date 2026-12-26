import type { RouteConfigEntry } from "@react-router/dev/routes";
import pg from "pg";
import tetti from "./tetti-velocita.json" with { type: "json" };

// Controlli di velocità (ARCHITECTURE.md, «Velocità con molti utenti»; docs/rules/BACKEND.md). Per ogni pagina
// principale, sui dati grandi: richieste al database entro il tetto misurato quando la pagina nasce; nessuna lettura
// intera di una tabella grande; tempo mediano di 5 giri, dopo uno di riscaldamento, entro 3 volte il riferimento e mai
// oltre 1 secondo. Alzare un tetto in tetti-velocita.json è una modifica ai controlli: aspetta l'utente.

// «cliente»: la pagina si misura con un cliente entrato (il controllo entra prima con il codice, come Luca).
// «lavoro»: con un operatore entrato (il controllo crea prima la sua passkey da un invito, come Sara).
// «rimanda»: l'indirizzo non è una pagina ma porta altrove (l'indirizzo base, DESIGN.md): risponde 302, non 200.
// «invio»: si misura l'invio della pagina come lo fa la pagina stessa (ai dati, con i campi dopo «?» nel corpo, come la
// ricerca dell'operatore, che non mette mai il testo nell'indirizzo), non la sua lettura.
// «nonTrovata»: l'indirizzo è quello di una pagina che non c'è («/lavoro/*», sessione 2c): risponde 404, non 200, e si
// misura con «/lavoro/non-esiste». Così anche l'indirizzo che riceve la contabile (sessione 6e), aperto come una pagina.
// «daVedere»: il benvenuto (sessione 4b), che si apre una volta sola: prima di ogni giro torna da vedere, fuori dal conto.
// «statoDaVedere»: la prima apertura del mese (sessione 4c), che scrive la riga delle misure: prima di ogni giro si
// toglie, fuori dal conto.
// «delModulo»: l'anteprima della consegna (sessione 6c), un file che si chiede con i campi della pagina, letti prima.
// «conBonifico»: la contabile di un bonifico (sessione 6e), con un file di 1 MB. Una richiesta in più
// degli altri file: prima quanto pesa, poi il file un pezzo per volta, per non tenerlo intero in memoria.
// «conArrivi»: chi riceve il canone sul suo conto (sessione 7e), con anni di soldi arrivati e dei mesi da confermare: il cliente
// delle altre pagine non ne ha nessuno, e il controllo sarebbe verde senza guardare niente. Con «lavoro» la casa che ne ha di più
// (sessione 7f): quella delle altre pagine è di un cliente qualunque, e può pagare in agenzia.
// «conContabili»: chi abita e ha mandato più contabili (sessione 7h), con una che aspetta. Il file che apre pesa 1 MB, come sopra.
export type Tetto = {
  richieste: number;
  riferimentoMs: number;
  cliente?: boolean;
  lavoro?: boolean;
  rimanda?: boolean;
  invio?: boolean;
  nonTrovata?: boolean;
  daVedere?: boolean;
  statoDaVedere?: boolean;
  delModulo?: boolean;
  conBonifico?: boolean;
  conArrivi?: boolean;
  conContabili?: boolean;
};
export const TETTI: Readonly<Record<string, Tetto>> = tetti;

// Ogni tabella conta come grande, così una tabella nuova è controllata da sé (canoni, ricevute…). Restano fuori solo
// quelle che non crescono con le case: una per agenzia o una riga per operatore.
export const TABELLE_PICCOLE = ["agenzia", "account_di_lavoro"];

export const tettoDelTempo = (riferimentoMs: number) => Math.min(3 * riferimentoMs, 1000);

type Richiesta = { testo: string; valori: unknown[]; preparata: boolean };
export type Misura = { richiestePerGiro: number[]; medianaMs: number; lettureIntere: string[] };

// Conta le richieste di tutti i collegamenti di pg in questo processo, quelle della pagina e solo quelle.
async function conRichiesteContate(pagina: () => Promise<unknown>) {
  const viste: Richiesta[] = [];
  const prototipo = pg.Client.prototype as unknown as { query: (...argomenti: unknown[]) => unknown };
  const originale = prototipo.query;
  prototipo.query = function (this: unknown, ...argomenti: unknown[]) {
    const [primo, secondo] = argomenti;
    // pg accetta i valori nella configurazione o come secondo argomento (Drizzle li passa così).
    const config: { name?: string; text?: string; values?: unknown } = typeof primo === "string" ? { text: primo } : (primo as { name?: string; text?: string; values?: unknown });
    const valori = config.values ?? secondo;
    viste.push({ testo: config.text ?? "", valori: Array.isArray(valori) ? valori : [], preparata: Boolean(config.name) });
    return originale.apply(this, argomenti);
  };
  const inizio = performance.now();
  try {
    await pagina();
  } finally {
    prototipo.query = originale;
  }
  return { viste, ms: performance.now() - inizio };
}

type Piano = { "Node Type"?: string; "Relation Name"?: string; Schema?: string; Plans?: Piano[] };
const tabelleLetteIntere = (piano: Piano): string[] => [
  ...(piano["Node Type"] === "Seq Scan" && piano.Schema === "public" && piano["Relation Name"] ? [piano["Relation Name"]] : []),
  ...(piano.Plans ?? []).flatMap(tabelleLetteIntere),
];

// Il piano di PostgreSQL di ogni richiesta che legge: una «Seq Scan» su una tabella grande dei nostri dati (non
// quelle interne di PostgreSQL) è una lettura intera. Di una richiesta preparata si guarda anche il piano che vale per tutti i
// valori: PostgreSQL può passare a quello dalla sesta apertura sullo stesso collegamento (sessione 7e).
async function lettureIntere(pool: pg.Pool, richieste: Richiesta[]) {
  const trovate = new Set<string>();
  for (const { testo, valori, preparata } of richieste) {
    if (!/^\s*(select|with|update|delete)\b/i.test(testo)) continue;
    const piani = [await pool.query<{ "QUERY PLAN": { Plan: Piano }[] }>(`explain (format json, verbose) ${testo}`, valori)];
    if (preparata) piani.push(await pool.query(`explain (format json, verbose, generic_plan) ${testo}`));
    for (const tabella of piani.flatMap((p) => tabelleLetteIntere(p.rows[0]?.["QUERY PLAN"][0]?.Plan ?? {}))) {
      if (!TABELLE_PICCOLE.includes(tabella)) trovate.add(tabella);
    }
  }
  return [...trovate].sort();
}

// «prima» prepara ogni giro (per esempio il benvenuto di nuovo da vedere) e non conta, né richieste né tempo.
export async function misura(pool: pg.Pool, pagina: () => Promise<unknown>, giri = 5, prima?: () => Promise<unknown>): Promise<Misura> {
  await prima?.();
  await pagina(); // riscaldamento
  const misure = [];
  for (let n = 0; n < giri; n += 1) {
    await prima?.();
    misure.push(await conRichiesteContate(pagina));
  }
  const tempi = misure.map((m) => m.ms).sort((a, b) => a - b);
  return {
    richiestePerGiro: misure.map((m) => m.viste.length),
    medianaMs: tempi[Math.floor(tempi.length / 2)] ?? 0,
    lettureIntere: await lettureIntere(pool, misure[0]?.viste ?? []),
  };
}

// Cosa fa diventare rosso il controllo: nessun problema vuol dire verde.
export function giudica(esito: Misura, tetto: Tetto): string[] {
  const problemi: string[] = [];
  const richieste = Math.max(...esito.richiestePerGiro);
  if (richieste > tetto.richieste) {
    problemi.push(`${String(richieste)} richieste al database, oltre il tetto di ${String(tetto.richieste)}`);
  }
  for (const tabella of esito.lettureIntere) problemi.push(`lettura intera della tabella ${tabella}`);
  const limite = tettoDelTempo(tetto.riferimentoMs);
  if (esito.medianaMs > limite) {
    problemi.push(`tempo ${esito.medianaMs.toFixed(0)} ms, oltre il tetto di ${limite.toFixed(0)} ms`);
  }
  return problemi;
}

const percorsi = (voci: RouteConfigEntry[], sopra = ""): string[] =>
  voci.flatMap((voce) => {
    const qui = voce.path ? `${sopra}/${voce.path}`.replace(/\/+/g, "/") : sopra;
    return [...(voce.index ? [qui || "/"] : voce.path ? [qui] : []), ...percorsi(voce.children ?? [], qui)];
  });

// Ogni pagina nasce con il suo tetto: una pagina senza tetto fa diventare rosso il controllo. Una pagina di ricerca si
// misura con una ricerca vera, scritta dopo «?» nel suo tetto e mandata con l'invio («/lavoro/cerca?q=Colombo»). Un «?» in
// fondo, invece, è della pagina: «/cosa-vedi/:casa?» si apre anche senza la casa.
const coperte = new Set(Object.keys(TETTI).map((percorso) => percorso.replace(/\?.+$/, "")));
export const pagineSenzaTetto = (pagine: RouteConfigEntry[]) => percorsi(pagine).filter((p) => !coperte.has(p));
