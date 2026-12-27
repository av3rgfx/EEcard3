// La contabile di chi abita (pezzo 7, sessione 7h): ciò che serve sia al server sia alla pagina.
import { CI_METTE_TROPPO, DELLA_FILA, type Rifiuto } from "./contabile.ts";
import { DELLE_FOTO } from "./foto.ts";

// «Non è arrivato» arriva con il pezzo 9, «arrivato a ƎE» con il 17-bis.
export const RISPOSTE_ALLA_CONTABILE = ["arrivato", "di-meno", "gia-confermato"] as const;
export type RispostaAllaContabile = (typeof RISPOSTE_ALLA_CONTABILE)[number];

// Le stesse regole della contabile di ƎE (contabile.ts), dette a chi ha fatto il bonifico: che cosa non va e che cosa fare. Il server prende già
// le foto (sessione 7j); la pagina le chiede dalla 7k, e fino ad allora dice di no.
export function rifiutoPerChiAbita(perche: Rifiuto): string {
  switch (perche) {
    case "non-pdf":
      return "Questo file non è un PDF. Serve la contabile in PDF, com'è scaricata dall'app o dal sito della banca: una foto o una schermata per ora non vanno bene.";
    case "non-si-apre":
      return "Questo file non si apre: è rovinato, o protetto da una password. Scaricalo di nuovo dalla banca.";
    case "ci-mette-troppo":
      return CI_METTE_TROPPO;
    case "troppo-grande":
      return "Questo file è troppo grande: al massimo 20 MB. Serve solo la contabile di questo bonifico.";
    case "troppe-pagine":
      return "Questo file è troppo lungo: al massimo 20 pagine. Serve solo la contabile di questo bonifico.";
    case "troppi-insieme":
    case "troppa-coda":
      return DELLA_FILA[perche];
    default:
      return DELLE_FOTO[perche];
  }
}

// Perché un file buono non si salva: qualcosa è cambiato mentre la pagina era aperta, o su un altro telefono. «mesi»: quelli di cui si parla.
export type PercheNonSiSalva =
  | { esito: "gia-pagato"; mesi: string[]; scritto: { il: string; importo: number; aChi: string | null; chi: string | null } }
  | { esito: "gia-mandata"; mesi: string[] }
  | { esito: "gia-risposta"; mesi: string[]; chi: string }
  | { esito: "cambiato"; mesi: string[] }
  | { esito: "troppe"; mesi: string[] };
// Quante ne manda una persona in un giorno: ogni file resta per sempre, e cambiarla senza fine riempirebbe il database.
export const CONTABILI_AL_GIORNO = 20;

// Dove si apre il file. Chi può lo decide la strada, ogni volta.
export const fileDellaContabile = (id: string) => `/contabili/${id}/contabile.pdf`;
export const fileDellaContabilePerEE = (id: string) => `/lavoro/contabili/${id}/contabile.pdf`;
// Il nome del file lo sceglie Connetto: quello di chi l'ha caricato non si salva.
export const nomeDelFile = (mesi: readonly string[]) => `Contabile-${mesi.length > 1 ? `${mesi[0]?.slice(0, 7) ?? ""}-${mesi.at(-1)?.slice(0, 7) ?? ""}` : (mesi[0]?.slice(0, 7) ?? "")}`;

// Nella scheda della casa di ƎE: di chi è, per quali mesi, e a che punto è. «pagata»: i suoi mesi sono pagati per un'altra strada. «ferma»: chi
// la riceveva non può più confermare quei mesi.
export type ContabileInScheda = { id: string; di: string; a: string; inviata: string; mesi: string[]; risposto: string | null; stato: "da-confermare" | "sostituita" | "pagata" | "ferma" | RispostaAllaContabile };
export function statoPerEE({ stato, risposto, a }: Pick<ContabileInScheda, "stato" | "risposto" | "a">, quando: (giorno: string) => string): string {
  const il = risposto ? ` ${quando(risposto)}` : "";
  switch (stato) {
    case "da-confermare":
      return `Da confermare: aspetta ${a}`;
    case "sostituita":
      return "Sostituita da una più nuova";
    case "pagata":
      return "Chiusa: il canone è pagato";
    case "ferma":
      return `Non aspetta più: ${a} non può confermare`;
    case "arrivato":
      return `Soldi arrivati, scritto${il}`;
    case "di-meno":
      return `Arrivata una parte, scritto${il}`;
    case "gia-confermato":
      return `${a} ha risposto${il}: soldi già confermati`;
  }
}
