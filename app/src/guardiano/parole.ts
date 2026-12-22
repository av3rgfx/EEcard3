import type { Permesso } from "./tabella.ts";

// Le parole del guardiano: le sue risposte nella pagina «Cosa vedi» dell'operatore (provvisoria, 1.5), e i giorni e gli
// affitti finiti nelle pagine dei clienti, senza il genere della persona. Niente database: va anche nel browser.

const lungo = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
// «2016-03-01» → «1 marzo 2016». Una data ancora «da inserire» (la casa in preparazione) lo dice.
export const giorno = (data: string | null) => (data === null ? "una data da inserire" : lungo.format(new Date(`${data}T00:00:00Z`)));

// «1° marzo 2026», «15 gennaio 2027»: il primo del mese con il segno, come si scrive in italiano (DESIGN.md, «La casa di
// una società»).
export const giornoConIlPrimo = (data: string) => giorno(data).replace(/^1 /, "1° ");

const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);

// La risposta con le parole della tabella (§10.7), in terza persona: la legge l'operatore.
export function risposta(permesso: Permesso | null) {
  if (!permesso) return "No";
  const come = maiuscola(permesso.come);
  const lettura = permesso.solaLettura ? `${come}, in sola lettura` : come;
  return permesso.finoAl ? `${lettura} fino al ${giorno(permesso.finoAl)}` : lettura;
}

// Un giorno già in parole con la sua preposizione, che si elide solo davanti a «8» e «11».
export function articolato(preposizione: string, detto: string) {
  if (!/^(8|11) /.test(detto)) return `${preposizione} ${detto}`;
  return preposizione === "il" ? `l'${detto}` : `${preposizione}l'${detto}`;
}

// «dal 1° marzo 2026», «dall'11 dicembre 2026»; «al 10 dicembre 2026», «all'8 marzo 2027»; «il 18 dicembre 2026»,
// «l'11 dicembre 2026».
const conArticolo = (preposizione: string, data: string) => articolato(preposizione, giornoConIlPrimo(data));
export const ilGiorno = (data: string) => conArticolo("il", data);
export const delGiorno = (data: string) => conArticolo("del", data);
export const dalGiorno = (data: string) => conArticolo("dal", data);
export const alGiorno = (data: string) => conArticolo("al", data);

// Chi abitava una casa («Case dove abitavi»): fino a quando, e fino a quando può leggere contratto e ricevute (§10.8).
// «perLa»: la società inquilina che rappresenta, se l'affitto era suo.
export function affittoFinito(r: { al: string; finoAl: string; perLa: string | null }) {
  const cosa = r.perLa ? `, per ${r.perLa}: il contratto e le ricevute` : ": il tuo contratto e le tue ricevute";
  return `In affitto fino ${alGiorno(r.al)}${cosa} restano da leggere fino ${alGiorno(r.finoAl)}`;
}
