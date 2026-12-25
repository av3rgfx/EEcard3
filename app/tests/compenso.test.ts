import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { COME_SI_CALCOLA, compensoDaTrattenere, compensoFinoA, ilConto, leggiLaRegola, regolaCompleta, regolaInParole, valoreScritto, type RegolaDelCompenso } from "../src/lavoro/compenso";

// Il conto del compenso (pezzo 6, sessione 6a; scelta J del ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md):
// centesimi interi, un arrotondamento sul mese, acconti che insieme fanno il compenso del mese.

const regola = (come: RegolaDelCompenso["come"], valore: number, iva: RegolaDelCompenso["iva"] = "compresa"): RegolaDelCompenso => ({ come, valore, iva });
const TIGLI = { canone: 118_000, oneri: 9_500 };

describe("il compenso di un mese pagato per intero", () => {
  test.each([
    ["5% di canone e spese, IVA compresa (storia 1)", regola("percentuale-canone-e-spese", 500), TIGLI, 6_375],
    ["5% del solo canone", regola("percentuale-canone", 500), TIGLI, 5_900],
    ["5% di canone e spese più IVA", regola("percentuale-canone-e-spese", 500, "da-aggiungere"), TIGLI, 7_778],
    ["cifra fissa, IVA compresa", regola("fisso", 5_000), TIGLI, 5_000],
    ["cifra fissa più IVA", regola("fisso", 5_000, "da-aggiungere"), TIGLI, 6_100],
    ["storia 2, Via del Pratello", regola("percentuale-canone-e-spese", 500), { canone: 88_000, oneri: 6_000 }, 4_700],
    ["mezzo centesimo, arrotondato per eccesso", regola("percentuale-canone", 500), { canone: 10_010, oneri: 0 }, 501],
    ["8,25%", regola("percentuale-canone", 825), { canone: 85_000, oneri: 6_000 }, 7_013],
    ["la cifra fissa non supera ciò che è arrivato", regola("fisso", 200_000), TIGLI, 127_500],
  ])("%s", (_nome, r, mese, atteso) => {
    expect(compensoFinoA(r, mese, mese.canone + mese.oneri)).toBe(atteso);
  });

  test("con importi al limite non perde precisione", () => {
    const mese = { canone: 1_000_000_000, oneri: 999_999_999 };
    expect(compensoFinoA(regola("percentuale-canone-e-spese", 3_333, "da-aggiungere"), mese, 1_999_999_999)).toBe(813_252_000);
  });
});

// Una regola, un mese e da uno a tre incassi che lo pagano tutto.
const mesePagato = fc
  .record({
    come: fc.constantFrom(...COME_SI_CALCOLA),
    grezzo: fc.integer({ min: 1, max: 10_000 }),
    iva: fc.constantFrom("compresa", "da-aggiungere"),
    canone: fc.integer({ min: 1, max: 2_000_000 }),
    oneri: fc.integer({ min: 0, max: 300_000 }),
    tagli: fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { maxLength: 2 }),
  })
  .map(({ come, grezzo, iva, canone, oneri, tagli }) => {
    const dovuto = canone + oneri;
    const fermate = [...tagli.map((t) => Math.floor(t * dovuto)), dovuto].sort((a, b) => a - b);
    const incassi = fermate.map((f, n) => f - (fermate[n - 1] ?? 0)).filter((i) => i > 0);
    return { regola: { come, valore: come === "fisso" ? grezzo * 20 : grezzo, iva }, mese: { canone, oneri }, incassi };
  });

describe("gli acconti", () => {
  test("la percentuale si calcola su tutto ciò che è arrivato, meno quanto già trattenuto", () => {
    expect(ilConto(regola("percentuale-canone-e-spese", 500), { canone: 85_000, oneri: 6_000 }, [50_000, 41_000])).toEqual([
      { incassato: 50_000, compenso: 2_500, netto: 47_500 },
      { incassato: 41_000, compenso: 2_050, netto: 38_950 },
    ]);
  });
  test("con la percentuale sul solo canone, di un acconto conta la parte del canone", () => {
    expect(ilConto(regola("percentuale-canone", 500), { canone: 80_000, oneri: 20_000 }, [50_000, 50_000]).map((p) => p.compenso)).toEqual([2_000, 2_000]);
  });
  test("la cifra fissa si trattiene una volta sola, dal primo incasso", () => {
    expect(ilConto(regola("fisso", 5_000), TIGLI, [60_000, 67_500]).map((p) => p.compenso)).toEqual([5_000, 0]);
  });
  test("se il primo incasso non basta, il resto si trattiene dal seguente", () => {
    expect(ilConto(regola("fisso", 5_000), TIGLI, [3_000, 1_000, 123_500])).toEqual([
      { incassato: 3_000, compenso: 3_000, netto: 0 },
      { incassato: 1_000, compenso: 1_000, netto: 0 },
      { incassato: 123_500, compenso: 1_000, netto: 122_500 },
    ]);
  });

  test("compenso più netto fa sempre l'incassato, e il netto non è mai negativo", async () => {
    await fc.assert(
      fc.property(mesePagato, ({ regola: r, mese, incassi }) => {
        for (const parte of ilConto(r, mese, incassi)) {
          expect(parte.compenso + parte.netto).toBe(parte.incassato);
          expect(parte.compenso).toBeGreaterThanOrEqual(0);
          expect(parte.netto).toBeGreaterThanOrEqual(0);
          expect(Number.isSafeInteger(parte.compenso)).toBe(true);
        }
      }),
      { numRuns: 2_000 },
    );
  });
  test("le parti fanno sempre il compenso del mese intero", async () => {
    await fc.assert(
      fc.property(mesePagato, ({ regola: r, mese, incassi }) => {
        const insieme = ilConto(r, mese, incassi).reduce((s, p) => s + p.compenso, 0);
        expect(insieme).toBe(ilConto(r, mese, [mese.canone + mese.oneri])[0]?.compenso);
      }),
      { numRuns: 2_000 },
    );
  });
});

// Alla consegna (sessione 6b) il compenso di un mese si trattiene da ciò che si consegna, tenendo conto di quello già
// trattenuto nelle consegne di prima («preso»).
describe("il compenso alla consegna", () => {
  const cinque = regola("percentuale-canone-e-spese", 500);
  const PRATELLO = { canone: 88_000, oneri: 6_000 };
  test("la prima consegna di un mese, e quella dell'acconto che lo chiude", () => {
    expect(compensoDaTrattenere(cinque, PRATELLO, { incassato: 0, preso: 0 }, 94_000)).toBe(4_700);
    expect(compensoDaTrattenere(cinque, PRATELLO, { incassato: 50_000, preso: 2_500 }, 44_000)).toBe(2_200);
  });
  test("ciò che è già stato preso in più non si prende due volte, e il compenso non scende sotto zero", () => {
    expect(compensoDaTrattenere(cinque, PRATELLO, { incassato: 50_000, preso: 4_700 }, 44_000)).toBe(0);
    expect(compensoDaTrattenere(cinque, PRATELLO, { incassato: 50_000, preso: 4_000 }, 44_000)).toBe(700);
  });
  test("mai più di ciò che si consegna adesso", () => {
    expect(compensoDaTrattenere(regola("fisso", 5_000), PRATELLO, { incassato: 0, preso: 0 }, 3_000)).toBe(3_000);
    expect(compensoDaTrattenere(regola("fisso", 5_000), PRATELLO, { incassato: 3_000, preso: 3_000 }, 91_000)).toBe(2_000);
  });
  test("comunque si raggruppino gli incassi in una o più consegne, le parti fanno il compenso del mese", async () => {
    await fc.assert(
      fc.property(mesePagato, fc.array(fc.boolean(), { minLength: 3, maxLength: 3 }), ({ regola: r, mese, incassi }, insieme) => {
        // Vero: quell'incasso si consegna con il precedente.
        const consegne: number[] = [];
        incassi.forEach((i, n) => {
          if (n > 0 && insieme[n]) consegne[consegne.length - 1] = (consegne.at(-1) ?? 0) + i;
          else consegne.push(i);
        });
        const prima = { incassato: 0, preso: 0 };
        for (const incassato of consegne) {
          const compenso = compensoDaTrattenere(r, mese, prima, incassato);
          expect(compenso).toBeGreaterThanOrEqual(0);
          expect(compenso).toBeLessThanOrEqual(incassato);
          prima.incassato += incassato;
          prima.preso += compenso;
        }
        expect(prima.preso).toBe(compensoFinoA(r, mese, mese.canone + mese.oneri));
      }),
      { numRuns: 2_000 },
    );
  });
});

describe("come si scrive al banco", () => {
  test.each([
    ["5", "percentuale-canone", 500],
    ["5,5", "percentuale-canone-e-spese", 550],
    ["8.25 %", "percentuale-canone", 825],
    ["100", "percentuale-canone", 10_000],
    ["50", "fisso", 5_000],
    ["1.050,00 €", "fisso", 105_000],
  ])("«%s», %s", (scritto, come, valore) => {
    const letta = leggiLaRegola({ come, valore: scritto, iva: "compresa" });
    expect(letta).toEqual({ regola: { come, valore, iva: "compresa" }, errori: {} });
    expect(regolaCompleta(letta.regola)).toEqual(letta.regola);
  });

  test.each([
    [{ come: "percentuale-canone", valore: "0", iva: "compresa" }, { valore: "non-valido" }],
    [{ come: "percentuale-canone", valore: "101", iva: "compresa" }, { valore: "non-valido" }],
    [{ come: "percentuale-canone", valore: "5,255", iva: "compresa" }, { valore: "non-valido" }],
    [{ come: "percentuale-canone", valore: "-5", iva: "compresa" }, { valore: "non-valido" }],
    [{ come: "fisso", valore: "0,00", iva: "compresa" }, { valore: "non-valido" }],
    [{ come: "a-occhio", valore: "5", iva: "compresa" }, { come: "non-valido" }],
    [{ come: "", valore: "5", iva: "" }, { come: "non-valido" }],
    [{ come: "fisso", valore: "50", iva: "forse" }, { iva: "non-valido" }],
  ])("%j non si salva", (campi, errori) => {
    expect(leggiLaRegola(campi).errori).toEqual(errori);
  });

  test("vuota o a metà si legge, ma non è completa", () => {
    expect(leggiLaRegola({ come: "", valore: "", iva: "" })).toEqual({ regola: { come: null, valore: null, iva: null }, errori: {} });
    expect(regolaCompleta(leggiLaRegola({ come: "fisso", valore: "50", iva: "" }).regola)).toBeNull();
  });

  test("in parole, e di nuovo nel campo", () => {
    expect(regolaInParole(regola("percentuale-canone-e-spese", 500))).toBe("5% di canone e spese, IVA compresa");
    expect(regolaInParole(regola("percentuale-canone", 825, "da-aggiungere"))).toBe("8,25% del canone, senza le spese, più IVA al 22%");
    expect(regolaInParole(regola("fisso", 5_000))).toBe("50,00 € al mese, IVA compresa");
    expect([valoreScritto("percentuale-canone", 550), valoreScritto("fisso", 105_000), valoreScritto(null, null)]).toEqual(["5,5", "1.050,00", ""]);
  });
});
