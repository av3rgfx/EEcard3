import type { Permesso, Rapporto } from "./tabella.ts";

// Le parole delle pagine «Cosa vedi» (provvisorie, 1.5): le risposte del guardiano dette a chi legge, senza il genere
// della persona, che Connetto non sa ancora (forma per ruolo e saluti, pezzo 2). Niente database: va anche nel browser.

const lungo = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
// «2016-03-01» → «1 marzo 2016». Una data ancora «da inserire» (la casa in preparazione) lo dice.
export const giorno = (data: string | null) => (data === null ? "una data da inserire" : lungo.format(new Date(`${data}T00:00:00Z`)));

// Le parole della tabella (§10.7) sono in terza persona; a chi legge si parla con il tu.
const ALLA_SECONDA: [RegExp, string][] = [
  [/\bil verbale suo\b/, "il tuo verbale"],
  [/\bil suo\b/, "il tuo"],
  [/\bi suoi\b/, "i tuoi"],
  [/\ble sue\b/, "le tue"],
  [/\blo riguardano\b/, "ti riguardano"],
];
const allaSeconda = (testo: string) => ALLA_SECONDA.reduce((t, [da, a]) => t.replace(da, a), testo);
const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);

export function risposta(permesso: Permesso | null, { tu = true } = {}) {
  if (!permesso) return "No";
  const come = maiuscola(tu ? allaSeconda(permesso.come) : permesso.come);
  const lettura = permesso.solaLettura ? `${come}, in sola lettura` : come;
  return permesso.finoAl ? `${lettura} fino al ${giorno(permesso.finoAl)}` : lettura;
}

export function rapporto(r: { rapporto: Rapporto; dal: string | null; al: string | null; finoAl: string | null }) {
  const fino = r.al ? ` al ${giorno(r.al)}` : "";
  switch (r.rapporto) {
    case "proprietario":
      return `Proprietà dal ${giorno(r.dal)}${fino}`;
    case "inquilino":
      return `In affitto dal ${giorno(r.dal)}${fino}`;
    case "ex-inquilino":
      return `In affitto fino al ${giorno(r.al ?? r.dal)}: il tuo contratto e le tue ricevute restano da leggere${r.finoAl ? ` fino al ${giorno(r.finoAl)}` : ""}`;
    default:
      return "";
  }
}
