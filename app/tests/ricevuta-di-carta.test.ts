import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { laCoda } from "../src/lavoro/coda.server";
import { anteprimaDellIncasso, paginaDellIncasso, registraLIncasso } from "../src/lavoro/incasso.server";
import type { ParoleDellaRicevuta } from "../src/lavoro/ricevuta";
import { fileDellaRicevuta } from "../src/lavoro/ricevuta.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as typst from "../src/typst.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa as creaCasaIn, locazioneN, personaN, type Casa } from "./incassi";

// «Pagato con una ricevuta di carta» (pezzo 5, sessione 5e; docs/storie-di-prova.md, «Pezzo 5», storia 3; proposta 4 del
// ticket .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md): il giorno e il numero sono quelli del foglio,
// Connetto non dà un numero suo, e lo stesso foglio non si segna due volte. Solo dati inventati: Via del Pratello, entro il
// giorno 5, con l'affitto dal 1° novembre 2026.

vi.mock("../src/typst.server", async (originale) => {
  const vero = await originale<typeof typst>();
  return { ...vero, componi: vi.fn(vero.componi) };
});
const componi = vi.mocked(typst.componi);

const ADESSO = new Date("2027-01-08T09:05:00Z"); // le 10:05 di venerdì 8 gennaio 2027, a Roma
const OGGI = "2027-01-08";
const FOGLIO = "2027-01-07";
const DICEMBRE = "2026-12-01";
const GENNAIO = "2027-01-01";
const FEBBRAIO = "2027-02-01";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ELENA = "00000000-0000-4000-8000-000000000317";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_NERI = "00000000-0000-4000-8000-000000000310";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let elena: Operatore;
let paola: Operatore;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string };
  return errore.constraint ?? errore.message;
};
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { dal: "2026-11-01", attivaDal: "2026-11-20", canone: 70000, oneri: 5000, ...c });

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}

// Il modulo come lo manda la pagina. «carta: null» è un incasso al banco.
type Carta = { giorno: string; numero: string; blocchetto: string };
type Modulo = { casa?: number; chi?: number; modulo?: string; mesi?: [string, number][]; importo?: string; da?: Operatore; adesso?: Date; carta?: Partial<Carta> | null };
const campi = ({ mesi = [[DICEMBRE, 75000], [GENNAIO, 75000]], importo = "1.500,00", carta = {} }: Modulo) => ({
  mesi: mesi.map(([mese, visto]) => `${mese}/${String(visto)}`),
  importo,
  carta: carta && { giorno: FOGLIO, numero: "12", blocchetto: "", ...carta },
});
const registra = (m: Modulo = {}) =>
  registraLIncasso(
    prova.db,
    m.da ?? elena,
    { personaId: personaN(m.chi ?? m.casa ?? 1), casaId: casaN(m.casa ?? 1), modulo: m.modulo ?? randomUUID() },
    campi(m),
    m.adesso ?? ADESSO,
  );
const REGISTRATO = { esito: "registrato" };
const impedito = (perche: string, altro = {}) => ({ esito: "impedito", impedimento: { perche, ...altro } });
const incassi = () =>
  righe<{ fonte: string; giorno: string; il: Date; anno: number; numero: number | null; carta: number | null; blocchetto: string | null }>(
    `select i.fonte, i.giorno::text, i.registrato_il as il, r.anno, r.numero, r.carta, r.blocchetto from incasso i join ricevuta r on r.incasso_id = i.id order by i.registrato_il, r.carta`,
  );
const quanti = async () =>
  (
    await righe<Record<string, number>>(
      `select (select count(*)::int from incasso) as incassi, (select count(*)::int from ricevuta) as ricevute, (select count(*)::int from file_della_ricevuta) as file,
        (select count(*)::int from fatto where tipo = 'incasso-registrato') as fatti, (select count(*)::int from serie_delle_ricevute) as serie`,
    )
  )[0];
const NESSUNO = { incassi: 0, ricevute: 0, file: 0, fatti: 0, serie: 0 };
const UNO_SOLO = { incassi: 1, ricevute: 1, file: 1, fatti: 1, serie: 0 };

// Chi scrive nel database senza passare dall'app.
type Diretta = { casa?: number; giorno?: string; il?: string; fonte?: string; carta?: number | null; blocchetto?: string | null; file?: string[]; mese?: string; importo?: number };
const nelDatabase = async (a: Diretta = {}) => {
  const { casa = 1, giorno = FOGLIO, il = ADESSO.toISOString(), fonte = "piano-carta", carta = 12, blocchetto = null, file = ["pdf"], mese = GENNAIO, importo = 75000 } = a;
  const id = randomUUID();
  const c = await prova.pool.connect();
  try {
    await c.query("begin");
    await c.query(
      `insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il)
       values ($1, $2, $3, $4, $5, $6, 'contanti', $7, $8, $9)`,
      [id, locazioneN(casa), ID_AGENZIA, personaN(casa), giorno, importo, fonte, ID_SARA, il],
    );
    await c.query("insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select $1, id, $3 from canone_del_mese where mese = $2 and locazione_id = $4", [id, mese, importo, locazioneN(casa)]);
    await c.query("insert into ricevuta (incasso_id, carta, blocchetto) values ($1, $2, $3)", [id, carta, blocchetto]);
    await c.query("insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) select r.id, t, '%PDF-finto' from ricevuta r cross join unnest($2::text[]) t where r.incasso_id = $1", [id, file]);
    await c.query("commit");
    return "accettata";
  } catch (e) {
    await c.query("rollback");
    return vincolo(e);
  } finally {
    c.release();
  }
};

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
beforeEach(async () => {
  componi.mockClear();
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, serie_delle_ricevute, societa cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'`);
  await creaCasa(1);
  await notte(OGGI);
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("il foglio di carta (storia 3, passi 2 e 3)", () => {
  test("due mesi con un foglio solo: il giorno e il numero del foglio, chi l'ha segnato e quando; nel quaderno, dal piano carta", async () => {
    const modulo = randomUUID();
    expect(await registra({ modulo })).toEqual(REGISTRATO);
    expect(await incassi()).toEqual([{ fonte: "piano-carta", giorno: FOGLIO, il: ADESSO, anno: 2027, numero: null, carta: 12, blocchetto: null }]);
    expect(await quanti()).toEqual(UNO_SOLO);
    expect(await righe("select fonte, da_lavoro_id as da, incasso_id as incasso from fatto where tipo = 'incasso-registrato'")).toEqual([{ fonte: "piano-carta", da: ID_ELENA, incasso: modulo }]);
    expect(await righe("select k.mese::text, c.dovuto - c.pagato as manca from canone_del_mese k cross join lateral conto_del_mese(k.id) c order by 1")).toEqual([
      { mese: DICEMBRE, manca: 0 },
      { mese: GENNAIO, manca: 0 },
    ]);
    // Lo stesso modulo inviato di nuovo è lo stesso incasso.
    expect(await registra({ modulo })).toEqual(REGISTRATO);
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("il numero di Connetto non si muove: dopo due fogli di carta la prossima ricevuta è la n. 1", async () => {
    expect(await registra({ mesi: [[DICEMBRE, 75000]], importo: "750,00" })).toEqual(REGISTRATO);
    expect(await registra({ mesi: [[GENNAIO, 75000]], importo: "750,00", carta: { numero: "13" } })).toEqual(REGISTRATO);
    expect(await righe("select * from serie_delle_ricevute")).toEqual([]);
    expect(await registra({ mesi: [[FEBBRAIO, 75000]], importo: "750,00", carta: null })).toEqual(REGISTRATO);
    expect((await incassi()).map((i) => [i.numero, i.carta])).toEqual(expect.arrayContaining([[1, null], [null, 12], [null, 13]]));
  });

  test("una casa entrata in Connetto con il mese già pagato su carta, prima dell'attivazione", async () => {
    await creaCasa(2, { dal: "2026-06-01", attivaDal: "2027-01-04" });
    await notte(OGGI);
    expect(await registra({ casa: 2, mesi: [[GENNAIO, 75000]], importo: "750,00", carta: { giorno: "2027-01-02" } })).toEqual(REGISTRATO);
    expect(await incassi()).toMatchObject([{ giorno: "2027-01-02", carta: 12 }]);
  });

  test("la pagina dell'incasso dice il numero, il giorno del foglio e quando è stato segnato", async () => {
    const modulo = randomUUID();
    await registra({ modulo });
    expect(await paginaDellIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo }, OGGI)).toMatchObject({
      registrato: { giorno: FOGLIO, da: "Elena Riva", numero: null, anno: 2027, carta: 12, blocchetto: null, importo: 150000 },
    });
  });
});

describe("lo stesso foglio non si segna due volte (storia 3, passo 5)", () => {
  const GIA = {
    esito: "carta-gia-registrata",
    gia: { chi: "Elena Riva", il: ADESSO.toISOString(), numero: null, anno: 2027, carta: 12, blocchetto: null, paga: "Chiara Monti", mesi: [DICEMBRE, GENNAIO] },
  };
  test("la seconda operatrice legge chi, quando e per quali mesi, anche per un mese diverso o per un'altra casa", async () => {
    await creaCasa(2);
    await notte(OGGI);
    const modulo = randomUUID();
    await registra({ modulo });
    const suo = { gia: { ...GIA.gia, modulo, personaId: personaN(1), casaId: casaN(1) } };
    // Con la pagina aperta prima: gli stessi mesi.
    expect(await registra({ da: sara })).toMatchObject({ ...GIA, ...suo });
    expect(await registra({ da: sara, mesi: [[FEBBRAIO, 75000]], importo: "750,00" })).toMatchObject({ ...GIA, ...suo });
    expect(await registra({ da: sara, casa: 2 })).toMatchObject({ ...GIA, ...suo });
    // Il numero scritto in un altro modo è lo stesso numero.
    expect(await registra({ da: sara, casa: 2, carta: { numero: " 0012 " } })).toMatchObject(GIA);
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("da due computer nello stesso istante, per due case: uno passa, l'altro legge chi", async () => {
    await creaCasa(2);
    await notte(OGGI);
    const [prima, seconda] = await Promise.all([registra(), registra({ casa: 2, da: sara })]);
    expect([prima.esito, seconda.esito].sort()).toEqual(["carta-gia-registrata", "registrato"]);
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("scritto nel database, anche insieme, non passa", async () => {
    await creaCasa(2);
    await notte(OGGI);
    expect(await nelDatabase()).toBe("accettata");
    expect(await nelDatabase({ mese: DICEMBRE })).toBe("ricevuta_di_carta_unica");
    expect((await Promise.all([nelDatabase({ carta: 40 }), nelDatabase({ casa: 2, carta: 40 })])).sort()).toEqual(["parte_dell_incasso_entro_il_dovuto", "accettata"].sort());
    expect((await Promise.all([nelDatabase({ casa: 1, mese: DICEMBRE, carta: 41 }), nelDatabase({ casa: 2, mese: DICEMBRE, carta: 41 })])).sort()).toEqual(["accettata", "ricevuta_di_carta_unica"]);
  });

  // Non sappiamo ancora come ƎE numera il blocchetto: una ricevuta vera non deve essere rifiutata.
  test("il numero che riparte ogni anno passa da solo; quello che riparte a ogni blocchetto passa dicendo quale", async () => {
    await notte("2026-12-20");
    expect(await registra({ mesi: [[DICEMBRE, 75000]], importo: "750,00", carta: { giorno: "2026-12-30" } })).toEqual(REGISTRATO);
    expect(await registra({ mesi: [[GENNAIO, 75000]], importo: "750,00" })).toEqual(REGISTRATO);
    const febbraio = { mesi: [[FEBBRAIO, 75000]] as [string, number][], importo: "750,00" };
    expect(await registra(febbraio)).toMatchObject({ esito: "carta-gia-registrata" });
    expect(await registra({ ...febbraio, carta: { blocchetto: " b " } })).toEqual(REGISTRATO);
    expect((await incassi()).map((i) => [i.anno, i.carta, i.blocchetto])).toEqual(expect.arrayContaining([[2026, 12, null], [2027, 12, null], [2027, 12, "B"]]));
    // Lo stesso foglio, la seconda volta senza dire il blocchetto: si ferma e lo chiede.
    await creaCasa(2);
    await notte(OGGI);
    expect(await registra({ casa: 2, carta: { numero: "13", blocchetto: "B" } })).toEqual(REGISTRATO);
    expect(await registra({ ...febbraio, casa: 2, carta: { numero: "13" } })).toMatchObject({ esito: "carta-gia-registrata", gia: { carta: 13, blocchetto: "B" } });
  });

  test("due agenzie possono avere lo stesso numero", async () => {
    await creaCasa(3, { agenzia: ID_ALTRA_AGENZIA, proprietario: ID_NERI, daLavoro: ID_PAOLA });
    await notte(OGGI);
    await registra();
    expect(await registra({ casa: 3, da: paola })).toEqual(REGISTRATO);
  });
});

describe("che cosa non si registra", () => {
  test("un giorno nel futuro, prima che cominci l'affitto, che manca o che non esiste", async () => {
    expect(await registra({ carta: { giorno: "2027-01-09" } })).toEqual(impedito("giorno-dopo"));
    expect(await registra({ carta: { giorno: "2026-10-31" } })).toEqual(impedito("giorno-prima", { dal: "2026-11-01" }));
    for (const giorno of ["", "2027-02-30", "7 gennaio", "2027-13-01"]) expect(await registra({ carta: { giorno } })).toEqual(impedito("giorno-del-foglio"));
    // Il primo giorno dell'affitto e oggi passano.
    expect(await registra({ mesi: [[DICEMBRE, 75000]], importo: "750,00", carta: { giorno: "2026-11-01" } })).toEqual(REGISTRATO);
    expect(await registra({ mesi: [[GENNAIO, 75000]], importo: "750,00", carta: { giorno: OGGI } })).toEqual(REGISTRATO);
  });

  test("senza il numero, o con qualcosa che non è un numero", async () => {
    for (const numero of ["", " "]) expect(await registra({ carta: { numero } })).toEqual(impedito("numero-del-foglio", { manca: true }));
    for (const numero of ["0", "-3", "12/A", "dodici", "1,5", "12345678901"]) expect(await registra({ carta: { numero } })).toEqual(impedito("numero-del-foglio"));
    for (const blocchetto of ["A/1", "blocchetto lunghissimo"]) expect(await registra({ carta: { blocchetto } })).toEqual(impedito("blocchetto"));
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("scritto nel database: il giorno, il numero e il file sono controllati anche lì", async () => {
    expect(await nelDatabase({ giorno: "2027-01-09" })).toBe("incasso_giorno_del_foglio");
    expect(await nelDatabase({ giorno: "2026-10-31" })).toBe("incasso_valido");
    expect(await nelDatabase({ carta: null })).toBe("ricevuta_un_numero_solo");
    expect(await nelDatabase({ carta: 0 })).toBe("ricevuta_carta");
    expect(await nelDatabase({ blocchetto: "b" })).toBe("ricevuta_blocchetto");
    // Un incasso al banco ha il numero di Connetto, e nessun altro.
    expect(await nelDatabase({ fonte: "banco", giorno: OGGI, file: ["foglio", "pdf"] })).toBe("ricevuta_un_numero_solo");
    // Solo la copia in PDF: il foglio da firmare c'è già.
    expect(await nelDatabase({ file: [] })).toBe("incasso_completo");
    expect(await nelDatabase({ file: ["foglio"] })).toBe("incasso_completo");
    expect(await nelDatabase({ file: ["foglio", "pdf"] })).toBe("incasso_completo");
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("le stesse difese dell'incasso: un mese già pagato, una cifra che non torna, un'altra agenzia", async () => {
    await registra({ mesi: [[GENNAIO, 75000]], importo: "750,00", carta: null });
    expect(await registra({ da: sara })).toMatchObject({ esito: "gia-pagato", mesi: [{ mese: GENNAIO, numero: 1, carta: null }] });
    expect(await registra({ mesi: [[DICEMBRE, 75000]], importo: "700,00" })).toMatchObject(impedito("acconto"));
    expect(await registra({ da: paola })).toEqual({ esito: "non-trovata" });
  });
});

describe("i contanti da 5.000 € contano nel giorno scritto sul foglio", () => {
  const caro = { canone: 300000, oneri: 0 };
  const uno = (mese: string) => ({ mesi: [[mese, 300000]] as [string, number][], importo: "3.000,00" });
  beforeEach(async () => {
    await creaCasa(2, caro);
    await notte(OGGI);
  });

  test("due fogli dello stesso giorno superano la soglia, anche segnati in giorni diversi", async () => {
    expect(await registra({ casa: 2, ...uno(DICEMBRE) })).toEqual(REGISTRATO);
    expect(await registra({ casa: 2, ...uno(GENNAIO), carta: { numero: "13" }, adesso: new Date("2027-01-11T09:00:00Z") })).toEqual(
      impedito("contanti", { giaOggi: 300000, foglioDel: FOGLIO }),
    );
    expect(await nelDatabase({ casa: 2, importo: 300000, carta: 13 })).toBe("incasso_contanti_del_giorno");
  });

  test("due fogli di giorni diversi passano, anche segnati nello stesso momento, e non toccano i contanti di oggi", async () => {
    expect(await registra({ casa: 2, ...uno(DICEMBRE), carta: { giorno: "2027-01-05" } })).toEqual(REGISTRATO);
    expect(await registra({ casa: 2, ...uno(GENNAIO), carta: { numero: "13" } })).toEqual(REGISTRATO);
    expect(await registra({ casa: 2, ...uno(FEBBRAIO), carta: null })).toEqual(REGISTRATO);
  });
});

describe("la copia in PDF", () => {
  const scritta = () => componi.mock.calls.map(([c]) => c.dati as ParoleDellaRicevuta);
  test("un file solo, con la fascia decisa e tutti e due i mesi; senza marca e senza firma", async () => {
    await registra();
    expect(scritta()).toHaveLength(1);
    expect(scritta()[0]).toMatchObject({
      uso: "pdf",
      titolo: "Copia della ricevuta",
      numero: "di carta n.\u00a012",
      fascia: "Copia della ricevuta di carta n.\u00a012 del blocchetto, data in agenzia il 7 gennaio 2027. L'originale è il foglio firmato.",
      data: "7 gennaio 2027",
      mesi: [{ mese: "Dicembre 2026" }, { mese: "Gennaio 2027" }],
      pagato: "1.500,00 €",
      registrato: "Pagamento registrato da Elena Riva per ƎE l'8 gennaio 2027.",
      originale: null,
      registrata: "Registrata da Elena Riva l'8 gennaio 2027 alle 10:05.",
    });
    expect(await righe("select tipo from file_della_ricevuta")).toEqual([{ tipo: "pdf" }]);
  });

  test("si conserva com'è nata: identica, byte per byte, dopo un cambio del nome, della casa e del canone", async () => {
    await registra({ carta: { blocchetto: "A" } });
    expect(scritta()[0]?.fascia).toContain("n.\u00a012 del blocchetto A, data in agenzia");
    const [r] = await righe<{ id: string; impronta: string }>("select ricevuta_id as id, impronta from file_della_ricevuta");
    const prima = await fileDellaRicevuta(prova.db, sara, r?.id ?? "", "pdf");
    expect(prima?.contenuto.subarray(0, 5).toString()).toBe("%PDF-");
    await prova.pool.query("update persona set cognome = 'Cambiato' where id = $1", [personaN(1)]);
    await prova.pool.query("update casa set via = 'Via Cambiata' where id = $1", [casaN(1)]);
    const dopo = await fileDellaRicevuta(prova.db, sara, r?.id ?? "", "pdf");
    expect(prima && dopo && prima.contenuto.equals(dopo.contenuto)).toBe(true);
    expect(await prova.pool.query("update file_della_ricevuta set contenuto = 'altro'").then(() => "accettata", () => "rifiutata")).toBe("rifiutata");
    expect(await fileDellaRicevuta(prova.db, sara, r?.id ?? "", "foglio")).toBeNull();
    expect(await fileDellaRicevuta(prova.db, paola, r?.id ?? "", "pdf")).toBeNull();
  });

  test("prima di registrare, l'anteprima è già la copia; con un giorno impossibile non c'è", async () => {
    const di = { personaId: personaN(1), casaId: casaN(1) };
    const immagine = await anteprimaDellIncasso(prova.db, elena, di, campi({}), OGGI);
    expect(immagine?.subarray(1, 4).toString()).toBe("PNG");
    expect(scritta().at(-1)).toMatchObject({ uso: "pdf", numero: "di carta n.\u00a012", data: "7 gennaio 2027" });
    expect(await anteprimaDellIncasso(prova.db, elena, di, campi({ carta: { giorno: "2027-01-09" } }), OGGI)).toBeNull();
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("il nome di chi paga ha una lettera che non si stampa: si legge quale, e corretto il nome si registra", async () => {
    const [prima] = await righe<{ nome: string }>("select nome from persona where id = $1", [personaN(1)]);
    await prova.pool.query("update persona set nome = '李' where id = $1", [personaN(1)]);
    const modulo = randomUUID();
    expect(await registra({ modulo })).toMatchObject({ esito: "senza-ricevuta", nonSiStampa: "李" });
    expect(await quanti()).toEqual(NESSUNO);
    await prova.pool.query("update persona set nome = $2 where id = $1", [personaN(1), prima?.nome]);
    expect(await registra({ modulo })).toEqual(REGISTRATO);
  });

  test("se la copia non si fa, il foglio non è segnato e si può riprovare", async () => {
    componi.mockRejectedValueOnce(new typst.TypstNonRiuscito("TYPST_USCITA"));
    const modulo = randomUUID();
    expect(await registra({ modulo })).toMatchObject({ esito: "senza-ricevuta", nonSiStampa: null });
    expect(await quanti()).toEqual(NESSUNO);
    expect(await registra({ modulo })).toEqual(REGISTRATO);
  });
});

// «Incassi di oggi» sono i contanti arrivati oggi, da contare nella cassa: un foglio di ieri segnato oggi è lavoro di oggi,
// ma quei soldi sono di ieri (ARCHITECTURE.md, «Esiti della sessione 5e»).
describe("la coda", () => {
  // Il quaderno scrive l'ora vera: il giorno della coda è quello.
  const oggiDavvero = async () => (await righe<{ g: string }>("select (now() at time zone 'Europe/Rome')::date::text as g"))[0]?.g ?? "";
  test("un foglio di un altro giorno sta nel registrato di oggi, non fra gli incassi di oggi", async () => {
    const modulo = randomUUID();
    await registra({ modulo });
    const coda = await laCoda(prova.db, sara, await oggiDavvero());
    expect(coda.incassiDiOggi).toMatchObject({ quanti: 0, totale: "0,00 €" });
    // Di chi, quanto e di quale giorno: chi chiude la cassa deve capire senza aprirla che quei soldi non sono di oggi.
    const [chi] = await righe<{ nome: string }>("select nome || ' ' || cognome as nome from persona where id = $1", [personaN(1)]);
    expect(coda.registrati[0]).toMatchObject({
      cosa: `Ricevuta di carta registrata: ${chi?.nome ?? "?"}, 1.500,00 € ricevuti il 7 gennaio 2027`,
      dove: "Via del Pratello 1, int. 2, Bologna",
      chi: "Elena Riva",
    });
    expect(coda.registrati[0]?.a).toBe(`/lavoro/persone/${personaN(1)}/incasso?casa=${casaN(1)}&modulo=${modulo}`);
  });

  test("un foglio di oggi sta fra gli incassi di oggi, con il suo numero", async () => {
    const oggi = await oggiDavvero();
    await prova.pool.query("truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso cascade");
    await creaCasa(1, { dal: "2026-01-01", attivaDal: "2026-01-20" });
    await notte(oggi);
    const mese = `${oggi.slice(0, 7)}-01`;
    const [aperto] = await righe("select 1 from canone_del_mese where mese = $1", [mese]);
    expect(aperto).toBeDefined();
    expect(await registra({ mesi: [[mese, 75000]], importo: "750,00", carta: { giorno: oggi }, adesso: new Date(`${oggi}T12:00:00Z`) })).toEqual(REGISTRATO);
    expect((await laCoda(prova.db, sara, oggi)).incassiDiOggi).toMatchObject({ quanti: 1, totale: "750,00 €", elenco: [{ ricevuta: "di carta n.\u00a012" }] });
  });
});
