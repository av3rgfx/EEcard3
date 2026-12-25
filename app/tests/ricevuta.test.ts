import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { FILE_FINTI } from "../prova/file-finti";
import { caricaViaDeiTigli, ID_AGENZIA } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { correggiIlCanone } from "../src/lavoro/correzione.server";
import { anteprimaDellIncasso, paginaDellIncasso, registraLIncasso } from "../src/lavoro/incasso.server";
import type { ParoleDellaRicevuta } from "../src/lavoro/ricevuta";
import { fileDellaRicevuta } from "../src/lavoro/ricevuta.server";
import { canoniDelMese } from "../src/notte/canoni.server";
import * as typst from "../src/typst.server";
import { databaseVuoto } from "./aiuto";
import { casaN, creaCasa, locazioneN, personaN } from "./incassi";

// La ricevuta: il foglio e il PDF nella stessa transazione dell'incasso, salvati una volta (pezzo 5, sessione 5c;
// docs/storie-di-prova.md, «Pezzo 5», storia 1, passi 2 e 3, e la casa di una società; ticket
// .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md, «Prove da scrivere prima del codice»). Solo dati inventati.

// Typst vero, ma si vede che cosa riceve e si può fermare.
vi.mock("../src/typst.server", async (originale) => {
  const vero = await originale<typeof typst>();
  return { ...vero, componi: vi.fn(vero.componi) };
});
const componi = vi.mocked(typst.componi);
let vero: typeof typst;

const ADESSO = new Date("2027-02-03T08:42:00Z"); // le 9:42 di mercoledì 3 febbraio 2027, a Roma
const OGGI = "2027-02-03";
const FEBBRAIO = "2027-02-01";
const MARZO = "2027-03-01";
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_PAOLO = "00000000-0000-4000-8000-000000000302";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const vincolo = (e: unknown) => {
  const errore = e as { constraint?: string; message: string };
  return errore.constraint ?? errore.message;
};
const rifiutata = (istruzione: string) => prova.pool.query(istruzione).then(() => "accettata", vincolo);
const notte = () => prova.db.transaction((tx) => canoniDelMese.fai(tx, FEBBRAIO));

async function operatore(idDiLavoro: string): Promise<Operatore> {
  const [chi] = await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDiLavoro],
  );
  if (!chi) throw new Error(`nessun operatore ${idDiLavoro}`);
  return chi;
}

type Modulo = { casa?: number; modulo?: string; mesi?: [string, number][]; importo?: string; da?: Operatore; adesso?: Date };
const diChi = ({ casa = 1, modulo = randomUUID() }: Modulo) => ({ personaId: personaN(casa), casaId: casaN(casa), modulo });
const campi = ({ mesi = [[FEBBRAIO, 91000]], importo = "910,00" }: Modulo) => ({ mesi: mesi.map(([mese, visto]) => `${mese}/${String(visto)}`), importo });
const registra = (m: Modulo = {}) => registraLIncasso(prova.db, m.da ?? sara, diChi(m), campi(m), m.adesso ?? ADESSO);
const anteprima = (m: Modulo = {}) => anteprimaDellIncasso(prova.db, m.da ?? sara, diChi(m), campi(m), OGGI);

// Che cosa ha ricevuto Typst dall'ultima registrazione, per il foglio e per il PDF.
const scritti = () => {
  const dati = componi.mock.calls.map(([c]) => c.dati as ParoleDellaRicevuta);
  return { foglio: dati.findLast((d) => d.uso === "foglio"), pdf: dati.findLast((d) => d.uso === "pdf") };
};
type Salvato = { ricevuta: string; numero: string; tipo: string; contenuto: Buffer; impronta: string };
const salvati = () =>
  righe<Salvato>(
    `select f.ricevuta_id as ricevuta, r.numero || '/' || r.anno as numero, f.tipo, f.contenuto, f.impronta
     from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id order by r.numero, f.tipo`,
  );
const quanti = async () =>
  (
    await righe<Record<string, number>>(
      `select (select count(*)::int from incasso) as incassi, (select count(*)::int from parte_dell_incasso) as parti, (select count(*)::int from ricevuta) as ricevute,
        (select count(*)::int from file_della_ricevuta) as file, (select count(*)::int from fatto where tipo = 'incasso-registrato') as fatti,
        (select count(*)::int from serie_delle_ricevute) as serie, (select count(*)::int from canone_del_mese) as mesi`,
    )
  )[0];
const NESSUNO = { incassi: 0, parti: 0, ricevute: 0, file: 0, fatti: 0, serie: 0, mesi: 1 };

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(ADESSO);
  vero = await vi.importActual<typeof typst>("../src/typst.server");
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await prova.pool.query(
    `insert into agenzia (id, nome) values ('${ID_ALTRA_AGENZIA}', 'Altra agenzia');
     insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ('${ID_PAOLA}', '${ID_ALTRA_AGENZIA}', 'Paola', 'Neri');
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', '${ID_PAOLA}', 'paola.neri@altra-esempio.it', true);`,
  );
  sara = await operatore(ID_SARA);
  paola = await operatore(ID_PAOLA);
});
beforeEach(async () => {
  componi.mockReset().mockImplementation(vero.componi);
  await prova.pool.query(`truncate casa, proprieta, incarico, locazione, inquilino, canone_del_mese, incasso, serie_delle_ricevute, societa cascade;
    delete from persona where id::text like '00000000-0000-4000-8000-0000cccc%';
    update agenzia set ragione_sociale = null, partita_iva = null, sede = null`);
  await creaCasa(prova.pool, 1);
  await notte();
});
afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("il foglio e il PDF nascono con l'incasso", () => {
  test("due file PDF, ognuno con la sua impronta, legati alla riga della ricevuta", async () => {
    expect(await registra()).toEqual({ esito: "registrato" });
    const file = await salvati();
    expect(file.map((f) => [f.numero, f.tipo])).toEqual([
      ["1/2027", "foglio"],
      ["1/2027", "pdf"],
    ]);
    for (const f of file) {
      expect(f.contenuto.subarray(0, 5).toString()).toBe("%PDF-");
      expect(f.impronta).toBe(createHash("sha256").update(f.contenuto).digest("hex"));
    }
    expect(file[0]?.impronta).not.toBe(file[1]?.impronta);
  });

  test("ci sono scritti il numero dato, chi paga, per conto di chi, la casa, il mese e chi ha registrato", async () => {
    await prova.pool.query("update persona set forma = case nome when 'Marta' then 'femminile' else 'maschile' end where nome in ('Marta', 'Paolo')");
    await prova.pool.query(`insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ('${casaN(1)}', '${ID_PAOLO}', '${ID_AGENZIA}', '2020-01-01')`);
    await prova.pool.query(`insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
      select id, agenzia_id, '${ID_PAOLO}', '${ID_PAOLO}', '2020-01-02', 'banco', '${ID_SARA}' from incarico`);
    expect(await registra()).toEqual({ esito: "registrato" });
    expect(scritti().foglio).toMatchObject({
      numero: "n.\u00a01/2027",
      data: "3 febbraio 2027",
      agenzia: { ragioneSociale: null, partitaIva: null, sede: null, banco: "Via dell'Indipendenza 21, Bologna" },
      chiPaga: "Chiara Monti, in affitto",
      ricevutoPer: "Ricevuto da ƎE per conto di",
      perContoDi: ["Marta Ferri, proprietaria", "Paolo Gentile, proprietario"],
      casa: "Via del Pratello 1, int. 2, Bologna",
      mesi: [{ mese: "Febbraio 2027", cifre: ["850,00 €", "60,00 €", "910,00 €"] }],
      pagato: "910,00 €",
      bollo: true,
      firma: "Sara Bianchi",
      registrata: "Registrata da Sara Bianchi il 3 febbraio 2027 alle 9:42.",
    });
    expect(scritti().pdf).toEqual({ ...scritti().foglio, uso: "pdf" });
  });

  test("i dati di ƎE, quando ci sono, e il CAP della casa", async () => {
    await prova.pool.query("update agenzia set ragione_sociale = 'Agenzia Inventata S.r.l.', partita_iva = '01234565008', sede = 'Via Inventata 1, 40100 Bologna'");
    await prova.pool.query("update casa set cap = '40122'");
    expect(await registra()).toEqual({ esito: "registrato" });
    expect(scritti().foglio).toMatchObject({
      agenzia: { ragioneSociale: "Agenzia Inventata S.r.l.", partitaIva: "01234565008", sede: "Via Inventata 1, 40100 Bologna" },
      casa: "Via del Pratello 1, int. 2, 40122 Bologna",
    });
    expect(await rifiutata("update agenzia set partita_iva = '01234565009'")).toBe("agenzia_partita_iva_valida");
    expect(await rifiutata("update casa set cap = '4012'")).toBe("casa_cap");
  });

  test("due mesi, uno in anticipo, e un acconto: dovuto, pagato e residuo mese per mese", async () => {
    await creaCasa(prova.pool, 2, { parziali: true });
    await notte();
    const mesi: [string, number][] = [[FEBBRAIO, 91000], [MARZO, 91000]];
    expect(await registra({ casa: 2, mesi, importo: "1.000,00" })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.colonne).toEqual(["Canone", "Spese", "Dovuto", "Pagato", "Residuo"]);
    expect(scritti().foglio?.mesi).toEqual([
      { mese: "Febbraio 2027", cifre: ["850,00 €", "60,00 €", "910,00 €", "910,00 €", "0,00 €"] },
      { mese: "Marzo 2027", cifre: ["850,00 €", "60,00 €", "910,00 €", "90,00 €", "820,00 €"] },
    ]);
    // Il resto, con una ricevuta sua che dice che cosa era già arrivato.
    expect(await registra({ casa: 2, mesi: [[MARZO, 82000]], importo: "820" })).toEqual({ esito: "registrato" });
    expect(scritti().foglio).toMatchObject({
      numero: "n.\u00a02/2027",
      mesi: [{ mese: "Marzo 2027", cifre: ["850,00 €", "60,00 €", "910,00 €", "90,00 €", "820,00 €", "0,00 €"] }],
      sopraIlTotale: [{ etichetta: "Dovuto", cifra: "910,00 €" }, { etichetta: "Già pagato", cifra: "90,00 €" }],
    });
  });

  test("dopo una correzione, il canone e le spese giusti", async () => {
    expect((await correggiIlCanone(prova.db, sara, casaN(1), { canone: "880", oneri: "60", giornoDiScadenza: "5", motivo: "copiato male dal contratto", versione: "1" }, OGGI)).esito).toBe("corretta");
    expect(await registra({ mesi: [[FEBBRAIO, 94000]], importo: "940" })).toEqual({ esito: "registrato" });
    expect(scritti().foglio?.mesi).toEqual([{ mese: "Febbraio 2027", cifre: ["880,00 €", "60,00 €", "940,00 €"] }]);
  });

  test("la casa di una società: «in nome e per conto di», e non è una fattura", async () => {
    await creaCasa(prova.pool, 2, { dellaSocieta: true });
    await notte();
    expect(await registra({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(scritti().foglio).toMatchObject({ ricevutoPer: "Ricevuto da ƎE in nome e per conto di", perContoDi: ["Glicini Immobiliare S.r.l., proprietaria"], nonEFattura: true });
    // Il modulo lo sa prima, per avvisare chi vuole la fattura.
    await prova.pool.query("truncate incasso cascade");
    const di = async (casa: number) => {
      const letta = await paginaDellIncasso(prova.db, sara, diChi({ casa }), OGGI);
      return letta && !letta.registrato ? letta.daPagare.dellaSocieta : null;
    };
    expect([await di(2), await di(1)]).toEqual([true, false]);
  });

  test("una società che paga l'affitto", async () => {
    await creaCasa(prova.pool, 2, { societa: true });
    await notte();
    expect(await registra({ casa: 2 })).toEqual({ esito: "registrato" });
    expect(scritti().foglio).toMatchObject({ chiPaga: "Studio Verdi S.a.s., inquilina", nonEFattura: false, ricevutoPer: "Ricevuto da ƎE per conto di" });
  });

  test("lo stesso modulo inviato di nuovo non rifà i file", async () => {
    const modulo = randomUUID();
    expect(await registra({ modulo })).toEqual({ esito: "registrato" });
    const prima = await salvati();
    componi.mockClear();
    expect(await registra({ modulo })).toEqual({ esito: "registrato" });
    expect(componi).not.toHaveBeenCalled();
    expect(await salvati()).toEqual(prima);
  });
});

describe("se il PDF non si fa, l'incasso non c'è", () => {
  test.each([
    ["Typst fallisce", () => Promise.reject(new vero.TypstNonRiuscito("TYPST_USCITA"))],
    ["Typst manca", () => Promise.reject(new vero.TypstNonRiuscito("TYPST_AVVIO"))],
  ])("%s: niente incasso, il numero non è bruciato, e con lo stesso modulo si riprova", async (_, comeVa) => {
    componi.mockImplementation(comeVa);
    const modulo = randomUUID();
    // In anticipo su marzo: torna indietro anche il mese aperto in quel momento.
    expect(await registra({ modulo, mesi: [[FEBBRAIO, 91000], [MARZO, 91000]], importo: "1820" })).toMatchObject({ esito: "senza-ricevuta" });
    expect(await quanti()).toEqual(NESSUNO);
    componi.mockImplementation(vero.componi);
    expect(await registra({ modulo })).toEqual({ esito: "registrato" });
    expect((await salvati()).map((f) => f.numero)).toEqual(["1/2027", "1/2027"]);
  });

  test("uno dei due non riesce: non resta nemmeno l'altro", async () => {
    componi.mockImplementation((c) => ((c.dati as ParoleDellaRicevuta).uso === "pdf" ? Promise.reject(new vero.TypstNonRiuscito("TYPST_USCITA")) : vero.componi(c)));
    expect(await registra()).toMatchObject({ esito: "senza-ricevuta" });
    expect(await quanti()).toEqual(NESSUNO);
  });

  test("Typst che non risponde si ferma al tempo massimo e non lascia incassi a metà; chi aspettava il numero va avanti", async () => {
    await creaCasa(prova.pool, 2);
    await notte();
    const programma = process.env.CONNETTO_TYPST;
    // Il primo incasso trova un programma che non finisce mai; gli altri quello vero.
    componi.mockImplementation((c) => {
      const primo = (c.dati as ParoleDellaRicevuta).casa.startsWith("Via del Pratello 1,");
      if (primo) process.env.CONNETTO_TYPST = "/usr/bin/yes";
      const fatto = vero.componi({ ...c, tempoMassimoMs: primo ? 400 : 5000 });
      if (programma === undefined) delete process.env.CONNETTO_TYPST;
      else process.env.CONNETTO_TYPST = programma;
      return fatto;
    });
    const inizio = performance.now();
    const [primo, secondo] = await Promise.all([registra(), registra({ casa: 2 })]);
    expect(performance.now() - inizio).toBeLessThan(4000);
    expect(primo).toMatchObject({ esito: "senza-ricevuta" });
    expect(secondo).toEqual({ esito: "registrato" });
    expect(await righe("select i.locazione_id as locazione, r.numero from incasso i join ricevuta r on r.incasso_id = i.id")).toEqual([{ locazione: locazioneN(2), numero: 1 }]);
  });

  test("con Typst fermo e il banco pieno, chi apre una pagina trova ancora posto nel database", async () => {
    for (let n = 2; n <= 12; n += 1) await creaCasa(prova.pool, n);
    await notte();
    let fermati = (): void => undefined;
    const fermo = new Promise<never>((_, no) => {
      fermati = () => {
        no(new vero.TypstNonRiuscito("TYPST_TEMPO"));
      };
    });
    componi.mockImplementation(() => fermo);
    const tutti = Array.from({ length: 12 }, (_, n) => registra({ casa: n + 1 }));
    await vi.waitUntil(() => componi.mock.calls.length > 0);
    // Il tempo di mettersi in fila per il numero.
    await new Promise((fatto) => setTimeout(fatto, 300));
    const pagina = await Promise.race([
      prova.pool.query("select 1").then(() => "servita"),
      new Promise((fatto) => setTimeout(fatto, 1000, "in attesa")),
    ]);
    fermati();
    expect(new Set((await Promise.all(tutti)).map((e) => e.esito))).toEqual(new Set(["senza-ricevuta"]));
    expect(pagina).toBe("servita");
    expect((await quanti())?.incassi).toBe(0);
  });

  test("un errore che non è di Typst resta un errore", async () => {
    componi.mockImplementation(() => Promise.reject(new Error("altro")));
    await expect(registra()).rejects.toThrow("altro");
    expect(await quanti()).toEqual(NESSUNO);
  });
});

describe("salvati una volta, nessuno li cambia", () => {
  test("nel database non si cambiano, non si cancellano, non se ne aggiungono e l'impronta non si sceglie", async () => {
    await registra();
    expect(await rifiutata("update file_della_ricevuta set contenuto = '%PDF-altro'")).toBe("file_della_ricevuta_conservata");
    expect(await rifiutata("delete from file_della_ricevuta")).toBe("file_della_ricevuta_conservata");
    expect(await rifiutata("insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) select id, 'pdf', '%PDF-altro' from ricevuta")).toBe("file_della_ricevuta_uno_per_tipo");
    expect(await rifiutata("insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) select id, 'altro', '%PDF-altro' from ricevuta")).toBe("file_della_ricevuta_tipo");
    expect(await rifiutata("insert into file_della_ricevuta (ricevuta_id, tipo, contenuto, impronta) select id, 'pdf', '%PDF-altro', 'x' from ricevuta")).toContain("impronta");
  });

  test("un incasso senza i suoi due file non passa, nemmeno scritto nel database", async () => {
    const scrivi = async (file: string) => {
      const c = await prova.pool.connect();
      const id = randomUUID();
      try {
        await c.query("begin");
        await c.query(
          `insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id, registrato_il)
           values ($1, $2, $3, $4, '${OGGI}', 91000, 'contanti', 'banco', $5, '${OGGI}T09:00:00Z')`,
          [id, locazioneN(1), ID_AGENZIA, personaN(1), ID_SARA],
        );
        await c.query("insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select $1, id, 91000 from canone_del_mese", [id]);
        await c.query("insert into ricevuta (incasso_id) values ($1)", [id]);
        if (file) await c.query(file);
        await c.query("commit");
        return "accettata";
      } catch (e) {
        await c.query("rollback");
        return vincolo(e);
      } finally {
        c.release();
      }
    };
    expect(await scrivi("")).toBe("incasso_completo");
    expect(await scrivi("insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) select id, 'foglio', '%PDF-finto' from ricevuta")).toBe("incasso_completo");
    expect(await scrivi(FILE_FINTI)).toBe("accettata");
  });

  test("restano identici, byte per byte, dopo un cambio del modello, del canone, del nome, della casa e dei dati di ƎE", async () => {
    await registra();
    const prima = await salvati();
    const [ricevuta = ""] = prima.map((f) => f.ricevuta);
    await prova.pool.query("update persona set nome = 'Chiara Maria', cognome = 'Monti Rossi' where id = $1", [personaN(1)]);
    await prova.pool.query("update agenzia set ragione_sociale = 'Agenzia Inventata S.r.l.'");
    await prova.pool.query("update casa set via = 'Via Nuova', cap = '40122'");
    expect((await correggiIlCanone(prova.db, sara, casaN(1), { canone: "1000", oneri: "60", giornoDiScadenza: "5", motivo: "copiato male", versione: "1" }, OGGI)).esito).toBe("corretta");
    // Il modello nuovo scrive un altro titolo: la ricevuta di marzo lo prende, quella di febbraio no.
    componi.mockImplementation((c) => vero.componi({ ...c, dati: { ...(c.dati as ParoleDellaRicevuta), titolo: "Ricevuta con un altro modello" } }));
    expect(await registra({ mesi: [[MARZO, 106000]], importo: "1060" })).toEqual({ esito: "registrato" });
    componi.mockClear();
    const dopo = await salvati();
    expect(dopo.slice(0, 2)).toEqual(prima);
    expect(dopo).toHaveLength(4);
    for (const tipo of ["foglio", "pdf"] as const) {
      const letto = await fileDellaRicevuta(prova.db, sara, ricevuta, tipo);
      expect(letto?.contenuto.equals(prima.find((f) => f.tipo === tipo)?.contenuto ?? Buffer.of())).toBe(true);
    }
    // Aprire una ricevuta non la rifà.
    expect(componi).not.toHaveBeenCalled();
  });
});

describe("chi apre i file", () => {
  test("solo l'operatore della stessa agenzia; ciò che non c'è e ciò che non è suo danno la stessa risposta", async () => {
    const modulo = randomUUID();
    await registra({ modulo });
    const pagina = await paginaDellIncasso(prova.db, sara, diChi({ modulo }), OGGI);
    const id = pagina?.registrato?.ricevutaId ?? "";
    expect(await fileDellaRicevuta(prova.db, sara, id, "pdf")).toMatchObject({ numero: 1, anno: 2027 });
    expect(await fileDellaRicevuta(prova.db, paola, id, "pdf")).toBeNull();
    expect(await fileDellaRicevuta(prova.db, sara, randomUUID(), "pdf")).toBeNull();
    expect(await fileDellaRicevuta(prova.db, sara, "' or 1=1 --", "pdf")).toBeNull();
  });
});

describe("l'anteprima accanto al modulo", () => {
  test("lo stesso foglio, senza il numero e senza l'ora; non registra niente", async () => {
    const immagine = await anteprima();
    expect(immagine?.subarray(1, 4).toString()).toBe("PNG");
    const vista = scritti().foglio;
    expect(vista).toMatchObject({ numero: null, registrata: null, data: "3 febbraio 2027" });
    expect(await quanti()).toEqual(NESSUNO);
    componi.mockClear();
    await registra();
    expect({ ...scritti().foglio, numero: null, registrata: null }).toEqual(vista);
  });
  test("un mese in anticipo e un acconto si vedono prima di registrare", async () => {
    await creaCasa(prova.pool, 2, { parziali: true });
    await notte();
    expect(await anteprima({ casa: 2, mesi: [[FEBBRAIO, 91000], [MARZO, 91000]], importo: "1000" })).not.toBeNull();
    expect(scritti().foglio?.mesi.map((m) => m.cifre.at(-1))).toEqual(["0,00 €", "820,00 €"]);
  });
  test("ciò che non si può registrare non ha un'anteprima, e la casa di un'altra agenzia non c'è", async () => {
    expect(await anteprima({ importo: "500" })).toBeNull();
    expect(await anteprima({ importo: "" })).toBeNull();
    expect(await anteprima({ mesi: [[FEBBRAIO, 1]] })).toBeNull();
    expect(await anteprima({ da: paola })).toBeNull();
    expect(componi).not.toHaveBeenCalled();
  });
});
