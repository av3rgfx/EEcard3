import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import type { PaginaDelBonifico } from "../src/lavoro/bonifico.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as bonifico from "../src/routes/lavoro-bonifico";
import * as casa from "../src/routes/lavoro-casa";
import * as persona from "../src/routes/lavoro-persona";
import { databaseVuoto } from "./aiuto";
import { type Casa, casaN, creaCasa, incassaIn, locazioneN, personaN } from "./incassi";

// Dal pulsante alla pagina «Registra il bonifico» (pezzo 7, sessione 7b): le pagine si disegnano davvero, si legge l'indirizzo di ogni
// pulsante e lo si apre. Il nome in cima deve essere quello del pulsante, anche quando nello stesso affitto ci sono una persona e la
// società che rappresenta. Solo dati inventati: Chiara Monti e Studio Verdi S.a.s., Via del Pratello 1.

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
vi.mock("../src/guardiano/guardiano.server", async (vero) => ({
  ...(await vero<object>()),
  lavoro: () => Promise.resolve({ chi: { tipo: "lavoro", passkey: true, ...sara }, accesso: { db: prova.db }, operatore: { nome: sara.nome, cognome: sara.cognome, inCoda: 0 } }),
}));

const [FEBBRAIO, MARZO, APRILE] = ["2027-02-01", "2027-03-01", "2027-04-01"] as const;
const [CHIARA, VERDI] = ["Chiara Monti", "Studio Verdi S.a.s."];
const DOVE = "Via del Pratello 1, int. 2, Bologna";

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-05T09:10:00Z"));
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  const [chi] = (
    await prova.pool.query<Operatore>(
      `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
       from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
      [idDi("operatore")],
    )
  ).rows;
  if (!chi) throw new Error("manca Sara");
  sara = chi;
});
beforeEach(() => prova.pool.query("truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, societa cascade; delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'"));
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

// La società è in affitto per tutto «dovePaga»; Chiara, nello stesso affitto, dal giorno «dal» al giorno «al».
async function insieme(c: Casa, dal: string, al: string | null = null) {
  await creaCasa(prova.pool, 1, { dal: FEBBRAIO, societa: true, ...c });
  await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal, al) values ($1, $2, $3, $4, $5)", [locazioneN(1), personaN(1), ID_AGENZIA, dal, al]);
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, "2027-03-05"));
}

type Pagina = { default: unknown; loader: unknown };
const carica = async (pagina: Pagina, indirizzo: string, params: Record<string, string>) => {
  const letto = await (pagina.loader as (a: object) => Promise<{ type?: string; data: object }>)({ request: new Request(`http://localhost:5173${indirizzo}`), params, context: {} });
  return letto.type === "DataWithResponseInit" ? letto.data : letto;
};
async function disegna(pagina: Pagina, indirizzo: string, params: Record<string, string>) {
  const Stub = createRoutesStub([{ id: "p", path: "*", Component: pagina.default as never }]);
  return renderToString(createElement(Stub, { initialEntries: [indirizzo], hydrationData: { loaderData: { p: await carica(pagina, indirizzo, params) } } }));
}
// Ogni pulsante «Registra il bonifico» della pagina, con il nome che legge uno screen reader, e chi paga nella pagina che apre.
async function pulsanti(pagina: Pagina, indirizzo: string, params: Record<string, string>) {
  const html = await disegna(pagina, indirizzo, params);
  const trovati: [string, string, string[]][] = [];
  for (const [, dove = "", nome = ""] of html.matchAll(/<a [^>]*href="([^"]*\/bonifico\?[^"]*)"[^>]*>(.*?)<\/a>/g)) {
    const aperta = (await carica(bonifico, `${dove.replaceAll("&amp;", "&")}&modulo=${crypto.randomUUID()}`, { persona: personaN(1) })) as { daPagare: PaginaDelBonifico };
    trovati.push([nome.replace(/<[^>]*>/g, ""), aperta.daPagare.chi, aperta.daPagare.mesi.map((m) => m.mese)]);
  }
  return trovati;
}
const nellaCasa = () => pulsanti(casa, `/lavoro/case/${casaN(1)}`, { casa: casaN(1) });
const nellaPersona = () => pulsanti(persona, `/lavoro/persone/${personaN(1)}`, { persona: personaN(1) });

test.each(["bonifico-ee", "agenzia"] as const)("la persona e la sua società in affitto insieme (si paga: %s): ogni pulsante apre il suo, e i nomi sono diversi", async (dovePaga) => {
  await insieme({ dovePaga }, FEBBRAIO);
  const mesi = [FEBBRAIO, MARZO, APRILE];
  expect(await nellaPersona()).toEqual([
    [`Registra il bonifico per ${DOVE}`, CHIARA, mesi],
    [`Registra il bonifico per ${DOVE} · per ${VERDI}`, VERDI, mesi],
  ]);
  expect(await nellaCasa()).toEqual([
    [`Registra il bonifico di ${CHIARA}`, CHIARA, mesi],
    [`Registra il bonifico di ${VERDI}`, VERDI, mesi],
  ]);
});

test.each(["bonifico-ee", "agenzia"] as const)("Chiara è uscita a febbraio e la sua società è rimasta (si paga: %s): il suo pulsante apre il suo febbraio", async (dovePaga) => {
  await insieme({ dovePaga }, FEBBRAIO, "2027-02-28");
  for (const letti of [await nellaCasa(), await nellaPersona()]) {
    expect(letti.map(([, chi, mesi]) => [chi, mesi]).sort()).toEqual([
      [CHIARA, [FEBBRAIO]],
      [VERDI, [FEBBRAIO, MARZO, APRILE]],
    ]);
    expect(new Set(letti.map(([nome]) => nome)).size).toBe(2);
  }
});

test("Chiara entra ad aprile al posto della sua società: il suo pulsante apre i suoi mesi, aprile compreso", async () => {
  await insieme({ dovePaga: "bonifico-ee" }, APRILE);
  await prova.pool.query("update inquilino set al = '2027-03-31' where societa_id is not null");
  for (const letti of [await nellaCasa(), await nellaPersona()]) expect(letti.find(([, chi]) => chi === CHIARA)?.[2]).toContain(APRILE);
});

test("Chiara è uscita e ha pagato tutto, chi resta deve ancora marzo: si dice che sono pagati i mesi di Chiara, non dell'affitto", async () => {
  await insieme({ dovePaga: "bonifico-ee" }, FEBBRAIO, "2027-02-28");
  await incassaIn(prova.pool, 1, { giorno: "2027-02-03", mezzo: "bonifico", parti: [[FEBBRAIO, 91_000]] });
  const html = await disegna(bonifico, `/lavoro/persone/${personaN(1)}/bonifico?casa=${casaN(1)}&locazione=${locazioneN(1)}&modulo=${crypto.randomUUID()}`, { persona: personaN(1) });
  expect(html).toContain(`I mesi di ${CHIARA} per questo affitto sono tutti pagati.`);
  expect(html).not.toMatch(/I mesi di questo affitto/);
});
