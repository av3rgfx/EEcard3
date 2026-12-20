// La partita IVA di una società (scelta dell'agente A del pezzo 2-bis, ticket
// .scratch/casa-di-una-societa/01-revisione-societa.md): 11 cifre, l'ultima di controllo. Si accetta scritta come capita,
// con o senza «IT» davanti e con gli spazi, e si salva con le sole cifre. La stessa regola la controlla il database
// (funzione partita_iva_valida, migrazione 0013): qui serve per dire al foglio quale campo correggere.
// La regola dell'Agenzia delle Entrate: le cifre al posto dispari si sommano; quelle al posto pari si raddoppiano,
// togliendo 9 se superano 9; la cifra di controllo è quella che porta la somma a finire per zero. Il codice dell'ufficio
// (cifre 8–10) non si controlla: una partita IVA cessata o non ancora attiva si vede solo all'Agenzia.

export type ErroreDellaPartitaIva = "manca" | "cifre" | "controllo";

// Senza spazi e senza «IT» davanti, come si salva.
const senzaSpaziNeIT = (scritta: string) => scritta.replace(/\s+/g, "").replace(/^it/i, "");

export function leggiPartitaIva(scritta: string): { partitaIva: string } | { errore: ErroreDellaPartitaIva } {
  const pulita = senzaSpaziNeIT(scritta);
  if (scritta.trim() === "") return { errore: "manca" };
  if (!/^\d{11}$/.test(pulita)) return { errore: "cifre" };
  let somma = 0;
  for (let i = 0; i < 11; i++) {
    const cifra = Number(pulita[i]);
    const doppia = cifra * 2 > 9 ? cifra * 2 - 9 : cifra * 2;
    somma += i % 2 === 0 ? cifra : doppia;
  }
  return somma % 10 === 0 ? { partitaIva: pulita } : { errore: "controllo" };
}

// Nella ricerca dell'operatore (sessione 2-bis b): una partita IVA si cerca solo intera, 11 cifre con o senza «IT» e gli
// spazi. Anche con la cifra di controllo sbagliata è una partita IVA, non un indirizzo: non trova niente e non propone
// «Nuova casa».
export function partitaIvaCercata(scritto: string): string | null {
  const pulita = senzaSpaziNeIT(scritto);
  return /^\d{11}$/.test(pulita) ? pulita : null;
}
