// Le parole della ricerca dell'operatore, uguali per il server e per la pagina (scelta dell'agente A del pezzo 2, ticket
// .scratch/attivazione-in-ufficio/01-revisione-attivazione.md): senza maiuscole né accenti, ogni parola scritta è l'inizio
// di una parola del nome o dell'indirizzo, in qualsiasi ordine; «via», «viale», «piazza», «int.» si scrivono o no.
// Il database spezza le parole con la funzione parole_di_ricerca (migrazione 0010); qui solo per evidenziare la parte
// trovata.
import { leggiRecapito } from "../accesso/recapiti.ts";
import { codiceDellaTesseraCercato } from "../clienti/tessera.ts";
import { partitaIvaCercata } from "./partita-iva.ts";

export const FACOLTATIVE = ["via", "viale", "piazza", "piazzale", "corso", "vicolo", "largo", "int", "interno"];

// Quello che arriva dalla ricerca e da «Aperti di recente» (src/routes/lavoro-cerca.tsx). Le società, con la partita IVA
// e le case sotto la ragione sociale, dalla 2-bis a negli «Aperti di recente» (scelta I del pezzo 2-bis) e dalla 2-bis b
// nel gruppo «Società» della ricerca, fra «Persone» e «Case» (proposta 4).
export type PersonaInElenco = { id: string; nome: string; cognome: string; riga: string };
export type SocietaInElenco = { id: string; ragioneSociale: string; riga: string };
export type CasaTrovata = { id: string; indirizzo: string; chi: string };
export type Ricerca = {
  persone: PersonaInElenco[];
  altrePersone: boolean;
  societa: SocietaInElenco[];
  altreSocieta: boolean;
  case: CasaTrovata[];
  altreCase: boolean;
};
// «Aperti di recente»: persone e case, dalla più recente (sessione 2b), e le società (2-bis a).
export type ApertoDiRecente = ({ tipo: "persona" } & PersonaInElenco) | ({ tipo: "societa" } & SocietaInElenco) | ({ tipo: "casa" } & CasaTrovata);

// «Nessuna casa per «…». Nuova casa» solo in fondo a una ricerca senza risultati, e non per un'email, un cellulare, una
// partita IVA o il codice di una tessera: lì una casa nuova non c'entra (DESIGN.md, «Attivazione», «come nasce una casa»).
export const nuovaCasaDallaRicerca = (trovati: Ricerca & { scritto: string }) =>
  trovati.persone.length + trovati.societa.length + trovati.case.length === 0 &&
  leggiRecapito(trovati.scritto) === null &&
  partitaIvaCercata(trovati.scritto) === null &&
  codiceDellaTesseraCercato(trovati.scritto) === null;

// Abbastanza da cercare: almeno due lettere o cifre.
export const daCercare = (scritto: string) => scritto.replace(/[^\p{L}\p{N}]/gu, "").length >= 2;

// Come testo_di_ricerca nel database: via i segni che si staccano dalla lettera, poi le lettere che non si scompongono.
const SENZA_SEGNI: Record<string, string> = { ł: "l", ø: "o", đ: "d", ı: "i", ß: "s", æ: "a", œ: "o", ħ: "h", ŀ: "l" };
const senzaAccenti = (testo: string) =>
  testo
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[łøđıßæœħŀ]/gu, (lettera) => SENZA_SEGNI[lettera] ?? lettera);

export function paroleScritte(scritto: string): string[] {
  // Una partita IVA si cerca intera (sessione 2-bis b), anche scritta a pezzi: si evidenzia intera, non i suoi pezzi.
  const partitaIva = partitaIvaCercata(scritto);
  if (partitaIva) return [partitaIva];
  // Il codice di una tessera non è scritto nei risultati: le sue cifre evidenzierebbero un civico che non c'entra.
  if (codiceDellaTesseraCercato(scritto)) return [];
  return [...new Set(senzaAccenti(scritto).split(/[^\p{L}\p{N}]+/u))].filter((p) => p && !FACOLTATIVE.includes(p));
}

// Il testo diviso nei pezzi trovati e no: di ogni parola, l'inizio più lungo fra quelli scritti.
export function pezziTrovati(scritto: string, parole: string[]) {
  const testo = scritto.normalize("NFC");
  const pezzi: { testo: string; trovato: boolean }[] = [];
  let fine = 0;
  for (const m of testo.matchAll(/[\p{L}\p{N}]+/gu)) {
    const parola = senzaAccenti(m[0]);
    const lunghezza = Math.max(0, ...parole.filter((p) => parola.startsWith(p)).map((p) => p.length));
    if (lunghezza === 0) continue;
    if (m.index > fine) pezzi.push({ testo: testo.slice(fine, m.index), trovato: false });
    pezzi.push({ testo: testo.slice(m.index, m.index + lunghezza), trovato: true });
    fine = m.index + lunghezza;
  }
  if (fine < testo.length) pezzi.push({ testo: testo.slice(fine), trovato: false });
  return pezzi;
}

// I conteggi della ricerca: «1 persona», «1 persona e 2 case», «1 persona, 1 società e 2 case», solo i gruppi con
// qualcosa (sessione 2-bis b). Oltre i risultati mostrati dicono «più di 10»: «10 persone» sarebbe falso (dati limite,
// fine del pezzo 2).
const quante = (n: number, una: string, tante: string) => `${String(n)} ${n === 1 ? una : tante}`;
const almeno = (n: number, altre: boolean, una: string, tante: string) => (altre ? `più di ${String(n)} ${tante}` : quante(n, una, tante));
const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);
export function conteggioDeiGruppi(gruppi: { n: number; altre: boolean; una: string; tante: string }[]): string {
  const parti = gruppi.filter((g) => g.n > 0).map((g) => almeno(g.n, g.altre, g.una, g.tante));
  const ultima = parti.pop() ?? "";
  return maiuscola(parti.length > 0 ? `${parti.join(", ")} e ${ultima}` : ultima);
}

// Oltre 10 società trovate (sessione 2-bis b), nella barra, nella pagina senza JavaScript e nel foglio della casa.
export const ALTRE_SOCIETA = "Ce ne sono altre: scrivi anche un'altra parola o la partita IVA per trovare meno società.";
