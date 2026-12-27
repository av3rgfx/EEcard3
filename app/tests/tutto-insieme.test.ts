import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { unPdf } from "../prova/pdf-finti";
import { caricaViaDeiTigli, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { leCaseDelCliente, leCaseInSql } from "../src/guardiano/case-del-cliente.server";
import { registraLArrivo, type ChiLoDice } from "../src/lavoro/arrivo.server";
import { registraIlBonifico } from "../src/lavoro/bonifico.server";
import { riceviLaContabileDiChiAbita } from "../src/lavoro/contabile-di-chi-abita.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { cambiaRappresentante } from "../src/lavoro/rappresentante.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { contabiliInArrivo, databaseVuoto } from "./aiuto";
import { cambiaDovePaga, casaN, creaCasa, GLICINI, locazioneN, personaN } from "./incassi";

// Tutto insieme sulle stesse case (pezzo 7, sessione 7e; ARCHITECTURE.md, «Lo stesso denaro una volta sola»): «Ricevuto» di Marta da due
// telefoni, di Sara e di Elena con le due basi (sessione 7f), il bonifico a ƎE, i contanti, la correzione del canone, il cambio di chi rappresenta la società, il lavoro
// notturno e, dalla sessione 7h, le contabili di chi abita: mandate, cambiate e chiuse mentre tutti gli altri scrivono. L'ordine dei blocchi è casa, società, persone, mesi, serie: nessuno aspetta chi lo aspetta (errore 40P01), e ogni mese è
// pagato al massimo una volta. CONNETTO_GIRI per cercare più a lungo. Solo dati inventati.
const GIRI = Number(process.env.CONNETTO_GIRI ?? 6);
const [MARZO, APRILE] = ["2027-03-01", "2027-04-01"] as const;
const ADESSO = new Date("2027-03-30T08:42:00Z");
const [OGGI, DOVUTO] = ["2027-03-30", 91000];
const MARTA = idDi("proprietario");
const ID_ELENA = "00000000-0000-4000-8000-000000000308";
// La 5 e la 6 pagavano a Marta fino a marzo e adesso a ƎE: marzo può arrivare da tutte e due le parti. La 3 è della società.
const CASE = [1, 2, 3, 5, 6];

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let [sara, elena] = [] as unknown as [Operatore, Operatore];
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(`insert into account_di_lavoro (id, agenzia_id, nome, cognome) select '${ID_ELENA}', agenzia_id, 'Elena', 'Riva' from account_di_lavoro where id = '${idDi("operatore")}';
    insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_ELENA}', 'elena.riva@esempio.it', true)`);
  [sara, elena] = (await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = any($1) order by l.id = $2 desc`,
    [[idDi("operatore"), ID_ELENA], idDi("operatore")],
  )) as [Operatore, Operatore];
});
const { inSospeso, via } = contabiliInArrivo();
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
  via();
});

const arrivo = (casa: number, da: ChiLoDice, modulo = randomUUID(), mesi: string[] = [MARZO]) => async () => {
  const [ora] = await righe<{ incarico: string }>("select max(versione)::text as incarico from incarico where casa_id = $1", [casaN(casa)]);
  return registraLArrivo(prova.db, da, { locazioneId: locazioneN(casa), aChiId: casa === 3 ? GLICINI : MARTA, modulo }, { mesi: mesi.map((m) => `${m}/${String(DOVUTO)}`), visti: [], incarico: ora?.incarico ?? "" }, ADESSO);
};
const bonifico = (casa: number, modulo = randomUUID()) => () =>
  registraIlBonifico(prova.db, sara, { personaId: personaN(1), casaId: casaN(casa), locazioneId: null, societaId: null, modulo }, { mesi: [`${MARZO}/${String(DOVUTO)}`], importo: "910,00", arrivato: "2027-03-29", visti: [] }, ADESSO);
const contanti = (casa: number, modulo = randomUUID()) => () =>
  registraLIncasso(prova.db, sara, { personaId: personaN(1), casaId: casaN(casa), modulo }, { mesi: [`${MARZO}/${String(DOVUTO)}`], importo: "910,00" }, ADESSO);
// La contabile di chi abita, dalle case che ha letto un momento prima: da qui al salvataggio tutto può essere cambiato.
// Una persona ne manda al massimo cinque insieme (sessione 7j): chi trova pieno aspetta e manda di nuovo, come dice la frase.
type Contabile = { modulo?: string; sostituisce?: string | null; file?: Buffer };
const contabile = (casa: number, { modulo = randomUUID(), sostituisce = null, file = unPdf({ testo: `Bonifico ${modulo}` }) }: Contabile = {}) => async (): Promise<{ esito: string }> => {
  const [letta] = (await prova.db.execute<{ lette: Parameters<typeof leCaseDelCliente>[0] }>(sql`select ${leCaseInSql(OGGI)} as lette from persona where id = ${personaN(1)}`)).rows;
  if (!letta) throw new Error("manca chi abita");
  const mandata = { casaId: casaN(casa), per: "", modulo, aId: casa === 3 ? GLICINI : MARTA, mesi: [MARZO], sostituisce, foto: null };
  const mandato = await riceviLaContabileDiChiAbita(prova.db, personaN(1), leCaseDelCliente(letta.lette, personaN(1), OGGI), mandata, new Blob([new Uint8Array(file)]).stream(), file.length, ADESSO);
  if (mandato.esito === "rifiutata" && mandato.perche === "troppi-insieme") return dopo(5, contabile(casa, { modulo, sostituisce, file }))();
  return { esito: `contabile: ${mandato.esito}` };
};
const correzione = (casa: number, canone: string) => () =>
  correggiIlCanone(prova.db, sara, casaN(casa), { canone, oneri: "60,00", giornoDiScadenza: "5", motivo: "copiato male dal contratto", versione: "1" }, OGGI);
const notte = (oggi: string) => async () => ({ esito: "notte", ...(await prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi))) });
const rappresentante = () =>
  cambiaRappresentante(prova.db, sara, GLICINI, { chi: { personaId: idDi("coproprietario") }, dal: "30/03/2027", documento: "visura-camerale", nota: "", documentoDel: "30/03/2027" }, OGGI);
// Un po' dopo gli altri, un giro sì e uno no: se no la correzione e il cambio arrivano sempre per primi.
const dopo = <T>(ms: number, fai: () => Promise<T>) => async () => {
  await new Promise((poi) => setTimeout(poi, ms));
  return fai();
};
// Un ordine diverso a ogni giro, sempre lo stesso per lo stesso giro.
const mescola = <T>(tutte: T[], giro: number) => tutte.map((x, n) => ({ x, n: (n * 7919 + giro * 104_729) % 9973 })).sort((a, b) => a.n - b.n).map(({ x }) => x);

test("arrivi, bonifici, contanti, correzioni, chi rappresenta e lavoro notturno insieme: nessun blocco incrociato, e ogni mese pagato una volta", { timeout: 30_000 + GIRI * 3_000 }, async () => {
  const visti = new Map<string, number>();
  for (let giro = 0; giro < GIRI; giro++) {
    await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, arrivo, serie_delle_ricevute, societa cascade; delete from persona where id = '${personaN(1)}'`);
    for (const n of CASE) await creaCasa(prova.pool, n, { inquilino: 1, dal: MARZO, attivaDal: MARZO, dovePaga: "bonifico-proprietario", dellaSocieta: n === 3 });
    await cambiaDovePaga(prova.pool, 5, "bonifico-ee", "2027-03-20");
    await cambiaDovePaga(prova.pool, 6, "agenzia", "2027-03-20");
    await notte(MARZO)();
    const daMarta: ChiLoDice = { personaId: MARTA };
    const daSara: ChiLoDice = { operatore: sara, verifica: { base: "detto", come: "telefono", accreditato: "" } };
    const daElena: ChiLoDice = { operatore: elena, verifica: { base: "estratto-conto", come: "", accreditato: "2027-03-29" } };
    // Nella 1, nella 2 e nella 3 ce n'è già una che aspetta; nella 5 e nella 6 arrivano adesso.
    svuotaMessaggiFinti();
    const gia = new Map([1, 2, 3].map((n) => [n, randomUUID()]));
    for (const [n, modulo] of gia) expect(await contabile(n, { modulo })()).toEqual({ esito: "contabile: registrato" });
    const dueVolte = { modulo: randomUUID(), file: unPdf({ testo: "Lo stesso file" }) };
    // Lo stesso modulo di Marta e, a parte, uno di Elena, tutti e due inviati due volte insieme.
    const [doppio, doppioDiElena] = [randomUUID(), randomUUID()];
    const tutte = [
      ...CASE.flatMap((n) => [arrivo(n, daMarta), arrivo(n, daMarta), arrivo(n, daSara), arrivo(n, daElena)]),
      ...[arrivo(1, daMarta, doppio, [MARZO, APRILE]), arrivo(1, daMarta, doppio, [MARZO, APRILE])],
      ...[arrivo(2, daElena, doppioDiElena), arrivo(2, daElena, doppioDiElena)],
      ...[5, 6].flatMap((n) => [bonifico(n), contanti(n)]),
      ...[1, 2, 5].map((n) => dopo((giro % 3) * n * 10, correzione(n, giro % 2 ? "800,00" : "900,00"))),
      ...[...gia].flatMap(([n, sostituisce]) => [contabile(n), dopo((giro % 3) * 15, contabile(n, { sostituisce })), contabile(n, { sostituisce })]),
      ...[contabile(5, dueVolte), contabile(5, dueVolte), contabile(6), contabile(6)],
      ...[notte(APRILE), dopo((giro % 8) * 5, notte(APRILE)), dopo((giro % 4) * 25, rappresentante)],
    ];
    const esiti = await Promise.allSettled(mescola(tutte, giro).map((fai) => fai()));
    expect(esiti.flatMap((e) => (e.status === "rejected" ? [String((e.reason as { cause?: unknown }).cause ?? e.reason)] : [])), `giro ${String(giro)}`).toEqual([]);
    for (const e of esiti) if (e.status === "fulfilled") visti.set(e.value.esito, (visti.get(e.value.esito) ?? 0) + 1);
    // Nessun mese oltre il dovuto, e marzo di ogni casa scritto al massimo una volta.
    expect(await righe("select k.mese::text, c.dovuto, c.pagato from canone_del_mese k cross join lateral conto_del_mese(k.id) c where c.pagato > c.dovuto")).toEqual([]);
    expect(await righe("select k.locazione_id, k.mese from parte_dell_incasso p join canone_del_mese k on k.id = p.canone_del_mese_id group by 1, 2 having count(*) > 1")).toEqual([]);
    // Le case di Marta hanno lo stesso inquilino, e a ƎE nessuno ha risposto «Sono altri soldi»: il primo arrivo che scrive passa solo se non ce
    // n'è ancora nessuno, e gli altri trovano la domanda, anche se scrivono per un'altra casa nello stesso istante.
    expect((await righe("select 1 from arrivo where persona_id = $1 and da_lavoro_id is not null", [MARTA])).length, `giro ${String(giro)}`).toBeLessThanOrEqual(1);
    // Chi ha risposto «registrato» ha scritto davvero: nessun denaro perso.
    const [conto] = await righe<{ scritti: number }>("select ((select count(*) from arrivo) + (select count(*) from incasso))::int as scritti");
    // Di ogni arrivo resta chi l'ha scritto e su che cosa si è basato, com'era in chi è arrivato primo.
    expect(await righe(`select 1 from arrivo where (da_lavoro_id is null) is distinct from (base is null) or (base = 'estratto-conto') is distinct from (da_lavoro_id = '${ID_ELENA}' and accreditato_il = '2027-03-29')`)).toEqual([]);
    const registrati = esiti.filter((e) => e.status === "fulfilled" && e.value.esito === "registrato").length;
    const doppi = (await righe("select 1 from arrivo where id = any($1)", [[doppio, doppioDiElena]])).length;
    expect(conto?.scritti, `giro ${String(giro)}`).toBe(registrati - doppi);

    // Le contabili: nessuna senza mesi, mai due in attesa della stessa persona per lo stesso mese, nessun file lasciato a metà.
    const contabili = await righe<{ id: string; casa: string; sostituita: boolean; risposta: string | null; mesi: number; pagato: boolean; da_arrivi: boolean }>(`
      select b.id, l.casa_id as casa, exists (select from contabile_di_chi_abita z where z.sostituisce_id = b.id) as sostituita, r.risposta,
        (select count(*)::int from mese_della_contabile m where m.contabile_id = b.id) as mesi, t.pagato >= t.dovuto as pagato, exists (select from arrivo a where a.locazione_id = l.id) as da_arrivi
      from contabile_di_chi_abita b join locazione l on l.id = b.locazione_id left join risposta_alla_contabile r on r.contabile_id = b.id
        join canone_del_mese k on k.locazione_id = l.id and k.mese = '${MARZO}' cross join lateral conto_del_mese(k.id) t`);
    expect(contabili.filter((c) => c.mesi !== 1), `giro ${String(giro)}`).toEqual([]);
    const aperte = contabili.filter((c) => !c.sostituita && c.risposta === null);
    expect(new Set(aperte.map((c) => c.casa)).size, `giro ${String(giro)}`).toBe(aperte.length);
    // Chi ha confermato tutto marzo ha chiuso la sua contabile, anche se è arrivata, o cambiata, nello stesso istante.
    expect(aperte.filter((c) => c.pagato && c.da_arrivi), `giro ${String(giro)}`).toEqual([]);
    expect(contabili.filter((c) => c.sostituita && c.risposta !== null), `giro ${String(giro)}`).toEqual([]);
    const mandate = esiti.filter((e) => e.status === "fulfilled" && e.value.esito === "contabile: registrato").length;
    expect(contabili.length - gia.size, `giro ${String(giro)}`).toBe(mandate - (contabili.some((c) => c.id === dueVolte.modulo) ? 1 : 0));
    // Un messaggio per ogni prima contabile, mai per una cambiata o mandata due volte. Per la società, a chi la rappresenta.
    const prime = await righe<{ n: number }>("select count(*)::int as n from contabile_di_chi_abita where sostituisce_id is null");
    expect(messaggiFinti().filter((m) => m.tipo === "contabile-da-confermare").length, `giro ${String(giro)}`).toBe(prime[0]?.n);
    expect(inSospeso()).toEqual([]);
  }
  // Se un giorno tutto fosse rifiutato, la prova sarebbe verde senza provare niente.
  for (const esito of ["registrato", "gia-pagato", "corretta", "notte", "salvato", "contabile: registrato", "contabile: gia-mandata"]) expect(visti.get(esito) ?? 0, esito).toBeGreaterThanOrEqual(GIRI / 2);
  // Se una contabile restasse fuori, i conti qui sopra varrebbero solo per le altre.
  expect(visti.get("contabile: rifiutata")).toBeUndefined();
  if (process.env.CONNETTO_GIRI) console.info(Object.fromEntries(visti));
});
