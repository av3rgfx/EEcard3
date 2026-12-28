// Una pagina fotografata (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»): che cosa si accetta e come si dice di no. Le stesse
// regole sul server, che decide (foto.server.ts), e per la pagina che le manderà (sessione 7k).
import type { RifiutoDellaFila } from "./contabile.ts";

// Un documento è di al massimo 5 foto: una contabile è un foglio o due. Un PDF della banca arriva a 20 pagine, e non si mescola con le foto.
export const FOTO_DI_UN_DOCUMENTO = 5;
// 2000 × 2000: la pagina riduce ogni foto a 2000 punti sul lato lungo prima di mandarla. Di più, aprirla prenderebbe la memoria di tutti.
export const PUNTI_DELLA_FOTO = 4_000_000;
// Quanto si legge per sapere che cos'è e quant'è grande. Un JPEG fatto dal browser lo dice nei primi 700 byte.
export const INIZIO_DELLA_FOTO = 256 * 1024;
// Quante ne manda una persona in un giorno. Restano fino a due notti, anche quelle già unite: è il massimo che si può accumulare.
export const FOTO_AL_GIORNO = { cliente: 40, lavoro: 200 } as const;

// Di una foto sola, e di un documento fatto con le foto.
export type RifiutoDellaFoto = "non-foto" | "non-si-prepara" | "foto-troppo-grande" | "troppe-oggi" | RifiutoDellaFila;
export type RifiutoDelleFoto = "troppe-foto" | "mescolati";

// Dal contenuto, mai dal nome, e PRIMA di aprirla. Si accetta solo il JPEG che fa un browser: normale, a 8 bit, con uno o tre colori, tutti nella
// prima passata, fino a 4 milioni di punti. I progressivi e quelli in più passate chiedono in memoria la foto intera. Si legge un pezzo dopo
// l'altro come fa chi lo apre, e ciò che non torna si rifiuta: due misure nello stesso file, un pezzo rovinato, la fine dell'inizio che non c'è.
export function rifiutoDaVedere(inizio: Uint8Array): Extract<RifiutoDellaFoto, "non-foto" | "non-si-prepara"> | null {
  const byte = new DataView(inizio.buffer, inizio.byteOffset, inizio.byteLength);
  if (byte.byteLength < 4 || byte.getUint16(0) !== 0xffd8 || byte.getUint8(2) !== 0xff) return "non-foto";
  let colori = 0;
  for (let qui = 2; qui + 4 <= byte.byteLength; ) {
    const lungo = byte.getUint16(qui + 2);
    if (byte.getUint8(qui) !== 0xff || qui + 2 + lungo > byte.byteLength) return "non-si-prepara";
    const pezzo = byte.getUint8(qui + 1);
    if (pezzo === LE_MISURE) {
      if (colori > 0 || lungo < 11) return "non-si-prepara";
      const punti = byte.getUint16(qui + 5) * byte.getUint16(qui + 7);
      colori = byte.getUint8(qui + 9);
      if (byte.getUint8(qui + 4) !== 8 || ![1, 3].includes(colori) || punti === 0 || punti > PUNTI_DELLA_FOTO) return "non-si-prepara";
    } else if (pezzo === LA_PASSATA) {
      return colori > 0 && byte.getUint8(qui + 4) === colori ? null : "non-si-prepara";
    } else if (!SENZA_PUNTI.has(pezzo) && !(pezzo >= 0xe0 && pezzo <= 0xef)) return "non-si-prepara";
    qui += 2 + lungo;
  }
  return "non-si-prepara";
}
const LE_MISURE = 0xc0;
const LA_PASSATA = 0xda;
// Le tabelle e i commenti. Da 0xe0 a 0xef c'è ciò che aggiungono i telefoni, miniatura compresa: si salta intero, e le sue misure non contano.
const SENZA_PUNTI = new Set([0xc4, 0xdb, 0xdd, 0xfe]);

// Dai primi byte: un'immagine che il browser poi apre, o no. «heic»: il formato delle foto dell'iPhone, che fuori da Safari quasi nessuno apre.
export function cheImmagine(inizio: Uint8Array): "heic" | "altra" | null {
  const testo = String.fromCharCode(...inizio.subarray(0, 12));
  if (/^.{4}ftyp(hei|hev|mif1|msf1)/s.test(testo)) return "heic";
  return /^(\xff\xd8\xff|\x89PNG|GIF8|BM|RIFF.{4}WEBP|.{4}ftypavi)/s.test(testo) ? "altra" : null;
}

// Le foto scritte nell'indirizzo, nel loro ordine; null: il documento è un PDF. Un posto vuoto resta, e fa dire di no: è una pagina persa per strada,
// e la contabile senza una pagina non si salva in silenzio.
export const lePagine = (scritte: string | null): string[] | null => (scritte === null ? null : scritte.split(","));

// Che cosa non va e che cosa fare, a chi abita e a chi lavora in agenzia.
export const DELLE_FOTO: Record<Exclude<RifiutoDellaFoto, RifiutoDellaFila> | RifiutoDelleFoto, string> = {
  "non-foto": "Questa non è una foto che possiamo usare. Fotografa il foglio, o manda da solo il PDF della banca.",
  "non-si-prepara": "Non riusciamo a preparare questa foto. Rifalla, manda il PDF della banca o prova da un altro telefono.",
  "foto-troppo-grande": "Questa foto è troppo grande: al massimo 20 MB. Rifalla, o manda il PDF della banca.",
  "troppe-oggi": "Per oggi hai già mandato troppe foto. Manda il PDF della banca, o riprova domani.",
  "troppe-foto": `Al massimo ${String(FOTO_DI_UN_DOCUMENTO)} foto. Se il documento è più lungo, manda il PDF della banca.`,
  mescolati: "Un PDF e delle foto non si possono unire. Manda solo il PDF, o solo le foto.",
};
// La fila piena, quando a mandare è una pagina che le foto le tiene: non si rifanno e non si scelgono di nuovo.
export const DELLA_FILA_CON_LE_FOTO: Record<RifiutoDellaFila, string> = {
  "troppi-insieme": "Stai già mandando altri file. Le foto sono ancora qui: aspetta che gli altri finiscano, poi riprova.",
  "troppa-coda": "In questo momento arrivano molti file. Le foto sono ancora qui: riprova tra qualche minuto.",
};
