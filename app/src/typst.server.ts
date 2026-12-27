import path from "node:path";
import { TroppaAttesa } from "./fila.ts";
import { lancia, NON_PARTITO, PRIMA_LUI, SHELL, type Posto } from "./programmi.server.ts";

// Typst, che fa i documenti in PDF (ARCHITECTURE.md, «Documenti, foto e ricevute» e «Esiti della sessione 5c»), sta dietro
// questo punto solo del codice. È un programma a parte: riceve i dati e restituisce il file, senza scrivere niente sul
// disco. I modelli e i caratteri sono in ricevute/, il programma lo mette comandi/typst.ts; le cartelle si trovano rispetto
// a quella dell'app, da cui parte ogni comando, come «public» in server.js.
export const TYPST = { versione: "0.15.1", programma: ".typst/0.15.1/typst" } as const;
const MODELLI = "ricevute";

type Perche = "TYPST_AVVIO" | "TYPST_USCITA" | "TYPST_TEMPO";
// Il messaggio non porta né i dati né ciò che ha scritto Typst: nei registri va solo il codice (src/registro.server.ts).
export class TypstNonRiuscito extends Error {
  readonly code: Perche;
  // Il carattere che l'ha fermato, se è per quello: lo cerca chi conosce i dati (ricevuta.server.ts), e nei registri non va.
  nonSiStampa: string | null = null;
  constructor(perche: Perche) {
    super("Typst non ha fatto il file");
    this.name = "TypstNonRiuscito";
    this.code = perche;
  }
}

// Come comincia un file riuscito; «si» è la risposta di haLaPagina.
const INIZIO = { pdf: "%PDF-", png: "\x89PNG", si: "1" } as const;

// Con un file che arriva da fuori, anche un tetto alla memoria: un PDF fatto apposta la prenderebbe tutta (provato: 3 GB da un file di
// 3 MB), e l'app sta in 256 MB. Con 120 un file così si ferma a 82; una contabile vera da 20 MB passa anche con 80. Cinque foto
// diverse, delle più grandi e pesanti che foto/riscrivi.js lascia uscire, ne vogliono 113. Il tetto lo mette la shell, che poi diventa Typst.
const CON_POCA_MEMORIA = ["-c", `${PRIMA_LUI} ulimit -v 122880 2>/dev/null; exec "$0" "$@"`];

type ComeSiLancia = { inizio: (typeof INIZIO)[keyof typeof INIZIO] | ""; posto: Posto; sorgente?: string; tempoMassimoMs?: number | undefined };
// Fa partire Typst e ne raccoglie il file.
async function typst(argomenti: string[], { inizio, posto, sorgente = "", tempoMassimoMs }: ComeSiLancia): Promise<Buffer> {
  const programma = process.env.CONNETTO_TYPST ?? path.resolve(TYPST.programma);
  const daFuori = posto === "pdf-da-fuori" || posto === "foto";
  const finito = await lancia({ ...(daFuori ? { comando: SHELL, argomenti: [...CON_POCA_MEMORIA, programma, ...argomenti] } : { comando: programma, argomenti }), sorgente, posto, tempoMassimoMs });
  if (finito.esito === "mai-partito") throw new TroppaAttesa();
  if (finito.esito === "tempo") throw new TypstNonRiuscito("TYPST_TEMPO");
  if (finito.esito === "non-partito" || (daFuori && NON_PARTITO.includes(finito.codice ?? 0))) throw new TypstNonRiuscito("TYPST_AVVIO");
  if (finito.codice !== 0 || finito.scritto.subarray(0, inizio.length).toString("latin1") !== inizio) throw new TypstNonRiuscito("TYPST_USCITA");
  return finito.scritto;
}

// I soli caratteri di ricevute/caratteri, mai quelli della macchina: il file è uguale ovunque. «a11y-extras» dà alla tabella
// le intestazioni di riga (DESIGN.md, «Il PDF si legge con lo screen reader»): Typst la segna sperimentale, e la versione è
// fissata.
export const COMUNI = ["compile", "--root", MODELLI, "--font-path", `${MODELLI}/caratteri`, "--ignore-system-fonts", "--ignore-embedded-fonts", "--features", "a11y-extras", "--jobs", "1"];
const comePng = (ppi: number) => ["--format", "png", "--ppi", String(ppi), "--pages", "1"];

// Un documento dal suo modello. Il PDF è insieme PDF/A-2a (si conserva) e PDF/UA-1 (si legge con lo screen reader): se il
// modello non li rispetta, Typst si ferma. «quando» è l'ora scritta nel file: gli stessi dati danno gli stessi byte.
export function componi({ modello, dati, quando, immagine, tempoMassimoMs }: {
  modello: string;
  dati: unknown;
  quando?: Date;
  // Un'immagine della prima pagina invece del PDF, con questi punti per pollice.
  immagine?: { ppi: number };
  tempoMassimoMs?: number;
}): Promise<Buffer> {
  return typst(
    [
      ...COMUNI,
      ...(immagine ? comePng(immagine.ppi) : ["--format", "pdf", "--pdf-standard", "a-2a,ua-1"]),
      ...(quando ? ["--creation-timestamp", String(Math.floor(quando.getTime() / 1000))] : []),
      // Mai come codice: il modello li legge come testo JSON.
      "--input", `dati=${JSON.stringify(dati)}`,
      `${MODELLI}/${modello}`, "-",
    ],
    { ...(immagine ? { inizio: INIZIO.png, posto: "anteprime" } : { inizio: INIZIO.pdf, posto: "documenti" }), tempoMassimoMs },
  );
}

// La prima pagina di un PDF già salvato, in piccolo: quello vero, non rifatto dal modello, che intanto può essere cambiato.
export function comeImmagine(pdf: Buffer, ppi = 90): Promise<Buffer> {
  const sorgente = `#set page(width: 210mm, height: 297mm, margin: 0pt)\n#image(bytes((${pdf.join(",")},)), format: "pdf", width: 100%)`;
  return typst([...COMUNI, ...comePng(ppi), "-", "-"], { inizio: INIZIO.png, posto: "anteprime", sorgente });
}

// Se un PDF che arriva da fuori (la contabile, sessione 6e) si apre davvero e ha quella pagina. La pagina non si disegna: basta
// aprirlo. Un file fatto apposta può prendere tempo e memoria lo stesso: per tutti e due c'è un massimo. Un file rovinato, travestito o con una password dà «no»; se
// il controllo non si può fare, l'errore passa a chi chiama: non è colpa del file.
export async function haLaPagina(file: string, pagina: number): Promise<boolean> {
  const sorgente = `#image(${JSON.stringify(`/${path.basename(file)}`)}, format: "pdf", page: ${String(pagina)}, width: 1pt)`;
  const argomenti = ["eval", "--root", path.dirname(file), "--ignore-system-fonts", "--ignore-embedded-fonts", "--jobs", "1", "query(image).len()", "--in", "-"];
  try {
    await typst(argomenti, { inizio: INIZIO.si, posto: "pdf-da-fuori", sorgente });
    return true;
  } catch (errore) {
    if (errore instanceof TypstNonRiuscito && errore.code === "TYPST_USCITA") return false;
    throw errore;
  }
}

// Le foto di un foglio in un PDF solo, una per pagina (sessione 7j; ricevute/pagine.typ). La cartella è quella temporanea, con «1.jpg»,
// «2.jpg»… già riscritte e il modello. Il file esce lì accanto, senza passare dalla memoria dell'app. Le stesse foto danno gli stessi byte.
export const PAGINE_FOTOGRAFATE = `${MODELLI}/pagine.typ`;
export async function unisciLeFoto(cartella: string, quante: number, pdf: string): Promise<void> {
  const argomenti = ["compile", "--root", cartella, "--ignore-system-fonts", "--ignore-embedded-fonts", "--jobs", "1", "--input", `pagine=${String(quante)}`, path.join(cartella, "pagine.typ"), pdf];
  await typst(argomenti, { inizio: "", posto: "foto" });
}
