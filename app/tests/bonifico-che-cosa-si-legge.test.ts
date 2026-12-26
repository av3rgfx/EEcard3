import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaLeSocieta, ID_GLICINI_8, ID_LOCAZIONE_GLICINI } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { registraIlBonifico, type EsitoDelBonifico } from "../src/lavoro/bonifico.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { ilRiepilogo } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa as creaCasaIn, locazioneN, personaN, societaN, type Casa } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// Che cosa si legge prima e dopo un bonifico arrivato sul conto di ƎE (pezzo 7, sessione 7b; docs/storie-di-prova.md, «Pezzo 7»,
// storia 3): chi abita, chi possiede, e chi lavora nella coda, nella pagina della persona e nella scheda della casa. Via dei Glicini 8
// è di Glicini Immobiliare S.r.l., che Andrea Conti rappresenta oggi e Giulia Neri rappresentava prima; ci abita Davide Russo, 800 €
// entro il giorno 5, senza parziali. Solo dati inventati.

const DAVIDE = "davide.russo@esempio.it";
const MARTA = "marta.ferri@esempio.it";
const ANDREA = "andrea.conti@esempio.it";
const GIULIA = "giulia.neri@esempio.it";
const ID_DAVIDE = "00000000-0000-4000-8000-000000000535";
const MARZO = "2027-03-01";
const APRILE = "2027-04-01";
type Dati = LeCaseInPagina & { casa: CasaInPagina | null } & RicevuteInPagina;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const alle = (quando: string) => vi.setSystemTime(new Date(quando));
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
const laCasa = async (email: string) => (await (await dispositivo(email))(`/casa/${ID_GLICINI_8}`)).dati.casa;
const creaCasa = async (n: number, c: Casa = {}) => {
  await creaCasaIn(prova.pool, n, c);
  await notte("2027-03-05");
};

// Il fatto porta l'ora vera del database: per la coda lo si sposta all'ora finta, come in incassi-di-oggi.test.ts.
const alGiornoFinto = (modulo: string) => aMano(`update fatto set il = '${new Date().toISOString()}' where incasso_id = '${modulo}'`);
type Bonifico = { mese?: string; manca?: number; importo?: string; arrivato?: string; altri?: boolean; modulo?: string; persona?: string; casa?: string };
async function bonifico(b: Bonifico = {}): Promise<EsitoDelBonifico> {
  const { mese = MARZO, manca = 80_000, importo = "790,00", arrivato = "2027-03-04", altri = false, modulo = randomUUID(), persona = ID_DAVIDE, casa = ID_GLICINI_8 } = b;
  const di = { personaId: persona, casaId: casa, locazioneId: null, societaId: null, modulo };
  const campi = { mesi: [`${mese}/${String(manca)}`], importo, arrivato, visti: [] as string[] };
  let esito = await registraIlBonifico(prova.db, sara, di, campi, new Date());
  if (altri && esito.esito === "altri-soldi") esito = await registraIlBonifico(prova.db, sara, di, { ...campi, visti: esito.scritti.map((s) => s.id) }, new Date());
  if (esito.esito === "registrato") await alGiornoFinto(modulo);
  return esito;
}
async function consegna(casaId = ID_GLICINI_8) {
  const oggi = new Date().toISOString().slice(0, 10);
  const di = { casaId, modulo: randomUUID() };
  const letta = await paginaDellaConsegna(prova.db, sara, di, oggi);
  if (!letta || letta.registrata) throw new Error("niente da consegnare");
  const ora = letta.daConsegnare;
  const campi = { incassi: ora.incassi.map((i) => i.id), fattura: "12/2027", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti" as const, contabile: "", conto: "", preferenza: ora.preferenza ?? ("agenzia" as const) };
  return registraLaConsegna(prova.db, sara, di, { ...campi, visto: ilRiepilogo(ora, campi).visto }, new Date());
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  alle("2027-03-01T08:00:00Z");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  process.env.DATABASE_URL = prova.url;
  dispositivo = await iDispositivi<Dati>(prova);
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDi("operatore")],
  );
  if (!chi) throw new Error("manca Sara");
  sara = chi;
}, 60_000);
// Le case fatte da una prova, da figlie a madri.
const DI_TROPPO = ["firma_dell_incarico", "incarico", "inquilino", "proprieta", "locazione", "casa"];
beforeEach(async () => {
  await aMano(`truncate incasso, arrivo, consegna, canone_del_mese, serie_delle_ricevute cascade; delete from fatto;
    ${DI_TROPPO.map((t) => `delete from ${t} where agenzia_id = '${ID_AGENZIA}' and ${t === "casa" ? "id" : t === "firma_dell_incarico" ? "(select i.casa_id from incarico i where i.id = incarico_id)" : t === "inquilino" ? "(select l.casa_id from locazione l where l.id = locazione_id)" : "casa_id"}::text like '${casaN(0).slice(0, 32)}%'`).join("; ")};
    delete from rappresentante where societa_id::text like '${societaN(0).slice(0, 32)}%'; delete from societa where id::text like '${societaN(0).slice(0, 32)}%'`);
  await prova.pool.query("delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%'");
  alle("2027-03-01T08:00:00Z");
  await notte("2027-03-01");
  // I mesi prima di marzo, qui, sono pagati da tempo: si tolgono.
  await aMano("delete from riga_del_canone where canone_del_mese_id in (select id from canone_del_mese where mese < '2027-03-01'); delete from canone_del_mese where mese < '2027-03-01'");
  svuotaMessaggiFinti();
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("chi abita la casa", () => {
  test("prima del bonifico: dove pagare, e che dopo non deve fare altro; passata la scadenza, quando chiamare", async () => {
    expect(await laCasa(DAVIDE)).toMatchObject({
      titolo: "Marzo: paghi entro venerdì 5",
      totale: "800,00 €",
      dove: { inAgenzia: false, ricevuta: "Se hai già fatto il bonifico non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi." },
      giaPagato: null,
    });
    alle("2027-03-06T09:00:00Z");
    expect((await laCasa(DAVIDE))?.giaPagato).toBe("Se l'hai fatto da più di due giorni lavorativi e qui non risulta, chiama ƎE: controllano con te.");
  });

  test("arrivato di meno: manca ancora una parte, con la cifra una volta sola e la sua ricevuta; poi il resto", async () => {
    alle("2027-03-05T09:10:00Z");
    expect(await bonifico()).toEqual({ esito: "registrato" });
    const [ricevuta] = await righe<{ id: string }>("select id from ricevuta");
    expect(await laCasa(DAVIDE)).toMatchObject({
      titolo: "Marzo: manca ancora una parte",
      totale: "10,00 €",
      importi: ["canone 800,00 €", "già arrivati 790,00 €"],
      pagamenti: [{ testo: "790,00 € pagati con bonifico, arrivato a ƎE giovedì 4 marzo. Ricevuta n.\u00a01/2027.", ricevuta: { href: `/ricevute/${ricevuta?.id ?? ""}` } }],
      // «Se hai già fatto il bonifico» qui farebbe credere che i 10 € non servano più.
      dove: { inAgenzia: false, ricevuta: "Se hai già mandato anche il resto non devi fare altro: ƎE lo segna quando arriva, di solito entro due giorni lavorativi." },
    });
    // La ricevuta aperta: il giorno della banca e quello in cui è stato registrato, e nessun foglio firmato al banco.
    const { dati } = await (await dispositivo(DAVIDE))("/ricevute");
    expect(dati.ricevuta).toMatchObject({
      testo: "Pagati da Davide Russo con bonifico, arrivato sul conto di ƎE giovedì 4 marzo 2027.",
      registrata: "Pagamento registrato da Sara Bianchi per ƎE il 5 marzo 2027. Per averla su carta, firmata da ƎE, chiedila in agenzia.",
    });

    alle("2027-03-08T09:10:00Z");
    expect(await bonifico({ manca: 1_000, importo: "10,00", arrivato: "2027-03-08" })).toMatchObject({ esito: "altri-soldi" });
    expect(await bonifico({ manca: 1_000, importo: "10,00", arrivato: "2027-03-08", altri: true })).toEqual({ esito: "registrato" });
    expect(await laCasa(DAVIDE)).toMatchObject({ titolo: "Marzo è pagato", dove: null });
  });

  test("pagato tutto, e il mese che viene in anticipo", async () => {
    alle("2027-03-05T09:10:00Z");
    expect(await bonifico({ importo: "800,00" })).toEqual({ esito: "registrato" });
    expect(await bonifico({ mese: APRILE, importo: "800,00", arrivato: "2027-03-05", altri: true })).toEqual({ esito: "registrato" });
    expect(await laCasa(DAVIDE)).toMatchObject({
      titolo: "Marzo è pagato",
      pagamenti: [{ testo: "Pagato con bonifico, arrivato a ƎE giovedì 4 marzo. Ricevuta n.\u00a01/2027." }],
      inAnticipo: [{ testo: "Aprile è già pagato, in anticipo. Pagato con bonifico, arrivato a ƎE venerdì 5 marzo. Ricevuta n.\u00a02/2027." }],
    });
  });
});

describe("chi deve ancora entrare", () => {
  const PRIMA = "La cifra e la ricevuta le trovi in Connetto dal 1° aprile 2027, quando comincia l'affitto: se ti servono prima, chiedile in agenzia.";
  test("paga il primo mese prima: il messaggio non lo manda a leggere una ricevuta che non può ancora aprire", async () => {
    alle("2027-03-05T09:10:00Z");
    // L'affitto di Davide, qui, comincia il 1° aprile.
    await aMano(`delete from riga_del_canone where canone_del_mese_id in (select id from canone_del_mese where locazione_id = '${ID_LOCAZIONE_GLICINI}'); delete from canone_del_mese where locazione_id = '${ID_LOCAZIONE_GLICINI}'`);
    const prima = await righe<{ dal: string }>("select dal::text from inquilino where locazione_id = $1", [ID_LOCAZIONE_GLICINI]);
    const comincia = (dal: string) => aMano(`update locazione set dal = '${dal}' where id = '${ID_LOCAZIONE_GLICINI}'; update inquilino set dal = '${dal}' where locazione_id = '${ID_LOCAZIONE_GLICINI}'`);
    await comincia(APRILE);
    try {
      expect(await bonifico({ mese: APRILE, importo: "800,00" })).toEqual({ esito: "registrato" });
      const testi = Object.fromEntries(messaggiFinti().map((m) => [m.a, m.testo]));
      expect(testi[DAVIDE]).toBe(`Il canone di aprile di Via dei Glicini 8 è pagato.\n${PRIMA}`);
      // Chi possiede la sua la legge già: per lui la frase è quella di sempre.
      expect(testi[ANDREA]).toMatch(/La cifra e la ricevuta sono in Connetto\.$/);
      expect((await (await dispositivo(DAVIDE))("/ricevute")).dati.ricevuta ?? null).toBeNull();
    } finally {
      await comincia(prima[0]?.dal ?? "2024-01-01");
    }
  });
});

describe("chi possiede la casa", () => {
  test("Andrea legge quanto è arrivato e che cosa lo aspetta; Giulia, che rappresentava la società prima, niente", async () => {
    alle("2027-03-05T09:10:00Z");
    await bonifico();
    const casa = await laCasa(ANDREA);
    expect(casa).toMatchObject({
      titolo: "Marzo: pagato in parte",
      calma: "Sono arrivati 790,00 €, mancano 10,00 €: da pagare entro il 5.",
      pagamenti: [{ testo: "Davide Russo ha pagato 790,00 € con bonifico, arrivato il 4 marzo." }],
    });
    expect(casa?.soldi).toHaveLength(1);
    // Il giorno della banca è già scritto sopra: in agenzia, quel giorno, i contanti non c'erano ancora.
    expect(casa?.soldi[0]?.frase).toMatch(/^790,00 €, meno il compenso di ƎE, per Glicini Immobiliare S\.r\.l\. ti aspettano in agenzia\. Passa quando vuoi/);
    const diGiulia = await (await dispositivo(GIULIA))("/casa");
    expect(JSON.stringify(diGiulia.dati)).not.toMatch(/790|Davide|bonifico, arrivato/);
  });

  test("pagato tutto con un bonifico solo: lo dice il titolo", async () => {
    alle("2027-03-05T09:10:00Z");
    await bonifico({ importo: "800,00" });
    expect((await laCasa(ANDREA))?.titolo).toBe("Marzo: Davide Russo ha pagato con bonifico, arrivato il 4 marzo");
  });

  // Di un bonifico si sa quando è arrivato, non quando è partito: «ha già pagato il 5 marzo» può non essere vero.
  test("il mese in anticipo e «Le mie case» dicono il giorno di arrivo, non «pagato il»", async () => {
    alle("2027-03-05T09:10:00Z");
    await bonifico({ importo: "800,00" });
    await bonifico({ mese: APRILE, importo: "500,00", arrivato: "2027-03-05", altri: true });
    expect((await laCasa(ANDREA))?.inAnticipo[0]?.testo).toMatch(/^Aprile: Davide Russo ha già pagato 500,00 € con bonifico, arrivato il 5 marzo, in anticipo\./);
    // «Le mie case», di chi ne ha due.
    await creaCasa(1, { dal: MARZO, dovePaga: "bonifico-ee" });
    await bonifico({ persona: personaN(1), casa: casaN(1), manca: 91_000, importo: "910,00" });
    alle("2027-03-08T09:10:00Z");
    expect(await consegna(casaN(1))).toEqual({ esito: "registrato" });
    const case_ = (await (await dispositivo(MARTA))("/casa")).dati.gruppi.flatMap((g) => g.case);
    expect(case_.find((c) => c.id === casaN(1))?.stato).toBe("Pagato con bonifico arrivato il 4 marzo, consegnato l'8 marzo");
  });

  test("se preferisce un bonifico, il termine parte dal giorno in cui i soldi sono arrivati a ƎE", async () => {
    await prova.pool.query("update casa set consegna_preferita = 'bonifico' where id = $1", [ID_GLICINI_8]);
    alle("2027-03-05T09:10:00Z");
    await bonifico({ importo: "800,00", arrivato: "2027-03-01" });
    expect((await laCasa(ANDREA))?.soldi[0]?.frase).toContain("con bonifico a Glicini Immobiliare S.r.l. entro l'11 marzo.");
    await prova.pool.query("update casa set consegna_preferita = null where id = $1", [ID_GLICINI_8]);
  });

  test("registrato e ritirato lo stesso giorno, i messaggi sono uno: «pagato» basta, anche se il bonifico è di ieri", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: MARZO, dovePaga: "bonifico-ee" });
    await bonifico({ persona: personaN(1), casa: casaN(1), manca: 91_000, importo: "910,00" });
    expect(messaggiFinti().map((m) => m.tipo)).toEqual(["canone-pagato"]);
    svuotaMessaggiFinti();
    expect(await consegna(casaN(1))).toEqual({ esito: "registrato" });
    expect(messaggiFinti()).toEqual([]);
  });

  test("lo stesso modulo inviato di nuovo non rimanda i messaggi a chi abita e a chi possiede", async () => {
    alle("2027-03-05T09:10:00Z");
    const modulo = randomUUID();
    expect(await bonifico({ modulo })).toEqual({ esito: "registrato" });
    expect(messaggiFinti().map((m) => m.a).sort()).toEqual([ANDREA, DAVIDE].sort());
    svuotaMessaggiFinti();
    expect(await bonifico({ modulo })).toEqual({ esito: "registrato" });
    expect(messaggiFinti()).toEqual([]);
  });

  test("ritirato il giorno dopo, «consegnato» parte", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: MARZO, dovePaga: "bonifico-ee" });
    await bonifico({ persona: personaN(1), casa: casaN(1), manca: 91_000, importo: "910,00", arrivato: "2027-03-05" });
    svuotaMessaggiFinti();
    alle("2027-03-06T09:10:00Z");
    expect(await consegna(casaN(1))).toEqual({ esito: "registrato" });
    expect(messaggiFinti().map((m) => m.tipo)).toEqual(["canone-consegnato"]);
  });
});

describe("la coda", () => {
  test("i bonifici hanno il loro elenco, con il giorno in cui sono arrivati; il totale di oggi è dei soli contanti", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: MARZO });
    const diDavide = randomUUID();
    const inContanti = randomUUID();
    await bonifico({ modulo: diDavide });
    alle("2027-03-05T10:20:00Z");
    expect(await registraLIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo: inContanti }, { mesi: [`${MARZO}/91000`], importo: "910,00" }, new Date())).toEqual({ esito: "registrato" });
    await alGiornoFinto(inContanti);
    const coda = await laCoda(prova.db, sara, "2027-03-05");
    expect(coda.incassiDiOggi).toMatchObject({ quanti: 1, totale: "910,00 €", elenco: [{ id: inContanti, quando: "alle 11:20" }], altri: 0 });
    expect(coda.bonificiDiOggi).toEqual({
      quanti: 1,
      altri: 0,
      elenco: [
        {
          id: diDavide,
          importo: "790,00 €",
          ricevuta: "n.\u00a01/2027",
          cosa: "Davide Russo",
          dove: "Via dei Glicini 8, Bologna",
          quando: "arrivato il 4 marzo 2027, registrato alle 10:10",
          a: `/lavoro/persone/${ID_DAVIDE}/incasso?casa=${ID_GLICINI_8}&modulo=${diDavide}`,
        },
      ],
    });
    // Ogni registrazione una volta sola, e nessuna si perde.
    expect([coda.registratoOggi, coda.registrati, coda.altriRegistrati]).toEqual([2, [], 0]);
    // Il giorno dopo, più niente; il giorno in cui è arrivato, non era ancora registrato.
    for (const giorno of ["2027-03-04", "2027-03-06"]) expect((await laCoda(prova.db, sara, giorno)).bonificiDiOggi.quanti, giorno).toBe(0);
    expect(coda.consegne.elenco.map((c) => [c.casaId, c.dal])).toEqual([[ID_GLICINI_8, "2027-03-04"], [casaN(1), "2027-03-05"]]);
  });

  test("oltre cinque l'elenco dei bonifici si ferma, il numero no, e i contanti non perdono il posto", async () => {
    alle("2027-03-05T09:10:00Z");
    for (let n = 1; n < 9; n += 1) {
      await creaCasa(n, { dal: MARZO, dovePaga: "bonifico-ee" });
      await bonifico({ persona: personaN(n), casa: casaN(n), manca: 91_000, importo: "910,00" });
    }
    const coda = await laCoda(prova.db, sara, "2027-03-05");
    expect([coda.bonificiDiOggi.quanti, coda.bonificiDiOggi.elenco.length, coda.bonificiDiOggi.altri]).toEqual([8, 5, 3]);
    expect([coda.incassiDiOggi.quanti, coda.incassiDiOggi.totale, coda.altriRegistrati]).toEqual([0, "0,00 €", 0]);
  });
});

describe("da dove si registra", () => {
  const dellaPersona = async (id: string, oggi = "2027-03-05") => {
    const scheda = await schedaDiAccesso(prova.db, sara, id, { oggi });
    return { incasso: scheda?.perIncassare.map((c) => c.casaId), bonifico: scheda?.perIlBonifico.map((a) => [a.casaId, a.dovePaga, a.mese?.manca ?? null, a.altri]) };
  };
  const dellaCasa = async (id: string, oggi = "2027-03-05") => (await schedaDellaCasa(prova.db, sara, id, oggi, { conIMesi: false }))?.perIlBonifico.map((a) => [a.locazioneId, a.personaId, a.chi, a.mese?.manca ?? null]);

  test("dove si paga sul conto di ƎE c'è solo il bonifico; dove si paga in agenzia tutti e due; sul conto di chi possiede niente", async () => {
    alle("2027-03-05T09:10:00Z");
    expect(await dellaPersona(ID_DAVIDE)).toEqual({ incasso: [], bonifico: [[ID_GLICINI_8, "bonifico-ee", 80_000, 0]] });
    expect(await dellaCasa(ID_GLICINI_8)).toEqual([[ID_LOCAZIONE_GLICINI, ID_DAVIDE, "Davide Russo", 80_000]]);
    await creaCasa(1, { dal: MARZO });
    await creaCasa(2, { dal: MARZO, dovePaga: "bonifico-proprietario" });
    expect(await dellaPersona(personaN(1))).toEqual({ incasso: [casaN(1)], bonifico: [[casaN(1), "agenzia", 91_000, 0]] });
    expect(await dellaCasa(casaN(1))).toEqual([[locazioneN(1), personaN(1), "Chiara Monti", 91_000]]);
    expect(await dellaPersona(personaN(2))).toEqual({ incasso: [], bonifico: [] });
    expect(await dellaCasa(casaN(2))).toEqual([]);
  });

  test("l'ultimo pagamento, nella pagina della persona, dice che è un bonifico e quando è arrivato", async () => {
    alle("2027-03-05T09:10:00Z");
    await bonifico();
    expect((await schedaDiAccesso(prova.db, sara, ID_DAVIDE, { oggi: "2027-03-05" }))?.ultimiPagamenti).toMatchObject([{ mezzo: "bonifico", giorno: "2027-03-04", importo: 79_000 }]);
  });

  test("chi è uscito finché ha un mese aperto, e solo per il bonifico; pagato tutto, non c'è più", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: MARZO });
    await prova.pool.query("update inquilino set al = '2027-03-31' where locazione_id = $1", [locazioneN(1)]);
    await prova.pool.query("update locazione set al = '2027-03-31' where id = $1", [locazioneN(1)]);
    expect(await dellaPersona(personaN(1), "2027-04-10")).toEqual({ incasso: [], bonifico: [[casaN(1), "agenzia", 91_000, 0]] });
    alle("2027-04-10T09:10:00Z");
    expect(await bonifico({ persona: personaN(1), casa: casaN(1), manca: 91_000, importo: "910,00", arrivato: "2027-04-09" })).toEqual({ esito: "registrato" });
    expect(await dellaPersona(personaN(1), "2027-04-10")).toEqual({ incasso: [], bonifico: [] });
    expect(await dellaCasa(casaN(1), "2027-04-10")).toEqual([]);
  });

  test("uno è uscito e l'altro è rimasto: nella scheda della casa viene prima chi ci abita ancora", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: MARZO, dovePaga: "bonifico-ee" });
    await aMano(`update inquilino set al = '2027-03-10' where locazione_id = '${locazioneN(1)}';
      insert into persona (id, agenzia_id, nome, cognome) values ('${personaN(9)}', '${ID_AGENZIA}', 'Karim', 'Haddad');
      insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(1)}', '${personaN(9)}', '${ID_AGENZIA}', '${MARZO}')`);
    expect((await dellaCasa(casaN(1), "2027-03-12"))?.map((r) => r[2])).toEqual(["Karim Haddad", "Chiara Monti"]);
  });

  test("chi deve ancora entrare c'è: può pagare prima", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: APRILE });
    expect(await dellaPersona(personaN(1))).toEqual({ incasso: [], bonifico: [[casaN(1), "agenzia", null, 0]] });
  });

  test("per una società, chi la rappresenta oggi; se nessuno la rappresenta, si vede che manca", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: MARZO, societa: true, dovePaga: "bonifico-ee" });
    expect(await dellaCasa(casaN(1))).toEqual([[locazioneN(1), personaN(1), "Studio Verdi S.a.s.", 91_000]]);
    await aMano(`update rappresentante set al = '2027-03-04' where societa_id = '${societaN(1)}'`);
    expect(await dellaCasa(casaN(1))).toEqual([[locazioneN(1), null, "Studio Verdi S.a.s.", 91_000]]);
    expect((await dellaPersona(personaN(1))).bonifico).toEqual([]);
  });

  test("la persona e la sua società nello stesso affitto: due pulsanti, due indirizzi, nella casa e nella pagina della persona", async () => {
    alle("2027-03-05T09:10:00Z");
    await creaCasa(1, { dal: MARZO, societa: true, dovePaga: "bonifico-ee" });
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(1), personaN(1), ID_AGENZIA, MARZO]);
    const insieme = [["Chiara Monti", null], ["Studio Verdi S.a.s.", societaN(1)]];
    expect((await schedaDellaCasa(prova.db, sara, casaN(1), "2027-03-05", { conIMesi: false }))?.perIlBonifico.map((a) => [a.chi, a.societaId])).toEqual(insieme);
    expect((await schedaDiAccesso(prova.db, sara, personaN(1), { oggi: "2027-03-05" }))?.perIlBonifico.map((a) => [a.chi, a.societaId])).toEqual(insieme);
  });

  test("un'altra agenzia non vede gli affitti di questa", async () => {
    alle("2027-03-05T09:10:00Z");
    const altra = { ...sara, agenziaId: "00000000-0000-4000-8000-000000000002" };
    expect(await schedaDiAccesso(prova.db, altra, ID_DAVIDE, { oggi: "2027-03-05" })).toBeNull();
    expect(await schedaDellaCasa(prova.db, altra, ID_GLICINI_8, "2027-03-05", { conIMesi: false })).toBeNull();
    expect(ID_AGENZIA).toBe(sara.agenziaId);
  });
});
