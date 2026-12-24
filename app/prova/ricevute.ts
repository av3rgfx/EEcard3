import type { DatiDellaRicevuta } from "../src/lavoro/ricevuta.ts";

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

export const RICEVUTE_DI_PROVA: Record<string, DatiDellaRicevuta> = {
  "due-proprietari": RICEVUTA_DI_LUCA,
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
