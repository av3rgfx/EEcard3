import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { FILE_FINTI } from "../prova/file-finti";
import { contoInventato, ibanInventato } from "../prova/iban-inventati";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { daSeguire, type Operatore } from "../src/accesso/banco.server";
import { confermaIlRicevuto } from "../src/clienti/ricevuto.server";
import { applicaMigrazioni, type Database } from "../src/db.server";
import { contabileInSospeso, ilRiepilogo, type CampiDellaConsegna, type Preferenza } from "../src/lavoro/consegna";
import { anteprimaDellaConsegna, paginaDellaConsegna, registraLaConsegna, type EsitoConsegna } from "../src/lavoro/consegna.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { cambiaLaPreferenza, type FonteDellaPreferenza } from "../src/lavoro/preferenza.server";
import { conLaSuaRicevuta, deiClienti } from "../src/lavoro/ricevuta.server";
import type { ParoleDellaConsegna } from "../src/lavoro/ricevuta-della-consegna";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as typst from "../src/typst.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa as creaCasaIn, GLICINI, incaricoN, incassaIn, locazioneN, type Casa } from "./incassi";

// Il bonifico e il «Ricevuto» (pezzo 6, sessione 6e; docs/storie-di-prova.md, «Pezzo 6», storia 3; ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md, scheda 4, scelte A, C, E ed F e «Prove da scrivere prima del
// codice»): si registra solo con la sua contabile; la conferma è una, di chi riceve; ogni cambio della preferenza resta. Solo
// dati inventati: Via del Pratello 1, int. 2, di Marta Ferri, con Chiara Monti che paga 880 € più 60 € di oneri; compenso il
// 5% di canone e spese, IVA compresa.

// Typst vero, ma si vede che cosa riceve e si può fermare.
vi.mock("../src/typst.server", async (originale) => {
  const vero = await originale<typeof typst>();
  return { ...vero, componi: vi.fn(vero.componi) };
});
const componi = vi.mocked(typst.componi);

const ADESSO = new Date("2027-02-08T10:12:00Z"); // le 11:12 di lunedì 8 febbraio 2027, a Roma
const OGGI = "2027-02-08";
const MERCOLEDI = new Date("2027-02-10T08:30:00Z");
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_ELENA = "00000000-0000-4000-8000-000000000310";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const REGISTRATO = { esito: "registrato" };
const NON_TROVATA = { esito: "non-trovata" };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string };
  return errore.constraint ?? errore.message;
};
const rifiutata = (istruzione: string, valori: unknown[] = []) => prova.pool.query(istruzione, valori).then(() => "accettata", vincolo);
const attesa = (ms: number) => new Promise<"ferma">((poi) => setTimeout(() => { poi("ferma"); }, ms));
const creaCasa = (n: number, c: Casa = {}) => creaCasaIn(prova.pool, n, { canone: 88000, oneri: 6000, ...c });
const notte = (oggi = FEBBRAIO) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const incassa = (n = 1, i: Parameters<typeof incassaIn>[2] = {}) => incassaIn(prova.pool, n, { parti: [[FEBBRAIO, 94000]], giorno: "2027-02-04", ...i });
const preferisce = (n: number, come: Preferenza) => righe("update casa set consegna_preferita = $2 where id = $1", [casaN(n), come]);

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}

// Una contabile già caricata: come si carica è in contabile.test.ts.
const contabile = async (n = 1, { da = ID_SARA, agenzia = ID_AGENZIA, pdf = `%PDF-${randomUUID()}` } = {}) => {
  const [c] = await righe<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, $4) returning id", [casaN(n), agenzia, da, Buffer.from(pdf)]);
  return c?.id ?? "";
};
const daConsegnare = async (n = 1, oggi = OGGI) => {
  const letta = await paginaDellaConsegna(prova.db, sara, { casaId: casaN(n), modulo: randomUUID() }, oggi);
  return letta && !letta.registrata ? letta.daConsegnare : null;
};
// Il modulo come lo manda la pagina: tutto spuntato, la cifra e la preferenza che la pagina mostra, il bonifico con la sua
// contabile.
const compila = async (n: number, altro: Partial<CampiDellaConsegna> = {}): Promise<CampiDellaConsegna> => {
  const ora = await daConsegnare(n);
  const campi: CampiDellaConsegna = {
    incassi: ora?.incassi.map((i) => i.id) ?? [],
    visto: "",
    fattura: "12/2027",
    correzioni: {},
    altraPersona: false,
    nome: "",
    delegaDel: "",
    controllata: false,
    mezzo: "bonifico",
    contabile: altro.contabile ?? (await contabile(n)),
    preferenza: ora?.preferenza ?? "agenzia",
    conto: ora?.conto?.id ?? "",
    ...altro,
  };
  return { ...campi, visto: ora ? ilRiepilogo(ora, campi).visto : "" };
};
type Modulo = Partial<CampiDellaConsegna> & { casa?: number; modulo?: string; da?: Operatore; adesso?: Date };
const consegna = async ({ casa = 1, modulo = randomUUID(), da = sara, adesso = ADESSO, ...altro }: Modulo = {}) =>
  registraLaConsegna(prova.db, da, { casaId: casaN(casa), modulo }, await compila(casa, altro), adesso);
const registrata = async (modulo: string, casa = 1) => (await paginaDellaConsegna(prova.db, sara, { casaId: casaN(casa), modulo }, OGGI))?.registrata;
// Una consegna già inviata, da confermare. Ne dà il numero.
const inviata = async (m: Modulo = {}) => {
  const modulo = m.modulo ?? randomUUID();
  expect(await consegna({ ...m, modulo })).toEqual(REGISTRATO);
  return modulo;
};
const quante = async () =>
  (
    await righe<Record<string, number>>(
      `select (select count(*)::int from consegna) as consegne, (select count(*)::int from contabile_della_consegna where consegna_id is not null) as contabili,
        (select count(*)::int from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id where r.consegna_id is not null) as file,
        (select count(*)::int from conferma_della_consegna) as conferme, (select count(*)::int from fatto where consegna_id is not null) as fatti,
        (select count(*)::int from incasso where consegna_id is not null) as consegnati`,
    )
  )[0];
const NESSUNA = { consegne: 0, contabili: 0, file: 0, conferme: 0, fatti: 0, consegnati: 0 };
const INVIATA = { consegne: 1, contabili: 1, file: 2, conferme: 0, fatti: 1, consegnati: 1 };
const CONFERMATA = { ...INVIATA, file: 3, conferme: 1, fatti: 2 };
const NO = (perche: string, altro: object = {}) => ({ esito: "impedito", impedimento: { perche, ...altro } });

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
}, 60_000);
// Ogni prova riparte da Via del Pratello 1 con febbraio pagato, 940,00 €, e Marta che preferisce il bonifico.
beforeEach(async () => {
  componi.mockClear();
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, consegna, incasso, serie_delle_ricevute, societa cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'`);
  await creaCasa(1);
  await notte();
  await incassa();
  await preferisce(1, "bonifico");
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("registrare un bonifico", () => {
  test("la consegna, la sua contabile, la ricevuta con i dati per la conferma: tutto insieme", async () => {
    const modulo = randomUUID();
    const quale = await contabile();
    expect(await consegna({ modulo, contabile: quale })).toEqual(REGISTRATO);
    expect(await quante()).toEqual(INVIATA);
    expect(await righe("select mezzo, importo, giorno::text, fattura, delegato, persona_id as chi from consegna")).toEqual([
      { mezzo: "bonifico", importo: 89300, giorno: OGGI, fattura: "12/2027", delegato: null, chi: ID_MARTA },
    ]);
    expect(await righe("select id, consegna_id as consegna from contabile_della_consegna")).toEqual([{ id: quale, consegna: modulo }]);
    expect(await righe("select dati->>'mezzo' as mezzo, dati->>'giorno' as giorno, dati->'chiRiceve'->>'chi' as chi, dati->'conferma' as conferma from ricevuta where consegna_id = $1", [modulo])).toEqual([
      { mezzo: "bonifico", giorno: OGGI, chi: "Marta Ferri", conferma: null },
    ]);
    const [foglio] = componi.mock.calls.map(([c]) => c.dati as ParoleDellaConsegna);
    expect(foglio).toMatchObject({ mezzo: "Bonifico di ƎE", firme: [], conferma: { arrivata: false } });
    expect(await registrata(modulo)).toMatchObject({ mezzo: "bonifico", chi: "Marta Ferri", importo: 89300, conferma: null, ricevuta: { numero: 1, anno: 2027 } });
    expect(await daConsegnare()).toMatchObject({ incassi: [], ultima: { modulo } });
  });

  test("senza la sua contabile non si registra: vuota, di un'altra casa, di un'altra agenzia, già usata, mai caricata", async () => {
    await creaCasa(2);
    await notte();
    await incassa(2);
    expect(await consegna({ contabile: "" })).toEqual(NO("contabile"));
    const usata = await contabile(2);
    expect(await consegna({ casa: 2, contabile: usata })).toEqual(REGISTRATO);
    const altrove = randomUUID();
    await righe("insert into casa (id, agenzia_id, via, civico, comune) values ($1, $2, 'Via Altra', '1', 'Bologna')", [altrove, ID_ALTRA_AGENZIA]);
    const [diUnAltra] = await righe<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, '%PDF-finto') returning id", [altrove, ID_ALTRA_AGENZIA, ID_PAOLA]);
    for (const quale of [usata, await contabile(2), diUnAltra?.id ?? "", randomUUID(), "ieri", "' or 1=1 --"]) {
      expect(await consegna({ contabile: quale })).toEqual(NO("contabile", { sparita: true }));
    }
    expect(await quante()).toEqual(INVIATA);
  });

  test("la preferenza cambiata mentre il modulo è aperto: non si registra, e la contabile caricata vale ancora", async () => {
    const campi = await compila(1);
    const invia = (preferenza: Preferenza) => registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: randomUUID() }, { ...campi, preferenza }, ADESSO);
    await preferisce(1, "agenzia");
    expect(await invia("bonifico")).toEqual({ esito: "preferenza-cambiata" });
    expect(await quante()).toEqual(NESSUNA);
    // Riletto, Sara tiene il bonifico per questa volta: la preferenza resta quella di Marta.
    expect(await invia("agenzia")).toEqual(REGISTRATO);
    expect(await righe("select consegna_preferita as come from casa where id = $1", [casaN(1)])).toEqual([{ come: "agenzia" }]);
  });

  test("chi non ha mai scelto è «in agenzia»: non è un cambio", async () => {
    await creaCasa(2);
    await notte();
    await incassa(2);
    expect(await daConsegnare(2)).toMatchObject({ preferenza: null });
    expect(await consegna({ casa: 2, mezzo: "contanti", contabile: "" })).toEqual(REGISTRATO);
  });

  test("in contanti per questa volta: nessuna contabile, anche se una era già caricata", async () => {
    expect(await consegna({ mezzo: "contanti" })).toEqual(REGISTRATO);
    expect(await quante()).toEqual({ ...INVIATA, contabili: 0 });
    expect(await righe("select dati from ricevuta where consegna_id is not null")).toEqual([{ dati: null }]);
    expect(await righe("select consegna_preferita as come from casa where id = $1", [casaN(1)])).toEqual([{ come: "bonifico" }]);
  });

  test("da 5.000 € in su passa, e non conta fra i contanti del giorno; la delega non c'entra", async () => {
    await creaCasa(2, { canone: 600000, oneri: 0, nonTrattenuto: true });
    await notte();
    await incassa(2, { parti: [[FEBBRAIO, 300000]], giorno: "2027-02-03" });
    await incassa(2, { parti: [[FEBBRAIO, 300000]] });
    expect(await consegna({ casa: 2, mezzo: "contanti" })).toEqual(NO("contanti", { giaOggi: 0 }));
    expect(await consegna({ casa: 2, altraPersona: true, nome: "Davide Serra", delegaDel: "2027-02-07", controllata: true })).toEqual(REGISTRATO);
    expect(await righe("select importo, mezzo, delegato from consegna")).toEqual([{ importo: 600000, mezzo: "bonifico", delegato: null }]);
    expect(await daConsegnare(1)).toMatchObject({ contantiOggi: 0 });
  });

  test("lo stesso modulo dieci volte insieme: una consegna, una contabile; un altro modulo legge che è già consegnato", async () => {
    const campi = await compila(1);
    const modulo = randomUUID();
    const invia = (quale = modulo) => registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: quale }, campi, ADESSO);
    expect(await Promise.all(Array.from({ length: 10 }, () => invia()))).toEqual(Array.from({ length: 10 }, () => REGISTRATO));
    expect(await invia(randomUUID())).toEqual({
      esito: "gia-consegnato",
      consegne: [{ modulo, da: "Sara Bianchi", il: ADESSO.toISOString(), importo: 89300, ritira: "Marta Ferri", mezzo: "bonifico" }],
    });
    expect(await quante()).toEqual(INVIATA);
  });

  // Sessione 7d: Sara fa il bonifico sull'IBAN che ha letto nella pagina, e intanto Elena l'ha cambiato.
  describe("il conto di Marta cambia mentre Sara ha la pagina aperta", () => {
    const scrivi = (conto: string) => contoInventato(prova.pool, ID_AGENZIA, { persona: ID_MARTA }, { iban: ibanInventato(conto), intestatario: "Marta Ferri", giorno: OGGI, da: ID_SARA });
    const invia = (campi: CampiDellaConsegna) => registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: randomUUID() }, campi, ADESSO);

    test("con il bonifico non si registra; riletto il conto di adesso sì, con la stessa contabile", async () => {
      const quale = await contabile();
      // Anche se quando ha aperto la pagina l'IBAN non c'era ancora.
      const senza = await compila(1, { contabile: quale });
      await scrivi("MARTA 1");
      expect(await invia(senza)).toEqual({ esito: "conto-cambiato" });
      const primo = await compila(1, { contabile: quale });
      await scrivi("MARTA 2");
      expect(await invia(primo)).toEqual({ esito: "conto-cambiato" });
      // Prima di ciò che manca nel modulo: è la cosa più urgente da leggere.
      expect(await invia({ ...primo, fattura: "" })).toEqual({ esito: "conto-cambiato" });
      expect(await quante()).toEqual(NESSUNA);
      expect(await invia(await compila(1, { contabile: quale }))).toEqual(REGISTRATO);
      expect(await quante()).toEqual(INVIATA);
    });

    test("in contanti non ferma niente", async () => {
      await scrivi("MARTA 1");
      const campi = await compila(1, { mezzo: "contanti", contabile: "" });
      await scrivi("MARTA 2");
      expect(await invia(campi)).toEqual(REGISTRATO);
    });
  });

  test("due consegne della stessa casa con la stessa contabile, insieme: ne passa una", async () => {
    await notte(MARZO);
    const marzo = await incassa(1, { parti: [[MARZO, 94000]], giorno: OGGI });
    const tutto = await compila(1);
    const con = async (incassi: string[]) => {
      const ora = await daConsegnare(1);
      return { ...tutto, incassi, visto: ora ? ilRiepilogo(ora, { incassi, correzioni: {} }).visto : "" };
    };
    const [uno, altro] = [await con([marzo]), await con(tutto.incassi.filter((i) => i !== marzo))];
    const esiti = await Promise.all([uno, altro].map((campi) => registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: randomUUID() }, campi, ADESSO)));
    expect(esiti.map((e) => e.esito).sort()).toEqual(["impedito", "registrato"]);
    expect(esiti).toContainEqual(NO("contabile", { sparita: true }));
  });

  test("se la ricevuta non si fa non resta niente, e la contabile si può usare ancora", async () => {
    const campi = await compila(1);
    const invia = () => registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: randomUUID() }, campi, ADESSO);
    componi.mockRejectedValueOnce(new typst.TypstNonRiuscito("TYPST_USCITA"));
    expect(await invia()).toMatchObject({ esito: "senza-ricevuta" });
    expect(await quante()).toEqual(NESSUNA);
    expect(await invia()).toEqual(REGISTRATO);
  });

  test("per una società serve chi la rappresenta oggi: è chi confermerà", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await notte();
    await incassa(2);
    const modulo = randomUUID();
    expect(await consegna({ casa: 2, modulo })).toEqual(REGISTRATO);
    expect(await registrata(modulo, 2)).toMatchObject({ chi: "Glicini Immobiliare S.r.l.", ritira: "Marta Ferri", rappresentante: "Marta Ferri", conferma: null });
    // I soldi sono andati sul conto della società, non a Marta: lo dice anche il registrato di oggi.
    const [{ oggi } = { oggi: "" }] = await righe<{ oggi: string }>("select (now() at time zone 'Europe/Rome')::date::text as oggi");
    expect((await laCoda(prova.db, sara, oggi)).registrati[0]?.cosa).toMatch(/ a Glicini Immobiliare S\.r\.l\.$/);
    await righe("update rappresentante set al = '2027-02-07' where id = $1", [GLICINI]);
    await notte(MARZO);
    await incassa(2, { parti: [[MARZO, 94000]], giorno: OGGI });
    expect(await consegna({ casa: 2 })).toEqual(NO("rappresentante", { conBonifico: true }));
  });

  test("l'anteprima del foglio si vede anche con il bonifico, solo quando si può registrare", async () => {
    expect(await anteprimaDellaConsegna(prova.db, sara, casaN(1), await compila(1, { contabile: "" }), OGGI)).toBeNull();
    expect(await anteprimaDellaConsegna(prova.db, sara, casaN(1), await compila(1), OGGI)).toBeInstanceOf(Buffer);
    expect(await quante()).toEqual(NESSUNA);
  });
});

// Fine del pezzo 6 (sessione 6f). Una contabile caricata e non registrata è di solito un bonifico già partito: chi apre la pagina
// dopo lo deve sapere, per non farne un altro.
describe("le contabili in sospeso", () => {
  test("si leggono nella pagina della consegna, dalla più vecchia, con chi le ha caricate; dopo la registrazione no", async () => {
    await righe("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ($1, $2, 'Elena', 'Riva') on conflict do nothing", [ID_ELENA, ID_AGENZIA]);
    expect((await daConsegnare())?.caricate).toEqual([]);
    const diElena = await contabile(1, { da: ID_ELENA });
    const diSara = await contabile(1);
    // Quella di un'altra casa non è di questa.
    await creaCasa(2);
    await contabile(2);
    const ora = await daConsegnare();
    expect(ora?.caricate.map((c) => [c.id, c.da, c.mia])).toEqual([[diElena, "Elena Riva", false], [diSara, "Sara Bianchi", true]]);
    expect(contabileInSospeso(ora?.caricate.filter((c) => !c.mia) ?? [], OGGI)).toContain("Elena Riva");
    await inviata({ contabile: diElena });
    expect((await daConsegnare())?.caricate.map((c) => c.id)).toEqual([diSara]);
  });

  // Rilettura indipendente: Sara sceglie per sbaglio il PDF del mese scorso, poi quello giusto. Il primo è già in una consegna.
  test("lo stesso PDF di una consegna già registrata per quella casa non è un dubbio; per un'altra casa sì", async () => {
    const pdf = "%PDF-del mese scorso";
    await inviata({ contabile: await contabile(1, { pdf }) });
    await contabile(1, { pdf });
    await creaCasa(2);
    const altrove = await contabile(2, { pdf });
    expect((await daConsegnare())?.caricate).toEqual([]);
    // Un bonifico solo può pagare due case: là può essere già partito.
    expect((await daConsegnare(2))?.caricate.map((c) => c.id)).toEqual([altrove]);
  });

  // Rilettura della fine del pezzo 6: un bonifico solo per febbraio e marzo, registrato per errore solo per febbraio.
  test("lo stesso PDF resta un dubbio se già allora c'era altro da consegnare; se è arrivato dopo, no", async () => {
    await notte(MARZO);
    const febbraio = (await daConsegnare())?.incassi.map((i) => i.id) ?? [];
    const marzo = await incassa(1, { parti: [[MARZO, 94000]], giorno: OGGI });
    const pdf = "%PDF-di due mesi";
    await inviata({ contabile: await contabile(1, { pdf }), incassi: febbraio });
    const ancora = await contabile(1, { pdf });
    expect((await daConsegnare())?.caricate.map((c) => c.id)).toEqual([ancora]);
    await prova.pool.query(`begin; set local session_replication_role = replica; update incasso set registrato_il = (select max(registrata_il) + interval '1 day' from consegna) where id = '${marzo}'; commit`);
    expect((await daConsegnare())?.caricate).toEqual([]);
  });
});

// Fine del pezzo 6 (sessione 6f): Sara simulata non trovava né i bonifici a cui manca il «Ricevuto» né una consegna già registrata.
describe("chi risponde al telefono ritrova la consegna", () => {
  const conferma = (consegnaId: string) => confermaIlRicevuto(prova.db, ID_MARTA, consegnaId, MERCOLEDI);
  test("in «Oggi» i bonifici senza «Ricevuto», dal più vecchio, solo della sua agenzia; confermati, spariscono", async () => {
    await creaCasa(2);
    await notte();
    await incassa(2);
    expect(await daSeguire(prova.db, sara, OGGI)).toMatchObject({ bonifici: [], quantiBonifici: 0 });
    const seconda = await inviata({ casa: 2 });
    const prima = await inviata();
    await prova.pool.query(`begin; set local session_replication_role = replica; update consegna set giorno = '2027-02-05' where id = '${prima}'; commit`);
    const letti = await daSeguire(prova.db, sara, OGGI);
    expect(letti.quantiBonifici).toBe(2);
    expect(letti.bonifici).toEqual([
      { id: prima, casaId: casaN(1), chi: "Marta Ferri", importo: 89300, giorno: "2027-02-05", via: "Via del Pratello", civico: "1", interno: "2", comune: "Bologna" },
      expect.objectContaining({ id: seconda, giorno: OGGI }),
    ]);
    expect(await daSeguire(prova.db, paola, OGGI)).toMatchObject({ bonifici: [], quantiBonifici: 0 });
    // Per 60 giorni: chi non entra mai in Connetto non resta in elenco per sempre.
    expect((await daSeguire(prova.db, sara, "2027-04-05")).bonifici.map((b) => b.id)).toEqual([prima, seconda]);
    expect((await daSeguire(prova.db, sara, "2027-04-06")).bonifici.map((b) => b.id)).toEqual([seconda]);
    await conferma(prima);
    expect((await daSeguire(prova.db, sara, OGGI)).bonifici.map((b) => b.id)).toEqual([seconda]);
    // Chi ha venduto la casa non può più premere «Ricevuto»: resterebbe in elenco per sempre.
    await prova.pool.query(`begin; set local session_replication_role = replica; update proprieta set al = '2027-02-07' where casa_id = '${casaN(2)}'; commit`);
    expect(await daSeguire(prova.db, sara, OGGI)).toMatchObject({ bonifici: [], quantiBonifici: 0 });
  });

  // Revisione OCR della 6f: di una società senza chi la rappresenta nessuno può premerlo, finché non se ne segna un altro.
  test("di una società senza chi la rappresenta, non finché nessuno può confermare", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await notte();
    await incassa(2);
    const id = await inviata({ casa: 2 });
    expect((await daSeguire(prova.db, sara, OGGI)).bonifici.map((b) => [b.id, b.chi])).toEqual([[id, "Glicini Immobiliare S.r.l."]]);
    await righe("update rappresentante set al = '2027-02-07' where id = $1", [GLICINI]);
    expect(await daSeguire(prova.db, sara, OGGI)).toMatchObject({ bonifici: [], quantiBonifici: 0 });
  });

  test("una consegna in contanti non aspetta nessun «Ricevuto»", async () => {
    await preferisce(1, "agenzia");
    await inviata({ mezzo: "contanti", contabile: "" });
    expect(await daSeguire(prova.db, sara, OGGI)).toMatchObject({ bonifici: [], quantiBonifici: 0 });
  });

  test("nella scheda della casa ci sono le consegne, con i mesi, a chi, e se è confermata", async () => {
    const consegnaId = await inviata();
    const scheda = async () => (await schedaDellaCasa(prova.db, sara, casaN(1), OGGI))?.consegne;
    const questa = { id: consegnaId, mezzo: "bonifico", importo: 89300, giorno: OGGI, delegaDel: null, chi: "Marta Ferri", rappresentante: null, da: "Sara Bianchi", mesi: [FEBBRAIO], numero: "1/2027", il: expect.any(String) as string };
    expect(await scheda()).toEqual([expect.objectContaining({ ...questa, conferma: null })]);
    await conferma(consegnaId);
    expect(await scheda()).toEqual([expect.objectContaining({ ...questa, conferma: { da: "Marta Ferri", il: expect.stringMatching(/^2027-02-10T/) as string } })]);
  });
});

describe("«Ricevuto»", () => {
  const conferma = (consegnaId: string, { chi = ID_MARTA, adesso = MERCOLEDI, db = prova.db } = {}) => confermaIlRicevuto(db, chi, consegnaId, adesso);

  test("di Marta: la conferma, il fatto nel quaderno e il PDF che lo dice; Sara lo legge", async () => {
    const consegnaId = await inviata();
    componi.mockClear();
    expect(await conferma(consegnaId)).toEqual(REGISTRATO);
    expect(await quante()).toEqual(CONFERMATA);
    expect(await righe("select consegna_id as consegna, persona_id as chi, rappresentante_id as rappresentante, confermata_il as il from conferma_della_consegna")).toEqual([
      { consegna: consegnaId, chi: ID_MARTA, rappresentante: null, il: MERCOLEDI },
    ]);
    expect(await righe("select voce, fonte, persona_id as chi, da_lavoro_id as da, casa_id as casa, consegna_id as consegna from fatto where tipo = 'consegna-ricevuta'")).toEqual([
      { voce: "consegna", fonte: "piattaforma", chi: ID_MARTA, da: null, casa: casaN(1), consegna: consegnaId },
    ]);
    expect(componi).toHaveBeenCalledTimes(1);
    expect(componi.mock.calls[0]?.[0].dati).toMatchObject({
      numero: "n.\u00a01/2027",
      conferma: { arrivata: true, testo: "Consegna confermata da Marta Ferri il 10 febbraio 2027 con «Ricevuto»." },
    });
    expect(await registrata(consegnaId)).toMatchObject({ conferma: { da: "Marta Ferri", il: expect.stringMatching(/^2027-02-10T/) as string } });
  });

  test("il PDF confermato dice ciò che c'era il giorno del bonifico, anche se intanto la casa, il nome o la regola cambiano", async () => {
    const consegnaId = await inviata();
    await righe("update casa set via = 'Via Cambiata' where id = $1", [casaN(1)]);
    componi.mockClear();
    expect(await conferma(consegnaId)).toEqual(REGISTRATO);
    const scritto = JSON.stringify(componi.mock.calls[0]?.[0].dati);
    expect(scritto).toContain("Via del Pratello 1");
    expect(scritto).not.toContain("Via Cambiata");
  });

  // Fine del pezzo 6 (sessione 6f): i quattro posti di chi sta al banco li prendevano anche i clienti, pure chi non c'entrava.
  test("con il banco pieno Marta conferma lo stesso, e chi non c'entra ha subito la sua risposta; con i clienti in fila il banco non aspetta", async () => {
    const consegnaId = await inviata();
    const lascia: (() => void)[] = [];
    const lasciaTutti = () => { for (const l of lascia.splice(0)) l(); };
    // Una ricevuta che resta a metà finché non la si lascia, e occupa il suo posto nella fila.
    const tieni = (inFila?: typeof deiClienti) => {
      const { promise: cominciato, resolve: comincia } = Promise.withResolvers<"cominciato">();
      const { promise: finita, resolve: finisci } = Promise.withResolvers<string>();
      const fine = conLaSuaRicevuta(randomUUID(), () => { comincia("cominciato"); lascia.push(() => { finisci("fatto"); }); return finita; }, inFila);
      return { cominciato, fine };
    };
    const alBanco = Array.from({ length: 4 }, () => tieni());
    await Promise.all(alBanco.map((t) => t.cominciato));
    try {
      expect(await Promise.race([conferma(consegnaId, { chi: ID_PAOLO }), attesa(3_000)])).toEqual(NON_TROVATA);
      expect(await Promise.race([conferma(consegnaId), attesa(5_000)])).toEqual(REGISTRATO);
    } finally {
      lasciaTutti();
      await Promise.all(alBanco.map((t) => t.fine));
    }
    const clienti = Array.from({ length: 3 }, () => tieni(deiClienti));
    await Promise.all(clienti.slice(0, 2).map((t) => t.cominciato));
    // Il terzo cliente aspetta il suo posto; il banco no.
    expect(await Promise.race([clienti[2]?.cominciato, attesa(200)])).toBe("ferma");
    expect(await Promise.race([conLaSuaRicevuta(randomUUID(), () => Promise.resolve("subito")), attesa(3_000)])).toBe("subito");
    lasciaTutti();
    await clienti[2]?.cominciato;
    lasciaTutti();
    await Promise.all(clienti.map((t) => t.fine));
  }, 20_000);

  test("premuto dieci volte, da due dispositivi, e poi ancora: una conferma sola, e la stessa risposta", async () => {
    const consegnaId = await inviata();
    expect(await Promise.all(Array.from({ length: 10 }, () => conferma(consegnaId)))).toEqual(Array.from({ length: 10 }, () => REGISTRATO));
    expect(await conferma(consegnaId, { adesso: new Date("2027-02-12T08:00:00Z") })).toEqual(REGISTRATO);
    expect(await quante()).toEqual(CONFERMATA);
    expect(await righe("select confermata_il as il from conferma_della_consegna")).toEqual([{ il: MERCOLEDI }]);
  });

  test("solo chi riceve: l'altro proprietario, chi abita, chi è di un'altra casa e un numero inventato trovano la stessa risposta", async () => {
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), ID_PAOLO, ID_AGENZIA]);
    await righe(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id) values ($1, $2, $3, $3, '2020-01-02', 'banco', $4)`,
      [incaricoN(1), ID_AGENZIA, ID_PAOLO, ID_SARA],
    );
    await creaCasa(2, { proprietario: ID_PAOLO });
    const consegnaId = await inviata();
    const [chiara] = await righe<{ id: string }>("select persona_id as id from inquilino where locazione_id = $1", [locazioneN(1)]);
    for (const chi of [ID_PAOLO, chiara?.id ?? "", ID_SARA, randomUUID(), "marta"]) expect(await conferma(consegnaId, { chi })).toEqual(NON_TROVATA);
    for (const quale of [randomUUID(), "1", "' or 1=1 --"]) expect(await conferma(quale)).toEqual(NON_TROVATA);
    expect(await quante()).toEqual(INVIATA);
  });

  test("non per i contanti: lì vale la firma sulla ricevuta", async () => {
    const consegnaId = await inviata({ mezzo: "contanti" });
    expect(await conferma(consegnaId)).toEqual(NON_TROVATA);
    expect(await quante()).toMatchObject({ conferme: 0 });
  });

  test("chi riceve cambia fra «Inviata» e «Ricevuto»: conferma chi ha avuto quel bonifico, finché possiede la casa", async () => {
    const consegnaId = await inviata();
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-02-09')", [casaN(1), ID_PAOLO, ID_AGENZIA]);
    // La versione nuova dell'incarico indica Paolo, ed entra firmata da tutti e due.
    const nuovo = randomUUID();
    await prova.pool.query(`begin;
      insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id, salvato_il, salvato_da_lavoro_id)
        select '${nuovo}', casa_id, agenzia_id, 2, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, '${ID_PAOLO}', '2027-02-09T09:00:00Z', salvato_da_lavoro_id from incarico where casa_id = '${casaN(1)}';
      insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
        select '${nuovo}', '${ID_AGENZIA}', chi::uuid, chi::uuid, '2027-02-09', 'banco', '${ID_SARA}' from unnest(array['${ID_MARTA}', '${ID_PAOLO}']) chi;
      commit`);
    expect(await conferma(consegnaId, { chi: ID_PAOLO })).toEqual(NON_TROVATA);
    await righe("update proprieta set al = '2027-02-09' where casa_id = $1 and persona_id = $2", [casaN(1), ID_MARTA]);
    expect(await conferma(consegnaId)).toEqual(NON_TROVATA);
    await righe("update proprieta set al = '2027-02-10' where casa_id = $1 and persona_id = $2", [casaN(1), ID_MARTA]);
    expect(await conferma(consegnaId)).toEqual(REGISTRATO);
  });

  test("per una società lo preme chi la rappresenta quel giorno, non chi la rappresentava alla consegna", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await notte();
    await incassa(2);
    const consegnaId = await inviata({ casa: 2 });
    await righe("update rappresentante set al = '2027-02-09' where id = $1", [GLICINI]);
    const [nuovo] = await righe<{ id: string }>(
      `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, '2027-02-10', 'visura-camerale', '2027-02-10') returning id`,
      [GLICINI, ID_PAOLO, ID_AGENZIA],
    );
    expect(await conferma(consegnaId)).toEqual(NON_TROVATA);
    componi.mockClear();
    expect(await conferma(consegnaId, { chi: ID_PAOLO })).toEqual(REGISTRATO);
    expect(await righe("select persona_id as chi, rappresentante_id as rappresentante from conferma_della_consegna")).toEqual([{ chi: ID_PAOLO, rappresentante: nuovo?.id }]);
    expect(JSON.stringify(componi.mock.calls[0]?.[0].dati)).toContain("da Paolo Gentile, per Glicini Immobiliare S.r.l., il 10 febbraio 2027");
  });

  test("se il PDF non si fa il «Ricevuto» non parte, e si può riprovare", async () => {
    const consegnaId = await inviata();
    componi.mockRejectedValueOnce(new typst.TypstNonRiuscito("TYPST_TEMPO"));
    expect(await conferma(consegnaId)).toMatchObject({ esito: "senza-ricevuta" });
    expect(await quante()).toEqual(INVIATA);
    expect(await conferma(consegnaId)).toEqual(REGISTRATO);
  });

  test("mentre la casa cambia, il «Ricevuto» aspetta", async () => {
    const consegnaId = await inviata();
    let premuto: Promise<{ esito: string }> = Promise.resolve(NON_TROVATA);
    await prova.db.transaction(async (tx) => {
      await tx.execute(`select 1 from casa where id = '${casaN(1)}' for no key update`);
      premuto = conferma(consegnaId);
      expect(await Promise.race([premuto, attesa(300)])).toBe("ferma");
    });
    expect(await premuto).toEqual(REGISTRATO);
  });

  test("mentre cambia chi rappresenta la società, il «Ricevuto» aspetta: chi non la rappresenta più trova che non c'è", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await notte();
    await incassa(2);
    const consegnaId = await inviata({ casa: 2 });
    let premuto: Promise<{ esito: string }> = Promise.resolve(REGISTRATO);
    await prova.db.transaction(async (tx) => {
      // Come il cambio dalla scheda della società (rappresentante.server.ts), che chiude solo la società.
      await tx.execute(`select 1 from societa where id = (select societa_id from consegna where id = '${consegnaId}') for no key update`);
      premuto = conferma(consegnaId);
      expect(await Promise.race([premuto, attesa(300)])).toBe("ferma");
      await tx.execute(`update rappresentante set al = '2027-02-09' where id = '${GLICINI}'`);
    });
    expect(await premuto).toEqual(NON_TROVATA);
    expect(await quante()).toMatchObject({ conferme: 0 });
  });
});

describe("«Cambia» (scelta E)", () => {
  const fatti = () =>
    righe("select prima, dopo, fonte, persona_id as chi, da_lavoro_id as da, casa_id as casa, il from fatto where tipo = 'preferenza-cambiata' order by il, id");
  const come = async (n = 1) => (await righe<{ come: Preferenza | null }>("select consegna_preferita as come from casa where id = $1", [casaN(n)]))[0]?.come;
  const daMarta = (dopo: Preferenza, { chi = ID_MARTA, casa = casaN(1), adesso = ADESSO } = {}) => cambiaLaPreferenza(prova.db, casa, dopo, { personaId: chi }, adesso);
  const daSara = (dopo: Preferenza, { operatore: chi = sara, fonte = "banco", casa = casaN(1), adesso = ADESSO }: { operatore?: typeof sara; fonte?: FonteDellaPreferenza; casa?: string; adesso?: Date } = {}) =>
    cambiaLaPreferenza(prova.db, casa, dopo, { operatore: chi, fonte }, adesso);

  // L'ora si prende quando la richiesta arriva, il turno quando la casa è libera: chi ha chiesto prima può scrivere dopo
  // (trovato dalla prova di sforzo, fine del pezzo 6).
  test("due cambi quasi insieme restano nell'ordine in cui sono stati fatti, anche se il secondo aveva chiesto per primo", async () => {
    const prima = new Date(ADESSO.getTime() - 40);
    expect(await daMarta("agenzia")).toEqual({ esito: "cambiata" });
    expect(await daSara("bonifico", { adesso: prima })).toEqual({ esito: "cambiata" });
    expect(await fatti()).toMatchObject([{ prima: "bonifico", dopo: "agenzia" }, { prima: "agenzia", dopo: "bonifico" }]);
  });

  test("da Marta, e da Sara con la fonte: ogni cambio resta con la data, chi, e com'era prima", async () => {
    expect(await daMarta("agenzia")).toEqual({ esito: "cambiata" });
    expect(await come()).toBe("agenzia");
    expect(await daSara("bonifico", { fonte: "telefono", adesso: MERCOLEDI })).toEqual({ esito: "cambiata" });
    expect(await come()).toBe("bonifico");
    expect(await fatti()).toEqual([
      { prima: "bonifico", dopo: "agenzia", fonte: "piattaforma", chi: ID_MARTA, da: null, casa: casaN(1), il: ADESSO },
      { prima: "agenzia", dopo: "bonifico", fonte: "telefono", chi: null, da: ID_SARA, casa: casaN(1), il: MERCOLEDI },
    ]);
  });

  test("la stessa scelta non è un cambio; chi non aveva mai scelto partiva da «in agenzia»", async () => {
    await creaCasa(2);
    expect(await daMarta("bonifico")).toEqual({ esito: "uguale" });
    expect(await daMarta("agenzia", { casa: casaN(2) })).toEqual({ esito: "uguale" });
    expect(await fatti()).toEqual([]);
    expect(await daMarta("bonifico", { casa: casaN(2) })).toEqual({ esito: "cambiata" });
    expect(await fatti()).toMatchObject([{ prima: "agenzia", dopo: "bonifico" }]);
  });

  test("solo chi riceve: l'altro proprietario, chi abita, chi non la possiede più e un'altra agenzia no", async () => {
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), ID_PAOLO, ID_AGENZIA]);
    const [chiara] = await righe<{ id: string }>("select persona_id as id from inquilino where locazione_id = $1", [locazioneN(1)]);
    for (const chi of [ID_PAOLO, chiara?.id ?? "", randomUUID(), "marta"]) expect(await daMarta("agenzia", { chi })).toEqual(NON_TROVATA);
    for (const casa of [randomUUID(), "1"]) expect(await daMarta("agenzia", { casa })).toEqual(NON_TROVATA);
    expect(await daSara("agenzia", { operatore: paola })).toEqual(NON_TROVATA);
    await righe("update proprieta set al = '2027-02-07' where casa_id = $1 and persona_id = $2", [casaN(1), ID_MARTA]);
    expect(await daMarta("agenzia")).toEqual(NON_TROVATA);
    expect(await come()).toBe("bonifico");
    expect(await fatti()).toEqual([]);
  });

  test("per una società lo cambia chi la rappresenta oggi; se il canone non passa da ƎE non c'è niente da cambiare", async () => {
    await creaCasa(2, { dellaSocieta: true });
    await creaCasa(3);
    await righe("alter table incarico disable trigger user");
    await righe("update incarico set dove_paga = 'bonifico-proprietario', termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null, numero_visibile = true where casa_id = $1", [casaN(3)]);
    await righe("alter table incarico enable trigger user");
    expect(await daMarta("bonifico", { casa: casaN(2) })).toEqual({ esito: "cambiata" });
    expect(await daMarta("bonifico", { casa: casaN(3) })).toEqual(NON_TROVATA);
    await righe("update rappresentante set al = '2027-02-07' where id = $1", [GLICINI]);
    expect(await daMarta("agenzia", { casa: casaN(2) })).toEqual(NON_TROVATA);
  });

  test("la scheda della casa li tiene tutti, dal più vecchio, con chi e come l'ha detto; la coda dice i suoi a Sara", async () => {
    await daMarta("agenzia");
    await daSara("bonifico", { fonte: "telefono", adesso: MERCOLEDI });
    const letta = await schedaDellaCasa(prova.db, sara, casaN(1), "2027-02-10");
    expect(letta?.incarico.preferenza).toBe("bonifico");
    expect(letta?.preferenze).toEqual([
      { giorno: OGGI, il: expect.any(String) as string, chi: "Marta Ferri", fonte: "piattaforma", dopo: "agenzia" },
      { giorno: "2027-02-10", il: expect.any(String) as string, chi: "Sara Bianchi", fonte: "telefono", dopo: "bonifico" },
    ]);
    expect((await laCoda(prova.db, sara, "2027-02-10")).registrati).toMatchObject([{ cosa: "Come si consegna il canone: da qui in poi con bonifico", dove: "Via del Pratello 1, int. 2, Bologna", a: `/lavoro/case/${casaN(1)}` }]);
    // Quello di Marta non è lavoro di chi sta al banco.
    expect((await laCoda(prova.db, sara, OGGI)).registrati).toEqual([]);
  });

  test("premuto dieci volte insieme, un cambio solo; una consegna già inviata non cambia", async () => {
    const consegnaId = await inviata();
    const tutti = await Promise.all(Array.from({ length: 10 }, () => daMarta("agenzia")));
    expect(tutti.map((e) => e.esito).sort()).toEqual(["cambiata", ...Array.from({ length: 9 }, () => "uguale")]);
    expect(await fatti()).toHaveLength(1);
    expect(await registrata(consegnaId)).toMatchObject({ mezzo: "bonifico" });
  });
});

// Chi scrive nel database senza passare dall'app.
describe("scritto nel database", () => {
  type AMano = { mezzo?: string; contabile?: string | null; dati?: string | null; delegato?: string | null };
  // Una consegna con bonifico come la scriverebbe l'app; ogni prova ne cambia un pezzo.
  const aMano = async (a: AMano = {}) => {
    const id = randomUUID();
    const { mezzo = "bonifico", dati = "{}", delegato = null } = a;
    const quale = a.contabile === undefined ? await contabile() : a.contabile;
    const c = await prova.pool.connect();
    try {
      await c.query("begin");
      await c.query(
        `insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, fattura, delegato, delega_del, da_lavoro_id) values ($1, $2, $3, $4, $5, $6, 89300, $7, '12/2027', $8, $9, $10)`,
        [id, casaN(1), ID_AGENZIA, incaricoN(1), ID_MARTA, OGGI, mezzo, delegato, delegato && "2027-02-07", ID_SARA],
      );
      await c.query(
        `insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso) select $1, id, 94000, 4700, 4700 from canone_del_mese where locazione_id = $2 and mese = '${FEBBRAIO}'`,
        [id, locazioneN(1)],
      );
      await c.query("update incasso set consegna_id = $1 where locazione_id = $2", [id, locazioneN(1)]);
      await c.query("insert into ricevuta (id, consegna_id, dati) values ($1, $1, $2)", [id, dati]);
      await c.query(FILE_FINTI);
      if (quale) await c.query("update contabile_della_consegna set consegna_id = $1 where id = $2", [id, quale]);
      await c.query("commit");
      return "accettata";
    } catch (e) {
      await c.query("rollback");
      return vincolo(e);
    } finally {
      c.release();
    }
  };

  test("un bonifico ha la sua contabile, della sua casa, e i dati della ricevuta; i contanti no", async () => {
    await creaCasa(2);
    expect(await aMano({ contabile: null })).toBe("consegna_completa");
    expect(await aMano({ contabile: await contabile(2) })).toBe("consegna_completa");
    expect(await aMano({ dati: null })).toBe("consegna_completa");
    expect(await aMano({ delegato: "Davide Serra" })).toBe("consegna_bonifico_senza_delega");
    expect(await aMano({ mezzo: "contanti" })).toBe("consegna_completa");
    expect(await aMano({ mezzo: "contanti", contabile: null })).toBe("consegna_completa");
    expect(await aMano({ mezzo: "assegno" })).toBe("consegna_mezzo");
    expect(await quante()).toEqual(NESSUNA);
    expect(await aMano()).toBe("accettata");
  });

  test("la contabile usata non cambia, non passa a un'altra consegna e non si cancella", async () => {
    await inviata();
    expect(await rifiutata("update contabile_della_consegna set contenuto = '%PDF-altro'")).toBe("contabile_della_consegna_conservata");
    expect(await rifiutata("update contabile_della_consegna set consegna_id = null")).toBe("contabile_della_consegna_conservata");
    expect(await rifiutata("delete from contabile_della_consegna")).toBe("contabile_della_consegna_conservata");
  });

  test("la conferma: solo di chi ha ricevuto, solo di un bonifico, mai prima, con il suo PDF, e non si cambia più", async () => {
    const consegnaId = await inviata();
    const scrivi = (persona: string, il: string, consegnata = consegnaId, rappresentante: string | null = null) =>
      rifiutata("insert into conferma_della_consegna (consegna_id, persona_id, rappresentante_id, confermata_il) values ($1, $2, $3, $4)", [consegnata, persona, rappresentante, il]);
    expect(await scrivi(ID_PAOLO, "2027-02-10T09:00:00Z")).toBe("conferma_valida");
    expect(await scrivi(ID_MARTA, "2027-02-07T09:00:00Z")).toBe("conferma_valida");
    expect(await scrivi(ID_MARTA, "2027-02-10T09:00:00Z")).toBe("consegna_completa");
    expect(await quante()).toEqual(INVIATA);
    expect(await rifiutata("insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) select id, 'confermata', '%PDF-finto' from ricevuta where consegna_id = $1", [consegnaId])).toBe("consegna_completa");
    expect(await confermaIlRicevuto(prova.db, ID_MARTA, consegnaId, MERCOLEDI)).toEqual(REGISTRATO);
    expect(await scrivi(ID_MARTA, "2027-02-11T09:00:00Z")).toBe("conferma_della_consegna_pkey");
    expect(await rifiutata("update conferma_della_consegna set confermata_il = now()")).toBe("conferma_della_consegna_conservata");
    expect(await rifiutata("delete from conferma_della_consegna")).toBe("conferma_della_consegna_conservata");

    await creaCasa(2);
    await notte();
    await incassa(2);
    const contanti = await inviata({ casa: 2, mezzo: "contanti" });
    expect(await scrivi(ID_MARTA, "2027-02-10T09:00:00Z", contanti)).toBe("conferma_valida");
  });

  test("con la transazione di un altro ancora aperta, la seconda conferma aspetta e trova la prima", async () => {
    const consegnaId = await inviata();
    let seconda: Promise<EsitoConsegna | { esito: string }> = Promise.resolve(NON_TROVATA);
    await prova.db.transaction(async (tx) => {
      expect(await confermaIlRicevuto(tx as unknown as Database, ID_MARTA, consegnaId, MERCOLEDI)).toEqual(REGISTRATO);
      seconda = confermaIlRicevuto(prova.db, ID_MARTA, consegnaId, MERCOLEDI);
      expect(await Promise.race([seconda, attesa(300)])).toBe("ferma");
    });
    expect(await seconda).toEqual(REGISTRATO);
    expect(await quante()).toEqual(CONFERMATA);
  });
});
