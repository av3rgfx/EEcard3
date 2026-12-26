import { ilGiorno } from "../guardiano/parole.ts";
import { pochiGiorni, stessoMese } from "./bonifico.ts";
import { nomeDeiMesi } from "./correzione.ts";
import { euro } from "./importi.ts";

// «Ricevuto» e «È arrivato di meno» di chi riceve il canone sul suo conto (pezzo 7, sessione 7e; PRODUCT.md §10.3; scelte A–C del
// ticket .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md; ARCHITECTURE.md, «Esiti della sessione 7e»): «questi soldi
// li ho già contati?» e le parole. Niente database: le stesse funzioni per la pagina e per il server, che decide (arrivo.server.ts).

// Che cosa è già scritto. «confermati»: arrivati a chi possiede; «mandati»: il bonifico di una consegna di ƎE; «a-ee»: arrivati a ƎE.
export type SoldiGiaScritti = {
  id: string;
  come: "confermati" | "mandati" | "a-ee";
  // Il giorno che si dice: quello del bonifico di ƎE o dell'incasso; per i «confermati», quando sono stati scritti.
  giorno: string;
  // Il giorno in cui sono stati scritti, a Roma.
  scritto: string;
  importo: number;
  mesi: string[];
  // Vuoto per i «mandati»: una consegna può essere di più affitti.
  locazioneId: string | null;
  // Li ha avuti chi conferma adesso; li ha scritti ƎE.
  aLui: boolean;
  daEE: boolean;
};

// Quelli che potrebbero essere gli stessi soldi, e per cui serve «Sono altri soldi»: quel mese ne ha già, di chiunque e di qualunque
// giorno; oppure li ha avuti chi conferma, scritti da meno di 20 giorni o, con la stessa cifra, nello stesso mese del calendario. Il
// giorno della banca qui non si chiede: si confrontano sempre quelli in cui sono stati scritti (scelta C).
export const forseGiaConfermati = (scritti: readonly SoldiGiaScritti[], { locazioneId, mesi, importo, oggi }: { locazioneId: string; mesi: readonly string[]; importo: number | null; oggi: string }) =>
  scritti.filter(
    (s) =>
      (s.locazioneId === locazioneId && s.mesi.some((m) => mesi.includes(m))) ||
      (s.aLui && (pochiGiorni(s.scritto, oggi) || (s.importo === importo && stessoMese(s.scritto, oggi)))),
  );

const nelGiorno = (giorno: string, oggi: string) => ilGiorno(giorno).replace(giorno.slice(0, 4) === oggi.slice(0, 4) ? / \d{4}$/ : /$^/, "");
const perI = (mesi: readonly string[]) => (mesi.length > 0 ? ` per ${nomeDeiMesi([...mesi]).toLowerCase()}` : "");
// «Hai già confermato 1.275,00 € per marzo, il 1° aprile.» «societa»: per chi la rappresenta i soldi sono della società.
export function soldiGiaInParole(s: SoldiGiaScritti, oggi: string, societa: string | null = null): string {
  const quanto = `${euro(s.importo)}${perI(s.mesi)}, ${nelGiorno(s.giorno, oggi)}`;
  if (s.come === "mandati") return `ƎE ${societa ? `ha mandato a ${societa}` : "ti ha mandato"} con bonifico ${quanto}.`;
  if (s.come === "a-ee") return `Sono già arrivati a ƎE ${quanto}.`;
  if (!s.aLui) return `Sono già arrivati a un altro proprietario ${quanto}.`;
  if (s.daEE) return `ƎE ha già scritto che ${societa ? `sono arrivati a ${societa}` : "ti sono arrivati"} ${quanto}.`;
  return `${societa ? "Sono già confermati" : "Hai già confermato"} ${quanto}.`;
}
