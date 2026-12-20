import { describe, expect, test } from "vitest";
import { euro, leggiData, leggiDurata, leggiImporto } from "../src/lavoro/importi";

// Importi e date scritti come capita (scelta dell'agente F del pezzo 2, ticket
// .scratch/attivazione-in-ufficio/01-revisione-attivazione.md): i centesimi esatti, senza arrotondamenti
// (ARCHITECTURE.md, «Dati e permessi», «Importi»); le date anche dal calendario.

describe("importi scritti come capita", () => {
  test.each([
    ["850", 85000],
    ["850,00", 85000],
    ["850,5", 85050],
    ["1.180,5", 118050],
    ["1180,50", 118050],
    ["1.180", 118000],
    ["1.180.000", 118000000],
    ["850.50", 85050],
    ["850.5", 85050],
    ["  850 € ", 85000],
    ["€ 1.180,00", 118000],
    ["0", 0],
    ["60,00", 6000],
    ["0,01", 1],
  ])("«%s» sono %i centesimi", (scritto, centesimi) => {
    expect(leggiImporto(scritto)).toEqual({ centesimi });
  });

  test.each([["850,123"], ["8,50,0"], ["ottocento"], ["-850"], ["850-"], ["1.18,00"], ["1,180.50"], ["12.34.56"], ["100000000"]])(
    "«%s» non è un importo",
    (scritto) => {
      expect(leggiImporto(scritto)).toEqual({ errore: "non-valido" });
    },
  );

  test("vuoto vuol dire «da inserire»", () => {
    expect(leggiImporto("")).toEqual({ vuoto: true });
    expect(leggiImporto("   ")).toEqual({ vuoto: true });
  });

  test("si scrive con la virgola e il punto delle migliaia", () => {
    expect(euro(85000)).toBe("850,00 €");
    expect(euro(118050)).toBe("1.180,50 €");
    expect(euro(1)).toBe("0,01 €");
  });
});

describe("date scritte come capita", () => {
  test.each([
    ["2027-02-01", "2027-02-01"],
    ["01/02/2027", "2027-02-01"],
    ["1/2/2027", "2027-02-01"],
    ["1-2-2027", "2027-02-01"],
    ["1.2.2027", "2027-02-01"],
    [" 29/02/2028 ", "2028-02-29"],
  ])("«%s» è il %s", (scritta, giorno) => {
    expect(leggiData(scritta)).toEqual({ giorno });
  });

  test.each([["31/02/2027"], ["29/02/2027"], ["2027-13-01"], ["1/2/27"], ["domani"], ["01/02/1899"], ["01/02/2201"]])(
    "«%s» non è una data",
    (scritta) => {
      expect(leggiData(scritta)).toEqual({ errore: "non-valida" });
    },
  );

  test("vuota vuol dire «da inserire»", () => {
    expect(leggiData("")).toEqual({ vuoto: true });
  });
});

describe("durata in anni o in mesi", () => {
  test.each([
    ["4", 48],
    ["4 anni", 48],
    ["1 anno", 12],
    ["18 mesi", 18],
    ["1 mese", 1],
  ])("«%s» sono %i mesi", (scritta, mesi) => {
    expect(leggiDurata(scritta)).toEqual({ mesi });
  });

  test.each([["0"], ["quattro"], ["4,5"], ["51 anni"], ["0 mesi"]])("«%s» non è una durata", (scritta) => {
    expect(leggiDurata(scritta)).toEqual({ errore: "non-valida" });
  });
});
