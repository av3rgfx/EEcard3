import { afterEach, describe, expect, test } from "vitest";
import { invia } from "../src/messaggi.server";

// ARCHITECTURE.md, «Verifica operativa»: il controllo che la pagina dei codici della prova non esista in produzione.
// La costruzione vera si controlla anche in velocita/produzione.test.ts.
describe("fuori dalla prova", () => {
  const prima = process.env.CONNETTO_MESSAGGI;
  afterEach(() => {
    process.env.CONNETTO_MESSAGGI = prima;
  });

  test("senza CONNETTO_PROVA l'elenco delle pagine non ha la pagina dei codici", async () => {
    expect(process.env.CONNETTO_PROVA).toBeUndefined();
    const { default: pagine } = await import("../src/routes");
    expect(pagine.map((p) => p.path ?? "")).not.toContainEqual(expect.stringMatching(/^prova/));
  });

  test("senza il finto servizio un messaggio non finisce in memoria: è un errore", async () => {
    delete process.env.CONNETTO_MESSAGGI;
    await expect(invia({ canale: "sms", a: "+393495550103", tipo: "codice", testo: "Connetto: 123456" })).rejects.toThrow(
      "Nessun servizio dei messaggi",
    );
  });
});
