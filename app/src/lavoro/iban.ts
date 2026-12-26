// L'IBAN (sessione 7d; ticket .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md, proposta 2): si accetta scritto
// come capita, con gli spazi, i trattini e «IBAN» davanti, e si salva con le sole lettere maiuscole e cifre. Ogni IBAN ha due
// cifre di controllo: una cifra copiata male, o due scambiate, si vedono subito. La stessa regola la controlla il database
// (funzione iban_valido, migrazione 0035): qui serve per dire al foglio che cosa correggere. Che il conto sia davvero di quella
// persona non lo dice nessun conto: per questo si chiede con che cosa è stato controllato.
export type ErroreDellIban = { errore: "manca" | "forma" | "controllo" } | { errore: "lunghezza"; quanti: number };

// Italia e San Marino: 27 caratteri, il controllo della banca, ABI, CAB e il numero del conto.
const ITALIANO = /^(IT|SM)\d{2}[A-Z]\d{10}[A-Z0-9]{12}$/;
export const CARATTERI_DELL_IBAN = 27;

export function leggiIban(scritto: string): { iban: string } | ErroreDellIban {
  const pulito = scritto.slice(0, 200).replace(/[\s.\-–]+/g, "").toUpperCase().replace(/^IBAN:?/, "");
  if (pulito === "") return { errore: "manca" };
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(pulito)) return { errore: "forma" };
  if (/^(IT|SM)/.test(pulito) && pulito.length !== CARATTERI_DELL_IBAN) return { errore: "lunghezza", quanti: pulito.length };
  if (!/^.{15,34}$/.test(pulito) || (/^(IT|SM)/.test(pulito) && !ITALIANO.test(pulito))) return { errore: "forma" };
  let resto = 0;
  // Le prime quattro in fondo, le lettere come numeri da 10 a 35, e il resto della divisione per 97 deve essere 1.
  for (const c of pulito.slice(4) + pulito.slice(0, 4)) for (const cifra of String(parseInt(c, 36))) resto = (resto * 10 + Number(cifra)) % 97;
  return resto === 1 ? { iban: pulito } : { errore: "controllo" };
}

// A gruppi di quattro, come sulle carte della banca.
export const aGruppi = (iban: string) => iban.match(/.{1,4}/g)?.join(" ") ?? iban;
