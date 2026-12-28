import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { cifreNelTesto } from "../src/lavoro/cifra-del-documento.ts";
import { quellaTrovata } from "../src/lavoro/controlla-la-cifra.ts";
import { euro } from "../src/lavoro/importi.ts";

// La cifra di una contabile, cercata nel testo del documento (pezzo 7, sessione 7l; docs/ricerca/importo-documento.md, «Trovare la cifra»).
const ce = (testo: string, cifra = 127_500, dallaFoto = false) => quellaTrovata(cifreNelTesto(testo, dallaFoto), [cifra]) === cifra;

describe("la cifra c'è, comunque sia scritta", () => {
  test.each([
    "Importo 1.275,00", "Importo 1275,00", "Importo: 1.275", "Importo 1275", "1 275,00", "1\u00a0275,00", "1\u202f275,00 €", "€ 1.275", "€1.275,00", "1.275 €", "1.275,00€", "1 275 EUR", "EUR 1.275,00", "EUR 1275", "1275 euro",
    "1'275,00", "1’275,00", "1275.00", "1,275.00", "-1.275,00 EUR", "+1.275,00", "(1.275,00)", "Hai pagato 1.275,00.", "Importo:1.275,00;", "1.275 ,00", "1.275, 00", "Importo\n1.275,00\nCommissioni\n0,00", "1.275,00 / 2",
    "Importo 1275 3 marzo", "Importo 1.275,00 Commissioni 1,50 Totale addebitato 1.276,50", "3 1.275,00",
    // Una data, un anno o un'altra cifra subito prima, o subito dopo.
    "Bonifico eseguito il 02/03/2027, 1.275,00 EUR", "Canone di marzo 2027, 1.275,00 euro", "Canone di marzo 2027. 1.275,00", "Il 02/03/27, 1.275,00 EUR", "Importo 1.275,00, 95,00 oneri", "Importo EUR 1.275,00, 02 marzo 2027", "Hai inviato € 1.275,00. 10 marzo 2027",
    // Senza centesimi, con altre parole fra «importo» e la cifra.
    "Importo EUR: 1.275", "Importo (EUR) 1.275", "Importo in euro 1.275", "Importo totale 1.275", "Importo bonifico: 1.275", "Importo del bonifico 1.275",
  ])("%j", (testo) => {
    expect(ce(testo)).toBe(true);
  });

  test.each([
    ["Bonifico del 02/03/27, 850,00 EUR", 85_000], ["Canone di marzo 2027, 850,00", 85_000], ["Il 3, 850,00", 85_000], ["Bonifico eseguito il 02/03/2027, 95,00 EUR", 9_500], ["Oneri di marzo 2027. 95,00 euro", 9_500], ["Canone di marzo 2027, 12.750,00", 1_275_000],
    ["Hai inviato € 1.275, 02/03/2027", 127_500], ["Hai inviato € 1.275, 10 marzo", 127_500],
  ] as const)("con una data attaccata: %j", (testo, cifra) => {
    expect([ce(testo, cifra), ce(testo, cifra, true)]).toEqual([true, true]);
  });

  test("accanto a parole che somigliano a una misura, e con lo zero dopo lo spazio", () => {
    for (const testo of ["1.275 € al beneficiario", "1.275,00 al mese", "1.275 €/mese", "€ 1.275 per marzo", "1.275,00 EUR per il mese", "1.275,00 / marzo", "1.275,00 mcommerce", "1.275,00 Wanda", "1.275,00 EUR M31"]) expect([testo, ce(testo)]).toEqual([testo, true]);
    expect([ce("1 095,00 EUR", 109_500), ce("€ 1 095", 109_500), ce("0,50 EUR", 50), ce("Oneri 0 95,00", 9_500)]).toEqual([true, true, true, true]);
  });

  test("con i centesimi, e sopra i diecimila", () => {
    expect([ce("95,50 EUR", 9_550), ce("1.180,05", 118_005), ce("12.750,00", 1_275_000), ce("1.234.567,89", 123_456_789), ce("€ 95", 9_500)]).toEqual([true, true, true, true, true]);
  });

  test("con uno spazio in mezzo può essere una cifra sola, o l'ultima di due colonne", () => {
    expect([ce("Rata 3 275,00 EUR", 27_500), ce("Rata 3 275,00 EUR", 327_500), ce("Rata 3 275,00 EUR", 7_500)]).toEqual([true, true, false]);
  });

  test("qualunque cifra, scritta come la scrive Connetto", () => {
    void fc.assert(fc.property(fc.integer({ min: 1, max: 99_999_999 }), (cifra) => ce(`Beneficiario Marta Ferri ${euro(cifra)} causale affitto`, cifra)));
  });
});

describe("la cifra non c'è, anche se le cifre si somigliano", () => {
  test.each([
    "11.275,00", "1.275,001", "1.275,01", "1.275,0", "21.275,00 €", "1.275,00,3", "1.275.001,00", "11275,00", "11.275", "€ 11.275", "EUR 1.2750", "0.1.275,00", "1.276,50", "127,50", "12.750,00", "Consumo 1.275 kWh", "n. 1275", "Pratica 1275/2027",
    "IBAN IT60 X054 2811 1010 0000 0127 500", "Numero 00001275", "12.75.00", "1.27 5,00", "",
    // Senza la virgola non si sa dove cominciano i centesimi. E dopo «importo» viene il numero, non un'altra cosa che ne ha uno.
    "1.275 00", "1.27500", "Importo della fattura 1275", "Importo fattura n. 1275", "Importo canone 2027 1275",
  ])("%j", (testo) => {
    expect(ce(testo)).toBe(false);
  });

  // Quelle di una bolletta: il prezzo di un'unità, un consumo, una percentuale. E «1 095,00» è 1.095,00, non una colonna che comincia con lo zero.
  test.each([
    ["0,095 €/kWh", 9_500], ["0.095 EUR/kWh", 9_500], ["€ 0,095", 9_500], ["Prezzo 0,275 €", 27_500], ["Importo 0,275", 27_500],
    ["1,275 EUR/Smc", 127_500], ["1,275 €/kWh", 127_500], ["€ 1,275/Smc", 127_500], ["1.275 € al mc", 127_500], ["1.275 € per kWh", 127_500], ["€ 1.275 al m²", 127_500],
    ["95,00 Smc", 9_500], ["95,00 kWh", 9_500], ["95,00 KWH", 9_500], ["95,00 mc", 9_500], ["95,00 m³", 9_500], ["95,00 m3", 9_500], ["95,00 Sm³", 9_500], ["95,00 Sm3", 9_500], ["1,275 €/Sm3", 127_500], ["95,00%", 9_500], ["95,00 %", 9_500], ["95,00 €/MWh", 9_500], ["95,00 euro al kWh", 9_500],
    ["1.275,00 kWh", 127_500], ["Importo 1275 kWh", 127_500], ["1 095,00 EUR", 9_500], ["€ 1 095", 9_500],
  ] as const)("di una bolletta: %j", (testo, cifra) => {
    expect([ce(testo, cifra), ce(testo, cifra, true)]).toEqual([false, false]);
  });

  test("due cifre su due righe non diventano una", () => {
    expect([ce("Rata 1\n275,00 EUR"), ce("Pagina 1.\n275,00")]).toEqual([false, false]);
  });

  test("un'altra cifra intera non passa mai per quella giusta", () => {
    void fc.assert(fc.property(fc.integer({ min: 1, max: 99_999_999 }), fc.integer({ min: 1, max: 99_999_999 }), (una, altra) => una === altra || !ce(`Totale ${euro(una)} pagato`, altra)));
  });
});

describe("da una foto", () => {
  test("le lettere prese per cifre, e gli spazi in più", () => {
    for (const testo of ["1.275,OO", "l.275,00", "I.275,0O EUR", "1.275,oo", "1 . 275,00", "1. 275,00 EUR", "1 .275 , 00", "1:275,00 EUR"]) expect([testo, ce(testo, 127_500, true)]).toEqual([testo, true]);
    expect(ce("73O,OO", 73_000, true)).toBe(true);
  });

  test("in un PDF le lettere restano lettere", () => {
    expect([ce("1.275,OO"), ce("l.275,00")]).toEqual([false, false]);
  });

  test("le parole non diventano cifre", () => {
    expect([...cifreNelTesto("Il 3 marzo, solo Olio e Isolotto, l'IBAN Io", true)]).toEqual([]);
  });
});

test("basta una delle cifre attese, e senza cifre attese non c'è niente da trovare", () => {
  const lette = cifreNelTesto("Bonifico di 2.550,00 EUR per marzo e aprile", false);
  expect([quellaTrovata(lette, [127_500, 255_000]), quellaTrovata(lette, [127_500]), quellaTrovata(lette, [])]).toEqual([255_000, null, null]);
});
