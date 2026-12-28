import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { ibanInventato } from "../prova/iban-inventati";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, CARTELLA_MIGRAZIONI } from "../src/db.server";
import { consegnaInformativa } from "../src/lavoro/adesione.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { chiDeveRiavereIlFoglio, comEAndatoIlConto, scriviIlConto, scriviIlContoDiEE } from "../src/lavoro/conto.server";
import { consegnaDoveSiPaga, foglioDoveSiPaga } from "../src/lavoro/inquilino.server";
import { databaseVuoto, viaDeiTigliDiPrima } from "./aiuto";
import { casaN, creaCasa, incaricoN, personaN } from "./incassi";

// «Dove si paga» quando il conto cambia (pezzo 7, sessione 7d; PRODUCT.md §12, 26/12/2026: nessun passo essenziale dipende da chi
// abita). Il foglio vale per il conto che ha scritto sopra: con un conto nuovo torna da consegnare a chi paga lì, e solo a loro. Chi
// non viene mai in agenzia lo riceve in un altro modo, e resta scritto quale. Solo IBAN inventati, di una banca che non esiste.
const OGGI = "2027-02-03";
const DOMANI = "2027-02-04";
const IERI = "2027-02-02";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const MARTA = "00000000-0000-4000-8000-000000000301";
const DI_MARTA = ibanInventato("MARTA 1");
const DI_MARTA_NUOVO = ibanInventato("MARTA 2");
const DI_EE = ibanInventato("EE 1");

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
const sara: Operatore = { accountId: ID_SARA, accountDiLavoroId: ID_SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" };
const righe = async <T>(testo: string, valori: unknown[] = []) => (await prova.pool.query(testo, valori)).rows as T[];
const rifiutata = async (istruzione: string, valori: unknown[] = []) => {
  try {
    await prova.pool.query(istruzione, valori);
  } catch (e) {
    const errore = e as { constraint?: string; column?: string; message: string };
    return errore.constraint ?? errore.column ?? errore.message;
  }
  return "accettata";
};
const contoDi = async (persona: string | null) => (await righe<{ id: string | null }>("select conto_in_vigore($1, $2, null) as id", [ID_AGENZIA, persona]))[0]?.id ?? "";
const scrivi = async (iban: string, oggi = OGGI) => {
  expect(
    await scriviIlConto(prova.db, sara, { personaId: MARTA }, { intestatario: "Marta Ferri", iban, verificatoCon: "foglio-della-banca", documento: true, davanti: MARTA, prima: await contoDi(MARTA) }, oggi),
  ).toMatchObject({ esito: expect.stringMatching(/^(scritto|cambiato)$/) as string });
};
const scriviDiEE = (iban: string, oggi = OGGI) => scriviIlContoDiEE(prova.db, { agenzia: "ƎE", intestatario: "ƎE Gestioni", iban, verifica: "Contratto del conto", chi: "Franco Sole" }, oggi);
const consegna = (n: number, conto: string, m: { come?: string; giorno?: string } = {}, oggi = OGGI) =>
  consegnaDoveSiPaga(prova.db, sara, personaN(n), casaN(n), oggi, { come: "in-agenzia", giorno: "", conto, ...m });
const informativa = (n: number, m: { come?: string; giorno?: string } = {}, oggi = OGGI) => consegnaInformativa(prova.db, sara, personaN(n), oggi, { come: "in-agenzia", giorno: "", ...m });
const carta = async (n: number, oggi = OGGI) => (await schedaDiAccesso(prova.db, sara, personaN(n), { oggi }))?.perLInquilino[0] ?? null;
const daConsegnare = async (oggi = OGGI) => {
  const quali: number[] = [];
  for (const n of [1, 2, 3, 4]) if ((await schedaDellaCasa(prova.db, sara, casaN(n), oggi))?.doveSiPaga.some((d) => d.consegnatoIl === null)) quali.push(n);
  return quali;
};
const fatti = () => righe<{ tipo: string; fonte: string; persona_id: string | null }>("select tipo, fonte, persona_id from fatto where tipo in ('dove-si-paga-consegnato', 'informativa-consegnata') order by il");

beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
});
// Due case che pagano a Marta, una a ƎE e una in agenzia.
beforeEach(async () => {
  await prova.pool.query("truncate casa, proprieta, incarico, locazione, inquilino, conto_bancario, informativa, fatto cascade");
  await creaCasa(prova.pool, 1, { dovePaga: "bonifico-proprietario" });
  await creaCasa(prova.pool, 2, { dovePaga: "bonifico-proprietario" });
  await creaCasa(prova.pool, 3, { dovePaga: "bonifico-ee" });
  await creaCasa(prova.pool, 4, { dovePaga: "agenzia" });
});
afterAll(() => prova.chiudi());

describe("il conto cambia, e il foglio torna da consegnare", () => {
  test("in ogni casa che paga lì, e solo in quelle; la conferma del cambio dice a chi", async () => {
    await scrivi(DI_MARTA);
    await scriviDiEE(DI_EE);
    for (const n of [1, 2]) expect(await consegna(n, await contoDi(MARTA))).toEqual({ esito: "consegnato" });
    expect(await consegna(3, await contoDi(null))).toEqual({ esito: "consegnato" });
    expect(await consegna(4, "")).toEqual({ esito: "consegnato" });
    expect(await daConsegnare()).toEqual([]);

    await scrivi(DI_MARTA_NUOVO, DOMANI);
    expect(await daConsegnare(DOMANI)).toEqual([1, 2]);
    expect((await chiDeveRiavereIlFoglio(prova.db, await contoDi(MARTA), DOMANI)).map((c) => c.casaId)).toEqual([casaN(1), casaN(2)]);
    // E lo dice anche a chi riscrive lo stesso conto, per esempio perché la prima risposta si era persa (sessione 7m).
    for (const fatto of ["conto-cambiato", "conto-uguale"]) {
      const adesso = (await schedaDiAccesso(prova.db, sara, MARTA, { oggi: DOMANI }))?.conto;
      expect((await comEAndatoIlConto(prova.db, fatto, adesso, DOMANI))?.case.map((c) => c.casaId), fatto).toEqual([casaN(1), casaN(2)]);
    }
    expect(await comEAndatoIlConto(prova.db, "altro", null, DOMANI)).toBeNull();
    // Anche mesi dopo, finché non è fatto.
    expect(await daConsegnare("2027-06-10")).toEqual([1, 2]);
    expect(await consegna(1, await contoDi(MARTA), {}, DOMANI)).toEqual({ esito: "consegnato" });
    expect(await daConsegnare(DOMANI)).toEqual([2]);
    // La consegna di prima resta com'era, con il conto di prima.
    expect(await righe("select k.iban, d.giorno::text from dove_si_paga d left join conto_bancario k on k.id = d.conto_id where d.inquilino_id in (select id from inquilino where persona_id = $1) order by d.creata_il", [personaN(1)])).toEqual([
      { iban: DI_MARTA, giorno: OGGI },
      { iban: DI_MARTA_NUOVO, giorno: DOMANI },
    ]);

    await scriviDiEE(ibanInventato("EE 2"), DOMANI);
    expect(await daConsegnare(DOMANI)).toEqual([2, 3]);
  });

  test("a chi è uscito non si ridà: nella scheda della casa resta solo chi abita ancora qui", async () => {
    await scrivi(DI_MARTA);
    const chi = async (oggi: string) => (await schedaDellaCasa(prova.db, sara, casaN(1), oggi))?.doveSiPaga ?? [];
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) select locazione_id, $2, agenzia_id, dal from inquilino where persona_id = $1", [personaN(1), personaN(2)]);
    await prova.pool.query("update inquilino set al = $2 where persona_id = $1 and locazione_id in (select id from locazione where casa_id = $3)", [personaN(1), OGGI, casaN(1)]);
    // Il giorno dell'uscita c'è ancora.
    expect(await chi(OGGI)).toMatchObject([{ personaId: personaN(1) }, { personaId: personaN(2) }]);
    const resta = await chi(DOMANI);
    expect(resta).toMatchObject([{ personaId: personaN(2), consegnatoIl: null }]);
    // Lo stesso nella conferma del cambio.
    expect((await chiDeveRiavereIlFoglio(prova.db, await contoDi(MARTA), DOMANI)).find((c) => c.casaId === casaN(1))?.inquilini).toEqual(resta.map((d) => d.nome));
  });

  test("un foglio dato quando l'IBAN non c'era torna da consegnare la prima volta che si scrive", async () => {
    expect(await consegna(1, "")).toEqual({ esito: "consegnato" });
    expect(await daConsegnare()).toEqual([2, 3, 4]);
    await scrivi(DI_MARTA, DOMANI);
    expect(await daConsegnare(DOMANI)).toEqual([1, 2, 3, 4]);
    expect(await carta(1, DOMANI)).toMatchObject({ consegnatoIl: null });
  });

  test("cambia mentre Elena ha il foglio di prima in mano: la consegna non passa, e si ristampa", async () => {
    await scrivi(DI_MARTA);
    const aperto = await contoDi(MARTA);
    await scrivi(DI_MARTA_NUOVO);
    expect(await consegna(1, aperto)).toEqual({ esito: "conto-cambiato" });
    // Anche se quando ha aperto la pagina l'IBAN non c'era ancora.
    expect(await consegna(1, "")).toEqual({ esito: "conto-cambiato" });
    expect(await righe("select 1 from dove_si_paga")).toEqual([]);
    expect(await consegna(1, await contoDi(MARTA))).toEqual({ esito: "consegnato" });
  });

  test("il foglio da stampare ha l'intestatario e l'IBAN; in agenzia non c'è niente da scrivere", async () => {
    expect(await foglioDoveSiPaga(prova.db, sara, personaN(1), casaN(1), OGGI)).toMatchObject({ esito: "foglio", conto: null });
    await scrivi(DI_MARTA);
    await scriviDiEE(DI_EE);
    expect(await foglioDoveSiPaga(prova.db, sara, personaN(1), casaN(1), OGGI)).toMatchObject({ conto: { intestatario: "Marta Ferri", iban: DI_MARTA } });
    expect(await foglioDoveSiPaga(prova.db, sara, personaN(3), casaN(3), OGGI)).toMatchObject({ conto: { intestatario: "ƎE Gestioni", iban: DI_EE } });
    expect(await foglioDoveSiPaga(prova.db, sara, personaN(4), casaN(4), OGGI)).toMatchObject({ conto: null });
    // Chi ha solo la carta legge lì il numero da chiamare, quando ƎE lo dà (sessione 7m).
    expect(await foglioDoveSiPaga(prova.db, sara, personaN(1), casaN(1), OGGI)).toMatchObject({ telefonoDellAgenzia: null });
    await prova.pool.query("update agenzia set telefono = '051 000 0000'");
    expect(await foglioDoveSiPaga(prova.db, sara, personaN(1), casaN(1), OGGI)).toMatchObject({ telefonoDellAgenzia: "051 000 0000" });
  });
});

describe("chi abita non viene mai: «Comunicato in un altro modo»", () => {
  test("con raccomandata o a mano, il giorno in cui è partito; nel quaderno mai «banco»", async () => {
    await scrivi(DI_MARTA, IERI);
    const conto = await contoDi(MARTA);
    expect(await consegna(1, conto, { come: "raccomandata", giorno: "2/2/2027" })).toEqual({ esito: "consegnato" });
    expect(await consegna(2, conto, { come: "a-mano", giorno: "03/02/2027" })).toEqual({ esito: "consegnato" });
    expect(await righe("select come, giorno::text, da_lavoro_id from dove_si_paga order by creata_il")).toEqual([
      { come: "raccomandata", giorno: IERI, da_lavoro_id: ID_SARA },
      { come: "a-mano", giorno: OGGI, da_lavoro_id: ID_SARA },
    ]);
    expect(await fatti()).toEqual([
      { tipo: "dove-si-paga-consegnato", fonte: "raccomandata", persona_id: personaN(1) },
      { tipo: "dove-si-paga-consegnato", fonte: "a-mano", persona_id: personaN(2) },
    ]);
    expect((await schedaDellaCasa(prova.db, sara, casaN(1), OGGI))?.doveSiPaga).toMatchObject([{ consegnatoIl: IERI, come: "raccomandata" }]);
  });

  test("senza come o senza giorno, per email, nel futuro o prima che ci fosse quel conto: non si segna", async () => {
    await scrivi(DI_MARTA);
    const conto = await contoDi(MARTA);
    expect(await consegna(1, conto, { come: "", giorno: "03/02/2027" })).toEqual({ esito: "errori", errori: { come: "manca" } });
    expect(await consegna(1, conto, { come: "email", giorno: "03/02/2027" })).toEqual({ esito: "errori", errori: { come: "manca" } });
    expect(await consegna(1, conto, { come: "raccomandata" })).toEqual({ esito: "errori", errori: { giorno: "manca" } });
    expect(await consegna(1, conto, { come: "raccomandata", giorno: "31/02/2027" })).toEqual({ esito: "errori", errori: { giorno: "non-valida" } });
    expect(await consegna(1, conto, { come: "raccomandata", giorno: "04/02/2027" })).toEqual({ esito: "errori", errori: { giorno: "dopo-oggi" } });
    expect(await consegna(1, conto, { come: "raccomandata", giorno: "02/02/2027" })).toEqual({ esito: "errori", errori: { giorno: "prima-del-conto" } });
    expect(await righe("select 1 from dove_si_paga")).toEqual([]);
    expect(await fatti()).toEqual([]);
  });

  test("l'informativa anche per email", async () => {
    expect(await informativa(1, { come: "email", giorno: "02/02/2027" })).toEqual({ esito: "consegnata" });
    expect(await informativa(2, { come: "raccomandata", giorno: "" })).toEqual({ esito: "errori", errori: { giorno: "manca" } });
    expect(await informativa(2, { come: "sms", giorno: "02/02/2027" })).toEqual({ esito: "errori", errori: { come: "manca" } });
    expect(await informativa(2)).toEqual({ esito: "consegnata" });
    expect(await righe("select come, giorno::text from informativa order by creata_il")).toEqual([
      { come: "email", giorno: IERI },
      { come: "in-agenzia", giorno: OGGI },
    ]);
    expect((await fatti()).map((f) => f.fonte)).toEqual(["email", "banco"]);
  });

  test("due volte, o tutte e due insieme: ne resta una sola", async () => {
    await scrivi(DI_MARTA);
    const conto = await contoDi(MARTA);
    const esiti = await Promise.all([consegna(1, conto), consegna(1, conto, { come: "a-mano", giorno: "03/02/2027" })]);
    expect(esiti.map((e) => e.esito).sort()).toEqual(["consegnato", "gia-consegnato"]);
    expect(await consegna(1, conto)).toEqual({ esito: "gia-consegnato" });
    expect(await righe("select 1 from dove_si_paga")).toHaveLength(1);
    expect(await fatti()).toHaveLength(1);
  });
});

describe("la carta di chi abita resta finché manca una delle due", () => {
  test("con il foglio dato ieri, l'informativa si può ancora segnare", async () => {
    await consegna(4, "", {}, IERI);
    expect(await carta(4)).toMatchObject({ consegnatoIl: IERI });
    await informativa(4);
    // Il database scrive il suo giorno vero, che può venire dopo quelli della storia: qui è quello in cui sono state segnate.
    await prova.pool.query(`begin; set local session_replication_role = replica; update dove_si_paga set creata_il = '${IERI}T12:00:00Z'; update informativa set creata_il = '${OGGI}T12:00:00Z'; commit`);
    // Fatte tutte e due, resta fino a sera e poi se ne va.
    expect(await carta(4)).not.toBeNull();
    expect(await carta(4, DOMANI)).toBeNull();
  });

  test("anche con l'informativa data ieri e il foglio ancora da dare", async () => {
    await informativa(4, {}, IERI);
    expect(await carta(4)).toMatchObject({ consegnatoIl: null });
  });
});

describe("il database, scritto a mano", () => {
  const inserisci = async (campi: Record<string, unknown>) => {
    const [x] = await righe<{ id: string }>("select id from inquilino where persona_id = $1", [personaN(1)]);
    const tutti = { inquilino_id: x?.id, incarico_id: incaricoN(1), agenzia_id: ID_AGENZIA, conto_id: await contoDi(MARTA), come: "in-agenzia", giorno: OGGI, da_lavoro_id: ID_SARA, ...campi };
    const chiavi = Object.keys(tutti).filter((k) => tutti[k as keyof typeof tutti] !== undefined);
    return rifiutata(`insert into dove_si_paga (${chiavi.join(", ")}) values (${chiavi.map((_, n) => `$${String(n + 1)}`).join(", ")})`, chiavi.map((k) => tutti[k as keyof typeof tutti]));
  };

  test("due consegne per lo stesso conto, senza come o giorno, con il conto di un altro, o di prima", async () => {
    await scrivi(DI_MARTA);
    const vecchio = await contoDi(MARTA);
    await scriviDiEE(DI_EE);
    await scrivi(DI_MARTA_NUOVO);
    expect(await inserisci({ come: undefined })).toBe("come");
    expect(await inserisci({ come: "email" })).toBe("dove_si_paga_come");
    expect(await inserisci({ giorno: undefined })).toBe("giorno");
    for (const conto_id of [null, vecchio, await contoDi(null)]) expect(await inserisci({ conto_id }), String(conto_id)).toBe("dove_si_paga_conto");
    expect(await inserisci({ giorno: IERI })).toBe("dove_si_paga_conto");
    expect(await inserisci({})).toBe("accettata");
    expect(await inserisci({ come: "raccomandata" })).toBe("dove_si_paga_uno_per_conto");
    expect(await rifiutata("insert into informativa (persona_id, agenzia_id, giorno, da_lavoro_id) values ($1, $2, $3, $4)", [personaN(1), ID_AGENZIA, OGGI, ID_SARA])).toBe("come");
    expect(await rifiutata("insert into fatto (voce, tipo, fonte, persona_id, da_lavoro_id) values ('adesione-e-documento', 'conto-scritto', 'a-mano', $1, $2)", [MARTA, ID_SARA])).toBe("fatto_fonte");
  });

  test("senza un conto, due consegne sono ancora una di troppo", async () => {
    expect(await inserisci({ conto_id: null })).toBe("accettata");
    expect(await inserisci({ conto_id: null })).toBe("dove_si_paga_uno_senza_conto");
  });
});

describe("i fogli e le informative già consegnati prima della sessione 7d", () => {
  test("la migrazione non ne cambia nessuno: restano dati in agenzia, senza un conto", async () => {
    const vecchio = await databaseVuoto();
    const cartella = mkdtempSync(join(tmpdir(), "eecard3-migrazioni-"));
    try {
      cpSync(CARTELLA_MIGRAZIONI, cartella, { recursive: true });
      const giornale = join(cartella, "meta", "_journal.json");
      const scritto = JSON.parse(readFileSync(giornale, "utf8")) as { entries: { idx: number }[] };
      writeFileSync(giornale, JSON.stringify({ ...scritto, entries: scritto.entries.filter((e) => e.idx <= 34) }));
      await migrate(vecchio.db, { migrationsFolder: cartella });
      await viaDeiTigliDiPrima(vecchio);
      const TABELLE = ["dove_si_paga", "informativa", "fatto", "incarico", "casa", "persona"];
      const tutto = async () =>
        Object.fromEntries(
          await Promise.all(TABELLE.map(async (t) => [t, (await vecchio.pool.query<{ riga: object }>(`select to_jsonb(t) - 'conto_id' - 'come' as riga from ${t} t order by t.id`)).rows.map((r) => r.riga)] as const)),
        );
      const prima = await tutto();
      expect(prima.dove_si_paga).toHaveLength(2);
      expect(prima.informativa?.length).toBeGreaterThan(3);
      await applicaMigrazioni(vecchio.db);
      expect(await tutto()).toEqual(prima);
      expect((await vecchio.pool.query("select distinct come, conto_id from dove_si_paga union all select distinct come, null::uuid from informativa")).rows).toEqual([
        { come: "in-agenzia", conto_id: null },
        { come: "in-agenzia", conto_id: null },
      ]);
    } finally {
      await vecchio.chiudi();
      rmSync(cartella, { recursive: true, force: true });
    }
  }, 30_000);
});
