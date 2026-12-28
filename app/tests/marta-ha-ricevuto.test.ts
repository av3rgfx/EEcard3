import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { contoInventato, ibanInventato } from "../prova/iban-inventati";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import { GIORNI_IN_DA_FARE, type RicevutoInPagina } from "../src/clienti/arrivo";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { leCaseDelCliente, leCaseInSql } from "../src/guardiano/case-del-cliente.server";
import { registraLArrivo } from "../src/lavoro/arrivo.server";
import { laCoda } from "../src/lavoro/coda.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { aggiungiIlMese } from "../src/lavoro/mese-da-prima.server";
import { mentreSiRegistra } from "../src/lavoro/una-volta-sola.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { cambiaDovePaga, casaN, creaCasa, GLICINI, incaricoN, locazioneN, personaN } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// «Marta ha ricevuto» (pezzo 7, sessione 7e; docs/storie-di-prova.md, «Pezzo 7»; PRODUCT.md §10.3 e §10.7): «Ricevuto» e «È arrivato di
// meno» dalla casa di chi riceve il canone sul suo conto, senza nessuna contabile e senza che chi abita la casa faccia niente; e che cosa
// ne legge ciascuno. Le regole sul database sono in arrivo.test.ts. Si guarda tutto ciò che arriva al browser, e si preme ciò che la
// pagina ha dato. Via dei Tigli 14, di Marta e Paolo, con Luca e Anna: 1.275,00 € entro il 5. Solo dati inventati.

const [MARTA, PAOLO, LUCA, ANNA, GIORGIO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it", "luca.benassi@esempio.it", "anna.galli@esempio.it", "giorgio.valli@esempio.it"] as const;
const [MARZO, APRILE] = ["2027-03-01", "2027-04-01"] as const;
const ID_MARTA = idDi("proprietario");
const GLICINI_SRL = "Glicini Immobiliare S.r.l.";
type Risposta = { esito?: string; perche?: string; chiesti?: string[]; modulo?: string };
type Dati = LeCaseInPagina & { casa: CasaInPagina | null } & RicevuteInPagina & Risposta;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const il = (giorno: string, ora = "10:12") => vi.setSystemTime(new Date(`${giorno}T${ora}:00${giorno < "2027-03-28" ? "+01:00" : "+02:00"}`));
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
const apre = async (email: string, indirizzo = "/casa") => (await dispositivo(email))(indirizzo);
const laCasa = async (email: string, casaId: string = ID_TIGLI) => {
  const { casa } = (await apre(email, `/casa/${casaId}`)).dati;
  if (!casa) throw new Error("manca la casa");
  return casa;
};
const daPremere = async (email: string, casaId: string = ID_TIGLI) => {
  const { ricevuti } = await laCasa(email, casaId);
  const [r] = ricevuti;
  if (!r || ricevuti.length !== 1) throw new Error(`«Ricevuto» in pagina: ${String(ricevuti.length)}`);
  return r;
};
// Il modulo come lo manda la pagina, con ciò che si leggeva; «importo» solo se è arrivato di meno.
type Tocco = { importo?: string; visti?: string[]; casaId?: string; modulo?: string; altro?: Record<string, string> };
const campiDi = (r: RicevutoInPagina, { importo, visti = [], modulo, altro }: Tocco = {}) => ({ intento: "arrivato", affitto: r.affitto, per: r.per, mese: r.mese, incarico: r.incarico, modulo: modulo ?? r.modulo, visti: visti.join(","), ...(importo !== undefined && { importo }), ...altro });
const preme = async (email: string, r: RicevutoInPagina, tocco: Tocco = {}) => {
  const { stato, dati, testo } = await (await dispositivo(email))(`/casa/${tocco.casaId ?? ID_TIGLI}`, { invia: campiDi(r, tocco) });
  return { stato, testo, esito: dati.esito, perche: dati.perche, chiesti: dati.chiesti };
};
const REGISTRATO = { stato: 200, esito: "registrato" };
const daSara = (mese: string, visto: number, importo?: string) =>
  registraLArrivo(prova.db, { operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } }, { locazioneId: ID_LOCAZIONE_IN_CORSO, aChiId: ID_MARTA, modulo: randomUUID() }, { mesi: [`${mese}/${String(visto)}`], visti: [], incarico: "1", ...(importo !== undefined && { importo }) }, new Date());
const quanti = async () => (await righe<{ arrivi: number; totale: number }>("select count(*)::int as arrivi, coalesce(sum(importo), 0)::int as totale from arrivo"))[0];
const DOVE_SI_PAGA_A_CHI_POSSIEDE = `update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null`;
const conAccount = (personaId: string, email: string) => righe("insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', $1, $2, true, now())", [personaId, email]);

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il(MARZO);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  process.env.DATABASE_URL = prova.url;
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  await aMano(`${DOVE_SI_PAGA_A_CHI_POSSIEDE}; update casa set attiva_dal = '${MARZO}'`);
  [sara] = (await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDi("operatore")],
  )) as [Operatore];
  dispositivo = await iDispositivi<Dati>(prova);
}, 60_000);
// Ogni prova riparte da marzo appena nato. I mesi di prima non ci sono: Connetto comincia il 1° marzo.
beforeEach(async () => {
  await aMano(`truncate arrivo, incasso, parte_dell_incasso, canone_del_mese, ricevuta, serie_delle_ricevute cascade; delete from incarico where versione > 1;
    delete from casa where id <> '${ID_TIGLI}' and via = 'Via del Pratello'; delete from proprieta where casa_id::text like '%aaaa%'; delete from inquilino where locazione_id::text like '%bbbb%';
    delete from locazione where id::text like '%bbbb%'; delete from incarico where casa_id::text like '%aaaa%'; delete from firma_dell_incarico where incarico_id::text like '%dddd%';
    delete from rappresentante where societa_id = '${GLICINI}'; delete from societa where id = '${GLICINI}'`);
  il(MARZO);
  await notte(MARZO);
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("«Ricevuto», senza che chi abita la casa abbia fatto niente", () => {
  test("prima della scadenza c'è già, meno in vista e fuori da «Da fare»; dal giorno dopo è la cosa da fare", async () => {
    il("2027-03-05");
    await creaCasa(prova.pool, 1, { dal: APRILE, attivaDal: MARZO });
    expect(await laCasa(MARTA)).toMatchObject({ titolo: "Marzo: Luca Benassi e Anna Galli pagano entro venerdì 5", calma: "Per ora non devi fare nulla." });
    expect(await daPremere(MARTA)).toMatchObject({ daFare: false, titolo: "Vedi già i soldi di marzo sul tuo conto?", cifra: "1.275,00 €", da: "da Luca Benassi e Anna Galli", ultimo: null, scritti: [] });
    expect((await apre(MARTA)).dati.daFare).toEqual([]);
    il("2027-03-06");
    expect(await laCasa(MARTA)).toMatchObject({ titolo: "Marzo: da confermare", calma: null });
    expect(await daPremere(MARTA)).toMatchObject({ daFare: true, titolo: "Hai visto i soldi di marzo sul tuo conto?" });
    const { dati } = await apre(MARTA);
    expect(dati.daFare).toEqual([
      { href: `/casa/${ID_TIGLI}`, casa: "Via dei Tigli 14, int. 3, Bologna", ruolo: "la possiedi tu", mese: `${MARZO}/127500`, titolo: "Hai visto i soldi di marzo sul tuo conto?", testo: "1.275,00 € da Luca Benassi e Anna Galli." },
    ]);
    expect(dati.calma).toBeNull();
  });

  test("lei preme: è registrato, e lei, Paolo, Luca e Anna leggono chi, quando e quanto; niente di ƎE", async () => {
    il("2027-03-08");
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject(REGISTRATO);
    const marta = await laCasa(MARTA);
    expect(marta).toMatchObject({ titolo: "Marzo è pagato", confermati: [{ testo: "Hai confermato 1.275,00 € l'8 marzo." }], registrati: [{ testo: "Hai confermato 1.275,00 € per marzo, l'8 marzo." }], pagamenti: [], soldi: [], ricevutaFirmata: null });
    for (const chi of [PAOLO, LUCA, ANNA]) {
      const casa = await laCasa(chi);
      expect(casa).toMatchObject({ titolo: "Marzo è pagato", confermati: [{ testo: "Marta Ferri ha confermato 1.275,00 € l'8 marzo." }], ricevuti: [], registrati: [], pagamenti: [] });
      expect(casa.ricevutaFirmata).toBe(chi === PAOLO ? null : "Se ti serve una ricevuta firmata, chiedila a Marta Ferri.");
    }
    // Nessuna ricevuta, nessuna consegna, niente in coda per Sara; la prossima ricevuta di ƎE è ancora la n. 1.
    expect(await righe("select (select count(*)::int from ricevuta) as ricevute, (select count(*)::int from consegna) as consegne, (select count(*)::int from serie_delle_ricevute) as serie")).toEqual([{ ricevute: 0, consegne: 0, serie: 0 }]);
    expect(JSON.stringify(await laCoda(prova.db, sara, "2027-03-08"))).not.toContain(ID_TIGLI);
    // Aprile si può già confermare, se arriva prima.
    expect(await daPremere(MARTA)).toMatchObject({ daFare: false, mese: `${APRILE}/127500`, ultimo: "L'ultimo che hai confermato: 1.275,00 € per marzo, l'8 marzo." });
  });

  test("chi abita la casa non legge né un ritardo né un rimprovero, e nessuno scrive che ha detto qualcosa", async () => {
    il("2027-03-09");
    const { testo } = await apre(LUCA, `/casa/${ID_TIGLI}`);
    expect(await laCasa(LUCA)).toMatchObject({ titolo: "Marzo: non ancora confermato", calma: "Era da pagare entro il 5.", ricevuti: [], mesiDiPrima: [] });
    expect(testo).toContain("Se hai già fatto il bonifico non devi fare altro: Marta Ferri lo conferma quando vede i soldi sul conto, e lo leggi qui.");
    for (const chi of [MARTA, PAOLO, LUCA, ANNA]) expect((await apre(chi, `/casa/${ID_TIGLI}`)).testo).not.toMatch(/ritardo|in arretrato|ha detto|dice che|sollecit(o|iamo)/i);
    expect(await laCasa(PAOLO)).toMatchObject({ titolo: "Marzo: non ancora confermato", calma: "Lo conferma Marta Ferri, quando vede i soldi sul conto. Non devi fare nulla." });
  });

  // Rilettura della fine del pezzo 7: chi non entra in Connetto non preme «Ricevuto», e chi aspetta deve sapere che passa da ƎE.
  test("Marta non entra in Connetto: chi aspetta legge che lo conferma tramite ƎE, anche dei mesi di prima e prima che la notte scriva il mese", async () => {
    await righe("update account set fermato_il = now() where email = $1", [MARTA]);
    try {
      il("2027-03-09");
      expect(await laCasa(PAOLO)).toMatchObject({ calma: "Lo conferma Marta Ferri tramite ƎE, quando vede i soldi sul conto. Non devi fare nulla." });
      const lucaLegge = "Se hai già fatto il bonifico non devi fare altro: Marta Ferri lo conferma tramite ƎE quando vede i soldi sul conto, e lo leggi qui.";
      expect((await laCasa(LUCA)).dove?.ricevuta).toBe(lucaLegge);
      il(APRILE);
      expect((await laCasa(LUCA)).dove?.ricevuta).toBe(lucaLegge);
      expect((await laCasa(LUCA)).mesiDiPrima).toEqual(["Marzo: Marta Ferri non ha ancora confermato 1.275,00 €. Se li hai già mandati non devi fare altro: li conferma tramite ƎE."]);
      expect((await laCasa(PAOLO)).mesiDiPrima).toEqual(["Marzo: 1.275,00 € da Luca Benassi e Anna Galli. Li conferma Marta Ferri tramite ƎE, quando li vede sul conto."]);
      // Da aprile si paga a Paolo, che entra: marzo lo può confermare anche lui, e nessuno deve passare da ƎE.
      await notte(APRILE);
      await cambiaDovePaga(prova.pool, ID_TIGLI, "bonifico-proprietario", APRILE, idDi("coproprietario"));
      il("2027-04-06");
      expect((await laCasa(LUCA)).mesiDiPrima).toEqual([expect.stringMatching(/^Marzo: (Marta Ferri o Paolo Gentile|Paolo Gentile o Marta Ferri) non ha ancora confermato 1\.275,00 €\. Se li hai già mandati non devi fare altro\.$/)]);
    } finally {
      await righe("update account set fermato_il = null where email = $1", [MARTA]);
    }
  });
});

describe("«È arrivato di meno»", () => {
  test("1.180,00 €: si legge quanto manca, il resto resta da confermare, e serve dire che sono altri soldi", async () => {
    il("2027-03-08");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "1.180,00" })).toMatchObject(REGISTRATO);
    expect(await laCasa(MARTA)).toMatchObject({ titolo: "Marzo: pagato in parte", calma: "Sono arrivati 1.180,00 €, mancano 95,00 €.", confermati: [{ testo: "Hai confermato 1.180,00 € l'8 marzo." }] });
    expect(await laCasa(LUCA)).toMatchObject({ titolo: "Marzo: manca ancora una parte", confermati: [{ testo: "Marta Ferri ha confermato 1.180,00 € l'8 marzo." }] });
    expect(await laCasa(PAOLO)).toMatchObject({ calma: "Sono arrivati 1.180,00 €, mancano 95,00 €. Il resto lo conferma Marta Ferri, quando vede i soldi sul conto. Non devi fare nulla." });
    il("2027-03-12");
    const resto = await daPremere(MARTA);
    expect(resto).toMatchObject({ titolo: "Vedi altri 95,00 € di marzo sul tuo conto?", delMese: "Di marzo mancano ancora 95,00 €.", daFare: true, scritti: [{ testo: "Hai già confermato 1.180,00 € per marzo, l'8 marzo.", sempre: true }] });
    const domanda = await preme(MARTA, resto);
    expect(domanda).toMatchObject({ stato: 409, esito: "altri-soldi", chiesti: resto.scritti.map((s) => s.id) });
    expect(await quanti()).toEqual({ arrivi: 1, totale: 118_000 });
    expect(await preme(MARTA, resto, { visti: resto.scritti.map((s) => s.id) })).toMatchObject(REGISTRATO);
    expect((await laCasa(LUCA)).confermati.map((c) => c.testo)).toEqual(["Marta Ferri ha confermato 1.180,00 € l'8 marzo.", "Marta Ferri ha confermato 95,00 € il 12 marzo."]);
  });

  test("di più di quanto manca, zero, o una cifra che non si legge: non si registra niente, e si dice perché", async () => {
    il("2027-03-08");
    const r = await daPremere(MARTA);
    expect(await preme(MARTA, r, { importo: "1.300,00" })).toMatchObject({ stato: 409, perche: "Per marzo mancano 1.275,00 €: qui non si scrive di più. Se è arrivato di più, conferma il mese e chiama ƎE." });
    for (const importo of ["", "0", "-5", "mille"]) expect(await preme(MARTA, r, { importo })).toMatchObject({ stato: 409, perche: "Scrivi quanto è arrivato, per esempio 1.180,00." });
    expect(await quanti()).toEqual({ arrivi: 0, totale: 0 });
  });
});

describe("gli stessi soldi scritti due volte", () => {
  test("due telefoni con la stessa pagina, o Sara al telefono: resta il primo, e l'altro legge chi, quando e quanto", async () => {
    il("2027-03-08", "09:30");
    const [primo, secondo] = [await daPremere(MARTA), await daPremere(MARTA)];
    expect(primo.modulo).not.toBe(secondo.modulo);
    expect(await preme(MARTA, primo)).toMatchObject(REGISTRATO);
    il("2027-03-08", "15:00");
    expect(await preme(MARTA, secondo)).toMatchObject({ stato: 409, esito: "gia-pagato", perche: "Non si è registrato niente di nuovo: per marzo hai già confermato 1.275,00 € alle 9:30." });
    expect(await quanti()).toEqual({ arrivi: 1, totale: 127_500 });
  });

  test("Sara l'ha scritto mentre la pagina di Marta era aperta, tutto o in parte", async () => {
    il("2027-03-08", "09:30");
    const aperta = await daPremere(MARTA);
    expect(await daSara(MARZO, 127_500, "500,00")).toEqual({ esito: "registrato" });
    il("2027-03-10");
    const inParte = await preme(MARTA, aperta);
    expect(inParte).toMatchObject({ stato: 409, esito: "cambiato", perche: "Non si è registrato niente: mentre la pagina era aperta quanto manca per marzo è cambiato, ƎE ha già scritto 500,00 € l'8 marzo alle 9:30. Guarda la cifra nuova e, se la vedi sul conto, conferma quella." });
    expect(inParte.testo).not.toMatch(/Sara|Bianchi/);
    expect((await laCasa(MARTA)).confermati.map((c) => c.testo)).toEqual(["500,00 € arrivati a te: confermato da te, al telefono, scritto da ƎE l'8 marzo. Se non ti risulta, chiama ƎE."]);
    expect(await quanti()).toEqual({ arrivi: 1, totale: 50_000 });
  });

  test("il modulo inviato due volte, anche insieme e con un'altra cifra: vale la prima, e la pagina dice quella", async () => {
    il("2027-03-08");
    const r = await daPremere(MARTA);
    const marta = await dispositivo(MARTA);
    const invia = (importo?: string) => marta(`/casa/${ID_TIGLI}`, { invia: campiDi(r, importo ? { importo } : {}) });
    const tutte = await Promise.all([invia("1.180,00"), invia("1.180,00"), invia("1.180,00")]);
    expect(tutte.map((t) => t.dati.esito)).toEqual(["registrato", "registrato", "registrato"]);
    // La risposta si è persa, e il modulo torna con un'altra cifra.
    expect((await invia("900,00")).dati.esito).toBe("registrato");
    expect((await invia()).dati.esito).toBe("registrato");
    const { registrati, confermati } = await laCasa(MARTA);
    expect(registrati).toEqual([{ id: r.modulo, testo: "Hai confermato 1.180,00 € per marzo, l'8 marzo." }]);
    expect(confermati).toHaveLength(1);
    expect(await quanti()).toEqual({ arrivi: 1, totale: 118_000 });
  });

  test("mentre un «Ricevuto» si sta registrando la pagina che controlla aspetta, invece di dire che non è arrivato", async () => {
    il("2027-03-08");
    const marta = await dispositivo(MARTA);
    const controlla = async () => (await marta(`/casa/${ID_TIGLI}`, { metodo: "HEAD" })).stato;
    expect(await controlla()).toBe(200);
    let finisci: () => void = () => undefined;
    const inCorso = mentreSiRegistra(ID_LOCAZIONE_IN_CORSO, () => new Promise<void>((poi) => (finisci = poi)));
    expect(await controlla()).toBe(503);
    finisci();
    await inCorso;
    expect(await controlla()).toBe(200);
  });

  test("marzo confermato il 1° aprile, e il 6 «Ricevuto» su aprile: prima si vede l'ultimo, poi si risponde che sono altri", async () => {
    il(APRILE);
    await notte(APRILE);
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject(REGISTRATO);
    il("2027-04-06");
    const aprile = await daPremere(MARTA);
    expect(aprile).toMatchObject({ mese: `${APRILE}/127500`, ultimo: "L'ultimo che hai confermato: 1.275,00 € per marzo, il 1° aprile.", scritti: [{ testo: "Hai già confermato 1.275,00 € per marzo, il 1° aprile." }] });
    expect(await preme(MARTA, aprile)).toMatchObject({ stato: 409, esito: "altri-soldi" });
    expect(await preme(MARTA, aprile, { visti: aprile.scritti.map((s) => s.id) })).toMatchObject(REGISTRATO);
  });
});

// Un bonifico solo, e due case con lo stesso inquilino: senza la domanda si conferma in tutte e due (sessione 7m).
describe("un inquilino con due case della stessa persona", () => {
  const CHIARA = "chiara.monti@esempio.it";
  const insieme = async (c: Parameters<typeof creaCasa>[2] = {}) => {
    await creaCasa(prova.pool, 1, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", inquilino: 1 });
    await creaCasa(prova.pool, 2, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", inquilino: 1, canone: 70_000, ...c });
    await notte(MARZO);
  };
  // Un bonifico solo per due case: senza dirlo, «No, sono gli stessi» sembra la risposta giusta, e la seconda casa resta da pagare (sessione 7m).
  const DI_UN_BONIFICO_SOLO = "Se era un bonifico solo per tutte e due le case, rispondi che sono altri soldi.";
  const DELL_ALTRA = `Per Via del Pratello 1, int. 2, Bologna, hai già confermato 910,00 € per marzo, l'8 marzo. ${DI_UN_BONIFICO_SOLO}`;
  const conferma = async () => {
    il("2027-03-08");
    expect(await preme(MARTA, await daPremere(MARTA, casaN(1)), { casaId: casaN(1) })).toMatchObject(REGISTRATO);
  };

  test("confermato per una, sull'altra si chiede se sono altri soldi, e si legge di quale casa erano", async () => {
    await insieme();
    expect((await daPremere(MARTA, casaN(2))).scritti).toEqual([]);
    await conferma();
    const r = await daPremere(MARTA, casaN(2));
    expect(r).toMatchObject({ scritti: [{ testo: DELL_ALTRA, sempre: true, confermati: false }], ultimo: null, primaChiede: false });
    // La domanda è della pagina e del server: anche a chi preme da una pagina aperta prima.
    const chiede = await preme(MARTA, r, { casaId: casaN(2) });
    expect(chiede).toMatchObject({ stato: 409, esito: "altri-soldi", chiesti: r.scritti.map((s) => s.id) });
    expect(await quanti()).toEqual({ arrivi: 1, totale: 91_000 });
    expect(await preme(MARTA, r, { casaId: casaN(2), visti: r.scritti.map((s) => s.id) })).toMatchObject(REGISTRATO);
    // Ogni casa dice solo i suoi.
    const poi = await laCasa(MARTA, casaN(2));
    expect(poi.confermati).toEqual([expect.objectContaining({ testo: expect.stringMatching(/^Hai confermato 7\d\d,00 € l'8 marzo\.$/) as string })]);
    expect(poi.registrati).toHaveLength(1);
  });

  // Due affitti uguali. Su «Ricevuto» il giorno della banca non si chiede: chi conferma la seconda casa tardi, guardando lo stesso bonifico, lo scopre
  // solo da questa domanda. Per questo con la stessa cifra vale tutto il mese del calendario, anche fra due case (rilettura della fine del pezzo 7).
  test.each([
    { giorni: 19, oggi: "2027-03-21", altroCanone: 85_000, chiede: true },
    { giorni: 19, oggi: "2027-03-21", altroCanone: 70_000, chiede: true },
    { giorni: 22, oggi: "2027-03-24", altroCanone: 85_000, chiede: true },
    { giorni: 27, oggi: "2027-03-29", altroCanone: 85_000, chiede: true },
    { giorni: 27, oggi: "2027-03-29", altroCanone: 70_000, chiede: false },
  ])("la prima casa confermata il 2 marzo, la seconda $giorni giorni dopo con canone $altroCanone: la domanda esce? $chiede", async ({ oggi, altroCanone, chiede }) => {
    await insieme({ canone: altroCanone });
    il("2027-03-02");
    const diUna = await daPremere(MARTA, casaN(1));
    expect((await daPremere(MARTA, casaN(2))).manca === diUna.manca).toBe(altroCanone === 85_000);
    expect(await preme(MARTA, diUna, { casaId: casaN(1) })).toMatchObject(REGISTRATO);
    il(oggi);
    const r = await daPremere(MARTA, casaN(2));
    // Ciò che è scritto per l'altra casa si legge sempre; la pagina chiede per quelli «sempre» e per quelli della stessa cifra.
    expect(r.scritti).toMatchObject([{ testo: expect.stringContaining("Pratello 1") as string, importo: diUna.manca, confermati: false }]);
    expect(r.scritti.some((s) => s.sempre || s.importo === r.manca)).toBe(chiede);
    const uno = { arrivi: 1, totale: diUna.manca };
    const due = { arrivi: 2, totale: diUna.manca + r.manca };
    expect(await preme(MARTA, r, { casaId: casaN(2) })).toMatchObject(chiede ? { stato: 409, esito: "altri-soldi", chiesti: r.scritti.map((s) => s.id) } : REGISTRATO);
    expect(await quanti()).toEqual(chiede ? uno : due);
    // Se sono davvero altri soldi si registrano, con una risposta in più.
    if (chiede) expect(await preme(MARTA, r, { casaId: casaN(2), visti: r.scritti.map((s) => s.id) })).toMatchObject(REGISTRATO);
    expect(await quanti()).toEqual(due);
  });

  test("gli altri non leggono niente dell'altra casa: né chi ci abita, né l'altro proprietario; nemmeno ciò che è di un'altra persona", async () => {
    await insieme();
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(2)}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2020-01-01')`);
    await conAccount(personaN(1), CHIARA);
    await conferma();
    for (const chi of [PAOLO, CHIARA]) {
      const { testo, stato } = await apre(chi, `/casa/${casaN(2)}`);
      expect(stato).toBe(200);
      expect(testo, chi).not.toMatch(/già confermato|910,00|Pratello 1\b/);
    }
    // E a rovescio: i soldi che Paolo ha avuto per una casa sua, Marta non li legge nella casa che hanno insieme.
    await creaCasa(prova.pool, 3, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", inquilino: 1, proprietario: idDi("coproprietario"), canone: 66_600, oneri: 0 });
    await notte(MARZO);
    expect(await preme(PAOLO, await daPremere(PAOLO, casaN(3)), { casaId: casaN(3) })).toMatchObject(REGISTRATO);
    il("2027-04-02");
    await notte(APRILE);
    const { testo } = await apre(MARTA, `/casa/${casaN(2)}`);
    expect(testo).not.toMatch(/666,00|Pratello 3/);
    // Il server non li legge nemmeno: ci sono solo i suoi, e della sua altra casa.
    const { rows } = await prova.db.execute<{ lette: Parameters<typeof leCaseDelCliente>[0] }>(sql`select ${leCaseInSql("2027-04-02")} as lette from persona where id = ${ID_MARTA}`);
    expect(rows[0]?.lette.case.find((c) => c.id === casaN(2))?.scritti.map((s) => [s.aChiId, s.altraCasa?.civico])).toEqual([[ID_MARTA, "1"]]);
  });

  test("un altro inquilino, o una casa che nel frattempo ha venduto: nessuna domanda", async () => {
    await insieme({ inquilino: 2 });
    await conferma();
    expect((await daPremere(MARTA, casaN(2))).scritti).toEqual([]);
    expect(await preme(MARTA, await daPremere(MARTA, casaN(2)), { casaId: casaN(2) })).toMatchObject(REGISTRATO);
    await creaCasa(prova.pool, 4, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", inquilino: 1 });
    await notte(MARZO);
    expect((await daPremere(MARTA, casaN(4))).scritti).toHaveLength(1);
    await aMano(`update proprieta set al = '2027-03-08' where casa_id = '${casaN(1)}'`);
    il("2027-03-09");
    expect((await daPremere(MARTA, casaN(4))).scritti).toEqual([]);
    expect(await preme(MARTA, await daPremere(MARTA, casaN(4)), { casaId: casaN(4) })).toMatchObject(REGISTRATO);
  });

  test("arrivati a una società: si chiede solo a chi la rappresenta, per le case della società; se l'ha scritto ƎE lo dice", async () => {
    const DUE = { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", inquilino: 5 } as const;
    await creaCasa(prova.pool, 5, { ...DUE, dellaSocieta: true });
    for (const n of [6, 7]) await creaCasa(prova.pool, n, DUE);
    await aMano(`update proprieta set persona_id = null, societa_id = '${GLICINI}', regime_fiscale = 'societa' where casa_id = '${casaN(6)}'; update incarico set indicata_persona_id = null, indicata_societa_id = '${GLICINI}' where casa_id = '${casaN(6)}'`);
    await notte(MARZO);
    il("2027-03-08");
    const rappresentante = (await righe<{ id: string }>("select persona_id as id from rappresentante where societa_id = $1", [GLICINI]))[0]?.id ?? "";
    expect(await registraLArrivo(prova.db, { operatore: sara, verifica: { base: "estratto-conto", come: "", accreditato: "2027-03-05" } }, { locazioneId: locazioneN(5), aChiId: GLICINI, modulo: randomUUID() }, { mesi: [`${MARZO}/91000`], visti: [], incarico: "1", rappresentante }, new Date())).toMatchObject({ esito: "registrato" });
    expect((await daPremere(MARTA, casaN(6))).scritti).toMatchObject([{ testo: `Per Via del Pratello 5, int. 2, Bologna, ƎE ha già scritto che sono arrivati a ${GLICINI_SRL} 910,00 € per marzo, l'8 marzo, accredito del 5 marzo. ${DI_UN_BONIFICO_SOLO}` }]);
    // La casa che è di Marta, e non della società: altri soldi, su un altro conto.
    expect((await daPremere(MARTA, casaN(7))).scritti).toEqual([]);
    // Il mese dopo si leggono fra quelli di prima solo nella loro casa.
    il("2027-04-02");
    await notte(APRILE);
    expect((await laCasa(MARTA, casaN(5))).confermatiDiPrima).toHaveLength(1);
    expect((await laCasa(MARTA, casaN(6))).confermatiDiPrima).toEqual([]);
  });

  test("il mese dopo, passati i 20 giorni, non si chiede più", async () => {
    await insieme();
    await conferma();
    il("2027-04-06");
    await notte(APRILE);
    expect((await daPremere(MARTA, casaN(2))).scritti.filter((s) => s.sempre)).toEqual([]);
  });
});

describe("Marta conferma ciò che ha letto", () => {
  test("il canone corretto, a pagina aperta: niente si registra, e si legge la cifra nuova", async () => {
    il("2027-03-08");
    const aperta = await daPremere(MARTA);
    const [locazione] = await righe<{ versione: number }>("select versione from locazione where id = $1", [ID_LOCAZIONE_IN_CORSO]).catch(() => [{ versione: 1 }]);
    expect(await correggiIlCanone(prova.db, sara, ID_TIGLI, { canone: "1.080,00", oneri: "95,00", giornoDiScadenza: "5", motivo: "copiato male dal contratto", versione: String(locazione?.versione ?? 1) }, "2027-03-08")).toEqual({ esito: "corretta" });
    expect(await preme(MARTA, aperta)).toMatchObject({ stato: 409, esito: "cambiato", perche: "Non si è registrato niente: mentre la pagina era aperta quanto manca per marzo è cambiato. Guarda la cifra nuova e, se la vedi sul conto, conferma quella." });
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${MARZO}/117500`, cifra: "1.175,00 €" });
    await correggiIlCanone(prova.db, sara, ID_TIGLI, { canone: "1.180,00", oneri: "95,00", giornoDiScadenza: "5", motivo: "copiato male dal contratto", versione: String((locazione?.versione ?? 1) + 1) }, "2027-03-08");
  });

  test("l'incarico cambiato a pagina aperta: niente si registra, e si legge dove va adesso il canone", async () => {
    await creaCasa(prova.pool, 1, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    await notte(MARZO);
    il("2027-03-08");
    const aperta = await daPremere(MARTA, casaN(1));
    await cambiaDovePaga(prova.pool, 1, "agenzia", "2027-03-07");
    const no = await preme(MARTA, aperta, { casaId: casaN(1) });
    expect(no).toMatchObject({ stato: 409, esito: "incarico-cambiato" });
    expect(no.perche).toBe("Non si è registrato niente: mentre la pagina era aperta ƎE ha cambiato l'incarico della casa. Adesso il canone si paga in agenzia. Se vedi già i soldi di marzo sul conto e qui c'è ancora «Ricevuto», premilo di nuovo; se non c'è, chiama ƎE.");
    expect(await quanti()).toEqual({ arrivi: 0, totale: 0 });
    // Marzo può essere già partito verso il suo conto: si può ancora confermare, ma non è più una cosa da fare.
    expect(await daPremere(MARTA, casaN(1))).toMatchObject({ mese: `${MARZO}/91000`, daFare: false });
  });
});

describe("chi può, e chi no", () => {
  test("Paolo, chi abita la casa e chi non c'entra non hanno il pulsante, e con l'indirizzo scritto a mano la casa non c'è", async () => {
    il("2027-03-08");
    const diMarta = await daPremere(MARTA);
    for (const chi of [PAOLO, LUCA, ANNA, GIORGIO]) {
      if (chi !== GIORGIO) expect((await laCasa(chi)).ricevuti, chi).toEqual([]);
      const persona = (await righe<{ persona_id: string }>("select persona_id from account where email = $1", [chi]))[0]?.persona_id ?? "";
      for (const per of ["", ID_MARTA, persona]) {
        const r = await preme(chi, diMarta, { altro: { per } });
        expect(r.stato, `${chi} per «${per}»`).toBe(404);
        expect(r.testo).not.toMatch(/Marta|1\.275|marzo/i);
      }
    }
    expect(await quanti()).toEqual({ arrivi: 0, totale: 0 });
  });

  test("un modulo scritto a mano con un mese o un affitto che non sono suoi: come se la casa non ci fosse", async () => {
    il("2027-03-08");
    const r = await daPremere(MARTA);
    for (const altro of [{ mese: "ieri" } as Record<string, string>, { mese: "2027-13-01/127500" }, { mese: `${MARZO}/127500; drop` }, { mese: "2027-06-01/127500" }, { affitto: "ieri" }, { affitto: randomUUID() }, { modulo: "ieri" }, { per: "ieri" }]) {
      expect((await preme(MARTA, r, { altro })).stato, JSON.stringify(altro)).toBe(404);
    }
    expect(await (await dispositivo(MARTA))(`/casa/${ID_TIGLI}`, { invia: campiDi(r), origine: "https://altrove.example" })).toMatchObject({ stato: 403 });
    expect(await quanti()).toEqual({ arrivi: 0, totale: 0 });
  });

  test("per una società conferma chi la rappresenta quel giorno; il suo nome non arriva a Paolo né a chi abita la casa", async () => {
    await creaCasa(prova.pool, 2, { dovePaga: "bonifico-proprietario", dellaSocieta: true, dal: MARZO, attivaDal: MARZO, firmata: false });
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(2), idDi("coproprietario"), ID_AGENZIA]);
    await righe(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, per_societa_id, rappresentante_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
       values ($1, $2, null, $3, $3, $4, '2020-01-02', 'banco', $6), ($1, $2, $5, null, null, $5, '2020-01-02', 'banco', $6)`,
      [incaricoN(2), ID_AGENZIA, GLICINI, ID_MARTA, idDi("coproprietario"), idDi("operatore")],
    );
    await conAccount(personaN(2), "chiara.due@esempio.it");
    await notte(MARZO);
    il("2027-03-08");
    const r = await daPremere(MARTA, casaN(2));
    expect(r).toMatchObject({ per: GLICINI, titolo: `Hai visto i soldi di marzo sul conto di ${GLICINI_SRL}?` });
    const { daFare } = (await apre(MARTA)).dati;
    expect(daFare.find((d) => d.href.includes(casaN(2)))?.ruolo).toBe(`per ${GLICINI_SRL}`);
    expect(await laCasa(PAOLO, casaN(2))).toMatchObject({ ricevuti: [], calma: `Lo conferma ${GLICINI_SRL}, quando vede i soldi sul conto. Non devi fare nulla.` });
    // Chi la rappresenta non entra in Connetto: conta la persona, si legge la società.
    await righe("update account set fermato_il = now() where email = $1", [MARTA]);
    expect(await laCasa(PAOLO, casaN(2))).toMatchObject({ calma: `Lo conferma ${GLICINI_SRL} tramite ƎE, quando vede i soldi sul conto. Non devi fare nulla.` });
    await righe("update account set fermato_il = null where email = $1", [MARTA]);
    expect((await preme(PAOLO, r, { casaId: casaN(2) })).stato).toBe(404);
    // Dal giorno 8 la rappresenta Giorgio: Marta non può più, e la casa non è più fra le sue.
    await aMano(`update rappresentante set al = '2027-03-08' where societa_id = '${GLICINI}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${GLICINI}', '${idDi("proprietario di un'altra casa")}', '${ID_AGENZIA}', '2027-03-09', 'visura-camerale', '2027-03-09')`);
    il("2027-03-09");
    expect((await preme(MARTA, r, { casaId: casaN(2) })).stato).toBe(404);
    expect(await preme(GIORGIO, await daPremere(GIORGIO, casaN(2)), { casaId: casaN(2) })).toMatchObject(REGISTRATO);
    for (const chi of [PAOLO, "chiara.due@esempio.it"]) {
      const { testo, dati } = await apre(chi, `/casa/${casaN(2)}`);
      expect(dati.casa?.confermati).toMatchObject([{ testo: `${GLICINI_SRL} ha confermato 910,00 € il 9 marzo.` }]);
      expect(testo, chi).not.toMatch(/Giorgio|Valli|Marta|Ferri/);
    }
    expect((await laCasa(GIORGIO, casaN(2))).registrati).toMatchObject([{ testo: "Sono confermati 910,00 € per marzo, il 9 marzo." }]);
    // Ad aprile marzo è finito: si legge ancora chi l'ha confermato, la società. Chi entra adesso nello stesso affitto non lo legge.
    await righe("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Bruno', 'Sala')", [personaN(22), ID_AGENZIA]);
    await righe("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-04-01')", [locazioneN(2), personaN(22), ID_AGENZIA]);
    await conAccount(personaN(22), "bruno.due@esempio.it");
    il("2027-04-03");
    await notte(APRILE);
    for (const chi of [PAOLO, "chiara.due@esempio.it"]) {
      const { testo, dati } = await apre(chi, `/casa/${casaN(2)}`);
      expect(dati.casa?.confermatiDiPrima).toMatchObject([{ testo: `${GLICINI_SRL} ha confermato 910,00 € per marzo, il 9 marzo.` }]);
      expect(testo, chi).not.toMatch(/Giorgio|Valli|Marta|Ferri/);
    }
    expect(await laCasa("bruno.due@esempio.it", casaN(2))).toMatchObject({ titolo: "Aprile: paghi entro lunedì 5", confermatiDiPrima: [] });
    await righe("delete from account where email in ('chiara.due@esempio.it', 'bruno.due@esempio.it')");
  });

  test("quello di una società scritto da ƎE: chi la rappresenta legge che è arrivato alla società, non «a te», e che cosa fare se non risulta", async () => {
    await creaCasa(prova.pool, 2, { dovePaga: "bonifico-proprietario", dellaSocieta: true, dal: MARZO, attivaDal: MARZO });
    await notte(MARZO);
    il("2027-03-09");
    const glicini = { mesi: [`${MARZO}/91000`], visti: [], incarico: "1", rappresentante: GLICINI };
    expect(await registraLArrivo(prova.db, { operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } }, { locazioneId: locazioneN(2), aChiId: GLICINI, modulo: randomUUID() }, glicini, new Date())).toEqual({ esito: "registrato" });
    const come = `arrivati a ${GLICINI_SRL}: confermato da ${GLICINI_SRL}, al telefono, scritto da ƎE il 9 marzo. Se non ti risulta, chiama ƎE.`;
    expect((await laCasa(MARTA, casaN(2))).confermati.map((c) => c.testo)).toEqual([`910,00 € ${come}`]);
    il("2027-04-03");
    await notte(APRILE);
    expect((await laCasa(MARTA, casaN(2))).confermatiDiPrima.map((c) => c.testo)).toEqual([`910,00 € per marzo ${come}`]);
    // Il mese finito si legge lì: sotto «Ricevuto» di aprile non si ripete.
    expect(await daPremere(MARTA, casaN(2))).toMatchObject({ mese: `${APRILE}/91000`, ultimo: null });
  });
});

describe("nessun mese aperto sparisce", () => {
  test("il 1° aprile marzo resta in vista per Marta e per Luca, poi viene aprile, e il più vecchio è sempre il primo", async () => {
    await creaCasa(prova.pool, 1, { dal: "2027-06-01", attivaDal: MARZO });
    il(APRILE);
    await notte(APRILE);
    expect(await laCasa(MARTA)).toMatchObject({ titolo: "Aprile: Luca Benassi e Anna Galli pagano entro lunedì 5", calma: null });
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${MARZO}/127500`, daFare: true, titolo: "Hai visto i soldi di marzo sul tuo conto?", altri: null });
    expect((await laCasa(LUCA)).mesiDiPrima).toEqual(["Marzo: Marta Ferri non ha ancora confermato 1.275,00 €. Se li hai già mandati non devi fare altro."]);
    expect((await laCasa(PAOLO)).mesiDiPrima).toEqual(["Marzo: 1.275,00 € da Luca Benassi e Anna Galli. Li conferma Marta Ferri, quando li vede sul conto."]);
    expect((await apre(MARTA)).dati.gruppi[0]?.case.find((c) => c.id === ID_TIGLI)?.stato).toBe("Luca Benassi e Anna Galli pagano entro lunedì 5. Di prima resta da confermare marzo.");
    il("2027-05-02");
    await notte("2027-05-01");
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${MARZO}/127500`, altri: "Dopo questo resta da confermare aprile (1.275,00 €)." });
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject(REGISTRATO);
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${APRILE}/127500`, daFare: true });
  });

  test("dopo 60 giorni dalla scadenza non è più fra le cose da fare, ma resta nella casa", async () => {
    await creaCasa(prova.pool, 1, { dal: "2027-06-01", attivaDal: MARZO });
    const giorno = (n: number) => new Date(Date.parse("2027-03-05") + n * 86_400_000).toISOString().slice(0, 10);
    il(giorno(GIORNI_IN_DA_FARE));
    expect((await apre(MARTA)).dati.daFare).toHaveLength(1);
    il(giorno(GIORNI_IN_DA_FARE + 1));
    expect((await apre(MARTA)).dati.daFare).toEqual([]);
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${MARZO}/127500`, daFare: false });
  });

  test("i 60 giorni contano per ogni mese: marzo mai confermato non toglie da «Da fare» quelli dopo", async () => {
    await creaCasa(prova.pool, 1, { dal: "2027-08-01", attivaDal: MARZO });
    for (const mese of [APRILE, "2027-05-01", "2027-06-01"]) await notte(mese);
    // Il 5 maggio marzo ha più di 60 giorni; aprile no, e il 6 comincia maggio.
    for (const giorno of ["2027-05-04", "2027-05-05", "2027-05-06", "2027-06-07"]) {
      il(giorno);
      const { daFare, calma } = (await apre(MARTA)).dati;
      expect(daFare.map((d) => d.titolo), giorno).toEqual(["Hai visto i soldi di marzo sul tuo conto?"]);
      expect(calma, giorno).toBeNull();
    }
    // Restano marzo e maggio, che è il mese in corso: aprile l'ha già scritto ƎE.
    il("2027-05-06");
    expect(await daSara(APRILE, 127_500)).toEqual({ esito: "registrato" });
    expect((await apre(MARTA)).dati.daFare).toHaveLength(1);
  });

  test("un mese confermato quando è già finito lo leggono anche Luca, Anna e Paolo, tutto o in parte", async () => {
    il("2027-04-03");
    await notte(APRILE);
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "500,00" })).toMatchObject(REGISTRATO);
    for (const chi of [LUCA, ANNA, PAOLO]) expect(await laCasa(chi), chi).toMatchObject({ confermati: [], confermatiDiPrima: [{ testo: "Marta Ferri ha confermato 500,00 € per marzo, il 3 aprile." }] });
    expect((await laCasa(LUCA)).mesiDiPrima).toEqual(["Marzo: Marta Ferri non ha ancora confermato altri 775,00 €. Se li hai già mandati non devi fare altro."]);
    il("2027-04-04");
    const resto = await daPremere(MARTA);
    expect(await preme(MARTA, resto, { visti: resto.scritti.map((s) => s.id) })).toMatchObject(REGISTRATO);
    const tutte = ["Marta Ferri ha confermato 775,00 € per marzo, il 4 aprile.", "Marta Ferri ha confermato 500,00 € per marzo, il 3 aprile."];
    for (const chi of [LUCA, PAOLO]) expect(await laCasa(chi)).toMatchObject({ mesiDiPrima: [], confermatiDiPrima: tutte.map((testo) => ({ testo })) });
    // A lei lo dice già «L'ultimo che hai confermato».
    expect((await laCasa(MARTA)).confermatiDiPrima).toEqual([]);
    // Aprile, confermato in aprile, sta con il mese in corso; a maggio, con quelli di prima.
    il("2027-04-04", "11:30");
    const aprile = await daPremere(MARTA);
    expect(await preme(MARTA, aprile, { visti: aprile.scritti.map((s) => s.id) })).toMatchObject(REGISTRATO);
    expect((await laCasa(LUCA)).confermatiDiPrima).toHaveLength(2);
    il("2027-05-10");
    await notte("2027-05-01");
    expect((await laCasa(LUCA)).confermatiDiPrima.map((c) => c.testo)).toEqual(["Marta Ferri ha confermato 1.275,00 € per aprile, il 4 aprile."]);
  });

  test("un arrivo solo per due mesi, scritto da ƎE: tutti leggono anche il mese già finito, una volta sola e con le stesse parole", async () => {
    il("2027-04-03");
    await notte(APRILE);
    const insieme = registraLArrivo(prova.db, { operatore: sara, verifica: { base: "estratto-conto", come: "", accreditato: "2027-04-02" } }, { locazioneId: ID_LOCAZIONE_IN_CORSO, aChiId: ID_MARTA, modulo: randomUUID() }, { mesi: [`${MARZO}/127500`, `${APRILE}/127500`], visti: [], incarico: "1", importo: "2.000,00" }, new Date());
    expect(await insieme).toEqual({ esito: "registrato" });
    const come = "confermato da ƎE, visto l'estratto conto, accredito del 2 aprile, scritto il 3 aprile.";
    for (const chi of [LUCA, ANNA, PAOLO])
      expect(await laCasa(chi), chi).toMatchObject({ confermati: [{ testo: `725,00 € arrivati a Marta Ferri: ${come}` }], confermatiDiPrima: [{ testo: `2.000,00 € per marzo e aprile arrivati a Marta Ferri: ${come} Dentro ci sono i 725,00 € di aprile.` }] });
    expect(await laCasa(MARTA)).toMatchObject({ confermati: [{ testo: `725,00 € arrivati a te: ${come} Se non ti risulta, chiama ƎE.` }], confermatiDiPrima: [{ testo: `2.000,00 € per marzo e aprile arrivati a te: ${come} Se non ti risulta, chiama ƎE. Dentro ci sono i 725,00 € di aprile.` }] });
    // «L'ultimo scritto da ƎE», sotto «Ricevuto», lo ripeterebbe.
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${APRILE}/55000`, ultimo: null });
    // Il mese dopo sono tutti e due di prima, e quella riga è una sola.
    il("2027-05-02");
    await notte("2027-05-01");
    expect((await laCasa(LUCA)).confermatiDiPrima.map((c) => c.testo)).toEqual([`2.000,00 € per marzo e aprile arrivati a Marta Ferri: ${come}`]);
  });

  test("dopo un acconto dello stesso mese «L'ultimo che hai confermato» non ripete la riga che si legge già sopra", async () => {
    il("2027-03-08");
    expect(await daSara(MARZO, 127_500, "500,00")).toEqual({ esito: "registrato" });
    expect((await laCasa(MARTA)).confermati).toHaveLength(1);
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${MARZO}/77500`, ultimo: null });
  });

  test("un mese aggiunto da prima di Connetto lo segue ƎE: Marta non legge di confermarlo, non le si offre quello dopo, e ad aprile legge che è ancora aperto", async () => {
    await creaCasa(prova.pool, 2, { dovePaga: "bonifico-proprietario", dal: "2027-01-01", attivaDal: "2027-03-10" });
    await conAccount(personaN(2), "chiara.due@esempio.it");
    il("2027-03-11");
    await notte("2027-03-11");
    expect(await aggiungiIlMese(prova.db, sara, casaN(2), { mese: MARZO, canone: "850,00", oneri: "60,00" })).toMatchObject({ esito: "aggiunto" });
    expect(await laCasa(MARTA, casaN(2))).toMatchObject({ titolo: "Marzo: non ancora confermato", calma: "Se vedi i soldi sul conto, chiama ƎE.", ricevuti: [] });
    const chiara = await apre("chiara.due@esempio.it", `/casa/${casaN(2)}`);
    expect(chiara.dati.casa?.titolo).toBe("Marzo: non ancora confermato");
    expect(chiara.testo).not.toContain("lo conferma quando vede");
    // Ad aprile marzo è ancora aperto: prima di confermare aprile legge che quei soldi possono essere di marzo.
    il("2027-04-02");
    await notte(APRILE);
    const aprile = await daPremere(MARTA, casaN(2));
    expect(aprile).toMatchObject({ mese: `${APRILE}/91000`, daPrima: "Resta aperto anche marzo (910,00 €): se i soldi sono di marzo, chiama ƎE." });
    expect((await daPremere(MARTA)).daPrima).toBeNull();
    expect(await aggiungiIlMese(prova.db, sara, casaN(2), { mese: "2027-02-01", canone: "850,00", oneri: "60,00" })).toMatchObject({ esito: "aggiunto" });
    expect((await daPremere(MARTA, casaN(2))).daPrima).toBe("Restano aperti anche febbraio (910,00 €) e marzo (910,00 €): se i soldi sono di uno di questi mesi, chiama ƎE.");
    // Chi non abita più lì, e l'affitto finito: quei mesi li segue ƎE, e nessuno legge che aspettano una conferma.
    expect((await apre("chiara.due@esempio.it", `/casa/${casaN(2)}`)).testo).not.toContain("Resta aperto");
    await aMano(`delete from canone_del_mese where mese = '${APRILE}' and locazione_id = '${locazioneN(2)}'; update inquilino set al = '2027-03-31' where locazione_id = '${locazioneN(2)}'; update locazione set al = '2027-03-31' where id = '${locazioneN(2)}'`);
    expect((await apre("chiara.due@esempio.it")).dati.abitate).toMatchObject([{ aperti: null }]);
    expect((await laCasa(MARTA, casaN(2))).ricevuti).toEqual([]);
    await righe("delete from account where email = 'chiara.due@esempio.it'");
  });

  test("un mese da prima di Connetto che ƎE ha già chiuso non si legge più", async () => {
    await creaCasa(prova.pool, 2, { dovePaga: "bonifico-proprietario", dal: "2027-01-01", attivaDal: "2027-03-10" });
    il("2027-03-11");
    expect(await aggiungiIlMese(prova.db, sara, casaN(2), { mese: MARZO, canone: "850,00", oneri: "60,00" })).toMatchObject({ esito: "aggiunto" });
    const daEE = registraLArrivo(prova.db, { operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } }, { locazioneId: locazioneN(2), aChiId: ID_MARTA, modulo: randomUUID() }, { mesi: [`${MARZO}/91000`], visti: [], incarico: "1" });
    expect(await daEE).toEqual({ esito: "registrato" });
    il("2027-03-29");
    expect(await daPremere(MARTA, casaN(2))).toMatchObject({ mese: `${APRILE}/91000`, daPrima: null });
  });

  test("un bonifico di ƎE a Marta non è un canone che ha confermato lei: Paolo e chi abita lì non lo leggono", async () => {
    il("2027-04-03");
    await notte(APRILE);
    await aMano(`with c as (insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, da_lavoro_id, registrata_il)
        select gen_random_uuid(), '${ID_TIGLI}', '${ID_AGENZIA}', i.id, '${ID_MARTA}', '2027-04-02', 121125, 'bonifico', '${idDi("operatore")}', '2027-04-02T10:00:00+02:00' from incarico i where i.casa_id = '${ID_TIGLI}' order by i.versione limit 1 returning id)
      insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso) select c.id, m.id, 127500, 6375, 6375 from c, canone_del_mese m where m.locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and m.mese = '${MARZO}'`);
    expect((await daPremere(MARTA)).ultimo).toBe("L'ultimo bonifico di ƎE: 1.211,25 € per marzo, il 2 aprile.");
    for (const chi of [LUCA, ANNA, PAOLO]) expect((await laCasa(chi)).confermatiDiPrima, chi).toEqual([]);
    await aMano("truncate consegna cascade");
  });

  test("più di tre mesi aperti si contano: «fino ad agosto»", async () => {
    for (const mese of ["2027-04-01", "2027-05-01", "2027-06-01", "2027-07-01", "2027-08-01", "2027-09-01"]) await notte(mese);
    il("2027-09-02");
    expect((await daPremere(MARTA)).altri).toBe("Dopo questo restano da confermare 5 mesi, fino ad agosto.");
  });

  test("il 1° del mese, prima del lavoro della notte, non si offre il mese dopo ancora", async () => {
    il("2027-03-08");
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject(REGISTRATO);
    il(APRILE, "00:20");
    expect((await laCasa(MARTA)).ricevuti).toEqual([]);
    await notte(APRILE);
    expect(await daPremere(MARTA)).toMatchObject({ mese: `${APRILE}/127500` });
  });

  test("con un inquilino nuovo il mese resta di chi c'era: Marta lo conferma, chi c'era legge di chiamare ƎE, chi c'è adesso non legge niente", async () => {
    await creaCasa(prova.pool, 3, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    await conAccount(personaN(3), "chiara.tre@esempio.it");
    await notte(MARZO);
    await aMano(`update inquilino set al = '2027-03-31' where locazione_id = '${locazioneN(3)}'; update locazione set al = '2027-03-31' where id = '${locazioneN(3)}';
      insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ('${locazioneN(33)}', '${casaN(3)}', '${ID_AGENZIA}', '2027-04-01', 90000, 0, 5);
      insert into persona (id, agenzia_id, nome, cognome) values ('${personaN(33)}', '${ID_AGENZIA}', 'Bruno', 'Sala') on conflict do nothing;
      insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(33)}', '${personaN(33)}', '${ID_AGENZIA}', '2027-04-01')`);
    await conAccount(personaN(33), "bruno.sala@esempio.it");
    il("2027-04-03");
    await notte(APRILE);
    const { ricevuti } = await laCasa(MARTA, casaN(3));
    expect(ricevuti.map((r) => [r.affitto, r.mese, r.da])).toEqual([
      [locazioneN(3), `${MARZO}/91000`, "da Chiara Monti"],
      [locazioneN(33), `${APRILE}/90000`, "da Bruno Sala"],
    ]);
    const chiara = await apre("chiara.tre@esempio.it");
    expect(chiara.dati.abitate).toMatchObject([{ aperti: "Marzo (910,00 €): non risulta ancora confermato. Per questo mese chiama ƎE." }]);
    const bruno = await apre("bruno.sala@esempio.it", `/casa/${casaN(3)}`);
    expect(bruno.dati.casa?.mesiDiPrima).toEqual([]);
    expect(bruno.testo).not.toMatch(/Chiara|910|marzo/i);
    const primo = ricevuti[0];
    if (!primo) throw new Error("manca marzo");
    expect(await preme(MARTA, primo, { casaId: casaN(3) })).toMatchObject(REGISTRATO);
    expect((await apre("chiara.tre@esempio.it")).dati.abitate).toMatchObject([{ aperti: null }]);
    // La conferma di quel mese la legge chi possiede, non chi abita lì adesso.
    expect((await laCasa("bruno.sala@esempio.it", casaN(3))).confermatiDiPrima).toEqual([]);
    await righe("delete from account where email in ('chiara.tre@esempio.it', 'bruno.sala@esempio.it')");
  });

  test("chi entra a metà marzo legge il suo marzo, non quello ancora aperto di chi c'era prima", async () => {
    await creaCasa(prova.pool, 4, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    await notte(MARZO);
    await aMano(`update inquilino set al = '2027-03-15' where locazione_id = '${locazioneN(4)}'; update locazione set al = '2027-03-15' where id = '${locazioneN(4)}';
      insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ('${locazioneN(44)}', '${casaN(4)}', '${ID_AGENZIA}', '2027-03-16', 90000, 0, 5);
      insert into persona (id, agenzia_id, nome, cognome) values ('${personaN(44)}', '${ID_AGENZIA}', 'Elisa', 'Conti') on conflict do nothing;
      insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(44)}', '${personaN(44)}', '${ID_AGENZIA}', '2027-03-16')`);
    await conAccount(personaN(44), "elisa.conti@esempio.it");
    il("2027-04-03");
    await notte(APRILE);
    expect((await laCasa(MARTA, casaN(4))).ricevuti.map((r) => r.da)).toContain("da Chiara Monti");
    const elisa = await apre("elisa.conti@esempio.it", `/casa/${casaN(4)}`);
    expect(elisa.testo).not.toMatch(/Chiara|910/);
    await righe("delete from account where email = 'elisa.conti@esempio.it'");
  });

  test("meno di 20 giorni, in due mesi diversi: marzo confermato il 31 marzo, e il 2 aprile per aprile esce la domanda; il 20 aprile no", async () => {
    il("2027-03-31");
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject(REGISTRATO);
    await notte(APRILE);
    for (const giorno of ["2027-04-02", "2027-04-19"]) {
      il(giorno);
      const aprile = await daPremere(MARTA);
      expect(aprile.scritti, giorno).toMatchObject([{ testo: "Hai già confermato 1.275,00 € per marzo, il 31 marzo.", sempre: true }]);
      // Anche con un'altra cifra, e anche se la pagina non l'ha chiesto.
      expect(await preme(MARTA, aprile), giorno).toMatchObject({ esito: "altri-soldi" });
      expect(await preme(MARTA, aprile, { importo: "900" }), giorno).toMatchObject({ esito: "altri-soldi" });
    }
    il("2027-04-20");
    const aprile = await daPremere(MARTA);
    expect(aprile.scritti).toEqual([]);
    expect(await preme(MARTA, aprile)).toMatchObject(REGISTRATO);
  });

  test("entra in un affitto già cominciato, o ne esce mentre continua: dei mesi aperti legge solo i suoi", async () => {
    await notte(APRILE);
    // Un mese di prima e uno dopo per ciascuno: Luca c'è sempre.
    const ELISA = "elisa.conti@esempio.it";
    await aMano(`insert into persona (id, agenzia_id, nome, cognome) values ('${personaN(55)}', '${ID_AGENZIA}', 'Elisa', 'Conti') on conflict do nothing;
      insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${ID_LOCAZIONE_IN_CORSO}', '${personaN(55)}', '${ID_AGENZIA}', '2027-04-01')`);
    await conAccount(personaN(55), ELISA);
    il("2027-04-03");
    expect((await laCasa(LUCA)).mesiDiPrima).toEqual([expect.stringContaining("Marzo: ")]);
    expect((await laCasa(ELISA)).mesiDiPrima).toEqual([]);
    // Esce il 30 aprile; maggio resta aperto e non è suo.
    await aMano(`update inquilino set al = '2027-04-30' where persona_id = '${personaN(55)}'`);
    il("2027-05-10");
    await notte("2027-05-01");
    expect((await apre(ELISA)).dati.abitate).toMatchObject([{ aperti: "Aprile (1.275,00 €): non risulta ancora confermato. Per questo mese chiama ƎE." }]);
    await aMano(`delete from inquilino where persona_id = '${personaN(55)}'`);
    await righe("delete from account where email = $1", [ELISA]);
  });

  test("chi esce a metà del mese, con il mese già confermato, non lo legge fra quelli aperti", async () => {
    il("2027-03-10");
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject(REGISTRATO);
    const ANNA = "anna.galli@esempio.it";
    await aMano(`update inquilino set al = '2027-03-15' where persona_id = '${idDi("coinquilino")}'`);
    il("2027-03-20");
    const fuori = (await apre(ANNA)).dati.abitate;
    expect(fuori).toMatchObject([{ aperti: null }]);
    expect(JSON.stringify(fuori)).not.toContain("non risulta ancora confermato");
    await aMano(`update inquilino set al = null where persona_id = '${idDi("coinquilino")}'`);
  });

  test("l'affitto rifatto con un'altra persona nello stesso mese: chi entra non legge chi ha confermato il marzo di prima", async () => {
    await creaCasa(prova.pool, 5, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    await notte(MARZO);
    il("2027-03-10");
    expect(await preme(MARTA, await daPremere(MARTA, casaN(5)), { casaId: casaN(5) })).toMatchObject(REGISTRATO);
    await aMano(`update inquilino set al = '2027-03-15' where locazione_id = '${locazioneN(5)}'; update locazione set al = '2027-03-15' where id = '${locazioneN(5)}';
      insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ('${locazioneN(56)}', '${casaN(5)}', '${ID_AGENZIA}', '2027-03-16', 90000, 0, 5);
      insert into persona (id, agenzia_id, nome, cognome) values ('${personaN(56)}', '${ID_AGENZIA}', 'Bruno', 'Sala') on conflict do nothing;
      insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(56)}', '${personaN(56)}', '${ID_AGENZIA}', '2027-03-16')`);
    await conAccount(personaN(56), "bruno.nuovo@esempio.it");
    il("2027-04-03");
    await notte(APRILE);
    const bruno = await apre("bruno.nuovo@esempio.it", `/casa/${casaN(5)}`);
    expect(bruno.dati.casa?.confermatiDiPrima).toEqual([]);
    expect(bruno.testo).not.toContain("910");
    await righe("delete from account where email = 'bruno.nuovo@esempio.it'");
  });

  // La casa 4 letta da chi la abita, con l'incarico nuovo che dice di pagare sul conto di Giorgio.
  const chiAbitaPagaAGiorgio = async () => {
    const giorgio = idDi("proprietario di un'altra casa");
    await cambiaDovePaga(prova.pool, 4, "bonifico-proprietario", APRILE, giorgio);
    await contoInventato(prova.pool, ID_AGENZIA, { persona: giorgio }, { iban: ibanInventato("GIORGIO 1"), intestatario: "Giorgio Neri", giorno: APRILE, da: idDi("operatore") });
    await conAccount(personaN(4), "chi.abita.quattro@esempio.it");
    try {
      return await laCasa("chi.abita.quattro@esempio.it", casaN(4));
    } finally {
      await righe("delete from account where email = 'chi.abita.quattro@esempio.it'");
      await prova.pool.query("truncate conto_bancario cascade");
    }
  };
  const causali = (casa: CasaInPagina) => casa.dove?.conto?.voci.slice(2).map((v) => v.copia.replace(/,.*/, ""));

  test("chi ha comprato la casa non conferma mai un mese di prima: legge di chiamare ƎE, e chi ha venduto non vede più niente", async () => {
    await creaCasa(prova.pool, 4, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    await notte(MARZO);
    await aMano(`update proprieta set al = '2027-03-31' where casa_id = '${casaN(4)}';
      insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(4)}', '${idDi("proprietario di un'altra casa")}', '${ID_AGENZIA}', '2027-04-01')`);
    il("2027-04-06");
    await notte(APRILE);
    const giorgio = await laCasa(GIORGIO, casaN(4));
    expect(giorgio.ricevuti).toEqual([]);
    // Chi possiede oggi legge ogni mese (sessione 5d), ma nessuno dei proprietari di adesso ha avuto quei soldi.
    expect(giorgio.mesiDiPrima).toEqual(["Marzo: non risultano 910,00 €. Per questo mese chiama ƎE."]);
    expect((await preme(GIORGIO, { affitto: locazioneN(4), per: "", mese: `${MARZO}/91000`, incarico: "1", modulo: randomUUID() } as RicevutoInPagina, { casaId: casaN(4) })).stato).toBe(404);
    expect((await apre(MARTA, `/casa/${casaN(4)}`)).stato).toBe(404);
    // Chi abita lì legge lo stesso, e non trova la causale di marzo da copiare: quei soldi andrebbero a chi non li può confermare (sessione 7m).
    const inquilino = await chiAbitaPagaAGiorgio();
    expect(inquilino.mesiDiPrima).toEqual(["Marzo: non risultano 910,00 €. Per questo mese chiama ƎE."]);
    expect(causali(inquilino)).toEqual(["Affitto aprile 2027"]);
  });

  test("se da aprile si paga a chi è entrato allora, e marzo lo conferma chi c'era già, la causale di marzo non sta accanto al conto nuovo (sessione 7m)", async () => {
    await creaCasa(prova.pool, 4, { dovePaga: "bonifico-proprietario", dal: MARZO, attivaDal: MARZO });
    await notte(MARZO);
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(4)}', '${idDi("proprietario di un'altra casa")}', '${ID_AGENZIA}', '2027-04-01')`);
    il("2027-04-06");
    await notte(APRILE);
    const inquilino = await chiAbitaPagaAGiorgio();
    expect(inquilino.mesiDiPrima).toEqual([expect.stringMatching(/^Marzo: .*Marta Ferri/)]);
    expect(causali(inquilino)).toEqual(["Affitto aprile 2027"]);
  });
});
