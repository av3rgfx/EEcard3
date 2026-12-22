import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, type Database } from "../src/db.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { mesiDaAprire } from "../src/lavoro/correzione";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";

// Il canone giusto (pezzo 5, sessione 5a; docs/storie-di-prova.md, «Pezzo 5», storia 2, passi 1–3; PRODUCT.md §10.3,
// «Canone scritto male»): a casa attiva canone, oneri e giorno copiati male si correggono per i mesi non ancora pagati e
// per quelli che si apriranno, con il motivo; la versione di prima resta com'era. Solo dati inventati: Via del Pratello
// 12, int. 2, attiva dal 25 gennaio 2027, di Marta e Paolo, con Chiara Monti dal 1° febbraio, 850 € invece di 880 €.

const OGGI = "2027-02-03";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const CASA = "00000000-0000-4000-8000-0000000001c1";
const LOCAZIONE = "00000000-0000-4000-8000-0000000002c1";
const MOTIVO = "copiato male dal contratto";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;

const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const rifiutata = async (istruzione: string) => {
  try {
    await prova.pool.query(istruzione);
  } catch (e) {
    return (e as { constraint?: string; message: string }).constraint ?? (e as Error).message;
  }
  return "accettata";
};
const notte = (oggi: string, db: Pick<Database, "transaction"> = prova.db) => db.transaction((tx) => canoniDelMese.fai(tx, oggi));
// I dati giusti, con ciò che la prova cambia: il modulo arriva sempre intero, con la versione che la pagina aveva letto.
const correggi = (campi: Record<string, string>, { chi = sara, oggi = OGGI, db = prova.db }: { chi?: Operatore; oggi?: string; db?: Database } = {}) =>
  correggiIlCanone(db, chi, CASA, { canone: "850,00", oneri: "60,00", giornoDiScadenza: "5", motivo: MOTIVO, versione: "1", ...campi }, oggi);
// Ogni mese aperto con tutte le sue versioni: «canone+oneri entro la scadenza», dalla prima all'ultima.
const mesi = async () =>
  Object.fromEntries(
    (
      await righe<{ mese: string; storia: string[] }>(
        `select k.mese::text, array(select v.canone || '+' || v.oneri || ' entro ' || v.scadenza from versioni_del_mese(k.id) v order by v.posto) as storia
         from canone_del_mese k where k.locazione_id = $1 order by k.mese`,
        [LOCAZIONE],
      )
    ).map((k) => [k.mese.slice(0, 7), k.storia]),
  );
const versioni = () =>
  righe<Record<string, unknown>>(
    `select versione, canone, oneri, giorno_di_scadenza as entro, motivo, giorno::text, da_lavoro_id as da from versione_del_canone where locazione_id = $1 order by versione`,
    [LOCAZIONE],
  );
const attesa = (ms: number) => new Promise<"ferma">((poi) => setTimeout(() => { poi("ferma"); }, ms));

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${OGGI}T09:00:00Z`));
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});
// Via del Pratello 12 da capo, senza mesi. Svuotare le tabelle non passa dai trigger delle righe.
type Partenza = { attivaDal?: string | null; oneri?: number | null; dal?: string; al?: string | null; giorno?: number };
const testo = (valore: string | null) => (valore ? `'${valore}'` : "null");
const daCapo = ({ attivaDal = "2027-01-25", oneri = 6000, dal = "2027-02-01", al = null, giorno = 5 }: Partenza = {}) =>
  prova.pool.query(
    `truncate fatto, mese_corretto, versione_del_canone, riga_del_canone, canone_del_mese cascade;
     delete from locazione where casa_id = '${CASA}';
     delete from proprieta where casa_id = '${CASA}';
     delete from casa where id = '${CASA}';
     insert into casa (id, agenzia_id, via, civico, interno, comune, attiva_dal)
       values ('${CASA}', '${ID_AGENZIA}', 'Via del Pratello', '12', '2', 'Bologna', ${testo(attivaDal)});
     insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${CASA}', '${ID_MARTA}', '${ID_AGENZIA}', '2027-01-11');
     insert into locazione (id, casa_id, agenzia_id, dal, al, canone, oneri, giorno_di_scadenza)
       values ('${LOCAZIONE}', '${CASA}', '${ID_AGENZIA}', '${dal}', ${testo(al)}, 85000, ${String(oneri)}, ${String(giorno)});`,
  );
// Ogni prova riparte da febbraio aperto a 910,00 €.
beforeEach(async () => {
  await daCapo();
  await notte("2027-02-01");
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("la correzione (storia 2, passi 2 e 3)", () => {
  test("da 850 a 880 con il motivo: febbraio passa da 910 a 940, marzo si apre giusto e la versione di prima resta", async () => {
    expect(await correggi({ canone: "880" })).toEqual({ esito: "corretta" });
    expect(await mesi()).toEqual({ "2027-02": ["85000+6000 entro 2027-02-05", "88000+6000 entro 2027-02-05"] });
    expect(await righe("select canone, oneri, giorno_di_scadenza as entro from locazione where id = $1", [LOCAZIONE])).toEqual([{ canone: 85000, oneri: 6000, entro: 5 }]);
    expect(await versioni()).toEqual([{ versione: 2, canone: 88000, oneri: 6000, entro: 5, motivo: MOTIVO, giorno: OGGI, da: ID_SARA }]);
    await notte("2027-03-01");
    expect((await mesi())["2027-03"]).toEqual(["88000+6000 entro 2027-03-05"]);
  });

  test("il quaderno ha il fatto, con chi e quando; il motivo e le cifre stanno nella sua riga, e «Registrato oggi» lo dice", async () => {
    await correggi({ canone: "880" });
    expect(
      await righe(
        `select f.voce, f.tipo, f.fonte, f.da_lavoro_id as da, f.locazione_id as locazione, v.motivo, v.canone
         from fatto f join versione_del_canone v on v.id = f.versione_del_canone_id`,
      ),
    ).toEqual([{ voce: "canone", tipo: "canone-corretto", fonte: "banco", da: ID_SARA, locazione: LOCAZIONE, motivo: MOTIVO, canone: 88000 }]);
    // L'ora del fatto è quella vera del database, non quella della storia.
    const [oggi] = await righe<{ giorno: string }>("select (now() at time zone 'Europe/Rome')::date::text as giorno");
    expect((await laCoda(prova.db, sara, oggi?.giorno)).registrati).toMatchObject([{ cosa: "Canone corretto", dove: "Via del Pratello 12, int. 2, Bologna", a: `/lavoro/case/${CASA}` }]);
  });

  test("senza motivo, anche con soli spazi, non si salva niente", async () => {
    for (const motivo of ["", "   ", "\n\t"]) {
      expect(await correggi({ canone: "880", motivo })).toEqual({ esito: "errori", errori: { motivo: "manca" } });
    }
    expect(await versioni()).toEqual([]);
    expect(await righe("select 1 from fatto")).toEqual([]);
  });

  test("uguale a prima non si salva, anche scritto in un altro modo", async () => {
    expect(await correggi({})).toEqual({ esito: "errori", errori: { niente: "uguale" } });
    expect(await correggi({ canone: "850", oneri: "60", giornoDiScadenza: "05" })).toEqual({ esito: "errori", errori: { niente: "uguale" } });
    expect(await versioni()).toEqual([]);
  });

  test("un importo o un giorno che non si legge, o vuoto, dice quale campo correggere", async () => {
    expect(await correggi({ canone: "", oneri: "sessanta", giornoDiScadenza: "32", motivo: "" })).toEqual({
      esito: "errori",
      errori: { canone: "non-valido", oneri: "non-valido", giornoDiScadenza: "non-valido", motivo: "manca" },
    });
    expect(await correggi({ canone: "0", oneri: "", giornoDiScadenza: "" })).toMatchObject({ errori: { canone: "non-valido", oneri: "non-valido", giornoDiScadenza: "non-valido" } });
    // Senza spese si scrive 0.
    expect(await correggi({ oneri: "0" })).toEqual({ esito: "corretta" });
    expect((await mesi())["2027-02"]?.at(-1)).toBe("85000+0 entro 2027-02-05");
  });

  test("il giorno da 5 a 10: la scadenza di febbraio cambia; con 31 è l'ultimo del mese", async () => {
    expect(await correggi({ giornoDiScadenza: "10" })).toEqual({ esito: "corretta" });
    expect((await mesi())["2027-02"]).toEqual(["85000+6000 entro 2027-02-05", "85000+6000 entro 2027-02-10"]);
    expect(await correggi({ giornoDiScadenza: "31", versione: "2" })).toEqual({ esito: "corretta" });
    expect((await mesi())["2027-02"]?.at(-1)).toBe("85000+6000 entro 2027-02-28");
    await notte("2027-03-01");
    expect((await mesi())["2027-03"]).toEqual(["85000+6000 entro 2027-03-31"]);
  });

  test("tutti i mesi aperti prendono la versione nuova, e una seconda correzione si aggiunge alla prima", async () => {
    await notte("2027-04-01");
    await correggi({ canone: "880" });
    await notte("2027-05-01");
    await correggi({ canone: "890", versione: "2", motivo: "riletto il contratto" });
    expect(await mesi()).toEqual({
      "2027-02": ["85000+6000 entro 2027-02-05", "88000+6000 entro 2027-02-05", "89000+6000 entro 2027-02-05"],
      "2027-03": ["85000+6000 entro 2027-03-05", "88000+6000 entro 2027-03-05", "89000+6000 entro 2027-03-05"],
      "2027-04": ["85000+6000 entro 2027-04-05", "88000+6000 entro 2027-04-05", "89000+6000 entro 2027-04-05"],
      "2027-05": ["88000+6000 entro 2027-05-05", "89000+6000 entro 2027-05-05"],
    });
    expect((await versioni()).map((v) => v.motivo)).toEqual([MOTIVO, "riletto il contratto"]);
  });
});

describe("i mesi che si aprono dopo la correzione", () => {
  test("attiva dal 6 gennaio con «entro il 5»: corretto in 10, gennaio era dovuto e la notte lo apre", async () => {
    await daCapo({ attivaDal: "2027-01-06", dal: "2026-06-01" });
    await notte("2027-02-03");
    expect(Object.keys(await mesi())).toEqual(["2027-02"]);
    await correggi({ giornoDiScadenza: "10" });
    await notte("2027-02-04");
    expect((await mesi())["2027-01"]).toEqual(["85000+6000 entro 2027-01-10"]);
  });

  // La regola è scritta due volte, nel lavoro notturno e nell'anteprima: qui la notte risponde per tutte e due.
  test("l'anteprima dice gli stessi mesi che la notte apre, con giorni, inizi e fini diversi", async () => {
    for (const giorno of [1, 5, 10, 28, 30, 31]) {
      for (const [dal, al, attivaDal] of [
        ["2026-06-01", null, "2026-11-10"],
        ["2026-11-10", null, "2026-10-05"],
        ["2026-11-30", "2027-01-10", "2026-11-30"],
        ["2027-02-03", null, "2027-01-25"],
      ] as const) {
        await daCapo({ attivaDal, dal, al, giorno });
        await notte("2027-02-03");
        const aperti = await righe<{ mese: string; scadenza: string }>("select mese::text, scadenza::text from canone_del_mese where locazione_id = $1 order by mese", [LOCAZIONE]);
        expect(mesiDaAprire({ dal, al, attivaDal }, giorno, [], "2027-02-03"), `${String(giorno)} ${dal} ${attivaDal}`).toEqual(aperti);
        expect(mesiDaAprire({ dal, al, attivaDal }, giorno, aperti.map((a) => a.mese), "2027-02-03")).toEqual([]);
      }
    }
  });
});

describe("due mani insieme", () => {
  test("due correzioni insieme da due computer: ne resta una, e chi arriva secondo rilegge i dati nuovi", async () => {
    const insieme = await Promise.all([correggi({ canone: "880" }), correggi({ canone: "885" })]);
    expect(insieme.map((e) => e.esito).sort()).toEqual(["cambiata", "corretta"]);
    const [resta] = await versioni();
    expect(await versioni()).toHaveLength(1);
    expect(await righe("select 1 from fatto")).toHaveLength(1);
    const riletta = await schedaDellaCasa(prova.db, sara, CASA, OGGI);
    expect(riletta?.locazione).toMatchObject({ versione: 2, canone: resta?.canone });
    // Riletti i dati nuovi, corregge quelli.
    expect(await correggi({ canone: "890", versione: "2" })).toEqual({ esito: "corretta" });
    // Una versione che non è un numero non passa per quella di oggi.
    for (const versione of ["", "2", "tre", "3.0"]) expect((await correggi({ canone: "900", versione })).esito).toBe("cambiata");
  });

  test("la notte aspetta la correzione in corso, e apre marzo con la cifra nuova", async () => {
    let notturno: Promise<unknown> = Promise.resolve();
    await prova.db.transaction(async (tx) => {
      expect(await correggi({ canone: "880" }, { db: tx as unknown as Database })).toEqual({ esito: "corretta" });
      notturno = notte("2027-03-01");
      expect(await Promise.race([notturno, attesa(300)])).toBe("ferma");
    });
    await notturno;
    expect((await mesi())["2027-03"]).toEqual(["88000+6000 entro 2027-03-05"]);
  });

  test("la correzione aspetta la notte in corso, e corregge anche il mese appena aperto", async () => {
    let correzione: Promise<unknown> = Promise.resolve();
    await prova.db.transaction(async (tx) => {
      await canoniDelMese.fai(tx, "2027-03-01");
      correzione = correggi({ canone: "880" }, { oggi: "2027-03-01" });
      expect(await Promise.race([correzione, attesa(300)])).toBe("ferma");
    });
    expect(await correzione).toEqual({ esito: "corretta" });
    expect((await mesi())["2027-03"]).toEqual(["85000+6000 entro 2027-03-05", "88000+6000 entro 2027-03-05"]);
  });
});

describe("chi non può", () => {
  test("l'operatrice di un'altra agenzia non trova la casa, e non cambia niente", async () => {
    expect(await correggi({ canone: "880" }, { chi: paola })).toEqual({ esito: "non-trovata" });
    expect(await versioni()).toEqual([]);
  });

  test("prima dell'attivazione, o con un dato ancora da inserire, non c'è niente da correggere", async () => {
    await daCapo({ attivaDal: null });
    expect(await correggi({ canone: "880" })).toEqual({ esito: "non-si-corregge" });
    await daCapo({ oneri: null });
    expect(await correggi({ canone: "880" })).toEqual({ esito: "non-si-corregge" });
    expect(await versioni()).toEqual([]);
  });
});

describe("la versione di prima non cambia, nemmeno scrivendo nel database", () => {
  test("la correzione e il mese corretto non si riscrivono e non si cancellano", async () => {
    await correggi({ canone: "880" });
    expect(await rifiutata("update versione_del_canone set canone = 1")).toBe("versione_del_canone_conservata");
    expect(await rifiutata("delete from mese_corretto")).toBe("mese_corretto_conservata");
    expect(await rifiutata("update mese_corretto set versione_id = versione_id")).toBe("mese_corretto_conservata");
    expect(await rifiutata("delete from versione_del_canone")).not.toBe("accettata");
  });

  test("a casa attiva canone, oneri e giorno di partenza non si riscrivono; un dato vuoto si riempie", async () => {
    for (const cambio of ["canone = 88000", "oneri = 0", "giorno_di_scadenza = 10", "canone = null"]) {
      expect(await rifiutata(`update locazione set ${cambio} where id = '${LOCAZIONE}'`)).toBe("canone_di_partenza_conservato");
    }
    expect(await rifiutata(`update locazione set canone = 85000, registrazione = 'TK3L' where id = '${LOCAZIONE}'`)).toBe("accettata");
    await daCapo({ oneri: null });
    expect(await rifiutata(`update locazione set oneri = 6000 where id = '${LOCAZIONE}'`)).toBe("accettata");
    // Prima dell'attivazione la locazione si scrive e si riscrive, come sempre.
    await daCapo({ attivaDal: null });
    expect(await rifiutata(`update locazione set canone = 88000 where id = '${LOCAZIONE}'`)).toBe("accettata");
  });

  test("una correzione vale solo per i mesi della sua locazione", async () => {
    await correggi({ canone: "880" });
    await notte("2027-03-01");
    expect(
      await rifiutata(`insert into mese_corretto (canone_del_mese_id, versione_id) select k.id, v.id from canone_del_mese k, versione_del_canone v where k.locazione_id <> v.locazione_id limit 1`),
    ).toBe("mese_corretto_valido");
  });
});
