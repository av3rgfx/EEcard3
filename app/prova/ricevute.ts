import type { DatiDellaRicevuta } from "../src/lavoro/ricevuta.ts";
import type { DatiDellaConsegna } from "../src/lavoro/ricevuta-della-consegna.ts";

// Le ricevute di prova: quella di Luca e le più difficili che si possono scrivere (docs/storie-di-prova.md, «Pezzo 5»). Le
// controlla veraPDF (prova/controlla-pdf.ts) e la prima serve alla velocità. Solo dati inventati.
const GENNAIO = { mese: "2027-01-01", canone: 118000, oneri: 9500, giaPagato: 0, pagato: 127500 };
const TRE_MESI = ["2026-12-01", "2027-01-01", "2027-02-01"];
export const RICEVUTA_DI_LUCA: DatiDellaRicevuta = {
  numero: { numero: 1, anno: 2027 },
  registrataIl: "2027-01-12T09:40:00.000Z",
  giorno: "2027-01-12",
  da: "Sara Bianchi",
  agenzia: { ragioneSociale: null, partitaIva: null, sede: null, banco: "Via dell'Indipendenza 21, Bologna" },
  chiPaga: { chi: "Luca Benassi", forma: "maschile", societa: false },
  proprietari: [
    { chi: "Marta Ferri", forma: "femminile", societa: false },
    { chi: "Paolo Gentile", forma: "maschile", societa: false },
  ],
  casa: { via: "Via dei Tigli", civico: "14", interno: "3", cap: null, comune: "Bologna" },
  mesi: [GENNAIO],
};

// La copia di una ricevuta di carta (sessione 5e): il giorno del foglio, e quello in cui si è segnata.
const DI_CARTA = { numero: null, anno: 2027, carta: 12, blocchetto: null };
export const RICEVUTA_DI_CARTA: DatiDellaRicevuta = {
  ...RICEVUTA_DI_LUCA,
  numero: DI_CARTA,
  registrataIl: "2027-01-08T09:05:00.000Z",
  giorno: "2027-01-07",
  segnataIl: "2027-01-08",
  mesi: ["2026-12-01", "2027-01-01"].map((mese) => ({ ...GENNAIO, mese })),
};

// Un bonifico arrivato sul conto di ƎE (sessione 7b): il giorno della banca, e quello in cui si è registrato, anche dell'anno dopo.
const CON_BONIFICO: DatiDellaRicevuta = { ...RICEVUTA_DI_LUCA, registrataIl: "2027-01-04T09:10:00.000Z", giorno: "2027-01-04", arrivatoIl: "2026-12-31" };

export const RICEVUTE_DI_PROVA: Record<string, DatiDellaRicevuta> = {
  "due-proprietari": RICEVUTA_DI_LUCA,
  "con-bonifico": CON_BONIFICO,
  "con-bonifico-di-meno": { ...CON_BONIFICO, mesi: [{ ...GENNAIO, giaPagato: 50000, pagato: 76500 }] },
  "di-carta": RICEVUTA_DI_CARTA,
  "di-carta-difficile": { ...RICEVUTA_DI_CARTA, numero: { ...DI_CARTA, carta: 999_999_999, blocchetto: "BLOCCHETTO" }, da: "Maria Annunziata Bartolomei Castelbarco Visconti" },
  "sotto-la-marca": { ...RICEVUTA_DI_LUCA, mesi: [{ ...GENNAIO, giaPagato: 120000, pagato: 7500 }] },
  acconto: { ...RICEVUTA_DI_LUCA, mesi: [{ ...GENNAIO, pagato: 50000 }] },
  "tre-mesi": { ...RICEVUTA_DI_LUCA, mesi: TRE_MESI.map((mese) => ({ ...GENNAIO, mese })) },
  "casa-di-una-societa": { ...RICEVUTA_DI_LUCA, proprietari: [{ chi: "Glicini Immobiliare S.r.l.", forma: null, societa: true }] },
  // La tabella passa alla seconda pagina, con la sua intestazione.
  "trenta-mesi": { ...RICEVUTA_DI_LUCA, mesi: Array.from({ length: 30 }, (_, n) => ({ ...GENNAIO, mese: `${String(2024 + Math.floor(n / 12))}-${String((n % 12) + 1).padStart(2, "0")}-01` })) },
  // Tutto insieme: una società inquilina, nomi e indirizzi lunghissimi, tre mesi, un acconto, i dati di ƎE compilati.
  "nomi-lunghi": {
    numero: { numero: 12345, anno: 2027 },
    registrataIl: "2027-01-12T09:40:00.000Z",
    giorno: "2027-01-12",
    da: "Maria Annunziata Bartolomei Castelbarco Visconti",
    agenzia: {
      ragioneSociale: "Società Inventata per la Gestione delle Locazioni Residenziali e Commerciali dell'Emilia-Romagna S.r.l. a socio unico",
      partitaIva: "01234567890",
      sede: "Via della Costituzione della Repubblica Italiana 1234, 40121 San Giovanni in Persiceto",
      banco: "Via dell'Indipendenza 21, Bologna",
    },
    chiPaga: { chi: "Officine Meccaniche di Precisione dell'Appennino Tosco-Emiliano di Benassi, Galli e Associati S.n.c.", forma: null, societa: true },
    proprietari: [
      { chi: "Maria Antonietta Guglielmina Montecuccoli degli Erri di Castelfranco", forma: "femminile", societa: false },
      { chi: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft S.p.A.", forma: null, societa: true },
    ],
    casa: { via: "Via Santa Maria Maddalena dei Pazzi alle Fornaci Vecchie di Sotto", civico: "1234/bis", interno: "scala B, piano terzo, 27", cap: "40017", comune: "San Giovanni in Persiceto" },
    mesi: [
      { mese: "2026-12-01", canone: 999999999, oneri: 1, giaPagato: 50000000, pagato: 950000000 },
      { mese: "2027-01-01", canone: 999999999, oneri: 1, giaPagato: 0, pagato: 1000000000 },
      { mese: "2027-02-01", canone: 999999999, oneri: 1, giaPagato: 0, pagato: 30000000 },
    ],
  },
};

// Le ricevute della consegna (pezzo 6, sessione 6c; docs/storie-di-prova.md, «Pezzo 6»): Marta che ritira gennaio, Davide con
// la delega e il compenso corretto, e le più difficili.
const GENNAIO_CONSEGNATO: DatiDellaConsegna["mesi"][number] = {
  mese: "2027-01-01",
  dovuto: 127500,
  ricevute: [{ numero: 1, anno: 2027, giorno: "2027-01-12" }],
  incassato: 127500,
  calcolato: 6375,
  compenso: 6375,
  motivo: null,
};
const DI_MARTA_E_PAOLO: DatiDellaConsegna["proprietari"] = [
  { chi: "Marta Ferri", forma: "femminile", societa: false, indicata: true },
  { chi: "Paolo Gentile", forma: "maschile", societa: false, indicata: false },
];
export const CONSEGNA_A_MARTA: DatiDellaConsegna = {
  numero: { numero: 1, anno: 2027 },
  registrataIl: "2027-01-14T10:05:00.000Z",
  giorno: "2027-01-14",
  da: "Sara Bianchi",
  agenzia: RICEVUTA_DI_LUCA.agenzia,
  chiRiceve: { chi: "Marta Ferri", forma: "femminile", societa: false },
  rappresentante: null,
  delega: null,
  proprietari: DI_MARTA_E_PAOLO,
  casa: RICEVUTA_DI_LUCA.casa,
  mesi: [GENNAIO_CONSEGNATO],
  trattenuto: true,
  fattura: "91/2026",
  mezzo: "contanti",
  conferma: null,
};
// La stessa somma con un bonifico (sessione 6e): in attesa del «Ricevuto», e dopo.
export const CONSEGNA_CON_BONIFICO: DatiDellaConsegna = { ...CONSEGNA_A_MARTA, mezzo: "bonifico" };
export const CONSEGNA_CONFERMATA: DatiDellaConsegna = { ...CONSEGNA_CON_BONIFICO, conferma: { da: "Marta Ferri", giorno: "2027-01-16" } };
export const CONSEGNA_A_DAVIDE: DatiDellaConsegna = {
  ...CONSEGNA_A_MARTA,
  numero: { numero: 2, anno: 2027 },
  registrataIl: "2027-02-05T10:12:00.000Z",
  giorno: "2027-02-05",
  delega: { nome: "Davide Serra", del: "2027-02-04" },
  casa: { via: "Via del Pratello", civico: "12", interno: "2", cap: null, comune: "Bologna" },
  mesi: [
    { mese: "2027-02-01", dovuto: 94000, ricevute: [{ numero: 3, anno: 2027, giorno: "2027-02-03" }], incassato: 94000, calcolato: 4700, compenso: 4500, motivo: "sconto di febbraio" },
  ],
  fattura: "12/2027",
};
const MOTIVO_LUNGO = "sconto concordato al telefono con la proprietaria per il ritardo nella riparazione della caldaia, valido solo per questo mese e già scritto nella fattura elettronica inviata il giorno prima della consegna";
export const CONSEGNE_DI_PROVA: Record<string, DatiDellaConsegna> = {
  "consegna-a-marta": CONSEGNA_A_MARTA,
  "consegna-a-davide": CONSEGNA_A_DAVIDE,
  "consegna-senza-compenso": { ...CONSEGNA_A_MARTA, trattenuto: false, fattura: null, mesi: [{ ...GENNAIO_CONSEGNATO, calcolato: 0, compenso: 0 }] },
  // Un acconto e il resto, uno con la ricevuta di carta, nello stesso mese.
  "consegna-di-un-acconto": {
    ...CONSEGNA_A_MARTA,
    mesi: [
      { ...GENNAIO_CONSEGNATO, ricevute: [{ numero: 1, anno: 2027, giorno: "2027-01-12" }, { numero: null, anno: 2027, carta: 12, blocchetto: "B", giorno: "2027-01-13" }], incassato: 50000, calcolato: 2500, compenso: 2500 },
    ],
  },
  "consegna-a-una-societa": {
    ...CONSEGNA_A_MARTA,
    chiRiceve: { chi: "Glicini Immobiliare S.r.l.", forma: null, societa: true },
    rappresentante: "Giorgio Valli",
    proprietari: [{ chi: "Glicini Immobiliare S.r.l.", forma: null, societa: true, indicata: true }],
  },
  // Sette mesi, tutti corretti con un motivo lunghissimo: la ricevuta passa alla seconda pagina, in tutte e due le copie.
  "consegna-di-sette-mesi": {
    ...CONSEGNA_A_DAVIDE,
    mesi: ["2026-07-01", "2026-08-01", "2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01"].map((mese, n) => ({
      ...GENNAIO_CONSEGNATO,
      mese,
      ricevute: [{ numero: 400 + n, anno: 2027, giorno: "2027-01-12" }],
      compenso: 6000 + n,
      motivo: MOTIVO_LUNGO,
    })),
  },
  // Tutto insieme: una società, un delegato, nomi e indirizzi lunghissimi, i dati di ƎE compilati.
  "consegna-con-nomi-lunghi": {
    numero: { numero: 12345, anno: 2027 },
    registrataIl: "2027-01-14T10:05:00.000Z",
    giorno: "2027-01-14",
    da: "Maria Annunziata Bartolomei Castelbarco Visconti",
    agenzia: {
      ragioneSociale: "Società Inventata per la Gestione delle Locazioni Residenziali e Commerciali dell'Emilia-Romagna S.r.l. a socio unico",
      partitaIva: "01234567890",
      sede: "Via della Costituzione della Repubblica Italiana 1234, 40121 San Giovanni in Persiceto",
      banco: "Via dell'Indipendenza 21, Bologna",
    },
    chiRiceve: { chi: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft S.p.A.", forma: null, societa: true },
    rappresentante: "Maria Antonietta Guglielmina Montecuccoli degli Erri di Castelfranco",
    delega: { nome: "Massimiliano Alessandro Ferdinando Della Gherardesca Pallavicini Rospigliosi", del: "2027-01-11" },
    proprietari: [
      { chi: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft S.p.A.", forma: null, societa: true, indicata: true },
      { chi: "Maria Antonietta Guglielmina Montecuccoli degli Erri di Castelfranco", forma: "femminile", societa: false, indicata: false },
    ],
    casa: { via: "Via Santa Maria Maddalena dei Pazzi alle Fornaci Vecchie di Sotto", civico: "1234/bis", interno: "scala B, piano terzo, 27", cap: "40017", comune: "San Giovanni in Persiceto" },
    mesi: [
      { ...GENNAIO_CONSEGNATO, ricevute: [{ numero: null, anno: 2027, carta: 999_999_999, blocchetto: "BLOCCHETTO", giorno: "2027-01-12" }], dovuto: 999_999_999, incassato: 499_900, calcolato: 24_995, compenso: 100, motivo: MOTIVO_LUNGO },
    ],
    trattenuto: true,
    fattura: "FPR-ELETTRONICA-2027/0000000000000001-BIS",
    mezzo: "contanti",
    conferma: null,
  },
};
CONSEGNE_DI_PROVA["consegna-con-bonifico"] = CONSEGNA_CON_BONIFICO;
CONSEGNE_DI_PROVA["consegna-confermata"] = CONSEGNA_CONFERMATA;
CONSEGNE_DI_PROVA["consegna-con-bonifico-e-nomi-lunghi"] = { ...(CONSEGNE_DI_PROVA["consegna-con-nomi-lunghi"] ?? CONSEGNA_A_MARTA), delega: null, mezzo: "bonifico" };
