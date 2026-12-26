import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { unPdf } from "../prova/pdf-finti";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { oggiARoma } from "../src/guardiano/guardiano.server";
import { ilRiepilogo, type CampiDellaConsegna } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, incaricoN, incassaIn } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// Una società possiede la casa insieme a Paolo, e i soldi vanno a lei (pezzo 7, sessione 7e; PRODUCT.md §10.7, «Dati della società»:
// chi la rappresenta lo legge solo il suo rappresentante di oggi). Dopo una consegna Paolo legge la società, mai la persona: nella
// casa, in «Ricevute», nella ricevuta aperta e nel suo PDF. Si guarda tutto ciò che arriva al browser, nel corpo della risposta.

const [MARTA, PAOLO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it"] as const;
const GLICINI_SRL = "Glicini Immobiliare S.r.l.";
const CASA = casaN(8);
type Dati = LeCaseInPagina & { casa: CasaInPagina | null } & RicevuteInPagina;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const il = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T10:00:00+01:00`));
const apre = async (email: string, indirizzo: string) => (await dispositivo(email))(indirizzo);

async function consegna(come: Partial<CampiDellaConsegna>) {
  const modulo = randomUUID();
  const letta = await paginaDellaConsegna(prova.db, sara, { casaId: CASA, modulo }, oggiARoma());
  if (!letta || letta.registrata) throw new Error("niente da consegnare");
  const ora = letta.daConsegnare;
  const scelti = { incassi: ora.incassi.map((i) => i.id), correzioni: {} };
  const [contabile] =
    come.mezzo === "bonifico"
      ? await righe<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, $4) returning id", [CASA, ID_AGENZIA, sara.accountDiLavoroId, unPdf()])
      : [];
  const campi: CampiDellaConsegna = { ...scelti, visto: ilRiepilogo(ora, scelti).visto, fattura: "12/2027", altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti", contabile: contabile?.id ?? "", conto: ora.conto?.id ?? "", preferenza: ora.preferenza ?? "agenzia", ...come };
  expect(await registraLaConsegna(prova.db, sara, { casaId: CASA, modulo }, campi, new Date())).toEqual({ esito: "registrato" });
  return { id: modulo, ricevuta: (await righe<{ id: string }>("select id from ricevuta where consegna_id = $1", [modulo]))[0]?.id ?? "" };
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2027-02-01");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  process.env.DATABASE_URL = prova.url;
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  [sara] = (await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDi("operatore")],
  )) as [Operatore];
  dispositivo = await iDispositivi<Dati>(prova);
  await creaCasa(prova.pool, 8, { dellaSocieta: true, parziali: true });
  await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [CASA, idDi("coproprietario"), ID_AGENZIA]);
  // Con due proprietari l'incarico vale quando l'hanno firmato tutti e due.
  await righe(
    `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id) values ($1, $2, $3, $3, '2020-01-02', 'banco', $4)`,
    [incaricoN(8), ID_AGENZIA, idDi("coproprietario"), idDi("operatore")],
  );
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, "2027-02-01"));
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe.each([
  { come: "in contanti", mezzo: "contanti" as const, altro: {}, parte: 30_000 },
  { come: "in contanti, con una delega", mezzo: "contanti" as const, altro: { altraPersona: true, nome: "Davide Serra", delegaDel: "2027-02-04", controllata: true }, parte: 20_000 },
  { come: "con bonifico, confermato", mezzo: "bonifico" as const, altro: {}, parte: 41_000 },
])("una consegna $come", ({ mezzo, altro, parte }) => {
  let ricevuta: string;
  beforeAll(async () => {
    il("2027-02-04");
    await incassaIn(prova.pool, 8, { parti: [["2027-02-01", parte]], giorno: "2027-02-04" });
    const fatta = await consegna({ mezzo, ...altro });
    ({ ricevuta } = fatta);
    if (mezzo === "bonifico") expect(await (await dispositivo(MARTA))(`/casa/${CASA}`, { invia: { intento: "ricevuto", consegna: fatta.id } })).toMatchObject({ stato: 200 });
  });

  test("Paolo legge la società, mai chi la rappresenta", async () => {
    // In «Le mie case» c'è anche Via dei Tigli, che è di Marta, e «Ricevute» si apre sull'ultima ricevuta del canone.
    for (const [indirizzo, conLaSocieta] of [[`/casa/${CASA}`, true], [`/ricevute/${ricevuta}`, true], [`/ricevute?casa=${CASA}`, false]] as const) {
      const { stato, testo } = await apre(PAOLO, indirizzo);
      expect(stato, indirizzo).toBe(200);
      expect(testo, indirizzo).not.toMatch(/Marta|Ferri/);
      if (conLaSocieta) expect(testo, indirizzo).toContain(GLICINI_SRL);
    }
    const { dati } = await apre(PAOLO, "/casa");
    expect(JSON.stringify(dati.gruppi.flatMap((g) => g.case).find((c) => c.id === CASA))).not.toMatch(/Marta|Ferri/);
  });

  test("il PDF porta quel nome: lo apre chi ha avuto i soldi, e Paolo legge perché lui no", async () => {
    expect((await apre(PAOLO, `/ricevute/${ricevuta}/ricevuta.pdf`)).stato).toBe(404);
    const { ricevuta: vista } = (await apre(PAOLO, `/ricevute/${ricevuta}`)).dati;
    expect(vista).toMatchObject({ pdf: null });
    expect(vista?.senzaPdf).toBe(`Il PDF dice anche chi rappresenta ${GLICINI_SRL}: lo apre solo chi la rappresenta. Se ti serve, chiama ƎE.`);
    expect((await apre(MARTA, `/ricevute/${ricevuta}/ricevuta.pdf`)).stato).toBe(200);
  });

  test("chi la rappresenta legge tutto come prima", async () => {
    const { testo } = await apre(MARTA, `/ricevute/${ricevuta}`);
    expect(testo).toMatch(mezzo === "bonifico" ? /«Ricevuto» premuto da Marta Ferri/ : /Marta Ferri/);
  });
});
