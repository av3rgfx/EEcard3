import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { caricaViaDeiTigli, OGGI, PERSONE } from "../prova/via-dei-tigli";
import { applicaMigrazioni } from "../src/db.server";
import { databaseVuoto } from "./aiuto";

// ARCHITECTURE.md, «Verifica operativa», «Ambiente di prova»: una casa d'esempio e una persona per ogni tipo,
// con accanto il carattere di base per la prova con i clienti simulati. Solo dati inventati.
const TIPI = [
  "proprietario",
  "coproprietario",
  "inquilino",
  "coinquilino",
  "ex inquilino",
  "proprietario di un'altra casa",
  "operatore",
];

describe("le 7 persone di Via dei Tigli 14", () => {
  test("una persona per ogni tipo, ciascuna con il suo carattere di base", () => {
    expect(PERSONE.map((p) => p.tipo).sort()).toEqual([...TIPI].sort());
    for (const persona of PERSONE) {
      expect(persona.carattere.length, persona.cognome).toBeGreaterThan(80);
      expect(persona.obiettivoTipico.length, persona.cognome).toBeGreaterThan(20);
    }
  });

  test("email e cellulari sono inventati: domini d'esempio e numeri 555", () => {
    for (const persona of PERSONE) {
      expect(persona.email).toMatch(/@(esempio\.it|ee-esempio\.it)$/);
      if (persona.cellulare) expect(persona.cellulare).toMatch(/^\+39 3\d\d 555 \d{4}$/);
    }
  });
});

describe("Via dei Tigli 14 nel database", () => {
  let prova: Awaited<ReturnType<typeof databaseVuoto>>;
  const righe = async (sql: string, valori: unknown[] = []) =>
    (await prova.pool.query<{ nome: string }>(sql, valori)).rows.map((r) => r.nome).sort();

  beforeAll(async () => {
    prova = await databaseVuoto();
    await applicaMigrazioni(prova.db);
    await caricaViaDeiTigli(prova.db);
  });
  afterAll(() => prova.chiudi());

  const nomeDi = (tipo: string) => {
    const persona = PERSONE.find((p) => p.tipo === tipo);
    return persona ? `${persona.nome} ${persona.cognome}` : "";
  };
  const tigli = "c.via = 'Via dei Tigli' and c.civico = '14'";
  const oggi = (alias: string, quando = "$1") => `${alias}.dal <= ${quando} and (${alias}.al is null or ${alias}.al >= ${quando})`;

  test("oggi Via dei Tigli 14 ha due proprietari", async () => {
    const nomi = await righe(
      `select p.nome || ' ' || p.cognome as nome from proprieta r join persona p on p.id = r.persona_id
       join casa c on c.id = r.casa_id where ${tigli} and ${oggi("r")}`,
      [OGGI],
    );
    expect(nomi).toEqual([nomeDi("proprietario"), nomeDi("coproprietario")].sort());
  });

  test("oggi la locazione in corso ha due inquilini", async () => {
    const nomi = await righe(
      `select p.nome || ' ' || p.cognome as nome from inquilino i join persona p on p.id = i.persona_id
       join locazione l on l.id = i.locazione_id join casa c on c.id = l.casa_id
       where ${tigli} and ${oggi("l")} and ${oggi("i")}`,
      [OGGI],
    );
    expect(nomi).toEqual([nomeDi("inquilino"), nomeDi("coinquilino")].sort());
  });

  test("l'ex inquilino sta in una locazione finita, non in quella in corso", async () => {
    const nomi = await righe(
      `select p.nome || ' ' || p.cognome as nome from inquilino i join persona p on p.id = i.persona_id
       join locazione l on l.id = i.locazione_id join casa c on c.id = l.casa_id
       where ${tigli} and l.al < $1`,
      [OGGI],
    );
    expect(nomi).toEqual([nomeDi("ex inquilino")]);
  });

  test("il proprietario dell'altra casa non ha nessun rapporto con Via dei Tigli 14", async () => {
    const nome = nomeDi("proprietario di un'altra casa");
    const altrove = await righe(
      `select c.via || ' ' || c.civico as nome from proprieta r join persona p on p.id = r.persona_id
       join casa c on c.id = r.casa_id where p.nome || ' ' || p.cognome = $1 and ${oggi("r", "$2")}`,
      [nome, OGGI],
    );
    expect(altrove).toHaveLength(1);
    expect(altrove[0]).not.toBe("Via dei Tigli 14");
    const conTigli = await righe(
      `select c.id::text as nome from casa c
       left join proprieta r on r.casa_id = c.id left join locazione l on l.casa_id = c.id
       left join inquilino i on i.locazione_id = l.id
       join persona p on p.id = r.persona_id or p.id = i.persona_id
       where ${tigli} and p.nome || ' ' || p.cognome = $1`,
      [nome],
    );
    expect(conTigli).toEqual([]);
  });

  test("l'operatrice ha un account di lavoro e non è una persona cliente", async () => {
    const nome = nomeDi("operatore");
    expect(await righe(`select nome || ' ' || cognome as nome from account_di_lavoro`)).toEqual([nome]);
    expect(await righe(`select nome from persona where nome || ' ' || cognome = $1`, [nome])).toEqual([]);
  });

  test("ricaricare i dati dà sempre lo stesso ambiente, senza doppioni", async () => {
    await caricaViaDeiTigli(prova.db);
    const conta = await prova.pool.query<{ persone: string; case: string }>(
      `select (select count(*) from persona) as persone, (select count(*) from casa) as case`,
    );
    expect(conta.rows[0]).toEqual({ persone: "6", case: "2" });
  });
});
