import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { UNA_FOTO, UNA_PAGINA_WEB, unPdf, unPdfGonfio } from "../prova/pdf-finti";
import { contoInventato, ibanInventato } from "../prova/iban-inventati";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_IN_CORSO, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { RicevutoInPagina } from "../src/clienti/arrivo";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import { eAncoraQuello } from "../src/clienti/dati-del-bonifico";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { leCaseDelCliente, leCaseInSql } from "../src/guardiano/case-del-cliente.server";
import { contabilePerEE, oggiARoma } from "../src/guardiano/guardiano.server";
import { leAperte, lElencoDelCliente, lElencoInSql } from "../src/guardiano/ricevute-del-cliente.server";
import { registraLArrivo } from "../src/lavoro/arrivo.server";
import { schedaDellaCasa } from "../src/lavoro/case.server";
import { laCoda } from "../src/lavoro/coda.server";
import { aggiungiIlMese } from "../src/lavoro/mese-da-prima.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { contabiliInArrivo, databaseVuoto } from "./aiuto";
import { arrivaIn, cambiaDovePaga, casaN, creaCasa, GLICINI, incassaIn, locazioneN, personaN } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// La contabile di Luca (pezzo 7, sessione 7h; docs/storie-di-prova.md, «Pezzo 7», storie 1 e 2; PRODUCT.md §10.3 e §10.7): chi la manda, chi
// la apre, chi la conferma, e che non è mai un incasso. Tutto dalle pagine vere: si guarda ciò che arriva al browser e si manda ciò che la
// pagina manderebbe. Via dei Tigli 14, di Marta e Paolo, con Luca e Anna: 1.275,00 € entro il 5. Solo dati e file inventati.

const [MARTA, PAOLO, LUCA, ANNA, GIORGIO, MARCO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it", "luca.benassi@esempio.it", "anna.galli@esempio.it", "giorgio.valli@esempio.it", "marco.rinaldi@esempio.it"] as const;
const [MARZO, APRILE, MAGGIO] = ["2027-03-01", "2027-04-01", "2027-05-01"] as const;
const [ID_MARTA, ID_LUCA, ID_ANNA] = [idDi("proprietario"), idDi("inquilino"), idDi("coinquilino")];
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const NON_ESISTE = "00000000-0000-4000-8000-00000000ffff";
type LaPagina = { scelte: { valore: string; aId: string; a: string; mesi: string[]; cifra: string | null; nome: string; bastano: number[] }[]; inviata: { titolo: string; testo: string; poi: string; vedi: string } | null; modulo: string };
type Dati = LeCaseInPagina & { casa: CasaInPagina | null } & LaPagina & { esito?: string; perche?: string; rifiuto?: string; chiesti?: string[]; headers?: Headers };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const il = (giorno: string, ora = "10:12") => vi.setSystemTime(new Date(`${giorno}T${ora}:00${giorno < "2027-03-28" ? "+01:00" : "+02:00"}`));
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
// Si entra una volta per prova: due invii nello stesso istante partono dallo stesso telefono, o da due già aperti.
const telefoni = new Map<string, ReturnType<typeof dispositivo>>();
const telefono = (email: string) => telefoni.get(email) ?? telefoni.set(email, dispositivo(email)).get(email) ?? dispositivo(email);
const apre = async (email: string, indirizzo: string) => (await telefono(email))(indirizzo);
const laCasa = async (email: string, casaId: string = ID_TIGLI) => {
  const { casa } = (await apre(email, `/casa/${casaId}`)).dati;
  if (!casa) throw new Error("manca la casa");
  return casa;
};
const aPezzi = (file: Buffer, { pezzo = 64 * 1024, rotto = false } = {}) =>
  new ReadableStream<Uint8Array>({
    start(strada) {
      for (let da = 0; da < file.length; da += pezzo) strada.enqueue(new Uint8Array(file.subarray(da, da + pezzo)));
      if (rotto) strada.error(new Error("rete caduta"));
      else strada.close();
    },
  });
let quante = 0;
// Ogni file è diverso, come quelli veri.
const unFile = () => unPdf({ testo: `Bonifico di prova ${String((quante += 1))}` });
type Invio = { file?: Buffer; mesi?: string[]; a?: string; modulo?: string; per?: string; sostituisce?: string; casaId?: string; peso?: number | null; rotto?: boolean; origine?: string; flusso?: ReadableStream<Uint8Array> };
const manda = async (email: string, { file = unFile(), mesi = [MARZO], a = ID_MARTA, modulo = randomUUID(), per = "", sostituisce, casaId = ID_TIGLI, peso = file.length, rotto = false, origine, flusso }: Invio = {}) => {
  const q = new URLSearchParams({ modulo, per, a, mesi: mesi.join(","), ...(sostituisce && { sostituisce }) });
  const { stato, dati, testo, cache } = await (await telefono(email))(`/casa/${casaId}/contabile/file?${q.toString()}`, { file: flusso ?? aPezzi(file, { rotto }), peso, ...(origine && { origine }) });
  return { stato, testo, cache, id: modulo, esito: dati.esito, perche: dati.perche, rifiuto: dati.rifiuto };
};
const MANDATA = { stato: 200, esito: "registrato" };
const scelte = async (email: string, casaId: string = ID_TIGLI) => (await apre(email, `/casa/${casaId}/contabile?modulo=${randomUUID()}`)).dati.scelte.map((s) => s.mesi);
// Ciò che il guardiano dà alle pagine, prima che le pagine scelgano che cosa scrivere.
const dalGuardiano = async (personaId: string, casaId: string = ID_TIGLI) => {
  const oggi = oggiARoma(new Date());
  const { rows } = await prova.db.execute<{ lette: Parameters<typeof leCaseDelCliente>[0] }>(sql`select ${leCaseInSql(oggi)} as lette from persona where id = ${personaId}`);
  const casa = rows[0] && leCaseDelCliente(rows[0].lette, personaId, oggi).case.find((c) => c.casaId === casaId);
  if (!casa) throw new Error("manca la casa");
  return casa;
};
const arriviDalGuardiano = async (personaId: string) => {
  const oggi = oggiARoma(new Date());
  const { rows } = await prova.db.execute<{ lette: Parameters<typeof lElencoDelCliente>[0] }>(sql`select ${lElencoInSql(oggi)} as lette from persona where id = ${personaId}`);
  const [riga] = rows;
  if (!riga) throw new Error("manca la persona");
  return (await leAperte(prova.db, lElencoDelCliente(riga.lette, personaId, oggi).voci, riga.lette.rapporti, personaId, oggi)).arrivi;
};
const apreIlFile = async (email: string, id: string) => (await apre(email, `/contabili/${id}/contabile.pdf`)).stato;
const chiLaApre = async (id: string, chi: readonly string[] = [MARTA, PAOLO, LUCA, ANNA, MARCO, GIORGIO]) => {
  const esiti: string[] = [];
  for (const email of chi) if ((await apreIlFile(email, id)) === 200) esiti.push(email);
  return esiti;
};
const daPremere = async (email: string, casaId: string = ID_TIGLI) => {
  const [r] = (await laCasa(email, casaId)).ricevuti;
  if (!r) throw new Error("manca «Ricevuto»");
  return r;
};
type Tocco = { importo?: string; visti?: string[]; contabili?: string[]; casaId?: string };
const preme = async (email: string, r: RicevutoInPagina, { importo, visti = [], contabili = [], casaId = ID_TIGLI }: Tocco = {}) => {
  const { stato, dati } = await (await telefono(email))(`/casa/${casaId}`, {
    invia: { intento: "arrivato", affitto: r.affitto, per: r.per, mese: r.mese, incarico: r.incarico, modulo: r.modulo, visti: visti.join(","), contabili: contabili.join(","), ...(importo !== undefined && { importo }) },
  });
  return { stato, esito: dati.esito, perche: dati.perche, chiesti: dati.chiesti };
};
const eGiaConfermato = async (email: string, contabile: string, visti: string[], { per = "", casaId = ID_TIGLI }: { per?: string; casaId?: string } = {}) => {
  const { stato, dati } = await (await telefono(email))(`/casa/${casaId}`, { invia: { intento: "gia-confermato", affitto: ID_LOCAZIONE_IN_CORSO, per, contabile, visti: visti.join(",") } });
  return { stato, esito: dati.esito, perche: dati.perche };
};
const daSara = (mese: string, visto: number, importo?: string, visti: string[] = []) => daSaraPer([[mese, visto]], importo, visti);
const daSaraPer = (mesi: [mese: string, visto: number][], importo?: string, visti: string[] = []) =>
  registraLArrivo(prova.db, { operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } }, { locazioneId: ID_LOCAZIONE_IN_CORSO, aChiId: ID_MARTA, modulo: randomUUID() }, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), visti, incarico: "1", ...(importo !== undefined && { importo }) }, new Date());
const soldi = async () => (await righe<{ arrivi: number; totale: number }>("select count(*)::int as arrivi, coalesce(sum(importo), 0)::int as totale from arrivo"))[0];
const risposte = async () => righe<{ id: string; risposta: string }>("select contabile_id as id, risposta from risposta_alla_contabile order by il, contabile_id");
const salvate = async () => (await righe<{ n: number }>("select count(*)::int as n from contabile_di_chi_abita"))[0]?.n;
const { inSospeso, via } = contabiliInArrivo();
const DOVE_SI_PAGA_A_CHI_POSSIEDE = `update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null`;
const conAccount = (personaId: string, email: string) => righe("insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', $1, $2, true, now())", [personaId, email]);
const DELL_ACCESSO = new Set<string>(["codice", "avviso-accesso"]);
const avvisi = () => messaggiFinti().filter((m) => m.tipo === "contabile-da-confermare");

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
beforeEach(async () => {
  await aMano(`truncate risposta_alla_contabile, mese_della_contabile, contabile_di_chi_abita, arrivo, incasso, parte_dell_incasso, canone_del_mese, ricevuta, serie_delle_ricevute cascade;
    delete from incarico where versione > 1; delete from firma_dell_incarico where incarico_id::text like '%dddd%'; delete from incarico where casa_id::text like '%aaaa%';
    delete from account where persona_id::text like '%cccc%'; delete from casa where via = 'Via del Pratello'; delete from proprieta where casa_id::text like '%aaaa%'; delete from inquilino where locazione_id::text like '%bbbb%';
    delete from locazione where id::text like '%bbbb%'; delete from rappresentante where societa_id = '${GLICINI}'; delete from societa where id = '${GLICINI}';
    update casa set attiva_dal = '${MARZO}' where id = '${ID_TIGLI}'; update proprieta set al = null where casa_id = '${ID_TIGLI}'; update inquilino set al = null where locazione_id = '${ID_LOCAZIONE_IN_CORSO}'; update inquilino set dal = '2025-09-01' where persona_id = '${ID_ANNA}'; update account set fermato_il = null`);
  il(MARZO);
  await notte(MARZO);
  svuotaMessaggiFinti();
  telefoni.clear();
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
  via();
});

describe("storia 1: Luca manda la contabile, la cambia, e Marta conferma", () => {
  test("le cifre che bastano perché la pagina non chieda se il file è quello giusto: dei mesi scelti, e solo a chi la manda (sessione 7l)", async () => {
    il("2027-03-03");
    const bastano = async (altro = "") => (await apre(LUCA, `/casa/${ID_TIGLI}/contabile?modulo=${randomUUID()}${altro}`)).dati.scelte.map((s) => s.bastano);
    // In tutto; e di ogni mese il totale, il canone e gli oneri.
    expect(await bastano()).toEqual([[127_500, 118_000, 9_500], [255_000, 127_500, 118_000, 9_500]]);
    // Ne arriva una parte: basta anche ciò che manca.
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 60_000]], il: "2027-03-02T08:42:00Z" });
    expect(await bastano()).toEqual([[67_500, 127_500, 118_000, 9_500], [195_000, 67_500, 127_500, 118_000, 9_500]]);
    const { id } = await manda(LUCA);
    expect(await bastano()).toEqual([[127_500, 118_000, 9_500]]);
    expect(await bastano(`&sostituisce=${id}`)).toEqual([[67_500, 127_500, 118_000, 9_500]]);
    for (const chi of [ID_MARTA, idDi("coproprietario")]) expect((await dalGuardiano(chi)).cheBastano).toEqual([]);
    // Alle pagine non arrivano altre cifre: né di un mese già pagato, né di uno di prima che chi guarda ci abitasse.
    il("2027-04-02");
    await notte(APRILE);
    const quali = async (chi: string) => (await dalGuardiano(chi)).cheBastano.map((m) => m.mese);
    await aMano(`update inquilino set dal = '${APRILE}' where persona_id = '${ID_ANNA}'`);
    expect([await quali(ID_LUCA), await quali(ID_ANNA)]).toEqual([[MARZO, APRILE, MAGGIO], [APRILE, MAGGIO]]);
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 67_500], [APRILE, 127_500]], il: "2027-04-01T08:42:00Z" });
    expect(await quali(ID_LUCA)).toEqual([MAGGIO]);
  });

  test("senza oneri lo zero non basta, e dove si paga in agenzia non arriva nessuna cifra (sessione 7l)", async () => {
    il("2027-03-03");
    for (const [n, dovePaga] of [[43, "bonifico-proprietario"], [44, "agenzia"]] as const) await creaCasa(prova.pool, n, { inquilino: n, dal: MARZO, attivaDal: MARZO, dovePaga, canone: 127_500, oneri: 0 });
    await notte(MARZO);
    // «Commissioni 0,00 EUR» c'è su ogni bolletta.
    const cifre = async (n: number) => (await dalGuardiano(personaN(n), casaN(n))).cheBastano.map((m) => m.cifre);
    expect([await cifre(43), await cifre(44)]).toEqual([[[127_500], [127_500]], []]);
  });

  test("la manda: è una prova e non un incasso, a Marta arriva un messaggio senza cifre, e ognuno legge solo ciò che gli spetta", async () => {
    il("2027-03-03");
    // Prima, niente dice che manca: è un invito, non un compito.
    const prima = await laCasa(LUCA);
    expect(prima.contabili).toMatchObject({ daConfermare: [], risposte: [], degliAltri: [], carica: { testo: "Carica la contabile", perche: "Se vuoi, manda la contabile a Marta Ferri: aiuta a riconoscere il bonifico.", insieme: true } });
    const { scelte, modulo } = (await apre(LUCA, `/casa/${ID_TIGLI}/contabile?modulo=${randomUUID()}`)).dati;
    expect(scelte).toMatchObject([{ aId: ID_MARTA, a: "Marta Ferri", mesi: [MARZO], cifra: "1.275,00 €" }, { mesi: [MARZO, APRILE], nome: "marzo e aprile", cifra: "2.550,00 €" }]);
    const c = await manda(LUCA, { modulo });
    expect(c).toMatchObject(MANDATA);
    expect(await soldi()).toEqual({ arrivi: 0, totale: 0 });
    expect(await righe("select count(*)::int as n from parte_dell_incasso")).toEqual([{ n: 0 }]);

    // Solo a Marta, senza cifre e senza dire che cosa c'è nel file.
    expect(avvisi().map((m) => m.a)).toEqual([MARTA]);
    expect(avvisi()[0]?.testo).not.toMatch(/\d+,\d\d|€|IBAN|IT\d\d|\.pdf/i);

    const luca = await laCasa(LUCA);
    expect(luca).toMatchObject({ titolo: "Marzo: contabile inviata a Marta Ferri", calma: null, totale: null, dove: null, giaPagato: null, contabili: { carica: { perche: null, insieme: false }, degliAltri: [], daConfermare: [{ id: c.id, quando: "inviata il 3 marzo", vedi: `/contabili/${c.id}/contabile.pdf` }] } });
    expect(luca.contabili.daConfermare[0]?.poi).toBe("Il canone risulta pagato quando Marta Ferri vede i 1.275,00 € sul conto e lo conferma. Finché non conferma non devi fare nulla, e non ti arriva nessun sollecito.");
    const marta = await laCasa(MARTA);
    expect(marta).toMatchObject({ titolo: "Marzo: Luca Benassi ti ha mandato la contabile", ricevuti: [{ daFare: true, titolo: "Vedi 1.275,00 € sul tuo conto?", contabili: [{ id: c.id, di: "Luca Benassi", inviata: "il 3 marzo", vedi: `/contabili/${c.id}/contabile.pdf` }], primaChiede: false }] });
    // Anna e Paolo sanno che c'è, e basta: né il numero, né il giorno, né un collegamento.
    for (const chi of [ANNA, PAOLO]) {
      const { testo, dati } = await apre(chi, `/casa/${ID_TIGLI}`);
      expect(dati.casa?.contabili).toMatchObject({ daConfermare: [], risposte: [], degliAltri: ["Luca Benassi ha mandato la contabile di marzo. Lo conferma Marta Ferri, quando vede i soldi sul conto."] });
      expect(testo).not.toContain(c.id);
      expect(testo).not.toMatch(/inviata il 3 marzo|contabile\.pdf/);
      expect(dati.casa?.ricevuti).toEqual([]);
    }
    expect(await chiLaApre(c.id)).toEqual([MARTA, LUCA]);
    expect(await contabilePerEE(prova.db, sara, c.id)).toMatchObject({ mesi: [MARZO] });
    // Per Sara non nasce niente da fare.
    expect(JSON.stringify(await laCoda(prova.db, sara, "2027-03-03"))).not.toContain(ID_TIGLI);
  });

  test("la cambia: Marta apre solo la nuova, quella di prima solo Luca e Sara, e nessun altro messaggio", async () => {
    il("2027-03-03");
    const prima = await manda(LUCA);
    const nuova = await manda(LUCA, { sostituisce: prima.id });
    expect(nuova).toMatchObject(MANDATA);
    expect(await chiLaApre(prima.id)).toEqual([LUCA]);
    expect(await chiLaApre(nuova.id)).toEqual([MARTA, LUCA]);
    expect(await contabilePerEE(prova.db, sara, prima.id)).not.toBeNull();
    const terza = await manda(LUCA, { sostituisce: nuova.id });
    expect(terza).toMatchObject(MANDATA);
    expect(avvisi()).toHaveLength(1);
    expect((await laCasa(LUCA)).contabili.daConfermare).toMatchObject([{ id: terza.id, prima: `/contabili/${nuova.id}/contabile.pdf` }]);
    const { testo } = await apre(MARTA, `/casa/${ID_TIGLI}`);
    expect(testo).toContain(terza.id);
    for (const c of [prima, nuova]) expect(testo).not.toContain(c.id);
    // Una già cambiata non si cambia più, e di un altro nemmeno: Anna trova la risposta di una che non c'è.
    expect(await manda(LUCA, { sostituisce: prima.id })).toMatchObject({ stato: 409, perche: expect.stringContaining("c'è già") as string });
    expect(await manda(ANNA, { sostituisce: terza.id })).toMatchObject({ stato: 404 });
    expect(await manda(ANNA, { sostituisce: NON_ESISTE })).toMatchObject({ stato: 404 });
    expect(await salvate()).toBe(3);
  });

  test("Marta preme «Ricevuto»: marzo è pagato, la contabile è chiusa, e dopo non si manda e non si cambia più", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    il("2027-03-05");
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject({ stato: 200, esito: "registrato" });
    expect(await risposte()).toEqual([{ id: c.id, risposta: "arrivato" }]);
    for (const chi of [MARTA, PAOLO, LUCA, ANNA]) expect(await laCasa(chi)).toMatchObject({ titolo: "Marzo è pagato", contabili: { daConfermare: [], degliAltri: [], risposte: [] } });
    // Restano leggibili a chi le apriva.
    expect(await chiLaApre(c.id)).toEqual([MARTA, LUCA]);
    svuotaMessaggiFinti();
    for (const invio of [{ sostituisce: c.id }, {}]) {
      const tardi = await manda(LUCA, invio);
      expect(tardi.stato).toBe(409);
      expect(tardi.perche).toBe("La contabile non è partita, e non serve più: per marzo Marta Ferri ha già confermato 1.275,00 € alle 10:12.");
    }
    expect(await salvate()).toBe(1);
    expect(messaggiFinti().filter((m) => !DELL_ACCESSO.has(m.tipo))).toEqual([]);
  });
});

// Mandata per marzo e aprile, e intanto marzo è pagato: per aprile serve ancora, e il file non passa ad aprile da solo (sessione 7m).
describe("per due mesi, e intanto uno è stato pagato", () => {
  test("si legge chi ha pagato marzo, e che per aprile si può ancora mandare", async () => {
    il("2027-03-05");
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject({ esito: "registrato" });
    expect(await manda(LUCA, { mesi: [MARZO, APRILE] })).toMatchObject({
      stato: 409,
      perche: "La contabile non è partita: per marzo Marta Ferri ha già confermato 1.275,00 € alle 10:12. Per aprile la puoi ancora mandare: scegli il canone e premi di nuovo.",
    });
    expect(await salvate()).toBe(0);
    // Solo per marzo, non serve più: aprile non l'aveva scelto.
    expect(await manda(LUCA, { mesi: [MARZO] })).toMatchObject({ stato: 409, perche: expect.stringMatching(/^La contabile non è partita, e non serve più: per marzo Marta Ferri ha già confermato 1\.275,00 € alle 10:12\.$/) as string });
  });

  test("la scelta dice i suoi mesi, e non a che posto sta: pagato marzo, quella di prima non diventa un'altra", async () => {
    il("2027-03-05");
    const valori = async () => (await apre(LUCA, `/casa/${ID_TIGLI}/contabile?modulo=${randomUUID()}`)).dati.scelte.map((s) => [s.valore, s.mesi] as const);
    const prima = new Map(await valori());
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject({ esito: "registrato" });
    for (const [valore, mesi] of await valori()) expect(prima.get(valore) ?? mesi).toEqual(mesi);
  });

  // Nella pagina di chi sostituisce il canone non si sceglie: dirgli «scegli il canone» non serve a niente.
  test("chi la sostituisce legge che non serve più, senza che gli si dica di scegliere il canone", async () => {
    il("2027-03-05");
    const prima = await manda(LUCA, { mesi: [MARZO, APRILE] });
    expect(prima.stato).toBe(200);
    il("2027-03-25");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "1.275,00" })).toMatchObject({ esito: "registrato" });
    // Ad aprile Marta dice che quella contabile è di quei soldi: per aprile non aspetta più niente, e Luca la può mandare, ma non da lì.
    await notte(APRILE);
    il("2027-04-02");
    const chiede = await daPremere(MARTA);
    expect(await eGiaConfermato(MARTA, prima.id, chiede.scritti.map((s) => s.id))).toMatchObject({ esito: "registrato" });
    // Lo stesso con il numero di quella, da un'altra scheda aperta da prima: lì la pagina dice già «Inviata», e da scegliere non c'è niente.
    for (const come of [{ sostituisce: prima.id }, { modulo: prima.id, file: unFile() }]) {
      const dopo = await manda(LUCA, { ...come, mesi: [MARZO, APRILE] });
      expect(dopo.stato).toBe(409);
      expect(dopo.perche).toMatch(/^La contabile non è partita, e non serve più: per marzo Marta Ferri ha già confermato/);
      expect(dopo.perche).not.toContain("scegli il canone");
    }
  });
});

describe("chi può mandarla", () => {
  test("solo chi abita la casa oggi: tutti gli altri trovano la risposta di una casa che non c'è, prima che il file si legga", async () => {
    il("2027-03-03");
    let letto = false;
    const maiLetto = () => new ReadableStream<Uint8Array>({ pull: () => void (letto = true) }, { highWaterMark: 0 });
    for (const chi of [MARTA, PAOLO, GIORGIO, MARCO]) {
      const { stato } = await (await telefono(chi))(`/casa/${ID_TIGLI}/contabile/file?modulo=${randomUUID()}&per=&a=${ID_MARTA}&mesi=${MARZO}`, { file: maiLetto(), peso: 100 });
      expect(stato, chi).toBe(404);
      expect((await apre(chi, `/casa/${ID_TIGLI}/contabile?modulo=${randomUUID()}`)).stato, chi).toBe(404);
    }
    expect(letto).toBe(false);
    // Un numero che non è un numero, un'altra società, un'altra casa.
    for (const invio of [{ mesi: [] }, { mesi: ["x"] }, { mesi: [MARZO, "2027-13-01"] }, { mesi: ["2027-03-02"] }, { modulo: "1 or 1=1" }, { a: "x" }, { per: GLICINI }, { per: "x" }, { casaId: NON_ESISTE }, { sostituisce: "1 or 1=1" }]) expect((await manda(LUCA, invio)).stato, JSON.stringify(invio)).toBe(404);
    expect((await apre(LUCA, `/casa/${ID_TIGLI}/contabile/file`)).stato).toBe(404);
    expect((await manda(LUCA, { origine: "https://altrove.example" })).stato).toBe(403);
    expect(await salvate()).toBe(0);
    expect(messaggiFinti().filter((m) => !DELL_ACCESSO.has(m.tipo))).toEqual([]);
  });

  test("a chi, e per quali mesi, li decide il server: un mese che non c'è, non di fila o già pagato, o un'altra persona, non si salva", async () => {
    il("2027-03-03");
    for (const invio of [{ mesi: [APRILE] }, { mesi: [MARZO, MAGGIO] }, { mesi: [MARZO, APRILE, MAGGIO] }, { mesi: ["2027-02-01"] }, { a: idDi("coproprietario") }, { a: NON_ESISTE }, { a: ID_LUCA }]) {
      const no = await manda(LUCA, invio);
      expect(no, JSON.stringify(invio)).toMatchObject({ stato: 409 });
      expect(no.perche).toMatch(/^La contabile non è partita/);
    }
    expect(await salvate()).toBe(0);
  });

  test("con più case, a chi la deve confermare è una cosa da fare già prima della scadenza, e solo a chi la conferma", async () => {
    await creaCasa(prova.pool, 3, { dal: APRILE, attivaDal: MARZO });
    il("2027-03-03");
    expect((await apre(MARTA, "/casa")).dati.daFare).toEqual([]);
    await manda(LUCA);
    il("2027-03-03", "11:00");
    expect((await apre(MARTA, "/casa")).dati).toMatchObject({ calma: null, daFare: [{ href: `/casa/${ID_TIGLI}`, titolo: "Contabile da confermare", testo: "1.275,00 €, inviata il 3 marzo da Luca Benassi." }] });
    await manda(ANNA);
    expect((await apre(MARTA, "/casa")).dati.daFare).toMatchObject([{ titolo: "2 contabili da confermare", testo: "1.275,00 €, da Luca Benassi e Anna Galli." }]);
  });

  test("una per persona e per mese: Luca e Anna mandano la loro, e Marta le vede tutte e due con il nome", async () => {
    il("2027-03-03");
    const luca = await manda(LUCA);
    il("2027-03-03", "11:00");
    const anna = await manda(ANNA);
    expect([luca.stato, anna.stato]).toEqual([200, 200]);
    expect(avvisi()).toHaveLength(2);
    expect((await manda(LUCA)).perche).toContain("c'è già");
    expect(await laCasa(MARTA)).toMatchObject({ titolo: "Marzo: 2 contabili da confermare", ricevuti: [{ contabili: [{ id: luca.id, di: "Luca Benassi" }, { id: anna.id, di: "Anna Galli" }] }] });
    expect(await chiLaApre(luca.id)).toEqual([MARTA, LUCA]);
    expect(await chiLaApre(anna.id)).toEqual([MARTA, ANNA]);
    // Metà ciascuno: «di meno» chiude solo quella di cui sono i soldi, poi «Ricevuto» chiude l'altra.
    il("2027-03-05");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "637,50", contabili: [anna.id] })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([{ id: anna.id, risposta: "di-meno" }]);
    il("2027-03-06");
    const r = await daPremere(MARTA);
    expect(r).toMatchObject({ titolo: "Vedi altri 637,50 € sul tuo conto?", contabili: [{ id: luca.id }], primaChiede: false, scritti: [{ confermati: true, giaDi: "Anna Galli" }] });
    expect(await preme(MARTA, r, { visti: r.scritti.map((s) => s.id) })).toMatchObject({ stato: 200 });
    expect(await soldi()).toEqual({ arrivi: 2, totale: 127_500 });
    expect((await risposte()).map((x) => x.risposta)).toEqual(["di-meno", "arrivato"]);
  });

  test("ogni casa ha solo le sue: chi abita un'altra casa, o la possiede, non sa niente di quella di Luca, e Marta non le confonde", async () => {
    // La 41 è di Marta come Via dei Tigli, e la abita Chiara; nella 42 abita Luca, che paga anche lì a Marta.
    await creaCasa(prova.pool, 41, { inquilino: 41, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await creaCasa(prova.pool, 42, { inquilino: 42, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await aMano(`insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(42)}', '${ID_LUCA}', '${ID_AGENZIA}', '${MARZO}')`);
    await conAccount(personaN(41), "chiara.monti@esempio.it");
    await notte(MARZO);
    il("2027-03-03");
    const c = await manda(LUCA);
    expect(c).toMatchObject(MANDATA);
    const VUOTE = { daConfermare: [], risposte: [], degliAltri: [] };
    const chiara = await apre("chiara.monti@esempio.it", `/casa/${casaN(41)}`);
    expect(chiara.dati.casa?.contabili).toMatchObject({ ...VUOTE, carica: { testo: "Carica la contabile" } });
    expect(chiara.testo).not.toMatch(/Luca|Benassi/);
    expect(chiara.testo).not.toContain(c.id);
    expect((await laCasa(LUCA, casaN(42))).contabili).toMatchObject({ ...VUOTE, carica: { testo: "Carica la contabile" } });
    for (const n of [41, 42]) expect(await laCasa(MARTA, casaN(n))).toMatchObject({ contabili: VUOTE, ricevuti: [{ contabili: [], dopo: [] }] });
    expect((await laCasa(MARTA)).ricevuti).toMatchObject([{ contabili: [{ id: c.id }] }]);
    // Per l'altra casa Luca ne manda una sua: sono due bonifici.
    expect(await manda(LUCA, { casaId: casaN(42) })).toMatchObject(MANDATA);
  });

  test("chi esce non ne manda più, ma ritrova le sue; chi riceve legge ancora quella che aspetta", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    await aMano(`update inquilino set al = '2027-03-10' where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and persona_id = '${ID_LUCA}'`);
    il("2027-03-11");
    expect((await manda(LUCA, { sostituisce: c.id })).stato).toBe(404);
    expect(await chiLaApre(c.id)).toEqual([MARTA, LUCA]);
    expect(await laCasa(MARTA)).toMatchObject({ ricevuti: [{ contabili: [{ id: c.id }] }] });
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject({ stato: 200 });
    // Pagato, e lui è uscito: chi riceve non ne ha più bisogno.
    expect(await chiLaApre(c.id)).toEqual([LUCA]);
  });
});

describe("chi la apre: chi riceveva quel mese, non chi riceve oggi", () => {
  test("se Marta vende, chi ha comprato e Paolo non la aprono; Marta nemmeno, e Luca legge che non aspetta più", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    await aMano(`update proprieta set al = '2027-03-10' where casa_id = '${ID_TIGLI}' and persona_id = '${ID_MARTA}';
      insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${ID_TIGLI}', '${idDi("proprietario di un'altra casa")}', '${ID_AGENZIA}', '2027-03-11')`);
    il("2027-03-12");
    expect(await chiLaApre(c.id)).toEqual([LUCA]);
    const luca = await laCasa(LUCA);
    expect(luca.contabili).toMatchObject({ daConfermare: [], risposte: [{ testo: expect.stringMatching(/non aspetta più la conferma di Marta Ferri.*chiama ƎE/) as string }] });
    expect((await apre(GIORGIO, `/casa/${ID_TIGLI}`)).testo).not.toContain(c.id);
    await aMano(`delete from proprieta where casa_id = '${ID_TIGLI}' and persona_id = '${idDi("proprietario di un'altra casa")}'`);
  });

  test("dal 10 marzo si paga in agenzia: quella di marzo la apre e la conferma ancora Marta, e per aprile non se ne mandano", async () => {
    const CHIARA = "chiara.tre@esempio.it";
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await conAccount(personaN(43), CHIARA);
    await notte(MARZO);
    il("2027-03-03");
    const c = await manda(CHIARA, { casaId: casaN(43) });
    await cambiaDovePaga(prova.pool, 43, "agenzia", "2027-03-10");
    il("2027-03-12");
    expect(await chiLaApre(c.id, [MARTA, CHIARA])).toEqual([MARTA, CHIARA]);
    expect(await laCasa(CHIARA, casaN(43))).toMatchObject({ titolo: "Marzo: contabile inviata a Marta Ferri", contabili: { daConfermare: [{ id: c.id }], carica: null } });
    expect((await manda(CHIARA, { casaId: casaN(43), mesi: [APRILE] })).stato).toBe(409);
    expect(await preme(MARTA, await daPremere(MARTA, casaN(43)), { casaId: casaN(43) })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([{ id: c.id, risposta: "arrivato" }]);
    // Pagata: resta di chi l'ha mandata e di chi riceveva quel mese.
    expect(await chiLaApre(c.id, [MARTA, CHIARA])).toEqual([MARTA, CHIARA]);
    expect((await laCasa(CHIARA, casaN(43))).contabili).toMatchObject({ daConfermare: [], carica: null });
  });

  test("agli altri il guardiano dice solo che c'è, e finché aspetta: mai il numero, il giorno o la risposta; e a chi possiede non propone di mandarla", async () => {
    il("2027-03-03");
    const prima = await manda(LUCA);
    await manda(LUCA, { sostituisce: prima.id });
    const soloCheCe = { siApre: null, locazioneId: ID_LOCAZIONE_IN_CORSO, di: "Luca Benassi", sua: false, a: "Marta Ferri", aLui: false, mesi: [MARZO], aspettano: [MARZO], aperti: [MARZO], sostituita: false, daSolo: true };
    for (const chi of [ID_ANNA, idDi("coproprietario")]) expect((await dalGuardiano(chi)).contabili).toEqual([soloCheCe]);
    for (const chi of [ID_MARTA, idDi("coproprietario")]) expect((await dalGuardiano(chi)).daMandare).toEqual([]);
    await daSara(MARZO, 127_500);
    for (const chi of [ID_ANNA, idDi("coproprietario")]) expect((await dalGuardiano(chi)).contabili).toEqual([]);
  });

  test("chi viene ad abitare ad aprile non legge niente di marzo: né la contabile, né i soldi, e non gli si propone", async () => {
    await aMano(`update inquilino set dal = '${APRILE}' where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and persona_id = '${ID_ANNA}'`);
    try {
      il("2027-03-03");
      await manda(LUCA, { mesi: [MARZO, APRILE] });
      il("2027-04-02");
      await notte(APRILE);
      telefoni.clear();
      expect((await dalGuardiano(ID_ANNA)).contabili).toMatchObject([{ siApre: null, mesi: [APRILE], aspettano: [APRILE], aperti: [APRILE] }]);
      expect(await scelte(ANNA)).toEqual([[APRILE], [APRILE, MAGGIO]]);
      // Nemmeno scrivendo marzo a mano nell'indirizzo, quando è già pagato (sotto): prima lo si prova da non pagato.
      const aMarzo = await manda(ANNA, { mesi: [MARZO] });
      expect(aMarzo.stato).toBe(409);
      // Un arrivo solo per marzo, e uno per il resto di marzo e per aprile.
      expect(await preme(MARTA, await daPremere(MARTA), { importo: "500" })).toMatchObject({ stato: 200 });
      il("2027-04-03");
      const r = await daPremere(MARTA);
      expect(await preme(MARTA, r, { visti: r.scritti.map((s) => s.id) })).toMatchObject({ stato: 200 });
      const { dati, testo } = await apre(ANNA, `/ricevute?casa=${ID_TIGLI}`);
      expect((dati as unknown as RicevuteInPagina).mesi.map((m) => m.nome)).toEqual(["Aprile"]);
      expect((dati as unknown as RicevuteInPagina).arrivati?.righe).toHaveLength(1);
      expect(testo).not.toMatch(/marzo 2027|per marzo|775,00|500,00/i);
      const mesi = async (chi: string) => (await arriviDalGuardiano(chi)).map((x) => x.mesi.map((m) => m.mese));
      expect(await mesi(ID_ANNA)).toEqual([[APRILE]]);
      expect(await manda(ANNA, { mesi: [MARZO] })).toMatchObject({ stato: 409, perche: aMarzo.perche });
      expect((await manda(LUCA, { mesi: [MARZO] })).perche).toMatch(/Marta Ferri/);
      expect(await mesi(ID_LUCA)).toEqual([[MARZO], [MARZO, APRILE]]);
    } finally {
      await aMano(`update inquilino q set dal = l.dal from locazione l where l.id = q.locazione_id and q.locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and q.persona_id = '${ID_ANNA}'`);
    }
  });

  test("chi viene ad abitare a metà marzo, con un affitto nuovo, non legge la contabile di chi c'era prima", async () => {
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: "2027-01-01", attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await conAccount(personaN(43), "chiara.tre@esempio.it");
    await notte(MARZO);
    il("2027-03-03");
    const c = await manda("chiara.tre@esempio.it", { casaId: casaN(43) });
    expect(c).toMatchObject(MANDATA);
    await aMano(`update locazione set al = '2027-03-14' where id = '${locazioneN(43)}'; update inquilino set al = '2027-03-14' where locazione_id = '${locazioneN(43)}';
      insert into persona (id, agenzia_id, nome, cognome) values ('${personaN(44)}', '${ID_AGENZIA}', 'Dario', 'Neri') on conflict do nothing;
      insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ('${locazioneN(44)}', '${casaN(43)}', '${ID_AGENZIA}', '2027-03-15', 85000, 6000, 5);
      insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(44)}', '${personaN(44)}', '${ID_AGENZIA}', '2027-03-15')`);
    await conAccount(personaN(44), "dario.neri@esempio.it");
    il("2027-03-16");
    expect((await dalGuardiano(personaN(44), casaN(43))).contabili).toEqual([]);
    expect((await dalGuardiano(ID_MARTA, casaN(43))).contabili).toHaveLength(1);
    expect(await apreIlFile("dario.neri@esempio.it", c.id)).toBe(404);
  });

  test("il file si apre finché c'è un rapporto con quella casa: non con un'altra casa, non per la società che si rappresenta, non dopo cinque anni", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    expect(await chiLaApre(c.id, [MARTA, LUCA])).toEqual([MARTA, LUCA]);
    // Marta vende alla società che rappresenta, e possiede ancora un'altra casa: la contabile era per lei, non per la società.
    await creaCasa(prova.pool, 43, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await creaCasa(prova.pool, 1, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", dellaSocieta: true });
    await aMano(`update proprieta set al = '2027-03-10' where casa_id = '${ID_TIGLI}' and persona_id = '${ID_MARTA}'`);
    il("2027-03-12");
    expect(await chiLaApre(c.id, [MARTA, LUCA])).toEqual([LUCA]);
    await aMano(`insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ('${ID_TIGLI}', '${GLICINI}', '${ID_AGENZIA}', '2027-03-11', 'societa')`);
    expect(await chiLaApre(c.id, [MARTA, LUCA])).toEqual([LUCA]);
    await aMano(`delete from proprieta where casa_id = '${ID_TIGLI}' and societa_id = '${GLICINI}'; update proprieta set al = null where casa_id = '${ID_TIGLI}'`);
    // La casa non è ancora attiva, o non lo è più: niente file.
    await aMano(`update casa set attiva_dal = '2027-06-01' where id = '${ID_TIGLI}'`);
    expect(await chiLaApre(c.id, [MARTA, LUCA])).toEqual([]);
    await aMano(`update casa set attiva_dal = '${MARZO}' where id = '${ID_TIGLI}'; update inquilino set al = '2027-03-31' where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and persona_id = '${ID_LUCA}'`);
    il("2032-03-30");
    telefoni.clear();
    expect(await chiLaApre(c.id, [LUCA])).toEqual([LUCA]);
    il("2032-04-02");
    expect(await chiLaApre(c.id, [LUCA])).toEqual([]);
  });

  test("una contabile di due mesi mandata a Paolo non fa confermare a Marta due mesi insieme", async () => {
    const CHIARA = "chiara.tre@esempio.it";
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(43)}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2020-01-01')`);
    await conAccount(personaN(43), CHIARA);
    await notte(MARZO);
    // Da Marta a Paolo a metà marzo, e di nuovo a Marta a metà aprile: tutti e due possono aver ricevuto marzo e aprile.
    await cambiaDovePaga(prova.pool, 43, "bonifico-proprietario", "2027-03-10", idDi("coproprietario"));
    il("2027-04-01");
    await notte(APRILE);
    await cambiaDovePaga(prova.pool, 43, "bonifico-proprietario", "2027-04-10", ID_MARTA);
    il("2027-04-12");
    expect(await manda(CHIARA, { casaId: casaN(43), a: idDi("coproprietario"), mesi: [MARZO, APRILE] })).toMatchObject(MANDATA);
    expect((await daPremere(PAOLO, casaN(43))).mese).toBe(`${MARZO}/91000,${APRILE}/91000`);
    expect(await daPremere(MARTA, casaN(43))).toMatchObject({ mese: `${MARZO}/91000`, contabili: [] });
  });

  test("una società: la apre e la conferma chi la rappresenta oggi, non chi la rappresentava quando è partita", async () => {
    await creaCasa(prova.pool, 1, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", dellaSocieta: true });
    await conAccount(personaN(1), "chiara.monti@esempio.it");
    await notte(MARZO);
    il("2027-03-03");
    const CHIARA = "chiara.monti@esempio.it";
    const c = await manda(CHIARA, { casaId: casaN(1), a: GLICINI });
    expect(c).toMatchObject(MANDATA);
    expect(avvisi().map((m) => m.a)).toEqual([MARTA]);
    expect(await chiLaApre(c.id, [MARTA, CHIARA, PAOLO, LUCA])).toEqual([MARTA, CHIARA]);
    await aMano(`update rappresentante set al = '2027-03-05' where societa_id = '${GLICINI}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${GLICINI}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2027-03-06', 'visura-camerale', '2027-03-06')`);
    il("2027-03-08");
    expect(await chiLaApre(c.id, [MARTA, CHIARA, PAOLO, LUCA])).toEqual([CHIARA, PAOLO]);
    const r = await daPremere(PAOLO, casaN(1));
    expect(r).toMatchObject({ titolo: "Vedi 910,00 € sul conto di Glicini Immobiliare S.r.l.?", contabili: [{ id: c.id }] });
    expect(await preme(PAOLO, r, { casaId: casaN(1) })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([{ id: c.id, risposta: "arrivato" }]);
  });

  test("una società che abita: la manda chi la rappresenta quel giorno, e la apre chi la rappresenta oggi", async () => {
    const idGiorgio = (await righe<{ id: string }>("select persona_id as id from account where email = $1", [GIORGIO]))[0]?.id ?? "";
    await creaCasa(prova.pool, 1, { dal: MARZO, attivaDal: MARZO, dellaSocieta: true });
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", proprietario: idGiorgio });
    await aMano(`update inquilino set persona_id = null, societa_id = '${GLICINI}' where locazione_id = '${locazioneN(43)}'`);
    await notte(MARZO);
    il("2027-03-03");
    const invio = { casaId: casaN(43), a: idGiorgio };
    // Per sé no: in quella casa abita la società.
    expect((await manda(MARTA, invio)).stato).toBe(404);
    const c = await manda(MARTA, { ...invio, per: GLICINI });
    expect(c).toMatchObject(MANDATA);
    expect(await chiLaApre(c.id)).toEqual([MARTA, GIORGIO]);
    expect(await righe("select caricata_da as chi, societa_id as per, persona_id as persona, rappresentante_id is not null as rappresenta from contabile_di_chi_abita")).toEqual([{ chi: ID_MARTA, per: GLICINI, persona: null, rappresenta: true }]);
    // Anche il database: senza dire chi la rappresenta, o con uno che non la rappresenta, non si salva.
    for (const [chi, rappresentante] of [[ID_MARTA, "null"], [ID_LUCA, `(select id from rappresentante where societa_id = '${GLICINI}')`]] as const)
      await expect(
        prova.pool.query(`insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, societa_id, caricata_da, rappresentante_id, a_persona_id, contenuto, inviata_il)
          values ('${randomUUID()}', '${locazioneN(43)}', '${ID_AGENZIA}', '${GLICINI}', '${chi}', ${rappresentante}, '${idGiorgio}', '%PDF-', '2027-03-03T10:00:00Z')`),
      ).rejects.toMatchObject({ constraint: "contabile_di_chi_abita_del_rappresentante" });
    await aMano(`update rappresentante set al = '2027-03-05' where societa_id = '${GLICINI}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${GLICINI}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2027-03-06', 'visura-camerale', '2027-03-06')`);
    il("2027-03-08");
    expect(await chiLaApre(c.id)).toEqual([PAOLO, GIORGIO]);
    expect((await manda(MARTA, { ...invio, per: GLICINI, sostituisce: c.id })).stato).toBe(404);
  });

  test("il file: con il nome che gli dà Connetto, mai in cache e mai come una pagina; un numero che non c'è ha la stessa risposta di uno che non si può", async () => {
    il("2027-03-03");
    const file = unFile();
    const c = await manda(LUCA, { file });
    const aperta = await apre(MARTA, `/contabili/${c.id}/contabile.pdf`);
    expect(Buffer.from(aperta.testo, "latin1").equals(file)).toBe(true);
    expect(Object.fromEntries(aperta.dati.headers ?? [])).toMatchObject({ "content-type": "application/pdf", "cache-control": "no-store", "x-content-type-options": "nosniff", "cross-origin-resource-policy": "same-origin", "content-disposition": 'inline; filename="Contabile-2027-03.pdf"' });
    const [no, nessuna] = [await apre(PAOLO, `/contabili/${c.id}/contabile.pdf`), await apre(PAOLO, `/contabili/${NON_ESISTE}/contabile.pdf`)];
    expect(no).toEqual(nessuna);
    for (const id of ["1%20or%201=1", "%00", ID_TIGLI, ID_LOCAZIONE_IN_CORSO]) expect((await apre(MARTA, `/contabili/${id}/contabile.pdf`)).stato).toBe(404);
    // Un'altra agenzia.
    expect(await contabilePerEE(prova.db, { ...sara, agenziaId: ID_ALTRA_AGENZIA }, c.id)).toBeNull();
    // Il segno di riconoscimento è del file com'è arrivato (scelta J).
    expect(await righe("select impronta = encode(sha256(contenuto), 'hex') as sua, contenuto = $1 as intero from contabile_di_chi_abita", [file])).toEqual([{ sua: true, intero: true }]);
  });
});

describe("i file finti, rotti, enormi", () => {
  test("oltre 20 MB si smette di leggere: subito se il peso è dichiarato, appena passati se non lo è", async () => {
    il("2027-03-03");
    const MB = 1024 * 1024;
    const [inizio, zeri] = [unFile().subarray(0, 1024), new Uint8Array(MB)];
    for (const [peso, alMassimo] of [[21 * MB, 0], [null, 25], [1000, 25]] as const) {
      let letti = 0;
      const senzaFine = new ReadableStream<Uint8Array>({ pull: (strada) => { letti += 1; if (letti > 60) strada.close(); else strada.enqueue(letti === 1 ? new Uint8Array(inizio) : zeri); } }, { highWaterMark: 0 });
      const { stato, dati } = await (await telefono(LUCA))(`/casa/${ID_TIGLI}/contabile/file?${new URLSearchParams({ modulo: randomUUID(), per: "", a: ID_MARTA, mesi: MARZO }).toString()}`, { file: senzaFine, peso });
      expect([stato, dati.rifiuto], String(peso)).toEqual([422, expect.stringContaining("troppo grande")]);
      expect(letti, String(peso)).toBeLessThanOrEqual(alMassimo);
    }
    expect(await salvate()).toBe(0);
    expect(inSospeso()).toEqual([]);
  });

  test("una frase chiara, niente nel database, e niente lasciato in sospeso", async () => {
    il("2027-03-03");
    const intero = unPdf({ pagine: 3 });
    for (const [file, dice] of [
      [UNA_FOTO, /PDF/],
      [UNA_PAGINA_WEB, /non si apre|PDF/],
      [intero.subarray(0, 300), /non si apre/],
      // Scaricato a metà: le prime pagine ci sono, la fine no.
      [intero.subarray(0, Math.floor(intero.length * 0.7)), /non si apre/],
      [intero.subarray(0, intero.length - 8), /non si apre/],
      [unPdf({ pagine: 21 }), /20 pagine/],
      [unPdf({ protetto: true }), /non si apre/],
      [Buffer.alloc(0), /./],
      [unPdfGonfio(60), /./],
    ] as const) {
      const no = await manda(LUCA, { file });
      expect(no.stato, String(dice)).toBe(422);
      expect(no.rifiuto).toMatch(dice);
    }
    const grande = unPdf({ peso: 20 * 1024 * 1024 + 1 });
    // Il peso dichiarato, uno falso, e nessuno.
    for (const peso of [grande.length, 100, null]) expect(await manda(LUCA, { file: grande, peso })).toMatchObject({ stato: 422, rifiuto: expect.stringContaining("20 MB") as string });
    expect(await manda(LUCA, { file: intero, rotto: true })).toMatchObject({ stato: 503 });
    expect(await salvate()).toBe(0);
    expect(inSospeso()).toEqual([]);
    expect(avvisi()).toEqual([]);
    expect(await manda(LUCA)).toMatchObject(MANDATA);
  }, 60_000);

  test("dopo la fine certe banche lasciano spazi, a capo o zeri: il PDF è buono, quanti che siano; scaricato a metà no", async () => {
    il("2027-03-03");
    for (const [n, coda] of [Buffer.alloc(1100, " "), Buffer.alloc(5000), Buffer.from("\r\n\t\f".repeat(20_000)), Buffer.alloc(3 * 1024 * 1024)].entries()) {
      const file = Buffer.concat([unFile(), coda]);
      expect(await manda(LUCA, { file }), String(n)).toMatchObject(MANDATA);
      const [salvata] = await righe<{ peso: number }>("select octet_length(contenuto) as peso from contabile_di_chi_abita");
      expect(salvata?.peso, String(n)).toBe(file.length);
      await aMano("truncate contabile_di_chi_abita cascade");
    }
    const intero = unPdf({ pagine: 3 });
    for (const no of [Buffer.concat([intero.subarray(0, Math.floor(intero.length * 0.7)), Buffer.alloc(5000)]), Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(200_000)])])
      expect(await manda(LUCA, { file: no })).toMatchObject({ stato: 422, rifiuto: expect.stringMatching(/non si apre/) as string });
  });

  // Il telefono passa dal Wi-Fi alla rete del cellulare: per il server il collegamento è ancora aperto, e non arriva più niente.
  test("la rete cambia a metà invio: dopo 15 secondi di silenzio si smette di aspettare, la pagina lo sa e Luca può premere di nuovo", async () => {
    il("2027-03-03");
    const [file, modulo] = [unFile(), randomUUID()];
    await telefono(LUCA);
    const comEAndata = async () => (await (await telefono(LUCA))(`/casa/${ID_TIGLI}/contabile?modulo=${modulo}`, { metodo: "HEAD" })).stato;
    // I timer sono finti, i file e il database no: gli si lascia un po' di tempo vero.
    const conIlTempoVero = async (invio: ReturnType<typeof manda>, ms: number) => {
      const finito: number[] = [];
      void invio.then((r) => finito.push(r.stato));
      for (const da = performance.now(); finito.length === 0 && performance.now() - da < ms; ) await new Promise((poi) => setImmediate(poi));
      return finito[0];
    };
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    il("2027-03-03");
    try {
      let chiuso = false;
      const muto = manda(LUCA, { modulo, peso: file.length, flusso: new ReadableStream({ start: (strada) => { strada.enqueue(new Uint8Array(file.subarray(0, 300))); }, cancel: () => { chiuso = true; } }) });
      await vi.waitFor(() => { expect(inSospeso()).toHaveLength(1); });
      await vi.advanceTimersByTimeAsync(14_000);
      expect(await comEAndata()).toBe(503);
      await vi.advanceTimersByTimeAsync(1_500);
      expect(await conIlTempoVero(muto, 2000)).toBe(503);
      expect(chiuso).toBe(true);
      expect(await comEAndata()).toBe(200);
      expect(inSospeso()).toEqual([]);
      expect(await salvate()).toBe(0);
      expect(await manda(LUCA, { file, modulo })).toMatchObject(MANDATA);

      // Lenta non è muta: a ogni pezzo si ricomincia ad aspettare.
      const lento = unFile();
      let mandati = 0;
      const meta = Math.ceil(lento.length / 4);
      const piano = manda(ANNA, { peso: lento.length, flusso: new ReadableStream({
        async pull(strada) {
          if (mandati > 0) await new Promise((poi) => setTimeout(poi, 10_000));
          strada.enqueue(new Uint8Array(lento.subarray(mandati, mandati + meta)));
          mandati += meta;
          if (mandati >= lento.length) strada.close();
        },
      }) });
      let stato: number | undefined;
      for (let secondi = 0; stato === undefined && secondi < 60; secondi += 1) {
        // Prima che il primo pezzo arrivi il tempo sta fermo: intanto si legge il database.
        if (mandati > 0) await vi.advanceTimersByTimeAsync(1000);
        stato = await conIlTempoVero(piano, 50);
      }
      expect(stato).toBe(200);
    } finally {
      vi.useFakeTimers({ toFake: ["Date"] });
    }
  }, 20_000);

  test("nessuna risposta all'invio resta nel browser: il nome di chi ha confermato e la cifra sono di adesso", async () => {
    il("2027-03-03");
    const mandata = await manda(LUCA);
    for (const [r, stato] of [[mandata, 200], [await manda(LUCA), 409], [await manda(LUCA, { sostituisce: mandata.id, file: UNA_FOTO }), 422], [await manda(LUCA, { sostituisce: mandata.id, rotto: true }), 503]] as const) {
      expect([r.stato, r.cache]).toEqual([stato, "no-store"]);
    }
  });

  // Il file resta com'è arrivato: chi lo apre lo guarda come PDF, chiuso in sé e senza programmi (scelta dell'agente; ARCHITECTURE.md).
  test("un PDF con un programma o con un allegato dentro si salva com'è, e si apre senza poter fare niente", async () => {
    il("2027-03-03");
    const conDentro = Buffer.from(unPdf().toString("latin1").replace("<< /Type /Catalog", "<< /OpenAction << /S /JavaScript /JS (app.alert\\(1\\)) >> /Type /Catalog"), "latin1");
    const c = await manda(LUCA, { file: conDentro });
    expect(c).toMatchObject(MANDATA);
    const aperta = await apre(MARTA, `/contabili/${c.id}/contabile.pdf`);
    expect(aperta.testo).toBe(conDentro.toString("latin1"));
    expect(aperta.dati.headers?.get("content-security-policy")).toBe("script-src 'none'; frame-ancestors 'none'");
    expect(aperta.dati.headers?.get("x-content-type-options")).toBe("nosniff");
  });

  test("al massimo venti al giorno per persona: ogni file resta per sempre, e cambiarla cento volte riempirebbe il database", async () => {
    il("2027-03-03");
    const prima = await manda(LUCA);
    const altre = (quante: number) => aMano(`insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, caricata_da, a_persona_id, contenuto, inviata_il)
      select gen_random_uuid(), b.locazione_id, b.agenzia_id, b.persona_id, b.caricata_da, b.a_persona_id, '%PDF-finto', b.inviata_il from contabile_di_chi_abita b, generate_series(1, ${String(quante)}) where b.id = '${prima.id}';
      insert into mese_della_contabile (contabile_id, mese) select b.id, '2026-01-01' from contabile_di_chi_abita b where b.id <> '${prima.id}'`);
    await altre(18);
    const ventesima = await manda(LUCA, { sostituisce: prima.id });
    expect(ventesima).toMatchObject(MANDATA);
    const no = await manda(LUCA, { sostituisce: ventesima.id });
    expect(no).toMatchObject({ stato: 409, perche: "La contabile non è partita: oggi ne hai già mandate 20, e di più in un giorno non se ne possono mandare. Quelle già partite restano: riprova domani." });
    expect(await salvate()).toBe(20);
    // Lo stesso invio ripetuto dopo una rete caduta non è una in più, e il massimo è di ciascuno.
    expect(await manda(LUCA, { modulo: ventesima.id, sostituisce: prima.id })).not.toMatchObject({ perche: no.perche });
    expect(await manda(ANNA)).toMatchObject(MANDATA);
    il("2027-03-04");
    expect(await manda(LUCA, { sostituisce: ventesima.id })).toMatchObject(MANDATA);
  });
  test("lo stesso invio due volte ne salva uno; lo stesso numero con un altro file no", async () => {
    il("2027-03-03");
    const [file, modulo] = [unFile(), randomUUID()];
    const due = await Promise.all([manda(LUCA, { file, modulo }), manda(LUCA, { file, modulo })]);
    expect(due.map((d) => d.stato)).toEqual([200, 200]);
    expect(await manda(LUCA, { file, modulo })).toMatchObject(MANDATA);
    expect((await manda(LUCA, { modulo })).stato).toBe(409);
    expect((await manda(ANNA, { file, modulo })).stato).toBe(404);
    expect(await salvate()).toBe(1);
    expect(avvisi()).toHaveLength(1);
    expect((await apre(LUCA, `/casa/${ID_TIGLI}/contabile?modulo=${modulo}`)).dati.inviata).toMatchObject({ titolo: "Contabile di marzo", testo: "Contabile inviata a Marta Ferri." });
    expect((await apre(ANNA, `/casa/${ID_TIGLI}/contabile?modulo=${modulo}`)).dati.inviata).toBeNull();
  });
});

describe("storia 2: «di meno», poi la contabile, e gli stessi soldi mai due volte", () => {
  test("«È quello che ho già confermato» lo dice solo chi riceve quei soldi, finché la casa è sua, e solo di una che aspetta ancora", async () => {
    il("2027-03-03");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "500" })).toMatchObject({ stato: 200 });
    const prima = await manda(LUCA);
    const nuova = await manda(LUCA, { sostituisce: prima.id });
    const visti = (await daPremere(MARTA)).scritti.map((s) => s.id);
    // Scrivendo «per» un altro non si diventa quell'altro.
    for (const chi of [PAOLO, LUCA, ANNA, GIORGIO]) expect((await eGiaConfermato(chi, nuova.id, visti, { per: ID_MARTA })).stato, chi).toBe(404);
    expect(await eGiaConfermato(MARTA, prima.id, visti)).toMatchObject({ stato: 409, esito: "cambiato" });
    // Venduta questa casa, da un'altra che è ancora sua non ci arriva.
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await aMano(`update proprieta set al = '2027-03-10' where casa_id = '${ID_TIGLI}' and persona_id = '${ID_MARTA}'`);
    il("2027-03-12");
    expect((await eGiaConfermato(MARTA, nuova.id, visti, { casaId: casaN(43) })).stato).toBe(404);
    await aMano(`update proprieta set al = null where casa_id = '${ID_TIGLI}'`);
    expect(await risposte()).toEqual([]);
    // Ha già risposto «di meno»: la risposta non cambia.
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "100", visti, contabili: [nuova.id] })).toMatchObject({ stato: 200 });
    expect(await eGiaConfermato(MARTA, nuova.id, visti)).toMatchObject({ stato: 409, esito: "cambiato" });
    expect(await risposte()).toEqual([{ id: nuova.id, risposta: "di-meno" }]);
  });

  test("«È quello che ho già confermato» chiude la contabile e lascia da pagare quanto mancava; poi quella per il resto", async () => {
    il("2027-03-07");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "1.180,00" })).toMatchObject({ stato: 200 });
    il("2027-03-07", "20:30");
    const prima = await manda(LUCA);
    expect(prima).toMatchObject(MANDATA);
    const r = await daPremere(MARTA);
    expect(r).toMatchObject({ primaChiede: true, titolo: "Vedi altri 95,00 € sul tuo conto?", contabili: [{ id: prima.id }], scritti: [{ testo: "Hai già confermato 1.180,00 € per marzo, il 7 marzo.", confermati: true, giaDi: null }] });
    // Senza dire quali soldi, o con soldi che non sono suoi, non si chiude niente.
    expect((await eGiaConfermato(MARTA, prima.id, [])).stato).toBe(404);
    expect(await eGiaConfermato(MARTA, prima.id, [NON_ESISTE])).toMatchObject({ stato: 409, esito: "cambiato" });
    for (const chi of [PAOLO, LUCA, ANNA, GIORGIO]) expect((await eGiaConfermato(chi, prima.id, [r.scritti[0]?.id ?? ""])).stato, chi).toBe(404);
    expect(await risposte()).toEqual([]);
    svuotaMessaggiFinti();
    expect(await eGiaConfermato(MARTA, prima.id, r.scritti.map((s) => s.id))).toMatchObject({ stato: 200, esito: "registrato" });
    expect(await soldi()).toEqual({ arrivi: 1, totale: 118_000 });
    expect((await laCasa(MARTA)).registrati.find((x) => x.id === prima.id)?.testo).toBe("Contabile chiusa: sono i 1.180,00 € già confermati il 7 marzo, e non se ne sono aggiunti altri. Per marzo mancano ancora 95,00 €.");
    expect(messaggiFinti().filter((m) => !DELL_ACCESSO.has(m.tipo))).toEqual([]);
    // Due volte la stessa risposta è la stessa.
    expect(await eGiaConfermato(MARTA, prima.id, r.scritti.map((s) => s.id))).toMatchObject({ stato: 200 });
    // Marzo resta aperto di 95,00 €, e Luca lo legge con la risposta di Marta.
    const luca = await laCasa(LUCA);
    expect(luca).toMatchObject({ titolo: "Marzo: manca ancora una parte", contabili: { daConfermare: [], carica: { testo: "Carica la contabile" }, risposte: [{ testo: "La contabile di marzo, inviata il 7 marzo: Marta Ferri ha risposto che sono soldi già confermati." }] } });
    il("2027-03-08");
    const seconda = await manda(LUCA);
    expect(seconda).toMatchObject(MANDATA);
    expect(avvisi()).toHaveLength(1);
    const ora = await daPremere(MARTA);
    // I 1.180,00 € sono già di un'altra contabile: non si chiede per primo, ma lo si legge con «Ricevuto».
    expect(ora).toMatchObject({ primaChiede: false, contabili: [{ id: seconda.id }], scritti: [{ giaDi: "Luca Benassi" }] });
    expect(await preme(MARTA, ora)).toMatchObject({ stato: 409, esito: "altri-soldi" });
    expect(await preme(MARTA, ora, { visti: ora.scritti.map((s) => s.id) })).toMatchObject({ stato: 200 });
    expect(await soldi()).toEqual({ arrivi: 2, totale: 127_500 });
    expect((await risposte()).map((x) => x.risposta)).toEqual(["gia-confermato", "arrivato"]);
    // Tutte e due si leggono ancora.
    for (const c of [prima, seconda]) expect(await chiLaApre(c.id)).toEqual([MARTA, LUCA]);
  });

  // La stessa pagina aperta in due schede ha lo stesso numero: la seconda manda un altro file, quando quello della prima ha già avuto risposta.
  test("due schede, e in mezzo la risposta di Marta: la seconda legge che non è partita, e perché", async () => {
    il("2027-03-02");
    const file = unFile();
    const prima = await manda(LUCA, { file });
    expect(prima).toMatchObject(MANDATA);
    il("2027-03-04");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "500,00", contabili: [prima.id] })).toMatchObject({ stato: 200 });
    const seconda = await manda(LUCA, { modulo: prima.id });
    expect(seconda).toMatchObject({ stato: 409, perche: expect.stringContaining("Questa contabile non è partita: Marta Ferri ha già risposto") as string });
    // Lo stesso file mandato di nuovo, dopo una rete caduta, invece è già arrivato.
    expect(await manda(LUCA, { file, modulo: prima.id })).toMatchObject(MANDATA);
    expect(await risposte()).toEqual([{ id: prima.id, risposta: "di-meno" }]);
  });
  test("due schede, e in mezzo Marta vende senza rispondere: alla seconda non si dice che ha risposto", async () => {
    const CHIARA = "chiara.tre@esempio.it";
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(43)}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2020-01-01')`);
    await conAccount(personaN(43), CHIARA);
    await notte(MARZO);
    il("2027-03-03");
    const prima = await manda(CHIARA, { casaId: casaN(43) });
    expect(prima).toMatchObject(MANDATA);
    await cambiaDovePaga(prova.pool, 43, "bonifico-proprietario", "2027-03-10", idDi("coproprietario"));
    await aMano(`update proprieta set al = '2027-03-10' where casa_id = '${casaN(43)}' and persona_id = '${ID_MARTA}'`);
    il("2027-03-12");
    const seconda = await manda(CHIARA, { casaId: casaN(43), a: idDi("coproprietario"), modulo: prima.id });
    expect(seconda).toMatchObject({ stato: 409, perche: expect.stringContaining("è cambiato qualcosa per marzo") as string });
    expect(await salvate()).toBe(1);
  });

  test("cinque passi in fila: carica, cambia, «di meno», contabile per il resto, «Ricevuto»", async () => {
    il("2027-03-02");
    const a = await manda(LUCA);
    const b = await manda(LUCA, { sostituisce: a.id });
    il("2027-03-04");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "500,00", contabili: [b.id] })).toMatchObject({ stato: 200 });
    expect(await laCasa(LUCA)).toMatchObject({ titolo: "Marzo: manca ancora una parte", contabili: { daConfermare: [], risposte: [{ id: b.id, testo: "La contabile di marzo, inviata il 2 marzo: Marta Ferri ha confermato una parte dei soldi." }], carica: { insieme: true } } });
    // Una che ha già una risposta non si cambia.
    expect(await manda(LUCA, { sostituisce: b.id })).toMatchObject({ stato: 409, perche: expect.stringContaining("Marta Ferri ha già risposto") as string });
    il("2027-03-05");
    const c = await manda(LUCA);
    expect(c).toMatchObject(MANDATA);
    expect(avvisi()).toHaveLength(2);
    expect(await laCasa(LUCA)).toMatchObject({ contabili: { daConfermare: [{ id: c.id, poi: expect.stringContaining("i 775,00 €") as string }] } });
    const r = await daPremere(MARTA);
    expect(r).toMatchObject({ cifra: "775,00 €", primaChiede: false });
    expect(await preme(MARTA, r, { visti: r.scritti.map((s) => s.id) })).toMatchObject({ stato: 200 });
    for (const x of [a, b, c]) expect(await apreIlFile(LUCA, x.id)).toBe(200);
    expect(await chiLaApre(a.id)).toEqual([LUCA]);
    for (const x of [b, c]) expect(await chiLaApre(x.id)).toEqual([MARTA, LUCA]);
    expect(await soldi()).toEqual({ arrivi: 2, totale: 127_500 });
  });

  test("due contabili e uno solo dei bonifici arrivato: «di tutti e due, o non lo so» non ne chiude nessuna", async () => {
    il("2027-03-03");
    const luca = await manda(LUCA);
    il("2027-03-03", "11:00");
    const anna = await manda(ANNA);
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "100,00" })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([]);
    // Il resto è di Luca; e i 100,00 € erano di Anna: «è quello che ho già confermato», per lei.
    const r = await daPremere(MARTA);
    expect(r).toMatchObject({ primaChiede: true, contabili: [{ id: luca.id }, { id: anna.id }] });
    expect(await eGiaConfermato(MARTA, anna.id, r.scritti.map((s) => s.id))).toMatchObject({ stato: 200 });
    const dopo = await daPremere(MARTA);
    expect(dopo).toMatchObject({ primaChiede: false, contabili: [{ id: luca.id }], scritti: [{ giaDi: "Anna Galli" }] });
  });
});

describe("quanto manca resta in vista a chi ha mandato la contabile", () => {
  // «Mancano 275,00 €» letto da chi li ha già mandati: senza dirlo li manda due volte (sessione 7m).
  const RESTO_MANDATO = "Se hai già mandato anche il resto non devi fare altro.";
  const IL_RESTO = { titolo: "Marzo: manca ancora una parte", totale: "675,00 €" };
  const SENZA_FARE_NULLA = /non devi fare nulla|sollecito/;

  test.each([
    ["Marta ha un account", null, "Il canone risulta pagato quando Marta Ferri vede i 675,00 € sul conto e lo conferma."],
    ["Marta non entra in Connetto", "update account set fermato_il = now() where email = $1", "Lo conferma Marta Ferri tramite ƎE, quando vede i 675,00 € sul conto."],
  ])("ne arriva una parte dopo l'invio, scritta da ƎE: torna quanto manca, come lo leggono Anna e Paolo (%s)", async (_, prima, poi) => {
    if (prima) await prova.pool.query(prima, [MARTA]);
    il("2027-03-08");
    const c = await manda(LUCA);
    expect(await laCasa(LUCA)).toMatchObject({ totale: null, contabili: { daConfermare: [{ poi: expect.stringMatching(SENZA_FARE_NULLA) as string }] } });
    il("2027-03-08", "15:00");
    expect(await daSara(MARZO, 127_500, "600")).toMatchObject({ esito: "registrato" });
    const luca = await laCasa(LUCA);
    expect(luca).toMatchObject({ ...IL_RESTO, calma: "Erano da pagare entro il 5.", contabili: { daConfermare: [{ id: c.id }] } });
    expect(luca.dove).not.toBeNull();
    expect(luca.confermati).toHaveLength(1);
    // La contabile aspetta ancora, ma non dice che non c'è più niente da fare.
    expect(luca.contabili.daConfermare[0]?.poi).toBe(`${poi} Se dopo qualche giorno è ancora così, chiama ƎE.`);
    // Lo dice già il titolo, con la cifra in grande.
    expect(luca.contabili.daConfermare[0]?.mancano).toBeNull();
    expect(await laCasa(ANNA)).toMatchObject(IL_RESTO);
    // Se poi Luca ne manda un'altra, è quella del resto: è la contabile il fatto del mese. Ma può anche aver solo cambiato quella sbagliata, e
    // quanto manca resta scritto (sessione 7m).
    il("2027-03-09");
    expect(await manda(LUCA, { sostituisce: c.id })).toMatchObject(MANDATA);
    expect(await laCasa(LUCA)).toMatchObject({ totale: null, titolo: expect.stringMatching(/^Marzo: contabile inviata/) as string, contabili: { daConfermare: [{ mancano: "Mancano 675,00 € su 1.275,00 €.", poi: expect.stringContaining(RESTO_MANDATO) as string }] } });
  });

  test("per due mesi, uno pagato in parte: si legge di quale mese manca il resto; senza niente in parte la riga non c'è", async () => {
    il("2027-03-03");
    await manda(LUCA, { mesi: [MARZO, APRILE] });
    expect((await laCasa(LUCA)).contabili.daConfermare[0]).toMatchObject({ mancano: null, poi: expect.not.stringContaining(RESTO_MANDATO) as string });
    expect(await daSara(MARZO, 127_500, "600")).toMatchObject({ esito: "registrato" });
    expect((await laCasa(LUCA)).contabili.daConfermare[0]).toMatchObject({ mancano: "Di marzo mancano 675,00 € su 1.275,00 €.", poi: expect.stringContaining(RESTO_MANDATO) as string });
  });

  test("con due contabili e «di più di una, o non lo so», quanto manca torna a tutti e due", async () => {
    il("2027-03-03");
    await manda(LUCA);
    await manda(ANNA);
    il("2027-03-04");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "600" })).toMatchObject({ stato: 200 });
    for (const chi of [LUCA, ANNA]) expect(await laCasa(chi), chi).toMatchObject(IL_RESTO);
  });

  test("ne arriva una parte a ƎE, dopo l'invio: lo stesso", async () => {
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await conAccount(personaN(43), "chiara.monti@esempio.it");
    await notte(MARZO);
    il("2027-03-03");
    const casaId = casaN(43);
    expect(await manda("chiara.monti@esempio.it", { casaId })).toMatchObject(MANDATA);
    expect(await laCasa("chiara.monti@esempio.it", casaId)).toMatchObject({ totale: null });
    await cambiaDovePaga(prova.pool, 43, "agenzia", "2027-03-04");
    await incassaIn(prova.pool, 43, { giorno: "2027-03-04", parti: [[MARZO, 50_000]] });
    il("2027-03-04");
    expect(await laCasa("chiara.monti@esempio.it", casaId)).toMatchObject({ titolo: "Marzo: manca ancora una parte", totale: "410,00 €" });
  });

  test.each(["2027-03-05", "2027-03-06"])("la contabile del resto, dopo «di meno» del 5, mandata il %s: non torna «da pagare»", async (giorno) => {
    il("2027-03-03");
    const prima = await manda(LUCA);
    il("2027-03-05");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "600", contabili: [prima.id] })).toMatchObject({ stato: 200 });
    expect(await laCasa(LUCA)).toMatchObject(IL_RESTO);
    il(giorno, "18:00");
    expect(await manda(LUCA)).toMatchObject(MANDATA);
    const luca = await laCasa(LUCA);
    expect(luca).toMatchObject({ titolo: "Marzo: contabile inviata a Marta Ferri", totale: null, dove: null });
    expect(luca.contabili.daConfermare[0]?.poi).toContain("vede i 675,00 € sul conto");
    expect(luca.contabili.daConfermare[0]?.poi).not.toMatch(SENZA_FARE_NULLA);
  });

  test("i soldi di marzo arrivati dopo per un'altra casa non contano", async () => {
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO });
    await notte(MARZO);
    il("2027-03-03");
    expect(await manda(LUCA)).toMatchObject(MANDATA);
    await incassaIn(prova.pool, 43, { giorno: "2027-03-04", parti: [[MARZO, 50_000]] });
    il("2027-03-04", "18:00");
    expect(await laCasa(LUCA)).toMatchObject({ titolo: "Marzo: contabile inviata a Marta Ferri", totale: null });
  });

  // Conta l'ora, non il giorno: chi paga il resto lo stesso giorno non deve rileggerlo da pagare.
  test.each([
    ["confermata da Marta", async () => preme(MARTA, await daPremere(MARTA), { importo: "600" }), { stato: 200 }],
    ["scritta da ƎE", () => daSara(MARZO, 127_500, "600"), { esito: "registrato" }],
  ])("lo stesso giorno: una parte la mattina, %s, senza nessuna contabile; la sera la contabile è del resto", async (_, arriva, esito) => {
    il("2027-03-03", "09:00");
    expect(await arriva()).toMatchObject(esito);
    expect(await laCasa(LUCA)).toMatchObject(IL_RESTO);
    il("2027-03-03", "18:00");
    expect(await manda(LUCA)).toMatchObject(MANDATA);
    for (const giorno of ["2027-03-03", "2027-03-10"]) {
      il(giorno, "19:00");
      expect(await laCasa(LUCA), giorno).toMatchObject({ titolo: "Marzo: contabile inviata a Marta Ferri", totale: null, dove: null });
    }
  });

  test("la mattina in contanti a ƎE, la sera la contabile del resto a chi riceve adesso: lo stesso", async () => {
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "agenzia" });
    await conAccount(personaN(43), "chiara.monti@esempio.it");
    await notte(MARZO);
    il("2027-03-04", "09:00");
    await incassaIn(prova.pool, 43, { giorno: "2027-03-04", parti: [[MARZO, 50_000]] });
    await cambiaDovePaga(prova.pool, 43, "bonifico-proprietario", "2027-03-04");
    il("2027-03-04", "18:00");
    const casaId = casaN(43);
    expect(await manda("chiara.monti@esempio.it", { casaId })).toMatchObject(MANDATA);
    expect(await laCasa("chiara.monti@esempio.it", casaId)).toMatchObject({ titolo: expect.stringMatching(/^Marzo: contabile inviata/) as string, totale: null });
  });

  test("un bonifico solo chiude marzo e dà una parte ad aprile, dopo le due contabili di Luca: per aprile torna quanto manca", async () => {
    il("2027-03-28");
    expect(await manda(LUCA)).toMatchObject(MANDATA);
    await notte(APRILE);
    il("2027-04-02");
    const aprile = await manda(LUCA, { mesi: [APRILE] });
    il("2027-04-08");
    expect(await daSaraPer([[MARZO, 127_500], [APRILE, 127_500]], "1500")).toMatchObject({ esito: "registrato" });
    const RESTA = { titolo: "Aprile: manca ancora una parte", totale: "1.050,00 €" };
    expect(await laCasa(LUCA)).toMatchObject({ ...RESTA, contabili: { daConfermare: [{ id: aprile.id }] } });
    expect(await laCasa(ANNA)).toMatchObject(RESTA);
  });

  // La contabile dice due mesi, e i soldi arrivano per uno: dell'altro non si sa niente, e chi l'ha mandata deve rileggerlo come gli altri.
  test.each([
    ["una parte, e poi il resto", [["2027-04-06", 127_500, "600"], ["2027-04-07", 67_500, "675"]]],
    ["tutto in una volta", [["2027-04-06", 127_500, undefined]]],
  ] as const)("la contabile di due mesi, e i soldi solo sul più vecchio (%s): tornano quanto manca e dove pagare, come li legge Anna", async (_, arrivi) => {
    await notte(APRILE);
    il("2027-04-02");
    const c = await manda(LUCA, { mesi: [MARZO, APRILE] });
    expect(c).toMatchObject(MANDATA);
    expect(await laCasa(LUCA)).toMatchObject({ totale: null, contabili: { daConfermare: [{ poi: expect.stringMatching(SENZA_FARE_NULLA) as string }] } });
    // Aprile è ancora tutto da pagare.
    for (const [giorno, manca, importo] of arrivi) {
      il(giorno);
      expect(await daSara(MARZO, manca, importo, (await righe<{ id: string }>("select id from arrivo")).map((x) => x.id)), giorno).toMatchObject({ esito: "registrato" });
      const [luca, anna] = [await laCasa(LUCA), await laCasa(ANNA)];
      expect(luca, giorno).toMatchObject({ titolo: anna.titolo, totale: "1.275,00 €", contabili: { daConfermare: [{ id: c.id }] } });
      expect(luca.dove, giorno).not.toBeNull();
      expect(luca.contabili.daConfermare[0]?.poi, giorno).not.toMatch(SENZA_FARE_NULLA);
    }
  });

  test("lo stesso se la parte di marzo è arrivata a marzo, e la casa si legge ad aprile", async () => {
    il("2027-03-03");
    const c = await manda(LUCA, { mesi: [MARZO, APRILE] });
    expect(c).toMatchObject(MANDATA);
    il("2027-03-09");
    expect(await daSara(MARZO, 127_500, "600")).toMatchObject({ esito: "registrato" });
    await notte(APRILE);
    il("2027-04-01");
    const APRILE_DA_PAGARE = { totale: "1.275,00 €", dove: { titolo: "Dove pagare" }, contabili: { daConfermare: [{ id: c.id }] } };
    expect(await laCasa(LUCA)).toMatchObject(APRILE_DA_PAGARE);
    il("2027-04-02");
    expect(await daSara(MARZO, 67_500, undefined, (await righe<{ id: string }>("select id from arrivo")).map((x) => x.id))).toMatchObject({ esito: "registrato" });
    const luca = await laCasa(LUCA);
    expect(luca).toMatchObject(APRILE_DA_PAGARE);
    expect(luca.contabili.daConfermare[0]?.poi).not.toMatch(SENZA_FARE_NULLA);
  });

  test("mandata la contabile di marzo, la causale da copiare è quella di aprile; se di marzo manca ancora qualcosa, tutte e due (sessione 7m)", async () => {
    await contoInventato(prova.pool, ID_AGENZIA, { persona: ID_MARTA }, { iban: ibanInventato("MARTA 1"), intestatario: "Marta Ferri", giorno: MARZO, da: idDi("operatore") });
    try {
      const causali = async () => (await laCasa(LUCA)).dove?.conto?.voci.slice(2).map((v) => v.nome.replace("Causale per ", "") + ": " + v.copia.replace(/,.*/, ""));
      il("2027-03-03");
      await manda(LUCA);
      // Il primo del mese, prima della notte, il canone di aprile non c'è ancora: ma chi paga adesso paga quello.
      il("2027-04-01");
      expect(await causali()).toEqual(["Causale: Affitto aprile 2027"]);
      il("2027-04-02");
      await notte(APRILE);
      expect(await causali()).toEqual(["Causale: Affitto aprile 2027"]);
      await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 60_000]], il: "2027-04-02T08:00:00Z" });
      expect(await causali()).toEqual(["marzo: Affitto marzo 2027", "aprile: Affitto aprile 2027"]);
      // Copiata «Causale per aprile», e intanto marzo si chiude: si chiama «Causale» e basta, ma il testo è quello, e non si dice di ricopiarlo.
      const conto = (await laCasa(LUCA)).dove?.conto;
      const copiata = conto?.voci.at(-1)?.copia ?? "";
      if (!conto) throw new Error("manca il conto");
      expect(eAncoraQuello({ ...conto, voci: conto.voci.toSpliced(2, 1).map((v) => ({ ...v, nome: v.nome.replace(" per aprile", "") })) }, copiata)).toBe(true);
      expect(eAncoraQuello({ ...conto, voci: conto.voci.slice(0, 3) }, copiata)).toBe(false);
    } finally {
      await prova.pool.query("truncate conto_bancario cascade");
    }
  });

  test("la contabile del resto di marzo, letta ad aprile: marzo è fra i mesi di prima, e non si dice che non c'è niente da fare", async () => {
    il("2027-03-05");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "600" })).toMatchObject({ stato: 200 });
    il("2027-03-06");
    const c = await manda(LUCA);
    await notte(APRILE);
    il("2027-04-02");
    const { contabili } = await laCasa(LUCA);
    expect(contabili.daConfermare).toMatchObject([{ id: c.id }]);
    expect(contabili.daConfermare[0]?.poi).toContain("vede i 675,00 € sul conto");
    expect(contabili.daConfermare[0]?.poi).not.toMatch(SENZA_FARE_NULLA);
  });
});

describe("di chi sono i soldi arrivati di meno", () => {
  test("con più di un inquilino si chiede anche se la contabile è una sola; con uno solo no", async () => {
    il("2027-03-03");
    expect((await daPremere(MARTA)).seDiAltri).toBeNull();
    const luca = await manda(LUCA);
    expect(await daPremere(MARTA)).toMatchObject({ contabili: [{ id: luca.id }], seDiAltri: "Di un altro, o non lo so" });
    await manda(ANNA);
    expect((await daPremere(MARTA)).seDiAltri).toBe("Di più di una contabile, o non lo so");
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await conAccount(personaN(43), "chiara.monti@esempio.it");
    await notte(MARZO);
    await manda("chiara.monti@esempio.it", { casaId: casaN(43) });
    expect(await daPremere(MARTA, casaN(43))).toMatchObject({ contabili: [{}], seDiAltri: null });
  });

  test("era il bonifico di Anna: la contabile di Luca aspetta ancora, e nessuna pagina dice che quei soldi erano i suoi", async () => {
    il("2027-03-03");
    const luca = await manda(LUCA);
    il("2027-03-04");
    // «Di un altro, o non lo so»: la contabile non parte con la conferma.
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "637,50" })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([]);
    expect(await laCasa(LUCA)).toMatchObject({ titolo: "Marzo: manca ancora una parte", totale: "637,50 €", contabili: { daConfermare: [{ id: luca.id }], risposte: [] } });
    il("2027-03-05");
    const r = await daPremere(MARTA);
    expect(r).toMatchObject({ contabili: [{ id: luca.id }], scritti: [{ giaDi: null }] });
    expect(await preme(MARTA, r, { visti: r.scritti.map((s) => s.id) })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([{ id: luca.id, risposta: "arrivato" }]);
  });
});

describe("con un mese più vecchio ancora aperto", () => {
  test("la contabile di aprile Marta la legge e la apre già, ma la conferma dopo marzo", async () => {
    il("2027-03-03");
    const marzo = await manda(LUCA);
    il("2027-04-01");
    await notte(APRILE);
    il("2027-04-02");
    const aprile = await manda(LUCA, { mesi: [APRILE] });
    expect(aprile).toMatchObject(MANDATA);
    expect(await daPremere(MARTA)).toMatchObject({ contabili: [{ id: marzo.id }], altri: null, dopo: [{ quale: "La contabile di Luca Benassi per aprile", vedi: `/contabili/${aprile.id}/contabile.pdf` }] });
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject({ stato: 200 });
    expect(await daPremere(MARTA)).toMatchObject({ contabili: [{ id: aprile.id }], altri: null, dopo: [] });
  });
});

describe("i mesi che si propongono, e la pagina di una contabile di prima", () => {
  test("il primo del mese, prima che la notte scriva aprile, non si propone maggio: ci finirebbe la contabile di aprile", async () => {
    il("2027-04-01", "00:20");
    // Marzo è aperto e aprile non c'è ancora: solo marzo, e mai «marzo e maggio».
    expect(await scelte(LUCA)).toEqual([[MARZO]]);
    await daSara(MARZO, 127_500);
    expect((await laCasa(LUCA)).contabili.carica).toBeNull();
    expect(await scelte(LUCA)).toEqual([]);
    expect((await manda(LUCA, { mesi: [MAGGIO] })).stato).toBe(409);
    expect(await salvate()).toBe(0);
    await notte(APRILE);
    expect(await scelte(LUCA)).toEqual([[APRILE], [APRILE, MAGGIO]]);
    expect(await manda(LUCA, { mesi: [APRILE] })).toMatchObject(MANDATA);
    // Un affitto dal 15, entro il 5, comincia dal mese dopo: a marzo non manca niente, e aprile si può mandare.
    il("2027-03-16");
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: "2027-03-15", attivaDal: "2027-03-15", dovePaga: "bonifico-proprietario" });
    await conAccount(personaN(43), "dario.neri@esempio.it");
    await notte("2027-03-16");
    expect(await scelte("dario.neri@esempio.it", casaN(43))).toEqual([[APRILE]]);
  });

  test("marzo in Connetto non c'è, o lo segue ƎE: chi riceve la contabile di aprile la trova subito, e la conferma", async () => {
    // Casa attiva dal 10, si paga entro il 5: il primo mese è aprile. Nella seconda ƎE ha aggiunto marzo «da prima di Connetto», ancora aperto.
    for (const n of [43, 44]) {
      il("2027-03-12");
      telefoni.clear();
      await creaCasa(prova.pool, n, { inquilino: n, dal: "2027-01-01", attivaDal: "2027-03-10", dovePaga: "bonifico-proprietario" });
      const chi = `inquilino.${String(n)}@esempio.it`;
      await conAccount(personaN(n), chi);
      await notte("2027-03-12");
      if (n === 44) expect((await aggiungiIlMese(prova.db, sara, casaN(n), { mese: MARZO, canone: "850,00", oneri: "60,00" }, new Date())).esito).toBe("aggiunto");
      expect((await laCasa(MARTA, casaN(n))).ricevuti).toEqual([]);
      svuotaMessaggiFinti();
      // Un mese da prima di Connetto lo segue ƎE: non si propone.
      expect(await scelte(chi, casaN(n))).toEqual([[APRILE]]);
      const c = await manda(chi, { casaId: casaN(n), mesi: [APRILE] });
      expect(c).toMatchObject(MANDATA);
      expect(avvisi()).toHaveLength(1);
      expect((await apre(MARTA, "/casa")).testo).toContain("Contabile da confermare");
      const r = await daPremere(MARTA, casaN(n));
      expect(r).toMatchObject({ cifra: "910,00 €", contabili: [{ id: c.id, vedi: `/contabili/${c.id}/contabile.pdf` }] });
      expect(await preme(MARTA, r, { casaId: casaN(n), visti: r.scritti.map((s) => s.id) })).toMatchObject({ stato: 200, esito: "registrato" });
      expect((await risposte()).find((x) => x.id === c.id)?.risposta).toBe("arrivato");
      expect((await laCasa(MARTA, casaN(n))).ricevuti).toEqual([]);
    }
  });

  test("tornando alla pagina di quella sostituita si legge che c'è la nuova, non di chiamare ƎE", async () => {
    il("2027-03-03");
    const prima = await manda(LUCA);
    const nuova = await manda(LUCA, { sostituisce: prima.id });
    const inviata = async (id: string) => (await apre(LUCA, `/casa/${ID_TIGLI}/contabile?modulo=${id}`)).dati.inviata;
    expect(await inviata(prima.id)).toEqual({ titolo: "Contabile di marzo", testo: "Hai sostituito questa contabile con un'altra.", poi: "Vale quella nuova. Questa la apri solo tu, e ƎE.", vedi: `/contabili/${prima.id}/contabile.pdf` });
    expect((await inviata(nuova.id))?.testo).toBe("Contabile sostituita. Quella di prima la apri solo tu, e ƎE.");
    // Pagato marzo, di tutte e due si legge quello.
    await daSara(MARZO, 127_500);
    expect((await inviata(prima.id))?.poi).toBe("Il canone di marzo è già pagato.");
  });
});

describe("si chiude da sola", () => {
  test("vista l'anno dopo, una contabile dice anche l'anno in cui è partita", async () => {
    il("2027-03-03");
    await manda(LUCA);
    il("2028-01-05");
    // Dopo tanto tempo si entra di nuovo.
    telefoni.clear();
    expect((await laCasa(LUCA)).contabili.daConfermare[0]?.quando).toBe("per marzo 2027, inviata il 3 marzo 2027");
    expect((await daPremere(MARTA)).contabili).toMatchObject([{ inviata: "il 3 marzo 2027" }]);
  });

  test("Sara scrive un acconto: anche dicendo di che contabile è, chi risponde resta Marta; e un numero scritto male non rompe niente", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    expect((await preme(MARTA, await daPremere(MARTA), { importo: "500", contabili: ["1 or 1=1"] })).stato).toBe(404);
    const scritto = await registraLArrivo(
      prova.db,
      { operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } },
      { locazioneId: ID_LOCAZIONE_IN_CORSO, aChiId: ID_MARTA, modulo: randomUUID() },
      { mesi: [`${MARZO}/127500`], visti: [], incarico: "1", importo: "500,00", contabili: [c.id] },
    );
    expect(scritto.esito).toBe("registrato");
    expect(await risposte()).toEqual([]);
    expect((await laCasa(LUCA)).contabili.daConfermare).toMatchObject([{ id: c.id }]);
  });

  test("i soldi presi da ƎE non sono «quello che ho già confermato»: a Marta la domanda si fa solo sui suoi", async () => {
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "agenzia" });
    await conAccount(personaN(43), "chiara.tre@esempio.it");
    await notte(MARZO);
    await incassaIn(prova.pool, 43, { giorno: "2027-03-01", parti: [[MARZO, 50_000]] });
    await cambiaDovePaga(prova.pool, 43, "bonifico-proprietario", "2027-03-02");
    il("2027-03-03");
    const c = await manda("chiara.tre@esempio.it", { casaId: casaN(43) });
    const r = await daPremere(MARTA, casaN(43));
    expect(r).toMatchObject({ cifra: "410,00 €", primaChiede: false, contabili: [{ id: c.id }] });
    expect(r.scritti.filter((s) => s.confermati)).toEqual([]);
    expect(r.scritti).toHaveLength(1);
  });

  test("Sara scrive che il mese è pagato: la contabile smette di aspettare, senza che nessuno le risponda; un acconto no", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    il("2027-03-08");
    expect((await daSara(MARZO, 127_500, "500,00")).esito).toBe("registrato");
    expect(await laCasa(LUCA)).toMatchObject({ contabili: { daConfermare: [{ id: c.id }] } });
    const [acconto] = await righe<{ id: string }>("select id from arrivo");
    expect((await daSara(MARZO, 77_500, undefined, [acconto?.id ?? ""])).esito).toBe("registrato");
    for (const chi of [MARTA, PAOLO, LUCA, ANNA]) expect(await laCasa(chi)).toMatchObject({ titolo: "Marzo è pagato", contabili: { daConfermare: [], degliAltri: [], risposte: [] } });
    expect((await apre(MARTA, "/casa")).dati.daFare).toEqual([]);
  });

  test("marzo pagato in agenzia: cambiarla non serve più e lo dice; e «Ricevuto» per aprile non le risponde", async () => {
    il("2027-03-03");
    const marzo = await manda(LUCA);
    // Soldi che nessuna conferma ha legato alla contabile, come quelli presi in agenzia.
    await arrivaIn(prova.pool, 0, { locazione: ID_LOCAZIONE_IN_CORSO, parti: [[MARZO, 127_500]], il: "2027-03-04T08:42:00Z" });
    expect(await risposte()).toEqual([]);
    expect((await laCasa(LUCA)).contabili.daConfermare).toEqual([]);
    il("2027-03-05");
    expect(await manda(LUCA, { sostituisce: marzo.id })).toMatchObject({ stato: 409, perche: expect.stringMatching(/non serve più: per marzo .* 1\.275,00 €/) as string });
    expect(await salvate()).toBe(1);
    il("2027-04-01");
    await notte(APRILE);
    il("2027-04-02");
    const aprile = await manda(LUCA, { mesi: [APRILE] });
    expect(await preme(MARTA, await daPremere(MARTA))).toMatchObject({ stato: 200, esito: "registrato" });
    expect(await risposte()).toEqual([{ id: aprile.id, risposta: "arrivato" }]);
  });

  test("dal 10 marzo si paga sul conto di Paolo: i soldi arrivati a lui non rispondono alla contabile mandata a Marta", async () => {
    const CHIARA = "chiara.tre@esempio.it";
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(43)}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2020-01-01')`);
    await conAccount(personaN(43), CHIARA);
    await notte(MARZO);
    il("2027-03-03");
    const c = await manda(CHIARA, { casaId: casaN(43) });
    expect(c).toMatchObject(MANDATA);
    await cambiaDovePaga(prova.pool, 43, "bonifico-proprietario", "2027-03-10", idDi("coproprietario"));
    il("2027-03-12");
    const scritto = await registraLArrivo(
      prova.db,
      { operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } },
      { locazioneId: locazioneN(43), aChiId: idDi("coproprietario"), modulo: randomUUID() },
      { mesi: [`${MARZO}/91000`], visti: [], incarico: "2" },
    );
    expect(scritto.esito).toBe("registrato");
    expect(await risposte()).toEqual([]);
    expect((await laCasa(CHIARA, casaN(43))).contabili.daConfermare).toEqual([]);
    expect(await chiLaApre(c.id, [MARTA, PAOLO, CHIARA])).toEqual([MARTA, CHIARA]);
  });

  test("per due mesi: pagato uno, resta in attesa per l'altro; «Ricevuto» li conferma insieme, dal più vecchio", async () => {
    il("2027-03-03");
    const c = await manda(LUCA, { mesi: [MARZO, APRILE] });
    expect(c).toMatchObject(MANDATA);
    expect(avvisi()).toHaveLength(1);
    expect(await daPremere(MARTA)).toMatchObject({ cifra: "2.550,00 €", mese: `${MARZO}/127500,${APRILE}/127500`, delMese: "Marzo e aprile: in tutto 2.550,00 €. Ciò che è arrivato va prima a marzo, poi ad aprile." });
    expect((await daSara(MARZO, 127_500)).esito).toBe("registrato");
    const luca = await laCasa(LUCA);
    expect(luca).toMatchObject({ titolo: "Marzo è pagato", contabili: { daConfermare: [{ id: c.id, quando: "per aprile, inviata il 3 marzo" }] } });
    // Un'altra per aprile non si può: aspetta già questa. Cambiarla sì, per il solo aprile.
    expect((await manda(LUCA, { mesi: [APRILE] })).stato).toBe(409);
    const nuova = await manda(LUCA, { sostituisce: c.id });
    expect(nuova).toMatchObject(MANDATA);
    expect(await righe("select mese::text from mese_della_contabile where contabile_id = $1", [nuova.id])).toEqual([{ mese: APRILE }]);
    il("2027-04-02");
    await notte(APRILE);
    expect(await preme(MARTA, await daPremere(MARTA), { visti: (await daPremere(MARTA)).scritti.map((s) => s.id) })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([{ id: nuova.id, risposta: "arrivato" }]);
  });

  test("due mesi insieme: «Ricevuto» li paga tutti e due con un arrivo solo; «di meno» va prima a marzo", async () => {
    il("2027-03-03");
    const c = await manda(LUCA, { mesi: [MARZO, APRILE] });
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "1.500,00", contabili: [c.id] })).toMatchObject({ stato: 200 });
    expect(await risposte()).toEqual([{ id: c.id, risposta: "di-meno" }]);
    expect(await righe("select k.mese::text, p.importo from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id order by k.mese")).toEqual([{ mese: MARZO, importo: 127_500 }, { mese: APRILE, importo: 22_500 }]);
  });
});

describe("dove si ritrova dopo", () => {
  const ricevute = async (email: string, q = `casa=${ID_TIGLI}`) => {
    const { dati, testo } = await apre(email, `/ricevute?${q}`);
    return { ...(dati as unknown as RicevuteInPagina & { daEE: boolean }), testo };
  };
  const FIRMATA = "Se ti serve una ricevuta firmata, chiedila a Marta Ferri.";

  test("«Ricevute»: chi ha confermato, quanto e quando, con la contabile solo per chi la può aprire", async () => {
    il("2027-03-03");
    const prima = await manda(LUCA);
    il("2027-03-04");
    const c = await manda(LUCA, { sostituisce: prima.id });
    // Finché Marta non conferma non c'è niente: la contabile non è un pagamento.
    expect(await ricevute(LUCA, "")).toMatchObject({ mesi: [], ricevuta: null, arrivati: null, daEE: false });
    il("2027-03-05");
    await preme(MARTA, await daPremere(MARTA));
    il("2027-04-02");
    const luca = await ricevute(LUCA);
    expect(luca).toMatchObject({
      mesi: [{ nome: "Marzo", stato: "pagato", scelto: true }],
      ricevuta: null,
      arrivati: {
        mese: "Marzo 2027",
        titolo: "Soldi arrivati a Marta Ferri",
        righe: [{ testo: "Marta Ferri ha confermato 1.275,00 € il 5 marzo.", contabili: [{ href: `/contabili/${c.id}/contabile.pdf`, testo: "Vedi la tua contabile" }] }],
        ricevutaFirmata: FIRMATA,
        altre: [{ href: `/contabili/${prima.id}/contabile.pdf`, testo: "Vedi la tua contabile, inviata il 3 marzo e poi sostituita" }],
      },
      mese: { titolo: "Marzo in breve", fatti: [{ nome: "Da pagare entro", valore: "5 marzo 2027" }, { nome: "Canone e spese", valore: "1.275,00 €" }] },
    });
    expect((await ricevute(MARTA)).arrivati).toEqual({
      mese: "Marzo 2027",
      titolo: "Soldi arrivati a te",
      righe: [{ id: expect.any(String) as string, testo: "Hai confermato 1.275,00 € il 5 marzo.", contabili: [{ href: `/contabili/${c.id}/contabile.pdf`, testo: "Vedi la contabile di Luca Benassi" }] }],
      ricevutaFirmata: null,
      altre: [],
    });
    for (const [chi, firmata] of [[ANNA, FIRMATA], [PAOLO, null]] as const) {
      const { arrivati, testo } = await ricevute(chi);
      expect(arrivati).toMatchObject({ righe: [{ testo: "Marta Ferri ha confermato 1.275,00 € il 5 marzo.", contabili: [] }], ricevutaFirmata: firmata, altre: [] });
      for (const x of [prima, c]) expect(testo).not.toContain(x.id);
      expect(testo).not.toContain("contabile.pdf");
    }
    for (const chi of [MARCO, GIORGIO]) expect((await ricevute(chi)).testo).not.toMatch(/Marta Ferri ha confermato|contabile\.pdf/);
  });

  test("i soldi di una società, confermati da Marta che la rappresenta: sono arrivati alla società, non a lei", async () => {
    await creaCasa(prova.pool, 1, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", dellaSocieta: true });
    await notte(MARZO);
    il("2027-03-05");
    expect(await preme(MARTA, await daPremere(MARTA, casaN(1)), { casaId: casaN(1) })).toMatchObject({ stato: 200 });
    expect((await ricevute(MARTA, `casa=${casaN(1)}`)).arrivati).toMatchObject({ titolo: "Soldi arrivati a Glicini Immobiliare S.r.l.", righe: [{ testo: "Hai confermato 910,00 € il 5 marzo." }] });
  });

  test("scritto da ƎE: come l'ha verificato, senza il nome di chi lavora in agenzia; e una parte per volta", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    il("2027-03-08");
    await daSara(MARZO, 127_500, "500,00");
    expect((await ricevute(LUCA)).arrivati).toMatchObject({
      righe: [{ testo: "500,00 € arrivati a Marta Ferri: confermato da Marta Ferri, al telefono, scritto da ƎE l'8 marzo." }],
      altre: [{ testo: "Vedi la tua contabile, inviata il 3 marzo" }],
    });
    const [acconto] = await righe<{ id: string }>("select id from arrivo");
    il("2027-03-09");
    await preme(MARTA, await daPremere(MARTA), { visti: [acconto?.id ?? ""] });
    const dopo = await ricevute(LUCA);
    expect(dopo.arrivati?.righe).toMatchObject([{ contabili: [] }, { testo: "Marta Ferri ha confermato 775,00 € il 9 marzo.", contabili: [{ href: `/contabili/${c.id}/contabile.pdf` }] }]);
    expect(dopo.arrivati?.altre).toEqual([]);
    expect(dopo.mese?.fatti.at(-1)).toEqual({ nome: "Arrivati a Marta Ferri", valore: "1.275,00 €" });
    for (const chi of [LUCA, MARTA, PAOLO]) expect((await ricevute(chi)).testo).not.toMatch(/Sara|Conti/);
  });

  test("la scheda della casa di Sara: tutte, con a che punto sono, e mai fra le basi dei soldi arrivati", async () => {
    const inScheda = async () => (await schedaDellaCasa(prova.db, sara, ID_TIGLI))?.contabili.map(({ id, stato, di, a }) => ({ id, stato, di, a }));
    expect(await inScheda()).toEqual([]);
    il("2027-03-03");
    const prima = await manda(LUCA);
    il("2027-03-04");
    const c = await manda(LUCA, { sostituisce: prima.id });
    il("2027-03-04", "11:00");
    const anna = await manda(ANNA);
    const nomi = { a: "Marta Ferri" };
    expect(await inScheda()).toEqual([
      { id: anna.id, stato: "da-confermare", di: "Anna Galli", ...nomi },
      { id: c.id, stato: "da-confermare", di: "Luca Benassi", ...nomi },
      { id: prima.id, stato: "sostituita", di: "Luca Benassi", ...nomi },
    ]);
    il("2027-03-05");
    expect((await daSara(MARZO, 127_500)).esito).toBe("registrato");
    expect((await inScheda())?.map((x) => x.stato)).toEqual(["arrivato", "arrivato", "sostituita"]);
  });
});

describe("nello stesso istante", () => {
  test("Luca manda, o cambia, mentre Marta preme «Ricevuto» o Sara scrive: mai una contabile in attesa per un mese pagato, mai un file a metà", async () => {
    for (let giro = 0; giro < 6; giro += 1) {
      await aMano("truncate risposta_alla_contabile, mese_della_contabile, contabile_di_chi_abita, arrivo, incasso, parte_dell_incasso, canone_del_mese cascade");
      il("2027-03-03");
      await notte(MARZO);
      svuotaMessaggiFinti();
      const prima = giro % 2 === 0 ? null : await manda(LUCA);
      const r = await daPremere(MARTA);
      const [mandata, premuto] = await Promise.all([manda(LUCA, prima ? { sostituisce: prima.id } : {}), giro % 3 === 2 ? daSara(MARZO, 127_500) : preme(MARTA, r)]);
      expect(premuto.esito).toBe("registrato");
      expect([200, 409]).toContain(mandata.stato);
      expect(await soldi()).toEqual({ arrivi: 1, totale: 127_500 });
      expect((await laCasa(LUCA)).contabili.daConfermare).toEqual([]);
      expect(await righe("select count(*)::int as n from contabile_di_chi_abita b where not exists (select from mese_della_contabile m where m.contabile_id = b.id)")).toEqual([{ n: 0 }]);
      // Chi l'ha trovata già pagata non ha mandato messaggi.
      expect(avvisi()).toHaveLength(prima || mandata.stato === 200 ? 1 : 0);
      expect(inSospeso()).toEqual([]);
    }
  }, 60_000);

  test("Luca manda mentre un altro sta scrivendo i soldi: aspetta che abbia finito, e poi legge chi l'ha confermato", async () => {
    il("2027-03-03");
    const r = await daPremere(MARTA);
    const fermi = async () => (await righe<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0]?.n;
    const altro = await prova.pool.connect();
    try {
      await altro.query("begin");
      await altro.query("select 1 from casa where id = $1 for no key update", [ID_TIGLI]);
      const premuto = preme(MARTA, r);
      await expect.poll(fermi).toBe(1);
      const mandata = manda(LUCA);
      await expect.poll(fermi).toBe(2);
      await altro.query("commit");
      expect((await premuto).esito).toBe("registrato");
      expect(await mandata).toMatchObject({ stato: 409, perche: expect.stringContaining("Marta Ferri ha già confermato 1.275,00 €") as string });
      expect(await salvate()).toBe(0);
    } finally {
      altro.release();
    }
  });

  test("mentre il file si salva la pagina lo sa, e un altro file aspetta il suo turno: l'app non ne tiene due in memoria", async () => {
    const CHIARA = "chiara.tre@esempio.it";
    await creaCasa(prova.pool, 43, { inquilino: 43, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario" });
    await conAccount(personaN(43), CHIARA);
    await notte(MARZO);
    il("2027-03-03");
    for (const chi of [LUCA, CHIARA]) await telefono(chi);
    const comEAndata = async (modulo: string) => (await (await telefono(LUCA))(`/casa/${ID_TIGLI}/contabile?modulo=${modulo}`, { metodo: "HEAD" })).stato;
    const altro = await prova.pool.connect();
    try {
      // La casa di Luca è occupata: il suo file resta a metà strada, e quello di Chiara, per un'altra casa, è dietro.
      await altro.query("begin");
      await altro.query("select 1 from casa where id = $1 for no key update", [ID_TIGLI]);
      const modulo = randomUUID();
      const luca = manda(LUCA, { modulo });
      await expect.poll(async () => (await righe<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0]?.n).toBe(1);
      const chiara = manda(CHIARA, { casaId: casaN(43) });
      expect(await comEAndata(modulo)).toBe(503);
      await expect.poll(() => inSospeso().length).toBe(2);
      await new Promise((poi) => setTimeout(poi, 700));
      expect(await salvate()).toBe(0);
      await altro.query("commit");
      expect([(await luca).stato, (await chiara).stato]).toEqual([200, 200]);
      expect(await comEAndata(modulo)).toBe(200);
    } finally {
      altro.release();
    }
  });

  test("Marta risponde «è quello che ho già confermato» da due telefoni insieme: la seconda aspetta la prima, e tutte e due leggono che è registrato", async () => {
    il("2027-03-07");
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "500" })).toMatchObject({ stato: 200 });
    il("2027-03-07", "20:30");
    for (let giro = 0; giro < 5; giro += 1) {
      const c = await manda(LUCA);
      expect(c, String(giro)).toMatchObject(MANDATA);
      const visti = (await daPremere(MARTA)).scritti.map((s) => s.id);
      const insieme = await Promise.all(Array.from({ length: 4 }, () => eGiaConfermato(MARTA, c.id, visti)));
      expect(insieme.map((x) => x.esito), String(giro)).toEqual(Array.from({ length: 4 }, () => "registrato"));
      await aMano("truncate risposta_alla_contabile, mese_della_contabile, contabile_di_chi_abita cascade");
    }
  });

  test("due telefoni di Luca, con due file: una sola resta in attesa; e chi cambia mentre Marta risponde non cambia una già chiusa", async () => {
    il("2027-03-03");
    const due = await Promise.all([manda(LUCA), manda(LUCA)]);
    expect(due.map((d) => d.stato).sort()).toEqual([200, 409]);
    expect(avvisi()).toHaveLength(1);
    const c = due.find((d) => d.stato === 200);
    if (!c) throw new Error("nessuna");
    const cambi = await Promise.all([manda(LUCA, { sostituisce: c.id }), manda(LUCA, { sostituisce: c.id })]);
    expect(cambi.map((d) => d.stato).sort()).toEqual([200, 409]);
    expect(await salvate()).toBe(2);
    const ultima = cambi.find((d) => d.stato === 200)?.id ?? "";
    expect(await preme(MARTA, await daPremere(MARTA), { importo: "500,00", contabili: [ultima] })).toMatchObject({ stato: 200 });
    const terza = await manda(LUCA);
    const r = await daPremere(MARTA);
    const [cambia, chiude] = await Promise.all([manda(LUCA, { sostituisce: terza.id }), eGiaConfermato(MARTA, terza.id, r.scritti.map((s) => s.id))]);
    expect([cambia.stato, chiude.stato].sort()).toEqual([200, 409]);
    expect(await righe("select count(*)::int as n from risposta_alla_contabile r where exists (select from contabile_di_chi_abita z where z.sostituisce_id = r.contabile_id)")).toEqual([{ n: 0 }]);
  });
});

describe("senza account, e senza nessuna contabile", () => {
  test("Marta non entra in Connetto: «lo conferma Marta Ferri tramite ƎE», e nessun messaggio parte", async () => {
    await aMano(`update account set fermato_il = now() where persona_id = '${ID_MARTA}'`);
    il("2027-03-03");
    expect((await laCasa(LUCA)).contabili.carica?.perche).toBe("Se vuoi, manda la contabile a ƎE: aiuta Marta Ferri a riconoscere il bonifico.");
    const c = await manda(LUCA);
    expect(c).toMatchObject(MANDATA);
    expect(messaggiFinti().filter((m) => !DELL_ACCESSO.has(m.tipo))).toEqual([]);
    const luca = await laCasa(LUCA);
    expect(luca.titolo).toBe("Marzo: contabile inviata");
    expect(luca.contabili.daConfermare[0]?.poi).toMatch(/^Lo conferma Marta Ferri tramite ƎE, quando vede i 1\.275,00 € sul conto\./);
    expect((await laCasa(ANNA)).contabili.degliAltri).toEqual(["Luca Benassi ha mandato la contabile di marzo. Lo conferma Marta Ferri tramite ƎE, quando vede i soldi sul conto."]);
  });

  test("una società che oggi nessuno in Connetto rappresenta: tramite ƎE, anche se chi ne rappresenta un'altra entra", async () => {
    // Paolo entra, e rappresenta un'altra società.
    const ALTRA = "00000000-0000-4000-8000-0000eeee0002";
    await aMano(`insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values ('${ALTRA}', '${ID_AGENZIA}', 'Studio Tigli S.r.l.', '01234567897', 'Via Riva di Reno', '42', 'Bologna');
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${ALTRA}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2019-01-01', 'visura-camerale', '2019-01-01')`);
    await creaCasa(prova.pool, 1, { dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", dellaSocieta: true });
    await conAccount(personaN(1), "chiara.monti@esempio.it");
    await notte(MARZO);
    await aMano(`update account set fermato_il = now() where persona_id = '${ID_MARTA}'`);
    il("2027-03-03");
    const daMandare = (await laCasa("chiara.monti@esempio.it", casaN(1))).contabili.carica?.perche;
    expect(daMandare).toBe("Se vuoi, manda la contabile a ƎE: aiuta Glicini Immobiliare S.r.l. a riconoscere il bonifico.");
    expect(await manda("chiara.monti@esempio.it", { casaId: casaN(1), a: GLICINI })).toMatchObject(MANDATA);
    expect((await laCasa("chiara.monti@esempio.it", casaN(1))).contabili.daConfermare[0]?.poi).toMatch(/^Lo conferma Glicini Immobiliare S\.r\.l\. tramite ƎE/);
    await aMano(`delete from rappresentante where societa_id = '${ALTRA}'; delete from societa where id = '${ALTRA}'`);
  });

  test("dove si paga a ƎE non c'è niente da mandare, e la pagina lo dice con calma", async () => {
    await creaCasa(prova.pool, 2, { dal: MARZO, attivaDal: MARZO });
    await conAccount(personaN(2), "chiara.due@esempio.it");
    await notte(MARZO);
    il("2027-03-03");
    expect((await laCasa("chiara.due@esempio.it", casaN(2))).contabili).toEqual({ daConfermare: [], risposte: [], degliAltri: [], carica: null });
    expect((await apre("chiara.due@esempio.it", `/casa/${casaN(2)}/contabile?modulo=${randomUUID()}`)).dati).toMatchObject({ scelte: [], inviata: null });
    expect((await manda("chiara.due@esempio.it", { casaId: casaN(2) })).stato).toBe(409);
    expect(await righe("select count(*)::int as n from contabile_di_chi_abita where locazione_id = $1", [locazioneN(2)])).toEqual([{ n: 0 }]);
  });

  test("due scritture nello stesso istante, anche senza passare dall'app: la seconda aspetta la prima, e poi la vede", async () => {
    il("2027-03-03");
    const nuova = (mese: string, sostituisce: string | null = null) => {
      const id = randomUUID();
      return `insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, caricata_da, a_persona_id, sostituisce_id, contenuto, inviata_il)
        values ('${id}', '${ID_LOCAZIONE_IN_CORSO}', '${ID_AGENZIA}', '${ID_LUCA}', '${ID_LUCA}', '${ID_MARTA}', ${sostituisce ? `'${sostituisce}'` : "null"}, '%PDF-', '2027-03-03T10:00:00Z');
        insert into mese_della_contabile (contabile_id, mese) values ('${id}', '${mese}');`;
    };
    const risposta = (id: string) => `insert into risposta_alla_contabile (contabile_id, risposta, persona_id, il) values ('${id}', 'gia-confermato', '${ID_MARTA}', '2027-03-03T10:00:00Z');`;
    const pagato = `with a as (insert into arrivo (id, locazione_id, agenzia_id, persona_id, importo, fonte, registrato_il) values ('${randomUUID()}', '${ID_LOCAZIONE_IN_CORSO}', '${ID_AGENZIA}', '${ID_MARTA}', 127500, 'piattaforma', '2027-03-03T09:00:00Z') returning id)
      insert into parte_dell_incasso (arrivo_id, canone_del_mese_id, importo, mancava) select a.id, k.id, 127500, 127500 from a, canone_del_mese k where k.locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and k.mese = '${MARZO}';`;
    // La prima resta aperta finché la seconda non è ferma ad aspettarla.
    const insieme = async (prima: string, seconda: string) => {
      const [uno, due] = [await prova.pool.connect(), await prova.pool.connect()];
      try {
        await uno.query(`begin; ${prima}`);
        const esito = due.query(`begin; ${seconda} commit`).then(() => "salvata", async (errore: unknown) => {
          await due.query("rollback");
          return (errore as { constraint?: string }).constraint ?? "senza vincolo";
        });
        await expect.poll(async () => (await righe<{ n: number }>("select count(*)::int as n from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'"))[0]?.n).toBe(1);
        await uno.query("commit");
        return await esito;
      } finally {
        await uno.query("rollback");
        uno.release();
        due.release();
      }
    };
    // Aprile non è ancora nato: le tiene in fila la casa.
    expect(await insieme(nuova(APRILE), nuova(APRILE))).toBe("mese_della_contabile_una_in_attesa");
    const daCambiare = await manda(LUCA);
    expect(await insieme(risposta(daCambiare.id), nuova(MARZO, daCambiare.id))).toBe("contabile_di_chi_abita_senza_risposta");
    const altra = await manda(LUCA);
    expect(await insieme(nuova(MARZO, altra.id), risposta(altra.id))).toBe("risposta_alla_contabile_di_adesso");
    const [ultima] = await righe<{ id: string }>("select id from contabile_di_chi_abita where sostituisce_id = $1", [altra.id]);
    await righe(risposta(ultima?.id ?? ""));
    expect(await insieme(pagato, nuova(MARZO))).toBe("mese_della_contabile_gia_pagato");
  });

  test("il database rifiuta da sé ciò che l'app non manda mai: tutte le regole della migrazione 0038", async () => {
    il("2027-03-03");
    const c = await manda(LUCA);
    const mette = (di: { chi?: string; a?: string; mese?: string | null; sostituisce?: string | null; il?: string; locazione?: string }) => {
      const { chi = ID_ANNA, a = ID_MARTA, mese = MARZO, sostituisce = null, il: quando = "2027-03-03T10:00:00Z", locazione = ID_LOCAZIONE_IN_CORSO } = di;
      const id = randomUUID();
      return prova.pool
        .query(`begin; insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, caricata_da, a_persona_id, sostituisce_id, contenuto, inviata_il)
          values ('${id}', '${locazione}', '${ID_AGENZIA}', '${chi}', '${chi}', '${a}', ${sostituisce ? `'${sostituisce}'` : "null"}, '%PDF-', '${quando}');
          ${mese ? `insert into mese_della_contabile (contabile_id, mese) values ('${id}', '${mese}');` : ""} commit`)
        .then(() => "salvata", async (errore: unknown) => {
          await prova.pool.query("rollback").catch(() => null);
          return (errore as { constraint?: string }).constraint ?? "senza vincolo";
        });
    };
    expect(await mette({ chi: ID_MARTA })).toBe("contabile_di_chi_abita_di_chi_abita");
    expect(await mette({ chi: ID_ANNA, sostituisce: c.id })).toBe("contabile_di_chi_abita_solo_la_sua");
    expect(await mette({ mese: null })).toBe("contabile_di_chi_abita_completa");
    expect(await mette({ mese: MAGGIO })).toBe("mese_della_contabile_fino_a_quello_che_viene");
    expect(await mette({ a: idDi("coproprietario") })).toBe("mese_della_contabile_a_chi_riceve");
    expect(await mette({ chi: ID_LUCA })).toBe("mese_della_contabile_una_in_attesa");
    expect(await mette({ il: "2027-02-20T10:00:00Z" })).toBe("contabile_di_chi_abita_casa_attiva");
    for (const tocca of ["update contabile_di_chi_abita set contenuto = '%PDF-x'", "delete from contabile_di_chi_abita", "update mese_della_contabile set mese = mese", "delete from mese_della_contabile"])
      await expect(prova.pool.query(tocca)).rejects.toMatchObject({ constraint: `${/contabile_di_chi_abita|mese_della_contabile/.exec(tocca)?.[0] ?? ""}_conservata` });
    expect((await daSara(MARZO, 127_500)).esito).toBe("registrato");
    expect(await mette({})).toBe("mese_della_contabile_gia_pagato");
    const [arrivo] = await righe<{ id: string }>("select id from arrivo");
    const risponde = (valori: string) => prova.pool.query(`insert into risposta_alla_contabile (contabile_id, risposta, arrivo_id, persona_id, il) values ('${c.id}', ${valori}, '2027-03-03T10:00:00Z')`).then(() => "salvata", (errore: unknown) => (errore as { constraint?: string }).constraint);
    expect(await risponde(`'gia-confermato', '${arrivo?.id ?? ""}', '${ID_LUCA}'`)).toBe("risposta_alla_contabile_di_chi_riceve");
    expect(await risponde(`'arrivato', '${NON_ESISTE}', null`)).toBe("risposta_alla_contabile_con_i_suoi_soldi");
    await aMano(`insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, caricata_da, a_persona_id, sostituisce_id, contenuto, inviata_il) values ('${randomUUID()}', '${ID_LOCAZIONE_IN_CORSO}', '${ID_AGENZIA}', '${ID_LUCA}', '${ID_LUCA}', '${ID_MARTA}', '${c.id}', '%PDF-', '2027-03-03T10:00:00Z')`);
    expect(await risponde(`'gia-confermato', '${arrivo?.id ?? ""}', '${ID_MARTA}'`)).toBe("risposta_alla_contabile_di_adesso");
    await aMano(`delete from contabile_di_chi_abita where sostituisce_id = '${c.id}'`);
    // Sara ha chiuso il mese, e con lui la contabile: non si cambia più.
    expect(await mette({ chi: ID_LUCA, sostituisce: c.id })).toBe("contabile_di_chi_abita_senza_risposta");
  });
});
