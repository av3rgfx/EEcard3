import { describe, expect, test } from "vitest";
import { CONSEGNA_A_DAVIDE, CONSEGNA_A_MARTA, CONSEGNA_CON_BONIFICO, CONSEGNA_CONFERMATA, CONSEGNE_DI_PROVA } from "../prova/ricevute";
import { fileInParole } from "../src/lavoro/incasso";
import { inParole, type DatiDellaConsegna } from "../src/lavoro/ricevuta-della-consegna";

// Che cosa c'è scritto sulla ricevuta della consegna (pezzo 6, sessione 6c; DESIGN.md, «Campi della ricevuta della consegna»;
// ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md, scheda 3 e scelte B e D). Solo dati inventati.

const foglio = (altro: Partial<DatiDellaConsegna> = {}) => inParole({ ...CONSEGNA_A_MARTA, ...altro }, "foglio");
const [GENNAIO] = CONSEGNA_A_MARTA.mesi as [DatiDellaConsegna["mesi"][number]];
const GLICINI = { chi: "Glicini Immobiliare S.r.l.", forma: null, societa: true };

describe("Marta ritira gennaio (storia 1, passo 4)", () => {
  test("titolo, numero suo, data, a chi, di chi è la casa, dov'è", () => {
    expect(foglio()).toMatchObject({
      titolo: "Ricevuta della consegna",
      numero: "n.\u00a01/2027",
      data: "14 gennaio 2027",
      voci: [
        { etichetta: "Consegnata a", valori: ["Marta Ferri, proprietaria, indicata nell'incarico"] },
        { etichetta: "Proprietari", valori: ["Marta Ferri", "Paolo Gentile"] },
        { etichetta: "Casa", valori: ["Via dei Tigli 14, int. 3, Bologna"] },
      ],
      mezzo: "Contanti, in agenzia",
      registrata: "Registrata da Sara Bianchi il 14 gennaio 2027 alle 11:05.",
    });
  });
  test("il mese con la ricevuta del canone, l'incassato, il compenso e il netto", () => {
    expect(foglio().colonne).toEqual(["Mese", "Ricevuta del canone", "Incassato", "Compenso", "Netto"]);
    expect(foglio().mesi).toEqual([
      { mese: "Gennaio 2027", parte: null, ricevute: ["n.\u00a01/2027 del 12 gennaio 2027"], cifre: ["1.275,00 €", "63,75 €", "1.211,25 €"] },
    ]);
    expect(foglio().correzioni).toEqual([]);
  });
  test("i totali: incassato, meno il compenso con la sua fattura, consegnato in cifre e in lettere", () => {
    expect(foglio()).toMatchObject({
      sopraIlTotale: [
        { etichetta: "Incassato", cifra: "1.275,00 €" },
        { etichetta: "Compenso di ƎE trattenuto, fattura n.\u00a091/2026", cifra: "−\u00a063,75 €" },
      ],
      consegnato: "1.211,25 €",
      inLettere: "euro milleduecentoundici/25",
    });
  });
  test("due firme, e due copie solo sul foglio", () => {
    expect(foglio().firme).toEqual([
      { per: "Per ƎE", nome: "Sara Bianchi" },
      { per: "Per ricevuta", nome: "Marta Ferri" },
    ]);
    expect(foglio().copie).toEqual(["Copia per chi ritira", "Copia per l'agenzia"]);
    expect(inParole(CONSEGNA_A_MARTA, "pdf").copie).toEqual([null]);
  });
  test("il PDF dice solo ciò che è già vero: registrata, mai firmata (scelta D)", () => {
    const pdf = inParole(CONSEGNA_A_MARTA, "pdf");
    expect(pdf).toMatchObject({
      uso: "pdf",
      registrato: "Consegna registrata da Sara Bianchi per ƎE il 14 gennaio 2027.",
      originale: "L'originale è il foglio firmato, in due copie: una per chi ritira, una resta in agenzia.",
    });
    expect(JSON.stringify(pdf)).not.toMatch(/firmat[ao] da/i);
  });
  test("nell'anteprima mancano il numero e l'ora, che nascono con la consegna", () => {
    expect(foglio({ numero: null, registrataIl: null })).toMatchObject({ numero: null, registrata: null });
  });
  test("i dati di ƎE che mancano restano mancanti: nessuno li inventa", () => {
    expect(foglio().agenzia).toEqual({ ragioneSociale: null, partitaIva: null, sede: null, banco: "Via dell'Indipendenza 21, Bologna" });
  });
});

describe("chi riceve e chi ritira", () => {
  const voce = (d: ReturnType<typeof foglio>, etichetta: string) => d.voci.find((v) => v.etichetta === etichetta)?.valori;
  test("una proprietaria sola: niente riga dei proprietari, il suo ruolo è già scritto", () => {
    const sola = foglio({ proprietari: CONSEGNA_A_MARTA.proprietari.slice(0, 1) });
    expect(sola.voci.map((v) => v.etichetta)).toEqual(["Consegnata a", "Casa"]);
    expect(voce(sola, "Consegnata a")).toEqual(["Marta Ferri, proprietaria"]);
  });
  test("Davide, con la delega di Marta: per delega di chi e di che giorno, e firma lui (storia 2)", () => {
    const d = inParole(CONSEGNA_A_DAVIDE, "foglio");
    expect(voce(d, "Consegnata a")).toEqual(["Davide Serra, per delega di Marta Ferri del 4 febbraio 2027"]);
    expect(voce(d, "Proprietari")).toEqual(["Marta Ferri, indicata nell'incarico", "Paolo Gentile"]);
    expect(d.firme[1]).toEqual({ per: "Per ricevuta", nome: "Davide Serra, per delega di Marta Ferri" });
  });
  test("con la delega di una proprietaria sola, la riga dice di chi è la casa", () => {
    const d = inParole({ ...CONSEGNA_A_DAVIDE, proprietari: CONSEGNA_A_MARTA.proprietari.slice(0, 1) }, "foglio");
    expect(voce(d, "Proprietà")).toEqual(["Marta Ferri"]);
  });
  test("una società: ritira e firma chi la rappresenta, o chi ha la sua delega", () => {
    const societa = { chiRiceve: GLICINI, rappresentante: "Giorgio Valli", proprietari: [{ ...GLICINI, indicata: true }] };
    const diretta = foglio(societa);
    expect(voce(diretta, "Consegnata a")).toEqual(["Glicini Immobiliare S.r.l., proprietaria", "Rappresentata da Giorgio Valli"]);
    expect(diretta.firme[1]).toEqual({ per: "Per ricevuta", nome: "Giorgio Valli, per Glicini Immobiliare S.r.l." });
    const conDelega = foglio({ ...societa, delega: { nome: "Davide Serra", del: "2027-01-11" } });
    expect(voce(conDelega, "Consegnata a")).toEqual(["Davide Serra, per delega di Giorgio Valli dell'11 gennaio 2027", "Giorgio Valli rappresenta Glicini Immobiliare S.r.l."]);
    expect(voce(conDelega, "Proprietà")).toEqual(["Glicini Immobiliare S.r.l."]);
    expect(conDelega.firme[1]).toEqual({ per: "Per ricevuta", nome: "Davide Serra, per delega di Giorgio Valli, per Glicini Immobiliare S.r.l." });
  });
  test("senza la forma scelta in agenzia, nessun genere", () => {
    const senza = foglio({ chiRiceve: { chi: "Andrea Conti", forma: null, societa: false } });
    expect(voce(senza, "Consegnata a")).toEqual(["Andrea Conti, proprietà, persona indicata nell'incarico"]);
    const uomo = foglio({ chiRiceve: { chi: "Paolo Gentile", forma: "maschile", societa: false } });
    expect(voce(uomo, "Consegnata a")).toEqual(["Paolo Gentile, proprietario, indicato nell'incarico"]);
  });
});

// Sessione 6e; DESIGN.md, «Campi della ricevuta della consegna»: nessuna firma in agenzia, al suo posto la conferma di chi riceve.
describe("con un bonifico", () => {
  const societa = { chiRiceve: GLICINI, rappresentante: "Giorgio Valli", proprietari: [{ ...GLICINI, indicata: true }] };
  test("una copia sola, senza firme: il foglio dice come si conferma", () => {
    expect(inParole(CONSEGNA_CON_BONIFICO, "foglio")).toMatchObject({
      copie: [null],
      firme: [],
      mezzo: "Bonifico di ƎE",
      conferma: { titolo: "Conferma della proprietaria", testo: "Marta Ferri conferma in Connetto con «Ricevuto», quando il bonifico è arrivato.", arrivata: false },
    });
    const titolo = (chiRiceve: DatiDellaConsegna["chiRiceve"]) => inParole({ ...CONSEGNA_CON_BONIFICO, chiRiceve }, "foglio").conferma?.titolo;
    expect(titolo({ chi: "Paolo Gentile", forma: "maschile", societa: false })).toBe("Conferma del proprietario");
    expect(titolo({ chi: "Andrea Conti", forma: null, societa: false })).toBe("Conferma della proprietà");
  });
  test("il PDF: inviata, in attesa del «Ricevuto»; poi confermata, da chi e quando", () => {
    expect(inParole(CONSEGNA_CON_BONIFICO, "pdf")).toMatchObject({
      conferma: { testo: "Consegna inviata, in attesa del «Ricevuto» di Marta Ferri.", arrivata: false },
      registrato: "Consegna registrata da Sara Bianchi per ƎE il 14 gennaio 2027.",
      originale: "La contabile del bonifico è in Connetto.",
    });
    expect(inParole(CONSEGNA_CONFERMATA, "confermata")).toMatchObject({ conferma: { testo: "Consegna confermata da Marta Ferri il 16 gennaio 2027 con «Ricevuto».", arrivata: true }, copie: [null] });
  });
  test("per una società conferma chi la rappresenta quel giorno, che può essere un'altra persona", () => {
    const d = { ...CONSEGNA_CON_BONIFICO, ...societa };
    expect(inParole(d, "foglio").conferma?.testo).toBe("Chi rappresenta Glicini Immobiliare S.r.l. conferma in Connetto con «Ricevuto», quando il bonifico è arrivato.");
    expect(inParole(d, "pdf").conferma?.testo).toBe("Consegna inviata, in attesa del «Ricevuto» di chi rappresenta Glicini Immobiliare S.r.l.");
    expect(inParole({ ...d, conferma: { da: "Teresa Bassi", giorno: "2027-01-18" } }, "confermata").conferma?.testo).toBe(
      "Consegna confermata da Teresa Bassi, per Glicini Immobiliare S.r.l., il 18 gennaio 2027 con «Ricevuto».",
    );
  });
  test("in contanti niente conferma: vale la firma", () => {
    expect(foglio().conferma).toBeNull();
  });
});

describe("il conto, com'è salvato", () => {
  test("il compenso corretto: la cifra trattenuta, quella del calcolo e il perché", () => {
    const d = inParole(CONSEGNA_A_DAVIDE, "foglio");
    expect(d.mesi[0]?.cifre).toEqual(["940,00 €", "45,00 €", "895,00 €"]);
    expect(d.correzioni).toEqual(["Compenso di febbraio 2027: il calcolo dava 47,00 €. Perché: sconto di febbraio."]);
    expect(d.sopraIlTotale[1]).toEqual({ etichetta: "Compenso di ƎE trattenuto, fattura n.\u00a012/2027", cifra: "−\u00a045,00 €" });
    expect(d.consegnato).toBe("895,00 €");
  });
  test("un motivo che finisce già con il punto non ne ha due", () => {
    const d = foglio({ mesi: [{ ...GENNAIO, compenso: 0, motivo: "Regalo di benvenuto." }], fattura: null });
    expect(d.correzioni).toEqual(["Compenso di gennaio 2027: il calcolo dava 63,75 €. Perché: Regalo di benvenuto."]);
  });
  test("se il compenso non si trattiene c'è scritto «nessuno», e niente fattura", () => {
    const d = inParole(CONSEGNE_DI_PROVA["consegna-senza-compenso"] ?? CONSEGNA_A_MARTA, "foglio");
    expect(d.mesi[0]?.cifre).toEqual(["1.275,00 €", "nessuno", "1.275,00 €"]);
    expect(d.sopraIlTotale).toEqual([]);
    expect(d.consegnato).toBe("1.275,00 €");
  });
  test("un acconto: la parte del mese, con tutte le ricevute del canone, anche di carta", () => {
    const d = inParole(CONSEGNE_DI_PROVA["consegna-di-un-acconto"] ?? CONSEGNA_A_MARTA, "foglio");
    expect(d.mesi).toEqual([
      {
        mese: "Gennaio 2027",
        parte: "una parte di 1.275,00 €",
        ricevute: ["n.\u00a01/2027 del 12 gennaio 2027", "di carta n.\u00a012 del blocchetto B, del 13 gennaio 2027"],
        cifre: ["500,00 €", "25,00 €", "475,00 €"],
      },
    ]);
  });
  test("più mesi: uno per riga, e il totale è la loro somma", () => {
    const d = foglio({ mesi: [GENNAIO, { ...GENNAIO, mese: "2027-02-01", incassato: 100001, dovuto: 100001, calcolato: 1, compenso: 1 }] });
    expect(d.mesi.map((m) => m.mese)).toEqual(["Gennaio 2027", "Febbraio 2027"]);
    expect(d.consegnato).toBe("2.211,25 €");
    expect(d.sopraIlTotale.map((r) => r.cifra)).toEqual(["2.275,01 €", "−\u00a063,76 €"]);
  });
});

test("il file si riconosce dal nome: non è quello della ricevuta del canone con lo stesso numero", () => {
  expect(fileInParole({ numero: 1, anno: 2027 })).toBe("Ricevuta-1-2027");
  expect(fileInParole({ numero: 1, anno: 2027, dellaConsegna: true })).toBe("Ricevuta-della-consegna-1-2027");
});
