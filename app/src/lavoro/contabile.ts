// La contabile del bonifico con cui ƎE manda i soldi a chi possiede (pezzo 6, sessione 6e; PRODUCT.md §10.3; DESIGN.md,
// «Consegna»; ARCHITECTURE.md, «Documenti, foto e ricevute»): che cosa si accetta e come si dice di no. Le stesse regole nel
// browser, prima di mandare il file, e sul server, che decide (contabile.server.ts). Le foto del foglio sono in foto.ts (sessione 7j).
import { ilGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { DELLE_FOTO, type RifiutoDelleFoto } from "./foto.ts";

export const PESO_DELLA_CONTABILE = 20 * 1024 * 1024;
export const PAGINE_DELLA_CONTABILE = 20;
// Quanto basta leggere per riconoscerla.
export const PRIMI_BYTE = 1024;

// La consegna che ha già questo stesso file.
export type GiaIn = Indirizzo & { giorno: string; numero: number | null; anno: number | null };
export const giaInParole = (g: GiaIn) =>
  `Questo PDF è già la contabile di un'altra consegna: ${g.numero === null ? "" : `n.\u00a0${String(g.numero)}/${String(g.anno)}, `}${ilGiorno(g.giorno)}, ${indirizzoBreve(g)}. Controlla di aver scelto quello giusto.`;

export type Rifiuto = "non-pdf" | "non-si-apre" | "troppo-grande" | "troppe-pagine" | RifiutoDelleFoto;

// Dal contenuto, mai dal nome né da ciò che dichiara il browser. Prima di «%PDF-» possono esserci solo spazi, che qualche
// programma lascia: un file che comincia con altro potrebbe essere due cose insieme.
export function rifiutoSubito(peso: number, inizio: Uint8Array): Rifiuto | null {
  if (peso > PESO_DELLA_CONTABILE) return "troppo-grande";
  return /^\s*%PDF-\d/.test(new TextDecoder().decode(inizio)) ? null : "non-pdf";
}

export function rifiutoInParole(perche: Rifiuto): string {
  switch (perche) {
    case "non-pdf":
      return "Questo file non è un PDF. Serve la contabile in PDF, com'è scaricata dal sito della banca: una foto o una schermata non vanno bene.";
    case "non-si-apre":
      return "Questo PDF non si apre: è rovinato, o protetto da una password. Scarica di nuovo la contabile dal sito della banca.";
    case "troppo-grande":
      return "Questo file pesa più di 20 MB. Serve solo la contabile di questo bonifico, com'è scaricata dal sito della banca.";
    case "troppe-pagine":
      return "Questo PDF ha più di 20 pagine. Serve solo la contabile di questo bonifico.";
    default:
      return DELLE_FOTO[perche];
  }
}

export const doveSiCarica = (casaId: string) => `/lavoro/case/${encodeURIComponent(casaId)}/consegna/contabile`;
