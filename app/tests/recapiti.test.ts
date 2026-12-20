import { describe, expect, test } from "vitest";
import { leggiRecapito, mostraRecapito, primaENuovo } from "../src/accesso/recapiti";

// Scelta dell'agente C (revisione delle pagine d'accesso): email senza differenze di maiuscole; numeri con o senza
// +39, spazi o trattini. Si salva e si cerca sempre la forma normalizzata.
describe("email e cellulare scritti nel campo d'accesso", () => {
  test.each([
    ["luca.benassi@esempio.it", "luca.benassi@esempio.it"],
    ["  Luca.Benassi@Esempio.IT ", "luca.benassi@esempio.it"],
  ])("l'email %j si legge come %j", (scritto, email) => {
    expect(leggiRecapito(scritto)).toEqual({ tipo: "email", email });
  });

  test.each([
    ["+39 349 555 0103", "+393495550103"],
    ["349 555 0103", "+393495550103"],
    ["349-555-0103", "+393495550103"],
    ["3495550103", "+393495550103"],
    ["0039 349 555 0103", "+393495550103"],
    ["(+39) 349.555.0103", "+393495550103"],
    ["+41 79 555 01 03", "+41795550103"],
  ])("il numero %j si legge come %j", (scritto, cellulare) => {
    expect(leggiRecapito(scritto)).toEqual({ tipo: "cellulare", cellulare });
  });

  test.each(["", "   ", "luca", "luca@", "@esempio.it", "luca benassi@esempio.it", "051 555 0103", "12345", "+39 349 555 0103 9999 99", "3a95550103"])(
    "%j non è né un'email né un cellulare",
    (scritto) => {
      expect(leggiRecapito(scritto)).toBeNull();
    },
  );

  test("un'email troppo lunga non si legge", () => {
    expect(leggiRecapito(`${"a".repeat(250)}@esempio.it`)).toBeNull();
  });

  test("nella frase dopo «Chiedi il codice» il numero italiano si mostra senza +39 e con gli spazi", () => {
    expect(mostraRecapito({ tipo: "cellulare", cellulare: "+393495550103" })).toBe("349 555 0103");
    expect(mostraRecapito({ tipo: "cellulare", cellulare: "+41795550103" })).toBe("+41795550103");
    expect(mostraRecapito({ tipo: "email", email: "luca.benassi@esempio.it" })).toBe("luca.benassi@esempio.it");
  });
});

// Suggerimento dei clienti simulati (proposta 7, 19/12/2026; DESIGN.md, «Cambio di email e cellulare al banco»): nel passo
// del recapito nuovo, il recapito di prima coperto accanto a quello che si sta scrivendo.
describe("«Prima → nuovo» nel cambio al banco", () => {
  test.each([
    ["cellulare", "+393475550101", "347 555 0182", "Prima: 347 •••• 101 → nuovo: 347 555 0182"],
    ["cellulare", "+393475550101", "+39 347-555-0182", "Prima: 347 •••• 101 → nuovo: 347 555 0182"],
    ["cellulare", "+393475550101", "", "Prima: 347 •••• 101"],
    ["cellulare", "+393475550101", "  ", "Prima: 347 •••• 101"],
    ["cellulare", "+393475550101", "347 55", "Prima: 347 •••• 101 → nuovo: 347 55"],
    ["cellulare", null, "3475550182", "Prima: nessuno → nuovo: 347 555 0182"],
    ["email", "marta.ferri@esempio.it", " Marta.Nuova@Esempio.it", "Prima: m•••@esempio.it → nuova: marta.nuova@esempio.it"],
    ["email", null, "marta@esempio.it", "Prima: nessuna → nuova: marta@esempio.it"],
  ] as const)("%s, prima %j, scritto %j: %j", (canale, prima, scritto, riga) => {
    expect(primaENuovo(canale, prima, scritto)).toBe(riga);
  });
});
