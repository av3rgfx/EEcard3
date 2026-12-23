import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, type Database } from "../src/db.server";
import { laCoda } from "../src/lavoro/coda.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { paginaDellIncasso, registraLIncasso, type EsitoIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";

// Un incasso solo (pezzo 5, sessione 5b; docs/storie-di-prova.md, «Pezzo 5», storie 1 e 2; ticket
// .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md, «Prove da scrivere prima del codice»): lo stesso mese non
// si paga due volte, i numeri delle ricevute sono in fila, i contanti restano sotto la soglia, e un mese pagato non si
// corregge più. Solo dati inventati: Via del Pratello 12, int. 2, di Marta, con Chiara Monti dal 1° febbraio 2027, 850 € più
// 60 € di oneri entro il giorno 5; e, dove servono, altre case.

const ADESSO = new Date("2027-02-03T08:42:00Z"); // le 9:42 di mercoledì 3 febbraio 2027, a Roma
const OGGI = "2027-02-03";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_NERI = "00000000-0000-4000-8000-000000000310";
// La casa numero n con la sua locazione, il suo inquilino, il suo incarico e la sua società.
const idCon = (che: string, n: number) => `00000000-0000-4000-8000-0000${che}${String(n).padStart(4, "0")}`;
const casaN = (n: number) => idCon("aaaa", n);
const locazioneN = (n: number) => idCon("bbbb", n);
const personaN = (n: number) => idCon("cccc", n);
const incaricoN = (n: number) => idCon("dddd", n);
const societaN = (n: number) => idCon("eeee", n);
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let elena: Operatore;
let paola: Operatore;

const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint ?? errore.message;
};
const rifiutata = (istruzione: string) => prova.pool.query(istruzione).then(() => "accettata", vincolo);
const notte = (oggi: string, db: Pick<Database, "transaction"> = prova.db) => db.transaction((tx) => canoniDelMese.fai(tx, oggi));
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

type Casa = {
  canone?: number;
  oneri?: number;
  dal?: string;
  attivaDal?: string;
  parziali?: boolean;
  dovePaga?: "agenzia" | "bonifico-ee";
  firmata?: boolean;
  // Di chi è l'affitto: l'inquilino numero n, o la società numero n.
  inquilino?: number;
  societa?: boolean;
  agenzia?: string;
  proprietario?: string;
  daLavoro?: string;
};
async function creaCasa(n: number, c: Casa = {}) {
  const agenzia = c.agenzia ?? ID_AGENZIA;
  const proprietario = c.proprietario ?? ID_MARTA;
  const da = c.daLavoro ?? ID_SARA;
  const dal = c.dal ?? FEBBRAIO;
  await righe(
    `insert into casa (id, agenzia_id, via, civico, interno, comune, attiva_dal) values ($1, $2, 'Via del Pratello', $3, '2', 'Bologna', $4)`,
    [casaN(n), agenzia, String(n), c.attivaDal ?? "2027-01-25"],
  );
  await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(n), proprietario, agenzia]);
  await righe(
    `insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, dove_paga, indicata_persona_id, salvato_il, salvato_da_lavoro_id)
     values ($1, $2, $3, 1, 10, $4, true, $5, $6, '2020-01-01T09:00:00Z', $7)`,
    [incaricoN(n), casaN(n), agenzia, c.parziali ?? false, c.dovePaga ?? "agenzia", proprietario, da],
  );
  if (c.firmata ?? true) {
    await righe(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
       values ($1, $2, $3, $3, '2020-01-02', 'banco', $4)`,
      [incaricoN(n), agenzia, proprietario, da],
    );
  }
  await righe("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, $4, $5, $6, 5)", [
    locazioneN(n),
    casaN(n),
    agenzia,
    dal,
    c.canone ?? 85000,
    c.oneri ?? 6000,
  ]);
  const chi = c.inquilino ?? n;
  await righe("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Chiara', 'Monti') on conflict do nothing", [personaN(chi), agenzia]);
  if (c.societa) {
    await righe(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values ($1, $2, 'Studio Verdi S.a.s.', '07654325013', 'Via Irnerio', '5', 'Bologna')`,
      [societaN(chi), agenzia],
    );
    await righe(
      `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, '2021-01-01', 'visura-camerale', '2021-01-01')`,
      [societaN(chi), personaN(chi), agenzia],
    );
    await righe("insert into inquilino (locazione_id, societa_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(n), societaN(chi), agenzia, dal]);
  } else {
    await righe("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(n), personaN(chi), agenzia, dal]);
  }
}

// Il modulo come lo manda la pagina: i mesi con quanto mancava quando si è aperta, e l'importo scritto.
type Modulo = { casa?: number; chi?: number; modulo?: string; mesi?: [string, number][]; importo?: string; da?: Operatore; adesso?: Date; db?: Database };
const registra = ({ casa = 1, chi = casa, modulo = randomUUID(), mesi = [[FEBBRAIO, 91000]], importo = "910,00", da = sara, adesso = ADESSO, db = prova.db }: Modulo = {}) =>
  registraLIncasso(
    db,
    da,
    { personaId: personaN(chi), casaId: casaN(casa), modulo },
    { mesi: mesi.map(([mese, visto]) => `${mese}/${String(visto)}`), importo },
    adesso,
  );
const quanti = async () =>
  (
    await righe<{ incassi: number; parti: number; ricevute: number; fatti: number; totale: number }>(
      `select (select count(*)::int from incasso) as incassi, (select count(*)::int from parte_dell_incasso) as parti,
        (select count(*)::int from ricevuta) as ricevute, (select count(*)::int from fatto where tipo = 'incasso-registrato') as fatti,
        (select coalesce(sum(importo), 0)::int from incasso) as totale`,
    )
  )[0];
const UNO_SOLO = { incassi: 1, parti: 1, ricevute: 1, fatti: 1, totale: 91000 };
const NESSUNO = { incassi: 0, parti: 0, ricevute: 0, fatti: 0, totale: 0 };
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
const pagina = async (di: { casa?: number; chi?: number; modulo?: string; da?: Operatore } = {}) =>
  paginaDellIncasso(prova.db, di.da ?? sara, { personaId: personaN(di.chi ?? di.casa ?? 1), casaId: casaN(di.casa ?? 1), modulo: di.modulo ?? randomUUID() }, OGGI);
const daPagare = async (casa: number) => {
  const letta = await pagina({ casa });
  return letta && !letta.registrato ? letta.daPagare : null;
};
// Chi scrive nel database senza passare dall'app: un incasso con le sue parti e la sua ricevuta, in una transazione.
const nelDatabase = async (a: { id?: string; importo?: number; parti?: [string, number][]; ricevuta?: boolean; casa?: number; giorno?: string } = {}) => {
  const { id = randomUUID(), importo = 91000, parti = [[FEBBRAIO, 91000]], ricevuta = true, casa = 1, giorno = OGGI } = a;
  const c = await prova.pool.connect();
  try {
    await c.query("begin");
    await c.query(
      "insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id) values ($1, $2, $3, $4, $5, $6, 'contanti', 'banco', $7)",
      [id, locazioneN(casa), ID_AGENZIA, personaN(casa), giorno, importo, ID_SARA],
    );
    for (const [mese, quanto] of parti) {
      await c.query("insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select $1, id, $3 from canone_del_mese where mese = $2 and locazione_id = $4", [
        id,
        mese,
        quanto,
        locazioneN(1),
      ]);
    }
    if (ricevuta) await c.query("insert into ricevuta (incasso_id) values ($1)", [id]);
    await c.query("commit");
    return "accettata";
  } catch (e) {
    await c.query("rollback");
    return vincolo(e);
  } finally {
    c.release();
  }
};
const esiti = (tutti: EsitoIncasso[]) => tutti.map((e) => e.esito).sort();

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into persona (id, agenzia_id, nome, cognome) values ('${ID_NERI}', '${ID_ALTRA_AGENZIA}', 'Bruno', 'Neri');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri'), ('${ID_ELENA}', '${ID_AGENZIA}', 'Elena', 'Riva');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata)
       values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true), ('lavoro', '${ID_ELENA}', 'elena.riva@ee-esempio.it', true);`,
  );
  sara = await operatore(ID_SARA);
  elena = await operatore(ID_ELENA);
  paola = await operatore(ID_PAOLA);
});
// Ogni prova riparte dalla sola Via del Pratello con febbraio aperto a 910,00 €. Svuotare le tabelle non passa dai trigger
// delle righe.
beforeEach(async () => {
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, serie_delle_ricevute, societa cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'`);
  await creaCasa(1);
  await notte(FEBBRAIO);
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("l'incasso (storia 1, passi 2 e 3)", () => {
  test("un mese intero: l'incasso, la sua parte, la ricevuta n. 1 e il fatto nel quaderno, con chi, quando e da quale fonte", async () => {
    const modulo = randomUUID();
    expect(await registra({ modulo })).toEqual({ esito: "registrato" });
    expect(await quanti()).toEqual(UNO_SOLO);
    expect(await numeri()).toEqual(["1/2027"]);
    expect(await conti()).toEqual({ "2027-02": "91000/91000" });
    expect(
      await righe(
        `select id, persona_id as chi, societa_id as societa, giorno::text, importo, mezzo, fonte, da_lavoro_id as da, registrato_il as il from incasso`,
      ),
    ).toEqual([{ id: modulo, chi: personaN(1), societa: null, giorno: OGGI, importo: 91000, mezzo: "contanti", fonte: "banco", da: ID_SARA, il: ADESSO }]);
    expect(await righe("select voce, tipo, fonte, da_lavoro_id as da, locazione_id as locazione, incasso_id as incasso from fatto where tipo = 'incasso-registrato'")).toEqual([
      { voce: "canone", tipo: "incasso-registrato", fonte: "banco", da: ID_SARA, locazione: locazioneN(1), incasso: modulo },
    ]);
    const [oggi] = await righe<{ giorno: string }>("select (now() at time zone 'Europe/Rome')::date::text as giorno");
    expect((await laCoda(prova.db, sara, oggi?.giorno)).registrati[0]).toMatchObject({
      cosa: "Incasso registrato",
      dove: "Via del Pratello 1, int. 2, Bologna",
      a: `/lavoro/case/${casaN(1)}`,
    });
  });

  test("la pagina: febbraio da pagare, 910,00 €; dopo, l'incasso con il suo numero", async () => {
    const modulo = randomUUID();
    expect(await daPagare(1)).toEqual({
      chi: "Chiara Monti",
      via: "Via del Pratello",
      civico: "1",
      interno: "2",
      comune: "Bologna",
      inAgenzia: true,
      parziali: false,
      contantiOggi: 0,
      incassiDiOggi: [],
      mesi: [
        { mese: FEBBRAIO, scadenza: "2027-02-05", dovuto: 91000, pagato: 0, aperto: true },
        { mese: MARZO, scadenza: "2027-03-05", dovuto: 91000, pagato: 0, aperto: false },
      ],
    });
    await registra({ modulo });
    expect((await pagina({ modulo }))?.registrato).toMatchObject({
      chi: "Chiara Monti",
      importo: 91000,
      da: "Sara Bianchi",
      numero: 1,
      anno: 2027,
      parti: [{ mese: FEBBRAIO, importo: 91000, manca: 0 }],
    });
  });

  test("più mesi, una ricevuta sola divisa sui mesi; Sara può scegliere quale mese salda", async () => {
    await notte(MARZO);
    const due: [string, number][] = [[MARZO, 91000], [FEBBRAIO, 91000]];
    expect(await registra({ mesi: due, importo: "1.820,00", adesso: new Date("2027-03-02T09:00:00Z") })).toEqual({ esito: "registrato" });
    expect(await quanti()).toEqual({ incassi: 1, parti: 2, ricevute: 1, fatti: 1, totale: 182000 });
    expect(await conti()).toEqual({ "2027-02": "91000/91000", "2027-03": "91000/91000" });
    await creaCasa(2);
    await notte(MARZO);
    expect(await registra({ casa: 2, mesi: [[MARZO, 91000]], adesso: new Date("2027-03-02T09:00:00Z") })).toEqual({ esito: "registrato" });
    expect(await conti(2)).toEqual({ "2027-02": "0/91000", "2027-03": "91000/91000" });
  });

  test("il mese che viene, in anticipo: l'incasso lo apre con la regola della notte, che poi lo trova già fatto", async () => {
    expect(await registra({ mesi: [[FEBBRAIO, 91000], [MARZO, 91000]], importo: "1820" })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-02": "91000/91000", "2027-03": "91000/91000" });
    const primaDellaNotte = await righe("select id, mese::text, scadenza::text from canone_del_mese where locazione_id = $1 order by mese", [locazioneN(1)]);
    expect(await notte(MARZO)).toMatchObject({ quante: 0 });
    expect(await righe("select id, mese::text, scadenza::text from canone_del_mese where locazione_id = $1 order by mese", [locazioneN(1)])).toEqual(primaDellaNotte);
    // Oltre il mese che viene non si paga: aprile non è fra i mesi della pagina, e il server non lo apre.
    expect(await registra({ mesi: [["2027-04-01", 91000]] })).toEqual({ esito: "cambiato" });
    expect(Object.keys(await conti())).toEqual(["2027-02", "2027-03"]);
  });

  test("una società inquilina: chi paga è la società, dall'«Al banco» di chi la rappresenta", async () => {
    await creaCasa(2, { societa: true });
    await notte(FEBBRAIO);
    expect(await daPagare(2)).toMatchObject({ chi: "Studio Verdi S.a.s." });
    expect(await registra({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(await righe("select persona_id as persona, societa_id as societa from incasso")).toEqual([{ persona: null, societa: societaN(2) }]);
  });
});

describe("nessun doppio pagamento", () => {
  test("lo stesso modulo inviato due volte, o ricaricato, o tornando indietro: un incasso, una ricevuta, un numero", async () => {
    const modulo = randomUUID();
    // La risposta al primo invio si è persa: chi prova di nuovo riceve la stessa conferma.
    expect(await registra({ modulo })).toEqual({ esito: "registrato" });
    expect(await registra({ modulo })).toEqual({ esito: "registrato" });
    expect(await registra({ modulo, importo: "910", da: elena })).toEqual({ esito: "registrato" });
    expect(await quanti()).toEqual(UNO_SOLO);
    expect(await numeri()).toEqual(["1/2027"]);
  });

  test("dieci invii dello stesso modulo nello stesso istante: un incasso solo", async () => {
    const modulo = randomUUID();
    const tutti = await Promise.all(Array.from({ length: 10 }, () => registra({ modulo })));
    expect(esiti(tutti)).toEqual(Array.from({ length: 10 }, () => "registrato"));
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("due operatrici con due moduli per lo stesso mese: chi arriva seconda legge chi, quando e con quale ricevuta", async () => {
    const primo = randomUUID();
    const [prima, seconda] = await Promise.all([registra({ modulo: primo }), attesa(20).then(() => registra({ da: elena }))]);
    expect(prima).toEqual({ esito: "registrato" });
    expect(seconda).toEqual({
      esito: "gia-pagato",
      mesi: [{ mese: FEBBRAIO, chi: "Sara Bianchi", il: ADESSO.toISOString(), numero: 1, anno: 2027, modulo: primo, personaId: personaN(1) }],
    });
    expect(await quanti()).toEqual(UNO_SOLO);
    const insieme = await Promise.all(Array.from({ length: 6 }, () => registra({ da: elena })));
    expect(esiti(insieme)).toEqual(Array.from({ length: 6 }, () => "gia-pagato"));
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("la seconda aspetta la prima, e rilegge quanto manca davvero", async () => {
    let seconda: Promise<EsitoIncasso> = Promise.resolve({ esito: "non-trovata" });
    await prova.db.transaction(async (tx) => {
      expect(await registra({ db: tx as unknown as Database })).toEqual({ esito: "registrato" });
      seconda = registra({ da: elena });
      expect(await Promise.race([seconda, attesa(300)])).toBe("ferma");
    });
    expect((await seconda).esito).toBe("gia-pagato");
  });

  test("due incassi insieme su mesi diversi della stessa casa passano tutti e due, con due numeri", async () => {
    await notte(MARZO);
    const insieme = await Promise.all([registra(), registra({ mesi: [[MARZO, 91000]], da: elena })]);
    expect(esiti(insieme)).toEqual(["registrato", "registrato"]);
    expect(await quanti()).toEqual({ incassi: 2, parti: 2, ricevute: 2, fatti: 2, totale: 182000 });
    expect(await numeri()).toEqual(["1/2027", "2/2027"]);
  });

  test("lo stesso numero di modulo per un'altra casa non registra niente", async () => {
    await creaCasa(2);
    await notte(FEBBRAIO);
    const modulo = randomUUID();
    await registra({ modulo });
    expect(await registra({ casa: 2, modulo })).toEqual({ esito: "non-trovata" });
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("scritto nel database, anche due volte insieme: le parti di un mese non superano il dovuto", async () => {
    expect((await Promise.all([nelDatabase(), nelDatabase()])).sort()).toEqual(["accettata", "parte_dell_incasso_entro_il_dovuto"]);
    expect(await nelDatabase({ importo: 1, parti: [[FEBBRAIO, 1]] })).toBe("parte_dell_incasso_entro_il_dovuto");
    expect(await conti()).toEqual({ "2027-02": "91000/91000" });
  });

  test("scritto nel database: lo stesso numero di modulo, una parte che manca, una ricevuta che manca o un mese di un'altra casa non passano", async () => {
    await creaCasa(2);
    await notte(FEBBRAIO);
    expect(await nelDatabase({ parti: [[FEBBRAIO, 90999]] })).toBe("incasso_completo");
    expect(await nelDatabase({ parti: [] })).toBe("incasso_completo");
    expect(await nelDatabase({ ricevuta: false })).toBe("incasso_completo");
    expect(await nelDatabase({ casa: 2 })).toBe("parte_dell_incasso_valida");
    const id = randomUUID();
    expect(await nelDatabase({ id, importo: 50000, parti: [[FEBBRAIO, 50000]] })).toBe("accettata");
    expect(await nelDatabase({ id, importo: 41000, parti: [[FEBBRAIO, 41000]] })).toBe("incasso_pkey");
    expect(await rifiutata(`insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select '${id}', id, 1 from canone_del_mese where locazione_id = '${locazioneN(1)}'`)).toBe(
      "parte_dell_incasso_una_per_mese",
    );
    await notte(MARZO);
    expect(
      await rifiutata(`insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select '${id}', id, 1 from canone_del_mese where locazione_id = '${locazioneN(1)}' and mese = '${MARZO}'`),
    ).toBe("incasso_completo");
  });

  test("incassi, parti e ricevute non cambiano e non si cancellano", async () => {
    await registra();
    for (const tabella of ["incasso", "parte_dell_incasso", "ricevuta"]) {
      expect(await rifiutata(`update ${tabella} set id = id`)).toBe(`${tabella}_conservata`);
      expect(await rifiutata(`delete from ${tabella}`)).toBe(`${tabella}_conservata`);
    }
  });
});

describe("i numeri delle ricevute", () => {
  test("cento incassi insieme danno i numeri da 1 a 100, senza salti né doppioni", async () => {
    for (let n = 2; n <= 100; n += 1) await creaCasa(n);
    await notte(FEBBRAIO);
    const tutti = await Promise.all(Array.from({ length: 100 }, (_, n) => registra({ casa: n + 1, da: n % 2 ? sara : elena })));
    expect(new Set(esiti(tutti))).toEqual(new Set(["registrato"]));
    expect(await numeri()).toEqual(Array.from({ length: 100 }, (_, n) => `${String(n + 1)}/2027`));
  });

  test("un incasso che fallisce dopo aver preso il numero non lo brucia", async () => {
    await creaCasa(2);
    await notte(FEBBRAIO);
    await expect(
      prova.db.transaction(async (tx) => {
        expect(await registra({ db: tx as unknown as Database })).toEqual({ esito: "registrato" });
        throw new Error("il foglio non riesce");
      }),
    ).rejects.toThrow("il foglio non riesce");
    expect(await quanti()).toEqual(NESSUNO);
    await registra({ casa: 2 });
    expect(await numeri()).toEqual(["1/2027"]);
  });

  test("l'anno è quello del giorno a Roma: 31 dicembre alle 23:59 e 1° gennaio alle 00:01", async () => {
    await creaCasa(2, { dal: "2026-12-01", attivaDal: "2026-11-02" });
    await creaCasa(3, { dal: "2026-12-01", attivaDal: "2026-11-02" });
    await notte("2026-12-01");
    const dicembre: [string, number][] = [["2026-12-01", 91000]];
    expect(await registra({ casa: 2, mesi: dicembre, adesso: new Date("2026-12-31T22:59:00Z") })).toEqual({ esito: "registrato" });
    expect(await registra({ casa: 3, mesi: dicembre, adesso: new Date("2026-12-31T23:01:00Z") })).toEqual({ esito: "registrato" });
    expect(await righe("select r.numero, r.anno, i.giorno::text from ricevuta r join incasso i on i.id = r.incasso_id order by r.anno")).toEqual([
      { numero: 1, anno: 2026, giorno: "2026-12-31" },
      { numero: 1, anno: 2027, giorno: "2027-01-01" },
    ]);
  });

  test("due agenzie, due serie; chi inserisce la ricevuta non sceglie il numero", async () => {
    await creaCasa(2, { agenzia: ID_ALTRA_AGENZIA, proprietario: ID_NERI, daLavoro: ID_PAOLA });
    await notte(FEBBRAIO);
    expect(await registra()).toEqual({ esito: "registrato" });
    expect(await registra({ casa: 2, da: paola })).toEqual({ esito: "registrato" });
    expect(await righe("select agenzia_id as agenzia, numero, anno from ricevuta order by agenzia_id")).toEqual([
      { agenzia: ID_AGENZIA, numero: 1, anno: 2027 },
      { agenzia: ID_ALTRA_AGENZIA, numero: 1, anno: 2027 },
    ]);
    expect(await rifiutata("insert into ricevuta (incasso_id, agenzia_id, anno, numero) select id, agenzia_id, 2027, 77 from incasso")).toBe("ricevuta_una_per_incasso");
  });
});

describe("contanti da 5.000 € in su", () => {
  const grande = { canone: 600000, oneri: 0, parziali: true };
  const parte = (casa: number, importo: string, visto = 600000, altro: Modulo = {}) => registra({ casa, chi: 2, mesi: [[FEBBRAIO, visto]], importo, ...altro });
  const NO = (giaOggi: number) => ({ esito: "impedito", impedimento: { perche: "contanti", giaOggi } });

  test("4.999,99 € passano, 5.000,00 € no; il conto è della giornata, e il giorno dopo si ricomincia", async () => {
    await creaCasa(2, grande);
    await notte(FEBBRAIO);
    expect(await parte(2, "5000")).toEqual(NO(0));
    expect(await parte(2, "2000")).toEqual({ esito: "registrato" });
    expect(await parte(2, "1500", 400000)).toEqual({ esito: "registrato" });
    expect(await parte(2, "1500", 250000)).toEqual(NO(350000));
    expect(await parte(2, "1499,99", 250000)).toEqual({ esito: "registrato" });
    expect(await parte(2, "0,01", 100001)).toEqual(NO(499999));
    expect(await parte(2, "1.000,01", 100001, { adesso: new Date("2027-02-04T08:00:00Z") })).toEqual({ esito: "registrato" });
  });

  test("due case della stessa persona, da due computer insieme: una passa, l'altra no", async () => {
    await creaCasa(2, grande);
    await creaCasa(3, { ...grande, inquilino: 2 });
    await notte(FEBBRAIO);
    const insieme = await Promise.all([parte(2, "3000"), parte(3, "3000", 600000, { da: elena })]);
    expect(esiti(insieme)).toEqual(["impedito", "registrato"]);
    expect(insieme.find((e) => e.esito === "impedito")).toEqual(NO(300000));
    // Un'altra persona ha il suo conto.
    expect(await registra()).toEqual({ esito: "registrato" });
  });

  test("chi registra per la seconda casa della stessa persona aspetta la prima, e conta anche quei contanti", async () => {
    await creaCasa(2, grande);
    await creaCasa(3, { ...grande, inquilino: 2 });
    await notte(FEBBRAIO);
    let seconda: Promise<EsitoIncasso> = Promise.resolve({ esito: "non-trovata" });
    await prova.db.transaction(async (tx) => {
      expect(await parte(2, "3000", 600000, { db: tx as unknown as Database })).toEqual({ esito: "registrato" });
      seconda = parte(3, "3000", 600000, { da: elena });
      expect(await Promise.race([seconda, attesa(300)])).toBe("ferma");
    });
    expect(await seconda).toEqual(NO(300000));
  });

  test("scritti nel database, i contanti della giornata restano sotto la soglia, anche da due case insieme", async () => {
    await creaCasa(2, grande);
    await creaCasa(3, { ...grande, inquilino: 2 });
    await notte(FEBBRAIO);
    await parte(2, "3000");
    const inserisci = (importo: number) =>
      rifiutata(`insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id)
        values (gen_random_uuid(), '${locazioneN(2)}', '${ID_AGENZIA}', '${personaN(2)}', '${OGGI}', ${String(importo)}, 'contanti', 'banco', '${ID_SARA}')`);
    expect(await inserisci(200000)).toBe("incasso_contanti_del_giorno");
    // Sotto la soglia passa da qui, e si ferma solo perché gli mancano le parti e la ricevuta.
    expect(await inserisci(199999)).toBe("incasso_completo");
    let secondo: Promise<string> = Promise.resolve("");
    await prova.db.transaction(async (tx) => {
      expect(await parte(3, "1500", 600000, { db: tx as unknown as Database })).toEqual({ esito: "registrato" });
      secondo = inserisci(100000);
      expect(await Promise.race([secondo, attesa(300)])).toBe("ferma");
    });
    expect(await secondo).toBe("incasso_contanti_del_giorno");
  });
});

describe("gli acconti", () => {
  test("se l'incarico non li ammette, una somma più bassa non si registra", async () => {
    expect(await registra({ importo: "500" })).toEqual({ esito: "impedito", impedimento: { perche: "acconto", totale: 91000, mesi: [FEBBRAIO] } });
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("se li ammette, il mese resta aperto per il resto, che poi si salda; mai più del dovuto", async () => {
    await creaCasa(2, { parziali: true });
    await notte(FEBBRAIO);
    expect(await registra({ casa: 2, importo: "500" })).toEqual({ esito: "registrato" });
    expect(await conti(2)).toEqual({ "2027-02": "50000/91000" });
    expect((await daPagare(2))?.mesi[0]).toEqual({ mese: FEBBRAIO, scadenza: "2027-02-05", dovuto: 91000, pagato: 50000, aperto: true });
    expect(await registra({ casa: 2, mesi: [[FEBBRAIO, 41000]], importo: "410,01" })).toEqual({ esito: "impedito", impedimento: { perche: "troppo", totale: 41000 } });
    // Un modulo nuovo, nello stesso giorno, sa dell'incasso di prima; il giorno dopo no.
    expect((await daPagare(2))?.incassiDiOggi).toEqual([{ importo: 50000, numero: 1, anno: 2027 }]);
    expect(await paginaDellIncasso(prova.db, sara, { personaId: personaN(2), casaId: casaN(2), modulo: randomUUID() }, "2027-02-04")).toMatchObject({ daPagare: { incassiDiOggi: [] } });
    // La pagina di Elena era aperta da prima dell'acconto: rilegge quanto manca.
    expect(await registra({ casa: 2, importo: "910", da: elena })).toEqual({ esito: "cambiato" });
    expect(await registra({ casa: 2, mesi: [[FEBBRAIO, 41000]], importo: "410" })).toEqual({ esito: "registrato" });
    expect(await conti(2)).toEqual({ "2027-02": "91000/91000" });
    expect(await numeri()).toEqual(["1/2027", "2/2027"]);
  });

  test("senza un mese o con un importo che non si legge non si registra", async () => {
    expect(await registra({ mesi: [] })).toEqual({ esito: "impedito", impedimento: { perche: "nessun-mese" } });
    for (const importo of ["", "novecento", "-910", "0"]) expect(await registra({ importo })).toEqual({ esito: "impedito", impedimento: { perche: "importo" } });
    expect(await registraLIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo: randomUUID() }, { mesi: ["ieri", "2027-02-01", "/"], importo: "910" }, ADESSO)).toEqual({
      esito: "cambiato",
    });
    expect(await quanti()).toEqual(NESSUNO);
  });
});

describe("la correzione del canone e l'incasso", () => {
  const correggi = (campi: Record<string, string> = {}, { db = prova.db, casa = 1 }: { db?: Database; casa?: number } = {}) =>
    correggiIlCanone(db, sara, casaN(casa), { canone: "880,00", oneri: "60,00", giornoDiScadenza: "5", motivo: "copiato male dal contratto", versione: "1", ...campi }, OGGI);

  test("un mese già pagato non cambia, gli altri sì", async () => {
    await notte(MARZO);
    await registra();
    expect(await correggi()).toEqual({ esito: "corretta" });
    expect(await conti()).toEqual({ "2027-02": "91000/91000", "2027-03": "0/94000" });
  });

  test("un mese pagato in parte si corregge, e manca il resto della cifra giusta; se la cifra giusta è più bassa di quanto è arrivato resta com'era", async () => {
    await creaCasa(2, { parziali: true });
    await notte(MARZO);
    await registra({ casa: 2, importo: "500" });
    expect(await correggi({}, { casa: 2 })).toEqual({ esito: "corretta" });
    expect(await conti(2)).toEqual({ "2027-02": "50000/94000", "2027-03": "0/94000" });
    expect(await correggi({ canone: "420", versione: "2" }, { casa: 2 })).toEqual({ esito: "corretta" });
    expect(await conti(2)).toEqual({ "2027-02": "50000/94000", "2027-03": "0/48000" });
  });

  test("scritto nel database, un mese già pagato non si corregge", async () => {
    await registra();
    await correggi();
    const aMano = `insert into mese_corretto (canone_del_mese_id, versione_id) select k.id, v.id from canone_del_mese k join versione_del_canone v on v.locazione_id = k.locazione_id`;
    expect(await rifiutata(aMano)).toBe("mese_corretto_gia_pagato");
    expect(await conti()).toEqual({ "2027-02": "91000/91000" });
  });

  test("la correzione aspetta l'incasso in corso, e poi lascia il mese pagato com'era", async () => {
    let correzione: Promise<unknown> = Promise.resolve();
    await prova.db.transaction(async (tx) => {
      expect(await registra({ db: tx as unknown as Database })).toEqual({ esito: "registrato" });
      correzione = correggi();
      expect(await Promise.race([correzione, attesa(300)])).toBe("ferma");
    });
    expect(await correzione).toEqual({ esito: "corretta" });
    expect(await conti()).toEqual({ "2027-02": "91000/91000" });
  });

  test("l'incasso aspetta la correzione in corso, e poi rilegge la cifra nuova invece di registrare quella vecchia", async () => {
    let incasso: Promise<unknown> = Promise.resolve();
    await prova.db.transaction(async (tx) => {
      expect(await correggi({}, { db: tx as unknown as Database })).toEqual({ esito: "corretta" });
      incasso = registra();
      expect(await Promise.race([incasso, attesa(300)])).toBe("ferma");
    });
    expect(await incasso).toEqual({ esito: "cambiato" });
    expect(await quanti()).toEqual(NESSUNO);
    expect(await registra({ mesi: [[FEBBRAIO, 94000]], importo: "940" })).toEqual({ esito: "registrato" });
  });

  test("scritti nel database insieme, una correzione e un incasso si mettono in fila sul mese", async () => {
    await righe(
      `insert into versione_del_canone (locazione_id, versione, canone, oneri, giorno_di_scadenza, motivo, giorno, da_lavoro_id) values ($1, 2, 88000, 6000, 5, 'prova', $2, $3)`,
      [locazioneN(1), OGGI, ID_SARA],
    );
    // Chi corregge a mano tiene la transazione aperta; senza il blocco sul mese l'incasso leggerebbe 910,00 € di dovuto.
    let incasso: Promise<string> = Promise.resolve("");
    await prova.db.transaction(async (tx) => {
      await tx.execute("insert into mese_corretto (canone_del_mese_id, versione_id) select k.id, v.id from canone_del_mese k join versione_del_canone v on v.locazione_id = k.locazione_id");
      incasso = nelDatabase({ importo: 94000, parti: [[FEBBRAIO, 94000]] });
      expect(await Promise.race([incasso, attesa(300)])).toBe("ferma");
    });
    expect(await incasso).toBe("accettata");
    expect(await conti()).toEqual({ "2027-02": "94000/94000" });
  });
});

describe("chi non può, e dove non si paga in agenzia", () => {
  test("l'operatrice di un'altra agenzia non trova la casa e non registra niente", async () => {
    expect(await registra({ da: paola })).toEqual({ esito: "non-trovata" });
    expect(await pagina({ da: paola })).toBeNull();
    const modulo = randomUUID();
    await registra({ modulo });
    expect(await pagina({ da: paola, modulo })).toBeNull();
    expect(await registra({ da: paola, modulo })).toEqual({ esito: "non-trovata" });
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("chi non è inquilino di oggi di quella casa non paga: un'altra persona, chi è uscito, chi entra domani", async () => {
    await creaCasa(2);
    await notte(FEBBRAIO);
    expect(await registra({ casa: 1, chi: 2 })).toEqual({ esito: "non-trovata" });
    await righe("update inquilino set al = '2027-02-02' where locazione_id = $1", [locazioneN(1)]);
    expect(await registra()).toEqual({ esito: "non-trovata" });
    await righe("update inquilino set al = null, dal = '2027-02-04' where locazione_id = $1", [locazioneN(1)]);
    expect(await registra()).toEqual({ esito: "non-trovata" });
    expect(await registra({ casa: 1, modulo: "1" })).toEqual({ esito: "non-trovata" });
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("con il bonifico, senza le firme o prima dell'attivazione non si registra, nemmeno scrivendo nel database", async () => {
    await creaCasa(2, { dovePaga: "bonifico-ee" });
    await creaCasa(3, { firmata: false });
    await creaCasa(4);
    await notte(FEBBRAIO);
    await righe("update casa set attiva_dal = '2027-02-10' where id = $1", [casaN(4)]);
    for (const casa of [2, 3, 4]) {
      expect(await registra({ casa }), String(casa)).toEqual({ esito: "non-si-incassa" });
      expect(await daPagare(casa)).toMatchObject({ inAgenzia: false });
      expect(
        await rifiutata(`insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id)
          values (gen_random_uuid(), '${locazioneN(casa)}', '${ID_AGENZIA}', '${personaN(casa)}', '${OGGI}', 91000, 'contanti', 'banco', '${ID_SARA}')`),
      ).toBe("incasso_valido");
    }
    expect(await quanti()).toEqual(NESSUNO);
  });
});

describe("«Registra l'incasso» in cima ad «Al banco»", () => {
  const carta = async (chi: number, da = sara) => (await schedaDiAccesso(prova.db, da, personaN(chi), { oggi: OGGI }))?.perIncassare;
  const CASA = { casaId: casaN(8), via: "Via del Pratello", civico: "8", interno: "2", comune: "Bologna", societa: null };

  test("il mese più vecchio che manca, quanto manca e quanti altri; pagato tutto, resta la casa senza mese", async () => {
    await creaCasa(8, { dal: "2026-12-01", attivaDal: "2026-12-01", parziali: true });
    await notte(OGGI);
    expect(await carta(8)).toEqual([{ ...CASA, mese: { mese: "2026-12-01", scadenza: "2026-12-05", manca: 91000, pagato: 0 }, altri: 2 }]);
    await registra({ casa: 8, mesi: [["2026-12-01", 91000]], importo: "500" });
    expect(await carta(8)).toEqual([{ ...CASA, mese: { mese: "2026-12-01", scadenza: "2026-12-05", manca: 41000, pagato: 50000 }, altri: 2 }]);
    await registra({ casa: 8, mesi: [["2026-12-01", 41000], ["2027-01-01", 91000], [FEBBRAIO, 91000]], importo: "2230" });
    expect(await carta(8)).toEqual([{ ...CASA, mese: null, altri: 0 }]);
  });

  test("solo dove si incassa in agenzia: non con il bonifico, senza le firme, prima dell'attivazione o a chi non è inquilino di oggi", async () => {
    await creaCasa(8);
    await creaCasa(2, { dovePaga: "bonifico-ee" });
    await creaCasa(3, { firmata: false });
    await creaCasa(4, { attivaDal: "2027-02-10" });
    await creaCasa(5, { dal: "2027-02-10" });
    await notte(OGGI);
    expect((await carta(8))?.length).toBe(1);
    for (const n of [2, 3, 4, 5]) expect(await carta(n)).toEqual([]);
    await righe("update inquilino set al = '2027-02-02' where persona_id = $1", [personaN(8)]);
    expect(await carta(8)).toEqual([]);
  });

  test("chi rappresenta la società inquilina la trova con il nome della società", async () => {
    await creaCasa(8, { societa: true });
    await notte(OGGI);
    expect(await carta(8)).toEqual([{ ...CASA, societa: "Studio Verdi S.a.s.", mese: { mese: FEBBRAIO, scadenza: "2027-02-05", manca: 91000, pagato: 0 }, altri: 0 }]);
  });
});
