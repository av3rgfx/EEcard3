import { type ChildProcessByStdio, spawn } from "node:child_process";
import path from "node:path";
import type { Readable, Writable } from "node:stream";

// Typst, che fa i documenti in PDF (ARCHITECTURE.md, «Documenti, foto e ricevute» e «Esiti della sessione 5c»), sta dietro
// questo punto solo del codice. È un programma a parte: riceve i dati e restituisce il file, senza scrivere niente sul
// disco. I modelli e i caratteri sono in ricevute/, il programma lo mette comandi/typst.ts; le cartelle si trovano rispetto
// a quella dell'app, da cui parte ogni comando, come «public» in server.js.
export const TYPST = { versione: "0.15.1", programma: ".typst/0.15.1/typst" } as const;
const MODELLI = "ricevute";

// Ogni programma pesa circa 22 MB e l'app sta in 256: pochi insieme, gli altri in coda. Due, come i file di una ricevuta.
export const INSIEME = 2;
// Una ricevuta è pronta in decine di millisecondi. Il tempo conta anche la coda: chi aspetta tiene ferma la sua transazione.
const TEMPO_MASSIMO_MS = 5_000;
// Oltre, non è una ricevuta: un file di testo è di qualche decina di KB.
const PESO_MASSIMO = 5_000_000;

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

let accesi = 0;
// Chi registra passa davanti alle anteprime, che sono un di più: con il server affaticato un incasso non fallisce per loro.
const code: Record<"documenti" | "anteprime", (() => void)[]> = { documenti: [], anteprime: [] };
const libera = () => {
  accesi -= 1;
  (code.documenti.shift() ?? code.anteprime.shift())?.();
};

// Con un file che arriva da fuori, un tetto alla memoria: un PDF fatto apposta la prenderebbe tutta (provato: 3 GB da un file di
// 3 MB), e l'app sta in 256 MB. Con 120 un file così si ferma a 82; una contabile vera da 20 MB passa anche con 80. Il tetto lo mette la shell, che poi diventa Typst; i suoi argomenti li scriviamo noi. 126 e 127
// sono la shell che non trova il programma.
const SHELL = "/bin/sh";
const CON_POCA_MEMORIA = ["-c", 'ulimit -v 122880 2>/dev/null; exec "$0" "$@"'];
const NON_PARTITO = [126, 127];

type ComeSiLancia = { inizio: (typeof INIZIO)[keyof typeof INIZIO]; sorgente?: string; tempoMassimoMs?: number | undefined; daFuori?: boolean };
// Fa partire Typst e ne raccoglie il file.
function lancia(argomenti: string[], { inizio, sorgente = "", tempoMassimoMs = TEMPO_MASSIMO_MS, daFuori = false }: ComeSiLancia) {
  const coda = inizio === INIZIO.pdf ? code.documenti : code.anteprime;
  return new Promise<Buffer>((riuscito, fallito) => {
    let ferma = () => {
      // Ancora in coda: quando toccherà a lui, il posto passa al prossimo.
      const posto = coda.indexOf(parti);
      if (posto >= 0) coda.splice(posto, 1);
    };
    const orologio = setTimeout(() => {
      fallito(new TypstNonRiuscito("TYPST_TEMPO"));
      ferma();
    }, tempoMassimoMs);
    const no = (perche: Perche) => {
      clearTimeout(orologio);
      fallito(new TypstNonRiuscito(perche));
    };

    const parti = () => {
      accesi += 1;
      // Nessuna shell e nessuna variabile dell'app: a Typst non servono né il segreto né l'indirizzo del database.
      let programma: ChildProcessByStdio<Writable, Readable, null>;
      try {
        const typst = process.env.CONNETTO_TYPST ?? path.resolve(TYPST.programma);
        const [comando, prima] = daFuori ? [SHELL, [...CON_POCA_MEMORIA, typst]] : [typst, []];
        programma = spawn(comando, [...prima, ...argomenti], { env: {}, stdio: ["pipe", "pipe", "ignore"] });
      } catch {
        // Il sistema lo rifiuta subito (poca memoria, dati troppo lunghi). Chi era in coda parte da un altro programma che
        // finisce: qui un errore non preso spegnerebbe l'app.
        libera();
        no("TYPST_AVVIO");
        return;
      }
      const pezzi: Buffer[] = [];
      let peso = 0;
      ferma = () => {
        programma.kill("SIGKILL");
        programma.stdout.destroy();
      };
      programma.stdout.on("data", (pezzo: Buffer) => {
        peso += pezzo.length;
        if (peso > PESO_MASSIMO) ferma();
        else pezzi.push(pezzo);
      });
      // Un programma che esce senza leggere chiude la strada: decide come è uscito, non questo.
      programma.stdin.on("error", () => undefined);
      programma.stdin.end(sorgente);
      let liberato = false;
      const uscito = () => {
        if (!liberato) libera();
        liberato = true;
      };
      programma.once("error", () => {
        uscito();
        no("TYPST_AVVIO");
      });
      programma.once("close", (codice) => {
        uscito();
        const file = Buffer.concat(pezzi);
        if (codice !== 0 || peso > PESO_MASSIMO || file.subarray(0, inizio.length).toString("latin1") !== inizio) {
          no(daFuori && NON_PARTITO.includes(codice ?? 0) ? "TYPST_AVVIO" : "TYPST_USCITA");
          return;
        }
        clearTimeout(orologio);
        riuscito(file);
      });
    };
    if (accesi < INSIEME) parti();
    else coda.push(parti);
  });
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
  return lancia(
    [
      ...COMUNI,
      ...(immagine ? comePng(immagine.ppi) : ["--format", "pdf", "--pdf-standard", "a-2a,ua-1"]),
      ...(quando ? ["--creation-timestamp", String(Math.floor(quando.getTime() / 1000))] : []),
      // Mai come codice: il modello li legge come testo JSON.
      "--input", `dati=${JSON.stringify(dati)}`,
      `${MODELLI}/${modello}`, "-",
    ],
    { inizio: immagine ? INIZIO.png : INIZIO.pdf, tempoMassimoMs },
  );
}

// La prima pagina di un PDF già salvato, in piccolo: quello vero, non rifatto dal modello, che intanto può essere cambiato.
export function comeImmagine(pdf: Buffer, ppi = 90): Promise<Buffer> {
  const sorgente = `#set page(width: 210mm, height: 297mm, margin: 0pt)\n#image(bytes((${pdf.join(",")},)), format: "pdf", width: 100%)`;
  return lancia([...COMUNI, ...comePng(ppi), "-", "-"], { inizio: INIZIO.png, sorgente });
}

// Se un PDF che arriva da fuori (la contabile, sessione 6e) si apre davvero e ha quella pagina. La pagina non si disegna: basta
// aprirlo, e un file fatto apposta non prende né tempo né memoria. Un file rovinato, travestito o con una password dà «no»; se
// il controllo non si può fare, l'errore passa a chi chiama: non è colpa del file.
export async function haLaPagina(file: string, pagina: number): Promise<boolean> {
  const sorgente = `#image(${JSON.stringify(`/${path.basename(file)}`)}, format: "pdf", page: ${String(pagina)}, width: 1pt)`;
  const argomenti = ["eval", "--root", path.dirname(file), "--ignore-system-fonts", "--ignore-embedded-fonts", "--jobs", "1", "query(image).len()", "--in", "-"];
  try {
    await lancia(argomenti, { inizio: INIZIO.si, sorgente, daFuori: true });
    return true;
  } catch (errore) {
    if (errore instanceof TypstNonRiuscito && errore.code === "TYPST_USCITA") return false;
    throw errore;
  }
}
