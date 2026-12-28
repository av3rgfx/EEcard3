import { randomUUID } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni, CARTELLA_MIGRAZIONI, type Database } from "../src/db.server";
import { aggiungiIlMese } from "../src/lavoro/mese-da-prima.server";
import { registraLArrivo, type ChiLoDice, type EsitoArrivo } from "../src/lavoro/arrivo.server";
import { laCoda } from "../src/lavoro/coda.server";
import { ilRiepilogo } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { giaPagato } from "../src/lavoro/incasso";
import { paginaDellIncasso, registraLIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto, viaDeiTigliDiPrima } from "./aiuto";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa as creaCasaIn, GLICINI, incassaIn, locazioneN, personaN, type ArrivoScritto, type Casa } from "./incassi";

// I soldi arrivati a chi possiede (pezzo 7, sessione 7a; docs/storie-di-prova.md, «Pezzo 7»; ticket
// .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md, «Prove da scrivere prima del codice»): lo stesso mese non
// si paga due volte, da un telefono, dal banco o scrivendo nel database; si conferma solo la cifra che si è vista; e di quei
// soldi ƎE non dà ricevuta, non fa consegna e non li conta in cassa. Solo dati inventati: Via del Pratello 1, int. 2, di Marta,
// con Chiara Monti dal 1° febbraio 2027, 1.200 € più 75 € di spese entro il 5, con bonifico sul conto di Marta.

const ADESSO = new Date("2027-02-03T08:42:00Z"); // le 9:42 di mercoledì 3 febbraio 2027, a Roma
const OGGI = "2027-02-03";
const [FEBBRAIO, MARZO, APRILE] = ["2027-02-01", "2027-03-01", "2027-04-01"] as const;
const DOVUTO = 127500;
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const [MARTA, PAOLO, GIORGIO] = [idDi("proprietario"), idDi("coproprietario"), idDi("proprietario di un'altra casa")];

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;

const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint ?? errore.message;
};
const rifiutata = (istruzione: string, valori: unknown[] = []) => prova.pool.query(istruzione, valori).then(() => "accettata", vincolo);
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const attesa = (ms: number) => new Promise<"ferma">((poi) => setTimeout(() => { poi("ferma"); }, ms));
async function operatore(id: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [id],
  );
  if (!chi) throw new Error(`nessun operatore ${id}`);
  return chi;
}

const DIRETTA: Casa = { canone: 120000, oneri: 7500, dovePaga: "bonifico-proprietario" };
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { ...DIRETTA, ...c });
// Scritto nel database senza passare dall'app: «accettata», o il vincolo che l'ha fermato.
const nelDatabase = (n: number, a: ArrivoScritto = {}) => arrivaIn(prova.pool, n, { parti: [[FEBBRAIO, DOVUTO]], ...a }).then(() => "accettata", vincolo);

// La conferma come la manda la pagina: i mesi con quanto mancava quando si è aperta; l'importo solo se è arrivato di meno.
// Se la prova non lo dice, la pagina si è aperta adesso: l'incarico è quello in vigore, e ai soldi già scritti si è risposto «Sono altri».
type Conferma = { casa?: number; da?: ChiLoDice; aChi?: string; modulo?: string; mesi?: [string, number][]; importo?: string; visti?: string[]; incarico?: string; rappresentante?: string; adesso?: Date; db?: Database };
async function conferma({ casa = 1, da = { personaId: MARTA }, aChi = MARTA, modulo = randomUUID(), mesi = [[FEBBRAIO, DOVUTO]], importo, visti, incarico, rappresentante, adesso = ADESSO, db = prova.db }: Conferma = {}) {
  const [aperta] = await righe<{ incarico: string; scritti: string[] }>(
    `select (select max(versione)::text from incarico where casa_id = $1) as incarico,
      array(select id::text from arrivo union all select id::text from incasso union all select id::text from consegna) as scritti`,
    [casaN(casa)],
  );
  const campi = { mesi: mesi.map(([mese, visto]) => `${mese}/${String(visto)}`), visti: visti ?? aperta?.scritti ?? [], incarico: incarico ?? aperta?.incarico ?? "", ...(importo !== undefined && { importo }), ...(rappresentante && { rappresentante }) };
  return registraLArrivo(db, da, { locazioneId: locazioneN(casa), aChiId: aChi, modulo }, campi, adesso);
}
const daSara = (come: "banco" | "telefono" | "email" = "telefono", chi = sara, accreditato = ""): ChiLoDice => ({ operatore: chi, verifica: { base: "detto", come, accreditato } });
const alBanco = (importo = "1275,00", visto = DOVUTO) =>
  registraLIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo: randomUUID() }, { mesi: [`${FEBBRAIO}/${String(visto)}`], importo }, ADESSO);

const quanti = async () =>
  (
    await righe(`select (select count(*)::int from arrivo) as arrivi, (select count(*)::int from incasso) as incassi, (select count(*)::int from parte_dell_incasso) as parti,
      (select count(*)::int from fatto where tipo = 'arrivo-registrato') as fatti, (select coalesce(sum(importo), 0)::int from parte_dell_incasso) as totale`)
  )[0];
// Un altro collegamento al database, con una transazione aperta: «conferma» la chiude. Se la prova si ferma prima, si annulla.
async function conUnAltro(fai: (c: { query: (testo: string, valori?: unknown[]) => Promise<unknown> }, chiudi: () => Promise<unknown>) => Promise<void>) {
  const c = await prova.pool.connect();
  try {
    await c.query("begin");
    await fai(c, () => c.query("commit"));
  } finally {
    await c.query("rollback");
    c.release();
  }
}
const NESSUNO = { arrivi: 0, incassi: 0, parti: 0, fatti: 0, totale: 0 };
const UNO_SOLO = { arrivi: 1, incassi: 0, parti: 1, fatti: 1, totale: DOVUTO };
const conti = async (casa = 1) =>
  Object.fromEntries(
    (
      await righe<{ mese: string; dovuto: number; pagato: number }>(
        "select k.mese::text, c.dovuto, c.pagato from canone_del_mese k cross join lateral conto_del_mese(k.id) c where k.locazione_id = $1 order by k.mese",
        [locazioneN(casa)],
      )
    ).map((k) => [k.mese.slice(0, 7), `${String(k.pagato)}/${String(k.dovuto)}`]),
  );
// Il modulo della consegna, tutto compilato, per quei soldi.
const DA_CONSEGNARE = (id: string) => ({ incassi: [id], visto: String(DOVUTO), fattura: "", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti" as const, contabile: "", conto: "", preferenza: "agenzia" as const });
const esiti = (tutti: { esito: string }[]) => tutti.map((e) => e.esito).sort();
// Confermato da Marta. Se l'ha scritto ƎE, «chi» dice chi; a un cliente, solo «ƎE».
const DA_MARTA = { mese: FEBBRAIO, il: ADESSO.toISOString(), importo: DOVUTO, aChi: "Marta Ferri", chi: null };

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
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

describe("i soldi arrivati a chi possiede", () => {
  test("Marta conferma dal telefono: l'arrivo, la sua parte e il fatto, con chi, quando e quanto aveva davanti", async () => {
    const modulo = randomUUID();
    expect(await conferma({ modulo })).toEqual({ esito: "registrato" });
    expect(await quanti()).toEqual(UNO_SOLO);
    expect(await conti()).toEqual({ "2027-02": "127500/127500" });
    expect(
      await righe(`select a.id, a.locazione_id as locazione, a.persona_id as persona, a.societa_id as societa, a.importo, a.fonte, a.da_lavoro_id as da, a.registrato_il as il,
        k.mese::text, p.importo as parte, p.mancava, p.incasso_id as incasso from arrivo a join parte_dell_incasso p on p.arrivo_id = a.id join canone_del_mese k on k.id = p.canone_del_mese_id`),
    ).toEqual([
      { id: modulo, locazione: locazioneN(1), persona: MARTA, societa: null, importo: DOVUTO, fonte: "piattaforma", da: null, il: ADESSO, mese: FEBBRAIO, parte: DOVUTO, mancava: DOVUTO, incasso: null },
    ]);
    expect(await righe("select voce, tipo, fonte, da_lavoro_id as da, locazione_id as locazione, arrivo_id as arrivo, il from fatto where arrivo_id is not null")).toEqual([
      { voce: "canone", tipo: "arrivo-registrato", fonte: "piattaforma", da: null, locazione: locazioneN(1), arrivo: modulo, il: ADESSO },
    ]);
  });

  test("Sara lo scrive dopo una telefonata: resta chi l'ha detto, come e chi l'ha scritto, e si legge nel registrato di oggi", async () => {
    expect(await conferma({ da: daSara("telefono") })).toEqual({ esito: "registrato" });
    expect(await righe("select persona_id as persona, fonte, da_lavoro_id as da from arrivo")).toEqual([{ persona: MARTA, fonte: "telefono", da: ID_SARA }]);
    expect(await righe("select fonte, da_lavoro_id as da from fatto where arrivo_id is not null")).toEqual([{ fonte: "telefono", da: ID_SARA }]);
    expect((await laCoda(prova.db, sara, OGGI)).registrati).toMatchObject([{ ora: "09:42", chi: "Sara Bianchi", cosa: "Soldi arrivati a chi possiede", dove: "Via del Pratello 1, int. 2, Bologna", a: `/lavoro/case/${casaN(1)}` }]);
  });

  test("niente ricevuta, consegna, cassa o contanti: la ricevuta dopo è la n. 1, e Marta non ha niente da ritirare", async () => {
    await creaCasa(2, { dovePaga: "agenzia", inquilino: 1 });
    await notte(FEBBRAIO);
    expect(await conferma()).toEqual({ esito: "registrato" });
    expect(await righe(`select (select count(*)::int from ricevuta) as ricevute, (select count(*)::int from file_della_ricevuta) as file, (select count(*)::int from serie_delle_ricevute) as serie,
      (select count(*)::int from consegna) as consegne, contanti_del_giorno('${personaN(1)}', null, '${OGGI}') as contanti`)).toEqual([{ ricevute: 0, file: 0, serie: 0, consegne: 0, contanti: 0 }]);
    const coda = await laCoda(prova.db, sara, OGGI);
    expect(coda.incassiDiOggi).toMatchObject({ quanti: 0, totale: "0,00 €" });
    expect(coda.consegne).toMatchObject({ quante: 0, elenco: [] });
    // Nemmeno scrivendo nel database: la ricevuta è di un incasso o di una consegna, e la consegna è di ciò che ƎE ha incassato.
    const [a] = await righe<{ id: string }>("select id from arrivo");
    await expect(prova.pool.query("insert into ricevuta (incasso_id, agenzia_id, anno, numero) values ($1, $2, 2027, 1)", [a?.id, ID_AGENZIA])).rejects.toThrow(/agenzia_id/);
    expect(await righe("select 1 from ricevuta")).toEqual([]);
    // Anche se intanto la casa paga in agenzia, e una consegna si potrebbe fare.
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-03");
    expect(await registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: randomUUID() }, DA_CONSEGNARE(a?.id ?? ""), ADESSO)).toMatchObject({ esito: "cambiato" });
    expect(await righe("select 1 from consegna")).toEqual([]);
    await incassaIn(prova.pool, 2, { chi: 1, parti: [[FEBBRAIO, DOVUTO]] });
    expect(await righe("select numero, anno from ricevuta")).toEqual([{ numero: 1, anno: 2027 }]);
    expect((await laCoda(prova.db, sara, OGGI)).consegne.quante).toBe(1);
  });

  test("più arrivi per lo stesso mese, uno di meno e il resto dopo; mai più di quanto manca", async () => {
    expect(await conferma({ importo: "500" })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-02": "50000/127500" });
    // La pagina rimasta aperta da prima dice ancora 1.275: si rilegge, con che cosa è arrivato intanto.
    expect(await conferma()).toEqual({ esito: "cambiato", mesi: [{ ...DA_MARTA, importo: 50000 }] });
    expect(await conferma({ mesi: [[FEBBRAIO, 77500]], importo: "775,01" })).toEqual({ esito: "impedito", impedimento: { perche: "troppo", totale: 77500, inPiu: 1 } });
    for (const importo of ["", "0", "-5", "cinquecento", "1.2.3"]) expect(await conferma({ mesi: [[FEBBRAIO, 77500]], importo }), importo).toEqual({ esito: "impedito", impedimento: { perche: "importo" } });
    expect(await conferma({ mesi: [] })).toEqual({ esito: "impedito", impedimento: { perche: "nessun-mese" } });
    expect(await conferma({ mesi: [[FEBBRAIO, 77500]], importo: "500,00", da: daSara() })).toEqual({ esito: "registrato" });
    expect(await conferma({ mesi: [[FEBBRAIO, 27500]] })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-02": "127500/127500" });
    expect(await righe("select importo, mancava from parte_dell_incasso order by mancava desc")).toEqual([
      { importo: 50000, mancava: 127500 },
      { importo: 50000, mancava: 77500 },
      { importo: 27500, mancava: 27500 },
    ]);
    expect(await conferma()).toMatchObject({ esito: "gia-pagato" });
    expect(await quanti()).toEqual({ arrivi: 3, incassi: 0, parti: 3, fatti: 3, totale: DOVUTO });
  });

  test("un bonifico solo per due mesi va prima al più vecchio, e apre il mese che viene", async () => {
    expect(await conferma({ mesi: [[MARZO, DOVUTO], [FEBBRAIO, DOVUTO]], importo: "2000" })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-02": "127500/127500", "2027-03": "72500/127500" });
    expect(await righe("select (select count(*)::int from arrivo) as arrivi, sum(importo)::int as totale, count(*)::int as parti from parte_dell_incasso")).toEqual([{ arrivi: 1, totale: 200000, parti: 2 }]);
    // Un mese spuntato a cui non arriva niente resta com'era; e più in là del mese che viene non si va.
    expect(await conferma({ mesi: [[APRILE, DOVUTO]] })).toEqual({ esito: "non-trovata" });
  });
});

describe("mai due volte", () => {
  test("dieci conferme nello stesso istante, da dieci pagine: una sola, e le altre leggono chi, quando e quanto", async () => {
    const tutte = await Promise.all(Array.from({ length: 10 }, (_, n) => conferma(n % 2 ? { da: daSara() } : {})));
    expect(esiti(tutte)).toEqual([...Array<string>(9).fill("gia-pagato"), "registrato"]);
    expect(await quanti()).toEqual(UNO_SOLO);
    expect(await conti()).toEqual({ "2027-02": "127500/127500" });
    const [scritto] = await righe<{ fonte: string }>("select fonte from arrivo");
    for (const [n, e] of tutte.entries()) {
      if (e.esito !== "gia-pagato") continue;
      const chi = n % 2 ? "Sara Bianchi" : "ƎE";
      expect(e.mesi).toEqual([{ ...DA_MARTA, chi: scritto?.fonte === "piattaforma" ? null : chi }]);
    }
  });

  test("la stessa pagina inviata cinque volte insieme, e ancora dopo una risposta persa: una sola, e sempre «registrato»", async () => {
    const modulo = randomUUID();
    expect(esiti(await Promise.all(Array.from({ length: 5 }, () => conferma({ modulo }))))).toEqual(Array<string>(5).fill("registrato"));
    expect(await conferma({ modulo })).toEqual({ esito: "registrato" });
    expect(await quanti()).toEqual(UNO_SOLO);
    // Lo stesso numero per un'altra casa, o detto da un altro, non è la stessa conferma.
    await creaCasa(2);
    await notte(FEBBRAIO);
    expect(await conferma({ modulo, casa: 2 })).toEqual({ esito: "non-trovata" });
    // Il modulo di Marta rimandato da chi lavora in agenzia non è la conferma di chi lavora: legge chi l'ha fatta.
    expect(await conferma({ modulo, da: daSara() })).toEqual({ esito: "gia-pagato", mesi: [DA_MARTA] });
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("lo stesso mese due volte nel modulo non è una pagina di Connetto: si rilegge", async () => {
    expect(await conferma({ mesi: [[FEBBRAIO, DOVUTO], [FEBBRAIO, DOVUTO]] })).toEqual({ esito: "cambiato", mesi: [] });
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("chi intanto ha venduto e rimanda lo stesso modulo non legge più niente, nemmeno se il database l'aveva fermato per il numero doppio", async () => {
    const modulo = randomUUID();
    expect(await conferma({ modulo })).toEqual({ esito: "registrato" });
    await righe("update proprieta set al = '2027-02-02' where casa_id = $1", [casaN(1)]);
    expect(await conferma({ modulo })).toEqual({ esito: "non-trovata" });
    const fermato = new Proxy(prova.db, { get: (db, che): unknown => (che === "transaction" ? () => Promise.reject(Object.assign(new Error("numero doppio"), { code: "23505" })) : Reflect.get(db, che)) });
    expect(await conferma({ modulo, db: fermato })).toEqual({ esito: "non-trovata" });
    await righe("update proprieta set al = null where casa_id = $1", [casaN(1)]);
    expect(await conferma({ modulo, db: fermato })).toEqual({ esito: "registrato" });
  });

  test("Sara scrive mentre Marta conferma: chi arriva secondo aspetta, poi legge chi è stato", async () => {
    let marta: Promise<EsitoArrivo> = Promise.resolve({ esito: "non-trovata" });
    await prova.db.transaction(async (tx) => {
      expect(await conferma({ da: daSara("email"), db: tx as unknown as Database })).toEqual({ esito: "registrato" });
      marta = conferma();
      expect(await Promise.race([marta, attesa(300)])).toBe("ferma");
    });
    // A Marta non si dice chi di ƎE l'ha scritto.
    expect(await marta).toEqual({ esito: "gia-pagato", mesi: [{ ...DA_MARTA, chi: "ƎE" }] });
    expect(await quanti()).toEqual(UNO_SOLO);
  });

  test("i contanti al banco e la conferma di Marta per lo stesso mese, insieme: uno solo dei due", async () => {
    // L'incarico cambia a febbraio: si pagava sul conto di Marta, dal 2 in agenzia. Per quel mese valgono tutti e due i posti.
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
    const tutti = await Promise.all(Array.from({ length: 8 }, (_, n) => (n % 2 ? alBanco() : conferma())));
    expect(esiti(tutti)).toEqual([...Array<string>(7).fill("gia-pagato"), "registrato"]);
    expect(await conti()).toEqual({ "2027-02": "127500/127500" });
    expect((await righe<{ n: number }>("select (select count(*) from arrivo)::int + (select count(*) from incasso)::int as n"))[0]?.n).toBe(1);
  });

  test("chi arriva secondo al banco legge che l'ha confermato Marta; e Marta che era in agenzia, senza il nome di chi c'era", async () => {
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
    await conferma({ importo: "275" });
    const piuTardi = new Date("2027-02-03T09:10:00Z");
    await conferma({ mesi: [[FEBBRAIO, 100000]], da: daSara(), adesso: piuTardi });
    const alTelefono = await alBanco();
    expect(alTelefono).toEqual({ esito: "gia-pagato", mesi: [{ ...DA_MARTA, il: piuTardi.toISOString(), importo: 100000, chi: "Sara Bianchi", base: "detto" }] });
    if (alTelefono.esito === "gia-pagato" && alTelefono.mesi[0]) expect(giaPagato(alTelefono.mesi[0], OGGI)).toBe("Febbraio è già pagato: Marta Ferri ha confermato 1.000,00 €, l'ha scritto Sara Bianchi alle 10:10.");

    await prova.pool.query("truncate arrivo, incasso cascade");
    await conferma();
    const dallaPagina = await alBanco();
    if (dallaPagina.esito === "gia-pagato" && dallaPagina.mesi[0]) expect(giaPagato(dallaPagina.mesi[0], "2027-02-04")).toBe("Febbraio è già pagato: Marta Ferri ha confermato 1.275,00 € il 3 febbraio alle 9:42.");
    expect(dallaPagina.esito).toBe("gia-pagato");

    await prova.pool.query("truncate arrivo, incasso cascade");
    expect(await alBanco()).toEqual({ esito: "registrato" });
    expect(await conferma()).toEqual({ esito: "gia-pagato", mesi: [{ ...DA_MARTA, aChi: null, chi: "ƎE" }] });
    expect(await conferma({ da: daSara() })).toEqual({ esito: "gia-pagato", mesi: [{ ...DA_MARTA, aChi: null, chi: "Sara Bianchi", ricevuta: { numero: expect.any(Number) as number, anno: 2027, carta: null, blocchetto: null } }] });
  });

  test("scritto nel database: niente oltre il dovuto, nemmeno da due collegamenti insieme o un pezzo alla volta", async () => {
    expect(await nelDatabase(1, { parti: [[FEBBRAIO, DOVUTO + 1]] })).toBe("parte_dell_incasso_entro_il_dovuto");
    expect(esiti((await Promise.all(Array.from({ length: 6 }, () => nelDatabase(1)))).map((esito) => ({ esito })))).toEqual(["accettata", ...Array<string>(5).fill("parte_dell_incasso_entro_il_dovuto")]);
    expect(await conti()).toEqual({ "2027-02": "127500/127500" });
    expect(await nelDatabase(1, { parti: [[FEBBRAIO, 1]] })).toBe("parte_dell_incasso_entro_il_dovuto");
    // Un incasso dopo l'arrivo, e un arrivo dopo l'incasso, passano dallo stesso conto.
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
    expect(await incassaIn(prova.pool, 1, { parti: [[FEBBRAIO, DOVUTO]] }).then(() => "accettata", vincolo)).toBe("parte_dell_incasso_entro_il_dovuto");
    await prova.pool.query("truncate arrivo, incasso cascade");
    await incassaIn(prova.pool, 1, { parti: [[FEBBRAIO, DOVUTO]] });
    expect(await nelDatabase(1)).toBe("parte_dell_incasso_entro_il_dovuto");
  });

  test("scritto nel database da due collegamenti: il secondo aspetta il primo sullo stesso mese, poi è rifiutato", async () => {
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
    for (const secondo of [() => nelDatabase(1), () => incassaIn(prova.pool, 1, { parti: [[FEBBRAIO, DOVUTO]] }).then(() => "accettata", vincolo)]) {
      await prova.pool.query("truncate arrivo, incasso cascade");
      await conUnAltro(async (primo, chiudi) => {
        const id = randomUUID();
        await primo.query("insert into arrivo (id, locazione_id, agenzia_id, persona_id, importo, fonte, registrato_il) values ($1, $2, $3, $4, $5, 'piattaforma', $6)", [id, locazioneN(1), ID_AGENZIA, MARTA, DOVUTO, ADESSO]);
        await primo.query("insert into parte_dell_incasso (arrivo_id, canone_del_mese_id, importo, mancava) select $1, id, $2, $2 from canone_del_mese where mese = $3", [id, DOVUTO, FEBBRAIO]);
        const dopo = secondo();
        expect(await Promise.race([dopo, attesa(300)])).toBe("ferma");
        await chiudi();
        expect(await dopo).toBe("parte_dell_incasso_entro_il_dovuto");
      });
      expect(await conti()).toEqual({ "2027-02": "127500/127500" });
    }
  });

  // Con «repeatable read» o «serializable» chi arriva secondo conta i soldi di quando ha cominciato, e non vede quelli del primo.
  test.each(["repeatable read", "serializable"])("scritto nel database con una fotografia vecchia dei conti (%s): il secondo è rifiutato", async (isolamento) => {
    for (const primo of ["arrivo", "incasso"]) {
      if (primo === "incasso") {
        await prova.pool.query("truncate arrivo, incasso cascade");
        await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-03");
      }
      await conUnAltro(async (vecchio, chiudi) => {
        await vecchio.query(`set transaction isolation level ${isolamento}`);
        await vecchio.query("select count(*) from parte_dell_incasso");
        await (primo === "arrivo" ? arrivaIn(prova.pool, 1, { parti: [[FEBBRAIO, DOVUTO]] }) : incassaIn(prova.pool, 1, { parti: [[FEBBRAIO, DOVUTO]] }));
        const id = randomUUID();
        await vecchio.query("insert into arrivo (id, locazione_id, agenzia_id, persona_id, importo, fonte, registrato_il) values ($1, $2, $3, $4, $5, 'piattaforma', $6)", [id, locazioneN(1), ID_AGENZIA, MARTA, DOVUTO, ADESSO]);
        const secondo = vecchio.query("insert into parte_dell_incasso (arrivo_id, canone_del_mese_id, importo, mancava) select $1, id, $2, $2 from canone_del_mese where mese = $3", [id, DOVUTO, FEBBRAIO]).then(chiudi);
        expect(await secondo.then(() => "accettata", vincolo)).toBe("conti_di_adesso");
      });
      expect(await conti()).toMatchObject({ "2027-02": "127500/127500" });
    }
    // Nemmeno il canone si corregge così: di un mese intanto pagato si richiederebbe la differenza.
    await prova.pool.query("truncate arrivo, incasso cascade");
    await conUnAltro(async (vecchio, chiudi) => {
      await vecchio.query(`set transaction isolation level ${isolamento}`);
      await vecchio.query("select count(*) from parte_dell_incasso");
      await incassaIn(prova.pool, 1, { parti: [[FEBBRAIO, DOVUTO]] });
      const corretto = vecchio
        .query(
          `with v as (insert into versione_del_canone (locazione_id, versione, canone, oneri, giorno_di_scadenza, motivo, giorno, da_lavoro_id) values ($1, 2, 200000, 7500, 5, 'copiato male', $2, $3) returning id)
           insert into mese_corretto (canone_del_mese_id, versione_id) select k.id, v.id from v, canone_del_mese k where k.mese = $4`,
          [locazioneN(1), OGGI, ID_SARA, FEBBRAIO],
        )
        .then(chiudi);
      expect(await corretto.then(() => "accettata", vincolo)).toBe("conti_di_adesso");
    });
    expect(await conti()).toMatchObject({ "2027-02": "127500/127500" });
  });

  test("lo stesso numero di modulo scritto due volte nel database è rifiutato", async () => {
    const id = randomUUID();
    expect(await nelDatabase(1, { id, parti: [[FEBBRAIO, 1000]] })).toBe("accettata");
    expect(await nelDatabase(1, { id, parti: [[FEBBRAIO, 1000]] })).toBe("arrivo_pkey");
  });
});

describe("si conferma solo la cifra che si è vista", () => {
  const correggi = (canone = "1000,00", db: Database = prova.db) =>
    correggiIlCanone(db, sara, casaN(1), { canone, oneri: "75,00", giornoDiScadenza: "5", motivo: "copiato male dal contratto", versione: "1" }, OGGI);

  test("il canone corretto dopo che la pagina si è aperta: niente si scrive, e si rileggono le cifre di adesso", async () => {
    expect(await correggi()).toEqual({ esito: "corretta" });
    expect(await conferma()).toEqual({ esito: "cambiato", mesi: [] });
    expect(await quanti()).toEqual(NESSUNO);
    expect(await conferma({ mesi: [[FEBBRAIO, 107500]] })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-02": "107500/107500" });
  });

  test("la correzione e la conferma insieme, nei due ordini: vince chi arriva prima, e i conti tornano", async () => {
    let dopo: Promise<EsitoArrivo> = Promise.resolve({ esito: "non-trovata" });
    await prova.db.transaction(async (tx) => {
      expect(await correggi("1000,00", tx as unknown as Database)).toEqual({ esito: "corretta" });
      dopo = conferma();
      expect(await Promise.race([dopo, attesa(300)])).toBe("ferma");
    });
    expect(await dopo).toEqual({ esito: "cambiato", mesi: [] });
    expect(await conti()).toEqual({ "2027-02": "0/107500" });

    // Al contrario: il mese confermato non si corregge più, gli altri sì.
    await prova.pool.query("truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso cascade");
    await creaCasa(1);
    await notte(MARZO);
    let correzione: Promise<unknown> = Promise.resolve();
    await prova.db.transaction(async (tx) => {
      expect(await conferma({ db: tx as unknown as Database })).toEqual({ esito: "registrato" });
      correzione = correggi();
      expect(await Promise.race([correzione, attesa(300)])).toBe("ferma");
    });
    expect(await correzione).toEqual({ esito: "corretta" });
    expect(await conti()).toEqual({ "2027-02": "127500/127500", "2027-03": "0/107500" });
  });

  test("scritto nel database con un'altra cifra davanti, o senza, è rifiutato", async () => {
    expect(await nelDatabase(1, { parti: [[FEBBRAIO, 100000, 100000]] })).toBe("parte_con_la_cifra_vista");
    expect(await nelDatabase(1, { parti: [[FEBBRAIO, 50000, 127499]] })).toBe("parte_con_la_cifra_vista");
    expect(
      await rifiutata(`with a as (insert into arrivo (id, locazione_id, agenzia_id, persona_id, importo, fonte, registrato_il)
          values (gen_random_uuid(), '${locazioneN(1)}', '${ID_AGENZIA}', '${MARTA}', ${String(DOVUTO)}, 'piattaforma', '${ADESSO.toISOString()}') returning id)
        insert into parte_dell_incasso (arrivo_id, canone_del_mese_id, importo) select a.id, k.id, ${String(DOVUTO)} from a, canone_del_mese k`),
    ).toMatch(/^parte_dell_arrivo_con_la_cifra_vista$|^parte_dell_incasso_valida$/);
    expect(await quanti()).toEqual(NESSUNO);
  });
});

// «Questi soldi li ho già contati?» per chi conferma dal suo conto (sessione 7e; scelta C del ticket): l'affitto è uguale ogni mese.
describe("gli stessi soldi, a ore o a giorni di distanza", () => {
  const il = (giorno: string, ora = "08:42") => new Date(`${giorno}T${ora}:00Z`);
  const scritti = async () => (await righe<{ id: string }>("select id from arrivo order by registrato_il")).map((a) => a.id);
  const altri = async () => (await righe<{ altri: boolean }>("select altri_soldi as altri from arrivo order by registrato_il")).map((a) => a.altri);

  test("febbraio confermato il 1° marzo, e il 6 marzo «Ricevuto» su marzo: prima dice che sono altri soldi, e la risposta resta scritta", async () => {
    await notte(MARZO);
    expect(await conferma({ adesso: il("2027-03-01") })).toEqual({ esito: "registrato" });
    const [febbraio = ""] = await scritti();
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], visti: [], adesso: il("2027-03-06") })).toEqual({
      esito: "altri-soldi",
      scritti: [{ id: febbraio, come: "confermati", giorno: "2027-03-01", scritto: "2027-03-01", importo: DOVUTO, mesi: [FEBBRAIO], locazioneId: locazioneN(1), aLui: true, daEE: false, base: null, fonte: "piattaforma", accreditato: null, altraCasa: null }],
    });
    expect(await conti()).toEqual({ "2027-02": "127500/127500", "2027-03": "0/127500" });
    // La risposta vale per i soldi che ha visto, non per altri qualunque.
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], visti: [randomUUID()], adesso: il("2027-03-06") })).toMatchObject({ esito: "altri-soldi" });
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], visti: [febbraio], adesso: il("2027-03-06") })).toEqual({ esito: "registrato" });
    expect(await altri()).toEqual([false, true]);
  });

  test("da 20 giorni in su, e in un altro mese, non si chiede niente: febbraio il 5 e marzo il 5", async () => {
    await notte(MARZO);
    expect(await conferma({ adesso: il("2027-02-05") })).toEqual({ esito: "registrato" });
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], visti: [], adesso: il("2027-02-24") })).toMatchObject({ esito: "altri-soldi" });
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], visti: [], adesso: il("2027-03-05") })).toEqual({ esito: "registrato" });
    expect(await altri()).toEqual([false, false]);
  });

  test("nello stesso mese del calendario, con la stessa cifra, si chiede anche dopo 20 giorni; con una cifra diversa no", async () => {
    await notte(MARZO);
    expect(await conferma({ adesso: il("2027-03-01") })).toEqual({ esito: "registrato" });
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], visti: [], adesso: il("2027-03-29") })).toMatchObject({ esito: "altri-soldi" });
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], importo: "900", visti: [], adesso: il("2027-03-29") })).toEqual({ esito: "registrato" });
  });

  test("«di meno, 500,00 €», e poi gli altri 775,00 €: si chiede sempre, anche due mesi dopo, da un altro telefono o da Sara", async () => {
    expect(await conferma({ importo: "500" })).toEqual({ esito: "registrato" });
    const [primi = ""] = await scritti();
    for (const adesso of [ADESSO, il("2027-02-04"), il("2027-04-20")]) {
      expect(await conferma({ mesi: [[FEBBRAIO, 77500]], visti: [], adesso })).toMatchObject({ esito: "altri-soldi", scritti: [{ id: primi, importo: 50000 }] });
      expect(await conferma({ mesi: [[FEBBRAIO, 77500]], visti: [], adesso, da: daSara() })).toMatchObject({ esito: "altri-soldi", scritti: [{ id: primi }] });
    }
    // Prima si guarda se sono gli stessi soldi, poi se sono troppi: chi li riscrive ne trova spesso troppi.
    expect(await conferma({ mesi: [[FEBBRAIO, 77500]], importo: "1275", visti: [] })).toMatchObject({ esito: "altri-soldi" });
    expect(await conferma({ mesi: [[FEBBRAIO, 77500]], visti: [primi] })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-02": "127500/127500" });
  });

  test("due telefoni con la stessa pagina, uno scrive «di meno»: l'altro non aggiunge gli stessi soldi", async () => {
    const [uno, due] = await Promise.all([conferma({ importo: "500", visti: [] }), conferma({ importo: "500", visti: [] })]);
    expect(esiti([uno, due])).toEqual(["cambiato", "registrato"]);
    // La pagina riletta dice 775,00 €: chi ci riscrive i suoi 500,00 € legge che ci sono già.
    expect(await conferma({ mesi: [[FEBBRAIO, 77500]], importo: "500", visti: [] })).toMatchObject({ esito: "altri-soldi", scritti: [{ importo: 50000, aLui: true }] });
    expect(await conti()).toEqual({ "2027-02": "50000/127500" });
  });

  test("i soldi che ƎE le ha mandato con bonifico, cambiando l'incarico in mezzo, non diventano il canone dopo", async () => {
    await creaCasa(2, { dovePaga: "agenzia", nonTrattenuto: true });
    await notte(MARZO);
    const incasso = await incassaIn(prova.pool, 2, { parti: [[FEBBRAIO, DOVUTO]], giorno: "2027-03-01" });
    const mandati = randomUUID();
    const letta = await paginaDellaConsegna(prova.db, sara, { casaId: casaN(2), modulo: mandati }, "2027-03-02");
    if (!letta || letta.registrata) throw new Error("La consegna non si apre");
    const [contabile] = await righe<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, '%PDF-finto') returning id", [casaN(2), ID_AGENZIA, ID_SARA]);
    const campi = { ...DA_CONSEGNARE(incasso), mezzo: "bonifico" as const, contabile: contabile?.id ?? "" };
    expect(await registraLaConsegna(prova.db, sara, { casaId: casaN(2), modulo: mandati }, { ...campi, visto: ilRiepilogo(letta.daConsegnare, campi).visto }, il("2027-03-02"))).toEqual({ esito: "registrato" });
    await cambiaDovePaga(prova.pool, 2, "bonifico-proprietario", "2027-03-01");
    expect(await conferma({ casa: 2, mesi: [[MARZO, DOVUTO]], visti: [], adesso: il("2027-03-06") })).toMatchObject({
      esito: "altri-soldi",
      scritti: [{ id: mandati, come: "mandati", giorno: "2027-03-02", importo: DOVUTO, mesi: [FEBBRAIO], aLui: true }],
    });
    expect(await conferma({ casa: 2, mesi: [[MARZO, DOVUTO]], visti: [mandati], adesso: il("2027-03-06") })).toEqual({ esito: "registrato" });
  });

  test("una parte già pagata in agenzia: il resto chiede se sono altri soldi, e non dice chi di ƎE l'ha scritta", async () => {
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
    const incasso = await incassaIn(prova.pool, 1, { parti: [[FEBBRAIO, 50000]] });
    const esito = await conferma({ mesi: [[FEBBRAIO, 77500]], visti: [] });
    expect(esito).toEqual({ esito: "altri-soldi", scritti: [{ id: incasso, come: "a-ee", giorno: OGGI, scritto: OGGI, importo: 50000, mesi: [FEBBRAIO], locazioneId: locazioneN(1), aLui: false, daEE: true, base: null, fonte: null, accreditato: null }] });
    expect(await conferma({ mesi: [[FEBBRAIO, 77500]], visti: [incasso] })).toEqual({ esito: "registrato" });
  });

  test("un mese di un affitto rifatto nella stessa casa: i soldi appena confermati per chi c'era prima si vedono", async () => {
    await righe("update inquilino set al = '2027-02-28' where locazione_id = $1", [locazioneN(1)]);
    await righe("update locazione set al = '2027-02-28' where id = $1", [locazioneN(1)]);
    const nuovo = randomUUID();
    await righe("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, '2027-03-01', 120000, 7500, 5)", [nuovo, casaN(1), ID_AGENZIA]);
    await righe("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-03-01')", [nuovo, GIORGIO, ID_AGENZIA]);
    await notte(MARZO);
    expect(await conferma({ adesso: il("2027-03-01") })).toEqual({ esito: "registrato" });
    const [incarico = { v: "" }] = await righe<{ v: string }>("select max(versione)::text as v from incarico where casa_id = $1", [casaN(1)]);
    const marzo = (visti: string[]) => registraLArrivo(prova.db, { personaId: MARTA }, { locazioneId: nuovo, aChiId: MARTA, modulo: randomUUID() }, { mesi: [`${MARZO}/${String(DOVUTO)}`], visti, incarico: incarico.v }, il("2027-03-06"));
    expect(await marzo([])).toMatchObject({ esito: "altri-soldi", scritti: [{ mesi: [FEBBRAIO], locazioneId: locazioneN(1) }] });
    expect(await marzo(await scritti())).toEqual({ esito: "registrato" });
  });

  test("i soldi di un'altra casa, o avuti da un altro proprietario per un altro mese, non fermano nessuno", async () => {
    await creaCasa(2);
    await notte(MARZO);
    expect(await conferma({ casa: 2 })).toEqual({ esito: "registrato" });
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), PAOLO, ID_AGENZIA]);
    expect(await conferma({ visti: [] })).toEqual({ esito: "registrato" });
    await cambiaDovePaga(prova.pool, 1, "bonifico-proprietario", "2027-02-20", PAOLO);
    expect(await conferma({ da: { personaId: PAOLO }, aChi: PAOLO, mesi: [[MARZO, DOVUTO]], visti: [], adesso: il("2027-02-21") })).toEqual({ esito: "registrato" });
  });
});

// Ciò che chi conferma ha letto (scelta B): non solo la cifra. Dove va il bonifico è scritto nella stessa pagina.
describe("l'incarico cambiato mentre la pagina era aperta", () => {
  test("niente si scrive e si dice dove va adesso il bonifico, anche se per quel mese chi conferma va ancora bene", async () => {
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), PAOLO, ID_AGENZIA]);
    await cambiaDovePaga(prova.pool, 1, "bonifico-proprietario", "2027-02-02", PAOLO);
    expect(await conferma({ incarico: "1" })).toEqual({ esito: "incarico-cambiato", dove: "bonifico-proprietario", aChi: "Paolo Gentile" });
    expect(await quanti()).toEqual(NESSUNO);
    // Riaperta la pagina, per febbraio lo può dire ancora: quel mese il canone andava a lei.
    expect(await conferma()).toEqual({ esito: "registrato" });
  });

  test("anche per un mese che adesso va a un altro, e anche se cambia solo dove si paga; a chi non c'entra non si dice", async () => {
    await notte(MARZO);
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-20");
    expect(await conferma({ incarico: "1", mesi: [[MARZO, DOVUTO]] })).toEqual({ esito: "incarico-cambiato", dove: "agenzia", aChi: "Marta Ferri" });
    expect(await conferma({ mesi: [[MARZO, DOVUTO]] })).toEqual({ esito: "non-trovata" });
    expect(await conferma({ incarico: "1", da: { personaId: GIORGIO }, aChi: GIORGIO })).toEqual({ esito: "non-trovata" });
    for (const incarico of ["", "0", "3", "uno"]) expect(await conferma({ incarico }), incarico).toMatchObject({ esito: "incarico-cambiato" });
  });

  test("il cambio dell'incarico e la conferma insieme: chi arriva dopo se ne accorge", async () => {
    let dopo: Promise<EsitoArrivo> = Promise.resolve({ esito: "non-trovata" });
    await conUnAltro(async (altro, chiudi) => {
      await altro.query("select 1 from casa where id = $1 for no key update", [casaN(1)]);
      dopo = conferma({ incarico: "1" });
      expect(await Promise.race([dopo, attesa(300)])).toBe("ferma");
      await altro.query(
        `with nuova as (insert into incarico (casa_id, agenzia_id, versione, parziali, dove_paga, indicata_persona_id, compenso_trattenuto, numero_visibile, salvato_da_lavoro_id, creato_il)
           select casa_id, agenzia_id, 2, true, dove_paga, indicata_persona_id, compenso_trattenuto, numero_visibile, salvato_da_lavoro_id, '2027-02-03T08:00:00Z' from incarico where casa_id = $1 returning *)
         insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
         select id, agenzia_id, $2, $2, '2027-02-03', 'banco', salvato_da_lavoro_id from nuova`,
        [casaN(1), MARTA],
      );
      await chiudi();
    });
    expect(await dopo).toMatchObject({ esito: "incarico-cambiato", aChi: "Marta Ferri" });
    expect(await quanti()).toEqual(NESSUNO);
  });
});

describe("chi può confermarlo", () => {
  const NO = { esito: "non-trovata" };

  test("solo la persona indicata per quel conto: non un altro proprietario, chi abita la casa, un altro cliente o un'altra agenzia", async () => {
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), PAOLO, ID_AGENZIA]);
    for (const chi of [PAOLO, GIORGIO, personaN(1)]) {
      expect(await conferma({ da: { personaId: chi }, aChi: chi })).toEqual(NO);
      // Nemmeno dicendo che i soldi sono arrivati a Marta: lo dice lei.
      expect(await conferma({ da: { personaId: chi } })).toEqual(NO);
      expect(await nelDatabase(1, { aChi: chi })).toBe("arrivo_a_chi_riceve_il_canone");
    }
    expect(await conferma({ da: daSara("telefono", paola) })).toEqual(NO);
    expect(await conferma({ da: daSara(), aChi: PAOLO })).toEqual(NO);
    for (const strano of ["", "non-un-codice", "' or 1=1 --"]) {
      expect(await conferma({ da: { personaId: strano }, aChi: strano })).toEqual(NO);
      expect(await registraLArrivo(prova.db, { personaId: MARTA }, { locazioneId: strano, aChiId: MARTA, modulo: randomUUID() }, { mesi: [`${FEBBRAIO}/127500`], visti: [], incarico: "1" }, ADESSO)).toEqual(NO);
      expect(await conferma({ modulo: strano })).toEqual(NO);
      expect(await registraLArrivo(prova.db, { personaId: MARTA }, { locazioneId: locazioneN(1), aChiId: MARTA, modulo: randomUUID() }, { mesi: [strano], visti: [], incarico: "1" }, ADESSO)).toEqual(NO);
    }
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("dove si paga a ƎE i soldi non arrivano a chi possiede, nemmeno scrivendo nel database", async () => {
    for (const [casa, dovePaga] of [[2, "agenzia"], [3, "bonifico-ee"]] as const) {
      await creaCasa(casa, { dovePaga });
      await notte(FEBBRAIO);
      expect(await conferma({ casa })).toEqual(NO);
      expect(await conferma({ casa, da: daSara() })).toEqual(NO);
      expect(await nelDatabase(casa)).toBe("arrivo_a_chi_riceve_il_canone");
    }
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("se il conto cambia a metà, un mese di prima vale ancora per chi era indicato, e uno di dopo no", async () => {
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), PAOLO, ID_AGENZIA]);
    await cambiaDovePaga(prova.pool, 1, "bonifico-proprietario", "2027-02-10", PAOLO);
    const dopo = new Date("2027-02-12T09:00:00Z");
    // Febbraio poteva arrivare all'uno o all'altro; marzo solo a Paolo.
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], adesso: dopo })).toEqual(NO);
    expect(await conferma({ importo: "500", adesso: dopo })).toEqual({ esito: "registrato" });
    expect(await conferma({ da: { personaId: PAOLO }, aChi: PAOLO, mesi: [[FEBBRAIO, 77500], [MARZO, DOVUTO]], adesso: dopo })).toEqual({ esito: "registrato" });
    expect(await conti()).toEqual({ "2027-02": "127500/127500", "2027-03": "127500/127500" });
  });

  // Una versione nuova dell'incarico, scritta qui il giorno «scritta» con le sue firme: da lì il conto è di Paolo.
  const contoAPaolo = async (scritta: string, firme: [diMarta: string, diPaolo: string] = [scritta, scritta]) => {
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), PAOLO, ID_AGENZIA]);
    await cambiaDovePaga(prova.pool, 1, "bonifico-proprietario", scritta, PAOLO);
    await prova.pool.query(`begin; set local session_replication_role = replica;
      update firma_dell_incarico set giorno = case per_persona_id when '${MARTA}' then '${firme[0]}'::date else '${firme[1]}' end where incarico_id in (select id from incarico where versione = 2); commit`);
  };

  test("una firma aggiunta dopo alla versione nuova non ridà il canone a chi era indicato prima", async () => {
    await contoAPaolo("2027-02-10");
    await notte(MARZO);
    const dopo = new Date("2027-03-12T09:00:00Z");
    const nonMarta = async () => {
      expect(await conferma({ mesi: [[MARZO, DOVUTO]], adesso: dopo })).toEqual(NO);
      expect(await nelDatabase(1, { parti: [[MARZO, DOVUTO]], il: dopo.toISOString() })).toBe("arrivo_a_chi_riceve_il_canone");
    };
    await nonMarta();
    // A marzo entra un terzo proprietario, che firma la stessa versione.
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-03-08')", [casaN(1), GIORGIO, ID_AGENZIA]);
    await righe(`insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
      select id, agenzia_id, $2, $2, '2027-03-10', 'banco', $3 from incarico where casa_id = $1 order by versione desc limit 1`, [casaN(1), GIORGIO, ID_SARA]);
    await nonMarta();
    expect(await conferma({ da: { personaId: PAOLO }, aChi: PAOLO, mesi: [[MARZO, DOVUTO]], adesso: dopo })).toEqual({ esito: "registrato" });
  });

  test("un foglio firmato a febbraio e scritto qui a marzo non toglie marzo a chi l'ha avuto, e gli toglie aprile", async () => {
    await contoAPaolo("2027-03-05", ["2027-02-24", "2027-02-26"]);
    await notte(MARZO);
    await notte(APRILE);
    const dopo = new Date("2027-04-12T09:00:00Z");
    expect(await conferma({ mesi: [[APRILE, DOVUTO]], adesso: dopo })).toEqual(NO);
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], adesso: dopo })).toEqual({ esito: "registrato" });
  });

  // I giorni si contano a Roma: alle 23:30 UTC del 1° marzo lì è già il 2, e il 1° il conto era ancora quello di Marta.
  test("la versione nuova scritta nella notte fra il 1° e il 2 del mese lascia quel mese a chi era indicato prima", async () => {
    await contoAPaolo("2027-03-02");
    await prova.pool.query("begin; set local session_replication_role = replica; update incarico set creato_il = '2027-03-01T23:30:00Z' where versione = 2; commit");
    await notte(MARZO);
    expect(await conferma({ mesi: [[MARZO, DOVUTO]], adesso: new Date("2027-03-12T09:00:00Z") })).toEqual({ esito: "registrato" });
  });

  // I giorni di confine, chiesti alla regola: ogni «prima di», «entro» e «dopo» della funzione ha il suo caso.
  test.each<[che: string, prima: { dal?: string; al?: string; attivaDal?: string; nuovoConto?: string }, mese: string, giorno: string, puo: boolean]>([
    ["conto nuovo scritto il 1° marzo: marzo non è più di Marta", { nuovoConto: "2027-03-01" }, MARZO, "2027-03-12", false],
    ["conto nuovo scritto il 1° marzo: febbraio resta di Marta", { nuovoConto: "2027-03-01" }, FEBBRAIO, "2027-03-12", true],
    ["comprata il 1° marzo: febbraio no", { dal: "2027-03-01" }, FEBBRAIO, "2027-03-12", false],
    ["comprata il 28 febbraio: febbraio sì", { dal: "2027-02-28" }, FEBBRAIO, "2027-03-12", true],
    ["aggiunta e attivata lo stesso giorno: anche i mesi di prima", { dal: "2027-01-25", attivaDal: "2027-01-25" }, "2026-12-01", "2027-02-12", true],
    ["aggiunta il giorno dopo l'attivazione: i mesi di prima no", { dal: "2027-01-26", attivaDal: "2027-01-25" }, "2026-12-01", "2027-02-12", false],
    ["comprata da domani: oggi no", { dal: "2027-03-13" }, MARZO, "2027-03-12", false],
    ["l'ultimo giorno di chi vende: sì", { al: "2027-03-12" }, MARZO, "2027-03-12", true],
    ["il giorno dopo la vendita: no", { al: "2027-03-12" }, MARZO, "2027-03-13", false],
  ])("chi può ricevere, ai confini: %s", async (_che, { dal, al, attivaDal, nuovoConto }, mese, giorno, puo) => {
    if (nuovoConto) await contoAPaolo(nuovoConto);
    await righe("update proprieta set dal = coalesce($2::date, dal), al = $3 where casa_id = $1 and persona_id = $4", [casaN(1), dal ?? null, al ?? null, MARTA]);
    if (attivaDal) await righe("update casa set attiva_dal = $2 where id = $1", [casaN(1), attivaDal]);
    expect(await righe("select puo_ricevere_il_canone($1, $2, $3, null, $4) as puo", [casaN(1), mese, MARTA, giorno])).toEqual([{ puo }]);
  });

  test("con l'incarico non firmato nessuno può dirlo", async () => {
    await creaCasa(2, { firmata: false });
    await notte(FEBBRAIO);
    expect(await conferma({ casa: 2 })).toEqual(NO);
    expect(await nelDatabase(2)).toBe("arrivo_a_chi_riceve_il_canone");
  });

  test("chi ha venduto non conferma più; chi ha comprato conferma dal suo primo mese, mai uno di prima", async () => {
    await notte(MARZO);
    await righe("update proprieta set al = '2027-02-20' where casa_id = $1", [casaN(1)]);
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-02-21')", [casaN(1), GIORGIO, ID_AGENZIA]);
    await cambiaDovePaga(prova.pool, 1, "bonifico-proprietario", "2027-02-21", GIORGIO);
    const dopo = new Date("2027-03-02T09:00:00Z");
    expect(await conferma({ adesso: dopo })).toEqual(NO);
    expect(await nelDatabase(1, { il: dopo.toISOString() })).toBe("arrivo_a_chi_riceve_il_canone");
    expect(await conferma({ da: { personaId: GIORGIO }, aChi: GIORGIO, mesi: [[MARZO, DOVUTO]], adesso: dopo })).toEqual({ esito: "registrato" });
    expect(await righe(`select puo_ricevere_il_canone($1, '2027-01-01', $2, null, '2027-03-02') as gennaio, puo_ricevere_il_canone($1, '2027-02-01', $2, null, '2027-03-02') as febbraio`, [casaN(1), GIORGIO])).toEqual([
      { gennaio: false, febbraio: true },
    ]);
  });

  test("per una società conferma chi la rappresenta quel giorno; chi la rappresentava prima no", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await notte(FEBBRAIO);
    expect(await conferma({ casa: 2, aChi: GLICINI, da: { personaId: GIORGIO } })).toEqual(NO);
    expect(await conferma({ casa: 2, aChi: GLICINI, importo: "500" })).toEqual({ esito: "registrato" });
    expect(await righe("select persona_id as persona, societa_id as societa, rappresentante_id as rappresentante from arrivo")).toEqual([{ persona: null, societa: GLICINI, rappresentante: GLICINI }]);
    // Da domani la rappresenta Giorgio.
    await righe("update rappresentante set al = '2027-02-03' where id = $1", [GLICINI]);
    const DI_GIORGIO = randomUUID();
    await righe("insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, $4, '2027-02-04', 'visura-camerale', '2027-02-04')", [DI_GIORGIO, GLICINI, GIORGIO, ID_AGENZIA]);
    const domani = new Date("2027-02-04T09:00:00Z");
    expect(await conferma({ casa: 2, aChi: GLICINI, mesi: [[FEBBRAIO, 77500]], adesso: domani })).toEqual(NO);
    expect(await nelDatabase(2, { societa: { id: GLICINI, rappresentante: GLICINI }, parti: [[FEBBRAIO, 77500]], il: domani.toISOString() })).toBe("arrivo_del_rappresentante_di_quel_giorno");
    // Chi la rappresenta adesso legge il nome della società, non quello di chi c'era prima; Sara legge anche chi l'ha scritto.
    expect(await conferma({ casa: 2, aChi: GLICINI, da: { personaId: GIORGIO }, adesso: domani })).toEqual({ esito: "cambiato", mesi: [{ ...DA_MARTA, importo: 50000, aChi: "Glicini Immobiliare S.r.l." }] });
    expect(await conferma({ casa: 2, aChi: GLICINI, da: daSara("banco"), rappresentante: DI_GIORGIO, mesi: [[FEBBRAIO, 77500]], adesso: domani })).toEqual({ esito: "registrato" });
    expect(await righe("select rappresentante_id as rappresentante from arrivo order by registrato_il desc limit 1")).toEqual([{ rappresentante: DI_GIORGIO }]);
  });

  test("se oggi nessuno rappresenta la società, Sara legge perché; a chi la rappresentava si risponde come se non ci fosse", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await notte(FEBBRAIO);
    await righe("update rappresentante set al = '2027-02-02' where id = $1", [GLICINI]);
    expect(await conferma({ casa: 2, aChi: GLICINI, da: daSara() })).toEqual({ esito: "senza-rappresentante" });
    expect(await conferma({ casa: 2, aChi: GLICINI })).toEqual(NO);
    expect(await quanti()).toEqual(NESSUNO);
    // Se il mese è già pagato legge quello, e un mese che non c'è resta «non trovata»: sistemare la società non servirebbe.
    expect(await conferma({ casa: 2, aChi: GLICINI, da: daSara(), mesi: [["2026-01-01", DOVUTO]] })).toEqual(NO);
    await prova.pool.query(`begin; set local session_replication_role = replica;
      with i as (insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il) values (gen_random_uuid(), '${locazioneN(2)}', '${ID_AGENZIA}', '${personaN(2)}', '${OGGI}', ${String(DOVUTO)}, 'contanti', 'banco', '${ID_SARA}', '${ADESSO.toISOString()}') returning id)
      insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select i.id, k.id, ${String(DOVUTO)} from i, canone_del_mese k where k.mese = '${FEBBRAIO}' and k.locazione_id = '${locazioneN(2)}'; commit`);
    expect(await conferma({ casa: 2, aChi: GLICINI, da: daSara() })).toMatchObject({ esito: "gia-pagato" });
  });

  test("la vendita o il cambio di chi rappresenta, a metà: la conferma aspetta, poi rilegge se può ancora", async () => {
    await conUnAltro(async (vendita, chiudi) => {
      await vendita.query("select 1 from casa where id = $1 for no key update", [casaN(1)]);
      await vendita.query("update proprieta set al = '2027-02-02' where casa_id = $1", [casaN(1)]);
      const marta = conferma();
      expect(await Promise.race([marta, attesa(300)])).toBe("ferma");
      await chiudi();
      expect(await marta).toEqual(NO);
    });

    await creaCasa(2, { dellaSocieta: true });
    await notte(FEBBRAIO);
    await conUnAltro(async (cambio, chiudi) => {
      await cambio.query("select 1 from societa where id = $1 for no key update", [GLICINI]);
      await cambio.query("update rappresentante set al = '2027-02-02' where id = $1", [GLICINI]);
      const perLaGlicini = conferma({ casa: 2, aChi: GLICINI });
      expect(await Promise.race([perLaGlicini, attesa(300)])).toBe("ferma");
      await chiudi();
      expect(await perLaGlicini).toEqual(NO);
    });
    // Anche scrivendo nel database, senza il blocco dell'app.
    await prova.pool.query("begin; set local session_replication_role = replica; update rappresentante set al = null; commit");
    await conUnAltro(async (cambio, chiudi) => {
      await cambio.query("select 1 from societa where id = $1 for no key update", [GLICINI]);
      await cambio.query("update rappresentante set al = '2027-02-02' where id = $1", [GLICINI]);
      const scritto = nelDatabase(2, { societa: { id: GLICINI, rappresentante: GLICINI } });
      expect(await Promise.race([scritto, attesa(300)])).toBe("ferma");
      await chiudi();
      expect(await scritto).toBe("arrivo_del_rappresentante_di_quel_giorno");
    });
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("un mese da prima di Connetto lo scrive solo ƎE, e a chi possiede si risponde come se non ci fosse", async () => {
    await prova.pool.query("begin; set local session_replication_role = replica; update canone_del_mese set aggiunto_il = '2027-02-02'; commit");
    expect(await conferma()).toEqual(NO);
    expect(await conferma({ da: daSara() })).toEqual({ esito: "registrato" });
    expect(await conferma()).toEqual(NO);
  });

  // In Connetto chi possiede c'è dal giorno in cui si aggiunge, poco prima che la casa sia attiva: non è il giorno in cui ha comprato.
  test("un mese aggiunto di prima che la casa fosse in Connetto lo scrive ƎE per chi la possedeva già, non per chi ha comprato dopo", async () => {
    const DICEMBRE = "2026-12-01";
    await creaCasa(2, { dal: "2026-10-01" });
    await righe("update proprieta set dal = '2027-01-24' where casa_id = $1", [casaN(2)]);
    await notte(FEBBRAIO);
    expect(await aggiungiIlMese(prova.db, sara, casaN(2), { mese: DICEMBRE, canone: "1200", oneri: "75" }, ADESSO)).toEqual({ esito: "aggiunto" });
    expect(await conferma({ casa: 2, mesi: [[DICEMBRE, DOVUTO]] })).toEqual(NO);
    expect(await conferma({ casa: 2, mesi: [[DICEMBRE, DOVUTO]], importo: "500", da: daSara() })).toEqual({ esito: "registrato" });
    // A febbraio la compra Giorgio.
    await righe("update proprieta set al = '2027-02-20' where casa_id = $1", [casaN(2)]);
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-02-21')", [casaN(2), GIORGIO, ID_AGENZIA]);
    await cambiaDovePaga(prova.pool, 2, "bonifico-proprietario", "2027-02-21", GIORGIO);
    const dopo = new Date("2027-03-02T09:00:00Z");
    expect(await conferma({ casa: 2, aChi: GIORGIO, mesi: [[DICEMBRE, 77500]], da: daSara(), adesso: dopo })).toEqual(NO);
    expect(await nelDatabase(2, { aChi: GIORGIO, parti: [[DICEMBRE, 77500]], il: dopo.toISOString() })).toBe("arrivo_a_chi_riceve_il_canone");
  });

  test("una casa non ancora attiva quel giorno non ha arrivi", async () => {
    await righe("update casa set attiva_dal = '2027-02-10' where id = $1", [casaN(1)]);
    expect(await conferma()).toEqual(NO);
    expect(await conferma({ da: daSara() })).toEqual(NO);
    expect(await nelDatabase(1)).toBe("arrivo_valido");
  });
});

describe("l'arrivo nel database", () => {
  test("arrivi e parti non cambiano e non si cancellano, e le parti fanno il totale", async () => {
    await conferma();
    for (const tabella of ["arrivo", "parte_dell_incasso"]) {
      expect(await rifiutata(`update ${tabella} set importo = 1`)).toBe(`${tabella}_conservata`);
      expect(await rifiutata(`delete from ${tabella}`)).toBe(`${tabella}_conservata`);
    }
    expect(await rifiutata("update arrivo set registrato_il = now()")).toBe("arrivo_conservata");
    await notte(MARZO);
    expect(await nelDatabase(1, { parti: [[MARZO, 50000]], importo: 50001 })).toBe("arrivo_completo");
    expect(await nelDatabase(1, { parti: [], importo: 50000 })).toBe("arrivo_completo");
    // Una parte aggiunta dopo, a un arrivo già scritto.
    expect(await rifiutata("insert into parte_dell_incasso (arrivo_id, canone_del_mese_id, importo, mancava) select a.id, k.id, 100, 127500 from arrivo a, canone_del_mese k where k.mese = '2027-03-01'")).toBe("arrivo_completo");
    expect(await conti()).toEqual({ "2027-02": "127500/127500", "2027-03": "0/127500" });
  });

  test("una parte è di un incasso o di un arrivo, mai di tutti e due o di nessuno, e di un mese di quella casa", async () => {
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
    await notte(MARZO);
    const incasso = await incassaIn(prova.pool, 1, { parti: [[FEBBRAIO, 1000]] });
    await conferma({ mesi: [[FEBBRAIO, 126500]], importo: "10" });
    const [a] = await righe<{ id: string }>("select id from arrivo");
    const parte = (i: string | null, x: string | null, casa = 1) =>
      rifiutata("insert into parte_dell_incasso (incasso_id, arrivo_id, canone_del_mese_id, importo, mancava) select $1, $2, k.id, 100, t.dovuto - t.pagato from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.mese = '2027-02-01' and k.locazione_id = $3", [i, x, locazioneN(casa)]);
    expect(await parte(incasso, a?.id ?? null)).toBe("parte_di_un_incasso_o_di_un_arrivo");
    expect(await parte(null, null)).toBe("parte_dell_incasso_valida");
    await creaCasa(2);
    await notte(FEBBRAIO);
    expect(await parte(null, a?.id ?? null, 2)).toBe("parte_dell_incasso_valida");
    expect(await parte(incasso, null, 2)).toBe("parte_dell_incasso_valida");
    // Un incasso può dire anche lui quanto mancava, e allora la cifra è controllata.
    expect(await rifiutata("insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo, mancava) select $1, k.id, 100, 1 from canone_del_mese k where k.mese = '2027-03-01'", [incasso])).toBe("parte_con_la_cifra_vista");
  });

  test("chi lo scrive e da dove si corrispondono, e per una società c'è chi la rappresenta", async () => {
    const scrivi = (campi: string, agenzia = ID_AGENZIA) =>
      rifiutata(`insert into arrivo (id, locazione_id, agenzia_id, persona_id, importo, fonte, da_lavoro_id, registrato_il) values (gen_random_uuid(), '${locazioneN(1)}', '${agenzia}', '${MARTA}', ${campi}, '${ADESSO.toISOString()}')`);
    expect(await scrivi("100, 'piattaforma', null")).toBe("arrivo_completo");
    // Chi lavora in agenzia senza la base della verifica non passa, da qualunque parte dica di scrivere (sessione 7f).
    expect(await scrivi(`100, 'piattaforma', '${ID_SARA}'`)).toBe("arrivo_con_la_sua_base");
    expect(await scrivi("100, 'telefono', null")).toBe("arrivo_chi_lo_scrive");
    expect(await scrivi("100, 'piano-carta', null")).toMatch(/^arrivo_chi_lo_scrive$|^arrivo_fonte$/);
    expect(await scrivi("0, 'piattaforma', null")).toBe("arrivo_importo");
    // Di un'altra agenzia non si può, e nemmeno scritto da chi ci lavora.
    expect(await scrivi("100, 'piattaforma', null", ID_ALTRA_AGENZIA)).toBe("arrivo_locazione_della_stessa_agenzia");
    expect(await scrivi(`100, 'telefono', '${ID_PAOLA}'`)).toBe("arrivo_scritto_dalla_sua_agenzia");
    expect(await scrivi(`100, 'telefono', '${ID_SARA}'`)).toBe("arrivo_con_la_sua_base");
  });
});

test("la pagina dell'incasso conta gli arrivi, e se l'arrivo ha chiuso il mese non lo chiede più", async () => {
  await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-02-02");
  await conferma({ importo: "500" });
  const pagina = await paginaDellIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo: randomUUID() }, OGGI);
  expect(pagina && !pagina.registrato ? pagina.daPagare.mesi[0] : null).toMatchObject({ mese: FEBBRAIO, dovuto: DOVUTO, pagato: 50000 });
  expect(await alBanco("775,00", 77500)).toEqual({ esito: "registrato" });
  expect(await conti()).toMatchObject({ "2027-02": "127500/127500" });
});

describe("gli incassi, le ricevute e le consegne di prima della sessione 7a", () => {
  test("la migrazione non ne tocca nemmeno uno, e il conto, i numeri e le consegne continuano da lì", async () => {
    const vecchio = await databaseVuoto();
    const cartella = mkdtempSync(join(tmpdir(), "eecard3-migrazioni-"));
    try {
      // Il database com'era prima: le migrazioni fino alla 0032.
      cpSync(CARTELLA_MIGRAZIONI, cartella, { recursive: true });
      const giornale = join(cartella, "meta", "_journal.json");
      const scritto = JSON.parse(readFileSync(giornale, "utf8")) as { entries: { idx: number }[] };
      writeFileSync(giornale, JSON.stringify({ ...scritto, entries: scritto.entries.filter((e) => e.idx <= 32) }));
      await migrate(vecchio.db, { migrationsFolder: cartella });
      await viaDeiTigliDiPrima(vecchio);
      const leggi = async <T extends object>(testo: string) => (await vecchio.pool.query<T>(testo)).rows;
      // Due case: una pagata in due volte e consegnata a metà, l'altra con due mesi insieme.
      for (const n of [1, 2]) await creaCasaIn(vecchio.pool, n, { parziali: true });
      await vecchio.db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
      const primo = await incassaIn(vecchio.pool, 1, { parti: [[FEBBRAIO, 50000]] });
      // La consegna la scrive il codice di oggi, che legge anche il conto di chi riceve (sessione 7d): allora non c'era, e qui è finto e vuoto.
      await vecchio.pool.query(`create table conto_bancario (id uuid, intestatario text, iban text, giorno date);
        create function conto_in_vigore(uuid, uuid, uuid) returns uuid language sql as 'select null::uuid'`);
      const consegna = { casaId: casaN(1), modulo: randomUUID() };
      const letta = await paginaDellaConsegna(vecchio.db, sara, consegna, OGGI);
      if (!letta || letta.registrata) throw new Error("La consegna non si apre");
      const campi = { ...DA_CONSEGNARE(primo), fattura: "12/2027" };
      expect(await registraLaConsegna(vecchio.db, sara, consegna, { ...campi, visto: ilRiepilogo(letta.daConsegnare, campi).visto }, ADESSO)).toEqual({ esito: "registrato" });
      await vecchio.pool.query("drop function conto_in_vigore; drop table conto_bancario");
      await incassaIn(vecchio.pool, 1, { parti: [[FEBBRAIO, 41000]] });
      await incassaIn(vecchio.pool, 2, { parti: [[FEBBRAIO, 91000], [MARZO, 20000]] });

      const TABELLE = ["incasso", "parte_dell_incasso", "ricevuta", "file_della_ricevuta", "serie_delle_ricevute", "consegna", "parte_della_consegna", "fatto", "canone_del_mese", "riga_del_canone", "incarico", "casa"];
      const tutto = async () =>
        Object.fromEntries(await Promise.all(TABELLE.map(async (t) => [t, (await leggi<{ riga: object }>(`select to_jsonb(t) - 'arrivo_id' - 'mancava' - 'altri_soldi' as riga from ${t} t order by t::text`)).map((x) => JSON.stringify(x.riga)).sort()] as const)));
      const iConti = () => leggi("select k.id, c.dovuto, c.pagato, c.scadenza from canone_del_mese k cross join lateral conto_del_mese(k.id) c order by k.id");
      const [prima, contiPrima] = [await tutto(), await iConti()];
      expect(Object.values(prima).every((r) => r.length > 0)).toBe(true);

      await applicaMigrazioni(vecchio.db);
      expect(await tutto()).toEqual(prima);
      expect(await iConti()).toEqual(contiPrima);
      expect(await leggi("select count(*)::int as nuove from parte_dell_incasso where arrivo_id is not null or mancava is not null or incasso_id is null")).toEqual([{ nuove: 0 }]);
      // Restano fermi come prima, e il numero dopo è quello che segue.
      expect(await vecchio.pool.query("update incasso set importo = 1").then(() => "accettata", vincolo)).toBe("incasso_conservata");
      await incassaIn(vecchio.pool, 2, { parti: [[MARZO, 71000]] });
      expect(await leggi("select max(numero) as numero from ricevuta where incasso_id is not null")).toEqual([{ numero: 4 }]);
      const dopo = await paginaDellaConsegna(vecchio.db, sara, { casaId: casaN(1), modulo: randomUUID() }, OGGI);
      expect(dopo && !dopo.registrata ? dopo.daConsegnare.incassi.map((i) => i.parti.map((p) => p.importo)) : null).toEqual([[41000]]);
    } finally {
      rmSync(cartella, { recursive: true });
      await vecchio.chiudi();
    }
  });
});
