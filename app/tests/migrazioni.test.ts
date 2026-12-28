import { pgTable, text, uuid } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { chiaviEsterneSenzaIndice, differenzeDallaDescrizione } from "../prova/controlli-database";
import { applicaMigrazioni } from "../src/db.server";
import * as descrizione from "../src/db/schema";
import { databaseVuoto } from "./aiuto";

// ARCHITECTURE.md, «Verifica operativa»: migrazioni e descrizione dei dati coincidono, applicate su un database vuoto.
// «Velocità con molti utenti»: rosso se una chiave esterna non ha il suo indice.
describe("migrazioni su un database vuoto", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  beforeAll(async () => {
    prova = await databaseVuoto();
    await applicaMigrazioni(prova.db);
  });
  afterAll(() => prova.chiudi());

  test("il database costruito dalle migrazioni coincide con la descrizione dei dati", async () => {
    expect(await differenzeDallaDescrizione(prova.db, descrizione)).toEqual([]);
  });

  test("una descrizione con una tabella in più, senza migrazione, si vede", async () => {
    const inPiu = pgTable("tabella_dimenticata", { id: uuid().primaryKey(), nome: text() });
    const differenze = await differenzeDallaDescrizione(prova.db, { ...descrizione, inPiu });
    expect(differenze.join("\n")).toContain("tabella_dimenticata");
  });

  test("ogni chiave esterna ha il suo indice", async () => {
    expect(await chiaviEsterneSenzaIndice(prova.pool)).toEqual([]);
  });

  test("applicare le migrazioni una seconda volta non cambia niente", async () => {
    await applicaMigrazioni(prova.db);
    expect(await differenzeDallaDescrizione(prova.db, descrizione)).toEqual([]);
  });
});

// drizzle-kit 0.31 legge male l'ordine delle colonne delle chiavi esterne composte: il confronto le controlla da sé
// (prova/controlli-database.ts). Una chiave composta diversa da quella descritta deve restare una differenza.
describe("una chiave esterna composta diversa dalla descrizione", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  beforeAll(async () => {
    prova = await databaseVuoto();
    await applicaMigrazioni(prova.db);
    // Cancellando la casa cancellerebbe anche chi la possiede. Le stesse colonne in un altro ordine non bastano: drizzle-kit le legge a caso, e di
    // rado gli sembrano già quelle giuste (la prova diventava rossa per caso).
    await prova.pool.query(`
      alter table proprieta drop constraint proprieta_casa_della_stessa_agenzia;
      alter table proprieta add constraint proprieta_casa_della_stessa_agenzia
        foreign key (casa_id, agenzia_id) references casa (id, agenzia_id) on delete cascade;`);
  });
  afterAll(() => prova.chiudi());

  test("si vede", async () => {
    const differenze = await differenzeDallaDescrizione(prova.db, descrizione);
    expect(differenze.join("\n")).toContain('ADD CONSTRAINT "proprieta_casa_della_stessa_agenzia"');
  });
});

describe("controllo delle chiavi esterne senza indice", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  beforeAll(async () => {
    prova = await databaseVuoto();
    await prova.pool.query(`
      create table madre (id int primary key);
      create table senza_indice (id int primary key, madre_id int references madre(id));
      create table con_indice (id int primary key, madre_id int references madre(id));
      create index on con_indice (madre_id);
      create table indice_parziale (id int primary key, madre_id int references madre(id));
      create index on indice_parziale (madre_id) where madre_id > 10;
      create table indice_composto (id int primary key, madre_id int references madre(id), giorno date);
      create index on indice_composto (madre_id, giorno);
      create table indice_al_contrario (id int primary key, madre_id int references madre(id), giorno date);
      create index on indice_al_contrario (giorno, madre_id);
    `);
  });
  afterAll(() => prova.chiudi());

  test("diventa rosso per la chiave senza indice, con un indice parziale o con la chiave al secondo posto", async () => {
    const trovate = await chiaviEsterneSenzaIndice(prova.pool);
    expect(trovate.map((c) => c.tabella).sort()).toEqual(["indice_al_contrario", "indice_parziale", "senza_indice"]);
    expect(trovate.find((c) => c.tabella === "senza_indice")?.colonne).toEqual(["madre_id"]);
  });
});
