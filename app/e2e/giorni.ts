import { giornoConIlPrimo } from "../src/guardiano/parole.ts";

// I giorni delle storie contati da oggi, a Roma: le prove nel browser usano l'orologio vero e devono valere in ogni mese.
// Il «1° febbraio 2027» di docs/storie-di-prova.md è qui il primo del mese prossimo, che è sempre dopo oggi; quando la
// storia accade proprio quel giorno, l'app si accende con l'orologio spostato (accendiAllOra in aiuto.ts), mai indietro:
// il database conta sempre con l'orologio vero.
export const OGGI = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date());
export const piuGiorni = (giorno: string, n: number) => new Date(Date.parse(`${giorno}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const giorniFa = (n: number) => piuGiorni(OGGI, -n);
export const PRIMO = `${piuGiorni(`${OGGI.slice(0, 7)}-01`, 31).slice(0, 7)}-01`;

// Quel giorno a quell'ora di Roma, d'inverno o d'estate, com'è scritta per OROLOGIO.
export function alleOre(giorno: string, ora: string) {
  const aRoma = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });
  const trovata = ["+01:00", "+02:00"].map((fuso) => `${giorno}T${ora}:00${fuso}`).find((t) => aRoma.format(new Date(t)) === ora);
  if (!trovata) throw new Error(`${giorno} non ha le ${ora}`);
  return trovata;
}

// Le parole delle date: «1° febbraio 2027», «febbraio 2027», «Febbraio» e «venerdì 5».
export const inLettere = giornoConIlPrimo;
export { ilGiorno } from "../src/guardiano/parole.ts";
const conLe = (parti: Intl.DateTimeFormatOptions) => (giorno: string) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", ...parti }).format(new Date(`${giorno}T00:00:00Z`));
export const meseEAnno = conLe({ month: "long", year: "numeric" });
export const ilMese = (giorno: string) => conLe({ month: "long" })(giorno).replace(/^./, (l) => l.toUpperCase());
export const conIlNome = (giorno: string) => `${conLe({ weekday: "long" })(giorno)} ${String(Number(giorno.slice(8)))}`;
