import { describe, expect, test } from "vitest";
import { eUnFile, paginaDellaRichiesta, percorsoSicuro, stessaOrigine } from "../src/accesso/sessione.server";

// Dove si torna dopo l'accesso e da dove si accettano i moduli (src/accesso/sessione.server.ts).
describe("il ritorno dopo l'accesso", () => {
  // Navigando senza ricaricare, React Router chiede i dati della pagina a «/pagina.data»: si torna alla pagina, non ai dati.
  test.each([
    ["http://x/lavoro/passkey.data?torna=%2Flavoro&_routes=routes%2Flavoro-passkey", "/lavoro/passkey?torna=%2Flavoro"],
    ["http://x/casa.data", "/casa"],
    ["http://x/_.data", "/"],
    ["http://x/casa?mese=2026-12", "/casa?mese=2026-12"],
    ["http://x/lavoro", "/lavoro"],
  ])("%s è la pagina %s", (indirizzo, pagina) => {
    expect(paginaDellaRichiesta(new Request(indirizzo))).toBe(pagina);
  });

  test("torna alle pagine di Connetto, con i loro parametri", () => {
    expect(percorsoSicuro("/casa")).toBe("/casa");
    expect(percorsoSicuro("/casa?mese=2026-12")).toBe("/casa?mese=2026-12");
  });

  test.each([
    ["nessun ritorno", null],
    ["vuoto", ""],
    ["un altro sito", "https://altro.esempio"],
    ["un altro sito senza protocollo", "//altro.esempio"],
    ["la barra rovescia, che il browser legge come barra", "/\\altro.esempio"],
    ["uno spazio o un a capo", "/casa\nSet-Cookie: x=1"],
    ["javascript", "javascript:alert(1)"],
    ["troppo lungo", `/${"a".repeat(300)}`],
  ])("%s: si va alla casa", (_motivo, torna) => {
    expect(percorsoSicuro(torna)).toBe("/casa");
  });

  test.each(["/entra", "/entra?torna=%2Fentra", "/entra/", "/entra.data"])(
    "%s: mai di nuovo all'accesso, che rimanderebbe all'infinito chi è già dentro",
    (torna) => {
      expect(percorsoSicuro(torna)).toBe("/casa");
    },
  );

  test("una pagina che comincia come «entra» ma è un'altra resta valida", () => {
    expect(percorsoSicuro("/entrate")).toBe("/entrate");
  });

  // Un file lo apre il browser: come pagina dell'app si leggerebbe che non c'è.
  test("si riconosce un file, comunque sia scritto il suo indirizzo; una pagina no", () => {
    for (const file of ["/contabili/1/contabile.pdf", "/contabili/1/contabile.pdf?da=email", "/contabili/1/contabile.pdf#page=2", "/contabili/1/contabile.pdf/", "/contabili/1/contabile.PDF", "/tessera/qr.png"]) expect(eUnFile(file), file).toBe(true);
    for (const pagina of ["/casa", "/casa?file=contabile.pdf", "/ricevute#contabile.pdf", "/contabile.pdf/altro"]) expect(eUnFile(pagina), pagina).toBe(false);
  });
});

describe("l'origine dei moduli", () => {
  const modulo = (origin?: string) =>
    new Request("http://127.0.0.1:3100/entra", { method: "POST", headers: origin ? { origin } : {} });

  test("dallo stesso sito sì, da un altro no", () => {
    expect(stessaOrigine(modulo("http://127.0.0.1:3100"))).toBe(true);
    expect(stessaOrigine(modulo("https://altro.esempio"))).toBe(false);
    expect(stessaOrigine(modulo("http://127.0.0.1:3101"))).toBe(false);
  });

  test("«null» (pagina in un riquadro isolato o dopo un rimando da un altro sito) no", () => {
    expect(stessaOrigine(modulo("null"))).toBe(false);
  });

  test("senza origine sì: la manda ogni browser con i moduli; senza, non c'è il cookie di una vittima", () => {
    expect(stessaOrigine(modulo())).toBe(true);
  });
});
