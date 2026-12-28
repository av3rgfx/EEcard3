import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  cartaDalModulo,
  cartaGiaRegistrata,
  cosaImpedisce,
  dividi,
  entroQuando,
  fileInParole,
  giaPagato,
  inParole,
  leggiIlFoglio,
  ugualeDiOggi,
  manca,
  numeroDellaRicevuta,
  restaDaPagare,
  SOGLIA_DEI_CONTANTI,
  type MeseDaIncassare,
} from "../src/lavoro/incasso";

// La divisione di una somma sui mesi e ciò che impedisce di registrarla (pezzo 5, sessione 5b; ticket
// .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md, «Prove da scrivere prima del codice»). Solo dati inventati.

const mese = (n: number, dovuto = 127500, pagato = 0): MeseDaIncassare => {
  const quale = new Date(Date.UTC(2026, n, 1)).toISOString().slice(0, 10);
  return { mese: quale, scadenza: `${quale.slice(0, 8)}05`, dovuto, pagato, aperto: true };
};
const GENNAIO = mese(12);
const FEBBRAIO = mese(13);

describe("la divisione al centesimo", () => {
  // Da uno a dodici mesi, ognuno con il suo dovuto e, a volte, già pagato in parte; una somma fino al totale.
  const mesiESomma = fc
    .array(fc.tuple(fc.integer({ min: 1, max: 1_000_000 }), fc.double({ min: 0, max: 0.999, noNaN: true })), { minLength: 1, maxLength: 12 })
    .map((righe) => righe.map(([dovuto, quota], n) => mese(n, dovuto, Math.min(dovuto - 1, Math.floor(dovuto * quota)))))
    .chain((mesi) => fc.tuple(fc.shuffledSubarray(mesi, { minLength: mesi.length }), fc.integer({ min: 1, max: mesi.reduce((s, m) => s + manca(m), 0) })));

  test("su molti valori: le parti fanno il totale, nessuna è vuota e nessun mese supera ciò che manca", async () => {
    await fc.assert(
      fc.property(mesiESomma, ([mesi, somma]) => {
        const parti = dividi(somma, mesi);
        expect(parti.reduce((s, p) => s + p.importo, 0)).toBe(somma);
        for (const p of parti) {
          const suo = mesi.find((m) => m.mese === p.mese);
          expect(p.importo).toBeGreaterThan(0);
          expect(p.importo).toBeLessThanOrEqual(suo ? manca(suo) : 0);
        }
      }),
      { numRuns: 2000 },
    );
  });

  test("su molti valori: prima si chiude il mese più vecchio, e al massimo uno resta a metà", async () => {
    await fc.assert(
      fc.property(mesiESomma, ([mesi, somma]) => {
        const parti = dividi(somma, mesi);
        const inOrdine = [...mesi].sort((a, b) => a.mese.localeCompare(b.mese));
        expect(parti.map((p) => p.mese)).toEqual(inOrdine.slice(0, parti.length).map((m) => m.mese));
        expect(parti.slice(0, -1).map((p) => p.importo)).toEqual(inOrdine.slice(0, Math.max(0, parti.length - 1)).map(manca));
      }),
      { numRuns: 2000 },
    );
  });
});

describe("che cosa impedisce di registrare", () => {
  const prova = (altro: Partial<Parameters<typeof cosaImpedisce>[0]>) =>
    cosaImpedisce({ mesi: [GENNAIO], importo: 127500, parziali: false, contantiOggi: 0, ...altro });

  test("la somma giusta passa; un mese già pagato in parte chiede solo il resto", () => {
    expect(prova({})).toBeNull();
    expect(prova({ mesi: [{ ...GENNAIO, pagato: 50000 }], importo: 77500 })).toBeNull();
    expect(prova({ mesi: [GENNAIO, FEBBRAIO], importo: 255000 })).toBeNull();
  });

  test("senza un mese, senza un importo, con zero, o con più di quanto manca non si registra", () => {
    expect(prova({ mesi: [] })).toEqual({ perche: "nessun-mese" });
    expect(prova({ importo: null })).toEqual({ perche: "importo" });
    expect(prova({ importo: 0 })).toEqual({ perche: "importo" });
    expect(prova({ importo: 130000 })).toEqual({ perche: "troppo", totale: 127500, inPiu: 2500 });
    expect(prova({ importo: 130000, parziali: true })).toEqual({ perche: "troppo", totale: 127500, inPiu: 2500 });
  });

  test("una somma più bassa passa solo se l'incarico ammette gli acconti", () => {
    expect(prova({ importo: 100000 })).toEqual({ perche: "acconto", totale: 127500, mesi: ["2027-01-01"] });
    expect(prova({ importo: 100000, parziali: true })).toBeNull();
  });

  test("i contanti della giornata: 4.999,99 € passano, 5.000,00 € no, anche sommati a quelli di prima", () => {
    const grande = mese(12, 600000);
    const conAcconti = { mesi: [grande], parziali: true };
    expect(prova({ ...conAcconti, importo: SOGLIA_DEI_CONTANTI - 1 })).toBeNull();
    expect(prova({ ...conAcconti, importo: SOGLIA_DEI_CONTANTI })).toEqual({ perche: "contanti", giaOggi: 0 });
    expect(prova({ ...conAcconti, importo: 100000, contantiOggi: 399999 })).toBeNull();
    expect(prova({ ...conAcconti, importo: 100000, contantiOggi: 400000 })).toEqual({ perche: "contanti", giaOggi: 400000 });
  });
});

describe("le parole", () => {
  test.each([
    [{ perche: "nessun-mese" } as const, "Spunta il mese che paga."],
    [{ perche: "importo" } as const, "Scrivi quanto ricevi, per esempio 1.275,00."],
    [{ perche: "troppo", totale: 127500, inPiu: 2500 } as const, "È più di quanto manca, 1.275,00 €: il resto si dà indietro e non si registra."],
    [
      { perche: "acconto", totale: 127500, mesi: ["2027-01-01"] } as const,
      "L'incarico di questa casa non ammette acconti: per gennaio servono 1.275,00 €.",
    ],
    [
      { perche: "acconto", totale: 255000, mesi: ["2027-01-01", "2027-02-01"] } as const,
      "L'incarico di questa casa non ammette acconti: per gennaio e febbraio servono 2.550,00 €. Se non bastano, togli la spunta a un mese.",
    ],
    [
      { perche: "contanti", giaOggi: 0 } as const,
      "In contanti si arriva al massimo a 4.999,99 € al giorno per persona. Il resto si paga con un bonifico.",
    ],
    [
      { perche: "contanti", giaOggi: 382500 } as const,
      "In contanti si arriva al massimo a 4.999,99 € al giorno per persona, e Luca Benassi oggi ha già dato 3.825,00 €. Il resto si paga con un bonifico.",
    ],
  ])("%o", (impedimento, frase) => {
    expect(inParole({ ...impedimento } as Parameters<typeof inParole>[0], "Luca Benassi")).toBe(frase);
  });

  test("già pagato: chi, quando e con quale ricevuta; l'ora sola se è di oggi", () => {
    const di = { mese: "2027-02-01", chi: "Sara Bianchi", il: "2027-02-03T08:42:00Z", numero: 2, anno: 2027 };
    expect(giaPagato(di, "2027-02-03")).toBe("Febbraio è già pagato: l'ha registrato Sara Bianchi alle 9:42, ricevuta n.\u00a02/2027.");
    expect(giaPagato(di, "2027-02-11")).toBe("Febbraio è già pagato: l'ha registrato Sara Bianchi il 3 febbraio alle 9:42, ricevuta n.\u00a02/2027.");
    // Un mese di un altro anno lo dice.
    expect(giaPagato({ ...di, mese: "2026-12-01" }, "2027-02-03")).toBe("Dicembre 2026 è già pagato: l'ha registrato Sara Bianchi alle 9:42, ricevuta n.\u00a02/2027.");
    expect(numeroDellaRicevuta({ numero: 1204, anno: 2027 })).toBe("n.\u00a01204/2027");
  });

  test("stessa casa, stesso giorno e stessa cifra: avvisa, e non blocca", () => {
    const diOggi = [
      { importo: 50000, numero: 2, anno: 2027 },
      { importo: 41000, numero: 3, anno: 2027 },
      { importo: 50000, numero: 4, anno: 2027 },
    ];
    expect(ugualeDiOggi(50000, diOggi.slice(0, 2))).toBe("Oggi per questa casa c'è già un incasso di 500,00 €, ricevuta n.\u00a02/2027. Registra solo se è un altro pagamento.");
    // Se ce n'è più d'uno, dice l'ultimo.
    expect(ugualeDiOggi(50000, diOggi)).toContain("ricevuta n.\u00a04/2027");
    expect(ugualeDiOggi(50001, diOggi)).toBeNull();
    expect(ugualeDiOggi(null, diOggi)).toBeNull();
    expect(cosaImpedisce({ mesi: [{ mese: "2027-02-01", scadenza: "2027-02-05", dovuto: 141000, pagato: 50000, aperto: true }], importo: 50000, parziali: true, contantiOggi: 50000 })).toBeNull();
  });
});

describe("i mesi nella pagina", () => {
  const mese = (quale: string, pagato = 0, aperto = true): MeseDaIncassare => ({ mese: `${quale}-01`, scadenza: `${quale}-05`, dovuto: 91000, pagato, aperto });

  test("entro quando: prima e dopo la scadenza, in anticipo, e ciò che è già arrivato", () => {
    expect(entroQuando(mese("2027-02"), "2027-02-03")).toBe("entro il 5");
    expect(entroQuando(mese("2027-02"), "2027-02-05")).toBe("entro il 5");
    expect(entroQuando(mese("2027-01"), "2027-02-03")).toBe("era da pagare entro il 5");
    expect(entroQuando(mese("2027-03", 0, false), "2027-02-03")).toBe("in anticipo, entro il 5");
    // La casa attivata oggi: il mese di oggi si apre stanotte, ma non è in anticipo.
    expect(entroQuando(mese("2027-02", 0, false), "2027-02-03")).toBe("entro il 5");
    expect(entroQuando(mese("2027-02", 50000), "2027-02-03")).toBe("entro il 5, già arrivati 500,00 €");
  });

  test("con un acconto, quanto resta da pagare di ogni mese spuntato", () => {
    const tre = [mese("2027-01"), mese("2027-02"), mese("2027-03")];
    expect(restaDaPagare(50000, [mese("2027-02")])).toBe("Restano da pagare 410,00 € di febbraio.");
    expect(restaDaPagare(100000, tre)).toBe("Restano da pagare 820,00 € di febbraio e 910,00 € di marzo.");
    expect(restaDaPagare(273000, tre)).toBeNull();
  });
});

// La ricevuta di carta (sessione 5e; storia 3, passi 3–5).
describe("il foglio del blocchetto", () => {
  const leggi = (campi: Partial<Parameters<typeof leggiIlFoglio>[0]>) =>
    leggiIlFoglio({ giorno: "2027-01-07", numero: "12", blocchetto: "", ...campi }, { oggi: "2027-01-08", dal: "2025-09-01" });

  test("il giorno, il numero e il blocchetto: gli zeri davanti, gli spazi e le minuscole non fanno un altro foglio", () => {
    expect(leggi({})).toEqual({ foglio: { giorno: "2027-01-07", carta: 12, blocchetto: null }, errori: [] });
    expect(leggi({ numero: " 0012 ", blocchetto: " b " }).foglio).toEqual({ giorno: "2027-01-07", carta: 12, blocchetto: "B" });
    expect(leggi({ blocchetto: "03" }).foglio?.blocchetto).toBe("3");
    expect(leggi({ blocchetto: "0" }).foglio?.blocchetto).toBe("0");
  });

  test("ciò che non va, nell'ordine dei campi", () => {
    expect(leggi({ giorno: "", numero: "", blocchetto: "" }).errori).toEqual([{ perche: "giorno-del-foglio" }, { perche: "numero-del-foglio", manca: true }]);
    expect(leggi({ giorno: "2027-02-30" }).errori).toEqual([{ perche: "giorno-del-foglio" }]);
    expect(leggi({ giorno: "2027-01-09" }).errori).toEqual([{ perche: "giorno-dopo" }]);
    expect(leggi({ giorno: "2025-08-31" }).errori).toEqual([{ perche: "giorno-prima", dal: "2025-09-01" }]);
    expect(leggi({ numero: "12B", blocchetto: "blocchetto grande" }).errori).toEqual([{ perche: "numero-del-foglio" }, { perche: "blocchetto" }]);
  });

  test("dal modulo: solo con la spunta, e un file al posto di un testo non conta", () => {
    const modulo = new FormData();
    modulo.set("giorno", "2027-01-07");
    modulo.set("numero", new File(["12"], "12.txt"));
    expect(cartaDalModulo(modulo)).toBeNull();
    modulo.set("di-carta", "si");
    expect(cartaDalModulo(modulo)).toEqual({ giorno: "2027-01-07", numero: "", blocchetto: "" });
  });

  test.each([
    [{ perche: "giorno-del-foglio" } as const, "Scrivi il giorno che c'è sul foglio."],
    [{ perche: "giorno-dopo" } as const, "Questo giorno non è ancora arrivato: ricontrolla la data sul foglio."],
    [{ perche: "giorno-prima", dal: "2025-09-01" } as const, "L'affitto è cominciato il 1° settembre 2025: ricontrolla la data sul foglio."],
    [{ perche: "numero-del-foglio", manca: true } as const, "Scrivi il numero che c'è sul foglio."],
    [{ perche: "numero-del-foglio" } as const, "Scrivi solo il numero del foglio, per esempio 12. Se accanto c'è una lettera, va in «Blocchetto»."],
    [{ perche: "blocchetto" } as const, "Solo lettere e numeri, al massimo 10, per esempio B."],
    // I contanti contano nel giorno del foglio: il rimedio non è un bonifico, i soldi sono già stati presi.
    [
      { perche: "contanti", giaOggi: 382500, foglioDel: "2027-01-07" } as const,
      "In contanti si arriva al massimo a 4.999,99 € al giorno per persona, e Karim Haddad il 7 gennaio 2027 ha già dato 3.825,00 €. Ricontrolla il giorno e la cifra sul foglio.",
    ],
  ])("%o", (impedimento, frase) => {
    expect(inParole({ ...impedimento }, "Karim Haddad")).toBe(frase);
  });

  test("il numero e il nome del file, con e senza il blocchetto", () => {
    const dodici = { numero: null, anno: 2027, carta: 12, blocchetto: null };
    expect([numeroDellaRicevuta(dodici), fileInParole(dodici)]).toEqual(["di carta n.\u00a012", "Copia-ricevuta-di-carta-12-2027"]);
    const conB = { ...dodici, blocchetto: "B" };
    expect([numeroDellaRicevuta(conB), fileInParole(conB)]).toEqual(["di carta n.\u00a012 del blocchetto B", "Copia-ricevuta-di-carta-B-12-2027"]);
    expect(fileInParole({ numero: 1, anno: 2027, carta: null, blocchetto: null })).toBe("Ricevuta-1-2027");
  });

  test("lo stesso foglio di nuovo: chi, quando, per quali mesi e di chi", () => {
    const di = { chi: "Elena Riva", il: "2027-01-08T08:42:00Z", numero: null, anno: 2027, carta: 12, blocchetto: null, paga: "Karim Haddad", mesi: ["2026-12-01", "2027-01-01"] };
    expect(cartaGiaRegistrata(di, "2027-01-08")).toBe("La ricevuta di carta n.\u00a012 è già registrata: l'ha segnata Elena Riva alle 9:42, per dicembre e gennaio di Karim Haddad.");
    expect(cartaGiaRegistrata(di, "2027-01-11")).toContain("l'ha segnata Elena Riva l'8 gennaio alle 9:42");
  });

  test("la stessa cifra nel giorno del foglio, e un mese da prima di Connetto nella lista", () => {
    expect(ugualeDiOggi(75000, [{ importo: 75000, numero: 2, anno: 2027 }], "2027-01-07")).toBe(
      "Il 7 gennaio 2027 per questa casa c'è già un incasso di 750,00 €, ricevuta n.\u00a02/2027. Registra solo se è un altro pagamento.",
    );
    const dicembre = { mese: "2026-12-01", scadenza: "2026-12-05", pagato: 0, daPrima: "2027-01-04" };
    expect(entroQuando(dicembre, "2027-01-08")).toBe("era da pagare entro il 5, da prima di Connetto");
  });
});
