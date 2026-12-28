import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { cifreNelTesto } from "./cifra-del-documento.ts";

// Gli strumenti che leggono un documento dentro il telefono (pezzo 7, sessione 7l; ARCHITECTURE.md, «Esiti della sessione 7l»): pdf.js per il testo
// di un PDF, tesseract.js per un'immagine. Arrivano dal nostro sito, e solo quando servono. Ciò che leggono resta qui: ne escono solo le cifre, e se
// si leggeva. Ogni strumento lavora in un Worker nostro, e «segnale» lo chiude davvero, qualunque cosa stia facendo.

export type Letto = { cifre: ReadonlySet<number>; leggibile: boolean };
// Dove li mette la costruzione (strumenti-del-telefono.ts).
declare const __STRUMENTI__: { pdf: string; lettore: string; motore: string; italiano: string };

// Una parola letta bene ha almeno questa fiducia, da 0 a 100; e con meno parole di così, la pagina non si è letta.
const FIDUCIA = 60;
const PAROLE = 8;
// Meno caratteri di questi e una pagina di PDF è un'immagine: chi scansiona ci lascia il suo nome, e nient'altro.
const POCO_TESTO = 40;
const LATO_DI_UNA_PAGINA = 2000;

// Finché dura il lavoro; chi chiama ha appena guardato che «segnale» non dica già basta. Se si smette, o se il Worker si rompe, chi aspetta lo sa subito.
async function conUnWorker<T>(worker: Worker, segnale: AbortSignal, lavoro: () => Promise<T>): Promise<T> {
  try {
    return await new Promise<T>((si, no) => {
      const basta = () => {
        no(new Error("Lettura fermata"));
      };
      segnale.addEventListener("abort", basta, { once: true });
      worker.addEventListener("error", basta, { once: true });
      lavoro().then(si, no);
    });
  } finally {
    worker.terminate();
  }
}

// --- Immagini. Si parla con il Worker di tesseract.js senza la sua parte di pagina: quella, se un file non arriva, non risponde mai e non lascia
// chiudere il Worker. I messaggi sono quelli della versione 7.0.0, che è fissa.
export type LeggiUnaFoto = (immagine: Blob, ombre: boolean) => Promise<Letto>;
export async function conIlLettore<T>(segnale: AbortSignal, lavoro: (leggi: LeggiUnaFoto) => Promise<T>): Promise<T> {
  segnale.throwIfAborted();
  const worker = new Worker(`${__STRUMENTI__.lettore}/worker.min.js`);
  const attese = new Map<string, { si: (dati: unknown) => void; no: (errore: Error) => void }>();
  worker.addEventListener("message", ({ data }: MessageEvent<{ jobId: string; status: string; data: unknown }>) => {
    const attesa = attese.get(data.jobId);
    if (data.status === "resolve") attesa?.si(data.data);
    // Il perché può contenere un pezzo del documento: non si riporta.
    else if (data.status === "reject") attesa?.no(new Error("Il lettore non ce la fa"));
  });
  const chiedi = (action: string, payload: object) =>
    new Promise<unknown>((si, no) => {
      const jobId = `${action}-${String(attese.size)}`;
      attese.set(jobId, { si, no });
      worker.postMessage({ workerId: "lettore", jobId, action, payload });
    });
  return conUnWorker(worker, segnale, async () => {
    await chiedi("load", { options: { lstmOnly: true, corePath: __STRUMENTI__.motore, logging: false } });
    await chiedi("loadLanguage", { langs: "ita", options: { langPath: __STRUMENTI__.italiano, cacheMethod: "none", gzip: true, lstmOnly: true } });
    await chiedi("initialize", { langs: "ita", oem: 1 });
    return lavoro(async (immagine, ombre) => {
      const image = new Uint8Array(await immagine.arrayBuffer());
      const { tsv } = (await chiedi("recognize", { image, options: { rotateAuto: true, tessedit_pageseg_mode: "6", thresholding_method: ombre ? "2" : "0" }, output: { text: false, tsv: true } })) as { tsv: string };
      return daTsv(tsv);
    });
  });
}
// Una riga per parola: a che riga del foglio sta, la fiducia, e la parola.
export function daTsv(tsv: string): Letto {
  const righe = new Map<string, string[]>();
  let buone = 0;
  for (const riga of tsv.split("\n")) {
    const [livello, pagina, blocco, paragrafo, linea, , , , , , fiducia, parola] = riga.split("\t");
    if (livello !== "5" || !parola?.trim()) continue;
    const quale = [pagina, blocco, paragrafo, linea].join();
    righe.set(quale, [...(righe.get(quale) ?? []), parola]);
    if (Number(fiducia) >= FIDUCIA && /[\p{L}\d]{3}/u.test(parola)) buone += 1;
  }
  return { cifre: cifreNelTesto([...righe.values()].map((parole) => parole.join(" ")).join("\n"), true), leggibile: buone >= PAROLE };
}

// --- PDF. Una pagina senza testo diventa un'immagine, e la legge chi legge le foto.
export async function conIlPdf<T>(file: Blob, segnale: AbortSignal, lavoro: (pagine: PaginaDiPdf[]) => Promise<T>): Promise<T> {
  const { getDocument, PDFWorker, VerbosityLevel } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  segnale.throwIfAborted();
  const data = new Uint8Array(await file.arrayBuffer());
  segnale.throwIfAborted();
  const port = new Worker(`${__STRUMENTI__.pdf}/pdf.worker.min.mjs`, { type: "module" });
  const worker = PDFWorker.create({ port, verbosity: VerbosityLevel.ERRORS });
  // Le scritte si disegnano tracciandole: le pagine non caricano i caratteri di un PDF. «useSystemFonts»: senza, chiede al sito caratteri che non ci sono.
  const compito = getDocument({ data, worker, verbosity: VerbosityLevel.ERRORS, wasmUrl: `${__STRUMENTI__.pdf}/`, useWorkerFetch: true, disableFontFace: true, useSystemFonts: true, disableWorkerRendering: true, isImageDecoderSupported: false });
  try {
    return await conUnWorker(port, segnale, async () => {
      const documento = await compito.promise;
      return lavoro(Array.from({ length: documento.numPages }, (_, n) => unaPagina(documento, n + 1)));
    });
  } finally {
    // Il Worker è già chiuso, e non risponde più: non si aspetta.
    void compito.destroy().catch(() => undefined);
    worker.destroy();
  }
}
export type PaginaDiPdf = { testo: () => Promise<Letto | null>; immagine: () => Promise<Blob> };
function unaPagina(documento: PDFDocumentProxy, numero: number): PaginaDiPdf {
  const pagina = (): Promise<PDFPageProxy> => documento.getPage(numero);
  return {
    // Null: non c'è testo, o quasi.
    async testo() {
      const { items } = await (await pagina()).getTextContent();
      const testo = items.map((pezzo) => ("str" in pezzo ? pezzo.str + (pezzo.hasEOL ? "\n" : "") : "")).join("");
      return testo.replaceAll(/[^\p{L}\d]/gu, "").length < POCO_TESTO ? null : { cifre: cifreNelTesto(testo, false), leggibile: true };
    },
    async immagine() {
      const questa = await pagina();
      const { width, height } = questa.getViewport({ scale: 1 });
      const viewport = questa.getViewport({ scale: LATO_DI_UNA_PAGINA / Math.max(width, height) });
      const tela = document.createElement("canvas");
      [tela.width, tela.height] = [Math.ceil(viewport.width), Math.ceil(viewport.height)];
      try {
        await questa.render({ canvas: tela, viewport }).promise;
        return await new Promise<Blob>((si, no) => {
          tela.toBlob((fatto) => { if (fatto) si(fatto); else no(new Error("La pagina non si disegna")); }, "image/jpeg", 0.9);
        });
      } finally {
        tela.width = tela.height = 0;
        questa.cleanup();
      }
    },
  };
}
