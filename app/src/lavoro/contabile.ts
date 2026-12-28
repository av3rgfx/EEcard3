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
export const giaInParole = (g: GiaIn, fotografata: boolean) =>
  `Questo ${fotografata ? "foglio" : "PDF"} è già la contabile di un'altra consegna: ${g.numero === null ? "" : `n.\u00a0${String(g.numero)}/${String(g.anno)}, `}${ilGiorno(g.giorno)}, ${indirizzoBreve(g)}. Controlla di aver scelto quello giusto.`;

// Qui il file non c'entra: ce ne sono troppi, suoi o di tutti (pdf-da-fuori.server.ts). Le stesse frasi per chi abita, per chi lavora in agenzia
// e per una foto. Nella pagina, dopo un no, il file si sceglie di nuovo.
export type RifiutoDellaFila = "troppi-insieme" | "troppa-coda";
export const DELLA_FILA: Record<RifiutoDellaFila, string> = {
  "troppi-insieme": "Stai già mandando altri file. Aspetta che finiscano, poi scegli di nuovo questo.",
  "troppa-coda": "In questo momento arrivano molti file, e questo non è stato salvato. Sceglilo di nuovo tra qualche minuto.",
};
export type Rifiuto = "non-pdf" | "non-si-apre" | "ci-mette-troppo" | "troppo-grande" | "troppe-pagine" | RifiutoDellaFila | RifiutoDelleFoto;

// Dal contenuto, mai dal nome né da ciò che dichiara il browser. Prima di «%PDF-» possono esserci solo spazi, che qualche
// programma lascia: un file che comincia con altro potrebbe essere due cose insieme.
export function rifiutoSubito(peso: number, inizio: Uint8Array): Rifiuto | null {
  if (peso > PESO_DELLA_CONTABILE) return "troppo-grande";
  return /^\s*%PDF-\d/.test(new TextDecoder().decode(inizio)) ? null : "non-pdf";
}

export const NON_VA_BENE = "Questo file non va bene. Serve il PDF della banca, una schermata dell'app o una foto del foglio.";
// Oltre un secondo e mezzo: un PDF onesto si apre in un decimo (sessione 7j). La stessa frase per tutti e due.
export const CI_METTE_TROPPO = "Questo PDF ci mette troppo ad aprirsi. Scaricalo di nuovo dal sito della banca.";

export function rifiutoInParole(perche: Rifiuto): string {
  switch (perche) {
    case "ci-mette-troppo":
      return CI_METTE_TROPPO;
    case "non-pdf":
      return NON_VA_BENE;
    case "non-si-apre":
      return "Questo PDF non si apre: è rovinato, o protetto da una password. Scarica di nuovo la contabile dal sito della banca.";
    case "troppo-grande":
      return "Questo file pesa più di 20 MB. Serve solo la contabile di questo bonifico, com'è scaricata dal sito della banca.";
    case "troppe-pagine":
      return "Questo PDF ha più di 20 pagine. Serve solo la contabile di questo bonifico.";
    case "troppi-insieme":
    case "troppa-coda":
      return DELLA_FILA[perche];
    default:
      return DELLE_FOTO[perche];
  }
}

export const doveSiCarica = (casaId: string) => `/lavoro/case/${encodeURIComponent(casaId)}/consegna/contabile`;
