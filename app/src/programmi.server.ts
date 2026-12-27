import { type ChildProcessByStdio, spawn } from "node:child_process";
import type { Readable, Writable } from "node:stream";

// I programmi a parte che l'app fa partire: Typst (typst.server.ts) e quello che riscrive una foto (foto.server.ts). Stanno in una fila sola,
// con il banco davanti, perché l'app ha 256 MB per tutti (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»: la misura).

// Ogni programma pesa circa 22 MB: pochi insieme, gli altri in coda. Due, come i file di una ricevuta. Uno che apre un file arrivato da
// fuori ne può prendere molti di più: occupa tutti e due i posti, quindi lavora da solo.
export const INSIEME = 2;
// L'ordine di chi aspetta: chi registra passa davanti alle anteprime, che sono un di più, e tutti passano davanti ai file da fuori.
const ORDINE = ["documenti", "anteprime", "da-fuori"] as const;
export type Posto = (typeof ORDINE)[number];
const quanti = (posto: Posto) => (posto === "da-fuori" ? INSIEME : 1);

// Per una ricevuta il tempo conta anche la coda, perché chi aspetta tiene ferma la sua transazione. Per un file da fuori comincia quando tocca
// a lui, ed è più corto: intanto le ricevute aspettano. In coda aspetta al massimo un minuto.
export const TEMPO_MASSIMO_MS = 5_000;
export const TEMPO_DI_UN_FILE_DA_FUORI_MS = 3_000;
const IN_CODA_DA_FUORI_MS = 60_000;
// Oltre, non è una ricevuta: un file di testo è di qualche decina di KB.
const PESO_MASSIMO = 5_000_000;

// Con un file che arriva da fuori: se la memoria finisce davvero, il sistema chiude questo programma e non l'app. La shell poi diventa il
// programma, e i suoi argomenti li scriviamo noi. 126 e 127 sono la shell che non lo trova.
export const SHELL = "/bin/sh";
export const PRIMA_LUI = "{ echo 1000 > /proc/self/oom_score_adj; } 2>/dev/null;";
export const NON_PARTITO = [126, 127];

let occupati = 0;
type InCoda = { posto: Posto; parti: () => void };
const coda: InCoda[] = [];
// Parte il primo della coda, se ci sta: chi viene dopo non gli passa davanti, neanche se gli basta un posto solo.
const avanti = () => {
  for (;;) {
    const primo = ORDINE.map((posto) => coda.find((c) => c.posto === posto)).find((c) => c);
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
// «codice»: null se l'ha chiuso il sistema, o noi perché scriveva troppo.
export type Finito = { esito: "uscito"; codice: number | null; scritto: Buffer } | { esito: "tempo" } | { esito: "non-partito" };

// Fa partire un programma quando tocca a lui, e ne raccoglie ciò che scrive. Non fallisce mai: dice com'è finito.
export function lancia({ comando, argomenti, ambiente = {}, sorgente, posto, tempoMassimoMs }: Programma): Promise<Finito> {
  const daFuori = posto === "da-fuori";
  return new Promise<Finito>((finito) => {
    let ferma = () => {
      // Ancora in coda: il posto passa al prossimo.
      const qui = coda.findIndex((c) => c.parti === parti);
      if (qui >= 0) coda.splice(qui, 1);
    };
    const entro = (ms: number) =>
      setTimeout(() => {
        finito({ esito: "tempo" });
        ferma();
      }, ms);
    let orologio = entro(daFuori ? IN_CODA_DA_FUORI_MS : (tempoMassimoMs ?? TEMPO_MASSIMO_MS));
    const dice = (come: Finito) => {
      clearTimeout(orologio);
      finito(come);
    };

    const parti = () => {
      if (daFuori) {
        clearTimeout(orologio);
        orologio = entro(tempoMassimoMs ?? TEMPO_DI_UN_FILE_DA_FUORI_MS);
      }
      let liberato = false;
      const libera = () => {
        if (liberato) return;
        liberato = true;
        occupati -= quanti(posto);
        avanti();
      };
      let programma: ChildProcessByStdio<Writable, Readable, null>;
      try {
        programma = spawn(comando, argomenti, { env: ambiente, stdio: ["pipe", "pipe", "ignore"] });
      } catch {
        // Il sistema lo rifiuta subito (poca memoria, dati troppo lunghi). Chi era in coda parte da un altro programma che
        // finisce: qui un errore non preso spegnerebbe l'app.
        libera();
        dice({ esito: "non-partito" });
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
      if (sorgente !== null) programma.stdin.end(sorgente);
      programma.once("error", () => {
        libera();
        dice({ esito: "non-partito" });
      });
      programma.once("close", (codice) => {
        libera();
        dice({ esito: "uscito", codice: peso > PESO_MASSIMO ? null : codice, scritto: Buffer.concat(pezzi) });
      });
    };
    coda.push({ posto, parti });
    avanti();
  });
}
