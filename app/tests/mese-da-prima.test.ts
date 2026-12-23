import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { mesiDaPrima } from "../src/lavoro/correzione";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { paginaDellIncasso, registraLIncasso } from "../src/lavoro/incasso.server";
import { aggiungiIlMese } from "../src/lavoro/mese-da-prima.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { misureDelPilota } from "../src/notte/misure.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa as creaCasaIn, locazioneN, personaN, type Casa } from "./incassi";

// Il mese «da prima di Connetto» (pezzo 5, sessione 5e; docs/storie-di-prova.md, «Pezzo 5», storia 3, passo 1; PRODUCT.md
// §10.3): un mese ancora aperto, che Connetto non apre da sé, si aggiunge e poi si incassa come gli altri. Solo dati
// inventati: Via del Pratello 1, attiva da lunedì 4 gennaio 2027, 700 € più 50 € entro il giorno 5, affitto dal 1° giugno 2026.

const ADESSO = new Date("2027-01-04T09:10:00Z"); // le 10:10 di lunedì 4 gennaio 2027, a Roma
const OGGI = "2027-01-04";
const NOVEMBRE = "2026-11-01";
const DICEMBRE = "2026-12-01";
const GENNAIO = "2027-01-01";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let elena: Operatore;
let paola: Operatore;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string };
  return errore.constraint ?? errore.message;
};
const rifiutata = (istruzione: string) => prova.pool.query(istruzione).then(() => "accettata", vincolo);
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { dal: "2026-06-01", attivaDal: OGGI, canone: 70000, oneri: 5000, ...c });
const mesi = () =>
  righe<{ mese: string; scadenza: string; aggiunto: string | null; dovuto: number; pagato: number }>(
    `select k.mese::text, k.scadenza::text, k.aggiunto_il::text as aggiunto, c.dovuto, c.pagato from canone_del_mese k cross join lateral conto_del_mese(k.id) c where k.locazione_id = $1 order by k.mese`,
    [locazioneN(1)],
  );
type Campi = { casa?: number; mese?: string; canone?: string; oneri?: string; da?: Operatore; adesso?: Date };
const aggiungi = ({ casa = 1, mese = DICEMBRE, canone = "700,00", oneri = "50,00", da = sara, adesso = ADESSO }: Campi = {}) =>
  aggiungiIlMese(prova.db, da, casaN(casa), { mese, canone, oneri }, adesso);
const paga = (mese: string, quanto: number, importo: string) =>
  registraLIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo: randomUUID() }, { mesi: [`${mese}/${String(quanto)}`], importo, carta: null }, ADESSO);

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
beforeEach(async () => {
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, serie_delle_ricevute, societa, stato_visto, numero_del_mese cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'`);
  await creaCasa(1);
  await notte(OGGI);
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("Sara aggiunge dicembre", () => {
  test("il mese, con il suo giorno e la sua cifra; nel quaderno chi e quando; Connetto apre gennaio come sempre", async () => {
    expect(await aggiungi()).toEqual({ esito: "aggiunto" });
    expect(await mesi()).toEqual([
      { mese: DICEMBRE, scadenza: "2026-12-05", aggiunto: OGGI, dovuto: 75000, pagato: 0 },
      { mese: GENNAIO, scadenza: "2027-01-05", aggiunto: null, dovuto: 75000, pagato: 0 },
    ]);
    expect(await righe("select voce, tipo, fonte, da_lavoro_id as da, locazione_id as locazione, canone_del_mese_id is not null as mese from fatto where tipo = 'mese-aggiunto'")).toEqual([
      { voce: "canone", tipo: "mese-aggiunto", fonte: "banco", da: ID_SARA, locazione: locazioneN(1), mese: true },
    ]);
    await notte(OGGI);
    expect(await mesi()).toHaveLength(2);
  });

  test("si incassa come gli altri: è il primo della lista, e l'operatore legge da dove viene", async () => {
    await aggiungi();
    const pagina = await paginaDellIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo: randomUUID() }, OGGI);
    expect(pagina).toMatchObject({ daPagare: { mesi: [{ mese: DICEMBRE, dovuto: 75000, daPrima: OGGI }, { mese: GENNAIO, daPrima: null }, { mese: "2027-02-01" }] } });
    expect(await paga(DICEMBRE, 75000, "750,00")).toEqual({ esito: "registrato" });
    expect((await mesi())[0]).toMatchObject({ mese: DICEMBRE, pagato: 75000 });
  });

  test("di un mese pagato in parte prima di Connetto si scrive solo quello che manca", async () => {
    expect(await aggiungi({ canone: "300,00", oneri: "0" })).toEqual({ esito: "aggiunto" });
    expect((await mesi())[0]).toMatchObject({ mese: DICEMBRE, dovuto: 30000 });
    expect(await righe("select r.voce, r.importo from riga_del_canone r join canone_del_mese k on k.id = r.canone_del_mese_id where k.mese = $1", [DICEMBRE])).toEqual([{ voce: "canone", importo: 30000 }]);
  });

  test("la scheda della casa lo racconta nello storico, e la coda nel registrato di oggi", async () => {
    await aggiungi();
    expect(await schedaDellaCasa(prova.db, sara, casaN(1), OGGI)).toMatchObject({ attivaDal: OGGI, aggiunti: [{ mese: DICEMBRE, importo: 75000, giorno: OGGI, chi: "Sara Bianchi" }] });
    const [oggi] = await righe<{ g: string }>("select (now() at time zone 'Europe/Rome')::date::text as g");
    expect((await laCoda(prova.db, sara, oggi?.g)).registrati[0]).toMatchObject({ cosa: "Mese da prima di Connetto aggiunto", a: `/lavoro/case/${casaN(1)}` });
  });
});

describe("che cosa non si aggiunge", () => {
  test("lo stesso mese due volte: la seconda legge chi e quando, anche nello stesso istante", async () => {
    await aggiungi();
    expect(await aggiungi({ da: elena })).toEqual({ esito: "gia-c-e", mese: DICEMBRE, chi: "Sara Bianchi", giorno: OGGI });
    const insieme = await Promise.all([aggiungi({ mese: NOVEMBRE }), aggiungi({ mese: NOVEMBRE, da: elena })]);
    expect(insieme.map((e) => e.esito).sort()).toEqual(["aggiunto", "gia-c-e"]);
    expect(await mesi()).toHaveLength(3);
    expect(await righe("select 1 from fatto where tipo = 'mese-aggiunto'")).toHaveLength(2);
  });

  test("un mese già pagato in Connetto, anche se veniva da prima", async () => {
    await aggiungi();
    await paga(DICEMBRE, 75000, "750,00");
    expect(await aggiungi()).toMatchObject({ esito: "gia-c-e", mese: DICEMBRE });
    expect((await mesi())[0]).toMatchObject({ dovuto: 75000, pagato: 75000 });
  });

  test("un mese che apre Connetto, uno prima dell'affitto, uno che non è un mese", async () => {
    for (const mese of [GENNAIO, "2027-02-01", "2026-05-01", "2026-12-02", "2026-13-01", "", "dicembre"]) {
      expect((await aggiungi({ mese })).esito).toMatch(/^(non-si-aggiunge|gia-c-e)$/);
    }
    expect(await mesi()).toHaveLength(1);
  });

  test("senza una cifra, con zero o con qualcosa che non è una cifra", async () => {
    expect(await aggiungi({ canone: "" })).toEqual({ esito: "errori", errori: { canone: "non-valido" } });
    expect(await aggiungi({ canone: "0", oneri: "0" })).toEqual({ esito: "errori", errori: { canone: "zero" } });
    expect(await aggiungi({ oneri: "cinquanta" })).toEqual({ esito: "errori", errori: { oneri: "non-valido" } });
    // Mancano solo le spese.
    expect(await aggiungi({ canone: "0", oneri: "50,00" })).toEqual({ esito: "aggiunto" });
  });

  test("una casa non ancora attiva, o di un'altra agenzia", async () => {
    await prova.pool.query("update casa set attiva_dal = null where id = $1", [casaN(1)]).catch(() => undefined);
    expect(await aggiungi({ da: paola })).toEqual({ esito: "non-trovata" });
    expect(await aggiungi({ casa: 9 })).toEqual({ esito: "non-trovata" });
  });

  test("scritto nel database: un mese che non è da prima di Connetto, o prima dell'affitto, non passa", async () => {
    const scrive = (mese: string, scadenza: string) =>
      rifiutata(`insert into canone_del_mese (locazione_id, mese, scadenza, aggiunto_il) values ('${locazioneN(1)}', '${mese}', '${scadenza}', '${OGGI}')`);
    expect(await scrive("2027-02-01", "2027-02-05")).toBe("mese_da_prima_valido");
    expect(await scrive("2026-05-01", "2026-05-05")).toBe("mese_da_prima_valido");
    expect(await scrive(DICEMBRE, "2026-12-05")).toBe("accettata");
    expect(await scrive(DICEMBRE, "2026-12-05")).toBe("canone_del_mese_uno_per_locazione_e_mese");
  });
});

describe("il resto di Connetto non si confonde", () => {
  test("la correzione del canone non tocca un mese aggiunto: la cifra è quella scritta a mano", async () => {
    await aggiungi({ canone: "300,00", oneri: "0" });
    const campi = { canone: "720,00", oneri: "50,00", giornoDiScadenza: "5", motivo: "copiato male", versione: "1" };
    expect(await correggiIlCanone(prova.db, sara, casaN(1), campi, OGGI)).toEqual({ esito: "corretta" });
    expect((await mesi()).map((m) => [m.mese, m.dovuto])).toEqual([[DICEMBRE, 30000], [GENNAIO, 77000]]);
    expect(
      await rifiutata(`insert into mese_corretto (canone_del_mese_id, versione_id) select k.id, v.id from canone_del_mese k join versione_del_canone v on v.locazione_id = k.locazione_id where k.mese = '${DICEMBRE}'`),
    ).toBe("mese_corretto_gia_pagato");
  });

  test("le misure del pilota contano i mesi seguiti da Connetto, non quelli aggiunti", async () => {
    await aggiungi();
    await prova.db.transaction((tx) => misureDelPilota.fai(tx, "2027-01-15"));
    expect(await righe("select * from numero_del_mese")).toEqual([]);
    await prova.db.transaction((tx) => misureDelPilota.fai(tx, "2027-02-10"));
    expect(await righe("select mese::text, proprietari from numero_del_mese")).toEqual([{ mese: GENNAIO, proprietari: 1 }]);
  });

  test("i mesi che si possono aggiungere: quelli che Connetto non apre, dal più recente", () => {
    const affitto = { dal: "2026-09-10", al: null, attivaDal: "2026-12-05" };
    // Settembre scadeva il 5, prima che l'affitto cominciasse; dicembre scadeva il giorno stesso dell'attivazione.
    expect(mesiDaPrima(affitto, 5, []).map((m) => m.mese)).toEqual(["2026-12-01", "2026-11-01", "2026-10-01"]);
    expect(mesiDaPrima(affitto, 5, ["2026-11-01"]).map((m) => m.mese)).toEqual(["2026-12-01", "2026-10-01"]);
    expect(mesiDaPrima(affitto, 31, []).map((m) => m.scadenza)).toEqual(["2026-11-30", "2026-10-31", "2026-09-30"]);
    expect(mesiDaPrima({ ...affitto, dal: "2027-01-01" }, 5, [])).toEqual([]);
  });
});
