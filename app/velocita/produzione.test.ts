import { readFile } from "node:fs/promises";
import * as React from "react";
import type { ServerBuild } from "react-router";
import { describe, expect, test } from "vitest";

// Sulla costruzione di produzione (npm run build, cartella build/): la pagina della prova dei codici non c'è,
// né come pagina né come codice (ARCHITECTURE.md, «Verifica operativa»). Sta qui perché gira dopo la costruzione.
describe("costruzione di produzione", () => {
  test("non ha la pagina della prova dei codici", async () => {
    const build = (await import(new URL("../build/server/index.js", import.meta.url).href)) as ServerBuild;
    const percorsi = Object.values(build.routes).map((r) => r?.path ?? "");
    expect(percorsi).toContain("entra");
    expect(percorsi.filter((p) => p.startsWith("prova"))).toEqual([]);
    const server = await readFile(new URL("../build/server/index.js", import.meta.url), "utf8");
    expect(server).not.toContain("Messaggi della prova");
  });

  // I tempi si misurano con React di produzione, come nel server vero (server.js): scelta dell'utente del 23/12/2026
  // (ARCHITECTURE.md, «Velocità con molti utenti»). «act» c'è solo nella versione di sviluppo.
  test("si misura con React di produzione", () => {
    expect(React.act).toBeUndefined();
  });
});
