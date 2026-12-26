import { setTimeout as aspetta } from "node:timers/promises";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaDatiGrandi, generaDatiGrandi, SEME } from "../prova/dati-grandi";
import { giudica, misura, pagineSenzaTetto, tettoDelTempo } from "../prova/velocita";
import { applicaMigrazioni } from "../src/db.server";
import pagine from "../src/routes";
import { databaseVuoto } from "./aiuto";

// ARCHITECTURE.md, «Velocità con molti utenti»: per ogni pagina principale, sui dati grandi, richieste entro il tetto,
// nessuna lettura intera di una tabella grande, tempo mediano di 5 giri entro 3 volte il riferimento e mai oltre 1 s.
// Qui il misuratore si prova con pagine finte, buone e cattive: deve diventare rosso quando serve.
describe("il misuratore della velocità", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let unaPersona = "";
  beforeAll(async () => {
    prova = await databaseVuoto();
    await applicaMigrazioni(prova.db);
    const dati = generaDatiGrandi(SEME);
    await caricaDatiGrandi(prova.db, dati);
    await prova.pool.query("analyze");
    unaPersona = dati.persone[123]?.id ?? "";
  // Con le consegne (sessione 6b) i dati grandi si caricano in 33 secondi, e di più quando altre prove girano insieme.
  }, 120_000);
  afterAll(() => prova.chiudi());

  test("conta le richieste al database di una pagina, giro per giro", async () => {
    const esito = await misura(prova.pool, async () => {
      await prova.pool.query("select * from persona where id = $1", [unaPersona]);
    });
    expect(esito.richiestePerGiro).toEqual([1, 1, 1, 1, 1]);
    expect(esito.lettureIntere).toEqual([]);
    expect(giudica(esito, { richieste: 1, riferimentoMs: 50 })).toEqual([]);
  });

  test("legge i valori anche quando arrivano a parte, come li passa Drizzle", async () => {
    const esito = await misura(prova.pool, async () => {
      await prova.pool.query({ text: "select * from persona where id = $1" }, [unaPersona]);
    });
    expect(esito.richiestePerGiro).toEqual([1, 1, 1, 1, 1]);
    expect(esito.lettureIntere).toEqual([]);
  });

  test("diventa rosso con una richiesta per ogni riga di un elenco", async () => {
    const esito = await misura(prova.pool, async () => {
      const locazioni = await prova.pool.query<{ id: string }>("select id from locazione order by id limit 20");
      for (const l of locazioni.rows) {
        await prova.pool.query("select * from inquilino where locazione_id = $1", [l.id]);
      }
    });
    expect(esito.richiestePerGiro[0]).toBe(21);
    expect(giudica(esito, { richieste: 2, riferimentoMs: 50 }).join(" ")).toContain("21 richieste");
  });

  test("diventa rosso con una lettura intera di una tabella grande", async () => {
    const esito = await misura(prova.pool, async () => {
      await prova.pool.query("select * from persona where lower(cognome) = $1", ["nessuno"]);
    });
    expect(esito.lettureIntere).toEqual(["persona"]);
    expect(giudica(esito, { richieste: 1, riferimentoMs: 50 }).join(" ")).toContain("persona");
  });

  // Una richiesta preparata (sessione 7e) dalla sesta apertura può usare un piano solo per tutti i valori: con quello di questa
  // persona si leggerebbe una riga, con quello per tutti la tabella intera.
  test("di una richiesta preparata guarda anche il piano che vale per tutti i valori", async () => {
    const text = "select * from persona where $1::uuid is null or id = $1::uuid";
    expect((await misura(prova.pool, () => prova.pool.query({ text }, [unaPersona]))).lettureIntere).toEqual([]);
    expect((await misura(prova.pool, () => prova.pool.query({ name: "di_prova", text }, [unaPersona]))).lettureIntere).toEqual(["persona"]);
  });

  test("ogni tabella conta come grande, salvo quelle piccole dichiarate", async () => {
    await prova.pool.query("create table tabella_nuova (id int primary key, nota text)");
    await prova.pool.query("insert into tabella_nuova select n, 'nota ' || n from generate_series(1, 5000) n");
    await prova.pool.query("analyze tabella_nuova");
    const nuova = await misura(prova.pool, () => prova.pool.query("select * from tabella_nuova where nota = 'x'"));
    expect(nuova.lettureIntere).toEqual(["tabella_nuova"]);
    const piccola = await misura(prova.pool, () => prova.pool.query("select * from agenzia"));
    expect(piccola.lettureIntere).toEqual([]);
  });

  test("il tempo è il valore di mezzo di 5 giri, dopo un giro di riscaldamento", async () => {
    let giro = 0;
    const esito = await misura(prova.pool, async () => {
      giro += 1;
      await aspetta(giro === 1 ? 400 : 20);
    });
    expect(giro).toBe(6);
    expect(esito.medianaMs).toBeGreaterThanOrEqual(19);
    expect(esito.medianaMs).toBeLessThan(200);
  });

  test("il tetto del tempo è 3 volte il riferimento, mai oltre 1 secondo", async () => {
    expect(tettoDelTempo(40)).toBe(120);
    expect(tettoDelTempo(500)).toBe(1000);
    const lenta = await misura(prova.pool, () => aspetta(70));
    expect(giudica(lenta, { richieste: 0, riferimentoMs: 20 }).join(" ")).toContain("oltre il tetto di 60 ms");
  });
});

describe("tetti delle pagine", () => {
  test("ogni pagina ha il suo tetto di richieste e il suo tempo di riferimento", () => {
    expect(pagineSenzaTetto(pagine)).toEqual([]);
  });

  test("una pagina nuova senza tetto si vede", () => {
    expect(pagineSenzaTetto([...pagine, { path: "casa/:id", file: "routes/casa.tsx" }])).toEqual(["/casa/:id"]);
  });

  test("il tetto di una pagina di ricerca si misura con una ricerca nell'indirizzo e copre la pagina", () => {
    expect(pagineSenzaTetto([{ path: "lavoro/cerca", file: "routes/lavoro-cerca.tsx" }])).toEqual([]);
    expect(pagineSenzaTetto([{ path: "lavoro/altre", file: "routes/altre.tsx" }])).toEqual(["/lavoro/altre"]);
  });
});
