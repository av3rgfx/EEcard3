import { type ChildProcessByStdio, spawn } from "node:child_process";
import type { Readable, Writable } from "node:stream";

// I programmi a parte che l'app fa partire: Typst (typst.server.ts) e quello che riscrive una foto (foto.server.ts). Stanno in una fila sola,
// con il banco davanti, perché l'app ha 256 MB per tutti (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»: la misura).

// Ogni programma pesa circa 22 MB: pochi insieme, gli altri in coda. Due, come i file di una ricevuta. Uno che lavora le foto ne può prendere
// molti di più: occupa tutti e due i posti, quindi lavora da solo.
export const INSIEME = 2;
// Chi registra («documenti») passa davanti a tutti. Gli altri partono nell'ordine in cui arrivano: con le anteprime sempre davanti, un file da
// fuori potrebbe non partire mai.
export type Posto = "documenti" | "anteprime" | "pdf-da-fuori" | "foto";
const quanti = (posto: Posto) => (posto === "foto" ? INSIEME : 1);
const quantoTempo = (posto: Posto) => (posto === "foto" ? TEMPO_DI_UNA_FOTO_MS : posto === "pdf-da-fuori" ? TEMPO_DI_UN_PDF_MS : TEMPO_MASSIMO_MS);

// Per una ricevuta il tempo conta anche la coda, perché chi aspetta tiene ferma la sua transazione. Per un file da fuori comincia quando tocca
// a lui; per una foto, da riscrivere o da unire alle altre, è più corto, perché intanto le ricevute aspettano. Per aprire un PDF è il più corto:
// uno vero e pesante ci mette meno di mezzo secondo con mezzo processore, uno fatto apposta quasi cinque, e intanto aspettano i file di tutti.
// In coda un file da fuori aspetta al massimo dieci secondi.
export const TEMPO_MASSIMO_MS = 5_000;
export const TEMPO_DI_UNA_FOTO_MS = 3_000;
export const TEMPO_DI_UN_PDF_MS = 1_500;
const IN_CODA_DA_FUORI_MS = 10_000;
// Oltre, non è una ricevuta: un file di testo è di qualche decina di KB.
const PESO_MASSIMO = 5_000_000;

// Con un file che arriva da fuori: se la memoria finisce davvero, il sistema chiude questo programma e non l'app. La shell poi diventa il
// programma, e i suoi argomenti li scriviamo noi. 126 e 127 sono la shell che non lo trova.
export const SHELL = "/bin/sh";
export const PRIMA_LUI = "{ echo 1000 > /proc/self/oom_score_adj; } 2>/dev/null;";
export const NON_PARTITO = [126, 127];

let occupati = 0;
// Quanti, al banco, stanno registrando dei soldi. Si aspettano fra loro per il numero, e chi aspetta non ha ancora chiesto i suoi fogli: la coda
// sembrava senza ricevute, partiva una foto, e ogni ricevuta ne aspettava una sua. Finché ce n'è uno, le foto lasciano passare gli altri. Ma
// solo per il tempo di una ricevuta: uno fermo ad aspettare il database le terrebbe ferme tutte, e con loro la fila dei file (sessione 7m).
let alBanco = 0;
export async function mentreIlBancoRegistra<Esito>(registra: () => Promise<Esito>): Promise<Esito> {
  alBanco += 1;
  let conta = true;
  const nonConta = () => {
    if (!conta) return;
    conta = false;
    alBanco -= 1;
    // Una foto ferma per questo parte adesso: può non esserci nessun programma che finisce dopo.
    avanti();
  };
  const orologio = setTimeout(nonConta, TEMPO_MASSIMO_MS);
  try {
    return await registra();
  } finally {
    clearTimeout(orologio);
    nonConta();
  }
}
type InCoda = { posto: Posto; parti: () => void };
const coda: InCoda[] = [];
// Parte il primo della coda, se ci sta: chi viene dopo non gli passa davanti, neanche se gli basta un posto solo.
const avanti = () => {
  for (;;) {
    const primo = coda.find((c) => c.posto === "documenti") ?? coda.find((c) => c.posto !== "foto" || alBanco === 0);
    if (!primo || occupati + quanti(primo.posto) > INSIEME) return;
    coda.splice(coda.indexOf(primo), 1);
    occupati += quanti(primo.posto);
    primo.parti();
  }
};

export type Programma = {
  comando: string;
  argomenti: string[];
  // Solo queste variabili, mai quelle dell'app: a nessuno servono il segreto né l'indirizzo del database.
  ambiente?: Record<string, string>;
  // Ciò che il programma legge. Null: la strada resta aperta finché l'app vive, così chi la guarda si accorge se l'app si è spenta.
  sorgente: string | null;
  posto: Posto;
  tempoMassimoMs?: number | undefined;
};
// «codice»: null se l'ha chiuso il sistema, o noi perché scriveva troppo. «mai-partito»: un file da fuori che ha aspettato troppo in coda.
export type Finito = { esito: "uscito"; codice: number | null; scritto: Buffer } | { esito: "tempo" } | { esito: "non-partito" } | { esito: "mai-partito" };

// Fa partire un programma quando tocca a lui, e ne raccoglie ciò che scrive. Non fallisce mai: dice com'è finito.
export function lancia({ comando, argomenti, ambiente = {}, sorgente, posto, tempoMassimoMs }: Programma): Promise<Finito> {
  const daFuori = posto === "pdf-da-fuori" || posto === "foto";
  const tempo = tempoMassimoMs ?? quantoTempo(posto);
  return new Promise<Finito>((finito) => {
    let ferma = () => {
      // Ancora in coda: il posto passa al prossimo.
      const qui = coda.findIndex((c) => c.parti === parti);
      if (qui >= 0) coda.splice(qui, 1);
    };
    const entro = (ms: number, esito: "tempo" | "mai-partito") =>
      setTimeout(() => {
        finito({ esito });
        ferma();
      }, ms);
    let orologio = daFuori ? entro(IN_CODA_DA_FUORI_MS, "mai-partito") : entro(tempo, "tempo");
    const dice = (come: Finito) => {
      clearTimeout(orologio);
      finito(come);
    };

    const parti = () => {
      if (daFuori) {
        clearTimeout(orologio);
        orologio = entro(tempo, "tempo");
      }
      let liberato = false;
      const libera = () => {
        if (liberato) return;
        liberato = true;
        occupati -= quanti(posto);
        avanti();
      };
      const nonPartito = () => {
        libera();
        dice({ esito: "non-partito" });
      };
      const pezzi: Buffer[] = [];
      let peso = 0;
      let programma: ChildProcessByStdio<Writable, Readable, null>;
      try {
        programma = spawn(comando, argomenti, { env: ambiente, stdio: ["pipe", "pipe", "ignore"] });
        // Prima di tutto: se all'app non restano file da aprire, il programma non ha le sue strade, la riga dopo si rompe e questo lo dice poi.
        programma.once("error", nonPartito);
        programma.stdout.on("data", (pezzo: Buffer) => {
          peso += pezzo.length;
          if (peso > PESO_MASSIMO) ferma();
          else pezzi.push(pezzo);
        });
      } catch {
        // Il sistema lo rifiuta subito (poca memoria, dati troppo lunghi, troppi file aperti). Chi era in coda parte da un altro programma che
        // finisce: qui un errore non preso spegnerebbe l'app.
        nonPartito();
        return;
      }
      ferma = () => {
        programma.kill("SIGKILL");
        programma.stdout.destroy();
      };
      // Un programma che esce senza leggere chiude la strada: decide come è uscito, non questo.
      programma.stdin.on("error", () => undefined);
      if (sorgente !== null) programma.stdin.end(sorgente);
      programma.once("close", (codice) => {
        libera();
        dice({ esito: "uscito", codice: peso > PESO_MASSIMO ? null : codice, scritto: Buffer.concat(pezzi) });
      });
    };
    coda.push({ posto, parti });
    avanti();
  });
}
