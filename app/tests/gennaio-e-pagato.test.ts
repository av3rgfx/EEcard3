import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { CasaInPagina, LeCaseInPagina } from "../src/clienti/casa";
import type { RicevuteInPagina } from "../src/clienti/ricevute";
import { applicaMigrazioni } from "../src/db.server";
import { registraLIncasso } from "../src/lavoro/incasso.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, GLICINI, locazioneN, personaN, societaN } from "./incassi";
import { iDispositivi } from "./pagine-dei-clienti";

// Che cosa leggono i clienti quando un mese è pagato, pagato in parte o pagato in anticipo (pezzo 5, sessione 5d;
// docs/storie-di-prova.md, «Pezzo 5», storia 1, passi 1 e 4–6; PRODUCT.md §10.3 e §12, 22/12/2026). Gli incassi si
// registrano come al banco, con il loro PDF vero. Si guarda tutto ciò che arriva al browser.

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

// Sara registra; torna l'identificativo della ricevuta.
async function paga(personaId: string, casaId: string, mesi: [string, number][], importo: string) {
  const modulo = randomUUID();
  const esito = await registraLIncasso(prova.db, sara, { personaId, casaId, modulo }, { mesi: mesi.map(([m, visto]) => `${m}/${String(visto)}`), importo }, new Date());
  expect(esito).toEqual({ esito: "registrato" });
  return (await righe<{ id: string }>("select id from ricevuta where incasso_id = $1", [modulo]))[0]?.id ?? "";
}
const preferisce = (casaId: string, come: "agenzia" | "bonifico" | null) => prova.pool.query("update casa set consegna_preferita = $1 where id = $2", [come, casaId]);
const conAccount = (personaId: string, email: string) =>
  prova.pool.query("insert into account (tipo, persona_id, email, email_verificata, benvenuto_visto_il) values ('cliente', $1, $2, true, now())", [personaId, email]);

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

// Martedì 12 gennaio 2027, alle 10:42: Luca paga in agenzia 1.275,00 €.
describe("gennaio pagato, in Via dei Tigli 14", () => {
  const CONTO = "1.275,00 € meno il compenso di ƎE, 63,75 €.";
  const IN_AGENZIA = { frase: "1.211,25 € ti aspettano in agenzia dal 12 gennaio. Passa quando vuoi, negli orari di apertura.", conto: CONTO };
  const PER_MARTA = { frase: "1.211,25 € aspettano Marta Ferri in agenzia dal 12 gennaio.", conto: CONTO };
  let ricevuta: string;

  test("prima di pagare: in agenzia danno subito la ricevuta firmata, e si trova anche qui", async () => {
    alle("2027-01-12T07:30:00Z");
    const luca = (await apre(LUCA)).dati.casa;
    expect(luca).toMatchObject({ titolo: "Gennaio: era da pagare entro il 5", totale: "1.275,00 €", pagamenti: [], prossimo: null });
    expect(luca?.dove?.ricevuta).toBe("In agenzia ti danno subito la ricevuta firmata, e la trovi anche qui.");
    // Marta legge quanto le resta, chi si muove e il conto (storia 1 del pezzo 6, passo 1).
    expect((await apre(MARTA)).dati.casa).toMatchObject({
      titolo: "Gennaio: non ancora pagato",
      pagamenti: [],
      consegna: { frase: "Quando Luca Benassi e Anna Galli hanno pagato, ritiri 1.211,25 € in agenzia. Ti avvisiamo noi.", conto: CONTO },
      soldi: [],
    });
    expect((await apre(PAOLO)).dati.casa?.consegna).toEqual({ frase: "Quando Luca Benassi e Anna Galli hanno pagato, Marta Ferri ritira 1.211,25 € in agenzia.", conto: CONTO });
    await preferisce(ID_TIGLI, "bonifico");
    expect((await apre(MARTA)).dati.casa?.consegna).toEqual({ frase: "Quando Luca Benassi e Anna Galli hanno pagato, ƎE ti manda 1.211,25 € con bonifico, entro 10 giorni.", conto: CONTO });
    expect((await apre(PAOLO)).dati.casa?.consegna).toEqual({ frase: "Quando Luca Benassi e Anna Galli hanno pagato, ƎE manda 1.211,25 € con bonifico a Marta Ferri, entro 10 giorni.", conto: CONTO });
    await preferisce(ID_TIGLI, null);
  });

  test("Luca: «Gennaio è pagato», quando, come, il numero, la ricevuta e il prossimo pagamento, senza accenni al ritardo", async () => {
    alle("2027-01-12T09:42:00Z");
    ricevuta = await paga(idDi("inquilino"), ID_TIGLI, [["2027-01-01", 127_500]], "1.275,00");
    const { dati, testo } = await apre(LUCA);
    expect(dati.casa).toMatchObject({
      occhiello: "Gennaio 2027",
      titolo: "Gennaio è pagato",
      calma: null,
      totale: "1.275,00 €",
      importi: [],
      giaPagato: null,
      dove: null,
      nota: null,
      pagamenti: [
        {
          testo: "Pagato in contanti, in agenzia, martedì 12 gennaio. Ricevuta n.\u00a01/2027.",
          ricevuta: { href: `/ricevute/${ricevuta}`, nome: "n.\u00a01/2027" },
        },
      ],
      soldi: [],
      prossimo: "Febbraio: 1.275,00 €, entro il 5",
      inAnticipo: [],
    });
    expect(testo).not.toMatch(/ritard|era da pagare|entro il 5 gennaio|compenso/i);
  });

  test("Anna vede lo stesso mese pagato, chi ha pagato e la stessa ricevuta", async () => {
    const { casa } = (await apre(ANNA)).dati;
    expect(casa).toMatchObject({ titolo: "Gennaio è pagato", prossimo: "Febbraio: 1.275,00 €, entro il 5" });
    expect(casa?.pagamenti).toEqual([
      {
        testo: "Ha pagato Luca Benassi in contanti, in agenzia, martedì 12 gennaio. Ricevuta n.\u00a01/2027.",
        ricevuta: { href: `/ricevute/${ricevuta}`, nome: "n.\u00a01/2027" },
      },
    ]);
    expect((await apre(ANNA, `/ricevute/${ricevuta}`)).stato).toBe(200);
  });

  test("Marta: chi ha pagato, quando, la stessa ricevuta e dove sono i soldi, in agenzia o con bonifico", async () => {
    await preferisce(ID_TIGLI, "agenzia");
    const { casa } = (await apre(MARTA)).dati;
    expect(casa).toMatchObject({
      titolo: "Gennaio: Luca Benassi ha pagato il 12 gennaio, in agenzia",
      calma: null,
      consegna: null,
      importi: ["canone 1.180,00 €", "spese 95,00 €"],
      pagamenti: [{ testo: null, ricevuta: { href: `/ricevute/${ricevuta}`, nome: "n.\u00a01/2027" } }],
      soldi: [IN_AGENZIA],
      prossimo: null,
    });
    await preferisce(ID_TIGLI, "bonifico");
    expect((await apre(MARTA)).dati.casa?.soldi).toEqual([{ frase: "ƎE ti manda 1.211,25 € con bonifico entro il 22 gennaio. Non devi fare nulla.", conto: CONTO }]);
    expect((await apre(PAOLO)).dati.casa).toMatchObject({
      titolo: "Gennaio: Luca Benassi ha pagato il 12 gennaio, in agenzia",
      soldi: [{ frase: "ƎE manda 1.211,25 € con bonifico a Marta Ferri entro il 22 gennaio.", conto: CONTO }],
    });
    await preferisce(ID_TIGLI, "agenzia");
    expect((await apre(PAOLO)).dati.casa?.soldi).toEqual([PER_MARTA]);
  });

  test("se al banco non hanno segnato come vuole i soldi, con ƎE si ritirano in agenzia", async () => {
    await preferisce(ID_TIGLI, null);
    expect((await apre(MARTA)).dati.casa?.soldi).toEqual([IN_AGENZIA]);
    expect((await apre(PAOLO)).dati.casa?.soldi).toEqual([PER_MARTA]);
  });

  test("il termine si legge solo se i soldi arrivano con bonifico; il compenso si legge com'è scritto nell'incarico", async () => {
    const chiFaCosa = async () => (await apre(MARTA)).dati.casa?.chiFaCosa.slice(2);
    const PER_CHI = ["Anche la parte di Paolo Gentile.", "Per cambiare chi lo riceve, chiama ƎE."];
    const compenso = { nome: "Compenso di ƎE", righe: ["Si trattiene dal canone: 5% di canone e spese, IVA compresa"] };
    const conferma = { nome: "Chi conferma a ƎE di averlo ricevuto", righe: ["Marta Ferri"] };
    expect(await chiFaCosa()).toEqual([{ nome: "ƎE consegna il canone a", righe: ["Marta Ferri", ...PER_CHI] }, conferma, compenso]);
    await preferisce(ID_TIGLI, "bonifico");
    expect(await chiFaCosa()).toEqual([{ nome: "ƎE consegna il canone a", righe: ["Marta Ferri, entro 10 giorni dall'incasso", ...PER_CHI] }, conferma, compenso]);
    await preferisce(ID_TIGLI, null);
  });

  test("chi abita la casa non riceve né la preferenza né il compenso né il netto né il giorno della consegna", async () => {
    await preferisce(ID_TIGLI, "bonifico");
    for (const email of [LUCA, ANNA])
      for (const indirizzo of ["/casa", `/casa/${ID_TIGLI}`, "/ricevute", `/ricevute/${ricevuta}`]) {
        const { stato, testo } = await apre(email, indirizzo);
        expect(stato).toBe(200);
        expect(testo).not.toMatch(/compenso|bonifico|ritir|22 gennaio|consegna_?preferita|percentuale|63,75|1\.211,25|:6375\b|121125|"termine"/i);
      }
    await preferisce(ID_TIGLI, null);
  });

  test("il PDF che arriva ai clienti è quello salvato, byte per byte", async () => {
    const [salvato] = await righe<{ contenuto: Buffer }>("select contenuto from file_della_ricevuta where ricevuta_id = $1 and tipo = 'pdf'", [ricevuta]);
    expect(salvato?.contenuto.subarray(0, 5).toString()).toBe("%PDF-");
    for (const email of [LUCA, ANNA, MARTA, PAOLO]) {
      const risposta = (await apre(email, `/ricevute/${ricevuta}/ricevuta.pdf`)).dati as unknown as Response;
      expect(Buffer.from(await risposta.arrayBuffer()).equals(salvato?.contenuto ?? Buffer.alloc(0)), email).toBe(true);
    }
    expect((await apre(GIORGIO, `/ricevute/${ricevuta}/ricevuta.pdf`)).stato).toBe(404);
  });

  test("«Ricevute»: il mese pagato, la sua ricevuta con chi l'ha registrata, e da quando ci sono", async () => {
    const { dati, testo } = await apre(LUCA, "/ricevute");
    expect(dati).toMatchObject({
      case: [{ id: ID_TIGLI, nome: "Via dei Tigli 14, int. 3, Bologna", scelta: true }],
      anni: [{ anno: "2027", scelto: true }],
      mesi: [{ nome: "Gennaio", href: `/ricevute?casa=${ID_TIGLI}&mese=2027-01`, scelto: true, stato: "pagato" }],
      mese: {
        titolo: "Gennaio in breve",
        fatti: [
          { nome: "Da pagare entro", valore: "5 gennaio 2027" },
          { nome: "Canone e spese", valore: "1.275,00 €" },
        ],
      },
      altre: [],
    });
    expect(dati.ricevuta).toEqual({
      id: ricevuta,
      titolo: "Ricevuta n.\u00a01/2027",
      importo: "1.275,00 €",
      testo: "Pagati da Luca Benassi in contanti, in agenzia, martedì 12 gennaio 2027. Li ha ricevuti ƎE.",
      righe: [{ nome: "Gennaio 2027", valore: "1.275,00 €" }],
      casa: "Via dei Tigli 14, int. 3, Bologna",
      registrata: "Pagamento registrato da Sara Bianchi per ƎE il 12 gennaio 2027. L'originale è il foglio firmato, con la marca da bollo, che l'agenzia dà a chi paga.",
      pdf: `/ricevute/${ricevuta}/ricevuta.pdf`,
      nomeDelFile: "Ricevuta-1-2027.pdf",
    });
    expect(testo).not.toMatch(/compenso|anteprima|foglio\.pdf/);
    // La stessa, aperta dalla casa.
    expect((await apre(LUCA, `/ricevute/${ricevuta}`)).dati.ricevuta).toEqual(dati.ricevuta);
  });

  test("Giorgio, di un'altra casa, non la trova da nessuna parte", async () => {
    for (const indirizzo of ["/ricevute", `/ricevute?casa=${ID_TIGLI}&mese=2027-01`]) {
      const { dati, testo } = await apre(GIORGIO, indirizzo);
      expect(dati.ricevuta).toBeNull();
      expect(testo).not.toMatch(/Tigli|Benassi|1\.275/);
    }
    expect((await apre(GIORGIO, `/ricevute/${ricevuta}`)).stato).toBe(404);
  });

  test("a febbraio il mese nuovo è da pagare, e gennaio resta in «Ricevute»", async () => {
    await notte("2027-02-01");
    il("2027-02-01");
    expect((await apre(LUCA)).dati.casa).toMatchObject({ titolo: "Febbraio: paghi entro venerdì 5", pagamenti: [], prossimo: null });
    expect((await apre(LUCA, "/ricevute")).dati.mesi.map((m) => m.nome)).toEqual(["Gennaio"]);
  });
});

// Via del Pratello 2: 910,00 € al mese, con gli acconti ammessi. Chiara paga 500,00 € il 3 febbraio e il resto il 9.
describe("un acconto, per chi abita e per chi possiede", () => {
  const CHIARA = "chiara.due@esempio.it";
  beforeAll(async () => {
    await creaCasa(prova.pool, 2, { parziali: true });
    await conAccount(personaN(2), CHIARA);
    await notte("2027-02-01");
    await preferisce(casaN(2), "agenzia");
  });

  test("prima della scadenza: che cosa è arrivato, che cosa manca, entro quando", async () => {
    il("2027-02-03");
    const ricevuta = await paga(personaN(2), casaN(2), [["2027-02-01", 91_000]], "500,00");
    expect(await laCasa(CHIARA, casaN(2))).toMatchObject({
      occhiello: "Prossimo pagamento",
      titolo: "Febbraio: mancano 410,00 €",
      calma: "Da pagare entro venerdì 5.",
      totale: null,
      importi: ["canone 850,00 €", "spese 60,00 €", "già arrivati 500,00 €", "mancano 410,00 €"],
      dove: { inAgenzia: true },
      pagamenti: [
        {
          testo: "500,00 € pagati in contanti, in agenzia, mercoledì 3 febbraio. Ricevuta n.\u00a02/2027.",
          ricevuta: { href: `/ricevute/${ricevuta}`, nome: "n.\u00a02/2027" },
        },
      ],
      prossimo: null,
    });
    expect(await laCasa(MARTA, casaN(2))).toMatchObject({
      titolo: "Febbraio: pagato in parte",
      // Che cosa può fare lo dicono i soldi arrivati, qui sotto: «Per ora non devi fare nulla» li contraddiceva.
      calma: "Sono arrivati 500,00 €, mancano 410,00 €: da pagare entro il 5.",
      importi: ["canone 850,00 €", "spese 60,00 €"],
      consegna: null,
      pagamenti: [{ testo: "Chiara Monti ha pagato 500,00 € il 3 febbraio, in agenzia.", ricevuta: { href: `/ricevute/${ricevuta}`, nome: "n.\u00a02/2027" } }],
      soldi: [{ frase: "475,00 € ti aspettano in agenzia dal 3 febbraio. Passa quando vuoi, negli orari di apertura.", conto: "500,00 € meno il compenso di ƎE, 25,00 €." }],
    });
  });

  test("dopo la scadenza quello che manca era da pagare, e lo dice a tutti e due senza dare compiti a Marta", async () => {
    il("2027-02-06");
    const chiara = await laCasa(CHIARA, casaN(2));
    expect([chiara?.occhiello, chiara?.titolo, chiara?.calma]).toEqual(["Febbraio 2027", "Febbraio: mancano 410,00 €", "Erano da pagare entro il 5."]);
    expect(chiara?.giaPagato).toBe("Se hai pagato in agenzia e qui non risulta, chiama ƎE: controllano la ricevuta con te.");
    expect((await laCasa(MARTA, casaN(2)))?.calma).toBe(
      "Sono arrivati 500,00 €, mancano 410,00 €: erano da pagare entro il 5. Connetto non manda solleciti all'inquilino: se serve, è ƎE a sentire l'inquilino.",
    );
    // In «Le mie case» la riga breve.
    const stati = (await apre(MARTA)).dati.gruppi[0]?.case.map((c) => c.stato);
    expect(stati).toContain("Pagato in parte: mancano 410,00 €");
  });

  test("in «Ricevute» il mese pagato in parte non ha la spunta, e dice quanto manca", async () => {
    const { dati } = await apre(CHIARA, "/ricevute");
    expect(dati.mesi).toMatchObject([{ nome: "Febbraio", stato: "in-parte" }]);
    expect(dati.mese?.fatti.slice(-2)).toEqual([
      { nome: "Arrivati a ƎE", valore: "500,00 €" },
      { nome: "Mancano", valore: "410,00 €" },
    ]);
    expect(dati.ricevuta?.righe).toEqual([{ nome: "Febbraio 2027", valore: "500,00 €" }]);
  });

  test("arrivato il resto il mese è pagato, con le due ricevute per tutti e due", async () => {
    il("2027-02-09");
    await paga(personaN(2), casaN(2), [["2027-02-01", 41_000]], "410,00");
    const chiara = await laCasa(CHIARA, casaN(2));
    expect([chiara?.titolo, chiara?.totale, chiara?.prossimo]).toEqual(["Febbraio è pagato", "910,00 €", "Marzo: 910,00 €, entro il 5"]);
    expect(chiara?.pagamenti.map((p) => p.testo)).toEqual([
      "500,00 € pagati in contanti, in agenzia, mercoledì 3 febbraio. Ricevuta n.\u00a02/2027.",
      "410,00 € pagati in contanti, in agenzia, martedì 9 febbraio. Ricevuta n.\u00a03/2027.",
    ]);
    const marta = await laCasa(MARTA, casaN(2));
    expect(marta?.titolo).toBe("Febbraio è pagato");
    expect(marta?.pagamenti.map((p) => p.testo)).toEqual(["Chiara Monti ha pagato 500,00 € il 3 febbraio, in agenzia.", "Chiara Monti ha pagato 410,00 € il 9 febbraio, in agenzia."]);
    expect(marta?.soldi).toEqual([
      { frase: "475,00 € ti aspettano in agenzia dal 3 febbraio.", conto: "500,00 € meno il compenso di ƎE, 25,00 €." },
      { frase: "389,50 € ti aspettano in agenzia dal 9 febbraio. Passa quando vuoi, negli orari di apertura.", conto: "410,00 € meno il compenso di ƎE, 20,50 €." },
    ]);
    const { dati } = await apre(CHIARA, "/ricevute");
    expect([dati.mesi[0]?.stato, dati.ricevuta?.titolo, dati.altre.map((r) => r.titolo)]).toEqual(["pagato", "Ricevuta n.\u00a03/2027", ["Ricevuta n.\u00a02/2027"]]);
  });
});

// Via del Pratello 3: il 25 febbraio Chiara paga febbraio e marzo insieme, con una ricevuta sola.
describe("un mese pagato in anticipo", () => {
  const CHIARA = "chiara.tre@esempio.it";
  let ricevuta: string;
  beforeAll(async () => {
    il("2027-02-25");
    await creaCasa(prova.pool, 3);
    await conAccount(personaN(3), CHIARA);
    await notte("2027-02-25");
    await preferisce(casaN(3), "bonifico");
    ricevuta = await paga(personaN(3), casaN(3), [["2027-02-01", 91_000], ["2027-03-01", 91_000]], "1.820,00");
  });

  test("a febbraio: il mese è pagato, marzo pure, e il prossimo è aprile", async () => {
    const chiara = await laCasa(CHIARA, casaN(3));
    expect(chiara).toMatchObject({
      titolo: "Febbraio è pagato",
      totale: "910,00 €",
      pagamenti: [{ testo: "Pagato in contanti, in agenzia, giovedì 25 febbraio. Ricevuta n.\u00a04/2027.", ricevuta: { href: `/ricevute/${ricevuta}` } }],
      inAnticipo: [{ testo: "Marzo è già pagato, in anticipo, con la stessa ricevuta.", ricevuta: null }],
      prossimo: "Aprile: 910,00 €, entro il 5",
    });
    const marta = await laCasa(MARTA, casaN(3));
    expect(marta).toMatchObject({
      titolo: "Febbraio: Chiara Monti ha pagato il 25 febbraio, in agenzia",
      soldi: [{ frase: "ƎE ti manda 864,50 € con bonifico entro il 7 marzo. Non devi fare nulla.", conto: "910,00 € meno il compenso di ƎE, 45,50 €." }],
      inAnticipo: [{ testo: "Marzo: Chiara Monti ha già pagato, in anticipo, con la stessa ricevuta. ƎE ti manda 864,50 € con bonifico entro il 7 marzo. 910,00 € meno il compenso di ƎE, 45,50 €.", ricevuta: null }],
    });
  });

  test("la ricevuta dice tutti e due i mesi, e si trova da ognuno", async () => {
    const { dati } = await apre(CHIARA, "/ricevute");
    // Il più recente per primo: è quello che si cerca, e si vede senza scorrere.
    expect(dati.mesi.map((m) => m.nome)).toEqual(["Marzo", "Febbraio"]);
    expect(dati.ricevuta?.righe).toEqual([
      { nome: "Febbraio 2027", valore: "910,00 €" },
      { nome: "Marzo 2027", valore: "910,00 €" },
    ]);
    expect((await apre(CHIARA, dati.mesi[1]?.href)).dati.ricevuta?.id).toBe(ricevuta);
  });

  test("a marzo il mese risulta pagato dal primo giorno, con il giorno del pagamento", async () => {
    il("2027-03-01");
    await notte("2027-03-01");
    expect(await laCasa(CHIARA, casaN(3))).toMatchObject({
      titolo: "Marzo è pagato",
      pagamenti: [{ testo: "Pagato in contanti, in agenzia, giovedì 25 febbraio. Ricevuta n.\u00a04/2027." }],
      inAnticipo: [],
      prossimo: "Aprile: 910,00 €, entro il 5",
    });
    expect((await laCasa(MARTA, casaN(3)))?.titolo).toBe("Marzo: Chiara Monti ha pagato il 25 febbraio, in agenzia");
  });

  test("con marzo in anticipo e poi un acconto di aprile, il prossimo pagamento dice quanto manca", async () => {
    il("2027-03-10");
    await prova.pool.query("begin; set local session_replication_role = replica; update incarico set parziali = true where casa_id = '" + casaN(3) + "'; commit");
    await paga(personaN(3), casaN(3), [["2027-04-01", 91_000]], "300,00");
    const chiara = await laCasa(CHIARA, casaN(3));
    expect(chiara?.prossimo).toBe("Aprile: mancano 610,00 €, entro il 5");
    expect(chiara?.inAnticipo.map((a) => a.testo)).toEqual(["300,00 € di aprile pagati in anticipo, in contanti, in agenzia, mercoledì 10 marzo. Ricevuta n.\u00a05/2027."]);
  });

  test("se l'affitto finisce prima, non c'è un prossimo pagamento", async () => {
    await prova.pool.query("begin; set local session_replication_role = replica; update locazione set al = '2027-03-31' where id = '" + locazioneN(3) + "'; commit");
    expect((await laCasa(CHIARA, casaN(3)))?.prossimo).toBeNull();
    await prova.pool.query("begin; set local session_replication_role = replica; update locazione set al = null where id = '" + locazioneN(3) + "'; commit");
  });

  test("chi entra dopo il pagamento legge che il mese è pagato, ma non una ricevuta con mesi di prima di lui", async () => {
    const id = randomUUID();
    await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Bruno', 'Sala')", [id, ID_AGENZIA]);
    await conAccount(id, "bruno.sala@esempio.it");
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-03-08')", [locazioneN(3), id, ID_AGENZIA]);
    const { dati, testo } = await apre("bruno.sala@esempio.it");
    expect(dati.casa).toMatchObject({
      titolo: "Marzo è pagato",
      pagamenti: [{ testo: "Ha pagato Chiara Monti in contanti, in agenzia, giovedì 25 febbraio. La ricevuta comprende un mese prima del tuo arrivo: ce l'ha chi ha pagato.", ricevuta: null }],
    });
    expect(testo).not.toContain(ricevuta);
    expect((await apre("bruno.sala@esempio.it", `/ricevute/${ricevuta}`)).stato).toBe(404);
    expect((await apre("bruno.sala@esempio.it", "/ricevute")).testo).not.toContain(ricevuta);
  });
});

// La casa della Glicini, affittata a Studio Verdi: le ricevute le legge chi rappresenta oggi ognuna delle due.
describe("la casa di una società", () => {
  const RAPPRESENTA_LO_STUDIO = "chiara.quattro@esempio.it";
  let ricevuta: string;
  beforeAll(async () => {
    il("2027-04-06");
    await creaCasa(prova.pool, 4, { dellaSocieta: true, societa: true, dal: "2027-04-01", attivaDal: "2027-04-01" });
    await conAccount(personaN(4), RAPPRESENTA_LO_STUDIO);
    await notte("2027-04-06");
    ricevuta = await paga(personaN(4), casaN(4), [["2027-04-01", 91_000]], "910,00");
  });

  test("chi rappresenta la proprietà legge chi ha pagato e a chi arrivano i soldi; chi rappresenta lo studio la sua ricevuta", async () => {
    expect(await laCasa(MARTA, casaN(4))).toMatchObject({
      perLa: "Glicini Immobiliare S.r.l.",
      titolo: "Aprile: Studio Verdi S.a.s. ha pagato il 6 aprile, in agenzia",
      soldi: [{ frase: "864,50 € per Glicini Immobiliare S.r.l. ti aspettano in agenzia dal 6 aprile. Passa quando vuoi, negli orari di apertura.", conto: "910,00 € meno il compenso di ƎE, 45,50 €." }],
    });
    await preferisce(casaN(4), "bonifico");
    expect((await laCasa(MARTA, casaN(4)))?.soldi).toMatchObject([{ frase: "ƎE manda 864,50 € con bonifico a Glicini Immobiliare S.r.l. entro il 16 aprile. Non devi fare nulla." }]);
    const { dati } = await apre(RAPPRESENTA_LO_STUDIO);
    expect(dati.casa?.pagamenti[0]).toEqual({
      testo: "Pagato in contanti, in agenzia, martedì 6 aprile. Ricevuta n.\u00a06/2027.",
      ricevuta: { href: `/ricevute/${ricevuta}`, nome: "n.\u00a06/2027" },
    });
    expect((await apre(RAPPRESENTA_LO_STUDIO, `/ricevute/${ricevuta}`)).dati.ricevuta?.testo).toBe(
      "Pagati da Studio Verdi S.a.s. in contanti, in agenzia, martedì 6 aprile 2027. Li ha ricevuti ƎE.",
    );
  });

  test("chi non le rappresenta più non legge niente, nemmeno il file; chi arriva dopo sì", async () => {
    const cambia = (societa: string, prima: string, dopo: string) =>
      prova.pool.query(`begin; set local session_replication_role = replica;
        update rappresentante set al = '2027-04-06' where societa_id = '${societa}' and persona_id = '${prima}';
        insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ('${societa}', '${dopo}', '${ID_AGENZIA}', '2027-04-07', 'visura-camerale', '2027-04-07');
        commit`);
    await cambia(GLICINI, idDi("proprietario"), idDi("proprietario di un'altra casa"));
    await cambia(societaN(4), personaN(4), idDi("ex inquilino"));
    const esiti = async (email: string) => [(await apre(email, `/ricevute/${ricevuta}`)).stato, (await apre(email, `/ricevute/${ricevuta}/ricevuta.pdf`)).stato];
    // L'ultimo giorno ancora sì.
    expect([await esiti(MARTA), await esiti(RAPPRESENTA_LO_STUDIO), await esiti(GIORGIO)]).toEqual([[200, 200], [200, 200], [404, 404]]);
    il("2027-04-07");
    expect([await esiti(MARTA), await esiti(RAPPRESENTA_LO_STUDIO)]).toEqual([[404, 404], [404, 404]]);
    expect([await esiti(GIORGIO), await esiti("marco.rinaldi@esempio.it")]).toEqual([[200, 200], [200, 200]]);
    for (const email of [MARTA, RAPPRESENTA_LO_STUDIO]) expect((await apre(email, "/ricevute")).testo).not.toContain(ricevuta);
  });

  test("chi rappresentava la società che ha pagato, e poi abita la casa per conto suo, legge solo i mesi suoi", async () => {
    await prova.pool.query("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, '2027-05-01')", [locazioneN(4), personaN(4), ID_AGENZIA]);
    il("2027-05-02");
    await notte("2027-05-02");
    expect((await apre(RAPPRESENTA_LO_STUDIO)).stato).toBe(200);
    expect(await laCasa(RAPPRESENTA_LO_STUDIO, casaN(4))).toMatchObject({ titolo: "Maggio: paghi entro mercoledì 5" });
    expect((await apre(RAPPRESENTA_LO_STUDIO, `/ricevute/${ricevuta}`)).stato).toBe(404);
    expect((await apre(RAPPRESENTA_LO_STUDIO, "/ricevute")).testo).not.toContain(ricevuta);
  });
});

// Via del Pratello 5 e 6: una cifra fissa al mese, pagata a pezzi, e una casa firmata prima che l'incarico avesse la regola.
describe("gli altri compensi, dopo il pagamento", () => {
  const soldi = async (n: number) => (await laCasa(MARTA, casaN(n)))?.soldi;
  beforeAll(async () => {
    il("2027-05-03");
    const nuova = { dal: "2027-05-01", attivaDal: "2027-05-01", parziali: true };
    await creaCasa(prova.pool, 5, { ...nuova, regola: { come: "fisso", valore: 5_000, iva: "compresa" } });
    await creaCasa(prova.pool, 6, { ...nuova, senzaRegola: true });
    await notte("2027-05-03");
  });

  test("la cifra fissa si prende una volta sola, dal primo incasso, e se non basta dal seguente", async () => {
    await paga(personaN(5), casaN(5), [["2027-05-01", 91_000]], "40,00");
    const primo = { frase: "40,00 € vanno tutti al compenso di ƎE: da consegnare non resta niente.", conto: null };
    expect(await soldi(5)).toEqual([primo]);
    il("2027-05-04");
    await paga(personaN(5), casaN(5), [["2027-05-01", 87_000]], "500,00");
    il("2027-05-05");
    await paga(personaN(5), casaN(5), [["2027-05-01", 37_000]], "370,00");
    // In tutto 860,00 €: 910,00 € meno 50,00 €, come se fosse arrivato in una volta sola.
    expect(await soldi(5)).toEqual([
      primo,
      { frase: "490,00 € ti aspettano in agenzia dal 4 maggio.", conto: "500,00 € meno il resto del compenso di ƎE, 10,00 €." },
      { frase: "370,00 € ti aspettano in agenzia dal 5 maggio. Passa quando vuoi, negli orari di apertura.", conto: "Il compenso di ƎE per questo mese è già stato trattenuto." },
    ]);
  });

  test("senza la regola si legge «meno il compenso di ƎE», senza una cifra e senza un conto (scelta K)", async () => {
    await paga(personaN(6), casaN(6), [["2027-05-01", 91_000]], "910,00");
    expect(await soldi(6)).toEqual([{ frase: "910,00 €, meno il compenso di ƎE, ti aspettano in agenzia dal 5 maggio. Passa quando vuoi, negli orari di apertura.", conto: null }]);
    await preferisce(casaN(6), "bonifico");
    expect(await soldi(6)).toEqual([{ frase: "ƎE ti manda 910,00 €, meno il compenso di ƎE, con bonifico entro il 15 maggio. Non devi fare nulla.", conto: null }]);
  });
});
