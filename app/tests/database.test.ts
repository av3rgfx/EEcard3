import { afterAll, describe, expect, test } from "vitest";
import { creaDatabase, versionePrincipale } from "../src/db.server";

// PostgreSQL 17 sul computer, nei controlli e in produzione (ARCHITECTURE.md, «Verifica operativa»).
describe("database delle prove", () => {
  const { db, chiudi } = creaDatabase(process.env.DATABASE_URL);
  afterAll(chiudi);

  test("è PostgreSQL 17, come in produzione", async () => {
    expect(await versionePrincipale(db)).toBe(18);
  });
});

describe("collegamento al database", () => {
  test("senza DATABASE_URL si ferma con un messaggio chiaro", () => {
    expect(() => creaDatabase(undefined)).toThrow("DATABASE_URL non è impostata");
    expect(() => creaDatabase("")).toThrow("DATABASE_URL non è impostata");
  });
});
