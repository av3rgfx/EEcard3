import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { RICEVUTA_DI_CARTA, RICEVUTA_DI_LUCA } from "../prova/ricevute";
import { fileDi, inLettere, inParole, registrataEOriginale, vuoleLaMarca, type DatiDellaRicevuta } from "../src/lavoro/ricevuta";

// Che cosa c'è scritto sulla ricevuta del canone (pezzo 5, sessione 5c; DESIGN.md, «Ricevute stampate (percorso 1)»; ticket
// .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md, schede 3 e 6). Solo dati inventati.

describe("l'importo in lettere", () => {
  test.each([
    [127500, "euro milleduecentosettantacinque/00"],
    [94000, "euro novecentoquaranta/00"],
    [1, "euro zero/01"],
    [100, "euro uno/00"],
    [2100, "euro ventuno/00"],
    [2800, "euro ventotto/00"],
    [3305, "euro trentatré/05"],
    [10100, "euro centouno/00"],
    [10300, "euro centotré/00"],
    [10800, "euro centotto/00"],
    [18099, "euro centottanta/99"],
    [100000, "euro mille/00"],
    [100800, "euro milleotto/00"],
    [200100, "euro duemilauno/00"],
    [2100000, "euro ventunomila/00"],
    [2300300, "euro ventitremilatré/00"],
    [499999, "euro quattromilanovecentonovantanove/99"],
    [100000000, "euro unmilione/00"],
    [250000050, "euro duemilionicinquecentomila/50"],
    [1000000000, "euro diecimilioni/00"],
  ])("%d centesimi: %s", (centesimi, scritto) => {
    expect(inLettere(centesimi)).toBe(scritto);
  });

  // Chi legge ritrova la cifra: si torna indietro dalle parole con regole scritte qui, non con quelle del codice.
  const UNITA = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
  const DECINE = ["venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];
  function sottoIMille(testo: string): number {
    if (testo === "") return 0;
    const cento = /^(.*?)cent(?:(?=ott)|o)(.*)$/.exec(testo);
    if (cento) return (cento[1] ? UNITA.indexOf(cento[1]) : 1) * 100 + sottoIMille(cento[2] ?? "");
    const intera = UNITA.indexOf(testo);
    if (intera >= 0) return intera;
    const decina = DECINE.findIndex((d) => testo.startsWith(d.slice(0, -1)));
    const nome = DECINE[decina] ?? "?";
    const resto = testo.startsWith(nome) ? testo.slice(nome.length) : testo.slice(nome.length - 1);
    return (decina + 2) * 10 + (resto ? UNITA.indexOf(resto) : 0);
  }
  function daLettere(scritto: string): number {
    const [, parole = "", centesimi = ""] = /^euro ([a-zé]+)\/(\d\d)$/.exec(scritto) ?? [];
    let resto = parole.replace("é", "e");
    let euro = 0;
    const milioni = /^(un|.+?)milion[ei](.*)$/.exec(resto);
    if (milioni) {
      euro += (milioni[1] === "un" ? 1 : sottoIMille(milioni[1] ?? "")) * 1_000_000;
      resto = milioni[2] ?? "";
    }
    const mila = /^(?:(.+?)mila|mille)(.*)$/.exec(resto);
    if (mila) {
      euro += (mila[1] ? sottoIMille(mila[1]) : 1) * 1000;
      resto = mila[2] ?? "";
    }
    return (euro + sottoIMille(resto)) * 100 + Number(centesimi);
  }
  test("su molti importi, dalle parole si ritrova la cifra", async () => {
    await fc.assert(
      fc.property(fc.oneof(fc.integer({ min: 1, max: 500_000 }), fc.integer({ min: 1, max: 1_000_000_000 })), (centesimi) => {
        expect(daLettere(inLettere(centesimi))).toBe(centesimi);
      }),
      { numRuns: 5000 },
    );
  });
});

const LUCA = RICEVUTA_DI_LUCA;
const GENNAIO = { mese: "2027-01-01", canone: 118000, oneri: 9500, giaPagato: 0, pagato: 127500 };

describe("la ricevuta di Luca (storia 1, passi 2 e 3)", () => {
  const foglio = inParole(LUCA, "foglio");
  test("titolo, numero, data, chi paga, per conto di chi, casa", () => {
    expect(foglio).toMatchObject({
      titolo: "Ricevuta del canone",
      numero: "n.\u00a01/2027",
      data: "12 gennaio 2027",
      chiPaga: "Luca Benassi, inquilino",
      ricevutoPer: "Ricevuto da ƎE per conto di",
      perContoDi: ["Marta Ferri, proprietaria", "Paolo Gentile, proprietario"],
      casa: "Via dei Tigli 14, int. 3, Bologna",
      mezzo: "Contanti, in agenzia",
      nonEFattura: false,
      firma: "Sara Bianchi",
      registrata: "Registrata da Sara Bianchi il 12 gennaio 2027 alle 10:40.",
    });
  });
  test("il mese con canone, spese e totale; il pagato in cifre e in lettere", () => {
    expect(foglio.colonne).toEqual(["Canone", "Spese", "Totale"]);
    expect(foglio.mesi).toEqual([{ mese: "Gennaio 2027", cifre: ["1.180,00 €", "95,00 €", "1.275,00 €"] }]);
    expect(foglio.sopraIlTotale).toEqual([]);
    expect(foglio.pagato).toBe("1.275,00 €");
    expect(foglio.inLettere).toBe("euro milleduecentosettantacinque/00");
  });
  test("i dati di ƎE che mancano restano mancanti: nessuno li inventa", () => {
    expect(foglio.agenzia).toEqual({ ragioneSociale: null, partitaIva: null, sede: null, banco: "Via dell'Indipendenza 21, Bologna" });
  });
  test("il PDF dice solo ciò che è già vero", () => {
    expect(inParole(LUCA, "pdf")).toMatchObject({
      uso: "pdf",
      registrato: "Pagamento registrato da Sara Bianchi per ƎE il 12 gennaio 2027.",
      originale: "L'originale è il foglio firmato, con la marca da bollo, che l'agenzia dà a chi paga.",
    });
  });
  test("con il CAP, prima del comune", () => {
    expect(inParole({ ...LUCA, casa: { ...LUCA.casa, cap: "40121" } }, "foglio").casa).toBe("Via dei Tigli 14, int. 3, 40121 Bologna");
  });
  test("senza la forma scelta in agenzia, nessun genere", () => {
    const senza = inParole({ ...LUCA, chiPaga: { ...LUCA.chiPaga, forma: null }, proprietari: [{ chi: "Andrea Conti", forma: null, societa: false }] }, "foglio");
    expect(senza.chiPaga).toBe("Luca Benassi, in affitto");
    expect(senza.perContoDi).toEqual(["Andrea Conti, proprietà"]);
  });
  test("l'11 e il 1° del mese", () => {
    expect(inParole({ ...LUCA, giorno: "2027-02-01", registrataIl: "2027-02-01T08:05:00.000Z" }, "pdf")).toMatchObject({
      data: "1° febbraio 2027",
      registrato: "Pagamento registrato da Sara Bianchi per ƎE il 1° febbraio 2027.",
      registrata: "Registrata da Sara Bianchi il 1° febbraio 2027 alle 9:05.",
    });
    expect(inParole({ ...LUCA, giorno: "2027-01-11" }, "pdf").registrato).toBe("Pagamento registrato da Sara Bianchi per ƎE l'11 gennaio 2027.");
  });
  test("nell'anteprima il numero e l'ora non ci sono ancora", () => {
    const anteprima = inParole({ ...LUCA, numero: null, registrataIl: null }, "foglio");
    expect(anteprima.numero).toBeNull();
    expect(anteprima.registrata).toBeNull();
  });
});

describe("la marca da bollo, solo sopra 77,47 €", () => {
  test("77,47 € no, 77,48 € sì", () => {
    expect([7747, 7748].map(vuoleLaMarca)).toEqual([false, true]);
  });
  test("sotto, niente riquadro e la frase del PDF non la nomina", () => {
    const piccola = { ...LUCA, mesi: [{ mese: "2027-01-01", canone: 7000, oneri: 747, giaPagato: 0, pagato: 7747 }] };
    expect(inParole(piccola, "foglio").bollo).toBe(false);
    expect(inParole(piccola, "pdf").originale).toBe("L'originale è il foglio firmato che l'agenzia dà a chi paga.");
    expect(inParole(LUCA, "foglio").bollo).toBe(true);
  });
  test("conta quanto si paga ora, non quanto è dovuto", () => {
    expect(inParole({ ...LUCA, mesi: [{ ...GENNAIO, pagato: 5000 }] }, "foglio").bollo).toBe(false);
  });
});

describe("più mesi e acconti", () => {
  test("tre mesi: una riga per mese e un totale solo", () => {
    const mesi = ["2026-12-01", "2027-01-01", "2027-02-01"].map((mese) => ({ ...GENNAIO, mese }));
    const foglio = inParole({ ...LUCA, mesi }, "foglio");
    expect(foglio.mesi.map((m) => m.mese)).toEqual(["Dicembre 2026", "Gennaio 2027", "Febbraio 2027"]);
    expect(foglio.pagato).toBe("3.825,00 €");
    expect(foglio.inLettere).toBe("euro tremilaottocentoventicinque/00");
  });
  test("un acconto: dovuto, pagato e residuo, nel mese e sopra il totale", () => {
    const foglio = inParole({ ...LUCA, mesi: [{ ...GENNAIO, pagato: 50000 }] }, "foglio");
    expect(foglio.colonne).toEqual(["Canone", "Spese", "Dovuto", "Pagato", "Residuo"]);
    expect(foglio.mesi[0]?.cifre).toEqual(["1.180,00 €", "95,00 €", "1.275,00 €", "500,00 €", "775,00 €"]);
    expect(foglio.sopraIlTotale).toEqual([
      { etichetta: "Dovuto", cifra: "1.275,00 €" },
      { etichetta: "Residuo, ancora da pagare", cifra: "775,00 €" },
    ]);
    expect(foglio.pagato).toBe("500,00 €");
  });
  test("il resto di un mese già pagato in parte: che cosa era già arrivato, e niente residuo", () => {
    const foglio = inParole({ ...LUCA, mesi: [{ ...GENNAIO, giaPagato: 50000, pagato: 77500 }] }, "foglio");
    expect(foglio.colonne).toEqual(["Canone", "Spese", "Dovuto", "Già pagato", "Pagato ora", "Residuo"]);
    expect(foglio.mesi[0]?.cifre).toEqual(["1.180,00 €", "95,00 €", "1.275,00 €", "500,00 €", "775,00 €", "0,00 €"]);
    expect(foglio.sopraIlTotale).toEqual([
      { etichetta: "Dovuto", cifra: "1.275,00 €" },
      { etichetta: "Già pagato", cifra: "500,00 €" },
    ]);
  });
  test("su molti acconti: dovuto meno già pagato meno pagato fa il residuo, riga per riga", async () => {
    const cifra = (testo: string) => Number(testo.replace(/[^\d]/g, ""));
    const mese = fc
      .tuple(fc.integer({ min: 1, max: 500_000 }), fc.integer({ min: 0, max: 50_000 }))
      .chain(([canone, oneri]) => fc.tuple(fc.constant({ canone, oneri }), fc.integer({ min: 0, max: canone + oneri - 1 })))
      .chain(([d, giaPagato]) => fc.record({ ...{ canone: fc.constant(d.canone), oneri: fc.constant(d.oneri), giaPagato: fc.constant(giaPagato) }, pagato: fc.integer({ min: 1, max: d.canone + d.oneri - giaPagato }) }));
    await fc.assert(
      fc.property(fc.array(mese, { minLength: 1, maxLength: 4 }), (mesi) => {
        const foglio = inParole({ ...LUCA, mesi: mesi.map((m, n) => ({ ...m, mese: `2027-0${String(n + 1)}-01` })) }, "foglio");
        expect(cifra(foglio.pagato)).toBe(mesi.reduce((s, m) => s + m.pagato, 0));
        for (const riga of foglio.mesi) {
          expect(riga.cifre).toHaveLength(foglio.colonne.length);
          const di = (nome: string) => cifra(riga.cifre[foglio.colonne.indexOf(nome)] ?? "0");
          expect(di("Canone") + di("Spese")).toBe(di("Dovuto") || di("Totale"));
          if (foglio.colonne.includes("Residuo")) {
            expect(di("Dovuto") - di("Già pagato") - (di("Pagato") || di("Pagato ora"))).toBe(di("Residuo"));
          }
        }
      }),
    );
  });
});

describe("la casa di una società (proposta 5)", () => {
  const glicini: DatiDellaRicevuta = { ...LUCA, proprietari: [{ chi: "Glicini Immobiliare S.r.l.", forma: null, societa: true }] };
  test("«in nome e per conto di», e la riga che non è una fattura", () => {
    expect(inParole(glicini, "foglio")).toMatchObject({
      ricevutoPer: "Ricevuto da ƎE in nome e per conto di",
      perContoDi: ["Glicini Immobiliare S.r.l., proprietaria"],
      nonEFattura: true,
    });
  });
  test("una società che paga l'affitto non cambia di chi è la casa", () => {
    const inquilina = inParole({ ...LUCA, chiPaga: { chi: "Officine Reno S.r.l.", forma: null, societa: true } }, "foglio");
    expect(inquilina).toMatchObject({ chiPaga: "Officine Reno S.r.l., inquilina", ricevutoPer: "Ricevuto da ƎE per conto di", nonEFattura: false });
  });
});

// La copia in PDF di una ricevuta di carta (sessione 5e; DESIGN.md, «Copia di una ricevuta di carta»; storia 3, passo 4).
describe("la copia di una ricevuta di carta", () => {
  const copia = inParole(RICEVUTA_DI_CARTA, "pdf");

  test("la fascia decisa, il numero del foglio e il suo giorno; registrata il giorno dopo, e niente originale da ritirare", () => {
    expect(copia).toMatchObject({
      titolo: "Copia della ricevuta",
      numero: "di carta n.\u00a012",
      data: "7 gennaio 2027",
      fascia: "Copia della ricevuta di carta n.\u00a012 del blocchetto, data in agenzia il 7 gennaio 2027. L'originale è il foglio firmato.",
      registrato: "Pagamento registrato da Sara Bianchi per ƎE l'8 gennaio 2027.",
      originale: null,
      pagato: "2.550,00 €",
    });
    expect(copia.mesi.map((m) => m.mese)).toEqual(["Dicembre 2026", "Gennaio 2027"]);
  });
  test("con il nome del blocchetto, la fascia lo dice una volta sola", () => {
    expect(inParole({ ...RICEVUTA_DI_CARTA, numero: { numero: null, anno: 2027, carta: 12, blocchetto: "B" } }, "pdf").fascia).toBe(
      "Copia della ricevuta di carta n.\u00a012 del blocchetto B, data in agenzia il 7 gennaio 2027. L'originale è il foglio firmato.",
    );
  });
  test("una ricevuta di Connetto non ha la fascia", () => {
    expect([inParole(LUCA, "pdf").fascia, inParole(LUCA, "foglio").fascia]).toEqual([null, null]);
  });
  test("ha solo il PDF, e i clienti leggono che l'originale è il foglio firmato", () => {
    expect([fileDi(RICEVUTA_DI_CARTA.numero), fileDi(LUCA.numero), fileDi(null)]).toEqual([["pdf"], ["foglio", "pdf"], ["foglio", "pdf"]]);
    expect(registrataEOriginale({ da: "Elena Riva", giorno: "2027-01-08", importo: 150000, carta: 12 }).originale).toBe("L'originale è il foglio firmato.");
  });
});
