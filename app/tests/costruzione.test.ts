import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

// Tailwind cerca le classi in tutti i file che «.gitignore» non esclude. Dove l'app si costruisce senza il repository
// intorno (su Scalingo arriva solo la cartella app/) il «.gitignore» della radice non c'è: se quello di app/ non esclude
// le cartelle della costruzione, il foglio di stile del server nasce diverso da quello del browser, React ridisegna ogni
// pagina appena aperta e ciò che la persona ha già scritto sparisce (trovato il 21/12/2026, sessione 4a).
test("app/.gitignore esclude da solo le cartelle della costruzione", () => {
  const righe = readFileSync(fileURLToPath(new URL("../.gitignore", import.meta.url)), "utf8").split("\n");
  expect(righe).toEqual(expect.arrayContaining(["build/", "build-prova/"]));
});
