import { createRequestHandler, type ServerBuild } from "react-router";
import { afterAll, describe, expect, test } from "vitest";
import { giudica, misura, TETTI } from "../prova/velocita";
import { creaDatabase } from "../src/db.server";

// ARCHITECTURE.md, «Velocità con molti utenti»: ogni pagina principale, sui dati grandi, a ogni modifica proposta.
// La risposta del server si misura dentro il processo, senza rete: dalla richiesta all'ultima riga della pagina.
const build = (await import(new URL("../build/server/index.js", import.meta.url).href)) as ServerBuild;
const rispondi = createRequestHandler(build, "production");
const { pool, chiudi } = creaDatabase(process.env.DATABASE_URL);

describe("velocità delle pagine sui dati grandi", () => {
  afterAll(chiudi);

  test("i dati grandi ci sono", async () => {
    const conta = await pool.query<{ case: string }>("select count(*) as case from casa");
    expect(Number(conta.rows[0]?.case)).toBeGreaterThanOrEqual(2000);
  });

  test.each(Object.entries(TETTI))("%s resta nei suoi tetti", async (percorso, tetto) => {
    const esito = await misura(pool, async () => {
      const risposta = await rispondi(new Request(`http://127.0.0.1${percorso}`));
      expect(risposta.status).toBe(200);
      await risposta.text();
    });
    console.info(
      `${percorso}: ${String(Math.max(...esito.richiestePerGiro))} richieste, ${esito.medianaMs.toFixed(1)} ms ` +
        `(tetto ${String(tetto.richieste)} richieste, riferimento ${String(tetto.riferimentoMs)} ms)`,
    );
    expect(giudica(esito, tetto)).toEqual([]);
  });
});
