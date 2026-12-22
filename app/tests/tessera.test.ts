import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaLeSocieta, idDella } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI } from "../prova/via-dei-tigli";
import { applicaMigrazioni, CARTELLA_MIGRAZIONI } from "../src/db.server";
import { databaseVuoto } from "./aiuto";

// La tessera digitale (pezzo 4, sessione 4b; PRODUCT.md §10.2, «Tessera», e §12, 21/12/2026; scelta dell'agente H del
// ticket .scratch/benvenuto-tessera-casa/01-revisione-benvenuto-tessera-casa.md; ARCHITECTURE.md, «Esiti della sessione
// 4b»): una per adesione, nata con lei, anche per le adesioni già firmate; codice «EE-1234-56» con cifre casuali, unico,
// mai cambiato né riusato. Solo dati inventati.

const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_ANDREA = idDella("rappresentante di oggi");
const FORMA = /^EE-\d{4}-\d{2}$/;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;

const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const rifiutata = async (istruzione: string, valori: unknown[] = []) => {
  try {
    await prova.pool.query(istruzione, valori);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};
const codiceDi = async (dove: string) =>
  (await righe<{ codice: string }>(`select t.codice from tessera t join adesione a on a.id = t.adesione_id where ${dove}`))[0]?.codice ?? "";

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
});
afterAll(() => prova.chiudi());

describe("una tessera per adesione", () => {
  test("nasce con l'adesione, con il suo codice", async () => {
    const tutte = await righe<{ codice: string | null }>("select t.codice from adesione a left join tessera t on t.adesione_id = a.id");
    expect(tutte.length).toBeGreaterThanOrEqual(5);
    for (const { codice } of tutte) expect(codice).toMatch(FORMA);
    expect(new Set(tutte.map((t) => t.codice)).size).toBe(tutte.length);
  });

  test("due tessere per la stessa adesione: il database rifiuta la seconda", async () => {
    const [marta] = await righe<{ id: string }>("select id from adesione where persona_id = $1", [ID_MARTA]);
    expect(await rifiutata("insert into tessera (adesione_id, codice) values ($1, 'EE-0000-00')", [marta?.id])).toBe("tessera_una_per_adesione");
  });

  test("due adesioni con lo stesso codice: il database rifiuta la seconda", async () => {
    // Un'adesione senza la sua tessera, che da sola non può esistere: solo qui, con il trigger spento.
    await prova.pool.query("alter table adesione disable trigger adesione_con_la_tessera");
    const [nuova] = await righe<{ id: string }>(
      `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
       values ($1, $2, 'proprietario', '2026-12-15', $1, $3) returning id`,
      [ID_ANDREA, ID_AGENZIA, ID_SARA],
    );
    await prova.pool.query("alter table adesione enable trigger adesione_con_la_tessera");
    const diMarta = await codiceDi(`a.persona_id = '${ID_MARTA}'`);
    expect(await rifiutata("insert into tessera (adesione_id, codice) values ($1, $2)", [nuova?.id, diMarta])).toBe("tessera_codice_unico");
    await prova.pool.query("select crea_la_tessera($1)", [nuova?.id]);
    expect(await codiceDi(`a.id = '${nuova?.id ?? ""}'`)).toMatch(FORMA);
  });

  test("un codice scritto in un'altra forma non si salva, e la tessera non cambia e non si cancella", async () => {
    expect(await rifiutata("update tessera set codice = 'EE-9999-99'")).toBe("tessera_conservata");
    expect(await rifiutata("delete from tessera")).toBe("tessera_conservata");
    await prova.pool.query("alter table tessera disable trigger tessera_conservata");
    expect(await rifiutata("update tessera set codice = 'EE999999' where codice = $1", [await codiceDi(`a.persona_id = '${ID_MARTA}'`)])).toBe("tessera_codice_forma");
    await prova.pool.query("alter table tessera enable trigger tessera_conservata");
  });

  test("le cifre sono casuali: in ogni posto escono tutte e dieci, e un codice già dato si salta", async () => {
    const usciti = await righe<{ codice: string }>("select codice_della_tessera() as codice from generate_series(1, 2000)");
    for (const posto of [3, 4, 5, 6, 8, 9]) expect(new Set(usciti.map(({ codice }) => codice[posto])).size, `posto ${String(posto)}`).toBe(10);
    // Il caso ridà un codice già dato (qui di proposito, le prime due volte): la tessera nasce con quello dopo.
    const diMarta = await codiceDi(`a.persona_id = '${ID_MARTA}'`);
    const client = await prova.pool.connect();
    try {
      await client.query("begin");
      await client.query("create sequence volte");
      await client.query(`create or replace function codice_della_tessera() returns text language sql volatile as $$
        select case when nextval('volte') <= 2 then '${diMarta}' else 'EE-1234-56' end $$`);
      const { rows } = await client.query<{ id: string }>(
        `insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
         values ($1, $2, 'inquilino', '2026-12-15', $1, $3) returning id`,
        [idDella("inquilino della società"), ID_AGENZIA, ID_SARA],
      );
      const nata = await client.query<{ codice: string }>("select codice from tessera where adesione_id = $1", [rows[0]?.id]);
      expect(nata.rows).toEqual([{ codice: "EE-1234-56" }]);
    } finally {
      await client.query("rollback");
      client.release();
    }
  });
});

describe("le adesioni già firmate prima della sessione 4b", () => {
  test("la migrazione crea la loro tessera, una a testa", async () => {
    const vecchio = await databaseVuoto();
    const cartella = mkdtempSync(join(tmpdir(), "eecard3-migrazioni-"));
    try {
      // Il database com'era prima: le migrazioni fino alla 0019, poi un'adesione firmata.
      cpSync(CARTELLA_MIGRAZIONI, cartella, { recursive: true });
      const giornale = join(cartella, "meta", "_journal.json");
      const scritto = JSON.parse(readFileSync(giornale, "utf8")) as { entries: { idx: number }[] };
      writeFileSync(giornale, JSON.stringify({ ...scritto, entries: scritto.entries.filter((e) => e.idx <= 19) }));
      await migrate(vecchio.db, { migrationsFolder: cartella });
      await vecchio.pool.query(
        `insert into agenzia (id, nome) values ('${ID_AGENZIA}', 'ƎE');
         insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_SARA}', '${ID_AGENZIA}', 'Sara', 'Bianchi');
         insert into casa (id, agenzia_id, via, civico, comune) values ('${ID_TIGLI}', '${ID_AGENZIA}', 'Via dei Tigli', '14', 'Bologna');
         insert into persona (id, agenzia_id, nome, cognome) select gen_random_uuid(), '${ID_AGENZIA}', 'Persona', n::text from generate_series(1, 30) n;
         insert into proprieta (casa_id, persona_id, agenzia_id, dal) select '${ID_TIGLI}', id, '${ID_AGENZIA}', '2026-01-01' from persona;
         insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
           select id, '${ID_AGENZIA}', 'proprietario', '2026-01-01', id, '${ID_SARA}' from persona;`,
      );
      await applicaMigrazioni(vecchio.db);
      const { rows } = await vecchio.pool.query<{ codice: string | null }>(
        "select t.codice from adesione a left join tessera t on t.adesione_id = a.id",
      );
      expect(rows).toHaveLength(30);
      expect(new Set(rows.map((r) => r.codice)).size).toBe(30);
      for (const { codice } of rows) expect(codice).toMatch(FORMA);
    } finally {
      rmSync(cartella, { recursive: true });
      await vecchio.chiudi();
    }
  });
});
