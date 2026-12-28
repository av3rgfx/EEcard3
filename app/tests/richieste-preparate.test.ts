import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { leggiIlCliente } from "../src/accesso/sessione.server";
import { applicaMigrazioni, type Database } from "../src/db.server";
import * as schema from "../src/db/schema";
import { leCaseInSql } from "../src/guardiano/case-del-cliente.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { arrivaIn, casaN, creaCasa, idCon, incassaIn, personaN } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// Le case di un cliente si leggono con una richiesta preparata una volta sola per collegamento (pezzo 7, sessione 7m): PostgreSQL non rifà il
// piano a ogni apertura. Qui si guarda che ognuno legga le stesse cose di prima, lettera per lettera: su un collegamento nuovo, alla terza
// apertura, con il piano unico per tutti, e dopo una modifica del database con l'app accesa. Dati inventati.
const NOME = "casa_del_cliente";
const MARTA = "00000000-0000-4000-8000-000000000301";
const [FEBBRAIO, MARZO] = ["2027-02-01", "2027-03-01"];
// Prima che gli affitti comincino, il giorno in cui si paga, il mese dopo.
const GIORNI = ["2027-01-15", "2027-03-05", "2027-04-02"];
type Chi = { accountId: string; personaId: string; nome: string };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let chi: Chi[] = [];
const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];

beforeAll(async () => {
  prova = await databaseVuoto();
  const { pool, db } = prova;
  await applicaMigrazioni(db);
  await caricaViaDeiTigli(db);
  // Marta con venti case oltre alle sue, pagate in tutti e tre i modi; la 21 della sua società; la 22 di un'altra persona.
  for (let n = 1; n <= 20; n += 1) await creaCasa(pool, n, { dovePaga: (["bonifico-proprietario", "bonifico-ee", "agenzia"] as const)[n % 3] ?? "agenzia", ...(n === 4 && { dal: MARZO }) });
  await creaCasa(pool, 21, { dovePaga: "bonifico-proprietario", dellaSocieta: true });
  await righe("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Irma', 'Dellaltra')", [idCon("ffff", 1), ID_AGENZIA]);
  await creaCasa(pool, 22, { dovePaga: "bonifico-proprietario", proprietario: idCon("ffff", 1) });
  for (const mese of [FEBBRAIO, MARZO]) await db.transaction((tx) => canoniDelMese.fai(tx, mese));
  // Soldi arrivati a chi possiede (la 3 intera, la 6 in parte), a ƎE con un bonifico (la 1) e in contanti (la 2).
  await arrivaIn(pool, 3, { parti: [[FEBBRAIO, 91_000]], il: "2027-02-04T10:00:00Z" });
  await arrivaIn(pool, 6, { parti: [[FEBBRAIO, 40_000]], il: "2027-02-06T10:00:00Z" });
  await incassaIn(pool, 1, { parti: [[FEBBRAIO, 91_000]], mezzo: "bonifico" });
  await incassaIn(pool, 2, { parti: [[FEBBRAIO, 91_000]] });
  for (let n = 1; n <= 22; n += 1) await righe("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [personaN(n), `inquilino.${String(n)}@esempio.it`]);
  await righe("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, 'irma@esempio.it', true)", [idCon("ffff", 1)]);
  chi = (await prova.db.select({ accountId: schema.account.id, personaId: schema.persona.id, nome: schema.persona.nome }).from(schema.account).innerJoin(schema.persona, eq(schema.persona.id, schema.account.personaId))) satisfies Chi[];
});
afterAll(() => prova.chiudi());

const conUnCollegamento = async <T>(leggi: (db: Database, pool: pg.Pool) => Promise<T>) => {
  const pool = new pg.Pool({ connectionString: prova.url, max: 1, options: "-c jit=off" });
  try {
    return await leggi(drizzle(pool, { schema }), pool);
  } finally {
    await pool.end();
  }
};
// Il testo intero della risposta: anche l'ordine delle righe deve essere lo stesso.
const legge = async (db: Database, c: Chi, oggi: string, preparata = true) => JSON.stringify(await leggiIlCliente(db, c, leCaseInSql(oggi), preparata ? NOME : undefined));
const casi = () => chi.flatMap((c) => GIORNI.map((oggi) => ({ c, oggi })));
const comeSempre = async () => {
  const attese: string[] = [];
  for (const { c, oggi } of casi()) attese.push(await legge(prova.db, c, oggi, false));
  return attese;
};

describe("la richiesta delle case, preparata una volta sola per collegamento", () => {
  test("ognuno legge le stesse cose, al primo giro, al terzo e con il piano unico per tutti", async () => {
    expect(chi.length).toBeGreaterThan(25);
    const attese = await comeSempre();
    // La prova vale solo se le persone e i giorni leggono cose diverse, e se Marta di case ne ha davvero più di venti.
    expect(new Set(attese).size).toBeGreaterThan(chi.length);
    const marta = attese[casi().findIndex(({ c, oggi }) => c.personaId === MARTA && oggi === "2027-03-05")] ?? "";
    for (let n = 1; n <= 21; n += 1) expect(marta).toContain(casaN(n));
    expect(marta).not.toContain(casaN(22));
    await conUnCollegamento(async (db, pool) => {
      for (let giro = 1; giro <= 3; giro += 1) {
        for (const [n, { c, oggi }] of casi().entries()) expect(await legge(db, c, oggi), `giro ${String(giro)}, ${c.nome}, ${oggi}`).toBe(attese[n]);
      }
      const { rows } = await pool.query("select name, (custom_plans + generic_plans)::int as aperture from pg_prepared_statements");
      expect(rows).toEqual([{ name: NOME, aperture: 3 * attese.length }]);
      await pool.query("set plan_cache_mode = force_generic_plan");
      for (const [n, { c, oggi }] of casi().entries()) expect(await legge(db, c, oggi), `piano per tutti, ${c.nome}, ${oggi}`).toBe(attese[n]);
      expect((await pool.query<{ n: number }>("select generic_plans::int as n from pg_prepared_statements")).rows[0]?.n).toBeGreaterThanOrEqual(attese.length);
    });
  });

  // Ogni collegamento la prepara per sé: il primo che apre dopo un riavvio non dipende da chi è passato prima.
  test("su un collegamento nuovo la prima apertura legge le stesse cose", async () => {
    for (const { c, oggi } of casi().filter((_, n) => n % 7 === 0)) {
      expect(await conUnCollegamento((db) => legge(db, c, oggi))).toBe(await legge(prova.db, c, oggi, false));
    }
  });

  // Una pubblicazione aggiorna il database mentre l'app di prima è ancora accesa, con le sue richieste già preparate.
  test("dopo una modifica del database, con l'app accesa, si legge ancora: anche ciò che è stato scritto dopo", async () => {
    await conUnCollegamento(async (db, pool) => {
      for (const piano of ["auto", "force_generic_plan"]) {
        await pool.query(`set plan_cache_mode = ${piano}`);
        for (const { c, oggi } of casi()) await legge(db, c, oggi);
        const colonna = `aggiunta_${piano.slice(0, 5)}`;
        await righe(`alter table casa add column ${colonna} text; alter table arrivo add column ${colonna} text; alter table account add column ${colonna} text; create index on arrivo (${colonna})`);
        // La funzione di «quanto manca», riscritta uguale: come fa una migrazione.
        await righe((await righe<{ testo: string }>("select pg_get_functiondef('conto_del_mese'::regproc) as testo"))[0]?.testo ?? "");
        await righe("analyze");
        await righe("update persona set nome = nome || '.' where id = $1", [MARTA]);
        const attese = await comeSempre();
        for (const [n, { c, oggi }] of casi().entries()) expect(await legge(db, c, oggi), `${piano}, ${c.nome}, ${oggi}`).toBe(attese[n]);
      }
    });
  });
});

// Tre pagine e gli indirizzi che ricevono i file leggono le case così; chi non è entrato, o ha l'accesso fermo, resta fuori come prima.
test("le pagine dei clienti la usano davvero, e l'accesso fermato vale subito anche con la richiesta già preparata", async () => {
  const diSolito = process.env.DATABASE_URL;
  process.env.DATABASE_URL = prova.url;
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-05T10:12:00+01:00") });
  try {
    const dispositivo = await iDispositivi(prova);
    const apre = await dispositivo("inquilino.3@esempio.it");
    const { accesso } = await import("../src/servizi.server");
    const preparate = async () => (await accesso().db.$client.query<{ n: number }>("select (custom_plans + generic_plans)::int as n from pg_prepared_statements where name = $1", [NOME])).rows[0]?.n;
    for (const [n, pagina] of ["/casa", `/casa/${casaN(3)}`, `/casa/${casaN(3)}/contabile`].entries()) {
      await apre(pagina);
      expect(await preparate(), pagina).toBe(n + 1);
    }
    expect((await apre(`/casa/${casaN(3)}`)).stato).toBe(200);
    await righe("update account set fermato_il = now() where persona_id = $1", [personaN(3)]);
    expect((await apre(`/casa/${casaN(3)}`)).verso).toContain("/entra");
  } finally {
    process.env.DATABASE_URL = diSolito;
    vi.useRealTimers();
  }
});
