import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { oggiARoma } from "../src/guardiano/guardiano.server";
import { ilRiepilogo, type CampiDellaConsegna, type DaConsegnare } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, GLICINI, personaN } from "./incassi";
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
async function paga(personaId: string, casaId: string, mesi: [string, number][], importo: string) {
  const modulo = randomUUID();
  const esito = await registraLIncasso(prova.db, sara, { personaId, casaId, modulo }, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), importo }, new Date());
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
  const campi = { incassi: quali(ora.incassi).map((i) => i.id), visto: "", fattura: "12/2027", correzioni, altraPersona: false, nome: "", delegaDel: "", controllata: false, ...altro };
  expect(await registraLaConsegna(prova.db, sara, { casaId, modulo }, { ...campi, visto: ilRiepilogo(ora, campi).visto }, new Date())).toEqual({ esito: "registrato" });
  return (await righe<{ id: string }>("select id from ricevuta where consegna_id = $1", [modulo]))[0]?.id ?? "";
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

  test("di una delega dell'anno prima si dice anche l'anno", async () => {
    await aMano(`update consegna set delega_del = '2026-12-30' where casa_id = '${casaN(2)}'`);
    expect((await laCasa(MARTA, casaN(2)))?.soldi[0]?.chi).toBe("Ha ritirato Davide Serra, per tua delega del 30 dicembre 2026.");
    await aMano(`update consegna set delega_del = '2027-02-04' where casa_id = '${casaN(2)}'`);
  });

  test("una consegna registrata prima che ci fosse la ricevuta si legge uguale, senza un collegamento", async () => {
    await aMano(`delete from ricevuta where id = '${ricevuta}'`);
    const [soldi] = (await laCasa(MARTA, casaN(2)))?.soldi ?? [];
    expect(soldi).toEqual({ frase: "Consegnato in agenzia il 5 febbraio: 895,00 €.", conto: CORRETTO, chi: "Ha ritirato Davide Serra, per tua delega del 4 febbraio." });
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

  test("Chiara, che paga a parti, non legge le consegne", async () => {
    await conAccount(personaN(8), "chiara.otto@esempio.it");
    const { testo } = await apre("chiara.otto@esempio.it");
    expect(testo).toContain("Marzo è pagato");
    expect(testo).not.toMatch(/consegnat|ritirat|compenso|Davide|475,00|389,50/i);
  });
});
