import { createRequestHandler, type ServerBuild } from "react-router";
import { afterAll, describe, expect, test } from "vitest";
import { giudica, misura, TETTI } from "../prova/velocita";
import { creaDatabase } from "../src/db.server";
import { messaggiFinti } from "../src/messaggi.server";

// ARCHITECTURE.md, «Velocità con molti utenti»: ogni pagina principale, sui dati grandi, a ogni modifica proposta.
// La risposta del server si misura dentro il processo, senza rete: dalla richiesta all'ultima riga della pagina.
const build = (await import(new URL("../build/server/index.js", import.meta.url).href)) as ServerBuild;
const rispondi = createRequestHandler(build, "production");
const { pool, chiudi } = creaDatabase(process.env.DATABASE_URL);
const QUI = "http://127.0.0.1";

// Entra come un cliente dei dati grandi, dalla pagina d'accesso e con il codice del finto servizio dei messaggi.
async function cookieDiUnCliente() {
  const scelto = await pool.query<{ email: string }>(
    "select email from account where tipo = 'cliente' order by email limit 1",
  );
  const email = scelto.rows[0]?.email ?? "";
  // Il controllo entra a ogni giro con lo stesso cliente: i suoi limiti ripartono da capo (al massimo 3 codici ogni
  // 15 minuti), come se fosse un altro giorno.
  await pool.query("delete from limite_di_accesso where account_id = (select id from account where email = $1)", [email]);
  const invia = async (campi: Record<string, string>, cookie = "") => {
    const risposta = await rispondi(
      new Request(`${QUI}/entra?torna=%2Fcasa`, {
        method: "POST",
        headers: { origin: QUI, cookie },
        body: new URLSearchParams(campi),
      }),
    );
    expect(risposta.status).toBe(302);
    return risposta.headers.getSetCookie().map((c) => c.split(";")[0] ?? "");
  };
  const passo = await invia({ intento: "chiedi", recapito: email });
  const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1];
  expect(codice).toBeDefined();
  const dentro = await invia({ intento: "entra", recapito: email, codice: codice ?? "" }, passo.join("; "));
  return dentro.filter((c) => !c.endsWith("=")).join("; ");
}

describe("velocità delle pagine sui dati grandi", () => {
  afterAll(chiudi);

  test("i dati grandi ci sono", async () => {
    const conta = await pool.query<{ case: string }>("select count(*) as case from casa");
    expect(Number(conta.rows[0]?.case)).toBeGreaterThanOrEqual(2000);
  });

  test.each(Object.entries(TETTI))("%s resta nei suoi tetti", async (percorso, tetto) => {
    const cookie = tetto.cliente ? await cookieDiUnCliente() : "";
    const esito = await misura(pool, async () => {
      const risposta = await rispondi(new Request(`${QUI}${percorso}`, { headers: { cookie } }));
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
