// Le parole della ricerca dell'operatore, uguali per il server e per la pagina (scelta dell'agente A del pezzo 2, ticket
// .scratch/attivazione-in-ufficio/01-revisione-attivazione.md): senza maiuscole né accenti, ogni parola scritta è l'inizio
// di una parola del nome o dell'indirizzo, in qualsiasi ordine; «via», «viale», «piazza», «int.» si scrivono o no.
// Il database spezza le parole con la funzione parole_di_ricerca (migrazione 0010); qui solo per evidenziare la parte
// trovata.
import { leggiRecapito } from "../accesso/recapiti.ts";

export const FACOLTATIVE = ["via", "viale", "piazza", "piazzale", "corso", "vicolo", "largo", "int", "interno"];

// Quello che arriva dalla ricerca e da «Aperti di recente» (src/routes/lavoro-cerca.tsx).
export type PersonaInElenco = { id: string; nome: string; cognome: string; riga: string };
export type CasaTrovata = { id: string; indirizzo: string; chi: string };
export type Ricerca = { persone: PersonaInElenco[]; altrePersone: boolean; case: CasaTrovata[]; altreCase: boolean };
// «Aperti di recente»: persone e case, dalla più recente (sessione 2b), e dalla 2-bis a le società, con la partita IVA e
// le case sotto la ragione sociale (scelta I del pezzo 2-bis).
export type SocietaInElenco = { id: string; ragioneSociale: string; riga: string };
export type ApertoDiRecente = ({ tipo: "persona" } & PersonaInElenco) | ({ tipo: "societa" } & SocietaInElenco) | ({ tipo: "casa" } & CasaTrovata);

// «Nessuna casa per «…». Nuova casa» solo in fondo a una ricerca senza risultati, e non per un'email o un cellulare: lì
// una casa nuova non c'entra (DESIGN.md, «Attivazione», «come nasce una casa»).
export const nuovaCasaDallaRicerca = (trovati: Ricerca & { scritto: string }) =>
  trovati.persone.length + trovati.case.length === 0 && leggiRecapito(trovati.scritto) === null;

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
