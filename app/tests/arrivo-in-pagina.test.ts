import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRoutesStub } from "react-router";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { casaInPagina } from "../src/clienti/casa";
import { LaCasa } from "../src/clienti/casa.tsx";
import { persona } from "../src/db/schema";
import { applicaMigrazioni } from "../src/db.server";
import { leCaseDelCliente, leCaseInSql } from "../src/guardiano/case-del-cliente.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as arrivo from "../src/routes/lavoro-arrivo";
import * as casa from "../src/routes/lavoro-casa";
import { databaseVuoto } from "./aiuto";
import { arrivaIn, cambiaDovePaga, type Casa, casaN, creaCasa, GLICINI, incassaIn, locazioneN } from "./incassi";

// Che cosa si legge in «Soldi arrivati a Marta Ferri» e nella scheda di una casa da attivare (pezzo 7, sessione 7f): le pagine si disegnano
// davvero, con ciò che dà il server. I tocchi sono in e2e/pezzo-7-sara-scrive-per-marta.spec.ts. Solo dati inventati: Via del Pratello 1 e
// 2, di Marta, 910,00 € al mese entro il 5.

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
vi.mock("../src/guardiano/guardiano.server", async (vero) => ({
  ...(await vero<object>()),
  lavoro: () => Promise.resolve({ chi: { tipo: "lavoro", passkey: true, ...sara }, accesso: { db: prova.db }, operatore: { nome: sara.nome, cognome: sara.cognome, inCoda: 0 } }),
}));

const [FEBBRAIO, MARZO, APRILE] = ["2027-02-01", "2027-03-01", "2027-04-01"] as const;
const MARTA = idDi("proprietario");

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-09T09:05:00Z"));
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
beforeEach(() => prova.pool.query("truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, arrivo, serie_delle_ricevute, societa cascade; delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'"));
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

const crea = async (n: number, c: Casa = {}) => {
  await creaCasa(prova.pool, n, { dal: MARZO, dovePaga: "bonifico-proprietario", ...c });
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, "2027-03-09"));
};

type Pagina = { default: unknown; loader: unknown };
const chiama = async (fai: unknown, request: Request, params: Record<string, string>) => {
  const letto = await (fai as (a: object) => Promise<{ type?: string; data: object }>)({ request, params, context: {} });
  return letto.type === "DataWithResponseInit" ? letto.data : letto;
};
// Il testo della pagina, e i campi già segnati. «risposta»: ciò che ha appena detto il server.
async function disegna(pagina: Pagina, indirizzo: string, params: Record<string, string>, risposta?: object) {
  const Stub = createRoutesStub([{ id: "p", path: "*", Component: pagina.default as never }]);
  const loaderData = { p: await chiama(pagina.loader, new Request(`http://localhost:5173${indirizzo}`), params) };
  const html = renderToString(createElement(Stub, { initialEntries: [indirizzo], hydrationData: { loaderData, ...(risposta && { actionData: { p: risposta } }) } }));
  const segnati = [...html.matchAll(/<input [^>]*>/g)].map(([campo]) => campo).filter((campo) => / checked=""/.test(campo)).map((campo) => `${/ name="([^"]*)"/.exec(campo)?.[1] ?? ""}=${/ value="([^"]*)"/.exec(campo)?.[1] ?? ""}`);
  return { testo: html.replace(/<!-- -->/g, "").replace(/<[^>]*>/g, " ").replaceAll("&#x27;", "'").replace(/\s+/g, " "), segnati };
}
const dovE = (n: number, aChi = MARTA) => `/lavoro/case/${casaN(n)}/arrivo?locazione=${locazioneN(n)}&a=${aChi}&modulo=${randomUUID()}`;
const leggi = (n: number, { aChi = MARTA, risposta }: { aChi?: string; risposta?: object } = {}) => disegna(arrivo, dovE(n, aChi), { casa: casaN(n) }, risposta);

describe("«Soldi già scritti», quando non ce ne sono", () => {
  test("si dice di chi e di quale casa: che Marta ne abbia avuti per un'altra non lo rende falso", async () => {
    await crea(1);
    await crea(2);
    await arrivaIn(prova.pool, 1, { parti: [[MARZO, 91_000]], il: "2027-03-08T09:00:00Z" });
    expect((await leggi(2)).testo).toContain("Nell'ultimo anno, sul conto di Marta Ferri per questa casa, niente.");
    expect((await leggi(1)).testo).not.toContain("niente.");
  });

  test("anche quando non c'è nessun mese da pagare, in una casa che prima pagava a ƎE: quei soldi non sono andati a lei", async () => {
    await crea(1, { dovePaga: "agenzia" });
    await incassaIn(prova.pool, 1, { giorno: "2027-03-03", parti: [[MARZO, 91_000]] });
    await cambiaDovePaga(prova.pool, 1, "bonifico-proprietario", "2027-03-05");
    await prova.pool.query("update inquilino set al = '2027-03-31' where locazione_id = $1", [locazioneN(1)]);
    await prova.pool.query("update locazione set al = '2027-03-31' where id = $1", [locazioneN(1)]);
    const { testo } = await leggi(1);
    expect(testo).toContain("Nessun mese da pagare");
    expect(testo).toContain("Nell'ultimo anno, sul conto di Marta Ferri per questa casa, niente.");
  });
});

test("dopo un «cambiato» «È arrivato tutto» non resta segnato: tutto, adesso, è un'altra somma", async () => {
  await crea(1);
  const campi = (visto: number) => ({ mesi: [`${MARZO}/${String(visto)}`], quanto: "tutto", importo: "", verifica: { base: "detto", come: "telefono", accreditato: "" }, visti: [], incarico: "1", rappresentante: "" });
  const dopo = await leggi(1, { risposta: { esito: "cambiato", campi: campi(80_000), testi: [] } });
  expect(dopo.testo).toContain("Intanto quanto manca è cambiato");
  expect(dopo.testo).toContain("È arrivato tutto");
  // Il resto di ciò che Sara ha scritto c'è ancora.
  expect(dopo.segnati).toEqual(["base=detto", "come=telefono"]);
  // Se la somma è la stessa, resta anche «tutto».
  expect((await leggi(1, { risposta: { esito: "impedito", campi: campi(91_000) } })).segnati).toEqual([`mesi=${MARZO}/91000`, "quanto=tutto", "base=detto", "come=telefono"]);
});

test("di una società il nome finisce con il suo punto, e non con due", async () => {
  await crea(1, { dellaSocieta: true });
  const pagina = await leggi(1, { aChi: GLICINI, risposta: { esito: "incarico-cambiato", campi: null, dove: "bonifico-proprietario", aChi: "Glicini Immobiliare S.r.l." } });
  expect(pagina.testo).toContain("adesso si paga con bonifico sul conto di Glicini Immobiliare S.r.l. Non è registrato niente");
  expect(pagina.testo).not.toContain("S.r.l..");
});

describe("nella casa da attivare, senza inquilini", () => {
  const RIGA = "Nessun inquilino ancora: senza, non si registrano gli incassi.";
  test.each([
    ["dove si paga in agenzia si dice che senza non si incassa", "agenzia", true],
    ["dove si paga sul conto di chi possiede no: i soldi arrivati si scrivono lo stesso", "bonifico-proprietario", false],
  ] as const)("%s", async (_, dovePaga, siDice) => {
    await creaCasa(prova.pool, 1, { dal: MARZO, dovePaga });
    await prova.pool.query("update casa set attiva_dal = null; delete from inquilino");
    const { testo } = await disegna(casa, `/lavoro/case/${casaN(1)}`, { casa: casaN(1) });
    expect(testo).toContain("Non ancora attiva.");
    expect(testo.includes(RIGA)).toBe(siDice);
  });
});

test("chi legge «Se non ti risulta, chiama ƎE» ha il numero lì, e si tocca: nel mese, in quello prima e in quello in anticipo", async () => {
  await crea(1, { dal: FEBBRAIO, attivaDal: "2027-01-25" });
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, APRILE));
  for (const mese of [FEBBRAIO, MARZO, APRILE]) await arrivaIn(prova.pool, 1, { parti: [[mese, 91_000]], il: "2027-03-08T09:00:00Z", daLavoro: idDi("operatore") });
  const [letta] = await prova.db.select({ lette: leCaseInSql("2027-03-09") }).from(persona).where(eq(persona.id, MARTA));
  const viste = letta && leCaseDelCliente(letta.lette, MARTA, "2027-03-09");
  const sua = viste?.case.find((c) => c.casaId === casaN(1));
  if (!viste || !sua) throw new Error("manca la casa di Marta");
  const Stub = createRoutesStub([{ path: "*", Component: () => createElement(LaCasa, { casa: casaInPagina(sua, viste.agenzia, "2027-03-09"), telefono: "051 000 0000", conLaTessera: false }) }]);
  const html = renderToString(createElement(Stub)).replace(/<!-- -->/g, "").replaceAll("&#x27;", "'");
  expect(html.match(/Se non ti risulta, chiama ƎE/g)).toHaveLength(3);
  expect(html.match(/Se non ti risulta, chiama ƎE al <a href="tel:0510000000"[^>]*>051 000 0000<\/a>\./g)).toHaveLength(3);
});
