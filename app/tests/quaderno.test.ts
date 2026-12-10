import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, PERSONE } from "../prova/via-dei-tigli";
import { creaAccesso } from "../src/accesso/auth.server";
import { fermaLAccesso, riapriLAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, CARTELLA_MIGRAZIONI } from "../src/db.server";
import { databaseVuoto } from "./aiuto";

// Il quaderno dei fatti (ARCHITECTURE.md, «Dati e permessi», «Versioni e quaderno»; «Verifica operativa», «Regole nel
// database»): chi, cosa, quando e da quale fonte, mai il contenuto né un codice; nessuno lo modifica, lo rifiuta il
// database. I fatti dell'accesso della 1.4d ci entrano.

const ID_MARTA = PERSONE.find((p) => p.tipo === "proprietario")?.id ?? "";
const ID_LUCA = PERSONE.find((p) => p.tipo === "inquilino")?.id ?? "";
const ID_SARA = PERSONE.find((p) => p.tipo === "operatore")?.id ?? "";

// Le migrazioni fino alla 1.4d compresa (0005), in una cartella a parte: il database com'era prima del quaderno.
function migrazioniFinoAlla(ultima: string) {
  const cartella = mkdtempSync(join(tmpdir(), "eecard-migrazioni-"));
  cpSync(CARTELLA_MIGRAZIONI, cartella, { recursive: true });
  const giornale = JSON.parse(readFileSync(join(cartella, "meta/_journal.json"), "utf8")) as { entries: { tag: string }[] };
  const fino = giornale.entries.findIndex((voce) => voce.tag === ultima);
  if (fino < 0) throw new Error(`manca la migrazione ${ultima}`);
  giornale.entries = giornale.entries.slice(0, fino + 1);
  writeFileSync(join(cartella, "meta/_journal.json"), JSON.stringify(giornale));
  return cartella;
}

describe("i fatti dell'accesso della 1.4d entrano nel quaderno", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let cartella: string;
  beforeAll(async () => {
    prova = await databaseVuoto();
    cartella = migrazioniFinoAlla("0005_regole_del_banco");
    await migrate(prova.db, { migrationsFolder: cartella });
  });
  afterAll(async () => {
    rmSync(cartella, { recursive: true, force: true });
    await prova.chiudi();
  });

  test("con chi, quando, il motivo e il recapito di prima, dal banco, nella persona", async () => {
    await prova.pool.query(
      `insert into agenzia (id, nome) values ('00000000-0000-4000-8000-000000000001', 'ƎE');
       insert into persona (id, agenzia_id, nome, cognome) values ('${ID_MARTA}', '00000000-0000-4000-8000-000000000001', 'Marta', 'Ferri');
       insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_SARA}', '00000000-0000-4000-8000-000000000001', 'Sara', 'Bianchi');
       insert into account (id, tipo, persona_id, email) values ('00000000-0000-4000-8000-00000000a301', 'cliente', '${ID_MARTA}', 'marta.ferri@esempio.it');
       insert into fatto_di_accesso (id, account_id, tipo, motivo, nota, da_lavoro_id, il) values
         ('00000000-0000-4000-8000-00000000f001', '00000000-0000-4000-8000-00000000a301', 'fermato', 'altro', 'una prova', '${ID_SARA}', '2026-12-10 18:12:00+01');
       insert into fatto_di_accesso (id, account_id, tipo, canale, prima, dopo, da_lavoro_id, il) values
         ('00000000-0000-4000-8000-00000000f002', '00000000-0000-4000-8000-00000000a301', 'recapito-cambiato', 'cellulare', '+393475550101', '+393475550182', '${ID_SARA}', '2026-12-10 18:15:00+01');
       insert into fatto_di_accesso (id, account_id, tipo, motivo, passkey_cancellate, da_lavoro_id, il) values
         ('00000000-0000-4000-8000-00000000f003', '00000000-0000-4000-8000-00000000a301', 'riaperto', 'altro', 2, '${ID_SARA}', '2026-12-10 18:15:00.5+01');`,
    );

    await applicaMigrazioni(prova.db);

    const fatti = await prova.pool.query(
      `select id, il, voce, tipo, fonte, persona_id, da_lavoro_id, motivo, nota, canale, prima, dopo, passkey_cancellate
       from fatto order by il`,
    );
    const comune = { voce: "accesso", fonte: "banco", persona_id: ID_MARTA, da_lavoro_id: ID_SARA };
    expect(fatti.rows).toEqual([
      expect.objectContaining({ ...comune, id: "00000000-0000-4000-8000-00000000f001", tipo: "fermato", motivo: "altro", nota: "una prova", il: new Date("2026-12-10T17:12:00Z") }),
      expect.objectContaining({ ...comune, id: "00000000-0000-4000-8000-00000000f002", tipo: "recapito-cambiato", canale: "cellulare", prima: "+393475550101", dopo: "+393475550182" }),
      expect.objectContaining({ ...comune, id: "00000000-0000-4000-8000-00000000f003", tipo: "riaperto", motivo: "altro", passkey_cancellate: 2 }),
    ]);
    // Il posto di prima non c'è più: un fatto sta in un posto solo.
    const vecchia = await prova.pool.query("select to_regclass('public.fatto_di_accesso') as tabella");
    expect(vecchia.rows[0]).toEqual({ tabella: null });
  });
});

describe("il quaderno non si cambia", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  let sara: Operatore;
  beforeAll(async () => {
    prova = await databaseVuoto();
    await applicaMigrazioni(prova.db);
    await caricaViaDeiTigli(prova.db);
    const [account] = (await prova.pool.query<{ id: string }>("select id from account where account_di_lavoro_id = $1", [ID_SARA])).rows;
    sara = { accountId: account?.id ?? "", accountDiLavoroId: ID_SARA, agenziaId: "00000000-0000-4000-8000-000000000001", nome: "Sara", cognome: "Bianchi" };
  });
  afterAll(() => prova.chiudi());

  test("«Ferma» e «Riapri» al banco scrivono nel quaderno: chi, da dove, dove, mai un codice", async () => {
    const accesso = creaAccesso(prova.db);
    expect((await fermaLAccesso(accesso, sara, ID_LUCA, { motivo: "chiesto" })).esito).toBe("fermato");
    expect((await riapriLAccesso(accesso, sara, ID_LUCA, {})).esito).toBe("riaperto");
    const fatti = await prova.pool.query("select voce, tipo, fonte, persona_id, da_lavoro_id, motivo from fatto where persona_id = $1 order by il", [ID_LUCA]);
    expect(fatti.rows).toEqual([
      { voce: "accesso", tipo: "fermato", fonte: "banco", persona_id: ID_LUCA, da_lavoro_id: ID_SARA, motivo: "chiesto" },
      { voce: "accesso", tipo: "riaperto", fonte: "banco", persona_id: ID_LUCA, da_lavoro_id: ID_SARA, motivo: "chiesto" },
    ]);
  });

  test("il database rifiuta di cambiare o cancellare un fatto", async () => {
    await expect(prova.pool.query("update fatto set motivo = 'altro'")).rejects.toThrow(/quaderno/);
    await expect(prova.pool.query("delete from fatto")).rejects.toThrow(/quaderno/);
  });

  test("un fatto senza la sua fonte, o in un posto che non c'è, non si scrive", async () => {
    const senzaFonte = `insert into fatto (voce, tipo, persona_id, da_lavoro_id, motivo) values ('accesso', 'fermato', '${ID_LUCA}', '${ID_SARA}', 'chiesto')`;
    await expect(prova.pool.query(senzaFonte)).rejects.toThrow();
    const fonteInventata = `insert into fatto (voce, tipo, fonte, persona_id, da_lavoro_id, motivo) values ('accesso', 'fermato', 'piccione', '${ID_LUCA}', '${ID_SARA}', 'chiesto')`;
    await expect(prova.pool.query(fonteInventata)).rejects.toThrow();
    const vocePerLaBolletta = `insert into fatto (voce, tipo, fonte, persona_id, da_lavoro_id, motivo) values ('spazio-delle-bollette', 'fermato', 'banco', '${ID_LUCA}', '${ID_SARA}', 'chiesto')`;
    await expect(prova.pool.query(vocePerLaBolletta)).rejects.toThrow();
  });
});
