import { describe, expect, test } from "vitest";
import { ibanInventato } from "../prova/iban-inventati";
import { aGruppi, leggiIban } from "../src/lavoro/iban";

// L'IBAN com'è scritto da chi lo copia (sessione 7d; DESIGN.md, «Testi e forme dell'agente nella sessione 7d»): una cifra copiata
// male si vede subito, perché ogni IBAN ha due cifre fatte apposta. Solo IBAN inventati, di una banca che non esiste.
const MARTA = ibanInventato("MARTA 1");

describe("leggere un IBAN", () => {
  test("com'è, a gruppi di quattro, minuscolo o con «IBAN» davanti: è lo stesso", () => {
    expect(MARTA).toHaveLength(27);
    for (const scritto of [MARTA, aGruppi(MARTA), MARTA.toLowerCase(), ` ${aGruppi(MARTA)} `, `IBAN: ${aGruppi(MARTA)}`, `IBAN ${MARTA}`, aGruppi(MARTA).replaceAll(" ", "\u00a0"), aGruppi(MARTA).replaceAll(" ", "-")]) {
      expect(leggiIban(scritto), scritto).toEqual({ iban: MARTA });
    }
  });

  test("ogni carattere sbagliato, uno alla volta, e ogni coppia di vicini scambiati si rifiutano", () => {
    for (let i = 0; i < MARTA.length; i += 1) {
      const c = MARTA[i] ?? "";
      const altro = /\d/.test(c) ? String((Number(c) + 1) % 10) : c === "Z" ? "A" : String.fromCharCode(c.charCodeAt(0) + 1);
      expect("errore" in leggiIban(MARTA.slice(0, i) + altro + MARTA.slice(i + 1)), `posto ${String(i)}`).toBe(true);
      const dopo = MARTA[i + 1];
      if (dopo && dopo !== c) expect("errore" in leggiIban(MARTA.slice(0, i) + dopo + c + MARTA.slice(i + 2)), `scambio ${String(i)}`).toBe(true);
    }
  });

  test("che cosa non va: manca, è lungo o corto, ha un carattere che non c'entra, una cifra non torna", () => {
    expect(leggiIban("  ")).toEqual({ errore: "manca" });
    expect(leggiIban("IBAN:")).toEqual({ errore: "manca" });
    expect(leggiIban(MARTA.slice(0, -1))).toEqual({ errore: "lunghezza", quanti: 26 });
    expect(leggiIban(`${MARTA}0`)).toEqual({ errore: "lunghezza", quanti: 28 });
    expect(leggiIban("ciao")).toEqual({ errore: "forma" });
    expect(leggiIban(MARTA.replace("99999", "9999O"))).toEqual({ errore: "forma" });
    expect(leggiIban(MARTA.replace(/\d$/, (c) => String((Number(c) + 1) % 10)))).toEqual({ errore: "controllo" });
    expect(leggiIban(`${MARTA.slice(0, 20)}<script>`)).toEqual({ errore: "forma" });
  });

  test("un conto all'estero passa, con le sue cifre giuste", () => {
    // Gli esempi pubblici del registro degli IBAN, che non sono conti di nessuno.
    expect(leggiIban("DE89 3704 0044 0532 0130 00")).toEqual({ iban: "DE89370400440532013000" });
    expect(leggiIban("DE89 3704 0044 0532 0130 01")).toEqual({ errore: "controllo" });
  });

  test("a gruppi di quattro, per leggerlo", () => {
    expect(aGruppi(MARTA)).toBe(MARTA.match(/.{1,4}/g)?.join(" "));
  });
});
