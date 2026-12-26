import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { FILE_FINTI } from "../prova/file-finti";
import { CONSEGNA_A_DAVIDE } from "../prova/ricevute";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { ilRiepilogo, type CampiDellaConsegna } from "../src/lavoro/consegna";
import { anteprimaDellaConsegna, paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import type { ParoleDellaConsegna } from "../src/lavoro/ricevuta-della-consegna";
import { cheNonSiStampa } from "../src/lavoro/ricevuta";
import { fileDellaRicevuta, preparaIFile, ricevutaDellaConsegna } from "../src/lavoro/ricevuta.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as typst from "../src/typst.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa as creaCasaIn, GLICINI, incaricoN, incassaIn, personaN, type Casa } from "./incassi";

// La ricevuta della consegna (pezzo 6, sessione 6c; docs/storie-di-prova.md, «Pezzo 6», storie 1 e 2; ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md, «Prove da scrivere prima del codice»): il numero di una serie
// sua, il foglio e il PDF nella stessa transazione della consegna, salvati una volta. Solo dati inventati: Via del Pratello 1,
// int. 2, di Marta Ferri, con Chiara Monti che paga 880 € più 60 € di oneri; compenso il 5% di canone e spese, IVA compresa.

// Typst vero, ma si vede che cosa riceve e si può fermare.
vi.mock("../src/typst.server", async (originale) => {
  const vero = await originale<typeof typst>();
  return { ...vero, componi: vi.fn(vero.componi) };
});
const componi = vi.mocked(typst.componi);
let vero: typeof typst;

const ADESSO = new Date("2027-02-05T10:12:00Z"); // le 11:12 di venerdì 5 febbraio 2027, a Roma
const OGGI = "2027-02-05";
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string };
  return errore.constraint ?? errore.message;
};
const rifiutata = (istruzione: string, valori: unknown[] = []) => prova.pool.query(istruzione, valori).then(() => "accettata", vincolo);
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { canone: 88000, oneri: 6000, ...c });
const notte = (oggi = FEBBRAIO) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const incassa = (n = 1, i: Parameters<typeof incassaIn>[2] = {}) => incassaIn(prova.pool, n, { parti: [[FEBBRAIO, 94000]], ...i });

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}

const daConsegnare = async (n = 1, oggi = OGGI) => {
  const letta = await paginaDellaConsegna(prova.db, sara, { casaId: casaN(n), modulo: randomUUID() }, oggi);
  return letta && !letta.registrata ? letta.daConsegnare : null;
};
// Il modulo come lo manda la pagina: tutto spuntato, e la cifra che la pagina mostra.
const compila = async (n: number, altro: Partial<CampiDellaConsegna> = {}): Promise<CampiDellaConsegna> => {
  const ora = await daConsegnare(n);
  const campi = { incassi: ora?.incassi.map((i) => i.id) ?? [], visto: "", fattura: "12/2027", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti" as const, contabile: "", conto: "", preferenza: ora?.preferenza ?? "agenzia", ...altro };
  return { ...campi, visto: ora ? ilRiepilogo(ora, campi).visto : "" };
};
type Modulo = Partial<CampiDellaConsegna> & { casa?: number; modulo?: string; adesso?: Date };
const consegna = async ({ casa = 1, modulo = randomUUID(), adesso = ADESSO, ...altro }: Modulo = {}) =>
  registraLaConsegna(prova.db, sara, { casaId: casaN(casa), modulo }, await compila(casa, altro), adesso);
const registrata = async (modulo: string, casa = 1) => (await paginaDellaConsegna(prova.db, sara, { casaId: casaN(casa), modulo }, OGGI))?.registrata;
const DAVIDE = { altraPersona: true, nome: "Davide Serra", delegaDel: "2027-02-04", controllata: true };
const anteprima = async ({ casa = 1, da = sara, ...altro }: Modulo & { da?: Operatore } = {}) => anteprimaDellaConsegna(prova.db, da, casaN(casa), await compila(casa, altro), OGGI);

// Che cosa ha ricevuto Typst dall'ultima registrazione, per il foglio e per il PDF.
const scritti = () => {
  const dati = componi.mock.calls.map(([c]) => c.dati as ParoleDellaConsegna);
  return { foglio: dati.findLast((d) => d.uso === "foglio"), pdf: dati.findLast((d) => d.uso === "pdf") };
};
type Salvato = { ricevuta: string; numero: string; tipo: string; contenuto: Buffer; impronta: string };
const salvati = () =>
  righe<Salvato>(
    `select f.ricevuta_id as ricevuta, r.numero || '/' || r.anno as numero, f.tipo, f.contenuto, f.impronta
     from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id where r.consegna_id is not null order by r.anno, r.numero, f.tipo`,
  );
const numeri = async (di: "incasso" | "consegna") => (await righe<{ n: string }>(`select numero || '/' || anno as n from ricevuta where ${di}_id is not null order by anno, numero`)).map((r) => r.n);
const quante = async () =>
  (
    await righe<Record<string, number>>(
      `select (select count(*)::int from consegna) as consegne, (select count(*)::int from parte_della_consegna) as parti, (select count(*)::int from ricevuta where consegna_id is not null) as ricevute,
        (select count(*)::int from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id where r.consegna_id is not null) as file,
        (select count(*)::int from fatto where tipo = 'consegna-registrata') as fatti, (select count(*)::int from serie_delle_ricevute where di = 'consegna') as serie,
        (select count(*)::int from incasso where consegna_id is not null) as consegnati`,
    )
  )[0];
const NESSUNA = { consegne: 0, parti: 0, ricevute: 0, file: 0, fatti: 0, serie: 0, consegnati: 0 };
const UNA_SOLA = { consegne: 1, parti: 1, ricevute: 1, file: 2, fatti: 1, serie: 1, consegnati: 1 };

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  vero = await vi.importActual<typeof typst>("../src/typst.server");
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
  componi.mockReset().mockImplementation(vero.componi);
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, consegna, incasso, serie_delle_ricevute, societa cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%';
    update persona set nome = 'Marta', cognome = 'Ferri', forma = 'femminile' where id = '${ID_MARTA}';
    update agenzia set ragione_sociale = null`);
  await creaCasa(1);
  await notte();
  await incassa();
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("il numero: una serie sua, che riparte ogni anno e non salta", () => {
  test("la prima consegna è la n. 1, qualunque numero abbiano le ricevute del canone; e il canone va avanti per conto suo", async () => {
    await notte(MARZO);
    await incassa(1, { parti: [[MARZO, 94000]] });
    const modulo = randomUUID();
    expect(await consegna({ modulo })).toEqual({ esito: "registrato" });
    expect(await numeri("incasso")).toEqual(["1/2027", "2/2027"]);
    expect(await numeri("consegna")).toEqual(["1/2027"]);
    expect((await registrata(modulo))?.ricevuta).toEqual({ id: expect.any(String) as string, numero: 1, anno: 2027 });
    await creaCasa(2);
    await notte();
    await incassa(2);
    expect(await numeri("incasso")).toEqual(["1/2027", "2/2027", "3/2027"]);
    expect(await consegna({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(await numeri("consegna")).toEqual(["1/2027", "2/2027"]);
    expect(await righe("select di, anno, ultimo from serie_delle_ricevute order by di")).toEqual([
      { di: "canone", anno: 2027, ultimo: 3 },
      { di: "consegna", anno: 2027, ultimo: 2 },
    ]);
  });

  test("l'anno è quello del giorno della consegna: il 1° gennaio si riparte da 1", async () => {
    for (const n of [2, 3]) await creaCasa(n);
    await notte();
    for (const n of [2, 3]) await incassa(n);
    expect(await consegna()).toEqual({ esito: "registrato" });
    // Le 23:50 del 31 dicembre e le 0:10 del 1° gennaio, a Roma.
    expect(await consegna({ casa: 2, adesso: new Date("2027-12-31T22:50:00Z") })).toEqual({ esito: "registrato" });
    expect(await consegna({ casa: 3, adesso: new Date("2027-12-31T23:10:00Z") })).toEqual({ esito: "registrato" });
    expect(await numeri("consegna")).toEqual(["1/2027", "2/2027", "1/2028"]);
  });

  test("dieci invii dello stesso modulo nello stesso istante: una consegna, una ricevuta, un numero", async () => {
    const modulo = randomUUID();
    const campi = await compila(1);
    const tutti = await Promise.all(Array.from({ length: 10 }, () => registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo }, campi, ADESSO)));
    expect(new Set(tutti.map((e) => e.esito))).toEqual(new Set(["registrato"]));
    expect(await quante()).toEqual(UNA_SOLA);
    // E i file non si sono rifatti.
    expect(componi).toHaveBeenCalledTimes(2);
  });

  test("da più computer insieme, per case diverse: numeri in fila, senza buchi né doppioni; un modulo rifiutato non ne brucia uno", async () => {
    // Di proprietari diversi: i contanti della stessa persona si fermano a 4.999,99 € al giorno.
    for (let n = 2; n <= 8; n += 1) {
      await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Chiara', 'Monti')", [personaN(n), ID_AGENZIA]);
      await creaCasa(n, { proprietario: personaN(n) });
    }
    await notte();
    for (let n = 2; n <= 8; n += 1) await incassa(n);
    const esiti = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8].map((casa) => consegna({ casa, ...(casa === 4 && { fattura: "" }) })));
    expect(esiti.map((e) => e.esito)).toEqual(["registrato", "registrato", "registrato", "impedito", "registrato", "registrato", "registrato", "registrato"]);
    expect(await numeri("consegna")).toEqual(["1/2027", "2/2027", "3/2027", "4/2027", "5/2027", "6/2027", "7/2027"]);
  });

  test("ogni agenzia ha la sua serie, e il numero lo dà il database, chiunque scriva", async () => {
    expect(await consegna()).toEqual({ esito: "registrato" });
    await creaCasa(2);
    await notte();
    const incasso = await incassa(2);
    expect(await scriviNelDatabase(incasso, `insert into ricevuta (consegna_id, agenzia_id, anno, numero) values ($1, '${ID_ALTRA_AGENZIA}', 1999, 77)`)).toBe("accettata");
    expect(await righe("select agenzia_id as agenzia, anno, numero from ricevuta where consegna_id is not null order by numero")).toEqual([
      { agenzia: ID_AGENZIA, anno: 2027, numero: 1 },
      { agenzia: ID_AGENZIA, anno: 2027, numero: 2 },
    ]);
  });
});

// Una consegna della casa 2 scritta senza passare dall'app, con la ricevuta e i file che si dicono.
async function scriviNelDatabase(incasso: string, ricevuta: string, file = FILE_FINTI) {
  const c = await prova.pool.connect();
  const id = randomUUID();
  try {
    await c.query("begin");
    await c.query(
      `insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, fattura, da_lavoro_id)
       values ($1, $2, $3, $4, $5, '${OGGI}', 89300, 'contanti', '1/2027', $6)`,
      [id, casaN(2), ID_AGENZIA, incaricoN(2), ID_MARTA, ID_SARA],
    );
    await c.query(
      `insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso)
       select $1, canone_del_mese_id, 94000, 4700, 4700 from parte_dell_incasso where incasso_id = $2`,
      [id, incasso],
    );
    await c.query("update incasso set consegna_id = $1 where id = $2", [id, incasso]);
    if (ricevuta) await c.query(ricevuta, [id]);
    if (file) await c.query(file);
    await c.query("commit");
    return "accettata";
  } catch (e) {
    await c.query("rollback");
    return vincolo(e);
  } finally {
    c.release();
  }
}

describe("il foglio e il PDF nascono con la consegna", () => {
  test("due file PDF, ognuno con la sua impronta, legati alla ricevuta della consegna", async () => {
    expect(await consegna()).toEqual({ esito: "registrato" });
    const file = await salvati();
    expect(file.map((f) => [f.numero, f.tipo])).toEqual([["1/2027", "foglio"], ["1/2027", "pdf"]]);
    for (const f of file) {
      expect(f.contenuto.subarray(0, 5).toString()).toBe("%PDF-");
      expect(f.impronta).toBe(createHash("sha256").update(f.contenuto).digest("hex"));
    }
    expect(await quante()).toEqual(UNA_SOLA);
  });

  test("Marta ritira: a chi, la casa, il mese con la ricevuta del canone, il conto, chi firma e chi ha registrato", async () => {
    await prova.pool.query(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(1)}', '${ID_PAOLO}', '${ID_AGENZIA}', '2020-01-01')`);
    await prova.pool.query(`insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
      select id, agenzia_id, '${ID_PAOLO}', '${ID_PAOLO}', '2020-01-02', 'banco', '${ID_SARA}' from incarico`);
    expect(await consegna()).toEqual({ esito: "registrato" });
    expect(scritti().foglio).toMatchObject({
      titolo: "Ricevuta della consegna",
      numero: "n.\u00a01/2027",
      data: "5 febbraio 2027",
      agenzia: { ragioneSociale: null, partitaIva: null, sede: null, banco: "Via dell'Indipendenza 21, Bologna" },
      voci: [
        { etichetta: "Consegnata a", valori: ["Marta Ferri, proprietaria, indicata nell'incarico"] },
        { etichetta: "Proprietari", valori: ["Marta Ferri", "Paolo Gentile"] },
        { etichetta: "Casa", valori: ["Via del Pratello 1, int. 2, Bologna"] },
      ],
      mesi: [{ mese: "Febbraio 2027", parte: null, ricevute: ["n.\u00a01/2027 del 3 febbraio 2027"], cifre: ["940,00 €", "47,00 €", "893,00 €"] }],
      correzioni: [],
      sopraIlTotale: [{ etichetta: "Incassato", cifra: "940,00 €" }, { etichetta: "Compenso di ƎE trattenuto, fattura n.\u00a012/2027", cifra: "−\u00a047,00 €" }],
      consegnato: "893,00 €",
      inLettere: "euro ottocentonovantatré/00",
      firme: [{ per: "Per ƎE", nome: "Sara Bianchi" }, { per: "Per ricevuta", nome: "Marta Ferri" }],
      registrata: "Registrata da Sara Bianchi il 5 febbraio 2027 alle 11:12.",
    });
    expect(scritti().pdf).toEqual({ ...scritti().foglio, uso: "pdf", copie: [null] });
  });

  test("Davide con la delega e il compenso corretto: per delega di chi e di quando, e il perché (storia 2)", async () => {
    const mese = (await daConsegnare())?.mesi[0]?.id ?? "";
    expect(await consegna({ ...DAVIDE, correzioni: { [mese]: { compenso: "45,00", motivo: " sconto di  febbraio " } } })).toEqual({ esito: "registrato" });
    expect(scritti().foglio).toMatchObject({
      voci: [
        { etichetta: "Consegnata a", valori: ["Davide Serra, per delega di Marta Ferri del 4 febbraio 2027"] },
        { etichetta: "Proprietà", valori: ["Marta Ferri"] },
        { etichetta: "Casa" },
      ],
      correzioni: ["Compenso di febbraio 2027: il calcolo dava 47,00 €. Perché: sconto di febbraio."],
      consegnato: "895,00 €",
      firme: [{ nome: "Sara Bianchi" }, { nome: "Davide Serra, per delega di Marta Ferri" }],
    });
  });

  test("un acconto e poi il resto, uno con la ricevuta di carta: ogni foglio cita le sue ricevute e dice che è una parte", async () => {
    await creaCasa(2);
    await notte();
    const acconto = await incassa(2, { parti: [[FEBBRAIO, 50000]] });
    await incassa(2, { parti: [[FEBBRAIO, 44000]], giorno: OGGI });
    expect(await consegna({ casa: 2, incassi: [acconto] })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.mesi).toEqual([
      { mese: "Febbraio 2027", parte: "una parte di 940,00 €", ricevute: ["n.\u00a02/2027 del 3 febbraio 2027"], cifre: ["500,00 €", "25,00 €", "475,00 €"] },
    ]);
    expect(await consegna({ casa: 2, fattura: "13/2027" })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.mesi).toEqual([
      { mese: "Febbraio 2027", parte: "una parte di 940,00 €", ricevute: ["n.\u00a03/2027 del 5 febbraio 2027"], cifre: ["440,00 €", "22,00 €", "418,00 €"] },
    ]);
  });

  test("dopo un bonifico cita la ricevuta del canone con la data che porta lei: il giorno in cui è stato registrato, non quello di arrivo", async () => {
    await creaCasa(2, { dovePaga: "bonifico-ee" });
    await creaCasa(3, { dovePaga: "bonifico-ee", dal: "2026-12-01", attivaDal: "2026-11-20" });
    await notte("2026-12-31");
    await notte();
    // Di gennaio è già tutto pagato: qui conta dicembre, arrivato l'ultimo dell'anno e registrato il 4 gennaio.
    await incassa(3, { mezzo: "bonifico", giorno: "2026-12-31", registratoIl: "2027-01-04T09:00:00Z", parti: [["2026-12-01", 94000]] });
    await incassa(2, { mezzo: "bonifico", giorno: "2027-02-03", registratoIl: "2027-02-04T09:00:00Z" });
    expect(await consegna({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.mesi.map((m) => m.ricevute)).toEqual([["n.\u00a03/2027 del 4 febbraio 2027"]]);
    expect(scritti().pdf?.mesi).toEqual(scritti().foglio?.mesi);
    expect(await consegna({ casa: 3, fattura: "13/2027" })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.mesi.map((m) => m.ricevute)).toEqual([["n.\u00a02/2027 del 4 gennaio 2027"]]);
  });

  test("due mesi con una ricevuta del canone sola: la stessa accanto a tutti e due", async () => {
    await creaCasa(2);
    await notte();
    await notte(MARZO);
    await incassa(2, { parti: [[FEBBRAIO, 94000], [MARZO, 94000]] });
    expect(await consegna({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.mesi.map((m) => [m.mese, m.ricevute])).toEqual([
      ["Febbraio 2027", ["n.\u00a02/2027 del 3 febbraio 2027"]],
      ["Marzo 2027", ["n.\u00a02/2027 del 3 febbraio 2027"]],
    ]);
  });

  test("il secondo acconto, con il compenso già preso tutto dal primo: «0,00 €», e non «nessuno»", async () => {
    await creaCasa(2, { regola: { come: "fisso", valore: 5000, iva: "compresa" } });
    await notte();
    await incassa(2, { parti: [[FEBBRAIO, 40000]] });
    expect(await consegna({ casa: 2 })).toEqual({ esito: "registrato" });
    await incassa(2, { parti: [[FEBBRAIO, 54000]] });
    const modulo = randomUUID();
    expect(await consegna({ casa: 2, modulo, fattura: "" })).toEqual({ esito: "registrato" });
    expect(await registrata(modulo, 2)).toMatchObject({ trattenuto: true, parti: [{ calcolato: 0, compenso: 0 }] });
    expect(scritti().foglio?.mesi[0]?.cifre).toEqual(["540,00 €", "0,00 €", "540,00 €"]);
  });

  test("la casa di una società: chi la rappresenta quel giorno; e un compenso che non si trattiene", async () => {
    await creaCasa(2, { dellaSocieta: true, nonTrattenuto: true });
    await notte();
    await incassa(2);
    const modulo = randomUUID();
    expect(await consegna({ casa: 2, modulo })).toEqual({ esito: "registrato" });
    // La pagina e il foglio dicono «nessuno» per lo stesso motivo: l'incarico, non una cifra a zero.
    expect((await registrata(modulo, 2))?.trattenuto).toBe(false);
    expect(scritti().foglio).toMatchObject({
      voci: [{ etichetta: "Consegnata a", valori: ["Glicini Immobiliare S.r.l., proprietaria", "Rappresentata da Marta Ferri"] }, { etichetta: "Casa" }],
      mesi: [{ cifre: ["940,00 €", "nessuno", "940,00 €"] }],
      sopraIlTotale: [],
      firme: [{ nome: "Sara Bianchi" }, { nome: "Marta Ferri, per Glicini Immobiliare S.r.l." }],
    });
    expect(await righe("select societa_id as societa from consegna")).toEqual([{ societa: GLICINI }]);
  });

  test("il conto sul foglio è quello salvato con la consegna, al centesimo", async () => {
    await creaCasa(2, { canone: 33333, oneri: 1, regola: { come: "percentuale-canone", valore: 333, iva: "da-aggiungere" } });
    await notte();
    await incassa(2, { parti: [[FEBBRAIO, 33334]] });
    const modulo = randomUUID();
    expect(await consegna({ casa: 2, modulo })).toEqual({ esito: "registrato" });
    const salvata = await registrata(modulo, 2);
    const cifra = (centesimi = 0) => `${String(Math.floor(centesimi / 100))},${String(centesimi % 100).padStart(2, "0")} €`;
    expect(scritti().foglio?.mesi[0]?.cifre).toEqual([cifra(33334), cifra(salvata?.parti[0]?.compenso), cifra(salvata?.importo)]);
    expect(scritti().foglio?.consegnato).toBe(cifra(salvata?.importo));
  });
});

describe("se la ricevuta non si fa, la consegna non c'è", () => {
  test.each([
    ["Typst fallisce", () => Promise.reject(new vero.TypstNonRiuscito("TYPST_USCITA"))],
    ["Typst manca", () => Promise.reject(new vero.TypstNonRiuscito("TYPST_AVVIO"))],
  ])("%s: niente consegna, i soldi restano da consegnare, il numero non è bruciato, e con lo stesso modulo si riprova", async (_, comeVa) => {
    componi.mockImplementation(comeVa);
    const modulo = randomUUID();
    expect(await consegna({ modulo })).toMatchObject({ esito: "senza-ricevuta" });
    expect(await quante()).toEqual(NESSUNA);
    componi.mockImplementation(vero.componi);
    expect(await consegna({ modulo })).toEqual({ esito: "registrato" });
    expect(await numeri("consegna")).toEqual(["1/2027"]);
    expect(await quante()).toEqual(UNA_SOLA);
  });

  test("uno dei due file non riesce: non resta nemmeno l'altro", async () => {
    componi.mockImplementation((c) => ((c.dati as ParoleDellaConsegna).uso === "pdf" ? Promise.reject(new vero.TypstNonRiuscito("TYPST_USCITA")) : vero.componi(c)));
    expect(await consegna()).toMatchObject({ esito: "senza-ricevuta" });
    expect(await quante()).toEqual(NESSUNA);
  });

  test("un nome già salvato con una lettera che non si stampa: si legge quale, e corretto il nome si registra", async () => {
    await prova.pool.query("update persona set nome = '李' where id = $1", [ID_MARTA]);
    const modulo = randomUUID();
    expect(await consegna({ modulo })).toMatchObject({ esito: "senza-ricevuta", nonSiStampa: "李" });
    expect(await quante()).toEqual(NESSUNA);
    await prova.pool.query("update persona set nome = 'Li' where id = $1", [ID_MARTA]);
    expect(await consegna({ modulo })).toEqual({ esito: "registrato" });
  });

  test("ogni carattere che la pagina lascia scrivere si stampa davvero", async () => {
    // Tutti, compresi quelli senza forma. Gli spazi no: in un nome salvato e nel modulo sono già spazi normali.
    const siStampa = Array.from({ length: 0x110000 }, (_, n) => n)
      .filter((n) => n < 0xd800 || n > 0xdfff)
      .map((n) => String.fromCodePoint(n))
      .filter((c) => /\S/.test(c) && !/\p{Cc}/u.test(c) && cheNonSiStampa(c) === null);
    expect(siStampa.length).toBeGreaterThan(600);
    for (const c of ["\ufb01", "\u200e", "\u00ad"]) expect(siStampa).toContain(c);
    for (const c of ["\u0600", "\u180f", "\ufff9"]) expect(siStampa).not.toContain(c);
    const dati = { ...CONSEGNA_A_DAVIDE, mesi: CONSEGNA_A_DAVIDE.mesi.map((m) => ({ ...m, motivo: siStampa.join(" ") })), delega: { nome: siStampa.join(" "), del: OGGI } };
    expect((await preparaIFile(ricevutaDellaConsegna(dati), ADESSO)).map((f) => f.tipo)).toEqual(["foglio", "pdf"]);
  });

  test("un errore che non è di Typst resta un errore", async () => {
    componi.mockImplementation(() => Promise.reject(new Error("altro")));
    await expect(consegna()).rejects.toThrow("altro");
    expect(await quante()).toEqual(NESSUNA);
  });

  test("con Typst fermo e il banco pieno di consegne, chi apre una pagina trova ancora posto nel database", async () => {
    for (let n = 2; n <= 12; n += 1) await creaCasa(n);
    await notte();
    for (let n = 2; n <= 12; n += 1) await incassa(n);
    const moduli = await Promise.all(Array.from({ length: 12 }, (_, n) => compila(n + 1)));
    let fermati = (): void => undefined;
    const fermo = new Promise<never>((_, no) => {
      fermati = () => {
        no(new vero.TypstNonRiuscito("TYPST_TEMPO"));
      };
    });
    componi.mockImplementation(() => fermo);
    const tutte = moduli.map((campi, n) => registraLaConsegna(prova.db, sara, { casaId: casaN(n + 1), modulo: randomUUID() }, campi, ADESSO));
    await vi.waitUntil(() => componi.mock.calls.length > 0);
    await new Promise((fatto) => setTimeout(fatto, 300));
    const pagina = await Promise.race([prova.pool.query("select 1").then(() => "servita"), new Promise((fatto) => setTimeout(fatto, 1000, "in attesa"))]);
    fermati();
    expect(new Set((await Promise.all(tutte)).map((e) => e.esito))).toEqual(new Set(["senza-ricevuta"]));
    expect(pagina).toBe("servita");
    expect(await quante()).toEqual(NESSUNA);
  });
});

describe("salvata una volta, nessuno la cambia", () => {
  test("nel database la ricevuta e i suoi file non si cambiano, non si cancellano e non se ne aggiungono", async () => {
    await consegna();
    const sua = "ricevuta_id in (select id from ricevuta where consegna_id is not null)";
    expect(await rifiutata("update ricevuta set numero = 9 where consegna_id is not null")).toBe("ricevuta_conservata");
    expect(await rifiutata("delete from ricevuta where consegna_id is not null")).toBe("ricevuta_conservata");
    expect(await rifiutata(`update file_della_ricevuta set contenuto = '%PDF-altro' where ${sua}`)).toBe("file_della_ricevuta_conservata");
    expect(await rifiutata(`delete from file_della_ricevuta where ${sua}`)).toBe("file_della_ricevuta_conservata");
    expect(await rifiutata("insert into ricevuta (consegna_id) select id from consegna")).toBe("ricevuta_una_per_consegna");
    // Nemmeno saltando i doppioni: la riga non nascerebbe, ma il numero sarebbe perso.
    for (const [di, sue] of [["consegna", "ricevuta_una_per_consegna"], ["incasso", "ricevuta_una_per_incasso"]] as const)
      expect(await rifiutata(`insert into ricevuta (${di}_id) select id from ${di} on conflict do nothing`)).toBe(sue);
    expect(await righe("select di, ultimo from serie_delle_ricevute order by di")).toEqual([{ di: "canone", ultimo: 1 }, { di: "consegna", ultimo: 1 }]);
  });

  test("una consegna senza la sua ricevuta, o senza tutti e due i file, non passa, nemmeno scritta nel database", async () => {
    await creaCasa(2);
    await notte();
    const incasso = await incassa(2);
    const LA_SUA = "insert into ricevuta (consegna_id) values ($1)";
    expect(await scriviNelDatabase(incasso, "")).toBe("consegna_completa");
    expect(await scriviNelDatabase(incasso, LA_SUA, "")).toBe("consegna_completa");
    expect(await scriviNelDatabase(incasso, LA_SUA, "insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) select id, 'pdf', '%PDF-finto' from ricevuta where consegna_id is not null")).toBe("consegna_completa");
    expect(await scriviNelDatabase(incasso, LA_SUA)).toBe("accettata");
  });

  test("una ricevuta è di un incasso o di una consegna, mai di tutti e due né di nessuno; quella di carta è solo del canone", async () => {
    await consegna();
    expect(await rifiutata("insert into ricevuta (incasso_id, consegna_id) select i.id, c.id from incasso i, consegna c")).toBe("ricevuta_di_un_incasso_o_di_una_consegna");
    expect(await rifiutata(`insert into ricevuta (agenzia_id, anno, numero) values ('${ID_AGENZIA}', 2027, 1)`)).toBe("ricevuta_di_un_incasso_o_di_una_consegna");
    expect(await quante()).toEqual(UNA_SOLA);
    // Su una consegna che non ha ancora la sua: altrimenti la fermerebbe prima «una per consegna».
    await creaCasa(2);
    await notte();
    expect(await scriviNelDatabase(await incassa(2), "insert into ricevuta (consegna_id, carta) values ($1, 12)")).toBe("ricevuta_un_numero_solo");
  });

  test("resta identica, byte per byte, dopo un cambio della regola, del nome, della casa, dei dati di ƎE e del modello", async () => {
    const modulo = randomUUID();
    await consegna({ modulo });
    const prima = await salvati();
    const [ricevuta = ""] = prima.map((f) => f.ricevuta);
    // La regola nuova sta in una versione nuova dell'incarico, firmata.
    await prova.pool.query(`begin;
      insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id, salvato_il, salvato_da_lavoro_id)
        select '${incaricoN(9)}', casa_id, agenzia_id, 2, termine_giorni, parziali, true, 'percentuale-canone', 1000, 'compresa', dove_paga, indicata_persona_id, now(), salvato_da_lavoro_id from incarico where id = '${incaricoN(1)}';
      insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
        values ('${incaricoN(9)}', '${ID_AGENZIA}', '${ID_MARTA}', '${ID_MARTA}', '${OGGI}', 'banco', '${ID_SARA}');
      commit`);
    await prova.pool.query("update persona set nome = 'Marta Maria', cognome = 'Ferri Rossi' where id = $1", [ID_MARTA]);
    await prova.pool.query("update agenzia set ragione_sociale = 'Agenzia Inventata S.r.l.'");
    await prova.pool.query("update casa set via = 'Via Nuova', cap = '40122'");
    // Il modello nuovo scrive un altro titolo: la consegna di marzo lo prende, quella di febbraio no.
    componi.mockImplementation((c) => vero.componi({ ...c, dati: { ...(c.dati as ParoleDellaConsegna), titolo: "Ricevuta con un altro modello" } }));
    await notte(MARZO);
    await incassa(1, { parti: [[MARZO, 94000]], giorno: OGGI });
    expect(await consegna({ fattura: "13/2027" })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.mesi[0]?.cifre).toEqual(["940,00 €", "88,00 €", "852,00 €"]);
    componi.mockClear();
    const dopo = await salvati();
    expect(dopo.slice(0, 2)).toEqual(prima);
    expect(dopo).toHaveLength(4);
    for (const tipo of ["foglio", "pdf"] as const) {
      const letto = await fileDellaRicevuta(prova.db, sara, ricevuta, tipo);
      expect(letto?.contenuto.equals(prima.find((f) => f.tipo === tipo)?.contenuto ?? Buffer.of())).toBe(true);
    }
    // Rimandare il modulo o riaprire la pagina non la rifà.
    expect(await consegna({ modulo })).toEqual({ esito: "registrato" });
    expect((await registrata(modulo))?.ricevuta).toMatchObject({ numero: 1, anno: 2027 });
    expect(componi).not.toHaveBeenCalled();
  });
});

describe("le consegne di prima della ricevuta", () => {
  test("restano senza numero e senza foglio, e la pagina si apre lo stesso; la prima nuova è la n. 1", async () => {
    // Com'erano nella 6b: registrate quando la regola del database non chiedeva la ricevuta.
    await creaCasa(2);
    await notte();
    const vecchia = randomUUID();
    const incasso = await incassa(2);
    await prova.pool.query(`begin; set local session_replication_role = replica;
      insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, fattura, da_lavoro_id)
        values ('${vecchia}', '${casaN(2)}', '${ID_AGENZIA}', '${incaricoN(2)}', '${ID_MARTA}', '2027-02-04', 89300, 'contanti', '1/2027', '${ID_SARA}');
      insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso) select '${vecchia}', canone_del_mese_id, 94000, 4700, 4700 from parte_dell_incasso where incasso_id = '${incasso}';
      update incasso set consegna_id = '${vecchia}' where id = '${incasso}'; commit`);
    expect(await registrata(vecchia, 2)).toMatchObject({ chi: "Marta Ferri", importo: 89300, ricevuta: null });
    expect(await consegna()).toEqual({ esito: "registrato" });
    expect(await numeri("consegna")).toEqual(["1/2027"]);
  });
});

describe("chi apre i file", () => {
  test("solo l'operatore della stessa agenzia; il file dice che è di una consegna", async () => {
    const modulo = randomUUID();
    await consegna({ modulo });
    const id = (await registrata(modulo))?.ricevuta?.id ?? "";
    expect(await fileDellaRicevuta(prova.db, sara, id, "pdf")).toMatchObject({ numero: 1, anno: 2027, dellaConsegna: true });
    expect(await fileDellaRicevuta(prova.db, paola, id, "pdf")).toBeNull();
    const [canone] = await righe<{ id: string }>("select id from ricevuta where incasso_id is not null");
    expect(await fileDellaRicevuta(prova.db, sara, canone?.id ?? "", "pdf")).toMatchObject({ dellaConsegna: false });
  });
});

describe("l'anteprima accanto al modulo", () => {
  test("lo stesso foglio, senza il numero e senza l'ora; non registra niente", async () => {
    const immagine = await anteprima(DAVIDE);
    expect(immagine?.subarray(1, 4).toString()).toBe("PNG");
    const vista = scritti().foglio;
    expect(vista).toMatchObject({ numero: null, registrata: null, data: "5 febbraio 2027" });
    expect(await quante()).toEqual(NESSUNA);
    componi.mockClear();
    await consegna(DAVIDE);
    expect({ ...scritti().foglio, numero: null, registrata: null }).toEqual(vista);
  });
  test("ciò che non si può registrare non ha un'anteprima, e la casa di un'altra agenzia non c'è", async () => {
    expect(await anteprima({ fattura: "" })).toBeNull();
    expect(await anteprima({ incassi: [] })).toBeNull();
    expect(await anteprima({ incassi: [randomUUID()] })).toBeNull();
    expect(await anteprima({ ...DAVIDE, controllata: false })).toBeNull();
    expect(await anteprima({ da: paola })).toBeNull();
    expect(await anteprimaDellaConsegna(prova.db, sara, "' or 1=1 --", await compila(1), OGGI)).toBeNull();
    expect(componi).not.toHaveBeenCalled();
  });
});
