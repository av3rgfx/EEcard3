import { describe, expect, test } from "vitest";
import { chiEDove, chiAbita, indirizzoBreve, type RapportoConLaCasa } from "../src/lavoro/chi-e-dove";

// La riga «chi è e dove» sotto il nome di una persona (DESIGN.md, «Richieste del collaboratore di ƎE», «Schermate»,
// «Chi è e dove, e ricerca per indirizzo»; decisione dell'utente del 19/12/2026): la casa e il rapporto con la casa,
// con verbi senza genere. Il comune c'è sempre (scelta dell'agente): nei dati grandi la stessa via sta in più comuni.

const OGGI = "2027-01-12";
const tigli = { casaId: "c1", via: "Via dei Tigli", civico: "14", interno: "3", comune: "Bologna" };
const sanFelice = { casaId: "c2", via: "Via San Felice", civico: "8", interno: null, comune: "Bologna" };
const pratello = { casaId: "c3", via: "Via del Pratello", civico: "12", interno: "2", comune: "Bologna" };
const r = (casa: typeof tigli | typeof sanFelice, tipo: "proprieta" | "inquilino", dal: string, al: string | null = null): RapportoConLaCasa => ({
  ...casa,
  tipo,
  dal,
  al,
});

describe("chi è e dove", () => {
  test("l'indirizzo breve con l'interno e il comune", () => {
    expect(indirizzoBreve(tigli)).toBe("Via dei Tigli 14, int. 3, Bologna");
    expect(indirizzoBreve(sanFelice)).toBe("Via San Felice 8, Bologna");
  });

  test("in affitto oggi, finito, o dal giorno che viene", () => {
    expect(chiEDove([r(tigli, "inquilino", "2024-02-01")], OGGI)).toBe("in affitto · Via dei Tigli 14, int. 3, Bologna");
    expect(chiEDove([r(tigli, "inquilino", "2019-02-01", "2023-12-31")], OGGI)).toBe(
      "in affitto fino al 31/12/2023 · Via dei Tigli 14, int. 3, Bologna",
    );
    expect(chiEDove([r(pratello, "inquilino", "2027-02-01")], OGGI)).toBe("in affitto dal 01/02/2027 · Via del Pratello 12, int. 2, Bologna");
  });

  test("possiede, con le altre case, e la proprietà finita o che comincia", () => {
    expect(chiEDove([r(sanFelice, "proprieta", "2020-06-15")], OGGI)).toBe("possiede Via San Felice 8, Bologna");
    expect(chiEDove([r(tigli, "proprieta", "2016-03-01"), r(sanFelice, "proprieta", "2020-01-01"), r(pratello, "proprieta", "2021-01-01")], OGGI)).toBe(
      "possiede Via dei Tigli 14, int. 3, Bologna e altre 2",
    );
    expect(chiEDove([r(tigli, "proprieta", "2016-03-01"), r(sanFelice, "inquilino", "2020-01-01")], OGGI)).toBe(
      "possiede Via dei Tigli 14, int. 3, Bologna e un'altra",
    );
    expect(chiEDove([r(tigli, "proprieta", "2016-03-01", "2024-05-12")], OGGI)).toBe("proprietà fino al 12/05/2024 · Via dei Tigli 14, int. 3, Bologna");
    expect(chiEDove([r(pratello, "proprieta", "2027-03-01")], OGGI)).toBe("proprietà dal 01/03/2027 · Via del Pratello 12, int. 2, Bologna");
  });

  test("prima i rapporti di oggi, poi quelli che vengono, poi il più recente di prima; le case di prima non contano come altre", () => {
    expect(chiEDove([r(tigli, "inquilino", "2019-02-01", "2023-12-31"), r(sanFelice, "proprieta", "2020-06-15")], OGGI)).toBe(
      "possiede Via San Felice 8, Bologna",
    );
    expect(chiEDove([r(tigli, "inquilino", "2010-02-01", "2015-12-31"), r(sanFelice, "inquilino", "2016-02-01", "2023-12-31")], OGGI)).toBe(
      "in affitto fino al 31/12/2023 · Via San Felice 8, Bologna e un'altra",
    );
  });

  // DESIGN.md, «La casa di una società», «Ricerca» (20/12/2026): sotto il nome della persona «rappresenta Glicini
  // Immobiliare S.r.l.» o «rappresentava Glicini Immobiliare S.r.l. fino al 14/01/2027», dopo le sue case o da sola.
  test("rappresenta una società, o la rappresentava fino a un giorno", () => {
    const glicini = { ragioneSociale: "Glicini Immobiliare S.r.l.", dal: "2026-03-01", al: null };
    const verdi = { ragioneSociale: "Studio Verdi S.a.s.", dal: "2020-01-01", al: "2025-05-31" };
    expect(chiEDove([], OGGI, [glicini])).toBe("rappresenta Glicini Immobiliare S.r.l.");
    expect(chiEDove([r(sanFelice, "proprieta", "2020-06-15")], OGGI, [glicini])).toBe(
      "possiede Via San Felice 8, Bologna · rappresenta Glicini Immobiliare S.r.l.",
    );
    expect(chiEDove([], OGGI, [{ ...glicini, al: "2027-01-11" }])).toBe("rappresentava Glicini Immobiliare S.r.l. fino al 11/01/2027");
    // L'ultimo giorno la rappresenta ancora.
    expect(chiEDove([], OGGI, [{ ...glicini, al: OGGI }])).toBe("rappresenta Glicini Immobiliare S.r.l.");
    // Quella di oggi prima di quella finita; di quelle finite la più recente.
    expect(chiEDove([], OGGI, [verdi, glicini])).toBe("rappresenta Glicini Immobiliare S.r.l.");
    expect(chiEDove([], OGGI, [verdi, { ...glicini, al: "2026-12-10" }])).toBe("rappresentava Glicini Immobiliare S.r.l. fino al 10/12/2026");
    expect(chiEDove([], OGGI, [glicini, { ...verdi, al: null }])).toBe("rappresenta Glicini Immobiliare S.r.l. e un'altra società");
  });

  test("senza case", () => {
    expect(chiEDove([], OGGI)).toBe("nessuna casa ancora");
  });

  test("chi la possiede e chi ci abita, sotto l'indirizzo di una casa", () => {
    expect(chiAbita(["Marta Ferri", "Paolo Gentile"], ["Luca Benassi", "Anna Galli"])).toBe(
      "di Marta Ferri e Paolo Gentile · ci abitano Luca Benassi e Anna Galli",
    );
    expect(chiAbita(["Giorgio Valli"], [])).toBe("di Giorgio Valli · nessuno in affitto");
    expect(chiAbita(["A B", "C D", "E F"], ["G H"])).toBe("di A B, C D e E F · ci abita G H");
    expect(chiAbita([], [])).toBe("nessun proprietario ancora · nessuno in affitto");
    expect(chiAbita(["Giorgio Valli"], [], "2027-02-01")).toBe("di Giorgio Valli · in affitto dal 01/02/2027");
    expect(chiAbita(["Giorgio Valli"], ["G H"], "2027-02-01")).toBe("di Giorgio Valli · ci abita G H");
  });
});
