import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { contoInventato, ibanInventato } from "../prova/iban-inventati";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import { schedaDiAccesso, type Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { euro } from "../src/lavoro/importi";
import { arrivoDaScrivere } from "../src/lavoro/arrivo.server";
import { bonificoDaRegistrare } from "../src/lavoro/bonifico.server";
import { registraLaConsegna } from "../src/lavoro/consegna.server";
import { paginaDellIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa, incassaIn, locazioneN, personaN } from "./incassi";
import { iDispositivi, type RispostaDellaPagina } from "./pagine-dei-clienti";

// Un conto del mese solo (pezzo 7, sessione 7a; docs/PIANO.md, «Regole di ogni pezzo», punto 3; ticket
// .scratch/bonifico-con-contabile/01-revisione-bonifico-contabile.md): quanto manca a un mese lo dice conto_del_mese, e ogni
// pagina dice la stessa cifra, comunque siano arrivati i soldi. Via del Pratello 1, int. 2, di Marta, con Chiara Monti in
// affitto dal 1° febbraio 2027: 1.200 € più 75 € di spese, entro il 5. Solo dati inventati.

const ADESSO = new Date("2027-02-03T08:42:00Z");
const OGGI = "2027-02-03";
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";
const DOVUTO = 127500;
const [ID_SARA, ID_MARTA] = ["00000000-0000-4000-8000-000000000307", "00000000-0000-4000-8000-000000000301"];
const [MARTA, CHIARA] = ["marta.ferri@esempio.it", "chiara.monti@esempio.it"];

type Dati = LeCaseInPagina & { casa: CasaInPagina | null } & RicevuteInPagina & { scelte?: { mesi: string[]; cifra: string | null }[] };
let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: (email: string) => Promise<(indirizzo: string) => Promise<RispostaDellaPagina<Dati>>>;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  const { rows } = await prova.pool.query<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [ID_SARA],
  );
  if (!rows[0]) throw new Error("manca Sara");
  sara = rows[0];
  process.env.DATABASE_URL = prova.url;
  dispositivo = await iDispositivi(prova);
});
beforeEach(async () => {
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, serie_delle_ricevute, societa cascade;
    delete from account where email = '${CHIARA}'; delete from persona where id = '${personaN(1)}'`);
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

const inAgenzia = (importo: number, giorno = OGGI, mese = FEBBRAIO) => incassaIn(prova.pool, 1, { giorno, parti: [[mese, importo]] });
const suEE = (importo: number, giorno = OGGI, mese = FEBBRAIO) => incassaIn(prova.pool, 1, { giorno, mezzo: "bonifico", registratoIl: "2027-02-03T08:00:00Z", parti: [[mese, importo]] });
const aMarta = (importo: number, il = "2027-02-03T08:00:00Z", mese = FEBBRAIO) => arrivaIn(prova.pool, 1, { il, parti: [[mese, importo]] });
type Dove = "agenzia" | "bonifico-ee" | "bonifico-proprietario";
const daOraInPoi = (dove: Dove) => cambiaDovePaga(prova.pool, 1, dove, "2027-02-02");

// Ogni modo di pagare un mese che il database ammette, con quanto manca alla fine. «adesso»: dove si paga oggi.
const MODI: { nome: string; prima: Dove; adesso?: Dove; arrivati: number; fai: () => Promise<unknown> }[] = [
  { nome: "niente, in agenzia", prima: "agenzia", arrivati: 0, fai: () => Promise.resolve() },
  { nome: "tutto in agenzia", prima: "agenzia", arrivati: DOVUTO, fai: () => inAgenzia(DOVUTO) },
  { nome: "due acconti in agenzia", prima: "agenzia", arrivati: 80000, fai: async () => { await inAgenzia(50000, "2027-02-02"); await inAgenzia(30000); } },
  { nome: "niente, sul conto di Marta", prima: "bonifico-proprietario", arrivati: 0, fai: () => Promise.resolve() },
  { nome: "tutto sul conto di Marta", prima: "bonifico-proprietario", arrivati: DOVUTO, fai: () => aMarta(DOVUTO) },
  { nome: "una parte sul conto di Marta", prima: "bonifico-proprietario", arrivati: 50000, fai: () => aMarta(50000) },
  { nome: "tre arrivi sul conto di Marta, fino in fondo", prima: "bonifico-proprietario", arrivati: DOVUTO, fai: async () => { await aMarta(50000); await aMarta(50000); await aMarta(27500); } },
  { nome: "una parte in agenzia e una sul conto di Marta", prima: "agenzia", adesso: "bonifico-proprietario", arrivati: 90000, fai: async () => { await inAgenzia(50000, "2027-02-01"); await daOraInPoi("bonifico-proprietario"); await aMarta(40000); } },
  { nome: "prima sul conto di Marta e il resto in agenzia", prima: "bonifico-proprietario", adesso: "agenzia", arrivati: DOVUTO, fai: async () => { await aMarta(40000, "2027-02-01T08:00:00Z"); await daOraInPoi("agenzia"); await inAgenzia(87500); } },
  // Dalla sessione 7m: il conto di ƎE, e due inquilini che pagano metà ciascuno.
  { nome: "niente, sul conto di ƎE", prima: "bonifico-ee", arrivati: 0, fai: () => Promise.resolve() },
  { nome: "tutto sul conto di ƎE", prima: "bonifico-ee", arrivati: DOVUTO, fai: () => suEE(DOVUTO) },
  { nome: "10 euro in meno sul conto di ƎE", prima: "bonifico-ee", arrivati: DOVUTO - 1000, fai: () => suEE(DOVUTO - 1000) },
  { nome: "una metà sul conto di ƎE, l'altra manca", prima: "bonifico-ee", arrivati: 63750, fai: () => suEE(63750) },
  { nome: "due metà uguali sul conto di ƎE", prima: "bonifico-ee", arrivati: DOVUTO, fai: async () => { await suEE(63750, "2027-02-02"); await suEE(63750); } },
  { nome: "due metà uguali sul conto di Marta", prima: "bonifico-proprietario", arrivati: DOVUTO, fai: async () => { await aMarta(63750, "2027-02-02T08:00:00Z"); await aMarta(63750); } },
  { nome: "prima sul conto di ƎE e il resto su quello di Marta", prima: "bonifico-ee", adesso: "bonifico-proprietario", arrivati: DOVUTO, fai: async () => { await suEE(50000, "2027-02-01"); await daOraInPoi("bonifico-proprietario"); await aMarta(77500); } },
  { nome: "prima sul conto di Marta, e il resto manca su quello di ƎE", prima: "bonifico-proprietario", adesso: "bonifico-ee", arrivati: 40000, fai: async () => { await aMarta(40000, "2027-02-01T08:00:00Z"); await daOraInPoi("bonifico-ee"); } },
  { nome: "sul conto di Marta, e il resto manca in agenzia", prima: "bonifico-proprietario", adesso: "agenzia", arrivati: 40000, fai: async () => { await aMarta(40000, "2027-02-01T08:00:00Z"); await daOraInPoi("agenzia"); } },
];

const apri = async (oggi: string) => { await prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi)); };
async function senzaMesi(dove: Dove) {
  await creaCasa(prova.pool, 1, { canone: 120000, oneri: 7500, parziali: true, nonTrattenuto: true, dovePaga: dove });
  await prova.pool.query("insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', $1, $2, true, now())", [personaN(1), CHIARA]);
}
async function prepara(dove: Dove) {
  await senzaMesi(dove);
  await apri(FEBBRAIO);
}
const conto = async (mese = FEBBRAIO) =>
  (await prova.pool.query<{ dovuto: number; pagato: number }>("select t.dovuto, t.pagato from canone_del_mese k cross join lateral conto_del_mese(k.id) t where k.locazione_id = $1 and k.mese = $2", [locazioneN(1), mese])).rows[0];
const laCasa = async (email: string) => {
  const { dati } = await (await dispositivo(email))(`/casa/${casaN(1)}`);
  if (!dati.casa) throw new Error(`${email} non vede la casa`);
  return dati.casa;
};

describe("quanto manca a un mese è lo stesso in ogni pagina", () => {
  test.each(MODI)("$nome", async ({ prima, adesso = prima, arrivati, fai }) => {
    await prepara(prima);
    await fai();
    const manca = DOVUTO - arrivati;
    expect(await conto()).toEqual({ dovuto: DOVUTO, pagato: arrivati });

    // Chi abita la casa: il titolo dice pagato, che ne manca una parte o quando si paga; le voci dicono le stesse cifre.
    const diChiara = await laCasa(CHIARA);
    if (arrivati === 0) expect(diChiara).toMatchObject({ titolo: "Febbraio: paghi entro venerdì 5", totale: euro(DOVUTO) });
    else if (manca === 0) expect([diChiara.titolo, diChiara.totale, diChiara.importi, diChiara.dove]).toEqual(["Febbraio è pagato", euro(DOVUTO), [], null]);
    else {
      expect(diChiara).toMatchObject({ titolo: "Febbraio: manca ancora una parte", totale: euro(manca) });
      expect(diChiara.importi).toEqual(["canone 1.200,00 €", "spese 75,00 €", `già arrivati ${euro(arrivati)}`]);
    }

    // Chi possiede.
    const diMarta = await laCasa(MARTA);
    if (arrivati === 0) expect(diMarta.titolo).toBe("Febbraio: Chiara Monti paga entro venerdì 5");
    else if (manca === 0) expect(diMarta.titolo).toMatch(/^Febbraio è pagato$|^Febbraio: Chiara Monti ha pagato (il 3 febbraio, in agenzia|con bonifico, arrivato il 3 febbraio)$/);
    else {
      expect(diMarta.titolo).toBe("Febbraio: pagato in parte");
      expect(diMarta.calma).toContain(`Sono arrivati ${euro(arrivati)}, mancano ${euro(manca)}`);
    }

    // Chi lavora: la correzione del canone, il banco e il modulo dell'incasso.
    const scheda = await schedaDellaCasa(prova.db, sara, casaN(1), OGGI, { conIMesi: true });
    expect(scheda?.perCorreggere?.mesi.map((m) => [m.mese, m.canone + m.oneri - m.pagato])).toEqual([[FEBBRAIO, manca]]);
    const pagina = await paginaDellIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), modulo: randomUUID() }, OGGI);
    const daPagare = pagina && !pagina.registrato ? pagina.daPagare.mesi.map((m) => [m.mese, m.dovuto - m.pagato]) : null;
    expect(daPagare).toEqual([...(manca > 0 ? [[FEBBRAIO, manca]] : []), [MARZO, DOVUTO]]);
    const alBanco = (await schedaDiAccesso(prova.db, sara, personaN(1), { oggi: OGGI }))?.perIncassare;
    expect(alBanco?.map((c) => c.mese?.manca ?? 0)).toEqual(adesso === "agenzia" ? [manca] : []);

    // Le pagine del pezzo 7: «Registra il bonifico», «Soldi arrivati a Marta Ferri», le due righe della scheda della casa e «Carica la contabile».
    const daPagareO = manca > 0 ? [[FEBBRAIO, manca]] : [];
    const bonifico = await bonificoDaRegistrare(prova.db, sara, { personaId: personaN(1), casaId: casaN(1), locazioneId: null, societaId: null, modulo: randomUUID() }, OGGI);
    expect(bonifico && !bonifico.registrato && bonifico.daPagare.mesi.map((m) => [m.mese, m.dovuto - m.pagato])).toEqual([...daPagareO, [MARZO, DOVUTO]]);
    const arrivo = await arrivoDaScrivere(prova.db, sara, { casaId: casaN(1), locazioneId: locazioneN(1), aChiId: ID_MARTA, modulo: randomUUID() }, OGGI);
    if (adesso === "bonifico-proprietario") expect(arrivo && !arrivo.registrato && arrivo.daScrivere.mesi.map((m) => [m.mese, m.dovuto - m.pagato])).toEqual([...daPagareO, [MARZO, DOVUTO]]);
    const righe = { ee: scheda?.perIlBonifico.map((a) => a.mese?.manca ?? 0), marta: scheda?.perLArrivo.filter((a) => a.adesso).map((a) => a.mese?.manca ?? 0) };
    expect(righe).toEqual(adesso === "bonifico-proprietario" ? { ee: [], marta: [manca] } : { ee: [manca], marta: [] });
    const { dati: perMandarla } = await (await dispositivo(CHIARA))(`/casa/${casaN(1)}/contabile?modulo=${randomUUID()}`);
    if (adesso === "bonifico-proprietario" && manca > 0) expect(perMandarla.scelte?.filter((p) => p.mesi.length === 1)).toEqual([expect.objectContaining({ mesi: [FEBBRAIO], cifra: euro(manca) })]);

    // «Ricevute»: il mese c'è se dei soldi sono arrivati, a ƎE o a chi possiede (sessione 7h); anche lì il conto è quello, e ognuno ha i suoi.
    const { rows } = await prova.pool.query<{ aEE: number; incassi: number; volte: number }>(`select (select coalesce(sum(importo), 0)::int from incasso) as "aEE", (select count(*)::int from incasso) as incassi, (select count(*)::int from arrivo) as volte`);
    const { aEE = 0, incassi = 0, volte = 0 } = rows[0] ?? {};
    for (const chi of [CHIARA, MARTA]) {
      const { dati } = await (await dispositivo(chi))("/ricevute");
      expect(dati.mesi.map((m) => m.stato)).toEqual(arrivati === 0 ? [] : [manca === 0 ? "pagato" : "in-parte"]);
      const fatti = new Map(dati.mese?.fatti.map((f) => [f.nome, f.valore]));
      expect(fatti.get("Mancano")).toBe(arrivati === 0 || manca === 0 ? undefined : euro(manca));
      expect(fatti.get("Arrivati a ƎE")).toBe(incassi > 1 || (aEE > 0 && aEE < DOVUTO) ? euro(aEE) : undefined);
      // Arrivati una volta sola, e niente a ƎE: la cifra la dice già la riga di chi li ha confermati.
      expect(fatti.get("Arrivati a Marta Ferri")).toBe(volte > 1 || (volte > 0 && aEE > 0) ? euro(arrivati - aEE) : undefined);
      expect(dati.arrivati?.righe.length ?? 0).toBe(volte);
    }
  });
});

describe("la casa dei clienti con soldi arrivati a chi possiede", () => {
  test("con una parte in agenzia e una sul conto, il titolo non dice che ha pagato tutto in agenzia, e la consegna è solo di ciò che ha ƎE", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(40000, "2027-02-01T08:00:00Z");
    await daOraInPoi("agenzia");
    await inAgenzia(87500);
    const diMarta = await laCasa(MARTA);
    expect(diMarta.titolo).toBe("Febbraio è pagato");
    expect(diMarta.pagamenti.map((p) => p.testo)).toEqual(["Chiara Monti ha pagato 875,00 € il 3 febbraio, in agenzia."]);
    expect(diMarta.soldi.map((s) => s.frase).join(" ")).toContain("875,00 €");
    const diChiara = await laCasa(CHIARA);
    expect(diChiara.pagamenti.map((p) => p.testo)).toEqual([expect.stringMatching(/^875,00 € pagati in contanti, in agenzia, mercoledì 3 febbraio\./)]);
  });

  test("tutto sul conto di Marta: nessuna consegna, niente che aspetta, nessun bonifico di ƎE", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(DOVUTO);
    const diMarta = await laCasa(MARTA);
    expect(diMarta).toMatchObject({ titolo: "Febbraio è pagato", calma: null, consegna: null, soldi: [], pagamenti: [] });
    expect(JSON.stringify(diMarta)).not.toMatch(/consegna è arrivata|ti aspettano|Ricevuta/);
  });

  test("il mese che viene già arrivato, tutto o in parte, si legge, e il prossimo da pagare è quello giusto", async () => {
    await prepara("bonifico-proprietario");
    await apri(MARZO);
    await aMarta(DOVUTO);
    await aMarta(50000, "2027-02-03T08:01:00Z", MARZO);
    expect(await conto(MARZO)).toEqual({ dovuto: DOVUTO, pagato: 50000 });
    const inParte = await laCasa(CHIARA);
    expect(inParte.prossimo).toBe("Marzo: mancano 775,00 €, entro il 5");
    expect(inParte.inAnticipo).toEqual([{ testo: "Marzo, in anticipo: Marta Ferri ha confermato 500,00 € il 3 febbraio.", ricevuta: null }]);
    await aMarta(77500, "2027-02-03T08:02:00Z", MARZO);
    const intero = await laCasa(CHIARA);
    expect(intero.prossimo).toBe("Aprile: 1.275,00 €, entro il 5");
    // Tutti e due leggono chi ha confermato, quando e quanto (sessione 7e).
    const conChi = (chi: string) => [{ testo: `Marzo è già pagato, in anticipo. ${chi} confermato 500,00 € il 3 febbraio. ${chi} confermato 775,00 € il 3 febbraio.`, ricevuta: null }];
    expect(intero.inAnticipo).toEqual(conChi("Marta Ferri ha"));
    expect((await laCasa(MARTA)).inAnticipo).toEqual(conChi("Hai"));
  });

  // Le due frasi che dicono dove sono i soldi quando un mese è pagato in due posti (rilettura della sessione 7a).
  test("pagato in due posti e consegnata la parte di ƎE: «Le mie case» non dice che il mese è consegnato, che sarebbe solo una parte", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(40000, "2027-02-01T08:00:00Z");
    await daOraInPoi("agenzia");
    const incasso = await inAgenzia(87500);
    expect(await registraLaConsegna(prova.db, sara, { casaId: casaN(1), modulo: randomUUID() }, { incassi: [incasso], visto: "87500/87500", fattura: "", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti", contabile: "", conto: "", preferenza: "agenzia" }, ADESSO)).toMatchObject({ esito: "registrato" });
    await prova.pool.query("insert into casa (id, agenzia_id, via, civico, comune, attiva_dal) values ($1, (select agenzia_id from casa limit 1), 'Via Irnerio', '9', 'Bologna', '2027-01-25')", [casaN(2)]);
    await prova.pool.query("insert into proprieta (casa_id, persona_id, agenzia_id, dal) select $1, persona_id, agenzia_id, dal from proprieta where casa_id = $2", [casaN(2), casaN(1)]);
    const { dati } = await (await dispositivo(MARTA))("/casa");
    expect(dati.gruppi.flatMap((g) => g.case).find((c) => c.id === casaN(1))?.stato).toBe("Pagato");
  });

  test("il mese che viene arrivato in due posti: chi abita legge la sua ricevuta di ƎE e, a parte, quanto è arrivato a chi possiede", async () => {
    await prepara("bonifico-proprietario");
    await apri(MARZO);
    await aMarta(DOVUTO);
    await aMarta(50000, "2027-02-02T08:01:00Z", MARZO);
    await daOraInPoi("agenzia");
    await inAgenzia(77500, OGGI, MARZO);
    for (const chi of [CHIARA, MARTA]) {
      const { inAnticipo } = await laCasa(chi);
      expect(inAnticipo).toHaveLength(2);
      expect(inAnticipo[0]?.testo).toMatch(chi === CHIARA ? /^775,00 € di marzo pagati in anticipo, in contanti, in agenzia/ : /^Marzo: Chiara Monti ha già pagato 775,00 € il 3 febbraio, in anticipo\./);
      expect(inAnticipo[1]).toEqual({ testo: `Marzo è già pagato, in anticipo. ${chi === CHIARA ? "Marta Ferri ha" : "Hai"} confermato 500,00 € il 2 febbraio.`, ricevuta: null });
    }
  });
});

// La causale da copiare porta chi riceve a confermare un mese: dev'essere quello che manca (sessione 7m; docs/PIANO.md, voce 18).
describe("la causale di «Dove pagare»", () => {
  const TEMPO = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T09:00:00Z`));
  const causali = async () => (await laCasa(CHIARA)).dove?.conto?.voci.slice(2).map((v) => [v.nome, v.copia]);
  const DOVE = "Via del Pratello 1 int. 2";
  beforeEach(() => contoInventato(prova.pool, ID_AGENZIA, { persona: ID_MARTA }, { iban: ibanInventato("MARTA 1"), intestatario: "Marta Ferri", giorno: "2027-01-20", da: ID_SARA }));
  afterEach(async () => {
    vi.setSystemTime(ADESSO);
    await prova.pool.query("truncate conto_bancario cascade");
  });

  test("il 3 febbraio manca febbraio: la causale è di febbraio, tutto o il resto", async () => {
    await prepara("bonifico-proprietario");
    expect(await causali()).toEqual([["Causale", `Affitto febbraio 2027, ${DOVE}`]]);
    await aMarta(DOVUTO - 1000);
    expect(await causali()).toEqual([["Causale", `Affitto febbraio 2027, ${DOVE}`]]);
  });

  test("marzo è pagato e mancano 10 € di febbraio: la causale è di febbraio", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(DOVUTO - 1000);
    await apri(MARZO);
    TEMPO("2027-03-04");
    await aMarta(DOVUTO, "2027-03-04T08:00:00Z", MARZO);
    expect((await laCasa(CHIARA)).titolo).toBe("Marzo è pagato");
    expect(await causali()).toEqual([["Causale", `Affitto febbraio 2027, ${DOVE}`]]);
  });

  test("mancano 10 € di febbraio e tutto marzo: una causale per ciascuno, e nessuna che dica solo marzo per tutti e due", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(DOVUTO - 1000);
    await apri(MARZO);
    TEMPO("2027-03-04");
    expect(await causali()).toEqual([
      ["Causale per febbraio", `Affitto febbraio 2027, ${DOVE}`],
      ["Causale per marzo", `Affitto marzo 2027, ${DOVE}`],
    ]);
  });

  test("il resto di febbraio andava sul conto di Marta, marzo si paga a ƎE: sul conto di ƎE la causale è solo di marzo", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(DOVUTO - 1000);
    await apri(MARZO);
    await cambiaDovePaga(prova.pool, 1, "bonifico-ee", "2027-02-25");
    await contoInventato(prova.pool, ID_AGENZIA, "ƎE", { iban: ibanInventato("EE 1"), intestatario: "ƎE Gestioni", giorno: "2027-01-20", da: ID_SARA });
    TEMPO("2027-03-04");
    expect((await laCasa(CHIARA)).dove?.titolo).toBe("Dove pagare: con bonifico a ƎE");
    expect(await causali()).toEqual([["Causale", `Affitto marzo 2027, ${DOVE}`]]);
  });

  test("con quattro mesi o più non si allunga: i due più vecchi, che si pagano per primi, e quello in corso", async () => {
    await prepara("bonifico-proprietario");
    for (const mese of [MARZO, "2027-04-01", "2027-05-01"]) await apri(mese);
    TEMPO("2027-05-04");
    expect((await causali())?.map(([nome]) => nome)).toEqual(["Causale per febbraio", "Causale per marzo", "Causale per maggio"]);
  });

  // Un mese che in Connetto non è dovuto non ha una causale (rilettura della fine del pezzo 7): chi riceve non lo potrebbe confermare.
  const cambia = (tabella: string, giorno: string, dove: string) => prova.pool.query(`begin; set local session_replication_role = replica; update ${tabella} set ${giorno} where ${dove}; commit`);
  const aprile = [["Causale", `Affitto aprile 2027, ${DOVE}`]];

  test.each(["bonifico-proprietario", "bonifico-ee"] as const)("casa attivata il 10 marzo con la scadenza il 5, %s: marzo in Connetto non c'è, e la causale è di aprile", async (dove) => {
    if (dove === "bonifico-ee") await contoInventato(prova.pool, ID_AGENZIA, "ƎE", { iban: ibanInventato("EE 1"), intestatario: "ƎE Gestioni", giorno: "2027-01-20", da: ID_SARA });
    await senzaMesi(dove);
    await cambia("casa", "attiva_dal = '2027-03-10'", `id = '${casaN(1)}'`);
    TEMPO("2027-03-12");
    expect((await laCasa(CHIARA)).titolo).toBe("Marzo: nessun canone in Connetto");
    expect(await causali()).toEqual(aprile);
  });

  test("affitto dal 15 marzo con la scadenza il 5: la causale è di aprile", async () => {
    await senzaMesi("bonifico-proprietario");
    await cambia("locazione", "dal = '2027-03-15'", `id = '${locazioneN(1)}'`);
    await cambia("inquilino", "dal = '2027-03-15'", `locazione_id = '${locazioneN(1)}'`);
    TEMPO("2027-03-16");
    expect(await causali()).toEqual(aprile);
  });

  test("ultimo mese, affitto fino al 3 aprile: aprile non è dovuto, e non c'è una causale; se manca una parte di marzo è di marzo", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(DOVUTO);
    await apri(MARZO);
    await cambia("locazione", "al = '2027-04-03'", `id = '${locazioneN(1)}'`);
    TEMPO("2027-04-02");
    expect(await causali()).toEqual([["Causale", `Affitto marzo 2027, ${DOVE}`]]);
    await aMarta(DOVUTO, "2027-04-02T08:00:00Z", MARZO);
    expect(await causali()).toEqual([]);
  });

  test("il primo del mese, prima che la notte lo scriva, la causale è già del mese in corso", async () => {
    await prepara("bonifico-proprietario");
    await aMarta(DOVUTO);
    TEMPO("2027-03-01");
    expect(await causali()).toEqual([["Causale", `Affitto marzo 2027, ${DOVE}`]]);
  });
});
