import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, idDi } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { laCoda } from "../src/lavoro/coda.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, personaN, societaN } from "./incassi";

// Che cosa ritrova Sara dopo un incasso (pezzo 5, sessione 5d; docs/storie-di-prova.md, «Pezzo 5», storia 1, passo 7;
// DESIGN.md, «Lavoro in coda» e «Al banco»): in cima alla coda quanti sono gli incassi di oggi e il totale, ciascuno con la
// sua ricevuta; nella pagina della persona gli ultimi pagamenti. Gli incassi si registrano come al banco.

const PAOLA: Operatore = { accountId: randomUUID(), accountDiLavoroId: "00000000-0000-4000-8000-000000000309", agenziaId: "00000000-0000-4000-8000-000000000002", nome: "Paola", cognome: "Neri" };
let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;

async function paga(n: number, mesi: [string, number][], importo: string, quando: string) {
  vi.setSystemTime(new Date(quando));
  const modulo = randomUUID();
  const di = { personaId: personaN(n), casaId: casaN(n), modulo };
  expect(await registraLIncasso(prova.db, sara, di, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), importo }, new Date())).toEqual({ esito: "registrato" });
  // La data del fatto la scrive il database, con il suo orologio: qui la si porta al giorno finto. Il quaderno non si
  // cambia: solo nella prova, senza i suoi trigger.
  await prova.pool.query(`begin; set local session_replication_role = replica; update fatto set il = '${quando}' where incasso_id = '${modulo}'; commit`);
  return { modulo, pagina: `/lavoro/persone/${personaN(n)}/incasso?casa=${casaN(n)}&modulo=${modulo}` };
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-02-01T08:00:00Z"));
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(`insert into agenzia (id, nome) values ('${PAOLA.agenziaId}', 'Altra agenzia');
    insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${PAOLA.accountDiLavoroId}', '${PAOLA.agenziaId}', 'Paola', 'Neri')`);
  const { rows } = await prova.pool.query<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDi("operatore")],
  );
  if (!rows[0]) throw new Error("manca Sara");
  sara = rows[0];
  await creaCasa(prova.pool, 1);
  await creaCasa(prova.pool, 2, { parziali: true });
  await creaCasa(prova.pool, 3, { societa: true });
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, "2027-02-01"));
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

test("senza incassi, oggi sono zero", async () => {
  expect(await laCoda(prova.db, sara, "2027-02-03")).toMatchObject({ incassiDiOggi: { quanti: 0, totale: "0,00 €", elenco: [], altri: 0 } });
});

test("quanti, il totale e ciascuno con la sua ricevuta, dal più recente; ieri e domani no", async () => {
  const ieri = await paga(1, [["2027-02-01", 91_000]], "910,00", "2027-02-02T10:00:00Z");
  const acconto = await paga(2, [["2027-02-01", 91_000]], "500,00", "2027-02-03T09:42:00Z");
  const societa = await paga(3, [["2027-02-01", 91_000]], "910,00", "2027-02-03T10:05:00Z");
  const coda = await laCoda(prova.db, sara, "2027-02-03");
  expect(coda.incassiDiOggi).toEqual({
    quanti: 2,
    totale: "1.410,00 €",
    elenco: [
      { id: societa.modulo, importo: "910,00 €", ricevuta: "n.\u00a03/2027", cosa: "Studio Verdi S.a.s.", dove: "Via del Pratello 3, int. 2, Bologna", quando: "alle 11:05", a: societa.pagina },
      { id: acconto.modulo, importo: "500,00 €", ricevuta: "n.\u00a02/2027", cosa: "Chiara Monti", dove: "Via del Pratello 2, int. 2, Bologna", quando: "alle 10:42", a: acconto.pagina },
    ],
    altri: 0,
  });
  // Ogni cosa una volta: contano fra le registrazioni di oggi, ma l'elenco accanto dice solo le altre.
  expect(coda.registratoOggi).toBe(2);
  expect([coda.registrati, coda.altriRegistrati]).toEqual([[], 0]);
  expect((await laCoda(prova.db, sara, "2027-02-02")).incassiDiOggi).toMatchObject({ quanti: 1, elenco: [{ id: ieri.modulo }] });
  expect((await laCoda(prova.db, sara, "2027-02-04")).incassiDiOggi.quanti).toBe(0);
});

test("chi lavora in un'altra agenzia non li vede", async () => {
  expect((await laCoda(prova.db, PAOLA, "2027-02-03")).incassiDiOggi).toEqual({ quanti: 0, totale: "0,00 €", elenco: [], altri: 0 });
});

test("oltre 10 l'elenco si ferma, il numero e il totale no", async () => {
  for (let n = 10; n < 30; n += 1) await creaCasa(prova.pool, n);
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, "2027-02-03"));
  for (let n = 10; n < 30; n += 1) await paga(n, [["2027-02-01", 91_000]], "910,00", "2027-02-03T11:00:00Z");
  const { quanti, totale, elenco, altri } = (await laCoda(prova.db, sara, "2027-02-03")).incassiDiOggi;
  expect([quanti, totale, elenco.length, altri]).toEqual([22, "19.610,00 €", 10, 12]);
}, 60_000);

test("gli ultimi pagamenti della persona, dal più recente, ciascuno con i suoi mesi e la sua ricevuta: al massimo 5", async () => {
  const ultimi = async (personaId: string) => (await schedaDiAccesso(prova.db, sara, personaId, { oggi: "2027-02-10" }))?.ultimiPagamenti;
  const resto = await paga(2, [["2027-02-01", 41_000]], "410,00", "2027-02-09T09:00:00Z");
  const due = await ultimi(personaN(2));
  expect(due).toMatchObject([
    { importo: 41_000, giorno: "2027-02-09", mesi: ["2027-02-01"], via: "Via del Pratello", civico: "2", casaId: casaN(2), modulo: resto.modulo, anno: 2027, societa: null },
    { importo: 50_000, giorno: "2027-02-03", mesi: ["2027-02-01"], numero: 2 },
  ]);
  // Chi rappresenta oggi la società che ha pagato trova i pagamenti della società, con il suo nome.
  expect(await ultimi(personaN(3))).toMatchObject([{ importo: 91_000, societa: "Studio Verdi S.a.s.", numero: 3 }]);
  // Chi possiede la casa non ha pagato niente.
  expect(await ultimi(idDi("proprietario"))).toEqual([]);
  // Marzo in cinque acconti: resta fuori tutto febbraio.
  for (let n = 0; n < 5; n += 1) {
    await paga(2, [["2027-03-01", 91_000 - 10_000 * n]], "100,00", `2027-02-09T1${String(n)}:30:00Z`);
  }
  const tanti = await ultimi(personaN(2));
  expect(tanti?.map((p) => [p.mesi, p.numero])).toEqual([29, 28, 27, 26, 25].map((numero) => [["2027-03-01"], numero]));
});

test("chi non rappresenta più la società non trova più i suoi pagamenti", async () => {
  await prova.pool.query(`begin; set local session_replication_role = replica; update rappresentante set al = '2027-02-09' where societa_id = '${societaN(3)}'; commit`);
  expect((await schedaDiAccesso(prova.db, sara, personaN(3), { oggi: "2027-02-09" }))?.ultimiPagamenti).toHaveLength(1);
  expect((await schedaDiAccesso(prova.db, sara, personaN(3), { oggi: "2027-02-10" }))?.ultimiPagamenti).toEqual([]);
});
