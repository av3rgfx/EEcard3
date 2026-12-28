import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { UNA_FOTO, UNA_PAGINA_WEB, unPdf, unPdfGonfio } from "../prova/pdf-finti";
import { caricaViaDeiTigli, ID_AGENZIA, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import { applicaMigrazioni } from "../src/db.server";
import { giaInParole, PAGINE_DELLA_CONTABILE, PESO_DELLA_CONTABILE, rifiutoInParole, rifiutoSubito } from "../src/lavoro/contabile";
import { riceviLaContabile, rispostaConLaContabile } from "../src/lavoro/contabile.server";
import { contabiliMaiUsate } from "../src/notte/contabili.server";
import { contabiliInArrivo, databaseVuoto } from "./aiuto";
import { casaN, creaCasa } from "./incassi";

// La contabile del bonifico di ƎE, il primo file che entra in Connetto da fuori (pezzo 6, sessione 6e; ARCHITECTURE.md,
// «Documenti, foto e ricevute» e «Esiti della sessione 6e»): solo un PDF vero, riconosciuto dal contenuto, fino a 20 MB e 20
// pagine. Si salva com'è arrivato; una che non è servita la toglie il lavoro notturno. Solo file inventati.

const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let paola: Operatore;
const operatore = async (id: string) => {
  const { rows } = await prova.pool.query<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome
     from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [id],
  );
  if (!rows[0]) throw new Error(`nessun operatore ${id}`);
  return rows[0];
};
// Il file come arriva dalla rete, a pezzi.
const aPezzi = (file: Buffer, pezzo = 64 * 1024) =>
  new ReadableStream<Uint8Array>({
    start(strada) {
      for (let da = 0; da < file.length; da += pezzo) strada.enqueue(new Uint8Array(file.subarray(da, da + pezzo)));
      strada.close();
    },
  });
const carica = (file: Buffer, { da = sara, casa = casaN(1), dichiarati = file.length }: { da?: typeof sara; casa?: string; dichiarati?: number | null } = {}) => riceviLaContabile(prova.db, da, casa, aPezzi(file), dichiarati);
const salvate = async () => (await prova.pool.query<{ casa: string; da: string; peso: number; consegna: string | null }>(
  "select casa_id as casa, da_lavoro_id as da, octet_length(contenuto) as peso, consegna_id as consegna from contabile_della_consegna order by caricata_il")).rows;
const { inSospeso, via } = contabiliInArrivo();

beforeAll(async () => {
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
  await creaCasa(prova.pool, 1);
});
beforeEach(async () => {
  await prova.pool.query("truncate contabile_della_consegna");
});
const typst = process.env.CONNETTO_TYPST;
afterEach(() => {
  if (typst === undefined) delete process.env.CONNETTO_TYPST;
  else process.env.CONNETTO_TYPST = typst;
});
afterAll(async () => {
  await prova.chiudi();
  via();
});

describe("che cosa si accetta", () => {
  test("un PDF vero si salva com'è, con la casa, chi l'ha caricato e senza una consegna", async () => {
    const file = unPdf();
    const esito = await carica(file);
    expect(esito).toEqual({ esito: "caricata", id: expect.any(String) as string, giaIn: null });
    expect(await salvate()).toEqual([{ casa: casaN(1), da: ID_SARA, peso: file.length, consegna: null }]);
    const { rows } = await prova.pool.query<{ contenuto: Buffer }>("select contenuto from contabile_della_consegna");
    expect(rows[0]?.contenuto.equals(file)).toBe(true);
    expect(inSospeso()).toEqual([]);
  });

  // Fine del pezzo 6 (sessione 6f): il PDF del mese scorso scelto per sbaglio passava in silenzio.
  test("lo stesso PDF già in una consegna registrata si dice, con quale; si carica lo stesso, perché un bonifico può pagare due case", async () => {
    const file = unPdf();
    const prima = await carica(file);
    // Caricata e basta, o già di un'altra agenzia: non dice niente.
    expect(await carica(file)).toMatchObject({ giaIn: null });
    if (prima.esito !== "caricata") throw new Error(prima.esito);
    const consegna = randomUUID();
    await prova.pool.query(`begin; set local session_replication_role = replica;
      insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, da_lavoro_id)
        select '${consegna}', casa_id, agenzia_id, id, '${idDi("proprietario")}', '2027-02-08', 89300, 'bonifico', '${ID_SARA}' from incarico where casa_id = '${casaN(1)}';
      insert into ricevuta (agenzia_id, anno, numero, consegna_id, dati) values ('${ID_AGENZIA}', 2027, 903, '${consegna}', '{}');
      update contabile_della_consegna set consegna_id = '${consegna}' where id = '${prima.id}'; commit`);
    const ancora = await carica(file, { casa: ID_TIGLI });
    expect(ancora).toMatchObject({ esito: "caricata", giaIn: { giorno: "2027-02-08", numero: 903, anno: 2027, via: "Via del Pratello" } });
    if (ancora.esito !== "caricata" || !ancora.giaIn) throw new Error("manca l'avviso");
    expect(giaInParole(ancora.giaIn, true)).toMatch(/^Questo foglio è già la contabile di un'altra consegna: n\.\s903/);
    expect(giaInParole(ancora.giaIn, false)).toBe(
      "Questo PDF è già la contabile di un'altra consegna: n.\u00a0903/2027, l'8 febbraio 2027, Via del Pratello 1, int. 2, Bologna. Controlla di aver scelto quello giusto.",
    );
    // Un altro file, e un'altra agenzia, che non deve saperne niente.
    expect(await carica(unPdf({ pagine: 2 }))).toMatchObject({ giaIn: null });
    await prova.pool.query(`insert into casa (id, agenzia_id, via, civico, comune) values ('${casaN(9)}', '${ID_ALTRA_AGENZIA}', 'Via Altrove', '9', 'Bologna')`);
    expect(await carica(file, { da: paola, casa: casaN(9) })).toMatchObject({ esito: "caricata", giaIn: null });
  });

  test("20 pagine sì, 21 no", async () => {
    expect(await carica(unPdf({ pagine: PAGINE_DELLA_CONTABILE }))).toMatchObject({ esito: "caricata" });
    expect(await carica(unPdf({ pagine: PAGINE_DELLA_CONTABILE + 1 }))).toEqual({ esito: "rifiutata", perche: "troppe-pagine" });
    expect(await salvate()).toHaveLength(1);
  });

  test("20 MB giusti sì, un byte in più no, anche se il peso dichiarato non lo dice", async () => {
    const giusto = unPdf({ peso: PESO_DELLA_CONTABILE });
    expect(giusto).toHaveLength(PESO_DELLA_CONTABILE);
    expect(await carica(giusto)).toMatchObject({ esito: "caricata" });
    const troppo = unPdf({ peso: PESO_DELLA_CONTABILE + 1 });
    for (const dichiarati of [troppo.length, 10, null]) expect(await carica(troppo, { dichiarati })).toEqual({ esito: "rifiutata", perche: "troppo-grande" });
    expect(await salvate()).toHaveLength(1);
    expect(inSospeso()).toEqual([]);
  });

  test("una foto, una pagina web travestita, un file vuoto, uno rovinato e uno con la password non passano", async () => {
    expect(await carica(UNA_FOTO)).toEqual({ esito: "rifiutata", perche: "non-pdf" });
    expect(await carica(Buffer.alloc(0))).toEqual({ esito: "rifiutata", perche: "non-pdf" });
    expect(await riceviLaContabile(prova.db, sara, casaN(1), null, null)).toEqual({ esito: "rifiutata", perche: "non-pdf" });
    expect(await carica(UNA_PAGINA_WEB)).toEqual({ esito: "rifiutata", perche: "non-si-apre" });
    expect(await carica(unPdf().subarray(0, 300))).toEqual({ esito: "rifiutata", perche: "non-si-apre" });
    // Scaricato a metà: la prima pagina c'è, e chi lo apre lo ripara; la fine del file no.
    const intero = unPdf({ pagine: 3 });
    expect(await carica(intero.subarray(0, Math.floor(intero.length * 0.7)))).toEqual({ esito: "rifiutata", perche: "non-si-apre" });
    expect(await carica(unPdf({ protetto: true }))).toEqual({ esito: "rifiutata", perche: "non-si-apre" });
    expect(await salvate()).toEqual([]);
    expect(inSospeso()).toEqual([]);
    // Qualche byte dopo la fine lo lasciano alcuni programmi: va bene.
    expect(await carica(Buffer.concat([intero, Buffer.alloc(900, "\n")]))).toMatchObject({ esito: "caricata" });
  });

  test("un PDF fatto apposta per riempire la memoria si ferma prima di togliere posto all'app", async () => {
    expect(await carica(unPdfGonfio(1))).toMatchObject({ esito: "caricata" });
    const gonfio = unPdfGonfio(40);
    expect(gonfio.length).toBeLessThan(200_000);
    expect(await carica(gonfio)).toEqual({ esito: "rifiutata", perche: "non-si-apre" });
    expect(await salvate()).toHaveLength(1);
  });

  test("se il controllo non si può fare, il file non si salva e non si dice che è sbagliato", async () => {
    process.env.CONNETTO_TYPST = "/non/esiste";
    await expect(carica(unPdf())).rejects.toMatchObject({ code: "TYPST_AVVIO" });
    expect(await salvate()).toEqual([]);
    expect(inSospeso()).toEqual([]);
  });

  test("la rete cade a metà: niente si salva, e niente resta sul disco", async () => {
    const interrotto = new ReadableStream<Uint8Array>({
      pull(strada) {
        strada.enqueue(new Uint8Array(unPdf()));
        strada.error(new Error("rete caduta"));
      },
    });
    await expect(riceviLaContabile(prova.db, sara, casaN(1), interrotto, null)).rejects.toThrow();
    expect(await salvate()).toEqual([]);
    expect(inSospeso()).toEqual([]);
  });

  test("solo per una casa della propria agenzia", async () => {
    expect(await carica(unPdf(), { da: paola })).toEqual({ esito: "non-trovata" });
    expect(await carica(unPdf(), { casa: randomUUID() })).toEqual({ esito: "non-trovata" });
    expect(await carica(unPdf(), { casa: "ieri" })).toEqual({ esito: "non-trovata" });
    expect(await salvate()).toEqual([]);
  });

  test("più caricamenti insieme: tutti a posto, uno per volta", async () => {
    const tutti = await Promise.all([unPdf(), UNA_FOTO, unPdf({ pagine: 3 }), unPdf({ protetto: true })].map((f) => carica(f)));
    expect(tutti.map((e) => (e.esito === "rifiutata" ? e.perche : e.esito))).toEqual(["caricata", "non-pdf", "caricata", "non-si-apre"]);
  });
});

describe("le stesse regole nel browser, prima di mandare il file", () => {
  test("il peso e i primi byte", () => {
    const inizio = (file: Buffer) => new Uint8Array(file.subarray(0, 1024));
    expect(rifiutoSubito(1000, inizio(unPdf()))).toBeNull();
    expect(rifiutoSubito(1000, inizio(Buffer.concat([Buffer.from("\uFEFF\r\n"), unPdf()])))).toBeNull();
    expect(rifiutoSubito(1000, inizio(UNA_FOTO))).toBe("non-pdf");
    expect(rifiutoSubito(1000, inizio(Buffer.concat([Buffer.from("<html>"), unPdf()])))).toBe("non-pdf");
    expect(rifiutoSubito(0, new Uint8Array())).toBe("non-pdf");
    expect(rifiutoSubito(PESO_DELLA_CONTABILE + 1, inizio(unPdf()))).toBe("troppo-grande");
  });
  test("ogni rifiuto dice che cosa serve", () => {
    expect(rifiutoInParole("non-pdf")).toBe("Questo file non va bene. Serve il PDF della banca, una schermata dell'app o una foto del foglio.");
    expect(rifiutoInParole("non-si-apre")).toBe("Questo PDF non si apre: è rovinato, o protetto da una password. Scarica di nuovo la contabile dal sito della banca.");
    expect(rifiutoInParole("troppo-grande")).toBe("Questo file pesa più di 20 MB. Serve solo la contabile di questo bonifico, com'è scaricata dal sito della banca.");
    expect(rifiutoInParole("troppe-pagine")).toBe("Questo PDF ha più di 20 pagine. Serve solo la contabile di questo bonifico.");
  });
});

describe("come si apre (chi la può aprire è in pagine-sette-persone.test.ts)", () => {
  // La consegna e la sua ricevuta, a mano: qui conta il file.
  let numero = 0;
  const usata = async (contabileId: string) => {
    const [consegnaId, ricevutaId] = [randomUUID(), randomUUID()];
    numero += 1;
    await prova.pool.query(`begin; set local session_replication_role = replica;
      insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, da_lavoro_id)
        select '${consegnaId}', casa_id, agenzia_id, id, indicata_persona_id, '2027-02-08', 90000, 'bonifico', '${ID_SARA}' from incarico where casa_id = '${casaN(1)}';
      insert into ricevuta (id, consegna_id, agenzia_id, anno, numero, dati) select '${ricevutaId}', id, agenzia_id, 2027, ${String(numero)}, '{}' from consegna where id = '${consegnaId}';
      update contabile_della_consegna set consegna_id = '${consegnaId}' where id = '${contabileId}'; commit`);
    return ricevutaId;
  };
  const caricaPer = async (file: Buffer) => {
    const esito = await carica(file);
    return usata(esito.esito === "caricata" ? esito.id : "");
  };

  test("gli stessi byte che ha caricato Sara, anche da 20 MB e aperta da tre insieme", async () => {
    const file = unPdf({ peso: PESO_DELLA_CONTABILE });
    const ricevutaId = await caricaPer(file);
    const letti = await Promise.all([1, 2, 3].map(async () => Buffer.from((await (await rispostaConLaContabile(prova.db, sara, ricevutaId))?.arrayBuffer()) ?? new ArrayBuffer())));
    for (const letto of letti) expect(letto.equals(file)).toBe(true);
  });

  // Fine del pezzo 6 (sessione 6f): con il tetto di 256 MB e tutto il resto al lavoro, cinque caricate e dieci aperte insieme
  // spegnevano l'app. Il file intero non deve mai stare in memoria, né arrivando né uscendo.
  test("da qui al database e ritorno passa a pezzi, mai intero", async () => {
    const file = unPdf({ peso: 3 * 1024 * 1024 });
    const spia = vi.spyOn(pg.Client.prototype, "query");
    const ricevutaId = await caricaPer(file);
    const mandati = spia.mock.calls.flatMap((argomenti: unknown[]) => argomenti[1] ?? (argomenti[0] as { values?: unknown }).values).filter((v) => Buffer.isBuffer(v));
    spia.mockRestore();
    const arrivati: Uint8Array[] = [];
    for await (const pezzo of (await rispostaConLaContabile(prova.db, sara, ricevutaId))?.body ?? []) arrivati.push(pezzo);
    expect(Buffer.concat(arrivati).equals(file)).toBe(true);
    expect(Math.max(...mandati.map((p) => p.length))).toBe(256 * 1024);
    expect(Math.max(...arrivati.map((p) => p.length))).toBe(256 * 1024);
  });

  test("una contabile normale, fino a 1 MB, si legge con una richiesta sola al database, sempre a pezzi; oltre, una per pezzo", async () => {
    for (const [peso, letture] of [[100_000, 1], [256 * 1024, 1], [900_000, 1], [1024 * 1024, 1], [1024 * 1024 + 1, 5]] as const) {
      const file = unPdf({ peso });
      expect(file.length).toBe(peso);
      const risposta = await rispostaConLaContabile(prova.db, sara, await caricaPer(file));
      const spia = vi.spyOn(pg.Pool.prototype, "query");
      const arrivati: Uint8Array[] = [];
      for await (const pezzo of risposta?.body ?? []) arrivati.push(pezzo);
      expect([peso, spia.mock.calls.length, Buffer.concat(arrivati).equals(file)]).toEqual([peso, letture, true]);
      spia.mockRestore();
      expect(Math.max(...arrivati.map((p) => p.length))).toBeLessThanOrEqual(256 * 1024);
      await prova.pool.query("truncate contabile_della_consegna");
    }
  });

  test("sei aperte insieme si leggono due pezzi per volta, e arrivano tutte", async () => {
    const ricevutaId = await caricaPer(unPdf({ peso: 3 * 1024 * 1024 }));
    let insieme = 0;
    let massimo = 0;
    const contato = new Proxy(prova.db, {
      get: (db, nome) =>
        nome === "execute"
          ? async (domanda: Parameters<typeof db.execute>[0]) => {
              massimo = Math.max(massimo, ++insieme);
              return await db.execute(domanda).finally(() => insieme--);
            }
          : (Reflect.get(db, nome) as unknown),
    });
    const risposte = [];
    for (let n = 0; n < 6; n++) risposte.push(await rispostaConLaContabile(contato, sara, ricevutaId));
    const pesi = await Promise.all(risposte.map(async (r) => (await r?.arrayBuffer())?.byteLength));
    expect(new Set(pesi)).toEqual(new Set([Number(risposte[0]?.headers.get("Content-Length"))]));
    expect(massimo).toBe(2);
  });

  test("non resta nel browser, dice che cos'è, e non può funzionare come una pagina", async () => {
    const file = unPdf();
    const risposta = await rispostaConLaContabile(prova.db, sara, await caricaPer(file));
    expect(Object.fromEntries(risposta?.headers ?? [])).toEqual({
      "cache-control": "no-store",
      "content-type": "application/pdf",
      "x-content-type-options": "nosniff",
      "content-security-policy": "script-src 'none'; frame-ancestors 'none'",
      "cross-origin-resource-policy": "same-origin",
      "content-disposition": `inline; filename="Contabile-della-consegna-${String(numero)}-2027.pdf"`,
      "content-length": String(file.length),
    });
  });

  test("chi smette di scaricare a metà non lascia niente acceso", async () => {
    const lettore = (await rispostaConLaContabile(prova.db, sara, await caricaPer(unPdf({ peso: 5 * 1024 * 1024 }))))?.body?.getReader();
    expect((await lettore?.read())?.value).toHaveLength(256 * 1024);
    await lettore?.cancel();
    expect(prova.pool.idleCount).toBe(prova.pool.totalCount);
  });

  test("di un'altra agenzia, di una ricevuta senza contabile o con un numero inventato non c'è niente", async () => {
    const ricevutaId = await caricaPer(unPdf());
    expect(await rispostaConLaContabile(prova.db, paola, ricevutaId)).toBeNull();
    for (const altro of [randomUUID(), "1", "' or 1=1 --"]) expect(await rispostaConLaContabile(prova.db, sara, altro)).toBeNull();
  });
});

describe("il lavoro notturno toglie quelle mai usate", () => {
  test("dopo una settimana, solo quelle senza una consegna", async () => {
    await carica(unPdf());
    const quando = async (istante: string) => {
      await prova.pool.query("alter table contabile_della_consegna disable trigger contabile_della_consegna_conservata");
      await prova.pool.query("update contabile_della_consegna set caricata_il = $1", [istante]);
      await prova.pool.query("alter table contabile_della_consegna enable trigger contabile_della_consegna_conservata");
    };
    const notte = (oggi: string) => prova.db.transaction((tx) => contabiliMaiUsate.fai(tx, oggi));
    // Caricata alle 23:30 di venerdì 5, ora di Roma: lunedì chi apre la pagina deve ancora leggere l'avviso.
    await quando("2027-02-05T22:30:00Z");
    for (const giorno of ["2027-02-06", "2027-02-08", "2027-02-12"]) expect(await notte(giorno)).toEqual({ quante: 0 });
    expect(await salvate()).toHaveLength(1);
    expect(await notte("2027-02-13")).toEqual({ quante: 1 });
    expect(await salvate()).toEqual([]);
  });
});
