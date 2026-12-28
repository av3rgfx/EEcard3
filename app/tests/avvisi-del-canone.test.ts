import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { confermaIlRicevuto } from "../src/clienti/ricevuto.server";
import { applicaMigrazioni } from "../src/db.server";
import { oggiARoma } from "../src/guardiano/guardiano.server";
import { ilRiepilogo, type CampiDellaConsegna } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { avvisoDelPagamento, avvisoDellArrivo, avvisoDellaConsegna, type MeseNelMessaggio } from "../src/lavoro/avvisi-del-canone";
import { registraLArrivo } from "../src/lavoro/arrivo.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { messaggiFinti, svuotaMessaggiFinti } from "../src/messaggi.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as typst from "../src/typst.server";
import { databaseVuoto } from "./aiuto";
import { cambiaDovePaga, casaN, creaCasa as creaCasaIn, GLICINI, incaricoN, locazioneN, personaN, type Casa } from "./incassi";

// I messaggi «canone pagato» e «canone consegnato» (pezzo 6, sessione 6d; PRODUCT.md §10.5; proposte 8 e 9 del ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md; docs/storie-di-prova.md, «Pezzo 6», storie 1 e 2): chi li
// riceve e quando, mai con un importo, mai due volte. Solo il finto servizio dei messaggi. Via del Pratello, 910,00 € al
// mese entro il 5, dal 1° febbraio 2027.

vi.mock("../src/typst.server", async (originale) => {
  const vero = await originale<typeof typst>();
  return { ...vero, componi: vi.fn(vero.componi) };
});
const componi = vi.mocked(typst.componi);

const MARTA = "marta.ferri@esempio.it";
const PAOLO = "paolo.gentile@esempio.it";
const GIORGIO = "giorgio.valli@esempio.it";
const CHIARA = "chiara.monti@esempio.it";
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";
const REGISTRATO = { esito: "registrato" };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const alle = (quando: string) => vi.setSystemTime(new Date(quando));
const il = (giorno: string) => alle(`${giorno}T09:05:00Z`);
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
const conAccount = (personaId: string, a: { email?: string; cellulare?: string }) =>
  righe("insert into account (tipo, persona_id, email, email_verificata, cellulare, cellulare_verificato) values ('cliente', $1, $2, $3, $4, $5)", [
    personaId,
    a.email ?? `${personaId}@cellulare.invalid`,
    a.email !== undefined,
    a.cellulare ?? null,
    a.cellulare !== undefined,
  ]);
const creaCasa = async (n: number, c: Casa = {}) => {
  await creaCasaIn(prova.pool, n, c);
  await notte(oggiARoma());
};

type Incasso = { casa?: number; chi?: number; modulo?: string; mesi?: [string, number][]; importo?: string; carta?: { giorno: string; numero: string; blocchetto: string } };
const paga = ({ casa = 1, chi = casa, modulo = randomUUID(), mesi = [[FEBBRAIO, 91000]], importo = "910,00", carta }: Incasso = {}) =>
  registraLIncasso(prova.db, sara, { personaId: personaN(chi), casaId: casaN(casa), modulo }, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), importo, ...(carta && { carta }) }, new Date());
type Consegna = Partial<CampiDellaConsegna> & { casa?: number; modulo?: string; quali?: number };
const compila = async ({ casa = 1, quali = 9, modulo = randomUUID(), ...altro }: Consegna) => {
  const letta = await paginaDellaConsegna(prova.db, sara, { casaId: casaN(casa), modulo }, oggiARoma());
  if (!letta || letta.registrata) throw new Error("niente da consegnare");
  const ora = letta.daConsegnare;
  const campi = { incassi: ora.incassi.slice(0, quali).map((i) => i.id), visto: "", fattura: "12/2027", correzioni: {}, altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo: "contanti" as const, contabile: "", conto: "", preferenza: ora.preferenza ?? "agenzia", ...altro };
  return { di: { casaId: casaN(casa), modulo }, campi: { ...campi, visto: ilRiepilogo(ora, campi).visto } };
};
const consegna = async (c: Consegna = {}) => {
  const { di, campi } = await compila(c);
  return registraLaConsegna(prova.db, sara, di, campi, new Date());
};
// Con la contabile già caricata: come si carica è in contabile.test.ts.
const conBonifico = async (c: Consegna = {}): Promise<Consegna> => {
  const [caricata] = await righe<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, '%PDF-finto') returning id", [casaN(c.casa ?? 1), ID_AGENZIA, idDi("operatore")]);
  return { ...c, mezzo: "bonifico", contabile: caricata?.id ?? "" };
};
const DAVIDE = { altraPersona: true, nome: "Davide Serra", delegaDel: "2027-02-02", controllata: true };

// Che cosa è arrivato, e a chi. Ogni lettura svuota la casella.
const arrivati = () => {
  const posta = messaggiFinti().map(({ a, canale, tipo, oggetto, testo }) => ({ a, canale, tipo, oggetto, testo }));
  svuotaMessaggiFinti();
  return posta;
};
const aChi = () => arrivati().map((m) => [m.a, m.tipo]);

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2027-02-03");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDi("operatore")],
  );
  if (!chi) throw new Error("manca Sara");
  sara = chi;
}, 60_000);
// Ogni prova riparte da Via del Pratello 1: Marta la riceve, Paolo la possiede con lei, Chiara Monti ci abita.
beforeEach(async () => {
  il("2027-02-03");
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, consegna, incasso, serie_delle_ricevute, societa cascade;
    delete from account where persona_id::text like '00000000-0000-4000-8000-0000cccc%';
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%';
    update account set fermato_il = null`);
  await creaCasa(1, { parziali: true });
  await prova.pool.query("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), idDi("coproprietario"), ID_AGENZIA]);
  await prova.pool.query(
    `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id) values ($1, $2, $3, $3, '2020-01-02', 'banco', $4)`,
    [incaricoN(1), ID_AGENZIA, idDi("coproprietario"), idDi("operatore")],
  );
  await conAccount(personaN(1), { email: CHIARA });
  svuotaMessaggiFinti();
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("le parole", () => {
  const casa = { via: "Via dei Tigli", civico: "14", interno: null };
  const intero = (mese: string): MeseNelMessaggio => ({ mese, intero: true });
  const parte = (mese: string): MeseNelMessaggio => ({ mese, intero: false });
  const riceve = (mesi: MeseNelMessaggio[], altro = {}) => avvisoDelPagamento({ ...casa, mesi, oggi: "2027-01-12", comeLoRiceve: "in-agenzia", ...altro });

  test("a chi riceve: la frase decisa dall'utente, e come lo riceve", () => {
    expect(riceve([intero("2027-01-01")])).toEqual({
      oggetto: "Canone pagato",
      email: "Il canone di gennaio di Via dei Tigli 14 è pagato: puoi ritirarlo in agenzia.\nLa cifra e la ricevuta sono in Connetto.",
      sms: "Connetto: il canone di gennaio di Via dei Tigli 14 è pagato. Puoi ritirarlo in agenzia.",
    });
    expect(riceve([intero("2027-01-01")], { comeLoRiceve: "con-bonifico" }).sms).toBe("Connetto: il canone di gennaio di Via dei Tigli 14 è pagato. Ti arriverà con bonifico.");
    expect(riceve([intero("2027-01-01")], { comeLoRiceve: "bonifico-alla-societa" }).sms).toBe("Connetto: il canone di gennaio di Via dei Tigli 14 è pagato. Arriverà con bonifico.");
  });

  test("a chi ha pagato, o quando va tutto al compenso: solo il fatto", () => {
    expect(riceve([intero("2027-01-01")], { comeLoRiceve: null })).toEqual({
      oggetto: "Canone pagato",
      email: "Il canone di gennaio di Via dei Tigli 14 è pagato.\nLa cifra e la ricevuta sono in Connetto.",
      sms: "Connetto: il canone di gennaio di Via dei Tigli 14 è pagato.",
    });
  });

  test("se una parte del canone è già sul conto di chi riceve, in agenzia c'è solo il resto (sessione 7e)", () => {
    const frase = (comeLoRiceve: "in-agenzia" | "con-bonifico" | "bonifico-alla-societa") => riceve([intero("2027-01-01")], { comeLoRiceve, soloUnaParte: true });
    expect(frase("in-agenzia").email.split("\n")[0]).toBe("Il canone di gennaio di Via dei Tigli 14 è pagato: in agenzia puoi ritirare la parte pagata a ƎE.");
    expect(frase("con-bonifico").sms).toBe("Connetto: il canone di gennaio di Via dei Tigli 14 è pagato. La parte pagata a ƎE ti arriverà con bonifico.");
    expect(frase("bonifico-alla-societa").sms).toBe("Connetto: il canone di gennaio di Via dei Tigli 14 è pagato. La parte pagata a ƎE arriverà con bonifico.");
  });

  test("sul conto di chi possiede: lo stesso fatto, senza ricevuta; a chi non abita più lì, solo il fatto (sessione 7e)", () => {
    const dice = (mesi: MeseNelMessaggio[], loLegge = true) => avvisoDellArrivo({ ...casa, mesi, oggi: "2027-01-12", loLegge });
    expect(dice([intero("2027-01-01")])).toEqual({
      oggetto: "Canone pagato",
      email: "Il canone di gennaio di Via dei Tigli 14 è pagato.\nLa cifra e chi l'ha confermata sono in Connetto.",
      sms: "Connetto: il canone di gennaio di Via dei Tigli 14 è pagato.",
    });
    expect(dice([parte("2027-01-01")], false)).toEqual({
      oggetto: "Acconto pagato",
      email: "Un acconto per il canone di gennaio di Via dei Tigli 14 è pagato.",
      sms: "Connetto: un acconto per il canone di gennaio di Via dei Tigli 14 è pagato.",
    });
  });

  test("più mesi, un acconto, un mese di un altro anno, un interno", () => {
    const frase = (mesi: MeseNelMessaggio[], altro = {}) => riceve(mesi, altro).email.split("\n")[0];
    expect(frase([intero("2027-01-01"), intero("2027-02-01")])).toBe("Il canone di gennaio e febbraio di Via dei Tigli 14 è pagato: puoi ritirarlo in agenzia.");
    expect(frase([parte("2027-01-01")])).toBe("Un acconto per il canone di gennaio di Via dei Tigli 14 è pagato: puoi ritirarlo in agenzia.");
    expect(riceve([parte("2027-01-01")]).oggetto).toBe("Acconto pagato");
    expect(frase([intero("2026-12-01"), parte("2027-01-01")])).toBe(
      "Il canone di dicembre 2026 e un acconto per gennaio di Via dei Tigli 14 sono pagati: puoi ritirarli in agenzia.",
    );
    expect(frase([intero("2026-12-01"), parte("2027-01-01")], { comeLoRiceve: "con-bonifico" })).toContain(" sono pagati: ti arriveranno con bonifico.");
    expect(frase([intero("2027-01-01")], { interno: "3" })).toBe("Il canone di gennaio di Via dei Tigli 14, int. 3, è pagato: puoi ritirarlo in agenzia.");
  });

  test("consegnato: a chi ha ritirato, e a chi ha dato la delega, che sa a chi dirlo se non l'ha data", () => {
    const dice = (mesi: MeseNelMessaggio[], perDelega: boolean) => avvisoDellaConsegna({ ...casa, mesi, oggi: "2027-01-14", mezzo: "contanti", perDelega });
    expect(dice([intero("2027-01-01")], false)).toEqual({
      oggetto: "Canone consegnato",
      email: "Il canone di gennaio di Via dei Tigli 14 è consegnato: l'hai ritirato in agenzia.\nLa cifra e la ricevuta sono in Connetto.",
      sms: "Connetto: il canone di gennaio di Via dei Tigli 14 è consegnato. L'hai ritirato in agenzia.",
    });
    expect(dice([intero("2027-01-01")], true)).toEqual({
      oggetto: "Canone consegnato",
      email:
        "Il canone di gennaio di Via dei Tigli 14 è consegnato: l'ha ritirato in agenzia chi ha la tua delega.\nChi l'ha ritirato, la cifra e la ricevuta sono in Connetto. Se non hai dato una delega, chiama l'agenzia.",
      sms: "Connetto: il canone di gennaio di Via dei Tigli 14 è consegnato in agenzia a chi ha la tua delega. Se non l'hai data, chiama l'agenzia.",
    });
    // Fino a 160 lettere è un SMS solo: con l'indirizzo della storia 2 deve bastare.
    const { sms } = avvisoDellaConsegna({ via: "Via del Pratello", civico: "12", interno: "2", mesi: [intero("2027-09-01")], oggi: "2027-09-14", mezzo: "contanti", perDelega: true });
    expect(sms.length).toBeLessThanOrEqual(160);
    expect(dice([parte("2027-01-01")], false)).toMatchObject({ oggetto: "Acconto consegnato" });
    expect(dice([intero("2027-01-01"), parte("2027-02-01")], false).sms).toBe(
      "Connetto: il canone di gennaio e un acconto per febbraio di Via dei Tigli 14 sono consegnati. Li hai ritirati in agenzia.",
    );
  });

  test("con bonifico: è inviato, non ancora consegnato, e si dice quando arriva e come si conferma", () => {
    const dice = (mesi: MeseNelMessaggio[]) => avvisoDellaConsegna({ ...casa, mesi, oggi: "2027-01-14", mezzo: "bonifico", perDelega: false });
    expect(dice([intero("2027-01-01")])).toEqual({
      oggetto: "Canone inviato",
      email:
        "Il canone di gennaio di Via dei Tigli 14 è inviato con bonifico: di solito arriva entro il giorno lavorativo dopo.\nQuando vedi il bonifico sul conto, premi «Ricevuto» in Connetto: lì trovi anche la cifra e la contabile.",
      sms: "Connetto: il canone di gennaio di Via dei Tigli 14 è inviato con bonifico. Quando lo vedi sul conto, confermalo in Connetto.",
    });
    expect(dice([intero("2027-01-01"), parte("2027-02-01")])).toMatchObject({
      oggetto: "Canone inviato",
      email: expect.stringMatching(/^Il canone di gennaio e un acconto per febbraio di Via dei Tigli 14 sono inviati con bonifico: di solito arrivano entro /) as string,
      sms: "Connetto: il canone di gennaio e un acconto per febbraio di Via dei Tigli 14 sono inviati con bonifico. Quando lo vedi sul conto, confermalo in Connetto.",
    });
    expect(dice([parte("2027-01-01")]).oggetto).toBe("Acconto inviato");
    // Un SMS solo: 160 lettere, e nessuna fuori dall'alfabeto degli SMS (con «» diventerebbero due).
    const { sms } = avvisoDellaConsegna({ via: "Via del Pratello", civico: "12", interno: "2", mesi: [intero("2027-09-01")], oggi: "2027-09-14", mezzo: "bonifico", perDelega: false });
    expect(sms.length).toBeLessThanOrEqual(160);
    expect(sms).not.toMatch(/[«»’]/);
  });
});

describe("«canone pagato»", () => {
  test("subito a chi ha pagato e a chi lo riceve, senza cifre; a chi possiede con lui e all'operatore niente", async () => {
    expect(await paga()).toEqual(REGISTRATO);
    const posta = arrivati();
    expect(posta).toEqual([
      { a: CHIARA, canale: "email", tipo: "canone-pagato", oggetto: "Canone pagato", testo: "Il canone di febbraio di Via del Pratello 1, int. 2, è pagato.\nLa cifra e la ricevuta sono in Connetto." },
      {
        a: MARTA,
        canale: "email",
        tipo: "canone-pagato",
        oggetto: "Canone pagato",
        testo: "Il canone di febbraio di Via del Pratello 1, int. 2, è pagato: puoi ritirarlo in agenzia.\nLa cifra e la ricevuta sono in Connetto.",
      },
    ]);
    expect(JSON.stringify(posta)).not.toMatch(/€|910|864|45,50|http/);
  });

  test("lo stesso modulo dieci volte insieme, e poi ancora: un messaggio solo a ognuno", async () => {
    const modulo = randomUUID();
    expect(await Promise.all(Array.from({ length: 10 }, () => paga({ modulo })))).toEqual(Array.from({ length: 10 }, () => REGISTRATO));
    expect(aChi()).toEqual([[CHIARA, "canone-pagato"], [MARTA, "canone-pagato"]]);
    expect(await paga({ modulo })).toEqual(REGISTRATO);
    expect(aChi()).toEqual([]);
  });

  test("ciò che non si registra non manda niente: già pagato, importo sbagliato, foglio non riuscito", async () => {
    expect(await paga({ importo: "2.000,00" })).toMatchObject({ esito: "impedito" });
    componi.mockRejectedValueOnce(new typst.TypstNonRiuscito("TYPST_USCITA"));
    expect(await paga()).toMatchObject({ esito: "senza-ricevuta" });
    expect(aChi()).toEqual([]);
    expect(await paga()).toEqual(REGISTRATO);
    expect(arrivati()).toHaveLength(2);
    expect(await paga()).toMatchObject({ esito: "gia-pagato" });
    expect(aChi()).toEqual([]);
  });

  test("un acconto che va tutto al compenso, e poi il resto: a chi riceve si dice di passare solo quando c'è qualcosa", async () => {
    await creaCasa(2, { parziali: true, regola: { come: "fisso", valore: 6000, iva: "compresa" } });
    await paga({ casa: 2, importo: "40,00" });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual(["Un acconto per il canone di febbraio di Via del Pratello 2, int. 2, è pagato."]);
    await paga({ casa: 2, mesi: [[FEBBRAIO, 87000]], importo: "870,00" });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual(["Il canone di febbraio di Via del Pratello 2, int. 2, è pagato: puoi ritirarlo in agenzia."]);
  });

  test("un acconto che va tutto al compenso, con un altro mese che aspetta: di questo si dice solo che è pagato", async () => {
    await creaCasa(2, { parziali: true, regola: { come: "fisso", valore: 6000, iva: "compresa" } });
    await paga({ casa: 2 });
    svuotaMessaggiFinti();
    await paga({ casa: 2, mesi: [[MARZO, 91000]], importo: "40,00" });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual(["Un acconto per il canone di marzo di Via del Pratello 2, int. 2, è pagato."]);
  });

  // In contanti si consegna fino a 4.999,99 €: da lì in su arriva con bonifico, anche a chi ritira in agenzia (sessione 6e).
  test.each([
    ["4.999,99", "2.499,99", " puoi ritirarlo in agenzia."],
    ["5.000,00", "2.500,00", " ti arriverà con bonifico."],
  ])("se aspettano %s €", async (_tutto, secondo, come) => {
    await creaCasa(2, { parziali: true, canone: 600000, oneri: 0, nonTrattenuto: true });
    await paga({ casa: 2, mesi: [[FEBBRAIO, 600000]], importo: "2.500,00" });
    svuotaMessaggiFinti();
    il("2027-02-04");
    await paga({ casa: 2, mesi: [[FEBBRAIO, 350000]], importo: secondo });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual([`Un acconto per il canone di febbraio di Via del Pratello 2, int. 2, è pagato:${come}`]);
  });

  test("conta tutto ciò che aspetta nella casa, non solo i mesi pagati adesso", async () => {
    await creaCasa(2, { parziali: true, canone: 300000, oneri: 0, nonTrattenuto: true });
    await paga({ casa: 2, mesi: [[FEBBRAIO, 300000]], importo: "3.000,00" });
    expect(arrivati().at(-1)).toMatchObject({ testo: expect.stringContaining(": puoi ritirarlo in agenzia.") as string });
    il("2027-02-04");
    await paga({ casa: 2, mesi: [[MARZO, 300000]], importo: "3.000,00" });
    expect(arrivati().at(-1)).toMatchObject({ testo: expect.stringContaining("Il canone di marzo di Via del Pratello 2, int. 2, è pagato: ti arriverà con bonifico.") as string });
  });

  test("da 5.000 € in su, per la casa di una società non si dice «ti»", async () => {
    await creaCasa(3, { dellaSocieta: true, parziali: true, canone: 600000, oneri: 0, nonTrattenuto: true });
    await paga({ casa: 3, mesi: [[FEBBRAIO, 600000]], importo: "3.000,00" });
    svuotaMessaggiFinti();
    il("2027-02-04");
    await paga({ casa: 3, mesi: [[FEBBRAIO, 300000]], importo: "3.000,00" });
    expect(arrivati().at(-1)).toMatchObject({ testo: expect.stringContaining("è pagato: arriverà con bonifico.") as string });
  });

  test("senza la regola del compenso il banco non può consegnare: si dice solo che è pagato", async () => {
    await creaCasa(2, { senzaRegola: true });
    await paga({ casa: 2 });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual(["Il canone di febbraio di Via del Pratello 2, int. 2, è pagato."]);
  });

  test("chi preferisce il bonifico legge che arriverà così", async () => {
    await prova.pool.query("update casa set consegna_preferita = 'bonifico'");
    await paga();
    expect(arrivati().at(-1)).toMatchObject({ a: MARTA, testo: expect.stringContaining("è pagato: ti arriverà con bonifico.") as string });
  });

  test("con il bonifico si dice anche da 5.000 € in su: il limite è solo dei contanti", async () => {
    await creaCasa(2, { parziali: true, canone: 600000, oneri: 0, nonTrattenuto: true });
    await prova.pool.query("update casa set consegna_preferita = 'bonifico'");
    await paga({ casa: 2, mesi: [[FEBBRAIO, 600000]], importo: "3.000,00" });
    svuotaMessaggiFinti();
    il("2027-02-04");
    await paga({ casa: 2, mesi: [[FEBBRAIO, 300000]], importo: "3.000,00" });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual(["Il canone di febbraio di Via del Pratello 2, int. 2, è pagato: ti arriverà con bonifico."]);
  });

  test("con il bonifico, per la casa di una società non si dice «ti»: i soldi arrivano a lei", async () => {
    await creaCasa(3, { dellaSocieta: true });
    await prova.pool.query("update casa set consegna_preferita = 'bonifico'");
    await paga({ casa: 3 });
    expect(arrivati().at(-1)).toMatchObject({ a: MARTA, testo: expect.stringContaining("è pagato: arriverà con bonifico.") as string });
  });

  test("due mesi con un incasso: un messaggio solo", async () => {
    await paga({ mesi: [[FEBBRAIO, 91000], [MARZO, 91000]], importo: "1.500,00" });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual([
      "Il canone di febbraio e un acconto per marzo di Via del Pratello 1, int. 2, sono pagati.",
      "Il canone di febbraio e un acconto per marzo di Via del Pratello 1, int. 2, sono pagati: puoi ritirarli in agenzia.",
    ]);
  });

  test("con una ricevuta di carta, quando l'operatore la segna", async () => {
    expect(await paga({ carta: { giorno: "2027-02-02", numero: "12", blocchetto: "" } })).toEqual(REGISTRATO);
    expect(aChi()).toEqual([[CHIARA, "canone-pagato"], [MARTA, "canone-pagato"]]);
  });

  test("chi ha solo il cellulare riceve un SMS, anche con il tetto degli SMS d'accesso pieno", async () => {
    await creaCasa(2);
    await conAccount(personaN(2), { cellulare: "+393475550199" });
    const prima = await righe("select * from sms_del_giorno");
    await paga({ casa: 2 });
    expect(arrivati()[0]).toEqual({
      a: "+393475550199",
      canale: "sms",
      tipo: "canone-pagato",
      oggetto: undefined,
      testo: "Connetto: il canone di febbraio di Via del Pratello 2, int. 2, è pagato.",
    });
    expect(await righe("select * from sms_del_giorno")).toEqual(prima);
  });

  test("senza account, con un recapito non verificato o con l'accesso fermato non parte niente, e l'incasso resta", async () => {
    await prova.pool.query("update account set fermato_il = now() where persona_id = $1", [idDi("proprietario")]);
    for (const n of [2, 3]) await creaCasa(n);
    await conAccount(personaN(3), { cellulare: "+393475550188" });
    await prova.pool.query("update account set cellulare_verificato = false where persona_id = $1", [personaN(3)]);
    for (const n of [2, 3]) expect(await paga({ casa: n })).toEqual(REGISTRATO);
    await prova.pool.query("update account set email_verificata = false where persona_id = $1", [personaN(1)]);
    expect(await paga()).toEqual(REGISTRATO);
    expect(aChi()).toEqual([]);
  });

  test("se il servizio dei messaggi non risponde l'incasso è registrato lo stesso, e nel registro non c'è chi", async () => {
    vi.stubEnv("CONNETTO_MESSAGGI", "");
    const registro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(await paga()).toEqual(REGISTRATO);
      expect(registro.mock.calls).toEqual([["Avviso canone-pagato non partito: Error"], ["Avviso canone-pagato non partito: Error"]]);
    } finally {
      registro.mockRestore();
      vi.unstubAllEnvs();
    }
    expect(await righe("select 1 from incasso")).toHaveLength(1);
  });

  test("una società: a chi la rappresenta oggi, che paghi o che riceva; mai due allo stesso", async () => {
    await creaCasa(3, { dellaSocieta: true, societa: true });
    await conAccount(personaN(3), { email: "studio@esempio.it" });
    await paga({ casa: 3 });
    expect(aChi()).toEqual([["studio@esempio.it", "canone-pagato"], [MARTA, "canone-pagato"]]);
    // Da oggi Glicini è rappresentata da chi rappresenta anche chi paga: una persona, un messaggio, quello che dice che cosa fare.
    await aMano(`update rappresentante set al = '2027-02-02' where societa_id = '${GLICINI}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${GLICINI}', '${personaN(3)}', '${ID_AGENZIA}', '2027-02-03', 'visura-camerale', '2027-02-03')`);
    await paga({ casa: 3, mesi: [[MARZO, 91000]] });
    expect(arrivati()).toMatchObject([{ a: "studio@esempio.it", testo: expect.stringContaining("puoi ritirarlo in agenzia") as string }]);
  });

  test("chi non possiede più la casa non riceve niente, anche se l'incarico la indica ancora", async () => {
    await aMano(`update proprieta set al = '2027-02-02' where casa_id = '${casaN(1)}' and persona_id = '${idDi("proprietario")}'`);
    await paga();
    expect(aChi()).toEqual([[CHIARA, "canone-pagato"]]);
  });
});

describe("«canone consegnato»", () => {
  beforeEach(async () => {
    await paga();
    svuotaMessaggiFinti();
  });

  test("chi ritira di persona lo stesso giorno del pagamento non riceve il secondo", async () => {
    alle("2027-02-03T16:30:00Z");
    expect(await consegna()).toEqual(REGISTRATO);
    expect(aChi()).toEqual([]);
  });

  test("un altro giorno sì: solo a chi riceve, mai a chi abita la casa o la possiede con lei", async () => {
    il("2027-02-05");
    await consegna();
    const posta = arrivati();
    expect(posta).toEqual([
      {
        a: MARTA,
        canale: "email",
        tipo: "canone-consegnato",
        oggetto: "Canone consegnato",
        testo: "Il canone di febbraio di Via del Pratello 1, int. 2, è consegnato: l'hai ritirato in agenzia.\nLa cifra e la ricevuta sono in Connetto.",
      },
    ]);
    expect(posta.map((m) => m.a)).not.toContain(PAOLO);
  });

  test("con la delega parte sempre, anche lo stesso giorno, e non fa il nome di chi ha ritirato", async () => {
    await consegna(DAVIDE);
    const posta = arrivati();
    expect(posta).toMatchObject([{ a: MARTA, tipo: "canone-consegnato", testo: expect.stringContaining("l'ha ritirato in agenzia chi ha la tua delega") as string }]);
    expect(JSON.stringify(posta)).not.toMatch(/Davide|Serra|€|864/);
  });

  test("con bonifico parte sempre, anche lo stesso giorno del pagamento, a chi riceve e a nessun altro; premuto dieci volte, uno", async () => {
    const { di, campi } = await compila(await conBonifico());
    await Promise.all(Array.from({ length: 10 }, () => registraLaConsegna(prova.db, sara, di, campi, new Date())));
    expect(await registraLaConsegna(prova.db, sara, di, campi, new Date())).toEqual(REGISTRATO);
    const posta = arrivati();
    expect(posta).toMatchObject([
      { a: MARTA, canale: "email", tipo: "canone-consegnato", oggetto: "Canone inviato", testo: expect.stringContaining("Il canone di febbraio di Via del Pratello 1, int. 2, è inviato con bonifico: ") as string },
    ]);
    expect(JSON.stringify(posta)).not.toMatch(/€|910|864|http/);
  });

  test("con bonifico un altro giorno; il «Ricevuto» non manda niente", async () => {
    il("2027-02-05");
    const modulo = randomUUID();
    expect(await consegna(await conBonifico({ modulo }))).toEqual(REGISTRATO);
    expect(aChi()).toEqual([[MARTA, "canone-consegnato"]]);
    expect(await confermaIlRicevuto(prova.db, idDi("proprietario"), modulo)).toEqual(REGISTRATO);
    expect(aChi()).toEqual([]);
  });

  test("con bonifico a una società, a chi la rappresenta", async () => {
    await creaCasa(3, { dellaSocieta: true });
    await paga({ casa: 3 });
    svuotaMessaggiFinti();
    expect(await consegna(await conBonifico({ casa: 3 }))).toEqual(REGISTRATO);
    expect(aChi()).toEqual([[MARTA, "canone-consegnato"]]);
  });

  test("lo stesso modulo dieci volte insieme, e poi ancora: uno solo", async () => {
    il("2027-02-05");
    const { di, campi } = await compila({});
    const tutti = await Promise.all(Array.from({ length: 10 }, () => registraLaConsegna(prova.db, sara, di, campi, new Date())));
    expect(tutti).toEqual(Array.from({ length: 10 }, () => REGISTRATO));
    expect(await registraLaConsegna(prova.db, sara, di, campi, new Date())).toEqual(REGISTRATO);
    expect(aChi()).toEqual([[MARTA, "canone-consegnato"]]);
  });

  test("un incasso di ieri e uno di oggi, ritirati insieme: parte", async () => {
    il("2027-02-04");
    await paga({ mesi: [[MARZO, 91000]] });
    svuotaMessaggiFinti();
    await consegna();
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual(["Il canone di febbraio e marzo di Via del Pratello 1, int. 2, è consegnato: l'hai ritirato in agenzia."]);
  });

  test("un acconto consegnato, e poi il resto", async () => {
    await paga({ mesi: [[MARZO, 91000]], importo: "500,00" });
    svuotaMessaggiFinti();
    il("2027-02-05");
    await consegna({ quali: 1 });
    expect(arrivati()).toMatchObject([{ testo: expect.stringContaining("Il canone di febbraio di ") as string }]);
    await consegna();
    expect(arrivati()).toMatchObject([{ oggetto: "Acconto consegnato", testo: expect.stringContaining("Un acconto per il canone di marzo di ") as string }]);
    await paga({ mesi: [[MARZO, 41000]], importo: "410,00" });
    il("2027-02-06");
    svuotaMessaggiFinti();
    await consegna();
    expect(arrivati()).toMatchObject([{ oggetto: "Canone consegnato", testo: expect.stringContaining("Il canone di marzo di ") as string }]);
  });

  test("tutto pagato, ma consegnato solo in parte: è un acconto", async () => {
    await paga({ mesi: [[MARZO, 91000]], importo: "500,00" });
    await paga({ mesi: [[MARZO, 41000]], importo: "410,00" });
    il("2027-02-05");
    svuotaMessaggiFinti();
    await consegna({ quali: 2 });
    expect(arrivati().map((m) => m.testo.split("\n")[0])).toEqual([
      "Il canone di febbraio e un acconto per marzo di Via del Pratello 1, int. 2, sono consegnati: li hai ritirati in agenzia.",
    ]);
  });

  test("con una ricevuta di carta di ieri, segnata e consegnata oggi: parte", async () => {
    await creaCasa(2);
    il("2027-02-04");
    await paga({ casa: 2, carta: { giorno: "2027-02-03", numero: "12", blocchetto: "" } });
    svuotaMessaggiFinti();
    await consegna({ casa: 2 });
    expect(aChi()).toEqual([[MARTA, "canone-consegnato"]]);
  });

  test("una società: a chi la rappresentava quel giorno, non a chi la rappresentava prima", async () => {
    await creaCasa(3, { dellaSocieta: true });
    await paga({ casa: 3 });
    await aMano(`update rappresentante set al = '2027-02-03' where societa_id = '${GLICINI}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del)
      values ('${GLICINI}', '${idDi("proprietario di un'altra casa")}', '${ID_AGENZIA}', '2027-02-04', 'visura-camerale', '2027-02-04')`);
    svuotaMessaggiFinti();
    il("2027-02-05");
    await consegna({ casa: 3 });
    expect(aChi()).toEqual([[GIORGIO, "canone-consegnato"]]);
  });

  test("se il servizio dei messaggi non risponde la consegna è registrata lo stesso", async () => {
    il("2027-02-05");
    vi.stubEnv("CONNETTO_MESSAGGI", "");
    const registro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(await consegna()).toEqual(REGISTRATO);
      expect(registro.mock.calls).toEqual([["Avviso canone-consegnato non partito: Error"]]);
    } finally {
      registro.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});

// Dove il canone va sul conto di Marta (pezzo 7, sessione 7e; scelta L del ticket del pezzo 7): chi l'ha mandato non si sa, perciò a
// tutti quelli che abitavano lì in quel mese, e a chi lo riceve. Via del Pratello 5, di Marta e Paolo, con Chiara.
describe("canone pagato, sul conto di chi possiede", () => {
  const riceve = ({ casa = 5, da = idDi("proprietario"), aChi = da, modulo = randomUUID(), mesi = [[FEBBRAIO, 91000]] as [string, number][], importo, visti = [] }: { casa?: number; da?: string; aChi?: string; modulo?: string; mesi?: [string, number][]; importo?: string; visti?: string[] } = {}) =>
    registraLArrivo(prova.db, { personaId: da }, { locazioneId: locazioneN(casa), aChiId: aChi, modulo }, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), visti, incarico: "1", ...(importo && { importo }) }, new Date());
  beforeEach(async () => {
    await creaCasa(5, { dovePaga: "bonifico-proprietario" });
    await conAccount(personaN(5), { email: "chiara.cinque@esempio.it" });
    svuotaMessaggiFinti();
  });

  test("a chi abita lì e a Marta, senza cifre e senza nomi: anche da due telefoni e con il modulo inviato dieci volte, uno a testa", async () => {
    const modulo = randomUUID();
    await Promise.all([...Array.from({ length: 10 }, () => riceve({ modulo })), riceve()]);
    await riceve({ modulo });
    const email = "Il canone di febbraio di Via del Pratello 5, int. 2, è pagato.\nLa cifra e chi l'ha confermata sono in Connetto.";
    expect(arrivati()).toEqual([MARTA, "chiara.cinque@esempio.it"].map((a) => ({ a, canale: "email", tipo: "canone-pagato", oggetto: "Canone pagato", testo: email })));
  });

  test("ciò che non si registra non manda niente", async () => {
    expect((await riceve({ mesi: [[FEBBRAIO, 90000]] })).esito).toBe("cambiato");
    expect((await riceve({ importo: "2000" })).esito).toBe("impedito");
    expect((await riceve({ da: idDi("coproprietario") })).esito).toBe("non-trovata");
    expect(arrivati()).toEqual([]);
  });

  test("«di meno» è un acconto; quando arriva il resto, il canone", async () => {
    const primo = randomUUID();
    await riceve({ importo: "500", modulo: primo });
    await riceve({ mesi: [[FEBBRAIO, 41000]], visti: [primo] });
    expect(arrivati().map((m) => [m.a, m.oggetto])).toEqual([[MARTA, "Acconto pagato"], ["chiara.cinque@esempio.it", "Acconto pagato"], [MARTA, "Canone pagato"], ["chiara.cinque@esempio.it", "Canone pagato"]]);
  });

  test("a chi abitava lì in quel mese, anche se è andato via, e non a chi è arrivato dopo; chi non ha l'account non ferma niente", async () => {
    await aMano(`update inquilino set al = '2027-02-20' where locazione_id = '${locazioneN(5)}';
      insert into persona (id, agenzia_id, nome, cognome) values ('${personaN(51)}', '${ID_AGENZIA}', 'Bruno', 'Sala'), ('${personaN(52)}', '${ID_AGENZIA}', 'Elisa', 'Conti'), ('${personaN(53)}', '${ID_AGENZIA}', 'Senza', 'Account');
      insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(5)}', '${personaN(51)}', '${ID_AGENZIA}', '2027-02-21'), ('${locazioneN(5)}', '${personaN(52)}', '${ID_AGENZIA}', '2027-03-01'), ('${locazioneN(5)}', '${personaN(53)}', '${ID_AGENZIA}', '2027-02-01')`);
    await conAccount(personaN(51), { cellulare: "+393331234567" });
    await conAccount(personaN(52), { email: "elisa.conti@esempio.it" });
    il("2027-03-02");
    await riceve();
    expect(arrivati().map((m) => [m.a, m.canale, m.testo])).toEqual([
      [MARTA, "email", expect.stringMatching(/sono in Connetto\.$/)],
      ["chiara.cinque@esempio.it", "email", "Il canone di febbraio di Via del Pratello 5, int. 2, è pagato."],
      ["+393331234567", "sms", "Connetto: il canone di febbraio di Via del Pratello 5, int. 2, è pagato."],
    ]);
  });

  test("Marta, che riceve, rappresenta anche una società che abita lì: uno solo", async () => {
    await creaCasa(6, { dellaSocieta: true });
    await aMano(`insert into inquilino (locazione_id, societa_id, agenzia_id, dal) values ('${locazioneN(5)}', '${GLICINI}', '${ID_AGENZIA}', '2027-02-01')`);
    await riceve();
    expect(aChi()).toEqual([[MARTA, "canone-pagato"], ["chiara.cinque@esempio.it", "canone-pagato"]]);
  });

  test("chi entra più avanti nel mese riceve il solo fatto: la casa non la vede ancora", async () => {
    await creaCasa(6);
    await aMano(`insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ('${locazioneN(5)}', '${personaN(6)}', '${ID_AGENZIA}', '2027-02-20')`);
    await conAccount(personaN(6), { email: "chiara.sei@esempio.it" });
    await riceve();
    expect(arrivati().find((m) => m.a === "chiara.sei@esempio.it")?.testo).toBe("Il canone di febbraio di Via del Pratello 5, int. 2, è pagato.");
  });

  test("per una società a chi la rappresenta oggi, senza dire chi è", async () => {
    await creaCasa(6, { dovePaga: "bonifico-proprietario", dellaSocieta: true });
    await conAccount(personaN(6), { email: "chiara.sei@esempio.it" });
    await riceve({ casa: 6, aChi: GLICINI });
    const posta = arrivati();
    expect(posta.map((m) => m.a)).toEqual([MARTA, "chiara.sei@esempio.it"]);
    expect(posta.map((m) => m.testo).join()).not.toMatch(/Marta|Ferri|Glicini/);
  });

  test("se una parte era già sul suo conto e il resto è pagato in agenzia, le si dice che lì c'è solo quello", async () => {
    await riceve({ importo: "500" });
    await cambiaDovePaga(prova.pool, 5, "agenzia", "2027-02-02");
    svuotaMessaggiFinti();
    await paga({ casa: 5, mesi: [[FEBBRAIO, 41000]], importo: "410,00" });
    expect(arrivati().map((m) => [m.a, m.testo.split("\n")[0]])).toEqual([
      ["chiara.cinque@esempio.it", "Il canone di febbraio di Via del Pratello 5, int. 2, è pagato."],
      [MARTA, "Il canone di febbraio di Via del Pratello 5, int. 2, è pagato: in agenzia puoi ritirare la parte pagata a ƎE."],
    ]);
  });

  // Difetto trovato dai lettori della 7m: «Il canone di febbraio è consegnato» per 410,00 € su 910,00.
  test("e quando ƎE le consegna quella parte, il messaggio non dice che è tutto il canone", async () => {
    await riceve({ importo: "500" });
    await cambiaDovePaga(prova.pool, 5, "agenzia", "2027-02-02");
    await paga({ casa: 5, mesi: [[FEBBRAIO, 41000]], importo: "410,00" });
    il("2027-02-05");
    svuotaMessaggiFinti();
    expect(await consegna({ casa: 5 })).toMatchObject({ esito: "registrato" });
    expect(arrivati().map((m) => [m.a, m.oggetto, m.testo.split("\n")[0]])).toEqual([
      [MARTA, "Acconto consegnato", "Un acconto per il canone di febbraio di Via del Pratello 5, int. 2, è consegnato: l'hai ritirato in agenzia."],
    ]);
  });

  test("se il servizio dei messaggi non risponde il «Ricevuto» è registrato lo stesso, e nel registro non c'è chi", async () => {
    vi.stubEnv("CONNETTO_MESSAGGI", "");
    const registro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      expect(await riceve()).toEqual(REGISTRATO);
      expect(registro.mock.calls).toEqual([["Avviso canone-pagato non partito: Error"], ["Avviso canone-pagato non partito: Error"]]);
    } finally {
      registro.mockRestore();
      vi.unstubAllEnvs();
    }
  });
});
