import type { Forma } from "../clienti/tessera.ts";
import { giornoConIlPrimo, ilGiorno } from "../guardiano/parole.ts";
import { nomeDeiMesi } from "./correzione.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { euro } from "./importi.ts";
import { numeroDellaRicevuta, type NumeroDellaRicevuta } from "./incasso.ts";

// Che cosa c'è scritto sulla ricevuta del canone (pezzo 5, sessione 5c; DESIGN.md, «Ricevute stampate (percorso 1)»;
// ARCHITECTURE.md, «Esiti della sessione 5c»): dai dati dell'incasso alle parole e alle cifre che il modello
// (ricevute/ricevuta.typ) mette in pagina. Niente database e niente impaginazione: le stesse parole per il foglio da
// stampare, il PDF da scaricare e l'anteprima. Ciò che manca resta vuoto, e il modello lo segna «da inserire».

// Sopra 77,47 € la ricevuta vuole la marca da bollo da 2,00 € (docs/ricerca/incasso-canoni.md, §3).
const SOGLIA_DELLA_MARCA = 7_747;
export const vuoleLaMarca = (centesimi: number) => centesimi > SOGLIA_DELLA_MARCA;

// I due file di ogni ricevuta: il foglio ha la marca e la firma, il PDF dice ciò che è già vero quando si registra. Di una
// ricevuta di carta c'è solo il PDF, che ne è la copia (sessione 5e): il foglio firmato è l'originale.
export const FILE_DELLA_RICEVUTA = ["foglio", "pdf"] as const;
// «confermata»: il PDF di una consegna con bonifico dopo il «Ricevuto» (sessione 6e). Prende il posto di «pdf» per chi scarica.
export const TIPI_DI_FILE = [...FILE_DELLA_RICEVUTA, "confermata"] as const;
export type FileDellaRicevuta = (typeof TIPI_DI_FILE)[number];
export const fileDi = (numero: NumeroDellaRicevuta | null): readonly FileDellaRicevuta[] => (numero?.carta ? ["pdf"] : FILE_DELLA_RICEVUTA);

// Tutto ciò che Manrope sa scrivere (ricevute/caratteri): con un altro carattere, un'emoji o una lettera cinese, Typst non fa il
// PDF, e riprovare non serve. Anche i segni senza forma che capitano copiando un testo non lo fermano. Una prova li stampa tutti.
const NON_SI_STAMPA =
  /[^\s\x20-\x7e\xa0-\u0113\u0116-\u012b\u012e-\u0131\u0134-\u0137\u0139-\u013e\u0141-\u0148\u014a-\u014d\u0150-\u017e\u0192\u01a0\u01a1\u01af\u01b0\u0218-\u021b\u0259\u02c6\u02c7\u02d8-\u02dd\u0374\u0375\u037e\u0384-\u038a\u038c\u038e-\u03a1\u03a3-\u03ce\u0400-\u045f\u0490\u0491\u04ae\u04af\u04ba\u04bb\u04e8\u04e9\u1e80-\u1e85\u1e9e\u1ea0-\u1ef9\u200b-\u200f\u2011\u2013\u2014\u2018-\u201a\u201c-\u2022\u2026\u202a-\u202e\u2030\u2039\u203a\u2044\u2060-\u206f\u2070\u2074-\u2079\u2080-\u2089\u20a3\u20a9-\u20ac\u20ae\u20b1\u20b4\u20b9\u20ba\u20bd\u20bf\u2116\u2122\u2190-\u2193\u21b5\u2202\u2205\u220f\u2211\u2212\u2215\u221a\u221e\u222b\u2248\u2260\u2264\u2265\u25ca\ufb01\ufb02]+/u;
export const cheNonSiStampa = (testo: string): string | null => NON_SI_STAMPA.exec(testo.normalize("NFC"))?.[0] ?? null;
// Un nome già salvato: si corregge dov'è scritto, non qui. L'indirizzo si ferma quando nasce la casa (creaCasa).
export const daRiscrivere = (cosa: string) => `«${cosa}» sulla ricevuta non si può stampare. Riscrivi in lettere latine il nome che lo contiene, poi registra di nuovo.`;

export type ParteInRicevuta = { chi: string; forma: Forma; societa: boolean };
// Un mese: quanto è dovuto (canone e oneri), quanto era già arrivato prima e quanto si paga con questa ricevuta.
export type MeseInRicevuta = { mese: string; canone: number; oneri: number; giaPagato: number; pagato: number };
export type DatiDellaRicevuta = {
  // Vuoti nell'anteprima: il numero e l'ora nascono con l'incasso. Il numero di una ricevuta di carta si sa già.
  numero: NumeroDellaRicevuta | null;
  registrataIl: string | null;
  giorno: string;
  // Quando si è segnata in Connetto una ricevuta di carta: «giorno» è quello scritto sul foglio.
  segnataIl?: string;
  // Solo di un bonifico (sessione 7b): il giorno in cui è arrivato sul conto di ƎE. «giorno» è quello in cui si registra.
  arrivatoIl?: string;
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
export const conIlRuolo = (p: ParteInRicevuta, ruolo: keyof typeof RUOLI) =>
  `${p.chi}, ${RUOLI[ruolo][p.societa ? "femminile" : (p.forma ?? "nessuna")]}`;

// «di carta n. 12 del blocchetto», anche quando non si sa quale.
const conIlBlocchetto = (n: NumeroDellaRicevuta) => `${numeroDellaRicevuta(n)}${n.blocchetto ? "" : " del blocchetto"}`;

const ora = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "numeric", minute: "2-digit" });
// Il piede e l'indirizzo, uguali sulla ricevuta della consegna (ricevuta-della-consegna.ts). Senza l'ora, nell'anteprima, niente.
export const registrataDa = (d: { da: string; giorno: string; registrataIl: string | null }) =>
  d.registrataIl && `Registrata da ${d.da} ${ilGiorno(d.giorno)} alle ${ora.format(new Date(d.registrataIl))}.`;
export const casaInParole = (c: DatiDellaRicevuta["casa"]) => `${c.via} ${c.civico}${c.interno ? `, int. ${c.interno}` : ""}, ${c.cap ? `${c.cap} ` : ""}${c.comune}`;
export const MEZZO = "Contanti, in agenzia";
export type MezzoDellaConsegna = "contanti" | "bonifico";
export type MezzoDellIncasso = "contanti" | "bonifico";
const somma = (mesi: readonly MeseInRicevuta[], quanto: (m: MeseInRicevuta) => number) => mesi.reduce((s, m) => s + quanto(m), 0);
const dovuto = (m: MeseInRicevuta) => m.canone + m.oneri;
const residuo = (m: MeseInRicevuta) => dovuto(m) - m.giaPagato - m.pagato;

type Colonna = [string, (m: MeseInRicevuta) => number];

// Chi ha registrato il pagamento e qual è l'originale: le stesse parole nel PDF e nelle pagine dei clienti (PRODUCT.md §12,
// 22/12/2026; «dà a chi paga» dal 24/12/2026, perché le legge anche chi possiede). «giorno»: quello in cui si è registrato.
export const ORIGINALE_DI_CARTA = "L'originale è il foglio firmato.";
// Chi paga con un bonifico non è al banco, e nessuno gli dà un foglio firmato: se gli serve, lo chiede (sessione 7b; da
// confermare con il commercialista).
const FIRMATA_SE_SERVE = "Per averla su carta, firmata da ƎE, chiedila in agenzia.";
export const registrataEOriginale = ({ da, giorno, importo, carta, mezzo = "contanti" }: { da: string; giorno: string; importo: number; carta?: number | null; mezzo?: MezzoDellIncasso }) => ({
  registrato: `Pagamento registrato da ${da} per ƎE ${ilGiorno(giorno)}.`,
  originale: mezzo === "bonifico" ? FIRMATA_SE_SERVE : carta ? ORIGINALE_DI_CARTA : `L'originale è il foglio firmato${vuoleLaMarca(importo) ? ", con la marca da bollo," : ""} che l'agenzia dà a chi paga.`,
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
  const diCarta = Boolean(d.numero?.carta);
  const registrataNelGiorno = d.segnataIl ?? d.giorno;
  const bollo = vuoleLaMarca(pagato);
  const { registrato, originale } = registrataEOriginale({ da: d.da, giorno: registrataNelGiorno, importo: pagato, mezzo: d.arrivatoIl ? "bonifico" : "contanti" });
  return {
    uso,
    titolo: diCarta ? "Copia della ricevuta" : "Ricevuta del canone",
    // La copia di una ricevuta di carta (DESIGN.md, «Copia della ricevuta di carta»): il perché e l'originale, in cima.
    fascia: d.numero && diCarta ? `Copia della ricevuta ${conIlBlocchetto(d.numero)}, data in agenzia ${ilGiorno(d.giorno)}. ${ORIGINALE_DI_CARTA}` : null,
    numero: d.numero && numeroDellaRicevuta(d.numero),
    data: giornoConIlPrimo(d.giorno),
    agenzia: d.agenzia,
    chiPaga: conIlRuolo(d.chiPaga, "inquilino"),
    ricevutoPer: `Ricevuto da ƎE ${diUnaSocieta ? "in nome e " : ""}per conto di`,
    perContoDi: d.proprietari.map((p) => conIlRuolo(p, "proprietario")),
    casa: casaInParole(d.casa),
    colonne: colonne.map(([nome]) => nome),
    mesi: d.mesi.map((m) => ({ mese: nomeDeiMesi([m.mese]), cifre: colonne.map(([, quanto]) => euro(quanto(m))) })),
    sopraIlTotale: sopraIlTotale.map(([etichetta, cifra]) => ({ etichetta, cifra: euro(cifra) })),
    pagato: euro(pagato),
    inLettere: inLettere(pagato),
    mezzo: d.arrivatoIl ? `Bonifico, arrivato sul conto di ƎE ${ilGiorno(d.arrivatoIl)}` : MEZZO,
    nonEFattura: diUnaSocieta,
    bollo,
    firma: d.da,
    registrato,
    originale: diCarta ? null : originale,
    registrata: registrataDa({ ...d, giorno: registrataNelGiorno }),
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
