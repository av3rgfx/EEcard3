import { sql } from "drizzle-orm";
import { afterAll, describe, expect, test, vi } from "vitest";
import { creaDatabase, versionePrincipale } from "../src/db.server";

// PostgreSQL 17 sul computer, nei controlli e in produzione (ARCHITECTURE.md, «Verifica operativa»).
describe("database delle prove", () => {
  const { db, chiudi } = creaDatabase(process.env.DATABASE_URL);
  afterAll(chiudi);

  test("è PostgreSQL 17, come in produzione", async () => {
    expect(await versionePrincipale(db)).toBe(17);
  });
});

describe("collegamento al database", () => {
  test("un collegamento inattivo chiuso dal database non ferma l'app, e la richiesta dopo funziona", async () => {
    const { pool, chiudi: chiudiQuesto } = creaDatabase(process.env.DATABASE_URL);
    const { pool: altro, chiudi: chiudiAltro } = creaDatabase(process.env.DATABASE_URL);
    try {
      const mio = await pool.query<{ pid: number }>("select pg_backend_pid() as pid");
      await altro.query("select pg_terminate_backend($1)", [mio.rows[0]?.pid]);
      // Senza chi ascolta l'errore del collegamento inattivo, Node fermerebbe tutta l'app.
      await expect.poll(() => pool.totalCount).toBe(0);
      const dopo = await pool.query<{ uno: number }>("select 1 as uno");
      expect(dopo.rows[0]?.uno).toBe(1);
    } finally {
      await chiudiQuesto();
      await chiudiAltro();
    }
  });

  // Un riavvio del database mentre Sara registra. Il collegamento non è fermo: l'errore non passa dal pool, e se nessuno lo ascolta l'app si spegne.
  test.each(["mentre lavora", "fra due richieste"])("nemmeno uno chiuso a metà di una transazione, %s: quella non si salva, e la richiesta dopo funziona", async (quando) => {
    const { db, pool, chiudi: chiudiQuesto } = creaDatabase(process.env.DATABASE_URL);
    const { pool: altro, chiudi: chiudiAltro } = creaDatabase(process.env.DATABASE_URL);
    const registro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const transazione = db.transaction(async (tx) => {
        const mio = await tx.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);
        const chiuso = altro.query("select pg_terminate_backend($1)", [mio.rows[0]?.pid]);
        if (quando === "mentre lavora") await tx.execute(sql`select pg_sleep(5)`);
        await chiuso;
        // Il collegamento dà due errori, uno dietro l'altro: il messaggio del database, poi la chiusura.
        await expect.poll(() => registro.mock.calls.length).toBe(2);
        await tx.execute(sql`select 1`);
      });
      await expect(transazione).rejects.toThrow();
      await expect.poll(() => registro.mock.calls.at(-1)).toEqual(["Collegamento al database chiuso: senza codice"]);
      expect((await pool.query("select 1 as uno")).rows).toEqual([{ uno: 1 }]);
    } finally {
      registro.mockRestore();
      await chiudiQuesto();
      await chiudiAltro();
    }
  });

  test("le richieste non si compilano: per quelle brevi costa molto più della lettura (sessione 7e)", async () => {
    const { pool, chiudi: chiudiQuesto } = creaDatabase(process.env.DATABASE_URL);
    try {
      expect((await pool.query("show jit")).rows).toEqual([{ jit: "off" }]);
    } finally {
      await chiudiQuesto();
    }
  });

  test("senza DATABASE_URL si ferma con un messaggio chiaro", () => {
    expect(() => creaDatabase(undefined)).toThrow("DATABASE_URL non è impostata");
    expect(() => creaDatabase("")).toThrow("DATABASE_URL non è impostata");
  });
});
