import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { unPdf } from "../prova/pdf-finti";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina, Soldi } from "../src/clienti/casa";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { oggiARoma } from "../src/guardiano/guardiano.server";
import { ilRiepilogo, mezzoDaUsare, type CampiDellaConsegna, type DaConsegnare } from "../src/lavoro/consegna";
import { paginaDellaConsegna, registraLaConsegna } from "../src/lavoro/consegna.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as typst from "../src/typst.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, GLICINI, incassaIn, incaricoN, personaN } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// Il bonifico e il «Ricevuto» dalle pagine dei clienti (pezzo 6, sessione 6e; docs/storie-di-prova.md, «Pezzo 6», storia 3;
// PRODUCT.md §10.3 e §10.7): che cosa legge chi riceve, chi può premere e chi no, «Cambia», e la strada del bonifico da 5.000 €
// in su. Le regole sul database sono in consegna-con-bonifico.test.ts. Si guarda tutto ciò che arriva al browser.

vi.mock("../src/typst.server", async (originale) => {
  const vero = await originale<typeof typst>();
  return { ...vero, componi: vi.fn(vero.componi) };
});
const componi = vi.mocked(typst.componi);

const [MARTA, PAOLO, LUCA, GIORGIO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it", "luca.benassi@esempio.it", "giorgio.valli@esempio.it"] as const;
const DEL_LAVORO = "sara.bianchi@ee-esempio.it";
type Dati = LeCaseInPagina & { casa: CasaInPagina | null; esito: string } & RicevuteInPagina;
const [FEBBRAIO, MARZO] = ["2027-02-01", "2027-03-01"] as const;
const CONTO = "1.275,00 € meno il compenso di ƎE, 63,75 €.";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const il = (giorno: string, ora = "10:00") => vi.setSystemTime(new Date(`${giorno}T${ora}:00+01:00`));
const apre = async (email: string, indirizzo = "/casa") => (await dispositivo(email))(indirizzo);
const laCasa = async (email: string, casaId: string) => {
  const { casa } = (await apre(email, `/casa/${casaId}`)).dati;
  if (!casa) throw new Error("manca la casa");
  return casa;
};
const iSoldi = async (email: string, casaId: string): Promise<Soldi[]> => (await laCasa(email, casaId)).soldi;
const premeRicevuto = async (email: string, casaId: string, consegna: string, altro: { origine?: string } = {}) => (await dispositivo(email))(`/casa/${casaId}`, { invia: { intento: "ricevuto", consegna }, ...altro });
const cambia = async (email: string, casaId: string, preferenza: string, indirizzo = `/casa/${casaId}`) => (await dispositivo(email))(indirizzo, { invia: { intento: "preferenza", casa: casaId, preferenza } });
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));
const preferisce = (casaId: string, come: string | null) => righe("update casa set consegna_preferita = $2 where id = $1", [casaId, come]);
const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
const conAccount = (personaId: string, email: string) =>
  righe("insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', $1, $2, true, now())", [personaId, email]);
const conferme = async (consegna: string) => (await righe<{ n: number }>("select count(*)::int as n from conferma_della_consegna where consegna_id = $1", [consegna]))[0]?.n;

async function paga(casaId: string, personaId: string, mesi: [string, number][], importo: string) {
  const modulo = randomUUID();
  expect(await registraLIncasso(prova.db, sara, { personaId, casaId, modulo }, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), importo }, new Date())).toEqual({ esito: "registrato" });
  return (await righe<{ id: string }>("select id from ricevuta where incasso_id = $1", [modulo]))[0]?.id ?? "";
}
// Sara registra come la pagina manda il modulo: il mezzo che la pagina sceglie da sé, con la contabile se è un bonifico.
async function consegna(casaId: string, quali = (tutti: DaConsegnare["incassi"]) => tutti) {
  const modulo = randomUUID();
  const letta = await paginaDellaConsegna(prova.db, sara, { casaId, modulo }, oggiARoma());
  if (!letta || letta.registrata) throw new Error("niente da consegnare");
  const ora = letta.daConsegnare;
  const scelti = { incassi: quali(ora.incassi).map((i) => i.id), correzioni: {} };
  const { netto, visto } = ilRiepilogo(ora, scelti);
  const { mezzo } = mezzoDaUsare(ora, netto, null);
  const [contabile] =
    mezzo === "bonifico"
      ? await righe<{ id: string }>("insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) values ($1, $2, $3, $4) returning id", [casaId, ID_AGENZIA, sara.accountDiLavoroId, unPdf()])
      : [];
  const campi: CampiDellaConsegna = { ...scelti, visto, fattura: "12/2027", altraPersona: false, nome: "", delegaDel: "", controllata: false, mezzo, contabile: contabile?.id ?? "", conto: ora.conto?.id ?? "", preferenza: ora.preferenza ?? "agenzia" };
  expect(await registraLaConsegna(prova.db, sara, { casaId, modulo }, campi, new Date())).toEqual({ esito: "registrato" });
  const [ricevuta] = await righe<{ id: string; numero: number }>("select id, numero from ricevuta where consegna_id = $1", [modulo]);
  return { id: modulo, ricevuta: ricevuta?.id ?? "", laRicevuta: { href: `/ricevute/${ricevuta?.id ?? ""}`, nome: `n.\u00a0${String(ricevuta?.numero)}/2027` } };
}
type Consegnata = Awaited<ReturnType<typeof consegna>>;
const SOLO_QUANDO_LI_VEDI = "Premi «Ricevuto» solo quando vedi i soldi sul conto.";
const chePremeRicevuto = (c: Consegnata) => ({ id: c.id, conferma: true, contabile: `/ricevute/${c.ricevuta}/contabile.pdf` });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2027-02-01");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  process.env.DATABASE_URL = prova.url;
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  sara = (
    await righe<Operatore>(
      `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
      [idDi("operatore")],
    )
  )[0] as Operatore;
  dispositivo = await iDispositivi<Dati>(prova);
  await notte(FEBBRAIO);
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("storia 3: Marta sceglie il bonifico, e preme «Ricevuto»", () => {
  let c: Consegnata;
  test("1. il canone è pagato: Marta legge che la aspetta in agenzia, e come riceve i soldi", async () => {
    il("2027-02-04", "10:40");
    await paga(ID_TIGLI, idDi("inquilino"), [[FEBBRAIO, 127_500]], "1275,00");
    const casa = await laCasa(MARTA, ID_TIGLI);
    expect(casa.soldi).toEqual([{ frase: "1.211,25 € ti aspettano in agenzia dal 4 febbraio. Passa quando vuoi, negli orari di apertura.", conto: CONTO }]);
    expect(casa.preferenza).toBe("agenzia");
    // Paolo possiede la casa, ma i soldi non vanno a lui: non sceglie.
    expect((await laCasa(PAOLO, ID_TIGLI)).preferenza).toBeNull();
    expect((await laCasa(LUCA, ID_TIGLI)).preferenza).toBeNull();
  });

  test("1. «Cambia»: sceglie il bonifico, e la pagina dice che cosa succede adesso", async () => {
    il("2027-02-05");
    expect(await cambia(MARTA, ID_TIGLI, "bonifico")).toMatchObject({ stato: 200, dati: { esito: "cambiata" } });
    const casa = await laCasa(MARTA, ID_TIGLI);
    expect(casa.soldi).toEqual([{ frase: "ƎE ti manda 1.211,25 € con bonifico entro il 14 febbraio. Non devi fare nulla.", conto: CONTO }]);
    expect(casa.preferenza).toBe("bonifico");
    expect(casa.chiFaCosa).toContainEqual({ nome: "ƎE consegna il canone a", righe: ["Marta Ferri, entro 10 giorni dall'incasso", "Anche la parte di Paolo Gentile.", "Per cambiare chi lo riceve, chiama ƎE."] });
    expect(await righe("select tipo, fonte, persona_id, prima, dopo from fatto where tipo = 'preferenza-cambiata'")).toEqual([{ tipo: "preferenza-cambiata", fonte: "piattaforma", persona_id: idDi("proprietario"), prima: "agenzia", dopo: "bonifico" }]);
  });

  test("«Cambia» lo può usare solo chi riceve: per gli altri è come se non ci fosse; una scelta inventata non cambia niente", async () => {
    for (const email of [PAOLO, LUCA, GIORGIO]) expect((await cambia(email, ID_TIGLI, "agenzia", "/casa")).stato, email).toBe(404);
    expect((await cambia(MARTA, ID_TIGLI, "contanti a casa")).stato).toBe(400);
    expect((await cambia(MARTA, "boh", "agenzia", "/casa")).stato).toBe(404);
    expect((await (await dispositivo(MARTA))("/casa", { invia: { intento: "altro" } })).stato).toBe(400);
    expect((await (await dispositivo(MARTA))("/casa", { invia: { intento: "preferenza", casa: ID_TIGLI, preferenza: "agenzia" }, origine: "https://altrove.esempio" })).stato).toBe(403);
    expect((await laCasa(MARTA, ID_TIGLI)).preferenza).toBe("bonifico");
  });

  test("3. inviata: a Marta quanto, il giorno, la contabile e «Ricevuto»; il titolo lo dice", async () => {
    il("2027-02-08");
    c = await consegna(ID_TIGLI);
    const casa = await laCasa(MARTA, ID_TIGLI);
    expect(casa.titolo).toBe("Febbraio: ƎE ti ha mandato i soldi con bonifico");
    expect(casa.soldi).toEqual([
      {
        frase: "Inviato con bonifico l'8 febbraio: 1.211,25 €.",
        conto: CONTO,
        stato: { nome: "Inviata" },
        bonifico: chePremeRicevuto(c),
        chi: SOLO_QUANDO_LI_VEDI,
        ricevuta: c.laRicevuta,
      },
    ]);
    // Il titolo non dice più chi ha pagato: lo dice la riga del pagamento.
    expect(casa.pagamenti).toMatchObject([{ testo: "Luca Benassi ha pagato 1.275,00 € il 4 febbraio, in agenzia." }]);
  });

  // La contabile dice il conto di Marta: dal 26/12/2026 Paolo legge cifra, giorno, stato e ricevuta, non quella (7d).
  test("3. Paolo legge a chi tocca, quanto, il giorno e la ricevuta; non ha il pulsante, e nemmeno la contabile", async () => {
    const casa = await laCasa(PAOLO, ID_TIGLI);
    expect(casa.titolo).toBe("Febbraio: Luca Benassi ha pagato il 4 febbraio, in agenzia");
    expect(casa.soldi).toEqual([
      {
        frase: "Inviato con bonifico l'8 febbraio: 1.211,25 €.",
        conto: CONTO,
        stato: { nome: "Inviata" },
        chi: "Il «Ricevuto» lo preme Marta Ferri, quando vede i soldi sul conto. Un bonifico arriva di solito entro il giorno lavorativo dopo.",
        ricevuta: c.laRicevuta,
      },
    ]);
    const { testo, stato } = await apre(PAOLO, `/ricevute/${c.ricevuta}`);
    expect([stato, /1\.211,25/.test(testo), testo.includes("contabile.pdf")]).toEqual([200, true, false]);
    expect((await apre(PAOLO, "/ricevute")).testo).not.toContain("contabile.pdf");
  });

  test("3. Luca, che ha pagato, non legge niente della consegna, e non apre la contabile nemmeno con l'indirizzo", async () => {
    const { testo } = await apre(LUCA, `/casa/${ID_TIGLI}`);
    expect(testo).not.toMatch(/bonifico|1\.211,25|contabile|compenso/);
    expect(testo).not.toContain(c.id);
    for (const email of [LUCA, GIORGIO, PAOLO]) expect((await apre(email, `/ricevute/${c.ricevuta}/contabile.pdf`)).stato, email).toBe(404);
    expect((await apre(MARTA, `/ricevute/${c.ricevuta}/contabile.pdf`)).stato).toBe(200);
  });

  test("in «Le mie case» Marta legge che cosa fare; Paolo solo che è inviata", async () => {
    await creaCasa(prova.pool, 1, { dal: MARZO, attivaDal: "2027-02-01" });
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(1), idDi("coproprietario"), ID_AGENZIA]);
    const stato = async (email: string) => {
      const { gruppi, calma } = (await apre(email)).dati;
      return [gruppi[0]?.case.find((x) => x.id === ID_TIGLI)?.stato, calma];
    };
    expect(await stato(MARTA)).toEqual(["Pagato il 4 febbraio, inviato con bonifico l'8 febbraio. Quando vedi i soldi sul conto, premi «Ricevuto».", null]);
    expect(await stato(PAOLO)).toEqual(["Pagato il 4 febbraio, inviato con bonifico l'8 febbraio", null]);
  });

  test("4 e 5. finché non preme resta «Inviata», anche il giorno dopo; gli altri ricevono un rifiuto, anche con l'indirizzo", async () => {
    il("2027-02-09");
    for (const email of [PAOLO, LUCA, GIORGIO]) expect((await premeRicevuto(email, ID_TIGLI, c.id)).stato, email).toBe(404);
    expect((await premeRicevuto(MARTA, ID_TIGLI, c.id, { origine: "https://altrove.esempio" })).stato).toBe(403);
    for (const inventata of ["", "boh", randomUUID(), c.ricevuta]) expect((await premeRicevuto(MARTA, ID_TIGLI, inventata)).stato).toBe(404);
    expect(await conferme(c.id)).toBe(0);
    expect((await iSoldi(MARTA, ID_TIGLI))[0]?.stato).toEqual({ nome: "Inviata" });
  });

  test("se il PDF che dice «confermata» non si prepara, il «Ricevuto» non parte e lo si sa", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    componi.mockRejectedValueOnce(new typst.TypstNonRiuscito("TYPST_USCITA"));
    expect(await premeRicevuto(MARTA, ID_TIGLI, c.id)).toMatchObject({ stato: 503, dati: { esito: "senza-ricevuta", consegna: c.id } });
    expect(await conferme(c.id)).toBe(0);
  });

  test("se il nome di Marta, cambiato intanto, ha un carattere che non si stampa, riprovare non serve: deve chiamare ƎE", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => undefined);
    await righe("update persona set nome = 'Marta 李' where id = $1", [idDi("proprietario")]);
    expect(await premeRicevuto(MARTA, ID_TIGLI, c.id)).toMatchObject({ stato: 422, dati: { esito: "nome-da-riscrivere", consegna: c.id } });
    expect(await conferme(c.id)).toBe(0);
    await righe("update persona set nome = 'Marta' where id = $1", [idDi("proprietario")]);
  });

  test("5. «Ricevuto», anche da due dispositivi insieme: una conferma sola, e tutte e due le pagine lo sanno", async () => {
    il("2027-02-10", "10:42");
    const [telefono, computer] = [await dispositivo(MARTA), await dispositivo(MARTA)];
    const invio = { invia: { intento: "ricevuto", consegna: c.id } };
    for (const risposta of await Promise.all([telefono(`/casa/${ID_TIGLI}`, invio), telefono(`/casa/${ID_TIGLI}`, invio), computer("/casa", invio)])) expect(risposta).toMatchObject({ stato: 200, dati: { esito: "registrato" } });
    expect(await conferme(c.id)).toBe(1);
    const casa = await laCasa(MARTA, ID_TIGLI);
    expect(casa.titolo).toBe("Febbraio: la consegna è arrivata");
    expect(casa.soldi).toEqual([
      {
        frase: "Inviato con bonifico l'8 febbraio: 1.211,25 €.",
        conto: CONTO,
        stato: { nome: "Consegnata", quando: "confermata da te il 10 febbraio" },
        bonifico: { ...chePremeRicevuto(c), conferma: false },
        ricevuta: c.laRicevuta,
      },
    ]);
    const paolo = await laCasa(PAOLO, ID_TIGLI);
    expect([paolo.titolo, paolo.soldi[0]?.stato, paolo.soldi[0]?.chi]).toEqual(["Febbraio: la consegna è arrivata", { nome: "Consegnata", quando: "confermata da Marta Ferri il 10 febbraio" }, undefined]);
  });

  test("il giorno dopo dice il giorno; «Le mie case» e «Ricevute» anche, e il PDF è quello che dice «confermata»", async () => {
    il("2027-02-11");
    expect((await iSoldi(MARTA, ID_TIGLI))[0]?.stato).toEqual({ nome: "Consegnata", quando: "confermata da te il 10 febbraio" });
    expect((await apre(MARTA)).dati.gruppi[0]?.case.find((x) => x.id === ID_TIGLI)?.stato).toBe("Pagato il 4 febbraio, consegnato il 10 febbraio");
    const { dati } = await apre(MARTA, `/ricevute?casa=${ID_TIGLI}`);
    expect(dati.ricevuta).toMatchObject({
      testo: "Inviati a Marta Ferri con bonifico, lunedì 8 febbraio 2027.",
      conferma: "«Ricevuto» premuto da Marta Ferri il 10 febbraio 2027.",
      contabile: `/ricevute/${c.ricevuta}/contabile.pdf`,
    });
    const { dati: file } = await apre(MARTA, `/ricevute/${c.ricevuta}/ricevuta.pdf`);
    const [salvato] = await righe<{ contenuto: Buffer }>("select contenuto from file_della_ricevuta where ricevuta_id = $1 and tipo = 'confermata'", [c.ricevuta]);
    expect(Buffer.from(await (file as unknown as Response).arrayBuffer()).equals(salvato?.contenuto ?? Buffer.alloc(0))).toBe(true);
  });

  test("a marzo febbraio non torna in cima: sta in «Ricevute»", async () => {
    il("2027-03-02");
    await notte(MARZO);
    const casa = await laCasa(MARTA, ID_TIGLI);
    expect(casa.soldi).toEqual([]);
    expect(casa.calma).toBe("Per ora non devi fare nulla.");
  });
});

describe("i casi vicini", () => {
  test("un bonifico di febbraio non ancora confermato resta in cima a marzo; confermato, si legge fino a sera", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 2, { dal: FEBBRAIO, attivaDal: FEBBRAIO });
    await notte(FEBBRAIO);
    await incassaIn(prova.pool, 2, { giorno: "2027-02-25" });
    await preferisce(casaN(2), "bonifico");
    il("2027-02-26");
    const c = await consegna(casaN(2));
    il("2027-03-02");
    await notte(MARZO);
    const casa = await laCasa(MARTA, casaN(2));
    expect(casa.titolo).toBe("Marzo: Chiara Monti paga entro venerdì 5");
    expect(casa.calma).toBeNull();
    expect(casa.soldi).toMatchObject([{ frase: "Inviato con bonifico il 26 febbraio: 864,50 €, per febbraio.", conto: "910,00 € meno il compenso di ƎE, 45,50 €.", bonifico: chePremeRicevuto(c) }]);
    const inBreve = async () => (await apre(MARTA)).dati.gruppi[0]?.case.find((x) => x.id === casaN(2))?.stato;
    expect(await inBreve()).toBe("Chiara Monti paga entro venerdì 5. I soldi di febbraio sono inviati con bonifico: quando li vedi sul conto, premi «Ricevuto».");
    expect(await premeRicevuto(MARTA, casaN(2), c.id)).toMatchObject({ dati: { esito: "registrato" } });
    expect((await laCasa(MARTA, casaN(2))).soldi).toMatchObject([{ stato: { nome: "Consegnata", quando: "confermata da te il 2 marzo" }, bonifico: { conferma: false } }]);
    expect(await inBreve()).toBe("Chiara Monti paga entro venerdì 5");
    il("2027-03-03");
    expect((await laCasa(MARTA, casaN(2))).soldi).toEqual([]);
  });

  test("un bonifico per tre mesi, uno anche in anticipo, è una riga sola con la cifra che si legge sul conto", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 3, { dal: "2027-01-01", attivaDal: "2027-01-02" });
    for (const mese of ["2027-01-01", FEBBRAIO, MARZO]) await notte(mese);
    await incassaIn(prova.pool, 3, { giorno: "2027-02-03", parti: [["2027-01-01", 91_000], [FEBBRAIO, 91_000], [MARZO, 91_000]] });
    await preferisce(casaN(3), "bonifico");
    il("2027-02-08");
    const c = await consegna(casaN(3));
    const casa = await laCasa(MARTA, casaN(3));
    expect(casa.titolo).toBe("Febbraio: ƎE ti ha mandato i soldi con bonifico");
    expect(casa.soldi).toEqual([
      {
        frase: "Inviato con bonifico l'8 febbraio: 2.593,50 €, per gennaio, febbraio e marzo.",
        conto: "2.730,00 € meno il compenso di ƎE, 136,50 €. Mese per mese è nella ricevuta.",
        stato: { nome: "Inviata" },
        bonifico: chePremeRicevuto(c),
        chi: SOLO_QUANDO_LI_VEDI,
        ricevuta: c.laRicevuta,
      },
    ]);
    expect(casa.inAnticipo).toMatchObject([{ testo: "Marzo: Chiara Monti ha già pagato, in anticipo, con la stessa ricevuta." }]);
    expect(casa.inAnticipo[0]?.consegna).toBeUndefined();
    // Dopo, ogni mese dice la sua parte.
    await premeRicevuto(MARTA, casaN(3), c.id);
    il("2027-02-09");
    const dopo = await laCasa(MARTA, casaN(3));
    expect(dopo.soldi.map((s) => s.frase)).toEqual(["Inviato con bonifico l'8 febbraio: 864,50 €."]);
    // Anche il mese in anticipo dice che i soldi sono arrivati.
    expect(dopo.inAnticipo[0]?.testo).toMatch(/Inviato con bonifico l'8 febbraio: 864,50 €\. .*Consegnata, confermata da te l'8 febbraio\.$/);
  });

  // Dati limite della fine del pezzo 6: due anni di mesi elencati uno per uno riempivano lo schermo del telefono.
  test("un bonifico per più di tre mesi di fila dice il primo e l'ultimo; se ne salta uno, li dice tutti", async () => {
    il("2027-04-01");
    const MESI = ["2026-12-01", "2027-01-01", FEBBRAIO, MARZO, "2027-04-01"];
    for (const [n, mesi, frase] of [
      [31, MESI, "4.322,50 €, per i mesi da dicembre 2026 ad aprile."],
      [32, MESI.toSpliced(2, 1), "3.458,00 €, per dicembre 2026, gennaio, marzo e aprile."],
    ] as const) {
      await creaCasa(prova.pool, n, { dal: "2026-12-01", attivaDal: "2026-12-02" });
      for (const mese of MESI) await notte(mese);
      await incassaIn(prova.pool, n, { giorno: "2027-04-01", parti: mesi.map((mese) => [mese, 91_000]) });
      await preferisce(casaN(n), "bonifico");
      il("2027-04-02");
      await consegna(casaN(n));
      expect((await laCasa(MARTA, casaN(n))).soldi[0]?.frase).toBe(`Inviato con bonifico il 2 aprile: ${frase}`);
    }
    // Una società che possiede con lei finisce già con il suo punto (revisione OCR della 6f).
    await aMano(`insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values ('00000000-0000-4000-8000-0000000003ee', '${ID_AGENZIA}', 'Tre Olmi S.r.l.', '12345678903', 'Via Riva di Reno', '41', 'Bologna');
      insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ('${casaN(31)}', '00000000-0000-4000-8000-0000000003ee', '${ID_AGENZIA}', '2027-04-01', 'societa')`);
    expect((await laCasa(MARTA, casaN(31))).chiFaCosa.find((v) => v.nome === "ƎE consegna il canone a")?.righe).toContain("Anche la parte di Tre Olmi S.r.l.");
  });

  test("un bonifico per due mesi senza compenso non dice «meno 0,00 €»", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 19, { dal: "2027-01-01", attivaDal: "2027-01-02" });
    for (const mese of ["2027-01-01", FEBBRAIO]) await notte(mese);
    await incassaIn(prova.pool, 19, { giorno: "2027-02-03", parti: [["2027-01-01", 91_000], [FEBBRAIO, 91_000]] });
    await preferisce(casaN(19), "bonifico");
    il("2027-02-08");
    const c = await consegna(casaN(19));
    await aMano(`update parte_della_consegna set compenso = 0, calcolato = 0 where consegna_id = '${c.id}'`);
    expect((await iSoldi(MARTA, casaN(19)))[0]?.conto).toBe("Senza il compenso di ƎE.");
  });

  test("un bonifico per due mesi con il compenso già preso dagli acconti lo dice", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 20, { dal: "2027-01-01", attivaDal: "2027-01-02", parziali: true });
    for (const mese of ["2027-01-01", FEBBRAIO]) await notte(mese);
    await incassaIn(prova.pool, 20, { giorno: "2027-02-03", parti: [["2027-01-01", 41_000], [FEBBRAIO, 41_000]] });
    il("2027-02-04");
    await consegna(casaN(20));
    await incassaIn(prova.pool, 20, { giorno: "2027-02-05", parti: [["2027-01-01", 50_000], [FEBBRAIO, 50_000]] });
    await preferisce(casaN(20), "bonifico");
    il("2027-02-08");
    const c = await consegna(casaN(20));
    await aMano(`update parte_della_consegna set compenso = 0, calcolato = 0 where consegna_id = '${c.id}'`);
    expect((await iSoldi(MARTA, casaN(20)))[0]?.conto).toBe("Il compenso di ƎE per questi mesi è già stato trattenuto.");
  });

  test("un acconto in contanti e il resto con bonifico: ognuno con la sua riga, e solo il bonifico ha «Ricevuto»", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 4, { dal: FEBBRAIO, attivaDal: FEBBRAIO, parziali: true });
    await notte(FEBBRAIO);
    await incassaIn(prova.pool, 4, { giorno: "2027-02-03", parti: [[FEBBRAIO, 41_000]] });
    il("2027-02-04");
    const contanti = await consegna(casaN(4));
    await incassaIn(prova.pool, 4, { giorno: "2027-02-05", parti: [[FEBBRAIO, 50_000]] });
    await preferisce(casaN(4), "bonifico");
    il("2027-02-08");
    const c = await consegna(casaN(4));
    const soldi = await iSoldi(MARTA, casaN(4));
    expect(soldi.map((s) => [s.frase, s.stato, s.bonifico])).toEqual([
      ["Inviato con bonifico l'8 febbraio: 475,00 €.", { nome: "Inviata" }, chePremeRicevuto(c)],
      ["Consegnato in agenzia il 4 febbraio: 389,50 €.", undefined, undefined],
    ]);
    // Un ritiro in contanti è già firmato: non si conferma, neanche a mano.
    expect((await premeRicevuto(MARTA, casaN(4), contanti.id)).stato).toBe(404);
    const { mese } = (await apre(MARTA, `/ricevute?casa=${casaN(4)}`)).dati;
    expect(mese?.fatti.filter((f) => /onsegnat|nviat/.test(f.nome))).toEqual([
      { nome: "Consegnati in agenzia", valore: "389,50 € il 4 febbraio 2027" },
      { nome: "Inviati con bonifico", valore: "475,00 € l'8 febbraio 2027" },
    ]);
  });

  test("chi riceve cambia fra «Inviata» e «Ricevuto»: conferma chi ha avuto quei soldi, e chi viene dopo legge a chi tocca", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 5, { dal: FEBBRAIO, attivaDal: FEBBRAIO });
    await righe("insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2020-01-01')", [casaN(5), idDi("coproprietario"), ID_AGENZIA]);
    await righe("insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id) values ($1, $2, $3, $3, '2020-01-02', 'banco', $4)", [incaricoN(5), ID_AGENZIA, idDi("coproprietario"), sara.accountDiLavoroId]);
    await notte(FEBBRAIO);
    await incassaIn(prova.pool, 5);
    await preferisce(casaN(5), "bonifico");
    il("2027-02-08");
    const c = await consegna(casaN(5));
    await aMano(`update incarico set indicata_persona_id = '${idDi("coproprietario")}' where id = '${incaricoN(5)}'`);
    const [vistiDaPaolo] = await iSoldi(PAOLO, casaN(5));
    expect([vistiDaPaolo?.chi, vistiDaPaolo?.bonifico]).toEqual(["Il «Ricevuto» lo preme Marta Ferri, quando vede i soldi sul conto. Un bonifico arriva di solito entro il giorno lavorativo dopo.", undefined]);
    expect((await premeRicevuto(PAOLO, casaN(5), c.id)).stato).toBe(404);
    expect((await iSoldi(MARTA, casaN(5)))[0]?.bonifico).toEqual(chePremeRicevuto(c));
    // La preferenza invece è di chi riceverà le prossime.
    expect([(await laCasa(MARTA, casaN(5))).preferenza, (await laCasa(PAOLO, casaN(5))).preferenza]).toEqual([null, "bonifico"]);
    expect(await premeRicevuto(MARTA, casaN(5), c.id)).toMatchObject({ dati: { esito: "registrato" } });
  });

  test("chi ha avuto il bonifico e poi vende: chi compra legge che è andato a un altro, senza la contabile e senza che resti in cima", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 6, { dal: FEBBRAIO, attivaDal: FEBBRAIO });
    await notte(FEBBRAIO);
    await incassaIn(prova.pool, 6);
    await preferisce(casaN(6), "bonifico");
    il("2027-02-08");
    const c = await consegna(casaN(6));
    await righe("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Irene', 'Costa')", [personaN(60), ID_AGENZIA]);
    await conAccount(personaN(60), "irene.costa@esempio.it");
    await aMano(`update proprieta set al = '2027-02-14' where casa_id = '${casaN(6)}'; insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(6)}', '${personaN(60)}', '${ID_AGENZIA}', '2027-02-15')`);
    il("2027-02-16");
    expect((await apre(MARTA, `/casa/${casaN(6)}`)).stato).toBe(404);
    expect((await premeRicevuto(MARTA, casaN(6), c.id)).stato).toBe(404);
    const soldi = await iSoldi("irene.costa@esempio.it", casaN(6));
    expect(soldi).toMatchObject([{ frase: "Inviato con bonifico l'8 febbraio: 864,50 €.", chi: "È andato a Marta Ferri.", stato: { nome: "Inviata" } }]);
    expect(soldi[0]?.bonifico).toBeUndefined();
    expect((await apre("irene.costa@esempio.it", `/ricevute/${c.ricevuta}/contabile.pdf`)).stato).toBe(404);
    expect((await premeRicevuto("irene.costa@esempio.it", casaN(6), c.id)).stato).toBe(404);
    il("2027-03-02");
    expect(await iSoldi("irene.costa@esempio.it", casaN(6))).toEqual([]);
  });

  test("di una società lo preme chi la rappresenta quel giorno, e gli altri leggono che tocca a lui", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 7, { dal: FEBBRAIO, attivaDal: FEBBRAIO, dellaSocieta: true });
    await notte(FEBBRAIO);
    await incassaIn(prova.pool, 7);
    expect((await laCasa(MARTA, casaN(7))).preferenza).toBe("agenzia");
    expect(await cambia(MARTA, casaN(7), "bonifico")).toMatchObject({ dati: { esito: "cambiata" } });
    il("2027-02-08");
    const c = await consegna(casaN(7));
    expect((await laCasa(MARTA, casaN(7))).titolo).toBe("Febbraio: ƎE ha mandato i soldi con bonifico");
    // Dal 10 la rappresenta Paolo, che possiede anche un pezzo della casa per conto suo.
    await aMano(`update rappresentante set al = '2027-02-09' where societa_id = '${GLICINI}';
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${GLICINI}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2027-02-10', 'visura-camerale', '2027-02-10');
      insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(7)}', '${idDi("coproprietario")}', '${ID_AGENZIA}', '2020-01-01')`);
    il("2027-02-10");
    expect((await premeRicevuto(MARTA, casaN(7), c.id)).stato).toBe(404);
    const [vistiDaPaolo] = await iSoldi(PAOLO, casaN(7));
    expect([vistiDaPaolo?.chi, vistiDaPaolo?.bonifico]).toEqual(["Il «Ricevuto» lo preme chi rappresenta Glicini Immobiliare S.r.l., quando vede i soldi sul conto. Un bonifico arriva di solito entro il giorno lavorativo dopo.", undefined]);
    const perLaSocieta = (await apre(PAOLO, `/casa/${casaN(7)}?come=proprietario-${GLICINI}`)).dati.casa;
    expect(perLaSocieta?.soldi[0]?.bonifico).toEqual(chePremeRicevuto(c));
    // La contabile dice il conto della società: Marta, che non la rappresenta più, non la apre (la riga dalla 6f).
    expect((await apre(PAOLO, `/ricevute/${c.ricevuta}/contabile.pdf`)).stato).toBe(200);
    expect((await apre(MARTA, `/ricevute/${c.ricevuta}/contabile.pdf`)).stato).toBe(404);
    // Nemmeno se ora la casa è in parte sua: legge la ricevuta come chi possiede, non il conto della società (sessione 7d).
    await aMano(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(7)}', '${idDi("proprietario")}', '${ID_AGENZIA}', '2020-01-01')`);
    expect((await apre(MARTA, `/ricevute/${c.ricevuta}`)).stato).toBe(200);
    expect((await apre(MARTA, `/ricevute/${c.ricevuta}/contabile.pdf`)).stato).toBe(404);
    expect(await premeRicevuto(PAOLO, casaN(7), c.id)).toMatchObject({ dati: { esito: "registrato" } });
  });

  test("chi lavora in agenzia non preme «Ricevuto» né «Cambia» al posto del cliente", async () => {
    const consegne = await righe<{ id: string }>("select u.id from consegna u where u.mezzo = 'bonifico' and not exists (select from conferma_della_consegna k where k.consegna_id = u.id) limit 1");
    await expect(dispositivo(DEL_LAVORO)).rejects.toThrow();
    expect(consegne.length).toBe(1);
  });
});

describe("da 5.000 € in su: arriva con bonifico, anche a chi preferisce l'agenzia (PRODUCT.md §10.3)", () => {
  const PERCHE = "Da 5.000,00 € in su ƎE non può darli in contanti.";
  test("prima del pagamento, dopo, in «Le mie case» e nel modulo di Sara: la stessa cosa", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 8, { dal: FEBBRAIO, attivaDal: FEBBRAIO, canone: 600_000, oneri: 30_000, parziali: true });
    await notte(FEBBRAIO);
    expect((await laCasa(MARTA, casaN(8))).consegna).toEqual({ frase: "Quando Chiara Monti ha pagato, ƎE ti manda 5.985,00 € con bonifico, entro 10 giorni.", conto: `6.300,00 € meno il compenso di ƎE, 315,00 €. ${PERCHE}` });
    await incassaIn(prova.pool, 8, { giorno: "2027-02-02", parti: [[FEBBRAIO, 315_000]] });
    il("2027-02-03");
    expect((await iSoldi(MARTA, casaN(8))).map((s) => s.frase)).toEqual(["2.992,50 € ti aspettano in agenzia dal 2 febbraio. Passa quando vuoi, negli orari di apertura."]);
    await incassaIn(prova.pool, 8, { giorno: "2027-02-04", parti: [[FEBBRAIO, 315_000]] });
    il("2027-02-05");
    const casa = await laCasa(MARTA, casaN(8));
    expect(casa.soldi).toEqual([
      { frase: "ƎE ti manda 2.992,50 € con bonifico entro il 12 febbraio.", conto: "3.150,00 € meno il compenso di ƎE, 157,50 €." },
      { frase: "ƎE ti manda 2.992,50 € con bonifico entro il 14 febbraio. Non devi fare nulla.", conto: `3.150,00 € meno il compenso di ƎE, 157,50 €. ${PERCHE}` },
    ]);
    // La preferenza è un'altra cosa, e resta la sua.
    expect(casa.preferenza).toBe("agenzia");
    expect((await apre(MARTA)).testo).not.toContain("5.985");
    il("2027-02-08");
    const c = await consegna(casaN(8));
    expect((await iSoldi(MARTA, casaN(8)))[0]).toMatchObject({ frase: "Inviato con bonifico l'8 febbraio: 5.985,00 €.", bonifico: chePremeRicevuto(c) });
  });

  test("a chi preferisce già il bonifico non si spiega niente; a 4.999,99 € si ritira in agenzia, a 5.000,00 € no", async () => {
    il("2027-02-01");
    for (const [n, canone] of [[9, 499_999], [10, 500_000], [11, 600_000]] as const) await creaCasa(prova.pool, n, { dal: FEBBRAIO, attivaDal: FEBBRAIO, canone, oneri: 0, nonTrattenuto: true });
    await preferisce(casaN(11), "bonifico");
    await notte(FEBBRAIO);
    expect((await laCasa(MARTA, casaN(9))).consegna?.frase).toBe("Quando Chiara Monti ha pagato, ritiri 4.999,99 € in agenzia. Ti avvisiamo noi.");
    expect((await laCasa(MARTA, casaN(10))).consegna).toEqual({ frase: "Quando Chiara Monti ha pagato, ƎE ti manda 5.000,00 € con bonifico, entro 10 giorni.", conto: `Il compenso di ƎE non si trattiene dal canone. ${PERCHE}` });
    expect((await laCasa(MARTA, casaN(11))).consegna?.conto).toBe("Il compenso di ƎE non si trattiene dal canone.");
  });

  test("due mesi che insieme arrivano a 5.000 €: tutti e due con bonifico, e «Le mie case» lo dice", async () => {
    il("2027-02-01");
    await creaCasa(prova.pool, 12, { dal: "2027-01-01", attivaDal: "2027-01-02", canone: 300_000, oneri: 0, nonTrattenuto: true });
    for (const mese of ["2027-01-01", FEBBRAIO]) await notte(mese);
    await incassaIn(prova.pool, 12, { giorno: "2027-02-02", parti: [["2027-01-01", 300_000]] });
    const inBreve = async () => (await apre(MARTA)).dati.gruppi[0]?.case.find((x) => x.id === casaN(12))?.stato;
    expect(await inBreve()).toBe("Chiara Monti paga entro venerdì 5. I soldi di gennaio ti aspettano in agenzia.");
    await incassaIn(prova.pool, 12, { giorno: "2027-02-04", parti: [[FEBBRAIO, 300_000]] });
    il("2027-02-05");
    expect(await inBreve()).toBe("Chiara Monti ha pagato il 4 febbraio, in agenzia. I soldi di gennaio e febbraio arrivano con bonifico.");
    expect((await iSoldi(MARTA, casaN(12))).map((s) => s.frase)).toEqual(["Gennaio: ƎE ti manda 3.000,00 € con bonifico entro il 12 febbraio.", "Febbraio: ƎE ti manda 3.000,00 € con bonifico entro il 14 febbraio. Non devi fare nulla."]);
  });
});

test("mentre il «Ricevuto» si sta registrando, la pagina che chiede com'è andata si sente dire «richiedi fra poco»", async () => {
  il("2027-02-01");
  await creaCasa(prova.pool, 13, { dal: FEBBRAIO, attivaDal: FEBBRAIO });
  await notte(FEBBRAIO);
  await incassaIn(prova.pool, 13);
  await preferisce(casaN(13), "bonifico");
  il("2027-02-08");
  const c = await consegna(casaN(13));
  const marta = await dispositivo(MARTA);
  const chiede = (indirizzo: string) => marta(indirizzo, { metodo: "HEAD" }).then((r) => r.stato);
  const { promise: aspetta, resolve: lascia } = Promise.withResolvers<undefined>();
  const { componi: vero } = await vi.importActual<typeof typst>("../src/typst.server");
  componi.mockImplementationOnce(async (...a) => {
    await aspetta;
    return vero(...a);
  });
  const invio = marta(`/casa/${casaN(13)}`, { invia: { intento: "ricevuto", consegna: c.id } });
  await vi.waitFor(async () => {
    expect(await chiede(`/casa/${casaN(13)}`)).toBe(503);
  });
  expect([await chiede("/casa"), await chiede(`/casa/${ID_TIGLI}`)]).toEqual([503, 200]);
  lascia(undefined);
  expect(await invio).toMatchObject({ dati: { esito: "registrato" } });
  expect(await chiede(`/casa/${casaN(13)}`)).toBe(200);
});
