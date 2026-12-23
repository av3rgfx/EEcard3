import type { Forma } from "../clienti/tessera.ts";
import { giornoConIlPrimo, ilGiorno } from "../guardiano/parole.ts";
import { nomeDeiMesi } from "./correzione.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { euro } from "./importi.ts";
import { numeroDellaRicevuta } from "./incasso.ts";

// Che cosa c'è scritto sulla ricevuta del canone (pezzo 5, sessione 5c; DESIGN.md, «Ricevute stampate (percorso 1)»;
// ARCHITECTURE.md, «Esiti della sessione 5c»): dai dati dell'incasso alle parole e alle cifre che il modello
// (ricevute/ricevuta.typ) mette in pagina. Niente database e niente impaginazione: le stesse parole per il foglio da
// stampare, il PDF da scaricare e l'anteprima. Ciò che manca resta vuoto, e il modello lo segna «da inserire».

// Sopra 77,47 € la ricevuta vuole la marca da bollo da 2,00 € (docs/ricerca/incasso-canoni.md, §3).
const SOGLIA_DELLA_MARCA = 7_747;
export const vuoleLaMarca = (centesimi: number) => centesimi > SOGLIA_DELLA_MARCA;

// I due file di ogni ricevuta: il foglio ha la marca e la firma, il PDF dice ciò che è già vero quando si registra.
export const FILE_DELLA_RICEVUTA = ["foglio", "pdf"] as const;
export type FileDellaRicevuta = (typeof FILE_DELLA_RICEVUTA)[number];

export type ParteInRicevuta = { chi: string; forma: Forma; societa: boolean };
// Un mese: quanto è dovuto (canone e oneri), quanto era già arrivato prima e quanto si paga con questa ricevuta.
export type MeseInRicevuta = { mese: string; canone: number; oneri: number; giaPagato: number; pagato: number };
export type DatiDellaRicevuta = {
  // Vuoti nell'anteprima: il numero e l'ora nascono con l'incasso.
  numero: { numero: number; anno: number } | null;
  registrataIl: string | null;
  giorno: string;
  da: string;
  agenzia: { ragioneSociale: string | null; partitaIva: string | null; sede: string | null; banco: string | null };
  chiPaga: ParteInRicevuta;
  proprietari: ParteInRicevuta[];
  casa: Indirizzo & { cap: string | null };
  mesi: MeseInRicevuta[];
};

// Il ruolo nella forma scelta in agenzia; senza forma, senza genere. Una società è «proprietaria», come sulla tessera.
const RUOLI = {
  proprietario: { femminile: "proprietaria", maschile: "proprietario", nessuna: "proprietà" },
  inquilino: { femminile: "inquilina", maschile: "inquilino", nessuna: "in affitto" },
} as const;
const conIlRuolo = (p: ParteInRicevuta, ruolo: keyof typeof RUOLI) =>
  `${p.chi}, ${RUOLI[ruolo][p.societa ? "femminile" : (p.forma ?? "nessuna")]}`;

const ora = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "numeric", minute: "2-digit" });
const somma = (mesi: readonly MeseInRicevuta[], quanto: (m: MeseInRicevuta) => number) => mesi.reduce((s, m) => s + quanto(m), 0);
const dovuto = (m: MeseInRicevuta) => m.canone + m.oneri;
const residuo = (m: MeseInRicevuta) => dovuto(m) - m.giaPagato - m.pagato;

type Colonna = [string, (m: MeseInRicevuta) => number];

// Chi ha registrato il pagamento e qual è l'originale: le stesse parole nel PDF e nelle pagine dei clienti (PRODUCT.md §12,
// 22/12/2026).
export const registrataEOriginale = ({ da, giorno, importo }: { da: string; giorno: string; importo: number }) => ({
  registrato: `Pagamento registrato da ${da} per ƎE ${ilGiorno(giorno)}.`,
  originale: `L'originale è il foglio firmato${vuoleLaMarca(importo) ? ", con la marca da bollo," : ""} che ti dà l'agenzia.`,
});

// Le parole del modello. «foglio» è anche l'anteprima, senza numero e senza ora.
export function inParole(d: DatiDellaRicevuta, uso: FileDellaRicevuta) {
  const pagato = somma(d.mesi, (m) => m.pagato);
  const giaPagato = somma(d.mesi, (m) => m.giaPagato);
  const resta = somma(d.mesi, residuo);
  // Con un acconto, o il resto di un acconto, il mese dice anche che cosa era dovuto e che cosa manca (§10.3).
  const aParti = giaPagato > 0 || resta > 0;
  const colonne: Colonna[] = [
    ["Canone", (m) => m.canone],
    ["Spese", (m) => m.oneri],
  ];
  if (aParti) {
    colonne.push(["Dovuto", dovuto]);
    if (giaPagato > 0) colonne.push(["Già pagato", (m) => m.giaPagato]);
    colonne.push([giaPagato > 0 ? "Pagato ora" : "Pagato", (m) => m.pagato], ["Residuo", residuo]);
  } else colonne.push(["Totale", dovuto]);
  const sopraIlTotale: [string, number][] = aParti ? [["Dovuto", somma(d.mesi, dovuto)]] : [];
  if (giaPagato > 0) sopraIlTotale.push(["Già pagato", giaPagato]);
  if (resta > 0) sopraIlTotale.push(["Residuo, ancora da pagare", resta]);
  // La casa di una società (PRODUCT.md §10.3): ƎE riceve in nome suo, e la fattura, se serve, la fa la società.
  const diUnaSocieta = d.proprietari.some((p) => p.societa);
  const bollo = vuoleLaMarca(pagato);
  return {
    uso,
    titolo: "Ricevuta del canone",
    numero: d.numero && numeroDellaRicevuta(d.numero),
    data: giornoConIlPrimo(d.giorno),
    agenzia: d.agenzia,
    chiPaga: conIlRuolo(d.chiPaga, "inquilino"),
    inNomeDi: diUnaSocieta ? "Ricevuto da ƎE in nome e per conto di" : null,
    perContoDi: d.proprietari.map((p) => conIlRuolo(p, "proprietario")),
    casa: `${d.casa.via} ${d.casa.civico}${d.casa.interno ? `, int. ${d.casa.interno}` : ""}, ${d.casa.cap ? `${d.casa.cap} ` : ""}${d.casa.comune}`,
    colonne: colonne.map(([nome]) => nome),
    mesi: d.mesi.map((m) => ({ mese: nomeDeiMesi([m.mese]), cifre: colonne.map(([, quanto]) => euro(quanto(m))) })),
    sopraIlTotale: sopraIlTotale.map(([etichetta, cifra]) => ({ etichetta, cifra: euro(cifra) })),
    pagato: euro(pagato),
    inLettere: inLettere(pagato),
    mezzo: "Contanti, in agenzia",
    nonEFattura: diUnaSocieta,
    bollo,
    firma: d.da,
    ...registrataEOriginale({ da: d.da, giorno: d.giorno, importo: pagato }),
    registrata: d.registrataIl && `Registrata da ${d.da} ${ilGiorno(d.giorno)} alle ${ora.format(new Date(d.registrataIl))}.`,
  };
}
export type ParoleDellaRicevuta = ReturnType<typeof inParole>;

// --- L'importo in lettere, «euro milleduecentosettantacinque/00», tutto attaccato come sugli assegni: chi volesse cambiare
// la cifra dovrebbe cambiare anche la parola.
const FINO_A_DICIANNOVE = ["", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
const DECINE = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];

function sottoIMille(n: number): string {
  if (n >= 100) {
    const resto = sottoIMille(n % 100);
    // «centotto» e «centottanta», ma «centouno» e «centoundici».
    return `${n >= 200 ? (FINO_A_DICIANNOVE[Math.floor(n / 100)] ?? "") : ""}cent${resto.startsWith("ott") ? "" : "o"}${resto}`;
  }
  if (n < 20) return FINO_A_DICIANNOVE[n] ?? "";
  const decina = DECINE[Math.floor(n / 10)] ?? "";
  // «ventuno», «ventotto».
  return `${[1, 8].includes(n % 10) ? decina.slice(0, -1) : decina}${FINO_A_DICIANNOVE[n % 10] ?? ""}`;
}

export function inLettere(centesimi: number): string {
  const euroInteri = Math.floor(centesimi / 100);
  const milioni = Math.floor(euroInteri / 1_000_000);
  const migliaia = Math.floor(euroInteri / 1000) % 1000;
  const parole = [
    milioni === 0 ? "" : milioni === 1 ? "unmilione" : `${sottoIMille(milioni)}milioni`,
    migliaia === 0 ? "" : migliaia === 1 ? "mille" : `${sottoIMille(migliaia)}mila`,
    sottoIMille(euroInteri % 1000),
  ].join("");
  // «ventitré», «centotré»: l'accento solo in fondo, e non su «tre» da solo.
  const scritto = parole === "tre" ? parole : parole.replace(/tre$/, "tré");
  return `euro ${scritto || "zero"}/${String(centesimi % 100).padStart(2, "0")}`;
}
