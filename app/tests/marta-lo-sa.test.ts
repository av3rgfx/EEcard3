import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import { annoAperto, type RicevuteInPagina } from "../src/clienti/ricevute";
import { persona } from "../src/db/schema";
import { applicaMigrazioni } from "../src/db.server";
import { leCaseDelCliente, leCaseInSql } from "../src/guardiano/case-del-cliente.server";
import { oggiARoma } from "../src/guardiano/guardiano.server";
import { ilRiepilogo, type CampiDellaConsegna, type DaConsegnare } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, GLICINI, incaricoN, locazioneN, personaN } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// «Marta lo sa» (pezzo 6, sessione 6d; docs/storie-di-prova.md, «Pezzo 6», storia 1, passo 5, e storia 2, passo 6;
// PRODUCT.md §10.3 e §10.7): che cosa legge chi possiede quando i soldi sono consegnati, e che chi abita la casa non ne
// legge niente. Incassi e consegne si registrano come al banco, con i loro PDF veri. Si guarda tutto ciò che arriva al browser.

const [MARTA, PAOLO, LUCA, ANNA, GIORGIO] = [
  "marta.ferri@esempio.it",
  "paolo.gentile@esempio.it",
  "luca.benassi@esempio.it",
  "anna.galli@esempio.it",
  "giorgio.valli@esempio.it",
] as const;
type Dati = LeCaseInPagina & { casa: CasaInPagina | null } & RicevuteInPagina;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const alle = (quando: string) => vi.setSystemTime(new Date(quando));
const il = (giorno: string) => alle(`${giorno}T09:00:00Z`);
const apre = async (email: string, indirizzo = "/casa") => (await dispositivo(email))(indirizzo);
const laCasa = async (email: string, casaId: string) => (await apre(email, `/casa/${casaId}`)).dati.casa;
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const conAccount = (personaId: string, email: string) =>
  prova.pool.query("insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', $1, $2, true, now())", [personaId, email]);
// Ciò che il database non lascia cambiare, per arrivare a uno stato di prima o a una data.
const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);

// Sara registra l'incasso; torna l'identificativo della sua ricevuta.
async function paga(personaId: string, casaId: string, mesi: [string, number][], importo: string, carta?: { giorno: string; numero: string; blocchetto: string }) {
  const modulo = randomUUID();
  const esito = await registraLIncasso(prova.db, sara, { personaId, casaId, modulo }, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), importo, ...(carta && { carta }) }, new Date());
  expect(esito).toEqual({ esito: "registrato" });
  return (await righe<{ id: string }>("select id from ricevuta where incasso_id = $1", [modulo]))[0]?.id ?? "";
}
// Sara consegna, come la pagina manda il modulo: tutto spuntato, se non si dice altro. «corretto»: il compenso scritto a mano
// e perché, per mese. Torna l'identificativo della ricevuta della consegna.
type Consegna = Partial<Pick<CampiDellaConsegna, "altraPersona" | "nome" | "delegaDel" | "controllata">> & {
  corretto?: Record<string, { compenso: string; motivo: string }>;
  quali?: (incassi: DaConsegnare["incassi"]) => DaConsegnare["incassi"];
};
async function consegna(casaId: string, { corretto = {}, quali = (tutti) => tutti, ...altro }: Consegna = {}) {
  const modulo = randomUUID();
  const letta = await paginaDellaConsegna(prova.db, sara, { casaId, modulo }, oggiARoma());
  if (!letta || letta.registrata) throw new Error("niente da consegnare");
  const ora = letta.daConsegnare;
  const correzioni = Object.fromEntries(ora.mesi.flatMap((m) => (corretto[m.mese] ? [[m.id, corretto[m.mese]]] : []))) as CampiDellaConsegna["correzioni"];
  const campi = { incassi: quali(ora.incassi).map((i) => i.id), visto: "", fattura: "12/2027", correzioni, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti" as const, contabile: "", conto: "", preferenza: ora.preferenza ?? "agenzia", ...altro };
  expect(await registraLaConsegna(prova.db, sara, { casaId, modulo }, { ...campi, visto: ilRiepilogo(ora, campi).visto }, new Date())).toEqual({ esito: "registrato" });
  return (await righe<{ id: string }>("select id from ricevuta where consegna_id = $1", [modulo]))[0]?.id ?? "";
}
// Quanto Sara darebbe adesso, con tutto spuntato.
async function alBanco(n: number) {
  const letta = await paginaDellaConsegna(prova.db, sara, { casaId: casaN(n), modulo: randomUUID() }, oggiARoma());
  if (!letta || letta.registrata) throw new Error("niente da consegnare");
  const { incassi } = letta.daConsegnare;
  return ilRiepilogo(letta.daConsegnare, { incassi: incassi.map((i) => i.id), correzioni: {} }).netto;
}
const daDavide = (delegaDel: string) => ({ altraPersona: true, nome: "Davide Serra", delegaDel, controllata: true });
const laSua = (id: string, numero: number) => ({ href: `/ricevute/${id}`, nome: `n.\u00a0${String(numero)}/2027` });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2027-01-01");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  await notte("2027-01-01");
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
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

// Luca paga martedì 12 gennaio, Marta ritira giovedì 14.
describe("gennaio consegnato a Marta, in Via dei Tigli 14 (storia 1)", () => {
  const CONTO = "1.275,00 € meno il compenso di ƎE, 63,75 €.";
  let ricevuta: string;
  beforeAll(async () => {
    il("2027-01-12");
    await paga(idDi("inquilino"), ID_TIGLI, [["2027-01-01", 127_500]], "1.275,00");
    alle("2027-01-14T09:05:00Z");
    ricevuta = await consegna(ID_TIGLI);
  });

  test("Marta: «Consegnato in agenzia il 14 gennaio», quanto, il conto, chi l'ha ritirato e la ricevuta", async () => {
    expect(await laCasa(MARTA, ID_TIGLI)).toMatchObject({
      titolo: "Gennaio: Luca Benassi ha pagato il 12 gennaio, in agenzia",
      calma: null,
      consegna: null,
      soldi: [{ frase: "Consegnato in agenzia il 14 gennaio: 1.211,25 €.", conto: CONTO, chi: "L'hai ritirato tu.", ricevuta: laSua(ricevuta, 1) }],
    });
    expect((await apre(MARTA)).testo).not.toContain("aspettano");
  });

  test("Paolo legge lo stesso, con chi l'ha ritirato", async () => {
    expect((await laCasa(PAOLO, ID_TIGLI))?.soldi).toEqual([
      { frase: "Consegnato in agenzia il 14 gennaio: 1.211,25 €.", conto: CONTO, chi: "Ha ritirato Marta Ferri.", ricevuta: laSua(ricevuta, 1) },
    ]);
  });

  test("cambiare come vuole i soldi, dopo, non cambia che cosa è successo", async () => {
    await prova.pool.query("update casa set consegna_preferita = 'bonifico' where id = $1", [ID_TIGLI]);
    expect((await laCasa(MARTA, ID_TIGLI))?.soldi[0]?.frase).toBe("Consegnato in agenzia il 14 gennaio: 1.211,25 €.");
    await prova.pool.query("update casa set consegna_preferita = null where id = $1", [ID_TIGLI]);
  });

  test("in «Le mie case» i due stati del mese", async () => {
    await creaCasa(prova.pool, 1, { attivaDal: "2027-01-02", dal: "2027-01-01" });
    const stati = (await apre(MARTA)).dati.gruppi[0]?.case.map((c) => [c.id, c.stato]);
    expect(stati).toContainEqual([ID_TIGLI, "Pagato il 12 gennaio, consegnato il 14 gennaio"]);
  });

  const CASA = "Via dei Tigli 14";
  const DUE_COPIE = "L'originale è il foglio firmato, in due copie: una per chi ritira, una resta in agenzia.";
  test("«Ricevute»: si apre quella della consegna, con il suo conto; quella del canone è fra le altre del mese", async () => {
    for (const email of [MARTA, PAOLO]) {
      const { dati } = await apre(email, `/ricevute?casa=${ID_TIGLI}`);
      expect(dati).toMatchObject({
        mesi: [{ nome: "Gennaio", scelto: true, stato: "pagato" }],
        mese: { titolo: "Gennaio in breve", fatti: [{ nome: "Da pagare entro", valore: "5 gennaio 2027" }, { nome: "Canone e spese", valore: "1.275,00 €" }] },
        altre: [{ titolo: "Ricevuta del canone n.\u00a01/2027", testo: "1.275,00 € ricevuti il 12 gennaio 2027" }],
      });
      expect(dati.ricevuta).toEqual({
        id: ricevuta,
        titolo: "Ricevuta della consegna n.\u00a01/2027",
        importo: "1.211,25 €",
        testo: "Consegnati a Marta Ferri in contanti, in agenzia, giovedì 14 gennaio 2027.",
        righe: [{ nome: "Gennaio 2027", valore: "1.211,25 €", conto: CONTO }],
        casa: expect.stringContaining(CASA) as string,
        fattura: "Fattura del compenso di ƎE: n.\u00a012/2027.",
        registrata: `Consegna registrata da Sara Bianchi per ƎE il 14 gennaio 2027. ${DUE_COPIE}`,
        pdf: `/ricevute/${ricevuta}/ricevuta.pdf`,
        nomeDelFile: "Ricevuta-della-consegna-1-2027.pdf",
      });
      expect((await apre(email, `/ricevute/${ricevuta}`)).dati.ricevuta).toEqual(dati.ricevuta);
    }
  });

  test("il file è quello salvato con la consegna, con il suo nome", async () => {
    const [salvato] = await righe<{ contenuto: Buffer }>("select contenuto from file_della_ricevuta where ricevuta_id = $1 and tipo = 'pdf'", [ricevuta]);
    for (const email of [MARTA, PAOLO]) {
      const risposta = (await apre(email, `/ricevute/${ricevuta}/ricevuta.pdf`)).dati as unknown as Response;
      expect(risposta.headers.get("content-disposition")).toBe('inline; filename="Ricevuta-della-consegna-1-2027.pdf"');
      expect(Buffer.from(await risposta.arrayBuffer()).equals(salvato?.contenuto ?? Buffer.alloc(0))).toBe(true);
    }
  });

  test("Luca e Anna non leggono la consegna, il compenso, chi ha ritirato né il numero della sua ricevuta", async () => {
    const [codici] = await righe<{ consegna: string }>("select id as consegna from consegna where casa_id = $1", [ID_TIGLI]);
    for (const email of [LUCA, ANNA])
      for (const indirizzo of ["/casa", `/casa/${ID_TIGLI}`, `/casa/${ID_TIGLI}?come=proprietario`, "/ricevute"]) {
        const { stato, testo } = await apre(email, indirizzo);
        expect(stato).toBe(200);
        expect(testo).not.toMatch(/consegnat|ritirat|compenso|14 gennaio|2027-01-14|63,75|1\.211,25|:6375\b|121125|12\/2027/i);
        expect(testo).not.toContain(ricevuta);
        expect(testo).not.toContain(codici?.consegna);
      }
    // Con l'indirizzo scritto a mano la risposta è quella di una ricevuta che non c'è.
    for (const email of [LUCA, ANNA, GIORGIO])
      for (const id of [ricevuta, codici?.consegna ?? "", randomUUID()])
        for (const indirizzo of [`/ricevute/${id}`, `/ricevute/${id}/ricevuta.pdf`]) expect((await apre(email, indirizzo)).stato).toBe(404);
  });

  test("Giorgio, di un'altra casa, non la apre da nessuna parte", async () => {
    expect((await apre(GIORGIO, `/casa/${ID_TIGLI}`)).stato).toBe(404);
    expect((await apre(GIORGIO)).testo).not.toMatch(/Tigli|consegnato/);
  });

  test("chi ha venduto la casa non la legge più dal giorno dopo; chi possiede oggi legge anche le consegne di prima", async () => {
    await aMano(`update proprieta set al = '2027-01-19' where casa_id = '${ID_TIGLI}' and persona_id = '${idDi("proprietario")}';
      insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${ID_TIGLI}', '${idDi("proprietario di un'altra casa")}', '${ID_AGENZIA}', '2027-01-20')`);
    try {
      il("2027-01-19");
      expect((await laCasa(MARTA, ID_TIGLI))?.soldi[0]?.chi).toBe("L'hai ritirato tu.");
      il("2027-01-20");
      expect((await apre(MARTA, `/casa/${ID_TIGLI}`)).stato).toBe(404);
      expect((await apre(MARTA)).testo).not.toMatch(/1\.211,25|consegnato/);
      expect((await apre(MARTA, "/ricevute")).testo).not.toMatch(/1\.211,25|Tigli/);
      for (const indirizzo of [`/ricevute/${ricevuta}`, `/ricevute/${ricevuta}/ricevuta.pdf`]) {
        expect((await apre(MARTA, indirizzo)).stato).toBe(404);
        expect((await apre(GIORGIO, indirizzo)).stato).toBe(200);
      }
      for (const email of [PAOLO, GIORGIO]) expect((await laCasa(email, ID_TIGLI))?.soldi[0]).toMatchObject({ chi: "Ha ritirato Marta Ferri.", ricevuta: laSua(ricevuta, 1) });
    } finally {
      await aMano(`delete from proprieta where casa_id = '${ID_TIGLI}' and dal = '2027-01-20'; update proprieta set al = null where casa_id = '${ID_TIGLI}'`);
      il("2027-01-20");
    }
  });
});

// Via del Pratello 2: 940,00 € pagati il 3 febbraio; il 5 passa Davide, con la delega di Marta, e il compenso è 45,00 €.
describe("ritira Davide con la delega, e il compenso è corretto (storia 2)", () => {
  const CORRETTO = "940,00 € meno il compenso di ƎE, 45,00 €. Il calcolo dava 47,00 €. Perché: sconto di febbraio.";
  let ricevuta: string;
  beforeAll(async () => {
    il("2027-02-03");
    await creaCasa(prova.pool, 2, { canone: 88_000, oneri: 6_000 });
    await notte("2027-02-03");
    await paga(personaN(2), casaN(2), [["2027-02-01", 94_000]], "940,00");
    il("2027-02-05");
    ricevuta = await consegna(casaN(2), { ...daDavide("2027-02-04"), corretto: { "2027-02-01": { compenso: "45,00", motivo: "sconto di febbraio" } } });
    // Paolo compra una parte della casa, dopo.
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(2)}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2027-02-06')`);
    il("2027-02-06");
  });

  test("Marta legge chi ha ritirato e con quale delega, quanto era il compenso e perché è cambiato", async () => {
    expect((await laCasa(MARTA, casaN(2)))?.soldi).toEqual([
      { frase: "Consegnato in agenzia il 5 febbraio: 895,00 €.", conto: CORRETTO, chi: "Ha ritirato Davide Serra, per tua delega del 4 febbraio.", ricevuta: laSua(ricevuta, 2) },
    ]);
  });

  test("Paolo legge di chi era la delega", async () => {
    expect((await laCasa(PAOLO, casaN(2)))?.soldi).toEqual([
      { frase: "Consegnato in agenzia il 5 febbraio: 895,00 €.", conto: CORRETTO, chi: "Ha ritirato Davide Serra, per delega di Marta Ferri del 4 febbraio.", ricevuta: laSua(ricevuta, 2) },
    ]);
  });

  test("la ricevuta dice chi ha ritirato, con la delega, e il conto corretto", async () => {
    expect((await apre(MARTA, `/ricevute?casa=${casaN(2)}`)).dati.ricevuta).toMatchObject({
      titolo: "Ricevuta della consegna n.\u00a02/2027",
      importo: "895,00 €",
      testo: "Consegnati a Davide Serra, per delega di Marta Ferri del 4 febbraio 2027, in contanti, in agenzia, venerdì 5 febbraio 2027.",
      righe: [{ nome: "Febbraio 2027", valore: "895,00 €", conto: CORRETTO }],
    });
  });

  test("di una delega dell'anno prima si dice anche l'anno", async () => {
    await aMano(`update consegna set delega_del = '2026-12-30' where casa_id = '${casaN(2)}'`);
    expect((await laCasa(MARTA, casaN(2)))?.soldi[0]?.chi).toBe("Ha ritirato Davide Serra, per tua delega del 30 dicembre 2026.");
    await aMano(`update consegna set delega_del = '2027-02-04' where casa_id = '${casaN(2)}'`);
  });

  test("una consegna registrata prima che ci fosse la ricevuta si legge uguale, senza un collegamento", async () => {
    await aMano(`delete from ricevuta where id = '${ricevuta}'`);
    const [soldi] = (await laCasa(MARTA, casaN(2)))?.soldi ?? [];
    expect(soldi).toEqual({ frase: "Consegnato in agenzia il 5 febbraio: 895,00 €.", conto: CORRETTO, chi: "Ha ritirato Davide Serra, per tua delega del 4 febbraio." });
    // In «Ricevute» si apre quella del canone, e la consegna è fra i fatti del mese.
    const { dati } = await apre(MARTA, `/ricevute?casa=${casaN(2)}`);
    expect(dati.ricevuta?.titolo).toBe("Ricevuta n.\u00a02/2027");
    expect(dati.altre).toEqual([]);
    expect(dati.mese?.fatti.at(-1)).toEqual({ nome: "Consegnati in agenzia", valore: "895,00 € il 5 febbraio 2027" });
  });
});

// Via del Pratello 3 e 4: 910,00 € al mese, con gli acconti ammessi.
describe("un acconto", () => {
  beforeAll(async () => {
    il("2027-02-08");
    for (const n of [3, 4]) await creaCasa(prova.pool, n, { parziali: true });
    await notte("2027-02-08");
  });

  test("consegnato il primo, il resto aspetta in agenzia: una riga per ciascuno, e i compensi fanno quello del mese", async () => {
    await paga(personaN(3), casaN(3), [["2027-02-01", 91_000]], "500,00");
    const ricevuta = await consegna(casaN(3));
    const prima = { frase: "Consegnato in agenzia l'8 febbraio: 475,00 €.", conto: "500,00 € meno il compenso di ƎE, 25,00 €.", chi: "L'hai ritirato tu.", ricevuta: laSua(ricevuta, 3) };
    expect(await laCasa(MARTA, casaN(3))).toMatchObject({
      titolo: "Febbraio: pagato in parte",
      calma: "Sono arrivati 500,00 €, mancano 410,00 €: erano da pagare entro il 5. Connetto non manda solleciti all'inquilino: se serve, è ƎE a sentire l'inquilino.",
      soldi: [prima],
    });
    il("2027-02-09");
    await paga(personaN(3), casaN(3), [["2027-02-01", 41_000]], "410,00");
    expect((await laCasa(MARTA, casaN(3)))?.soldi).toEqual([
      prima,
      { frase: "389,50 € ti aspettano in agenzia dal 9 febbraio. Passa quando vuoi, negli orari di apertura.", conto: "410,00 € meno il compenso di ƎE, 20,50 €." },
    ]);
    // In «Ricevute» le tre del mese, dalla più recente, e quanto è stato consegnato.
    const { dati } = await apre(MARTA, `/ricevute?casa=${casaN(3)}`);
    expect([dati.ricevuta?.titolo, ...dati.altre.map((r) => `${r.titolo}: ${r.testo}`)]).toEqual([
      "Ricevuta n.\u00a04/2027",
      "Ricevuta della consegna n.\u00a03/2027: 475,00 € consegnati l'8 febbraio 2027",
      "Ricevuta del canone n.\u00a03/2027: 500,00 € ricevuti l'8 febbraio 2027",
    ]);
    expect(dati.mese?.fatti.slice(-2)).toEqual([{ nome: "Arrivati a ƎE", valore: "910,00 €" }, { nome: "Consegnati in agenzia", valore: "475,00 € l'8 febbraio 2027" }]);
    // In «Le mie case» il mese è pagato, ma non tutto consegnato.
    expect((await apre(MARTA)).dati.gruppi[0]?.case.find((c) => c.id === casaN(3))?.stato).toBe("Pagato");
  });

  test("consegnati insieme sono una consegna: una riga sola, con la somma", async () => {
    await paga(personaN(4), casaN(4), [["2027-02-01", 91_000]], "500,00");
    il("2027-02-10");
    await paga(personaN(4), casaN(4), [["2027-02-01", 41_000]], "410,00");
    il("2027-02-11");
    const ricevuta = await consegna(casaN(4));
    expect((await laCasa(MARTA, casaN(4)))?.soldi).toEqual([
      { frase: "Consegnato in agenzia l'11 febbraio: 864,50 €.", conto: "910,00 € meno il compenso di ƎE, 45,50 €.", chi: "L'hai ritirato tu.", ricevuta: laSua(ricevuta, 4) },
    ]);
    expect((await apre(MARTA)).dati.gruppi[0]?.case.find((c) => c.id === casaN(4))?.stato).toBe("Pagato, consegnato l'11 febbraio");
  });
});

// Via del Pratello 5 (cifra fissa di 50,00 €) e 6 (il compenso non si trattiene dal canone).
describe("gli altri compensi, dopo la consegna", () => {
  beforeAll(async () => {
    il("2027-02-15");
    await creaCasa(prova.pool, 5, { parziali: true, regola: { come: "fisso", valore: 5_000, iva: "compresa" } });
    await creaCasa(prova.pool, 6, { parziali: true, nonTrattenuto: true });
    await notte("2027-02-15");
  });

  test("la cifra fissa si prende una volta sola: alla seconda consegna, e a ciò che aspetta, si dice che è già presa", async () => {
    await paga(personaN(5), casaN(5), [["2027-02-01", 91_000]], "500,00");
    await consegna(casaN(5));
    await paga(personaN(5), casaN(5), [["2027-02-01", 41_000]], "300,00");
    const GIA = "Il compenso di ƎE per questo mese è già stato trattenuto.";
    const soldi = async () => (await laCasa(MARTA, casaN(5)))?.soldi.map(({ frase, conto }) => ({ frase, conto }));
    const prima = { frase: "Consegnato in agenzia il 15 febbraio: 450,00 €.", conto: "500,00 € meno il compenso di ƎE, 50,00 €." };
    expect(await soldi()).toEqual([prima, { frase: "300,00 € ti aspettano in agenzia dal 15 febbraio. Passa quando vuoi, negli orari di apertura.", conto: GIA }]);
    il("2027-02-16");
    await consegna(casaN(5));
    expect(await soldi()).toEqual([prima, { frase: "Consegnato in agenzia il 16 febbraio: 300,00 €.", conto: GIA }]);
    const { dati } = await apre(MARTA, `/ricevute?casa=${casaN(5)}`);
    expect(dati.ricevuta?.righe).toEqual([{ nome: "Febbraio 2027", valore: "300,00 €", conto: GIA }]);
    expect(dati.mese?.fatti.at(-1)).toEqual({ nome: "Consegnati in agenzia", valore: "450,00 € il 15 febbraio 2027 e 300,00 € il 16 febbraio 2027" });
  });

  test("tolto per intero, dice quanto era e perché; preso su tutto, dice che non è rimasto niente", async () => {
    await paga(personaN(5), casaN(5), [["2027-02-01", 11_000]], "110,00");
    // Il compenso di febbraio è già preso: qui ƎE ne trattiene altri 10,00 € e dice perché.
    il("2027-02-17");
    await consegna(casaN(5), { corretto: { "2027-02-01": { compenso: "10,00", motivo: "chiavi nuove!" } } });
    expect((await laCasa(MARTA, casaN(5)))?.soldi.at(-1)).toMatchObject({
      frase: "Consegnato in agenzia il 17 febbraio: 100,00 €.",
      conto: "110,00 € meno il compenso di ƎE, 10,00 €. Il calcolo dava 0,00 €. Perché: chiavi nuove!",
    });
    const cambia = (calcolato: number, compenso: number, motivo: string | null) =>
      aMano(`update parte_della_consegna set calcolato = ${String(calcolato)}, compenso = ${String(compenso)}, motivo = ${motivo ? `'${motivo}'` : "null"} where incassato = 11000`);
    await cambia(550, 0, "omaggio");
    expect((await laCasa(MARTA, casaN(5)))?.soldi.at(-1)).toMatchObject({
      frase: "Consegnato in agenzia il 17 febbraio: 110,00 €.",
      conto: "Senza il compenso di ƎE. Il calcolo dava 5,50 €. Perché: omaggio.",
    });
    await cambia(11_000, 11_000, null);
    expect((await laCasa(MARTA, casaN(5)))?.soldi.at(-1)).toMatchObject({ frase: "110,00 € sono andati tutti al compenso di ƎE, il 17 febbraio.", conto: null });
  });

  test("se il compenso non si trattiene, l'importo intero", async () => {
    il("2027-02-18");
    await paga(personaN(6), casaN(6), [["2027-02-01", 91_000]], "910,00");
    await consegna(casaN(6));
    expect((await laCasa(MARTA, casaN(6)))?.soldi).toMatchObject([
      { frase: "Consegnato in agenzia il 18 febbraio: 910,00 €.", conto: "Il compenso di ƎE non si trattiene dal canone.", chi: "L'hai ritirato tu." },
    ]);
    const { ricevuta } = (await apre(MARTA, `/ricevute?casa=${casaN(6)}`)).dati;
    expect(ricevuta?.righe).toEqual([{ nome: "Febbraio 2027", valore: "910,00 €", conto: "Il compenso di ƎE non si trattiene dal canone." }]);
    expect(ricevuta).not.toHaveProperty("fattura");
  });
});

// Via del Pratello 7: febbraio e marzo pagati insieme e consegnati insieme.
describe("un mese pagato e consegnato in anticipo", () => {
  test("a febbraio marzo dice che è già consegnato, con la stessa ricevuta che è sopra; a marzo si legge per intero", async () => {
    il("2027-02-22");
    await creaCasa(prova.pool, 7);
    await notte("2027-02-22");
    await paga(personaN(7), casaN(7), [["2027-02-01", 91_000], ["2027-03-01", 91_000]], "1.820,00");
    il("2027-02-23");
    const ricevuta = await consegna(casaN(7));
    const CONSEGNATO = { frase: "Consegnato in agenzia il 23 febbraio: 864,50 €.", conto: "910,00 € meno il compenso di ƎE, 45,50 €.", chi: "L'hai ritirato tu.", ricevuta: laSua(ricevuta, 9) };
    expect(await laCasa(MARTA, casaN(7))).toMatchObject({
      soldi: [CONSEGNATO],
      inAnticipo: [
        {
          testo: "Marzo: Chiara Monti ha già pagato, in anticipo, con la stessa ricevuta. Consegnato in agenzia il 23 febbraio: 864,50 €. 910,00 € meno il compenso di ƎE, 45,50 €.",
          ricevuta: null,
        },
      ],
    });
    // Quella ricevuta si apre già da sopra: qui non torna.
    expect((await laCasa(MARTA, casaN(7)))?.inAnticipo[0]).not.toHaveProperty("consegna");
    expect((await apre(MARTA, `/ricevute?casa=${casaN(7)}&mese=2027-02`)).dati.ricevuta).toMatchObject({
      importo: "1.729,00 €",
      righe: [
        { nome: "Febbraio 2027", valore: "864,50 €", conto: "910,00 € meno il compenso di ƎE, 45,50 €." },
        { nome: "Marzo 2027", valore: "864,50 €", conto: "910,00 € meno il compenso di ƎE, 45,50 €." },
      ],
    });
    await notte("2027-03-01");
    il("2027-03-01");
    expect(await laCasa(MARTA, casaN(7))).toMatchObject({ titolo: "Marzo: Chiara Monti ha pagato il 22 febbraio, in agenzia", soldi: [CONSEGNATO], inAnticipo: [] });
  });

  test("consegnato con un'altra consegna, dice chi l'ha ritirato e apre la sua ricevuta", async () => {
    await paga(personaN(7), casaN(7), [["2027-04-01", 91_000]], "910,00");
    il("2027-03-02");
    const ricevuta = await consegna(casaN(7), daDavide("2027-03-01"));
    expect((await laCasa(MARTA, casaN(7)))?.inAnticipo).toMatchObject([
      {
        testo:
          "Aprile: Chiara Monti ha già pagato il 1° marzo, in anticipo. Consegnato in agenzia il 2 marzo: 864,50 €. 910,00 € meno il compenso di ƎE, 45,50 €. Ha ritirato Davide Serra, per tua delega del 1° marzo.",
        ricevuta: { nome: "n.\u00a012/2027" },
        consegna: laSua(ricevuta, 10),
      },
    ]);
  });
});

// Via del Pratello 8, della Glicini: la rappresenta Marta, poi Giorgio.
describe("la casa di una società", () => {
  const GLICINI_SRL = "Glicini Immobiliare S.r.l.";
  beforeAll(async () => {
    il("2027-03-08");
    await creaCasa(prova.pool, 8, { dellaSocieta: true, parziali: true, dal: "2027-03-01" });
    await notte("2027-03-08");
    await paga(personaN(8), casaN(8), [["2027-03-01", 91_000]], "500,00");
    await consegna(casaN(8));
    il("2027-03-09");
    await paga(personaN(8), casaN(8), [["2027-03-01", 41_000]], "410,00");
    await consegna(casaN(8), daDavide("2027-03-09"));
    await aMano(`update rappresentante set al = '2027-03-09' where societa_id = '${GLICINI}' and persona_id = '${idDi("proprietario")}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${GLICINI}', '${idDi("proprietario di un'altra casa")}', '${ID_AGENZIA}', '2027-03-10', 'visura-camerale', '2027-03-10')`);
  });
  const chi = async (email: string) => (await laCasa(email, casaN(8)))?.soldi.map((s) => s.chi);

  test("chi la rappresentava e ha ritirato, o ha dato la delega, si riconosce", async () => {
    il("2027-03-09");
    expect(await chi(MARTA)).toEqual(["L'hai ritirato tu.", "Ha ritirato Davide Serra, per tua delega del 9 marzo."]);
  });

  test("chi la rappresenta dopo legge chi ha ritirato per la società; chi la rappresentava prima niente", async () => {
    il("2027-03-10");
    expect(await chi(GIORGIO)).toEqual([`Ha ritirato Marta Ferri per ${GLICINI_SRL}`, "Ha ritirato Davide Serra, per delega di Marta Ferri del 9 marzo."]);
    expect((await apre(MARTA, `/casa/${casaN(8)}`)).stato).toBe(404);
  });

  test("le due ricevute dicono per chi sono: la società, e chi ha ritirato o dato la delega", async () => {
    const { ricevuta, altre } = (await apre(GIORGIO, `/ricevute?casa=${casaN(8)}`)).dati;
    expect(ricevuta?.testo).toBe(`Consegnati a Davide Serra, per delega di Marta Ferri del 9 marzo 2027, in contanti, in agenzia, martedì 9 marzo 2027. Marta Ferri rappresentava ${GLICINI_SRL}`);
    const diPrima = altre.find((r) => r.titolo.startsWith("Ricevuta della consegna"))?.href ?? "";
    expect((await apre(GIORGIO, diPrima)).dati.ricevuta?.testo).toBe(`Consegnati a ${GLICINI_SRL}, rappresentata da Marta Ferri, in contanti, in agenzia, lunedì 8 marzo 2027.`);
    expect((await apre(MARTA, diPrima)).stato).toBe(404);
  });

  test("Chiara, che paga a parti, non legge le consegne", async () => {
    await conAccount(personaN(8), "chiara.otto@esempio.it");
    const { testo } = await apre("chiara.otto@esempio.it");
    expect(testo).toContain("Marzo è pagato");
    expect(testo).not.toMatch(/consegnat|ritirat|compenso|Davide|475,00|389,50/i);
  });

  test("in «Le mie case» i soldi della società aspettano chi la rappresenta oggi", async () => {
    await paga(personaN(8), casaN(8), [["2027-04-01", 91_000]], "910,00");
    const { gruppi } = (await apre(GIORGIO)).dati;
    expect(gruppi.flatMap((g) => g.case).find((c) => c.id === casaN(8))?.stato).toBe("Pagato, consegnato il 9 marzo. I soldi di aprile ti aspettano in agenzia.");
  });
});

describe("un compenso tolto, o che prende tutto", () => {
  beforeAll(() => il("2027-02-17"));

  // Via del Pratello 10: ƎE rinuncia al compenso di febbraio sul primo acconto. Sul secondo il conto lo sa già, e la frase
  // non può dire che è stato trattenuto.
  test("tolto con il primo acconto, sul secondo non si dice «già trattenuto»", async () => {
    await creaCasa(prova.pool, 10, { parziali: true, regola: { come: "fisso", valore: 5_000, iva: "compresa" } });
    await notte("2027-02-17");
    await paga(personaN(10), casaN(10), [["2027-02-01", 91_000]], "500,00");
    await consegna(casaN(10), { corretto: { "2027-02-01": { compenso: "0,00", motivo: "omaggio di febbraio" } } });
    await paga(personaN(10), casaN(10), [["2027-02-01", 41_000]], "300,00");
    const SENZA = "Senza il compenso di ƎE.";
    const conti = async () => (await laCasa(MARTA, casaN(10)))?.soldi.map((s) => s.conto);
    const primo = `${SENZA} Il calcolo dava 50,00 €. Perché: omaggio di febbraio.`;
    expect(await conti()).toEqual([primo, SENZA]);
    await consegna(casaN(10));
    expect(await conti()).toEqual([primo, SENZA]);
    expect((await apre(MARTA, `/ricevute?casa=${casaN(10)}`)).dati.ricevuta?.righe).toEqual([{ nome: "Febbraio 2027", valore: "300,00 €", conto: SENZA }]);
  });

  // Via del Pratello 11: febbraio intero e 80,00 € di marzo, con un compenso fisso di 100,00 € al mese.
  test("un mese andato tutto al compenso: anche la ricevuta dice quanto era", async () => {
    await creaCasa(prova.pool, 11, { parziali: true, regola: { come: "fisso", valore: 10_000, iva: "compresa" } });
    await notte("2027-02-17");
    await paga(personaN(11), casaN(11), [["2027-02-01", 91_000], ["2027-03-01", 91_000]], "990,00");
    await consegna(casaN(11));
    expect((await apre(MARTA, `/ricevute?casa=${casaN(11)}&mese=2027-02`)).dati.ricevuta?.righe).toEqual([
      { nome: "Febbraio 2027", valore: "810,00 €", conto: "910,00 € meno il compenso di ƎE, 100,00 €." },
      { nome: "Marzo 2027", valore: "0,00 €", conto: "80,00 € meno il compenso di ƎE, 80,00 €." },
    ]);
  });
});

// Via del Pratello 12 e 13: soldi arrivati a fine mese, o in ritardo, che aspettano ancora quando il mese è cambiato.
describe("i soldi di un mese passato, non ancora ritirati", () => {
  const CONTO = "910,00 € meno il compenso di ƎE, 45,50 €.";
  const PASSA = " Passa quando vuoi, negli orari di apertura.";
  const riga = async (email: string, n: number) => (await apre(email)).dati.gruppi.flatMap((g) => g.case).find((c) => c.id === casaN(n))?.stato;
  beforeAll(async () => {
    il("2027-02-26");
    for (const n of [12, 13]) await creaCasa(prova.pool, n, { parziali: true });
    await prova.pool.query("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(12), idDi("coproprietario"), ID_AGENZIA]);
    await prova.pool.query(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id) values ($1, $2, $3, $3, '2020-01-02', 'banco', $4)`,
      [incaricoN(12), ID_AGENZIA, idDi("coproprietario"), idDi("operatore")],
    );
    await notte("2027-02-26");
    await paga(personaN(12), casaN(12), [["2027-02-01", 91_000]], "910,00");
    await notte("2027-03-01");
    il("2027-03-01");
  });

  test("aspettano ancora, e la pagina non dice che non c'è niente da fare", async () => {
    expect(await laCasa(MARTA, casaN(12))).toMatchObject({
      titolo: "Marzo: Chiara Monti paga entro venerdì 5",
      calma: null,
      soldi: [{ frase: `Febbraio: 864,50 € ti aspettano in agenzia dal 26 febbraio.${PASSA}`, conto: CONTO }],
      consegna: { frase: "Quando Chiara Monti ha pagato, ritiri 864,50 € in agenzia. Ti avvisiamo noi." },
      inAnticipo: [],
    });
    expect(await riga(MARTA, 12)).toBe("Chiara Monti paga entro venerdì 5. I soldi di febbraio ti aspettano in agenzia.");
    expect((await laCasa(PAOLO, casaN(12)))?.soldi).toEqual([{ frase: "Febbraio: 864,50 € aspettano Marta Ferri in agenzia dal 26 febbraio.", conto: CONTO }]);
    expect(await riga(PAOLO, 12)).toBe("Chiara Monti paga entro venerdì 5. I soldi di febbraio aspettano Marta Ferri in agenzia.");
  });

  test("con il bonifico si dice che arriva", async () => {
    await prova.pool.query("update casa set consegna_preferita = 'bonifico' where id = $1", [casaN(12)]);
    expect((await laCasa(MARTA, casaN(12)))?.soldi).toEqual([{ frase: "Febbraio: ƎE ti manda 864,50 € con bonifico entro l'8 marzo. Non devi fare nulla.", conto: CONTO }]);
    expect(await riga(MARTA, 12)).toBe("Chiara Monti paga entro venerdì 5. I soldi di febbraio arrivano con bonifico.");
    await prova.pool.query("update casa set consegna_preferita = null where id = $1", [casaN(12)]);
  });

  test("chi abita la casa non ne legge niente", async () => {
    await conAccount(personaN(12), "chiara.dodici@esempio.it");
    const { testo, dati } = await apre("chiara.dodici@esempio.it");
    expect(dati.casa).toMatchObject({ titolo: "Marzo: paghi entro venerdì 5", soldi: [], inAnticipo: [] });
    expect(testo).not.toMatch(/864,50|45,50|aspett|2027-02-01/);
    // Il mese passato non esce nemmeno dal guardiano.
    const [letta] = await prova.db.select({ lette: leCaseInSql("2027-03-01") }).from(persona).where(eq(persona.id, personaN(12)));
    expect(letta && leCaseDelCliente(letta.lette, personaN(12), "2027-03-01").case.map((c) => c.daPrima)).toEqual([[]]);
  });

  test("pagato anche marzo, ogni riga dice il suo mese e «Passa quando vuoi» si legge una volta", async () => {
    il("2027-03-03");
    await paga(personaN(12), casaN(12), [["2027-03-01", 91_000]], "910,00");
    expect((await laCasa(MARTA, casaN(12)))?.soldi).toEqual([
      { frase: "Febbraio: 864,50 € ti aspettano in agenzia dal 26 febbraio.", conto: CONTO },
      { frase: `Marzo: 864,50 € ti aspettano in agenzia dal 3 marzo.${PASSA}`, conto: CONTO },
    ]);
    expect(await riga(MARTA, 12)).toBe("Chiara Monti ha pagato il 3 marzo, in agenzia. I soldi di febbraio e marzo ti aspettano in agenzia.");
  });

  test("ritirato solo marzo, febbraio aspetta ancora; ritirato anche febbraio, resta in «Ricevute»", async () => {
    il("2027-03-04");
    await consegna(casaN(12), { quali: (incassi) => incassi.filter((i) => i.giorno === "2027-03-03") });
    expect((await laCasa(MARTA, casaN(12)))?.soldi.map((s) => s.frase)).toEqual([
      `Febbraio: 864,50 € ti aspettano in agenzia dal 26 febbraio.${PASSA}`,
      "Marzo: consegnato in agenzia il 4 marzo: 864,50 €.",
    ]);
    await consegna(casaN(12));
    expect((await laCasa(MARTA, casaN(12)))?.soldi.map((s) => s.frase)).toEqual(["Consegnato in agenzia il 4 marzo: 864,50 €."]);
    expect(await riga(MARTA, 12)).toBe("Pagato il 3 marzo, consegnato il 4 marzo");
    expect((await apre(MARTA, `/ricevute?casa=${casaN(12)}&mese=2027-02`)).dati.ricevuta).toMatchObject({ importo: "864,50 €", titolo: expect.stringContaining("della consegna") as string });
  });

  test("un acconto già ritirato non torna: di febbraio si legge solo ciò che aspetta, con il compenso che manca", async () => {
    il("2027-02-26");
    await paga(personaN(13), casaN(13), [["2027-02-01", 91_000]], "500,00");
    await consegna(casaN(13));
    il("2027-03-04");
    await paga(personaN(13), casaN(13), [["2027-02-01", 41_000]], "410,00");
    expect((await laCasa(MARTA, casaN(13)))?.soldi).toEqual([
      { frase: `Febbraio: 389,50 € ti aspettano in agenzia dal 4 marzo.${PASSA}`, conto: "410,00 € meno il compenso di ƎE, 20,50 €." },
    ]);
  });

  test("anche se l'affitto è finito, o chi l'ha pagato non abita più lì", async () => {
    await aMano(`update locazione set al = '2027-03-04' where id = '${locazioneN(13)}'`);
    il("2027-03-05");
    expect(await laCasa(MARTA, casaN(13))).toMatchObject({
      titolo: "Oggi la casa non è in affitto",
      calma: null,
      soldi: [{ frase: `Febbraio: 389,50 € ti aspettano in agenzia dal 4 marzo.${PASSA}` }],
    });
    expect(await riga(MARTA, 13)).toBe("Oggi la casa non è in affitto. I soldi di febbraio ti aspettano in agenzia.");
  });

  test("un mese dell'anno prima si legge con l'anno", async () => {
    il("2028-01-03");
    expect((await laCasa(MARTA, casaN(13)))?.soldi[0]?.frase).toBe(`Febbraio 2027: 389,50 € ti aspettano in agenzia dal 4 marzo.${PASSA}`);
    il("2027-03-06");
  });

  // Via del Pratello 21: i soldi di dicembre, gennaio e febbraio sono ancora tutti in agenzia.
  test("con più di due mesi, «Le mie case» dice quanti sono; nella casa ognuno ha la sua riga", async () => {
    await creaCasa(prova.pool, 21, { dal: "2026-12-01", attivaDal: "2026-12-01" });
    for (const mese of ["2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"]) await notte(mese);
    await paga(personaN(21), casaN(21), [["2026-12-01", 91_000], ["2027-01-01", 91_000], ["2027-02-01", 91_000]], "2.730,00");
    expect(await riga(MARTA, 21)).toMatch(/^Non ancora pagato: .+\. I soldi di 3 mesi ti aspettano in agenzia\.$/);
    expect((await laCasa(MARTA, casaN(21)))?.soldi.map((s) => s.frase.split(":")[0])).toEqual(["Dicembre 2026", "Gennaio", "Febbraio"]);
  });
});

// La cifra che aspetta deve essere quella che Sara dà al banco, anche dopo un compenso corretto (Via del Pratello 14–19).
describe("la pagina e il banco dicono la stessa cifra", () => {
  const FEB = "2027-02-01";
  const MAR = "2027-03-01";
  const inPagina = async (n: number) => (await laCasa(MARTA, casaN(n)))?.soldi ?? [];
  beforeAll(async () => {
    il("2027-02-08");
    const fisso = { come: "fisso", valore: 5_000, iva: "compresa" } as const;
    for (const n of [14, 15, 16, 17]) await creaCasa(prova.pool, n, { parziali: true });
    for (const n of [18, 19]) await creaCasa(prova.pool, n, { parziali: true, regola: fisso });
    await notte("2027-02-08");
  });

  // Contano il compenso calcolato e quello trattenuto, il più alto; e una consegna di due acconti conta una volta.
  test.each([
    [14, "abbassato", ["500,00"], "10,00", "389,50 €", 38_950],
    [15, "alzato", ["500,00"], "40,00", "404,50 €", 40_450],
    [16, "alzato, su due acconti consegnati insieme", ["300,00", "200,00"], "40,00", "404,50 €", 40_450],
  ])("in Via del Pratello %i, con il compenso %s", async (n, _come, acconti, compenso, cifra, netto) => {
    let manca = 91_000;
    for (const acconto of acconti) {
      await paga(personaN(n), casaN(n), [[FEB, manca]], acconto);
      manca -= Number.parseInt(acconto, 10) * 100;
    }
    await consegna(casaN(n), { corretto: { [FEB]: { compenso, motivo: "chiavi nuove" } } });
    await paga(personaN(n), casaN(n), [[FEB, manca]], "410,00");
    expect((await inPagina(n)).at(-1)?.frase).toBe(`${cifra} ti aspettano in agenzia dall'8 febbraio. Passa quando vuoi, negli orari di apertura.`);
    expect(await alBanco(n)).toBe(netto);
  });

  test("«Passa quando vuoi» sta su ciò che aspetta anche quando l'ultimo incasso è già ritirato; il giorno è quello dell'ultima consegna", async () => {
    await paga(personaN(17), casaN(17), [[FEB, 91_000]], "500,00");
    il("2027-02-09");
    await paga(personaN(17), casaN(17), [[FEB, 41_000]], "410,00");
    await consegna(casaN(17), { quali: (incassi) => incassi.filter((i) => i.giorno === "2027-02-09") });
    expect((await inPagina(17))[0]?.frase).toBe("475,00 € ti aspettano in agenzia dall'8 febbraio. Passa quando vuoi, negli orari di apertura.");
    expect(await alBanco(17)).toBe(47_500);
    il("2027-02-10");
    await consegna(casaN(17));
    expect((await apre(MARTA)).dati.gruppi[0]?.case.find((c) => c.id === casaN(17))?.stato).toBe("Pagato, consegnato il 10 febbraio");
  });

  test("un mese andato tutto al compenso dice perché; chi ha ritirato il resto si legge sul mese in anticipo", async () => {
    for (const n of [18, 19]) {
      await paga(personaN(n), casaN(n), [[FEB, 91_000], [MAR, 91_000]], "1.820,00");
      await consegna(casaN(n), { corretto: { [FEB]: { compenso: "910,00", motivo: "arretrati di gennaio" } }, ...(n === 19 && daDavide("2027-02-08")) });
    }
    const andati = "910,00 € sono andati tutti al compenso di ƎE, il 10 febbraio.";
    const casa = await laCasa(MARTA, casaN(18));
    expect(casa?.soldi).toMatchObject([{ frase: andati, conto: "Il calcolo dava 50,00 €. Perché: arretrati di gennaio." }]);
    expect(casa?.inAnticipo[0]?.testo).toMatch(/Consegnato in agenzia il 10 febbraio: 860,00 €\..* L'hai ritirato tu\.$/);
    expect((await laCasa(MARTA, casaN(19)))?.inAnticipo[0]?.testo).toMatch(/ Ha ritirato Davide Serra, per tua delega dell'8 febbraio\.$/);
  });
});

// Via del Pratello 9: dicembre 2027 e gennaio 2028 pagati insieme a gennaio, e consegnati insieme.
describe("una consegna a cavallo di due anni", () => {
  test("si trova in tutti e due gli anni, e l'anno aperto ha solo i suoi mesi", async () => {
    il("2027-12-01");
    await creaCasa(prova.pool, 9, { dal: "2027-12-01", attivaDal: "2027-12-01" });
    await notte("2027-12-01");
    await notte("2028-01-01");
    il("2028-01-10");
    await paga(personaN(9), casaN(9), [["2027-12-01", 91_000], ["2028-01-01", 91_000]], "1.820,00");
    il("2028-01-11");
    const ricevuta = await consegna(casaN(9));
    const anno = async (quale: string) => (await apre(MARTA, `/ricevute?casa=${casaN(9)}&anno=${quale}`)).dati;
    for (const [quale, mese] of [["2027", "Dicembre"], ["2028", "Gennaio"]] as const) {
      const dati = await anno(quale);
      expect(dati.anni).toEqual([{ anno: "2028", scelto: quale === "2028" }, { anno: "2027", scelto: quale === "2027" }]);
      expect(dati.mesi.map((m) => m.nome)).toEqual([mese]);
      expect(dati.ricevuta).toMatchObject({ id: ricevuta, titolo: "Ricevuta della consegna n.\u00a01/2028", righe: [{ nome: "Dicembre 2027" }, { nome: "Gennaio 2028" }] });
      expect(dati.altre).toMatchObject([{ titolo: "Ricevuta del canone n.\u00a01/2028" }]);
    }
  });

  // Accanto a quella della consegna «del canone» distingue due numeri uguali di Connetto: il foglio di carta si distingue da sé.
  test("una ricevuta di carta si chiama allo stesso modo, prima e dopo la consegna", async () => {
    await creaCasa(prova.pool, 20, { dal: "2028-01-01" });
    await notte("2028-01-11");
    await paga(personaN(20), casaN(20), [["2028-01-01", 91_000]], "910,00", { giorno: "2028-01-10", numero: "12", blocchetto: "B" });
    const ricevute = async () => (await apre(MARTA, `/ricevute?casa=${casaN(20)}`)).dati;
    const titolo = "Ricevuta di carta n.\u00a012 del blocchetto B";
    expect((await ricevute()).ricevuta?.titolo).toBe(titolo);
    await consegna(casaN(20));
    expect((await ricevute()).altre.map((r) => r.titolo)).toEqual([titolo]);
  });

  test("si leggono per intero solo le ricevute dell'anno aperto", () => {
    const voce = (id: string, mesi: string[]) => ({ di: "canone" as const, id, casaId: "c", locazioneId: "l", personaId: null, societaId: null, carta: false, mesi });
    const voci = [voce("gennaio", ["2027-01-01"]), voce("a cavallo", ["2026-12-01", "2027-01-01"]), voce("novembre", ["2026-11-01"])];
    const quali = (q: string) => annoAperto({ case: [], voci }, new URLSearchParams(q))?.voci.map((v) => v.id);
    expect(quali("anno=2027")).toEqual(["gennaio", "a cavallo"]);
    expect(quali("anno=2026")).toEqual(["a cavallo", "novembre"]);
  });

  test("ogni casa ha il suo posto nella scelta, con le sue ricevute soltanto", async () => {
    const { dati } = await apre(MARTA, `/ricevute?casa=${casaN(4)}`);
    expect(dati.case.filter((c) => c.scelta).map((c) => c.id)).toEqual([casaN(4)]);
    expect(new Set(dati.case.map((c) => c.id)).size).toBe(dati.case.length);
    expect(dati.case.map((c) => c.id)).toEqual(expect.arrayContaining([ID_TIGLI, casaN(2), casaN(9)]));
    expect(dati.case.map((c) => c.id)).not.toContain(casaN(8));
    expect([dati.ricevuta?.importo, ...dati.altre.map((r) => r.testo)]).toEqual(["864,50 €", "410,00 € ricevuti il 10 febbraio 2027", "500,00 € ricevuti il 9 febbraio 2027"]);
  });
});

// Via del Pratello 22, 23 e 24: le sole case di Ugo Riva. Che cosa aspetta quando non è il mese dell'affitto di oggi.
describe("un affitto che finisce, un mese in anticipo, un acconto andato al compenso", () => {
  const UGO = "ugo.riva@esempio.it";
  const [DIC, GEN, FEB, MAR, APR] = ["2028-12-01", "2029-01-01", "2029-02-01", "2029-03-01", "2029-04-01"] as const;
  const NIENTE = "Per ora non devi fare nulla.";
  const PASSA = " Passa quando vuoi, negli orari di apertura.";
  const leMieCase = async () => {
    const { calma, gruppi } = (await apre(UGO)).dati;
    return { calma, stati: gruppi.flatMap((g) => g.case.map((c) => c.stato)) };
  };
  const frasi = async (n: number) => (await laCasa(UGO, casaN(n)))?.soldi.map((s) => s.frase);
  // Il nuovo affitto di una casa: Nora Bassi, 1.000,00 € entro il 20.
  const entraNora = async (n: number, dal: string) => {
    const locazione = locazioneN(n + 1000);
    await prova.pool.query("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, $4, 95000, 5000, 20)", [locazione, casaN(n), ID_AGENZIA, dal]);
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazione, personaN(91), ID_AGENZIA, dal]);
  };
  beforeAll(async () => {
    il("2028-12-20");
    await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $3, 'Ugo', 'Riva'), ($2, $3, 'Nora', 'Bassi')", [personaN(90), personaN(91), ID_AGENZIA]);
    await conAccount(personaN(90), UGO);
    const sua = { proprietario: personaN(90), parziali: true, dal: DIC, attivaDal: DIC };
    await creaCasa(prova.pool, 22, sua);
    await creaCasa(prova.pool, 23, { ...sua, regola: { come: "fisso", valore: 6_000, iva: "compresa" } });
    await notte("2028-12-20");
    // Il primo acconto di dicembre va tutto al compenso, e da solo non si consegna.
    await paga(personaN(23), casaN(23), [[DIC, 91_000]], "40,00");
    il("2029-01-02");
    await notte("2029-01-02");
  });

  test("un mese passato andato tutto al compenso non aspetta nessuno", async () => {
    expect(await leMieCase()).toEqual({ calma: NIENTE, stati: ["Chiara Monti paga entro venerdì 5", "Chiara Monti paga entro venerdì 5"] });
    expect(await laCasa(UGO, casaN(23))).toMatchObject({
      calma: NIENTE,
      soldi: [{ frase: "Dicembre 2028: 40,00 € vanno tutti al compenso di ƎE: da consegnare non resta niente." }],
    });
  });

  test("«Le mie case» nomina i mesi che aspettano, con l'anno se è un altro, e non dice che non c'è niente da fare", async () => {
    await paga(personaN(22), casaN(22), [[DIC, 91_000]], "910,00");
    expect(await leMieCase()).toEqual({ calma: null, stati: ["Chiara Monti paga entro venerdì 5. I soldi di dicembre 2028 ti aspettano in agenzia.", "Chiara Monti paga entro venerdì 5"] });
    il("2029-01-03");
    await paga(personaN(22), casaN(22), [[GEN, 91_000]], "910,00");
    expect((await leMieCase()).stati[0]).toBe("Chiara Monti ha pagato il 3 gennaio, in agenzia. I soldi di dicembre 2028 e gennaio ti aspettano in agenzia.");
    await consegna(casaN(22));
  });

  test("l'ultimo giorno l'affitto è ancora in corso; dal giorno dopo si legge tutto ciò che aspetta, anche di questo mese e del prossimo", async () => {
    il("2029-02-03");
    await notte("2029-02-03");
    await paga(personaN(22), casaN(22), [[FEB, 91_000]], "910,00");
    il("2029-02-04");
    await paga(personaN(22), casaN(22), [[MAR, 91_000]], "910,00");
    await aMano(`update locazione set al = '2029-02-14' where id = '${locazioneN(22)}'`);
    il("2029-02-14");
    expect((await laCasa(UGO, casaN(22)))?.titolo).toBe("Febbraio: Chiara Monti ha pagato il 3 febbraio, in agenzia");
    il("2029-02-15");
    expect(await laCasa(UGO, casaN(22))).toMatchObject({
      titolo: "Oggi la casa non è in affitto",
      calma: null,
      soldi: [
        { frase: "Febbraio: 864,50 € ti aspettano in agenzia dal 3 febbraio." },
        { frase: `Marzo: 864,50 € ti aspettano in agenzia dal 4 febbraio.${PASSA}` },
      ],
    });
    expect((await leMieCase()).stati[0]).toBe("Oggi la casa non è in affitto. I soldi di febbraio e marzo ti aspettano in agenzia.");
    expect(await alBanco(22)).toBe(172_900);
  });

  test("con un affitto nuovo nello stesso mese i soldi di prima restano, e il mese si nomina una volta", async () => {
    await consegna(casaN(22), { quali: (incassi) => incassi.filter((i) => i.giorno === "2029-02-04") });
    await entraNora(22, "2029-02-15");
    await notte("2029-02-15");
    expect(await laCasa(UGO, casaN(22))).toMatchObject({
      titolo: "Febbraio: Nora Bassi paga entro martedì 20",
      soldi: [{ frase: `Febbraio: 864,50 € ti aspettano in agenzia dal 3 febbraio.${PASSA}` }],
    });
    il("2029-02-16");
    await paga(personaN(91), casaN(22), [[FEB, 100_000]], "1.000,00");
    for (const giorno of ["2029-02-16", "2029-03-01"]) {
      il(giorno);
      await notte(giorno);
      expect(await frasi(22)).toEqual(["Febbraio: 864,50 € ti aspettano in agenzia dal 3 febbraio.", `Febbraio: 950,00 € ti aspettano in agenzia dal 16 febbraio.${PASSA}`]);
      expect((await leMieCase()).stati[0]).toMatch(/\. I soldi di febbraio ti aspettano in agenzia\.$/);
    }
    expect(await alBanco(22)).toBe(181_450);
    await consegna(casaN(22));
  });

  test("pagato solo il mese che viene: aspetta anche quello", async () => {
    il("2029-03-02");
    await creaCasa(prova.pool, 24, { proprietario: personaN(90), dal: MAR, attivaDal: MAR });
    await notte("2029-03-02");
    expect((await leMieCase()).calma).toBe(NIENTE);
    expect((await laCasa(UGO, casaN(24)))?.calma).toBe(NIENTE);
    await paga(personaN(24), casaN(24), [[APR, 91_000]], "910,00");
    expect(await leMieCase()).toMatchObject({ calma: null, stati: [expect.any(String), expect.any(String), "Chiara Monti paga entro lunedì 5. I soldi di aprile ti aspettano in agenzia."] });
    const casa = await laCasa(UGO, casaN(24));
    expect(casa).toMatchObject({ titolo: "Marzo: Chiara Monti paga entro lunedì 5", calma: null, soldi: [] });
    expect(casa?.inAnticipo[0]?.testo).toContain("864,50 € ti aspettano in agenzia dal 2 marzo.");
  });

  // Via del Pratello 25: aprile pagato in anticipo da chi è andato via, marzo da chi è appena entrato.
  test("i mesi si nominano in ordine, di chiunque siano", async () => {
    il("2029-03-10");
    await creaCasa(prova.pool, 25, { proprietario: personaN(90), dal: MAR, attivaDal: MAR });
    await notte("2029-03-10");
    await paga(personaN(25), casaN(25), [[MAR, 91_000]], "910,00");
    await consegna(casaN(25));
    await paga(personaN(25), casaN(25), [[APR, 91_000]], "910,00");
    await aMano(`update locazione set al = '2029-03-14' where id = '${locazioneN(25)}'`);
    await entraNora(25, "2029-03-15");
    il("2029-03-15");
    await notte("2029-03-15");
    await paga(personaN(91), casaN(25), [[MAR, 100_000]], "1.000,00");
    expect((await leMieCase()).stati[3]).toBe("Nora Bassi ha pagato il 15 marzo, in agenzia. I soldi di marzo e aprile ti aspettano in agenzia.");
    expect(await alBanco(25)).toBe(181_450);
  });
});
