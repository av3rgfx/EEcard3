import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { aggiungiIlMese } from "../src/lavoro/mese-da-prima.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, personaN } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// Che cosa leggono i clienti di un mese pagato con una ricevuta di carta e di un mese da prima di Connetto (pezzo 5,
// sessione 5e; docs/storie-di-prova.md, «Pezzo 5», storia 3, passi 1–4; PRODUCT.md §10.3). La casa di Karim è attiva da
// lunedì 4 gennaio 2027, con il suo affitto cominciato prima. Solo dati inventati; gli incassi si registrano come al banco.

const MARTA = "marta.ferri@esempio.it";
const KARIM = "karim.haddad@esempio.it";
const NADIA = "nadia.haddad@esempio.it";
const SAN_FELICE = casaN(22);
const DODICI = "di carta n.\u00a012";
type Dati = LeCaseInPagina & { casa: CasaInPagina | null; primaDiCarta: boolean; daQuando: string | null; altreDiCarta: boolean } & RicevuteInPagina;

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
let ricevuta: string;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const il = (giorno: string) => vi.setSystemTime(new Date(`${giorno}T09:00:00Z`));
const apre = async (email: string, indirizzo: string) => (await dispositivo(email))(indirizzo);
const laCasa = async (email: string) => (await apre(email, `/casa/${SAN_FELICE}`)).dati.casa;
const notte = (oggi: string) => prova.db.transaction((tx) => canoniDelMese.fai(tx, oggi));

async function paga(mesi: [string, number][], importo: string, carta: { giorno: string; numero: string; blocchetto: string } | null) {
  const modulo = randomUUID();
  const di = { personaId: personaN(22), casaId: SAN_FELICE, modulo };
  const esito = await registraLIncasso(prova.db, sara, di, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), importo, carta }, new Date());
  expect(esito).toEqual({ esito: "registrato" });
  return (await righe<{ id: string }>("select id from ricevuta where incasso_id = $1", [modulo]))[0]?.id ?? "";
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2027-01-04");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await creaCasa(prova.pool, 22, { canone: 70_000, oneri: 5_000, dal: "2025-09-01", attivaDal: "2027-01-04" });
  await prova.pool.query("update persona set nome = 'Karim', cognome = 'Haddad' where id = $1", [personaN(22)]);
  // Nadia abita con Karim dal 1° gennaio: dicembre non è un mese suo.
  await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) select $1, agenzia_id, 'Nadia', 'Haddad' from persona where id = $2", [personaN(23), personaN(22)]);
  await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) select id, $1, agenzia_id, '2027-01-01' from locazione where casa_id = $2", [personaN(23), SAN_FELICE]);
  for (const [n, email] of [[22, KARIM], [23, NADIA]] as const) {
    await prova.pool.query("insert into account (tipo, persona_id, email, email_verificata) values ('cliente', $1, $2, true)", [personaN(n), email]);
  }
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
  expect(await aggiungiIlMese(prova.db, sara, SAN_FELICE, { mese: "2026-12-01", canone: "700", oneri: "50" })).toEqual({ esito: "aggiunto" });
  await notte("2027-01-05");
  // Venerdì 8 gennaio si registra il foglio di giovedì 7.
  il("2027-01-08");
  ricevuta = await paga([["2026-12-01", 75_000], ["2027-01-01", 75_000]], "1.500,00", { giorno: "2027-01-07", numero: "12", blocchetto: "" });
}, 60_000);
beforeEach(() => il("2027-01-08"));
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("pagato con una ricevuta di carta", () => {
  test("Karim: «Gennaio è pagato · ricevuta di carta n. 12», il giorno del foglio e qual è l'originale", async () => {
    expect(await laCasa(KARIM)).toMatchObject({
      titolo: `Gennaio è pagato · ricevuta ${DODICI}`,
      calma: null,
      dove: null,
      pagamenti: [
        {
          testo: "Pagato in contanti, in agenzia, giovedì 7 gennaio. L'originale è il foglio firmato.",
          ricevuta: { href: `/ricevute/${ricevuta}`, nome: DODICI },
        },
      ],
      prossimo: "Febbraio: 750,00 €, entro il 5",
    });
  });

  test("Marta: chi ha pagato e quando, la stessa ricevuta, e i soldi contati dal giorno del foglio", async () => {
    await prova.pool.query("update casa set consegna_preferita = 'bonifico' where id = $1", [SAN_FELICE]);
    expect(await laCasa(MARTA)).toMatchObject({
      titolo: "Gennaio: Karim Haddad ha pagato il 7 gennaio, in agenzia",
      pagamenti: [{ testo: null, ricevuta: { href: `/ricevute/${ricevuta}`, nome: DODICI } }],
      // Il foglio comprende dicembre: anche quei soldi aspettano, e prima della sessione 6d qui non si leggevano.
      soldi: [
        { frase: "Dicembre 2026: ƎE ti manda 712,50 € con bonifico entro il 17 gennaio.", conto: "750,00 € meno il compenso di ƎE, 37,50 €." },
        { frase: "Gennaio: ƎE ti manda 712,50 € con bonifico entro il 17 gennaio. Non devi fare nulla.", conto: "750,00 € meno il compenso di ƎE, 37,50 €." },
      ],
    });
  });

  test("Nadia, entrata a gennaio, legge il mese pagato ma non un foglio che dice anche dicembre, nemmeno il numero", async () => {
    const { dati, testo } = await apre(NADIA, `/casa/${SAN_FELICE}`);
    expect(dati.casa).toMatchObject({ titolo: "Gennaio è pagato", pagamenti: [{ ricevuta: null }] });
    expect(dati.casa?.pagamenti[0]?.testo).toContain("La ricevuta comprende un mese prima del tuo arrivo");
    expect(testo).not.toMatch(/di carta|\b12\b/);
    for (const indirizzo of [`/ricevute/${ricevuta}`, `/ricevute/${ricevuta}/ricevuta.pdf`]) expect((await apre(NADIA, indirizzo)).stato).toBe(404);
  });

  test("in «Ricevute»: la copia con il numero di carta, chi l'ha registrata e quando, e il mese da prima di Connetto", async () => {
    const { dati } = await apre(KARIM, "/ricevute?mese=2026-12");
    expect(dati.ricevuta).toEqual({
      id: ricevuta,
      titolo: `Ricevuta ${DODICI}`,
      importo: "1.500,00 €",
      testo: "Pagati da Karim Haddad in contanti, in agenzia, giovedì 7 gennaio 2027. Li ha ricevuti ƎE.",
      righe: [
        { nome: "Dicembre 2026, da prima di Connetto", valore: "750,00 €" },
        { nome: "Gennaio 2027", valore: "750,00 €" },
      ],
      casa: "Via del Pratello 22, int. 2, Bologna",
      registrata: "Pagamento registrato da Sara Bianchi per ƎE l'8 gennaio 2027. L'originale è il foglio firmato.",
      pdf: `/ricevute/${ricevuta}/ricevuta.pdf`,
      nomeDelFile: "Copia-ricevuta-di-carta-12-2027.pdf",
    });
    expect(dati.mese).toEqual({
      titolo: "Dicembre in breve",
      fatti: [
        { nome: "Da pagare entro", valore: "5 dicembre 2026" },
        { nome: "Canone e spese", valore: "750,00 €" },
        { nome: "Da prima di Connetto", valore: "aggiunto da ƎE il 4 gennaio 2027" },
      ],
    });
    expect((await apre(KARIM, "/ricevute?mese=2027-01")).dati.mese?.fatti.map((f) => f.nome)).toEqual(["Da pagare entro", "Canone e spese"]);
    // Marta trova la stessa.
    expect((await apre(MARTA, `/ricevute/${ricevuta}`)).dati.ricevuta).toEqual(dati.ricevuta);
  });

  test("le altre ricevute di carta restano quelle che ha Karim: con una copia qui, la frase dice «altre»", async () => {
    expect((await apre(KARIM, "/ricevute")).dati).toMatchObject({ primaDiCarta: true, daQuando: "gennaio 2027", altreDiCarta: true });
  });

  test("la copia che arriva ai clienti è quella salvata, byte per byte, con il suo nome", async () => {
    const salvati = await righe<{ tipo: string; contenuto: Buffer }>("select tipo, contenuto from file_della_ricevuta where ricevuta_id = $1", [ricevuta]);
    expect(salvati.map((s) => s.tipo)).toEqual(["pdf"]);
    for (const email of [KARIM, MARTA]) {
      const risposta = (await apre(email, `/ricevute/${ricevuta}/ricevuta.pdf`)).dati as unknown as Response;
      expect(risposta.headers.get("content-disposition")).toBe('inline; filename="Copia-ricevuta-di-carta-12-2027.pdf"');
      expect(Buffer.from(await risposta.arrayBuffer()).equals(salvati[0]?.contenuto ?? Buffer.alloc(0)), email).toBe(true);
    }
  });
});

describe("dopo", () => {
  test("una ricevuta di Connetto è la n. 1, e in «Ricevute» sta sopra quella di carta", async () => {
    il("2027-02-03");
    await notte("2027-02-01");
    const nuova = await paga([["2027-02-01", 75_000]], "750", null);
    expect(await laCasa(KARIM)).toMatchObject({ titolo: "Febbraio è pagato", pagamenti: [{ ricevuta: { href: `/ricevute/${nuova}`, nome: "n.\u00a01/2027" } }] });
    expect((await apre(KARIM, "/ricevute")).dati).toMatchObject({ ricevuta: { titolo: "Ricevuta n.\u00a01/2027" }, mesi: [{ nome: "Febbraio" }, { nome: "Gennaio" }] });
  });

  test("un acconto e il resto con due fogli del blocchetto: uno per riga, dal primo", async () => {
    il("2027-03-10");
    await notte("2027-03-01");
    await prova.pool.query(`begin; set local session_replication_role = replica; update incarico set parziali = true where casa_id = '${SAN_FELICE}'; commit`);
    await paga([["2027-03-01", 75_000]], "300", { giorno: "2027-03-08", numero: "3", blocchetto: "b" });
    await paga([["2027-03-01", 45_000]], "450", { giorno: "2027-03-03", numero: "2", blocchetto: "b" });
    const casa = await laCasa(KARIM);
    expect(casa?.titolo).toBe("Marzo è pagato");
    expect(casa?.pagamenti.map((p) => p.testo)).toEqual([
      "450,00 € pagati in contanti, in agenzia, mercoledì 3 marzo. Ricevuta di carta n.\u00a02 del blocchetto B. L'originale è il foglio firmato.",
      "300,00 € pagati in contanti, in agenzia, lunedì 8 marzo. Ricevuta di carta n.\u00a03 del blocchetto B. L'originale è il foglio firmato.",
    ]);
    expect((await laCasa(MARTA))?.pagamenti[0]).toMatchObject({ testo: "Karim Haddad ha pagato 450,00 € il 3 marzo, in agenzia.", ricevuta: { nome: "di carta n.\u00a02 del blocchetto B" } });
  });
});

describe("il mese di oggi, da prima di Connetto", () => {
  test("una casa attiva dal 20 gennaio: il mese aggiunto è quello di oggi, e la casa dice da dove viene", async () => {
    il("2027-01-20");
    await creaCasa(prova.pool, 24, { canone: 60_000, oneri: 0, dal: "2025-09-01", attivaDal: "2027-01-20", inquilino: 22 });
    expect(await aggiungiIlMese(prova.db, sara, casaN(24), { mese: "2027-01-01", canone: "600", oneri: "0" })).toEqual({ esito: "aggiunto" });
    const daDove = "Da prima di Connetto: l'ha aggiunto ƎE il 20 gennaio.";
    const diKarim = (await apre(KARIM, `/casa/${casaN(24)}`)).dati.casa;
    expect(diKarim).toMatchObject({ titolo: "Gennaio: era da pagare entro il 5", totale: "600,00 €", corretto: daDove });
    expect((await apre(MARTA, `/casa/${casaN(24)}`)).dati.casa?.corretto).toBe(daDove);
    // Chi l'ha aggiunto resta dell'operatore, come chi corregge.
    expect((await apre(KARIM, `/casa/${casaN(24)}`)).testo).not.toContain("Bianchi");
  });
});
