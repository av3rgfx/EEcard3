import { randomUUID } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { FILE_FINTI } from "../prova/file-finti";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, CARTELLA_MIGRAZIONI, type Database } from "../src/db.server";
import { bonificoDaRegistrare, registraIlBonifico, type EsitoDelBonifico } from "../src/lavoro/bonifico.server";
import { ilRiepilogo } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { intestazione, nomeDi, preparaIFile, ricevutaDelCanone } from "../src/lavoro/ricevuta.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto, viaDeiTigliDiPrima } from "./aiuto";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa as creaCasaIn, incassaIn, locazioneN, personaN, societaN, type Casa } from "./incassi";

// Il bonifico sul conto di ƎE (pezzo 7, sessione 7b; docs/storie-di-prova.md, «Pezzo 7», storia 3; ticket
// .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md, proposte 1 e 3, scelte A–D e M). Solo dati inventati: Via del
// Pratello 1, di Marta, con Chiara Monti dal 1° febbraio 2027, 850 € più 60 € di oneri entro il giorno 5, bonifico sul conto di ƎE,
// niente parziali; e, dove servono, altre case.

const ADESSO = new Date("2027-03-05T09:10:00Z"); // le 10:10 di venerdì 5 marzo 2027, a Roma
const OGGI = "2027-03-05";
const IERI = "2027-03-04";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";
const APRILE = "2027-04-01";
const DOVUTO = 91000;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let elena: Operatore;
let paola: Operatore;

const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint ?? errore.message;
};
const notte = (oggi: string, db: Pick<Database, "transaction"> = prova.db) => db.transaction((tx) => canoniDelMese.fai(tx, oggi));
async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { dovePaga: "bonifico-ee", ...c });

type Modulo = { casa?: number; chi?: number; modulo?: string; locazione?: string | null; societa?: string | null; mesi?: [string, number][]; importo?: string; arrivato?: string; visti?: string[]; da?: Operatore; adesso?: Date };
const registra = ({ casa = 1, chi = casa, modulo = randomUUID(), locazione = null, societa = null, mesi = [[MARZO, DOVUTO]], importo = "910,00", arrivato = IERI, visti = [], da = sara, adesso = ADESSO }: Modulo = {}) =>
  registraIlBonifico(
    prova.db,
    da,
    { personaId: personaN(chi), casaId: casaN(casa), locazioneId: locazione, societaId: societa, modulo },
    { mesi: mesi.map(([mese, visto]) => `${mese}/${String(visto)}`), importo, arrivato, visti },
    adesso,
  );
const pagina = (di: { casa?: number; chi?: number; modulo?: string; locazione?: string | null; societa?: string | null; da?: Operatore; oggi?: string } = {}) =>
  bonificoDaRegistrare(prova.db, di.da ?? sara, { personaId: personaN(di.chi ?? di.casa ?? 1), casaId: casaN(di.casa ?? 1), locazioneId: di.locazione ?? null, societaId: di.societa ?? null, modulo: di.modulo ?? randomUUID() }, di.oggi ?? OGGI);
const daPagare = async (di: Parameters<typeof pagina>[0] = {}) => {
  const letta = await pagina(di);
  return letta && !letta.registrato ? letta.daPagare : null;
};
const incassi = () => righe<{ giorno: string; importo: number; mezzo: string; altri: boolean }>("select giorno::text, importo, mezzo, altri_soldi as altri from incasso order by registrato_il, giorno");
const quanti = async () => (await righe<{ n: number }>("select count(*)::int as n from incasso"))[0]?.n;
const numeri = async () => (await righe<{ n: string }>("select numero || '/' || anno as n from ricevuta order by anno, numero")).map((r) => r.n);
const conti = async (casa = 1) =>
  Object.fromEntries(
    (
      await righe<{ mese: string; dovuto: number; pagato: number }>(
        "select k.mese::text, c.dovuto, c.pagato from canone_del_mese k cross join lateral conto_del_mese(k.id) c where k.locazione_id = $1 order by k.mese",
        [locazioneN(casa)],
      )
    ).map((k) => [k.mese.slice(0, 7), `${String(k.pagato)}/${String(k.dovuto)}`]),
  );
const contanti = (a: { casa?: number; mesi: [string, number][]; importo: string; adesso?: Date }) =>
  registraLIncasso(
    prova.db,
    sara,
    { personaId: personaN(a.casa ?? 1), casaId: casaN(a.casa ?? 1), modulo: randomUUID() },
    { mesi: a.mesi.map(([mese, visto]) => `${mese}/${String(visto)}`), importo: a.importo },
    a.adesso ?? ADESSO,
  );
// Chi scrive nel database senza passare dall'app: un bonifico con la sua parte, la sua ricevuta e due file finti.
const nelDatabase = async (a: { importo?: number; mese?: string; casa?: number; chi?: string; societa?: string; giorno?: string; il?: Date | string; mezzo?: string; fonte?: string; altri?: boolean; intanto?: () => Promise<void> } = {}) => {
  const { importo = DOVUTO, mese = MARZO, casa = 1, giorno = IERI, il = ADESSO, mezzo = "bonifico", fonte = "banco", altri = false } = a;
  const id = randomUUID();
  const c = await prova.pool.connect();
  try {
    await c.query("begin");
    await c.query(
      "insert into incasso (id, locazione_id, agenzia_id, persona_id, societa_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il, altri_soldi) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)",
      [id, locazioneN(casa), ID_AGENZIA, a.societa ? null : (a.chi ?? personaN(casa)), a.societa ?? null, giorno, importo, mezzo, fonte, ID_SARA, il, altri],
    );
    await c.query("insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select $1, id, $3 from canone_del_mese where mese = $2 and locazione_id = $4", [id, mese, importo, locazioneN(casa)]);
    await c.query("insert into ricevuta (incasso_id) values ($1)", [id]);
    await c.query(FILE_FINTI);
    await a.intanto?.();
    await c.query("commit");
    return "accettata";
  } catch (e) {
    await c.query("rollback");
    return vincolo(e);
  } finally {
    c.release();
  }
};
// Chi abitava esce il 31 marzo, e l'affitto finisce.
const finisce = async (casa: number) => {
  await prova.pool.query("update inquilino set al = '2027-03-31' where locazione_id = $1", [locazioneN(casa)]);
  await prova.pool.query("update locazione set al = '2027-03-31' where id = $1", [locazioneN(casa)]);
};
const esiti = (tutti: EsitoDelBonifico[]) => tutti.map((e) => e.esito).sort();
// Davide, in affitto da marzo nella casa 1 con Chiara e, da solo, nella casa 2.
const DAVIDE = 2;
const entra = (casa: number, chi: { persona: string } | { societa: string }, al: string | null = null) =>
  prova.pool.query("insert into inquilino (locazione_id, persona_id, societa_id, agenzia_id, dal, al) values ($1, $2, $3, $4, $5, $6)", [
    ...[locazioneN(casa), "persona" in chi ? chi.persona : null, "societa" in chi ? chi.societa : null],
    ...[ID_AGENZIA, MARZO, al],
  ]);
const conDavide = async (al: string | null = null) => {
  await creaCasa(2, { inquilino: DAVIDE, dal: MARZO });
  await prova.pool.query("update persona set nome = 'Davide', cognome = 'Russo' where id = $1", [personaN(DAVIDE)]);
  await entra(1, { persona: personaN(DAVIDE) }, al);
  await notte(OGGI);
};
const senzaIncassi = () => prova.pool.query("truncate incasso, serie_delle_ricevute cascade");
// Quante richieste aspettano che un'altra finisca.
const fermi = async () => (await righe<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0]?.n;
// Le righe che chiedono «Sono altri soldi»: le rimanda chi ha letto e risposto.
const daGuardare = (e: EsitoDelBonifico) => (e.esito === "altri-soldi" ? e.scritti.map((s) => s.id) : []);

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri'), ('${ID_ELENA}', '${ID_AGENZIA}', 'Elena', 'Riva');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata)
       values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true), ('lavoro', '${ID_ELENA}', 'elena.riva@ee-esempio.it', true);`,
  );
  sara = await operatore(ID_SARA);
  elena = await operatore(ID_ELENA);
  paola = await operatore(ID_PAOLA);
});
// Ogni prova riparte dalla sola Via del Pratello 1, con marzo aperto: l'affitto comincia il 1° marzo.
beforeEach(async () => {
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, arrivo, serie_delle_ricevute, societa cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'`);
  await creaCasa(1, { dal: MARZO });
  await notte(OGGI);
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("il bonifico (storia 3, passi 2 e 3)", () => {
  test("un mese intero: il giorno è quello della banca, la ricevuta è numerata, e quanto mancava resta scritto", async () => {
    const modulo = randomUUID();
    expect(await registra({ modulo })).toEqual({ esito: "registrato" });
    expect(await righe("select id, persona_id as chi, giorno::text, importo, mezzo, fonte, da_lavoro_id as da, registrato_il as il, altri_soldi as altri from incasso")).toEqual([
      { id: modulo, chi: personaN(1), giorno: IERI, importo: DOVUTO, mezzo: "bonifico", fonte: "banco", da: ID_SARA, il: ADESSO, altri: false },
    ]);
    expect(await righe("select importo, mancava from parte_dell_incasso")).toEqual([{ importo: DOVUTO, mancava: DOVUTO }]);
    expect(await numeri()).toEqual(["1/2027"]);
    expect(await conti()).toEqual({ "2027-03": "91000/91000" });
    expect(await righe("select voce, tipo, fonte, incasso_id as incasso from fatto where tipo = 'incasso-registrato'")).toEqual([{ voce: "canone", tipo: "incasso-registrato", fonte: "banco", incasso: modulo }]);
  });

  test("di meno si registra anche se l'incarico non ammette i parziali; in contanti, al banco, no", async () => {
    expect(await registra({ importo: "900,00" })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-03": "90000/91000" });
    await creaCasa(2, { dovePaga: "agenzia", dal: MARZO });
    await notte(OGGI);
    expect(await contanti({ casa: 2, mesi: [[MARZO, DOVUTO]], importo: "900,00" })).toEqual({ esito: "impedito", impedimento: { perche: "acconto", totale: DOVUTO, mesi: [MARZO] } });
    // La stessa casa, che paga in agenzia: il bonifico più basso sì, e dopo il banco vuole tutto il resto.
    expect(await registra({ casa: 2, importo: "900,00" })).toEqual({ esito: "registrato" });
    expect(await contanti({ casa: 2, mesi: [[MARZO, 1000]], importo: "5,00" })).toMatchObject({ esito: "impedito", impedimento: { perche: "acconto" } });
    expect(await contanti({ casa: 2, mesi: [[MARZO, 1000]], importo: "10,00" })).toEqual({ esito: "registrato" });
  });

  test("con il mese che viene: la somma va al più vecchio, poi al successivo, che si apre", async () => {
    expect(await registra({ mesi: [[MARZO, DOVUTO], [APRILE, DOVUTO]], importo: "1.000,00" })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-03": "91000/91000", "2027-04": "9000/91000" });
    expect(await numeri()).toEqual(["1/2027"]);
  });

  test("più di quanto manca si rifiuta, dalla pagina e scrivendo nel database", async () => {
    expect(await registra({ importo: "920,00" })).toEqual({ esito: "impedito", impedimento: { perche: "troppo", totale: DOVUTO, inPiu: 1000 } });
    expect(await nelDatabase({ importo: 92000 })).toBe("parte_dell_incasso_entro_il_dovuto");
    expect(await quanti()).toBe(0);
    expect(await numeri()).toEqual([]);
  });

  test("ciò che manca o non torna si dice: nessun mese, nessuna cifra, nessun giorno", async () => {
    const perche = async (m: Modulo) => {
      const e = await registra(m);
      return e.esito === "impedito" ? e.impedimento.perche : e.esito;
    };
    expect(await perche({ mesi: [] })).toBe("nessun-mese");
    expect(await perche({ importo: "" })).toBe("importo");
    expect(await perche({ importo: "-5" })).toBe("importo");
    expect(await perche({ arrivato: "" })).toBe("giorno-d-arrivo");
    expect(await perche({ arrivato: "2027-02-30" })).toBe("giorno-d-arrivo");
    expect(await perche({ mesi: [["2027-09-01", DOVUTO]] })).toBe("cambiato");
    expect(await quanti()).toBe(0);
  });
});

describe("una volta sola", () => {
  test("lo stesso modulo inviato tre volte insieme, e poi ancora, è un bonifico solo", async () => {
    const modulo = randomUUID();
    expect(esiti(await Promise.all([registra({ modulo }), registra({ modulo }), registra({ modulo })]))).toEqual(["registrato", "registrato", "registrato"]);
    expect(await registra({ modulo, da: elena, importo: "100,00" })).toEqual({ esito: "registrato" });
    expect(await incassi()).toEqual([{ giorno: IERI, importo: DOVUTO, mezzo: "bonifico", altri: false }]);
    expect(await pagina({ modulo })).toMatchObject({ registrato: { mezzo: "bonifico", giorno: IERI, importo: DOVUTO, daConsegnareEntro: "2027-03-14", casaId: casaN(1) } });
  });

  test("Sara ed Elena scrivono insieme lo stesso mese intero: ne resta uno, e chi arriva seconda legge chi, quando e quanto", async () => {
    const tutti = await Promise.all([registra(), registra({ da: elena })]);
    expect(esiti(tutti)).toEqual(["gia-pagato", "registrato"]);
    expect(await quanti()).toBe(1);
    expect(await numeri()).toEqual(["1/2027"]);
    const secondo = tutti.find((e) => e.esito === "gia-pagato");
    expect(secondo).toMatchObject({ mesi: [{ mese: MARZO, importo: DOVUTO, numero: 1, anno: 2027, il: ADESSO.toISOString() }] });
  });

  test("Sara scrive il bonifico mentre al banco lo stesso mese si paga in contanti: ne resta uno", async () => {
    await creaCasa(2, { dovePaga: "agenzia", dal: MARZO });
    await notte(OGGI);
    const [a, b] = await Promise.all([registra({ casa: 2 }), contanti({ casa: 2, mesi: [[MARZO, DOVUTO]], importo: "910,00" })]);
    expect([a.esito, b.esito].sort()).toEqual(["gia-pagato", "registrato"]);
    expect(await conti(2)).toEqual({ "2027-03": "91000/91000" });
  });

  test("una cifra vista diversa da quella di adesso non si registra: si rilegge, e si dice chi ha scritto", async () => {
    await registra({ importo: "400,00" });
    expect(await registra({ da: elena, importo: "400,00" })).toMatchObject({ esito: "cambiato", mesi: [{ mese: MARZO, importo: 40000, chi: "Sara Bianchi" }] });
    expect(await quanti()).toBe(1);
  });
});

describe("«Questi soldi li ho già contati?» (scelta C)", () => {
  const LUNEDI = new Date("2027-03-08T08:00:00Z");

  test("400 € venerdì da Sara e gli stessi 400 € lunedì da Elena: senza «Sono altri soldi» il server li rifiuta", async () => {
    await registra({ importo: "400,00" });
    const elenaCi = { da: elena, adesso: LUNEDI, mesi: [[MARZO, 51000]] as [string, number][], importo: "400,00" };
    const primo = await registra(elenaCi);
    expect(primo).toMatchObject({ esito: "altri-soldi", scritti: [{ come: "bonifico", arrivato: IERI, scritto: OGGI, importo: 40000, mesi: [MARZO], da: "Sara Bianchi", ricevuta: { numero: 1, anno: 2027 } }] });
    // Una risposta a righe che non sono quelle non vale.
    expect((await registra({ ...elenaCi, visti: [randomUUID()] })).esito).toBe("altri-soldi");
    expect(await quanti()).toBe(1);
    // Se sono davvero altri, lo dice e si registrano. La risposta resta scritta.
    expect(await registra({ ...elenaCi, visti: daGuardare(primo) })).toEqual({ esito: "registrato" });
    expect((await incassi()).map((i) => i.altri)).toEqual([false, true]);
    expect(await conti()).toEqual({ "2027-03": "80000/91000" });
  });

  test("gli stessi soldi riletti a fine mese, 25 giorni dopo: si contano i giorni fra gli arrivi, non da oggi", async () => {
    await registra({ mesi: [[MARZO, DOVUTO]] });
    const FINE_MESE = new Date("2027-03-29T08:00:00Z");
    // Marzo è pagato, e la stessa cifra starebbe giusta su aprile.
    const suAprile = await registra({ da: elena, adesso: FINE_MESE, mesi: [[APRILE, DOVUTO]] });
    expect(suAprile).toMatchObject({ esito: "altri-soldi", scritti: [{ importo: DOVUTO, mesi: [MARZO] }] });
    expect(await conti()).toEqual({ "2027-03": "91000/91000" });
  });

  test("venti giorni fra un arrivo e l'altro non chiedono niente, diciannove sì", async () => {
    await registra();
    const poi = { da: elena, adesso: new Date("2027-04-02T08:00:00Z"), mesi: [[APRILE, DOVUTO]] as [string, number][] };
    expect((await registra({ ...poi, arrivato: "2027-03-23" })).esito).toBe("altri-soldi");
    expect((await registra({ ...poi, arrivato: "2027-03-24" })).esito).toBe("registrato");
    // Vale anche all'indietro: un bonifico arrivato prima di quello già scritto.
    await creaCasa(2, { dal: FEBBRAIO });
    await notte(OGGI);
    await registra({ casa: 2, mesi: [[FEBBRAIO, DOVUTO]], arrivato: IERI });
    // Scritti lo stesso giorno con la stessa cifra si chiede sempre (sessione 7e): qui la cifra è un'altra.
    expect((await registra({ casa: 2, arrivato: "2027-02-12" })).esito).toBe("altri-soldi");
    expect((await registra({ casa: 2, importo: "900,00", arrivato: "2027-02-13" })).esito).toBe("altri-soldi");
    expect((await registra({ casa: 2, importo: "900,00", arrivato: "2027-02-12" })).esito).toBe("registrato");
  });

  // Sessione 7e: chi scrive il giorno di oggi al posto di quello della banca sposta l'arrivo, non il giorno in cui scrive.
  test("con la stessa cifra contano anche i giorni in cui sono stati scritti: il giorno di oggi al posto di quello della banca, nei due versi", async () => {
    const aprile = [[APRILE, DOVUTO]] as [string, number][];
    // Sara scrive il 5 marzo il bonifico del 4; il 29 Elena riscrive gli stessi soldi su aprile, con il giorno di oggi.
    await registra();
    const elenaIl29 = { da: elena, mesi: aprile, arrivato: "2027-03-29", adesso: new Date("2027-03-29T08:00:00Z") };
    const chiesto = await registra(elenaIl29);
    expect(chiesto).toMatchObject({ esito: "altri-soldi", scritti: [{ importo: DOVUTO, mesi: [MARZO], arrivato: IERI, scritto: OGGI }] });
    expect(await quanti()).toBe(1);
    // Luca paga davvero aprile in anticipo: si risponde, e si registra.
    expect(await registra({ ...elenaIl29, visti: daGuardare(chiesto) })).toEqual({ esito: "registrato" });
    // Il contrario: Sara li scrive il 26 marzo con il giorno di oggi, ed Elena il 2 aprile con quello della banca.
    await senzaIncassi();
    await registra({ arrivato: "2027-03-26", adesso: new Date("2027-03-26T08:00:00Z") });
    expect((await registra({ da: elena, mesi: aprile, adesso: new Date("2027-04-02T08:00:00Z") })).esito).toBe("altri-soldi");
    expect(await quanti()).toBe(1);
  });

  test("con una cifra diversa contano solo gli arrivi; e l'affitto di ogni mese, scritto quando arriva, non chiede niente", async () => {
    await registra({ importo: "910,00" });
    const poi = { da: elena, mesi: [[APRILE, DOVUTO]] as [string, number][] };
    expect((await registra({ ...poi, importo: "500,00", arrivato: "2027-03-29", adesso: new Date("2027-03-29T08:00:00Z") })).esito).toBe("registrato");
    await senzaIncassi();
    await registra();
    // Il 2 aprile sono 28 giorni dopo, e un altro mese: è l'affitto di aprile.
    expect((await registra({ ...poi, arrivato: "2027-04-02", adesso: new Date("2027-04-02T08:00:00Z") })).esito).toBe("registrato");
  });

  test("quel mese ha già dei soldi: si chiede qualunque sia il giorno e chiunque li abbia avuti", async () => {
    await creaCasa(2, { dal: FEBBRAIO, dovePaga: "agenzia", parziali: true });
    await notte(OGGI);
    await incassaIn(prova.pool, 2, { giorno: "2027-02-03", parti: [[FEBBRAIO, 50000]] });
    expect(await registra({ casa: 2, mesi: [[FEBBRAIO, 41000]], importo: "410,00" })).toMatchObject({ esito: "altri-soldi", scritti: [{ come: "contanti", arrivato: "2027-02-03", importo: 50000 }] });
    expect((await registra({ casa: 2, mesi: [[MARZO, DOVUTO]] })).esito).toBe("registrato");
  });

  test("i soldi confermati da chi possiede non hanno il giorno di arrivo: contano i giorni in cui sono stati scritti", async () => {
    await creaCasa(2, { dal: FEBBRAIO, dovePaga: "bonifico-proprietario" });
    await notte(OGGI);
    await arrivaIn(prova.pool, 2, { parti: [[FEBBRAIO, DOVUTO]], il: "2027-02-20T09:00:00Z" });
    await cambiaDovePaga(prova.pool, 2, "bonifico-ee", "2027-02-25");
    // Marzo non ha ancora niente, ma quei soldi sono stati scritti 13 giorni fa.
    expect(await registra({ casa: 2 })).toMatchObject({ esito: "altri-soldi", scritti: [{ come: "a-chi-possiede", arrivato: null, scritto: "2027-02-20", chi: "Marta Ferri", da: null, ricevuta: null }] });
    expect((await registra({ casa: 2, adesso: new Date("2027-03-12T09:00:00Z") })).esito).toBe("registrato");
  });

  test("un bonifico diviso da Sara su due case, e lunedì scritto intero da Elena su una: si dice che c'è già, prima di «è di più»", async () => {
    await creaCasa(2, { inquilino: 1, dal: MARZO });
    await notte(OGGI);
    expect(await registra()).toEqual({ esito: "registrato" });
    // La seconda metà dello stesso bonifico è già una domanda: Sara risponde che sono altri soldi.
    const seconda = await registra({ casa: 2, chi: 1 });
    expect(seconda).toMatchObject({ esito: "altri-soldi", scritti: [{ altraCasa: { via: "Via del Pratello", civico: "1" } }] });
    expect(await registra({ casa: 2, chi: 1, visti: daGuardare(seconda) })).toEqual({ esito: "registrato" });
    const intero = await registra({ da: elena, adesso: LUNEDI, mesi: [[APRILE, DOVUTO]], importo: "1.820,00" });
    expect(intero).toMatchObject({ esito: "altri-soldi" });
    expect(daGuardare(intero)).toHaveLength(2);
    expect(await registra({ da: elena, adesso: LUNEDI, mesi: [[APRILE, DOVUTO]], importo: "1.820,00", visti: daGuardare(intero) })).toEqual({ esito: "impedito", impedimento: { perche: "troppo", totale: DOVUTO, inPiu: DOVUTO } });
    expect(await quanti()).toBe(2);
  });

  test("lo stesso mese di un'altra casa sua, tre settimane dopo, non chiede niente: conta solo il mese di questo affitto", async () => {
    await creaCasa(2, { inquilino: 1, dal: MARZO });
    await notte(OGGI);
    await registra();
    const DOPO = new Date("2027-03-26T09:10:00Z");
    expect(await registra({ casa: 2, chi: 1, arrivato: "2027-03-25", adesso: DOPO })).toEqual({ esito: "registrato" });
  });

  test("i contanti di un'altra casa e i bonifici di un'altra persona, lì, non c'entrano", async () => {
    await creaCasa(2, { inquilino: 1, dal: MARZO, dovePaga: "agenzia" });
    await creaCasa(3, { dal: MARZO });
    await notte(OGGI);
    await incassaIn(prova.pool, 2, { giorno: IERI, chi: 1, parti: [[MARZO, DOVUTO]] });
    await registra({ casa: 3 });
    expect(await registra()).toEqual({ esito: "registrato" });
  });

  test("due «Sono altri soldi» insieme sullo stesso mese: la seconda vede quelli della prima e deve guardarli", async () => {
    await registra({ importo: "300,00" });
    const prima = await registra({ mesi: [[MARZO, 61000]], importo: "300,00" });
    const visti = daGuardare(prima);
    const tutti = await Promise.all([registra({ mesi: [[MARZO, 61000]], importo: "300,00", visti }), registra({ da: elena, mesi: [[MARZO, 61000]], importo: "300,00", visti })]);
    expect(esiti(tutti)).toEqual(["cambiato", "registrato"]);
    expect(await conti()).toEqual({ "2027-03": "60000/91000" });
  });

  test("lo stesso bonifico scritto nello stesso istante su due case di chi paga: la seconda aspetta la prima, e legge che c'è già", async () => {
    await creaCasa(2, { inquilino: 1, dal: MARZO });
    await notte(OGGI);
    const tutti = await Promise.all([registra(), registra({ casa: 2, chi: 1, da: elena })]);
    expect(esiti(tutti)).toEqual(["altri-soldi", "registrato"]);
    expect(await quanti()).toBe(1);
  });

  // Chiara abita la casa 1 e rappresenta la società che affitta la 2: sull'estratto conto i due bonifici si confondono.
  test("la persona e la società che rappresenta: il bonifico di una si vede e si chiede anche per l'altra, nei due versi", async () => {
    await creaCasa(2, { inquilino: 1, societa: true, dal: MARZO });
    await notte(OGGI);
    await registra();
    expect((await daPagare({ casa: 2, chi: 1 }))?.scritti).toMatchObject([{ chi: "Chiara Monti", altraCasa: { civico: "1" } }]);
    expect(await registra({ casa: 2, chi: 1, da: elena })).toMatchObject({ esito: "altri-soldi", scritti: [{ chi: "Chiara Monti" }] });
    const visti = daGuardare(await registra({ casa: 2, chi: 1, da: elena }));
    expect(await registra({ casa: 2, chi: 1, da: elena, visti })).toEqual({ esito: "registrato" });
    await creaCasa(3, { inquilino: 1, dal: MARZO });
    await notte(OGGI);
    expect((await daPagare({ casa: 3, chi: 1 }))?.scritti.map((s) => s.chi).sort()).toEqual(["Chiara Monti", "Studio Verdi S.a.s."]);
  });

  test("due società della stessa persona: si chiede; di una che non rappresenta più, no", async () => {
    await creaCasa(2, { inquilino: 1, societa: true, dal: MARZO });
    await creaCasa(3, { societa: true, partitaIva: "09876545014", dal: MARZO });
    // La terza casa è di una società che Chiara rappresenta da gennaio.
    await prova.pool.query("update rappresentante set al = '2026-12-31' where societa_id = $1", [societaN(3)]);
    await prova.pool.query("insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, '2027-01-01', 'visura-camerale', '2027-01-01')", [societaN(3), personaN(1), ID_AGENZIA]);
    await notte(OGGI);
    await registra({ casa: 2, chi: 1 });
    expect(await registra({ casa: 3, chi: 1 })).toMatchObject({ esito: "altri-soldi" });
    await prova.pool.query("update rappresentante set al = '2027-03-04' where societa_id = $1", [societaN(1)]);
    expect(await registra({ casa: 3, chi: 1 })).toEqual({ esito: "registrato" });
  });

  test("lo stesso bonifico scritto nello stesso istante per la persona e per la sua società: ne resta uno, cinque volte su cinque", async () => {
    await creaCasa(2, { inquilino: 1, societa: true, dal: MARZO });
    await notte(OGGI);
    for (let n = 0; n < 5; n++) {
      await prova.pool.query("truncate incasso, serie_delle_ricevute cascade");
      const tutti = await Promise.all([registra(), registra({ casa: 2, chi: 1, da: elena })]);
      expect(esiti(tutti)).toEqual(["altri-soldi", "registrato"]);
      expect(await quanti()).toBe(1);
    }
  });

  // Se oggi la società cambia rappresentante, i suoi due bonifici non passano più dalla stessa persona: si aspettano sulla società.
  test("un altro bonifico della società non ancora finito, non di Chiara: il suo lo aspetta, e poi chiede", async () => {
    await creaCasa(2, { inquilino: 1, societa: true, dal: MARZO });
    await creaCasa(3, { dal: MARZO });
    await prova.pool.query("insert into inquilino (locazione_id, societa_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(3), societaN(1), ID_AGENZIA, MARZO]);
    await notte(OGGI);
    let suo: Promise<EsitoDelBonifico> | undefined;
    const intanto = async () => {
      suo = registra({ casa: 3, chi: 1, societa: societaN(1) });
      await expect.poll(fermi, { timeout: 5_000 }).toBe(1);
    };
    expect(await nelDatabase({ casa: 2, societa: societaN(1), intanto })).toBe("accettata");
    expect(await suo).toMatchObject({ esito: "altri-soldi" });
  });

  // Un bonifico di 910 € scritto sulla casa 1 a nome di Chiara, e poi sulla casa 2 a nome di Davide, che abita anche con lei.
  test("un coinquilino con un'altra casa: lo stesso bonifico si vede e si chiede anche se è scritto a nome dell'altro, nei due versi", async () => {
    await conDavide();
    expect(await registra()).toEqual({ esito: "registrato" });
    expect((await daPagare({ casa: 2 }))?.scritti).toMatchObject([{ chi: "Chiara Monti", altraCasa: { civico: "1" }, stessoAffitto: false }]);
    expect(await registra({ casa: 2, da: elena })).toMatchObject({ esito: "altri-soldi", scritti: [{ come: "bonifico", chi: "Chiara Monti", importo: DOVUTO }] });
    await senzaIncassi();
    expect(await registra({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(await registra({ da: elena })).toMatchObject({ esito: "altri-soldi", scritti: [{ chi: "Davide Russo", altraCasa: { civico: "2" } }] });
    // Se sono davvero altri, si registra: la riga è una sola, anche se Davide sta in tutte e due le case.
    const visti = daGuardare(await registra({ da: elena }));
    expect(visti).toHaveLength(1);
    expect(await registra({ da: elena, visti })).toEqual({ esito: "registrato" });
  });

  test("lo stesso bonifico scritto nello stesso istante per i due coinquilini, su due case: ne resta uno, cinque volte su cinque", async () => {
    await conDavide();
    for (let n = 0; n < 5; n++) {
      await senzaIncassi();
      const tutti = await Promise.all([registra(), registra({ casa: 2, da: elena })]);
      expect(esiti(tutti)).toEqual(["altri-soldi", "registrato"]);
      expect(await quanti()).toBe(1);
    }
  });

  // La casa 3 è affittata dalla società che Davide rappresenta; nella 4 la sua società divide l'affitto con un'altra persona.
  test("la società di un coinquilino, e chi rappresenta la società con cui si divide la casa: si chiede, nei due versi", async () => {
    await conDavide();
    await creaCasa(3, { inquilino: DAVIDE, societa: true, dal: MARZO });
    await creaCasa(4, { dal: MARZO });
    await entra(4, { societa: societaN(DAVIDE) });
    await notte(OGGI);
    for (const [una, altra] of [
      [{ casa: 1 }, { casa: 3, chi: DAVIDE }],
      [{ casa: 4 }, { casa: 2 }],
    ] as const) {
      for (const [prima, poi] of [[una, altra], [altra, una]] as const) {
        await senzaIncassi();
        expect(await registra(prima)).toEqual({ esito: "registrato" });
        expect((await registra({ ...poi, da: elena })).esito).toBe("altri-soldi");
      }
      await senzaIncassi();
      expect(esiti(await Promise.all([registra(una), registra({ ...altra, da: elena })]))).toEqual(["altri-soldi", "registrato"]);
    }
  });

  test("il coinquilino uscito: i bonifici arrivati da venti giorni dopo la sua uscita non si confondono più, quelli di prima sì, nei due versi", async () => {
    await conDavide("2027-03-10");
    const poi = { mesi: [[APRILE, DOVUTO]] as [string, number][], adesso: new Date("2027-04-02T08:00:00Z") };
    for (const [arrivato, esito] of [["2027-03-29", "altri-soldi"], ["2027-03-30", "registrato"]] as const) {
      for (const [prima, seconda] of [[1, 2], [2, 1]] as const) {
        await senzaIncassi();
        expect((await registra({ casa: prima, ...poi, arrivato })).esito).toBe("registrato");
        expect((await registra({ casa: seconda, ...poi, arrivato, da: elena })).esito).toBe(esito);
      }
    }
    // I suoi contano sempre: un arretrato della casa da cui è uscito, e la casa nuova.
    const lArretrato = { casa: 1, chi: DAVIDE, ...poi, mesi: [[MARZO, DOVUTO]] as [string, number][], arrivato: "2027-04-01" };
    const laNuova = { casa: 2, ...poi, arrivato: "2027-04-01" };
    for (const [prima, seconda] of [[lArretrato, laNuova], [laNuova, lArretrato]] as const) {
      await senzaIncassi();
      expect((await registra(prima)).esito).toBe("registrato");
      expect((await registra({ ...seconda, da: elena })).esito).toBe("altri-soldi");
    }
  });

  test("la società uscita da più di venti giorni: conta l'arretrato che paga lei, non i bonifici di chi è rimasto, nei due versi", async () => {
    await conDavide();
    await creaCasa(3, { inquilino: DAVIDE, societa: true, dal: MARZO });
    await creaCasa(4, { dal: MARZO });
    await entra(4, { societa: societaN(DAVIDE) }, "2027-03-10");
    await notte(OGGI);
    const poi = { arrivato: "2027-04-09", adesso: new Date("2027-04-10T08:00:00Z") };
    const lArretrato = { casa: 4, chi: DAVIDE, societa: societaN(DAVIDE), ...poi };
    const laSua = { casa: 2, mesi: [[APRILE, DOVUTO]] as [string, number][], ...poi };
    const diChiResta = { casa: 4, mesi: [[APRILE, DOVUTO]] as [string, number][], ...poi };
    const laCasaDellaSocieta = { casa: 3, chi: DAVIDE, mesi: [[APRILE, DOVUTO]] as [string, number][], ...poi };
    for (const [una, altra, esito] of [
      [lArretrato, laSua, "altri-soldi"],
      [diChiResta, laCasaDellaSocieta, "registrato"],
    ] as const) {
      for (const [prima, seconda] of [[una, altra], [altra, una]] as const) {
        await senzaIncassi();
        expect((await registra(prima)).esito).toBe("registrato");
        expect((await registra({ ...seconda, da: elena })).esito).toBe(esito);
      }
    }
  });

  // Lo Studio divide la casa 1 con Chiara e la casa 2 con Davide; da ieri nessuno lo rappresenta.
  test("una società inquilina in tutte e due le case, che oggi nessuno rappresenta: si chiede lo stesso", async () => {
    await creaCasa(2, { inquilino: DAVIDE, dal: MARZO });
    await creaCasa(5, { inquilino: 5, societa: true, dal: MARZO });
    for (const casa of [1, 2]) await entra(casa, { societa: societaN(5) });
    await notte(OGGI);
    expect(await registra({ casa: 5, chi: 5 })).toEqual({ esito: "registrato" });
    await prova.pool.query("update rappresentante set al = $2 where societa_id = $1", [societaN(5), IERI]);
    expect(await registra({ da: elena })).toMatchObject({ esito: "altri-soldi", scritti: [{ chi: "Studio Verdi S.a.s.", altraCasa: { civico: "5" } }] });
    for (const [prima, seconda] of [[1, 2], [2, 1]] as const) {
      await senzaIncassi();
      expect((await registra({ casa: prima })).esito).toBe("registrato");
      expect((await registra({ casa: seconda, da: elena })).esito).toBe("altri-soldi");
    }
    await senzaIncassi();
    expect(esiti(await Promise.all([registra(), registra({ casa: 2, da: elena })]))).toEqual(["altri-soldi", "registrato"]);
  });

  // Nella casa 4 un affitto fino al 31 marzo, di Elisa, e uno nuovo che comincia dopo, con chi si dice.
  const ELISA = 4;
  const KARIM = 9;
  const affittoNuovo = async (dal: string | null, ...chi: ({ persona: string } | { societa: string })[]) => {
    await finisce(4);
    await prova.pool.query("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, $4, 85000, 6000, 5)", [locazioneN(94), casaN(4), ID_AGENZIA, dal]);
    for (const c of chi)
      await prova.pool.query("insert into inquilino (locazione_id, persona_id, societa_id, agenzia_id, dal) values ($1, $2, $3, $4, $5)", [locazioneN(94), "persona" in c ? c.persona : null, "societa" in c ? c.societa : null, ID_AGENZIA, dal]);
  };
  const IL_25_APRILE = { arrivato: "2027-04-25", adesso: new Date("2027-04-26T08:00:00Z") };
  // Marzo in ritardo, sull'affitto vecchio della casa 4, a nome di Elisa.
  const marzoDiElisa = { casa: 4, chi: ELISA, locazione: locazioneN(4), ...IL_25_APRILE };

  test.each([
    ["persona", "persona"],
    ["societa", "societa"],
    ["persona", "societa"],
    ["societa", "persona"],
  ] as const)("l'affitto rifatto nella stessa casa, prima a nome della %s e poi della %s: Davide non è uscito, e si chiede nei due versi", async (prima, dopo) => {
    const lui = { persona: { persona: personaN(DAVIDE) }, societa: { societa: societaN(DAVIDE) } };
    await conDavide();
    await creaCasa(3, { inquilino: DAVIDE, societa: true, dal: MARZO });
    await creaCasa(4, { dal: MARZO });
    await entra(4, lui[prima]);
    await notte(OGGI);
    await affittoNuovo(APRILE, { persona: personaN(ELISA) }, lui[dopo]);
    await notte("2027-04-26");
    const laSua = { casa: 2, mesi: [[APRILE, DOVUTO]] as [string, number][], ...IL_25_APRILE };
    for (const [una, altra] of [[marzoDiElisa, laSua], [laSua, marzoDiElisa]] as const) {
      await senzaIncassi();
      expect((await registra(una)).esito).toBe("registrato");
      expect((await registra({ ...altra, da: elena })).esito).toBe("altri-soldi");
    }
    await senzaIncassi();
    expect(esiti(await Promise.all([registra(marzoDiElisa), registra({ ...laSua, da: elena })]))).toEqual(["altri-soldi", "registrato"]);
  });

  // Karim, o la sua società, entra con Elisa nell'affitto nuovo, e ha anche la casa 9.
  const aprileDiKarim = { casa: 9, mesi: [[APRILE, DOVUTO]] as [string, number][], ...IL_25_APRILE };
  test.each([
    ["persona", "persona"],
    ["persona", "societa"],
    ["societa", "societa"],
    ["societa", "persona"],
  ] as const)("chi abita adesso in quella casa (%s, e %s nella casa sua) conta anche per un arretrato dell'affitto di prima; i soldi di prima che entrasse no", async (qui, la) => {
    await creaCasa(4, { dal: MARZO });
    await creaCasa(9, { dal: MARZO, societa: la === "societa" });
    if (la !== qui) await creaCasa(8, { inquilino: KARIM, dal: MARZO, societa: qui === "societa" });
    await notte(OGGI);
    await affittoNuovo(APRILE, { persona: personaN(ELISA) }, qui === "persona" ? { persona: personaN(KARIM) } : { societa: societaN(KARIM) });
    await notte("2027-04-26");
    for (const [una, altra] of [[marzoDiElisa, aprileDiKarim], [aprileDiKarim, marzoDiElisa]] as const) {
      await senzaIncassi();
      expect((await registra(una)).esito).toBe("registrato");
      expect((await registra({ ...altra, da: elena })).esito).toBe("altri-soldi");
    }
    for (let n = 0; n < 5; n++) {
      await senzaIncassi();
      expect(esiti(await Promise.all([registra(marzoDiElisa), registra({ ...aprileDiKarim, da: elena })]))).toEqual(["altri-soldi", "registrato"]);
    }
    // Karim entra il 1° aprile: un bonifico del 12 marzo non c'entra con lui, uno del 13 può essere il suo primo mese.
    for (const [arrivato, quante] of [["2027-03-12", 0], ["2027-03-13", 1]] as const) {
      for (const [una, altra] of [[marzoDiElisa, { casa: 9 }], [{ casa: 9 }, marzoDiElisa]] as const) {
        await senzaIncassi();
        expect((await registra({ ...una, mesi: [[MARZO, DOVUTO]], arrivato, adesso: IL_25_APRILE.adesso })).esito).toBe("registrato");
        expect((await daPagare({ ...altra, oggi: "2027-04-26" }))?.scritti).toHaveLength(quante);
      }
    }
  });

  // Elisa esce, e nell'affitto nuovo resta solo chi era in affitto con lei: con Karim, che ha anche la casa 9.
  test.each([
    ["Davide, e adesso la sua società", { persona: personaN(DAVIDE) }],
    ["una società che oggi nessuno rappresenta", { societa: societaN(DAVIDE) }],
  ] as const)("due affitti della stessa casa con in comune %s: l'arretrato di prima si confonde con i soldi di chi abita lì adesso", async (_, prima) => {
    await creaCasa(3, { inquilino: DAVIDE, societa: true, dal: MARZO });
    await creaCasa(4, { dal: MARZO });
    await creaCasa(9, { dal: MARZO });
    await entra(4, prima);
    await notte(OGGI);
    await affittoNuovo(APRILE, { societa: societaN(DAVIDE) }, { persona: personaN(KARIM) });
    if ("societa" in prima) await prova.pool.query("update rappresentante set al = $2 where societa_id = $1", [societaN(DAVIDE), IERI]);
    await notte("2027-04-26");
    for (const [una, altra] of [[marzoDiElisa, aprileDiKarim], [aprileDiKarim, marzoDiElisa]] as const) {
      await senzaIncassi();
      expect((await registra(una)).esito).toBe("registrato");
      expect((await registra({ ...altra, da: elena })).esito).toBe("altri-soldi");
    }
  });

  // Elisa lascia la casa 4 e resta nella 10; Karim entra nella 4 e tiene la 9. Non hanno mai abitato insieme.
  test("chi esce e chi entra dopo nella stessa casa, senza nessuno in comune: nessuna domanda e nessun nome di altri, nei due versi", async () => {
    await creaCasa(4, { dal: MARZO });
    await creaCasa(10, { inquilino: ELISA, dal: MARZO });
    await creaCasa(9, { dal: MARZO });
    await notte(OGGI);
    await affittoNuovo(APRILE, { persona: personaN(KARIM) });
    await notte("2027-04-26");
    const diAprile = [[APRILE, DOVUTO]] as [string, number][];
    const { adesso } = IL_25_APRILE;
    const coppie = [
      // I canoni di aprile di tutti e due, a un giorno di distanza: lei per la casa 10, lui per la 4.
      [{ casa: 10, chi: ELISA, mesi: diAprile, arrivato: "2027-04-05", adesso }, { casa: 4, chi: KARIM, locazione: locazioneN(94), mesi: diAprile, arrivato: "2027-04-06", adesso }],
      // Gli ultimi di marzo: lei per la casa 4, lui per la 9.
      [{ casa: 4, chi: ELISA, locazione: locazioneN(4), arrivato: "2027-03-15", adesso }, { casa: 9, arrivato: "2027-03-16", adesso }],
      // L'arretrato di lei per la casa 4, quando lui ci abita già.
      [marzoDiElisa, aprileDiKarim],
    ] as const;
    for (const [lei, lui] of coppie) {
      for (const [una, altra] of [[lei, lui], [lui, lei]] as const) {
        await senzaIncassi();
        expect((await registra(una)).esito).toBe("registrato");
        expect((await daPagare({ casa: altra.casa, chi: "chi" in altra ? altra.chi : altra.casa, locazione: "locazione" in altra ? altra.locazione : null, oggi: "2027-04-26" }))?.scritti).toEqual([]);
        expect((await registra({ ...altra, da: elena })).esito).toBe("registrato");
      }
    }
  });

  test("Karim entrerà con Elisa, ma il giorno non è ancora scritto: per i soldi dell'affitto di adesso non conta, nei due versi", async () => {
    await creaCasa(4, { dal: MARZO });
    await creaCasa(9, { dal: MARZO });
    await notte(OGGI);
    await affittoNuovo(null, { persona: personaN(ELISA) }, { persona: personaN(KARIM) });
    const marzo = { casa: 4, chi: ELISA, locazione: locazioneN(4) };
    for (const [una, altra] of [[marzo, { casa: 9 }], [{ casa: 9 }, marzo]] as const) {
      await senzaIncassi();
      expect((await registra(una)).esito).toBe("registrato");
      expect((await registra({ ...altra, da: elena })).esito).toBe("registrato");
    }
  });

  // L'affitto è rifatto e comincia il 1° aprile, ma di Karim il giorno d'ingresso è ancora vuoto: vale la decorrenza dell'affitto (7e).
  test("Karim entra con Elisa nell'affitto rifatto, che è già cominciato, e il suo giorno d'ingresso è ancora vuoto: si chiede, nei due versi", async () => {
    await creaCasa(4, { dal: MARZO });
    await creaCasa(9, { dal: MARZO });
    await notte(OGGI);
    await affittoNuovo(APRILE, { persona: personaN(ELISA) }, { persona: personaN(KARIM) });
    await prova.pool.query("update inquilino set dal = null where locazione_id = $1 and persona_id = $2", [locazioneN(94), personaN(KARIM)]);
    await notte("2027-04-26");
    for (const [una, altra] of [[marzoDiElisa, aprileDiKarim], [aprileDiKarim, marzoDiElisa]] as const) {
      await senzaIncassi();
      expect((await registra(una)).esito).toBe("registrato");
      expect((await registra({ ...altra, da: elena })).esito).toBe("altri-soldi");
    }
    // Un bonifico di molto prima dell'affitto nuovo non c'entra con lui.
    for (const [una, altra] of [[marzoDiElisa, { casa: 9 }], [{ casa: 9 }, marzoDiElisa]] as const) {
      await senzaIncassi();
      expect((await registra({ ...una, mesi: [[MARZO, DOVUTO]], arrivato: "2027-03-12", adesso: IL_25_APRILE.adesso })).esito).toBe("registrato");
      expect((await daPagare({ ...altra, oggi: "2027-04-26" }))?.scritti).toHaveLength(0);
    }
  });

  test("Davide divide l'affitto con Chiara, e il suo giorno d'ingresso è ancora vuoto: i soldi dello stesso affitto si chiedono, nei due versi", async () => {
    await conDavide();
    await prova.pool.query("update inquilino set dal = null where locazione_id = $1 and persona_id = $2", [locazioneN(1), personaN(DAVIDE)]);
    for (const [una, altra] of [[{}, { casa: 2 }], [{ casa: 2 }, {}]] as const) {
      await senzaIncassi();
      expect((await registra(una)).esito).toBe("registrato");
      expect((await registra({ ...altra, da: elena })).esito).toBe("altri-soldi");
    }
  });

  // Davide rappresentava lo Studio, che era in affitto con Elisa nella casa 4: dal 6 marzo non più. Nell'affitto nuovo c'è lui, con Karim.
  test("due affitti con in comune solo chi rappresentava una società e oggi non più: non hanno nessuno in comune, e non si chiede", async () => {
    await creaCasa(3, { inquilino: DAVIDE, societa: true, dal: MARZO });
    await creaCasa(4, { dal: MARZO });
    await creaCasa(9, { dal: MARZO });
    await entra(4, { societa: societaN(DAVIDE) });
    await notte(OGGI);
    await affittoNuovo(APRILE, { persona: personaN(DAVIDE) }, { persona: personaN(KARIM) });
    await notte("2027-04-26");
    for (const [al, esito] of [[null, "altri-soldi"], [OGGI, "registrato"]] as const) {
      if (al) await prova.pool.query("update rappresentante set al = $2 where societa_id = $1", [societaN(DAVIDE), al]);
      for (const [una, altra] of [[marzoDiElisa, aprileDiKarim], [aprileDiKarim, marzoDiElisa]] as const) {
        await senzaIncassi();
        expect((await registra(una)).esito).toBe("registrato");
        expect((await registra({ ...altra, da: elena })).esito).toBe(esito);
      }
    }
  });

  // Il primo mese si paga spesso alla firma: Elisa paga giugno a marzo, per la casa dove entrerà con Davide.
  test("chi deve ancora entrare conta già: il primo mese pagato in anticipo e la casa dove abita adesso, nei due versi", async () => {
    await conDavide();
    await creaCasa(4, { dal: "2027-06-01" });
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-06-01')", [locazioneN(4), personaN(DAVIDE), ID_AGENZIA]);
    const inAnticipo = { casa: 4, mesi: [["2027-06-01", DOVUTO]] as [string, number][] };
    for (const [prima, seconda] of [[inAnticipo, { casa: 2 }], [{ casa: 2 }, inAnticipo]] as const) {
      await senzaIncassi();
      expect((await registra(prima)).esito).toBe("registrato");
      expect((await registra({ ...seconda, da: elena })).esito).toBe("altri-soldi");
    }
  });

  // Lo Studio divide la casa 1 con Chiara. A ogni giro passa a una persona nuova, che ha una casa sua, mentre Sara ed Elena registrano.
  test("il rappresentante cambia mentre due operatrici registrano: chi arriva dopo legge che c'è già, cinque volte su cinque", async () => {
    await creaCasa(5, { inquilino: 5, societa: true, dal: MARZO });
    await entra(1, { societa: societaN(5) });
    for (let n = 21; n <= 25; n++) await creaCasa(n, { dal: MARZO });
    await notte(OGGI);
    for (let n = 21; n <= 25; n++) {
      await senzaIncassi();
      const cambio = await prova.pool.connect();
      try {
        await cambio.query("begin");
        await cambio.query("select 1 from societa where id = $1 for no key update", [societaN(5)]);
        await cambio.query("update rappresentante set al = $2 where societa_id = $1 and al is null", [societaN(5), `2027-02-${String(n - 1)}`]);
        await cambio.query("insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, $4, 'visura-camerale', $4)", [societaN(5), personaN(n), ID_AGENZIA, `2027-02-${String(n)}`]);
        const suo = registra();
        await expect.poll(fermi, { timeout: 5_000 }).toBe(1);
        await cambio.query("commit");
        expect(esiti(await Promise.all([suo, registra({ casa: n, da: elena })]))).toEqual(["altri-soldi", "registrato"]);
      } finally {
        cambio.release();
      }
    }
  });

  // Senza un ordine uguale per tutti, due bonifici che si incrociano si aspetterebbero a vicenda e il database ne fermerebbe uno. Qui
  // persone e società nascono dal numero più alto al più basso: l'ordine in cui il database le trova non è quello giusto.
  test("prima le società e poi le persone di un affitto, ognuna in ordine: chi aspetta la prima non tiene ferme le altre", async () => {
    const societa = [15, 14, 13, 12];
    for (const [i, n] of societa.entries()) await creaCasa(n, { inquilino: n, societa: true, partitaIva: ["07654325013", "09876545014", "01234565008", "07431105019"][i], dal: MARZO });
    await creaCasa(10, { dal: MARZO });
    for (const n of societa) await entra(10, { societa: societaN(n) });
    await notte(OGGI);
    // Con le misure delle tabelle appena rifatte il database sceglie sempre lo stesso modo di cercare, e lo sbaglio si vede ogni volta.
    await prova.pool.query("analyze persona, societa, inquilino, locazione, rappresentante");
    // In fila: le società dalla 12 alla 15, e poi le persone: la 10, e chi le rappresenta.
    const fila = [...[12, 13, 14, 15].map((n) => ["societa", societaN(n)] as const), ...[10, 12, 13, 14, 15].map((n) => ["persona", personaN(n)] as const)];
    for (const [posto, [tabella, id]] of fila.entries()) {
      await senzaIncassi();
      const c = await prova.pool.connect();
      try {
        await c.query("begin");
        await c.query(`select 1 from ${tabella} where id = $1 for no key update`, [id]);
        const suo = registra({ casa: 10 });
        await expect.poll(fermi, { timeout: 5_000 }).toBe(1);
        for (const [altra, suoId] of fila.slice(posto + 1)) expect(await righe(`select 1 from ${altra} where id = $1 for no key update skip locked`, [suoId]), `${id} ferma, ${suoId} libera`).toHaveLength(1);
        await c.query("rollback");
        expect(await suo).toEqual({ esito: "registrato" });
      } finally {
        c.release();
      }
    }
  });

  test("tanti bonifici insieme fra coinquilini che si incrociano: nessuno resta fermo, e di ogni giro se ne scrive uno", async () => {
    await conDavide();
    await entra(2, { persona: personaN(1) });
    for (let n = 0; n < 10; n++) {
      await senzaIncassi();
      const tutti = await Promise.all([registra({ casa: 1, chi: DAVIDE }), registra({ casa: 2, chi: 1 }), registra({ casa: 1, chi: 1, da: elena }), registra({ casa: 2, chi: DAVIDE, da: elena })]);
      expect(tutti.filter((e) => e.esito === "registrato")).toHaveLength(1);
      expect(await quanti()).toBe(1);
    }
  });

  test("Sara ha guardato un bonifico, e intanto Elena ne scrive un altro: la risposta di Sara non vale per tutti e due, e li rilegge", async () => {
    await creaCasa(2, { inquilino: 1, dal: MARZO });
    await notte(OGGI);
    await registra();
    const suAprile = { mesi: [[APRILE, DOVUTO]] as [string, number][] };
    const visti = daGuardare(await registra(suAprile));
    expect(visti).toHaveLength(1);
    expect(await registra({ casa: 2, chi: 1, da: elena, visti })).toEqual({ esito: "registrato" });
    const ancora = daGuardare(await registra({ ...suAprile, visti }));
    expect(ancora).toHaveLength(2);
    expect(ancora).toEqual(expect.arrayContaining(visti));
    expect(await registra({ ...suAprile, visti: ancora })).toEqual({ esito: "registrato" });
  });

  test("i bonifici mandati da ƎE a chi possiede si vedono, e non chiedono niente", async () => {
    await creaCasa(2, { dal: FEBBRAIO, nonTrattenuto: true });
    await notte(OGGI);
    const primo = await incassaIn(prova.pool, 2, { giorno: "2027-02-03", mezzo: "bonifico" });
    const consegna = { casaId: casaN(2), modulo: randomUUID() };
    const letta = await paginaDellaConsegna(prova.db, sara, consegna, "2027-02-26");
    if (!letta || letta.registrata) throw new Error("La consegna non si apre");
    const [contabile] = await righe<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, '%PDF-finto') returning id", [casaN(2), ID_AGENZIA, ID_SARA]);
    const campi = { incassi: [primo], fattura: "", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "bonifico" as const, contabile: contabile?.id ?? "", conto: "", preferenza: "agenzia" as const };
    expect(await registraLaConsegna(prova.db, sara, consegna, { ...campi, visto: ilRiepilogo(letta.daConsegnare, campi).visto }, new Date("2027-02-26T09:00:00Z"))).toEqual({ esito: "registrato" });
    expect((await daPagare({ casa: 2 }))?.scritti).toMatchObject([
      { come: "mandato", arrivato: "2027-02-26", chi: "Marta Ferri", mesi: [FEBBRAIO], ricevuta: null },
      { come: "bonifico", arrivato: "2027-02-03" },
    ]);
    expect(await registra({ casa: 2 })).toEqual({ esito: "registrato" });
  });

  test("la pagina mostra gli ultimi soldi scritti, anche quelli che non chiedono niente", async () => {
    await registra({ importo: "400,00" });
    const letta = await daPagare({ oggi: "2027-05-10" });
    expect(letta?.scritti).toMatchObject([{ importo: 40000, chi: "Chiara Monti", stessoAffitto: true, altraCasa: null }]);
  });
});

describe("i giorni (scelta D)", () => {
  test("domani si rifiuta e dodici giorni fa si accetta, dalla pagina e scrivendo nel database", async () => {
    expect(await registra({ arrivato: "2027-03-06" })).toEqual({ esito: "impedito", impedimento: { perche: "giorno-futuro" } });
    expect(await nelDatabase({ giorno: "2027-03-06" })).toBe("incasso_giorno_del_foglio");
    expect(await registra({ arrivato: "2027-02-21" })).toEqual({ esito: "registrato" });
    await creaCasa(2, { dal: MARZO });
    await notte(OGGI);
    expect(await nelDatabase({ casa: 2, giorno: "2027-02-21" })).toBe("accettata");
  });

  test("di notte vale il giorno di Roma: alle 0:30 del 6 marzo il 6 è oggi, il 7 no", async () => {
    const notteFonda = new Date("2027-03-05T23:30:00Z");
    expect(await registra({ arrivato: "2027-03-07", adesso: notteFonda })).toMatchObject({ impedimento: { perche: "giorno-futuro" } });
    expect(await registra({ arrivato: "2027-03-06", adesso: notteFonda })).toEqual({ esito: "registrato" });
  });

  test("un anno fa o più è quasi sempre l'anno sbagliato: si ricontrolla", async () => {
    // Oggi, ma del 2026: è l'errore più comune.
    expect(await registra({ arrivato: "2026-03-05" })).toEqual({ esito: "impedito", impedimento: { perche: "giorno-lontano" } });
    expect(await registra({ arrivato: "2026-03-06" })).toEqual({ esito: "registrato" });
  });

  test("un mese aperto da più di un anno: i soldi già scritti per quel mese si vedono e chiedono, anche se sono più vecchi di un anno", async () => {
    await creaCasa(2, { dal: "2026-01-01", attivaDal: "2026-01-01" });
    await creaCasa(3, { dal: "2026-01-01", attivaDal: "2026-01-01", dovePaga: "bonifico-proprietario" });
    await notte(OGGI);
    const GENNAIO = "2026-01-01";
    await incassaIn(prova.pool, 2, { giorno: "2026-01-10", parti: [[GENNAIO, 30000]], mezzo: "bonifico" });
    await arrivaIn(prova.pool, 3, { parti: [[GENNAIO, 30000]], il: "2026-01-10T09:00:00Z" });
    await cambiaDovePaga(prova.pool, 3, "bonifico-ee", "2027-02-25");
    for (const casa of [2, 3]) expect(await registra({ casa, mesi: [[GENNAIO, 61000]], importo: "610,00" })).toMatchObject({ esito: "altri-soldi", scritti: [{ importo: 30000, scritto: "2026-01-10" }] });
  });

  test("il giorno più lontano che si può scrivere trova anche i soldi arrivati nei venti giorni prima", async () => {
    await creaCasa(2, { dal: "2026-02-01", attivaDal: "2026-02-01" });
    await notte(OGGI);
    const FEBBRAIO_2026 = "2026-02-01";
    await incassaIn(prova.pool, 2, { giorno: "2026-02-15", parti: [[FEBBRAIO_2026, DOVUTO]], mezzo: "bonifico" });
    expect(await registra({ casa: 2, mesi: [["2026-03-01", DOVUTO]], arrivato: "2026-03-06" })).toMatchObject({ esito: "altri-soldi", scritti: [{ arrivato: "2026-02-15" }] });
  });

  test("arrivato due giorni dopo l'uscita: lo paga chi abitava, per il suo mese", async () => {
    await finisce(1);
    const APRILE_3 = new Date("2027-04-03T09:00:00Z");
    expect((await daPagare({ oggi: "2027-04-03" }))?.mesi.map((m) => m.mese)).toEqual([MARZO]);
    expect(await registra({ arrivato: "2027-04-02", adesso: APRILE_3 })).toEqual({ esito: "registrato" });
    expect(await incassi()).toEqual([{ giorno: "2027-04-02", importo: DOVUTO, mezzo: "bonifico", altri: false }]);
    // In contanti, al banco, chi è uscito non paga: com'era.
    await creaCasa(2, { dovePaga: "agenzia", dal: MARZO });
    await notte(OGGI);
    await finisce(2);
    expect((await contanti({ casa: 2, mesi: [[MARZO, DOVUTO]], importo: "910,00", adesso: APRILE_3 })).esito).toBe("non-trovata");
    expect(await nelDatabase({ casa: 2, mezzo: "contanti", giorno: "2027-04-02", il: APRILE_3 })).toBe("incasso_valido");
    expect(await nelDatabase({ casa: 2, giorno: "2027-04-02", il: APRILE_3 })).toBe("accettata");
  });

  test("chi è uscito prima degli altri inquilini paga i mesi fino alla sua uscita, non quelli dopo", async () => {
    await prova.pool.query("update inquilino set al = '2027-03-31' where locazione_id = $1", [locazioneN(1)]);
    await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Karim', 'Haddad')", [personaN(9), ID_AGENZIA]);
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(1), personaN(9), ID_AGENZIA, MARZO]);
    const oggi = "2027-04-02";
    await notte(oggi);
    expect((await daPagare({ oggi }))?.mesi.map((m) => m.mese)).toEqual([MARZO]);
    expect((await daPagare({ chi: 9, oggi }))?.mesi.map((m) => m.mese)).toEqual([MARZO, APRILE, "2027-05-01"]);
    expect(await registra({ mesi: [[APRILE, DOVUTO]], arrivato: "2027-04-01", adesso: new Date("2027-04-02T09:00:00Z") })).toMatchObject({ esito: "cambiato" });
  });

  test("arrivato tre giorni prima dell'ingresso: il primo mese si apre e risulta pagato", async () => {
    await creaCasa(2, { dal: APRILE });
    expect((await daPagare({ casa: 2 }))?.mesi.map((m) => [m.mese, m.aperto])).toEqual([[APRILE, false]]);
    expect(await registra({ casa: 2, mesi: [[APRILE, DOVUTO]], arrivato: "2027-03-29", adesso: new Date("2027-03-29T09:00:00Z") })).toEqual({ esito: "registrato" });
    expect(await conti(2)).toEqual({ "2027-04": "91000/91000" });
    // Anche se l'affitto comincia fra due mesi: si vede il suo primo mese, e solo quello.
    await creaCasa(3, { dal: "2027-06-01" });
    expect((await daPagare({ casa: 3 }))?.mesi.map((m) => m.mese)).toEqual(["2027-06-01"]);
  });

  // Dal 15 maggio, e si paga entro il 5: il 5 maggio l'affitto non è ancora cominciato, e il primo mese è giugno (sessione 7f).
  test.each([
    ["entro il 5", 5, null, "2027-06-01"],
    ["entro il 20", 20, null, "2027-05-01"],
    ["corretto da 5 a 20", 5, "20", "2027-05-01"],
    ["corretto da 20 a 5", 20, "5", "2027-06-01"],
  ] as const)("l'affitto comincia il 15, si paga %s: un mese solo, quello giusto, e si registra", async (_, giorno, corretto, mese) => {
    await creaCasa(2, { dal: "2027-05-15", entroIl: giorno });
    if (corretto) expect(await correggiIlCanone(prova.db, sara, casaN(2), { canone: "850,00", oneri: "60,00", giornoDiScadenza: corretto, motivo: "copiato male dal contratto", versione: "1" }, OGGI)).toMatchObject({ esito: "corretta" });
    expect((await daPagare({ casa: 2 }))?.mesi.map((m) => m.mese)).toEqual([mese]);
    expect(await registra({ casa: 2, mesi: [[mese, DOVUTO]] })).toEqual({ esito: "registrato" });
    expect((await daPagare({ casa: 2 }))?.mesi).toEqual([]);
  });

  test("i due file conservati dicono «bonifico», il giorno in cui è arrivato e quello in cui si è registrato", async () => {
    expect(await registra({ importo: "500,00" })).toEqual({ esito: "registrato" });
    const { parte, ...testa } = await intestazione(prova.db, sara, { casaId: casaN(1), personaId: personaN(1), societaId: null }, OGGI);
    const numero = { numero: 1, anno: 2027, carta: null, blocchetto: null };
    const mesi = [{ mese: MARZO, canone: 85000, oneri: 6000, giaPagato: 0, pagato: 50000 }];
    const dati = { ...testa, chiPaga: parte, numero, registrataIl: ADESSO.toISOString(), giorno: OGGI, arrivatoIl: IERI, da: nomeDi(sara), mesi };
    const attesi = await preparaIFile(ricevutaDelCanone(dati), ADESSO);
    const salvati = await righe<{ tipo: string; contenuto: Buffer }>("select tipo, contenuto from file_della_ricevuta");
    expect(salvati).toHaveLength(2);
    for (const { tipo, contenuto } of attesi) expect(salvati.find((f) => f.tipo === tipo)?.contenuto.equals(contenuto), tipo).toBe(true);
  });

  test("arrivato il 31 dicembre e registrato il 4 gennaio: il numero è dell'anno nuovo, quello vecchio resta fermo", async () => {
    await prova.pool.query("update casa set attiva_dal = '2026-11-20' where id = $1", [casaN(1)]);
    await creaCasa(2, { dal: "2026-12-01", attivaDal: "2026-11-20" });
    await creaCasa(3, { dal: "2026-12-01", attivaDal: "2026-11-20", dovePaga: "agenzia" });
    await notte("2027-01-04");
    const DICEMBRE = "2026-12-01";
    await contanti({ casa: 3, mesi: [[DICEMBRE, DOVUTO]], importo: "910,00", adesso: new Date("2026-12-30T09:00:00Z") });
    expect(await numeri()).toEqual(["1/2026"]);
    expect(await registra({ casa: 2, mesi: [[DICEMBRE, DOVUTO]], arrivato: "2026-12-31", adesso: new Date("2027-01-04T09:00:00Z") })).toEqual({ esito: "registrato" });
    expect(await numeri()).toEqual(["1/2026", "1/2027"]);
    // Alle 0:30 del 1° gennaio, a Roma, è già l'anno nuovo.
    await creaCasa(4, { dal: "2026-12-01", attivaDal: "2026-11-20" });
    await notte("2026-12-31");
    expect(await nelDatabase({ casa: 4, mese: DICEMBRE, giorno: "2026-12-31", il: new Date("2026-12-31T23:30:00Z") })).toBe("accettata");
    expect(await numeri()).toEqual(["1/2026", "1/2027", "2/2027"]);
  });
});

describe("dove e per chi", () => {
  test("la casa che paga a chi possiede, quella non attiva e quella senza firme lo rifiutano, dalla pagina e nel database", async () => {
    await creaCasa(2, { dovePaga: "bonifico-proprietario", dal: MARZO });
    await creaCasa(3, { firmata: false, dal: MARZO });
    await notte(OGGI);
    for (const casa of [2, 3]) {
      expect(await registra({ casa })).toEqual({ esito: "non-si-registra" });
      expect((await daPagare({ casa }))?.siRegistra).toBe(false);
      expect(await nelDatabase({ casa })).toBe("incasso_valido");
    }
    // Attivata oggi: il bonifico di ieri vale, perché l'attivazione si guarda il giorno in cui si registra.
    await prova.pool.query("update casa set attiva_dal = $2 where id = $1", [casaN(1), OGGI]);
    expect(await nelDatabase()).toBe("accettata");
    await creaCasa(4, { dal: MARZO });
    await notte(OGGI);
    await prova.pool.query("update casa set attiva_dal = '2027-03-06' where id = $1", [casaN(4)]);
    expect(await registra({ casa: 4 })).toEqual({ esito: "non-si-registra" });
    expect(await nelDatabase({ casa: 4 })).toBe("incasso_valido");
  });

  test("un inquilino di un'altra casa, chi non c'entra e un'altra agenzia: la stessa risposta, e il database rifiuta", async () => {
    await creaCasa(2, { dal: MARZO });
    await notte(OGGI);
    expect(await registra({ casa: 1, chi: 2 })).toEqual({ esito: "non-trovata" });
    expect(await registra({ da: paola })).toEqual({ esito: "non-trovata" });
    expect(await pagina({ casa: 1, chi: 2 })).toBeNull();
    expect(await pagina({ da: paola })).toBeNull();
    expect(await registra({ locazione: locazioneN(2) })).toEqual({ esito: "non-trovata" });
    expect(await registra({ locazione: "non-un-codice" })).toEqual({ esito: "non-trovata" });
    expect(await nelDatabase({ casa: 1, chi: personaN(2) })).toBe("incasso_valido");
    expect(await quanti()).toBe(0);
  });

  test("chi ha avuto due affitti nella stessa casa: si registra su quello scelto, e senza dirlo su quello di oggi", async () => {
    await finisce(1);
    await prova.pool.query("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, $4, 90000, 6000, 5)", [locazioneN(9), casaN(1), ID_AGENZIA, APRILE]);
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(9), personaN(1), ID_AGENZIA, APRILE]);
    await notte("2027-04-02");
    const oggi = "2027-04-02";
    expect(await daPagare({ oggi })).toMatchObject({ locazioneId: locazioneN(9), mesi: [{ mese: APRILE, dovuto: 96000 }, { mese: "2027-05-01" }] });
    expect(await daPagare({ oggi, locazione: locazioneN(1) })).toMatchObject({ locazioneId: locazioneN(1), mesi: [{ mese: MARZO, dovuto: DOVUTO }] });
    expect(await registra({ locazione: locazioneN(1), arrivato: oggi, adesso: new Date("2027-04-02T09:00:00Z") })).toEqual({ esito: "registrato" });
    expect(await conti(1)).toEqual({ "2027-03": "91000/91000" });
    expect(await conti(9)).toMatchObject({ "2027-04": "0/96000" });
  });

  test("la società inquilina: il bonifico è suo, lo registra la pagina di chi la rappresenta oggi", async () => {
    await creaCasa(2, { societa: true, dal: MARZO });
    await notte(OGGI);
    expect(await daPagare({ casa: 2 })).toMatchObject({ chi: "Studio Verdi S.a.s." });
    expect(await registra({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(await righe("select persona_id, societa_id from incasso")).toEqual([{ persona_id: null, societa_id: societaN(2) }]);
  });

  test("la persona e la sua società nello stesso affitto: il bonifico è di quella scelta; una società di altri non si apre", async () => {
    await creaCasa(2, { inquilino: 1, societa: true, dal: MARZO });
    await creaCasa(3, { societa: true, partitaIva: "09876545014", dal: MARZO });
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(2), personaN(1), ID_AGENZIA, MARZO]);
    await notte(OGGI);
    expect(await daPagare({ casa: 2, chi: 1 })).toMatchObject({ chi: "Chiara Monti" });
    expect(await daPagare({ casa: 2, chi: 1, societa: societaN(1) })).toMatchObject({ chi: "Studio Verdi S.a.s." });
    expect(await registra({ casa: 2, chi: 1, societa: societaN(1) })).toEqual({ esito: "registrato" });
    expect(await righe("select persona_id, societa_id from incasso")).toEqual([{ persona_id: null, societa_id: societaN(1) }]);
    for (const societa of [societaN(3), randomUUID(), "' or 1=1 --"]) {
      expect(await pagina({ casa: 2, chi: 1, societa })).toBeNull();
      expect(await registra({ casa: 2, chi: 1, societa })).toEqual({ esito: "non-trovata" });
    }
  });
});

describe("i contanti del giorno", () => {
  test("non contano i bonifici: 4.900 € al banco lo stesso giorno di un bonifico di 4.000 €", async () => {
    await creaCasa(2, { inquilino: 1, canone: 400000, oneri: 0, dal: MARZO });
    await creaCasa(3, { inquilino: 1, canone: 490000, oneri: 0, dal: MARZO, dovePaga: "agenzia" });
    await notte(OGGI);
    expect(await registra({ casa: 2, chi: 1, mesi: [[MARZO, 400000]], importo: "4.000,00", arrivato: OGGI })).toEqual({ esito: "registrato" });
    const alBanco = await registraLIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(3), modulo: randomUUID() }, { mesi: [`${MARZO}/490000`], importo: "4.900,00" }, ADESSO);
    expect(alBanco).toEqual({ esito: "registrato" });
  });

  test("un bonifico da 5.000 € in su si registra: la soglia è solo dei contanti", async () => {
    await creaCasa(2, { canone: 620000, oneri: 0, dal: MARZO });
    await notte(OGGI);
    expect(await registra({ casa: 2, mesi: [[MARZO, 620000]], importo: "6.200,00" })).toEqual({ esito: "registrato" });
  });
});

describe("il database, da solo", () => {
  test("un bonifico non viene da un foglio di carta, e «altri soldi» è solo di un bonifico", async () => {
    expect(await nelDatabase({ fonte: "piano-carta" })).toBe("incasso_mezzo");
    await creaCasa(2, { dovePaga: "agenzia", dal: MARZO });
    await notte(OGGI);
    expect(await nelDatabase({ casa: 2, mezzo: "contanti", giorno: OGGI, altri: true })).toBe("incasso_altri_soldi");
    expect(await nelDatabase({ casa: 2, mezzo: "assegno", giorno: OGGI })).toBe("incasso_mezzo");
    // I contanti, dove l'incarico dice «sul conto di ƎE», restano vietati.
    expect(await nelDatabase({ mezzo: "contanti", giorno: OGGI })).toBe("incasso_valido");
    expect(await nelDatabase({ altri: true })).toBe("accettata");
    expect(await prova.pool.query("update incasso set altri_soldi = false").then(() => "accettata", vincolo)).toBe("incasso_conservata");
  });
});

describe("gli incassi e le ricevute di prima della sessione 7b", () => {
  test("la migrazione non ne tocca nemmeno uno, e i numeri continuano da lì", async () => {
    const vecchio = await databaseVuoto();
    const cartella = mkdtempSync(join(tmpdir(), "eecard3-migrazioni-"));
    try {
      cpSync(CARTELLA_MIGRAZIONI, cartella, { recursive: true });
      const giornale = join(cartella, "meta", "_journal.json");
      const scritto = JSON.parse(readFileSync(giornale, "utf8")) as { entries: { idx: number }[] };
      writeFileSync(giornale, JSON.stringify({ ...scritto, entries: scritto.entries.filter((e) => e.idx <= 33) }));
      await migrate(vecchio.db, { migrationsFolder: cartella });
      await viaDeiTigliDiPrima(vecchio);
      const leggi = async <T extends object>(testo: string) => (await vecchio.pool.query<T>(testo)).rows;
      for (const n of [1, 2]) await creaCasaIn(vecchio.pool, n, { parziali: true });
      await notte(MARZO, vecchio.db);
      await incassaIn(vecchio.pool, 1, { parti: [[FEBBRAIO, 50000]] });
      await incassaIn(vecchio.pool, 2, { parti: [[FEBBRAIO, DOVUTO], [MARZO, 20000]] });
      const TABELLE = ["incasso", "parte_dell_incasso", "ricevuta", "file_della_ricevuta", "serie_delle_ricevute", "canone_del_mese"];
      const tutto = async () =>
        Object.fromEntries(await Promise.all(TABELLE.map(async (t) => [t, (await leggi<{ riga: object }>(`select to_jsonb(t) - 'altri_soldi' as riga from ${t} t`)).map((x) => JSON.stringify(x.riga)).sort()] as const)));
      const prima = await tutto();
      expect(Object.values(prima).every((r) => r.length > 0)).toBe(true);
      await applicaMigrazioni(vecchio.db);
      expect(await tutto()).toEqual(prima);
      expect(await leggi("select distinct altri_soldi from incasso")).toEqual([{ altri_soldi: false }]);
      await incassaIn(vecchio.pool, 1, { parti: [[FEBBRAIO, 41000]] });
      expect(await leggi("select max(numero) as numero from ricevuta")).toEqual([{ numero: 3 }]);
    } finally {
      rmSync(cartella, { recursive: true });
      await vecchio.chiudi();
    }
  });
});
