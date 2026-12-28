import { existsSync, readFileSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { Plugin } from "vite";

// Gli strumenti con cui il telefono legge la cifra di una contabile (pezzo 7, sessione 7l; ARCHITECTURE.md, «Esiti della sessione 7l»): pdf.js e
// tesseract.js cercano da sé altri file, con un nome loro, e senza un indirizzo nostro li chiederebbero a un altro sito. Qui escono così come
// sono, con la versione nella cartella: il browser li tiene un anno. Si scaricano solo quando servono (src/lavoro/leggi-il-documento.ts).
const FILE: Record<string, string[]> = {
  "pdfjs-dist": ["legacy/build/pdf.worker.min.mjs", "wasm/jbig2.wasm", "wasm/openjpeg.wasm", "wasm/qcms_bg.wasm"],
  "tesseract.js": ["dist/worker.min.js"],
  // Il telefono ne scarica uno, il più veloce che sa usare. La guida di tesseract.js dimentica quello con «relaxedsimd».
  "tesseract.js-core": ["tesseract-core-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"],
  "@tesseract.js-data/ita": ["4.0.0_best_int/ita.traineddata.gz"],
};

const pacchetti = Object.entries(FILE).map(([nome, file]) => {
  // Non tutti i pacchetti lasciano chiedere il loro package.json: si cerca la cartella.
  const radice = (createRequire(import.meta.url).resolve.paths(nome) ?? []).map((da) => path.join(da, nome)).find((c) => existsSync(path.join(c, "package.json")));
  if (!radice) throw new Error(`Manca il pacchetto ${nome}`);
  const { version, license } = JSON.parse(readFileSync(path.join(radice, "package.json"), "utf8")) as { version: string; license: string };
  const cartella = `assets/strumenti/${nome.replace(/^@/, "").replaceAll("/", "-")}-${version}`;
  return { nome, version, license, radice, cartella, file: file.map((f) => ({ da: path.join(radice, f), a: `${cartella}/${path.basename(f)}` })) };
});
const cartellaDi = (nome: keyof typeof FILE) => `/${pacchetti.find((p) => p.nome === nome)?.cartella ?? ""}`;
// I tre pezzi in WebAssembly di pdf.js hanno ognuno le sue licenze, accanto al file.
const DI_PDFJS = ["JBIG2", "PDFJS_JBIG2", "OPENJPEG", "PDFJS_OPENJPEG", "QCMS", "PDFJS_QCMS"];
// Dove stanno, per la pagina.
export const STRUMENTI = { pdf: cartellaDi("pdfjs-dist"), lettore: cartellaDi("tesseract.js"), motore: cartellaDi("tesseract.js-core"), italiano: cartellaDi("@tesseract.js-data/ita") };

async function licenze(): Promise<string> {
  const testi = await Promise.all(
    pacchetti.map(async ({ nome, version, license, radice }) => {
      const testo = await readFile(path.join(radice, "LICENSE"), "utf8").catch(() => readFile(path.join(radice, "LICENSE.md"), "utf8")).catch(() => null);
      // La lingua dichiara MIT senza il testo; i suoi dati, da tesseract-ocr/tessdata_best, sono Apache-2.0 (docs/ricerca/importo-documento.md).
      return `\n## ${nome} - ${version} (${testo ? license : "Apache-2.0"})\n\n${testo ?? "I dati vengono da https://github.com/tesseract-ocr/tessdata_best, Apache-2.0: il testo è quello di tesseract.js."}\n`;
    }),
  );
  const radice = pacchetti.find((p) => p.nome === "pdfjs-dist")?.radice ?? "";
  for (const nome of DI_PDFJS) testi.push(`\n## pdfjs-dist, wasm/LICENSE_${nome}\n\n${await readFile(path.join(radice, "wasm", `LICENSE_${nome}`), "utf8")}`);
  return [...testi, "\n", await readFile(new URL("licenze-degli-strumenti.md", import.meta.url), "utf8")].join("");
}

export function strumentiDelTelefono(): Plugin {
  return {
    name: "strumenti-del-telefono",
    config: () => ({ define: { __STRUMENTI__: JSON.stringify(STRUMENTI) } }),
    // Solo ciò che va al browser.
    applyToEnvironment: (ambiente) => ambiente.name === "client",
    async generateBundle() {
      for (const { da, a } of pacchetti.flatMap((p) => p.file)) this.emitFile({ type: "asset", fileName: a, source: await readFile(da) });
    },
    // «licenze.md» lo scrive la costruzione, solo per ciò che ci entra dentro.
    writeBundle: async ({ dir }) => {
      if (dir) await appendFile(path.join(dir, "licenze.md"), await licenze());
    },
    // Mentre si sviluppa non c'è una costruzione.
    configureServer(server) {
      server.middlewares.use((richiesta, risposta, avanti) => {
        const trovato = pacchetti.flatMap((p) => p.file).find(({ a }) => richiesta.url === `/${a}`);
        if (!trovato) {
          avanti();
          return;
        }
        risposta.setHeader("Content-Type", trovato.a.endsWith("js") ? "text/javascript" : trovato.a.endsWith(".wasm") ? "application/wasm" : "application/gzip");
        void readFile(trovato.da).then((contenuto) => risposta.end(contenuto));
      });
    },
  };
}
