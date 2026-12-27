import { createHash, randomUUID } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { ANGOLI, conMisure, SEGRETI, soloGrana, unaFoto } from "../prova/foto-finte";
import { unPdf } from "../prova/pdf-finti";
import { caricaViaDeiTigli, ID_AGENZIA, ID_SAN_VITALE, ID_TIGLI, idDi } from "../prova/via-dei-tigli";
import type { Operatore } from "../src/accesso/banco.server";
import type { LeCaseInPagina } from "../src/clienti/casa";
import { applicaMigrazioni } from "../src/db.server";
import { riceviLaContabile, riceviLaFotoDellaContabile } from "../src/lavoro/contabile.server";
import { DELLA_FILA } from "../src/lavoro/contabile";
import { DELLA_FILA_CON_LE_FOTO, DELLE_FOTO, FOTO_AL_GIORNO } from "../src/lavoro/foto";
import { canoniDelMese } from "../src/notte/canoni.server";
import { fotoDeiFogli } from "../src/notte/contabili.server";
import { componi } from "../src/typst.server";
import { contabiliInArrivo, databaseVuoto } from "./aiuto";
import { iDispositivi } from "./pagine-dei-clienti";

// La contabile fotografata (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»): le foto di un foglio, mandate una alla volta dalla
// strada vera, diventano un PDF solo, che poi è una contabile come le altre. Che cosa si rifiuta prima di aprire una foto è in foto.test.ts.
// Via dei Tigli 14, di Marta e Paolo, con Luca e Anna; il canone va sul conto di Marta. Solo foto e dati inventati, fatti qui.

const [MARTA, PAOLO, LUCA, ANNA, GIORGIO, MARCO] = ["marta.ferri@esempio.it", "paolo.gentile@esempio.it", "luca.benassi@esempio.it", "anna.galli@esempio.it", "giorgio.valli@esempio.it", "marco.rinaldi@esempio.it"] as const;
const MARZO = "2027-03-01";
const [ID_MARTA, ID_LUCA] = [idDi("proprietario"), idDi("inquilino")];
// Un altro operatore della stessa agenzia.
const ID_BRUNO = "00000000-0000-4000-8000-0000000003b1";
const NON_ESISTE = "00000000-0000-4000-8000-00000000ffff";
type Dati = LeCaseInPagina & { id?: string; esito?: string; perche?: string; rifiuto?: string; riprova?: boolean; headers?: Headers };

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let sara: Operatore;
let dispositivo: Awaited<ReturnType<typeof iDispositivi<Dati>>>;
let programmi: string;
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await prova.pool.query<T>(testo, valori)).rows;
const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
const il = (giorno: string, ora = "10:12") => vi.setSystemTime(new Date(`${giorno}T${ora}:00+01:00`));
const telefoni = new Map<string, ReturnType<typeof dispositivo>>();
const telefono = (email: string) => telefoni.get(email) ?? telefoni.set(email, dispositivo(email)).get(email) ?? dispositivo(email);
const aPezzi = (file: Uint8Array, { pezzo = 64 * 1024, rotto = false } = {}) =>
  new ReadableStream<Uint8Array>({
    start(strada) {
      for (let da = 0; da < file.length; da += pezzo) strada.enqueue(new Uint8Array(file.subarray(da, da + pezzo)));
      if (rotto) strada.error(new Error("rete caduta"));
      else strada.close();
    },
  });
const VUOTO = new Uint8Array();
type Invio = { casaId?: string; peso?: number | null; rotto?: boolean; origine?: string; flusso?: ReadableStream<Uint8Array> };
const mandaUnaFoto = async (email: string, foto: Uint8Array, { casaId = ID_TIGLI, peso = foto.length, rotto = false, origine, flusso }: Invio = {}) => {
  const { stato, dati, cache, testo } = await (await telefono(email))(`/casa/${casaId}/contabile/foto`, { file: flusso ?? aPezzi(foto, { rotto }), peso, ...(origine && { origine }) });
  return { stato, id: dati.id, rifiuto: dati.rifiuto, riprova: dati.riprova, cache, testo };
};
const pronta = async (email: string, foto: Uint8Array) => {
  const { id, stato, rifiuto } = await mandaUnaFoto(email, foto);
  if (!id) throw new Error(`la foto non è pronta: ${String(stato)} ${rifiuto ?? ""}`);
  return id;
};
type Unione = { mesi?: string; sostituisce?: string; modulo?: string; casaId?: string; corpo?: Uint8Array; peso?: number | null };
const unisce = async (email: string, pagine: readonly string[], { mesi = MARZO, sostituisce, modulo = randomUUID(), casaId = ID_TIGLI, corpo = VUOTO, peso = corpo.length }: Unione = {}) => {
  const q = new URLSearchParams({ modulo, per: "", a: ID_MARTA, mesi, foto: pagine.join(","), ...(sostituisce && { sostituisce }) });
  const { stato, dati, testo } = await (await telefono(email))(`/casa/${casaId}/contabile/file?${q.toString()}`, { file: aPezzi(corpo), peso });
  return { stato, id: modulo, esito: dati.esito, rifiuto: dati.rifiuto, perche: dati.perche, testo };
};
const inAttesa = () => righe<{ id: string; di: string | null; da: string | null; impronta: string; contenuto: Buffer }>("select id, persona_id as di, da_lavoro_id as da, impronta, contenuto from pagina_fotografata order by inviata_il, id");
const contabili = () => righe<{ id: string; impronta: string; contenuto: Buffer }>("select id, impronta, contenuto from contabile_di_chi_abita");
const niente = async () => {
  expect([await inAttesa(), await contabili()]).toEqual([[], []]);
  expect(inSospeso()).toEqual([]);
};
const sha = (dati: Uint8Array | string) => createHash("sha256").update(dati).digest("hex");
// Le foto dentro il PDF: Typst le mette com'è il loro file, dal primo all'ultimo byte.
const leFotoDi = (pdf: Buffer) => {
  const foto: Buffer[] = [];
  for (let qui = pdf.indexOf("/DCTDecode"); qui >= 0; qui = pdf.indexOf("/DCTDecode", qui + 1)) {
    const da = pdf.indexOf("stream\n", qui) + 7;
    foto.push(pdf.subarray(da, pdf.indexOf("endstream", da) - 1));
  }
  return foto;
};
const ricevuta = () => componi({ modello: "ricevuta.typ", dati: {} }).then(() => "TYPST_FATTO", (e: unknown) => (e as { code?: string }).code);
const conProgramma = (variabile: "CONNETTO_FOTO" | "CONNETTO_TYPST", nome: string, contenuto: string) => {
  const file = path.join(programmi, nome);
  writeFileSync(file, contenuto);
  chmodSync(file, 0o755);
  process.env[variabile] = file;
};
const { inSospeso, via } = contabiliInArrivo();
const typst = process.env.CONNETTO_TYPST;
let foglio: Buffer;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  il("2027-03-03");
  programmi = mkdtempSync(path.join(tmpdir(), "eecard3-programmi-"));
  foglio = await unaFoto({ larga: 700, alta: 1000 });
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  process.env.DATABASE_URL = prova.url;
  await prova.pool.query("update account set benvenuto_visto_il = now()");
  await aMano(`update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null where casa_id = '${ID_TIGLI}'; update casa set attiva_dal = '${MARZO}'`);
  [sara] = (await righe<Operatore>(
    `select a.id as "accountId", l.id as "accountDiLavoroId", l.agenzia_id as "agenziaId", l.nome, l.cognome from account a join account_di_lavoro l on l.id = a.account_di_lavoro_id where l.id = $1`,
    [idDi("operatore")],
  )) as [Operatore];
  await righe("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ($1, $2, 'Bruno', 'Conti')", [ID_BRUNO, ID_AGENZIA]);
  dispositivo = await iDispositivi<Dati>(prova);
}, 60_000);
beforeEach(async () => {
  await aMano("truncate pagina_fotografata, contabile_della_consegna, mese_della_contabile, contabile_di_chi_abita, arrivo, incasso, canone_del_mese cascade");
  await prova.db.transaction((tx) => canoniDelMese.fai(tx, MARZO));
  il("2027-03-03");
});
afterEach(() => {
  delete process.env.CONNETTO_FOTO;
  if (typst === undefined) delete process.env.CONNETTO_TYPST;
  else process.env.CONNETTO_TYPST = typst;
});
afterAll(async () => {
  await prova.chiudi();
  via();
  rmSync(programmi, { recursive: true, force: true });
  vi.useRealTimers();
});

describe("le foto diventano un PDF", () => {
  test("una foto: Marta apre un PDF di una pagina, dritto, senza il luogo, l'ora, il telefono, la miniatura o testo nascosto", async () => {
    const dalTelefono = await unaFoto({ girata: true, segreti: true });
    // La prova vede davvero ciò che poi non ci deve essere.
    for (const segreto of ["Exif", SEGRETI.marca, SEGRETI.modello, SEGRETI.quando, SEGRETI.nota]) expect(dalTelefono.includes(segreto), segreto).toBe(true);
    expect((await sharp(dalTelefono).metadata()).orientation).toBe(6);
    const { stato, id, cache } = await mandaUnaFoto(LUCA, dalTelefono);
    expect([stato, cache]).toEqual([200, "no-store"]);
    expect((await inAttesa()).map((g) => [g.id, g.di, g.da, g.impronta])).toEqual([[id, ID_LUCA, null, sha(dalTelefono)]]);
    const mandata = await unisce(LUCA, [id ?? ""]);
    expect(mandata).toMatchObject({ stato: 200, esito: "registrato" });

    const aperta = await (await telefono(MARTA))(`/contabili/${mandata.id}/contabile.pdf`);
    expect(aperta.stato).toBe(200);
    const pdf = Buffer.from(aperta.testo, "latin1");
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1").match(/\/Type\/Page\b(?!s)/g)).toHaveLength(1);
    for (const segreto of ["Exif", "GPS", SEGRETI.marca, SEGRETI.modello, "2027:03:02", SEGRETI.nota, "CreationDate", "ModDate", "/Font"]) expect(pdf.includes(segreto), segreto).toBe(false);
    const [foto, altra] = leFotoDi(pdf);
    expect(altra).toBeUndefined();
    if (!foto) throw new Error("manca la foto");
    const dentro = await sharp(foto).metadata();
    expect(dentro).toMatchObject({ format: "jpeg", width: 1414, height: 2000 });
    expect([dentro.orientation, dentro.exif, dentro.icc, dentro.xmp, dentro.iptc]).toEqual([undefined, undefined, undefined, undefined, undefined]);
    // Una fine sola: nessun'altra foto in coda o nascosta dentro.
    expect(foto.indexOf(Buffer.from([0xff, 0xd8]), 2)).toBe(-1);
    // Dritta: ogni angolo con il suo colore.
    const { data, info } = await sharp(foto).raw().toBuffer({ resolveWithObject: true });
    const punto = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    for (const [x, y, colore] of [[50, 50, ANGOLI.rosso], [1360, 50, ANGOLI.verde], [50, 1950, ANGOLI.blu]] as const) punto(x, y).forEach((c, n) => { expect(Math.abs(c - (colore[n] ?? 0)), `${String(x)},${String(y)}`).toBeLessThan(25); });
    // Scelta J: l'impronta è della foto com'è arrivata, non del PDF che ne è uscito.
    const [salvata] = await contabili();
    expect([salvata?.impronta, salvata?.impronta === sha(salvata?.contenuto ?? "")]).toEqual([sha(dalTelefono), false]);
    expect(inSospeso()).toEqual([]);
  });

  test("cinque foto, nell'ordine scelto da chi le manda; larga la pagina se è larga la foto; sei no", async () => {
    const misure = [[300, 400], [310, 400], [420, 300], [330, 400], [340, 400]] as const;
    const foto = await Promise.all(misure.map(([larga, alta]) => unaFoto({ larga, alta })));
    const id: string[] = [];
    for (const f of foto) id.push(await pronta(LUCA, f));
    const scelte = [4, 0, 2, 1, 3];
    const nellOrdine = scelte.map((n) => id[n] ?? "");
    expect(await unisce(LUCA, nellOrdine)).toMatchObject({ stato: 200, esito: "registrato" });
    const [c] = await contabili();
    if (!c) throw new Error("manca la contabile");
    const dentro = await Promise.all(leFotoDi(c.contenuto).map(async (f) => { const { width, height } = await sharp(f).metadata(); return [width, height]; }));
    expect(dentro).toEqual(scelte.map((n) => misure[n]));
    const pagine = [...c.contenuto.toString("latin1").matchAll(/\/Type\/Page\b(?!s)[^]*?\/MediaBox\[0 0 (\d+)/g)].map((m) => Number(m[1]));
    expect(pagine).toEqual([595, 595, 841, 595, 595]);
    expect(c.impronta).toBe(sha(scelte.map((n) => sha(foto[n] ?? VUOTO)).join("\n")));

    await aMano("truncate mese_della_contabile, contabile_di_chi_abita cascade");
    const sesta = await pronta(LUCA, foglio);
    expect(await unisce(LUCA, [...nellOrdine, sesta])).toMatchObject({ stato: 422, rifiuto: "Al massimo 5 foto. Se il documento è più lungo, manda il PDF della banca." });
    expect(await contabili()).toEqual([]);
    expect(inSospeso()).toEqual([]);
  });

  // Diverse: la stessa foto cinque volte Typst la tiene in memoria una volta sola, e la prova non proverebbe niente.
  test("cinque foto accettate si uniscono sempre, anche se sono le più grandi e pesanti che il server prende", async () => {
    for (const misure of [{ larga: 2000, alta: 2000 }, { larga: 1500, alta: 2000 }, { grigia: true }]) {
      const id: string[] = [];
      for (let n = 0; n < 5; n += 1) id.push(await pronta(LUCA, await soloGrana(misure)));
      expect(await unisce(LUCA, id), JSON.stringify(misure)).toMatchObject({ stato: 200, esito: "registrato" });
      const [c] = await contabili();
      expect(leFotoDi(c?.contenuto ?? Buffer.alloc(0)).length).toBe(5);
      await aMano("truncate pagina_fotografata, mese_della_contabile, contabile_di_chi_abita cascade");
    }
  }, 60_000);

  test("lo stesso invio ripetuto dopo una rete caduta è una contabile sola, e gli stessi byte", async () => {
    const [prima, seconda] = [await pronta(LUCA, foglio), await pronta(LUCA, await unaFoto({ larga: 500, alta: 700 }))];
    const modulo = randomUUID();
    expect(await unisce(LUCA, [prima, seconda], { modulo })).toMatchObject({ stato: 200, esito: "registrato" });
    const [c] = await contabili();
    expect(await unisce(LUCA, [prima, seconda], { modulo })).toMatchObject({ stato: 200, esito: "registrato" });
    // Con le pagine in un altro ordine non è lo stesso documento.
    expect(await unisce(LUCA, [seconda, prima], { modulo })).toMatchObject({ stato: 409 });
    expect(await contabili()).toEqual([c]);
    // Per un altro mese le stesse foto danno gli stessi byte.
    await aMano("truncate mese_della_contabile, contabile_di_chi_abita cascade");
    expect((await unisce(LUCA, [prima, seconda])).stato).toBe(200);
    expect((await contabili())[0]?.contenuto.equals(c?.contenuto ?? Buffer.alloc(0))).toBe(true);
  });

  test("un PDF e delle foto non si mescolano; un PDF non è una foto e una foto non è un PDF", async () => {
    const id = await pronta(LUCA, foglio);
    const pdf = unPdf();
    for (const peso of [pdf.length, null]) expect(await unisce(LUCA, [id], { corpo: pdf, peso })).toMatchObject({ stato: 422, rifiuto: DELLE_FOTO.mescolati });
    expect(await contabili()).toEqual([]);
    // Una richiesta senza corpo può non dire quanto pesa: non per questo c'è anche un PDF.
    const senzaPeso = new URLSearchParams({ modulo: randomUUID(), per: "", a: ID_MARTA, mesi: MARZO, foto: id });
    expect((await (await telefono(LUCA))(`/casa/${ID_TIGLI}/contabile/file?${senzaPeso.toString()}`, { file: aPezzi(VUOTO) })).dati.esito).toBe("registrato");
    await aMano("truncate mese_della_contabile, contabile_di_chi_abita cascade");
    expect(await mandaUnaFoto(LUCA, pdf)).toMatchObject({ stato: 422, rifiuto: DELLE_FOTO["non-foto"] });
    const q = new URLSearchParams({ modulo: randomUUID(), per: "", a: ID_MARTA, mesi: MARZO });
    const no = await (await telefono(LUCA))(`/casa/${ID_TIGLI}/contabile/file?${q.toString()}`, { file: aPezzi(foglio), peso: foglio.length });
    expect([no.stato, no.dati.rifiuto]).toEqual([422, expect.stringContaining("Questo file non va bene. Serve il PDF")]);
    expect(await contabili()).toEqual([]);
  });

  test("la contabile di ƎE per la consegna fa la stessa strada, con le foto di chi lavora in agenzia", async () => {
    const manda = async (foto: Buffer) => {
      const esito = await riceviLaFotoDellaContabile(prova.db, sara, ID_TIGLI, aPezzi(foto), foto.length);
      if (esito.esito !== "pronta") throw new Error(esito.esito);
      return esito.id;
    };
    const id = await manda(foglio);
    expect((await inAttesa()).map((g) => [g.di, g.da])).toEqual([[null, sara.accountDiLavoroId]]);
    expect(await riceviLaContabile(prova.db, sara, ID_TIGLI, null, 0, [id])).toMatchObject({ esito: "caricata", giaIn: null });
    const [c] = await righe<{ impronta: string; contenuto: Buffer }>("select impronta, contenuto from contabile_della_consegna");
    expect([c?.impronta, leFotoDi(c?.contenuto ?? Buffer.alloc(0))]).toEqual([sha(foglio), [expect.any(Buffer)]]);
    // Le sue foto non si uniscono da un'altra casa, né le unisce un altro operatore, né Luca.
    expect(await riceviLaContabile(prova.db, sara, ID_SAN_VITALE, null, 0, [id])).toEqual({ esito: "non-trovata" });
    expect(await riceviLaContabile(prova.db, { ...sara, accountDiLavoroId: ID_BRUNO }, ID_TIGLI, null, 0, [id])).toEqual({ esito: "non-trovata" });
    expect((await unisce(LUCA, [id])).stato).toBe(404);
    // E quelle di Luca non le unisce lei.
    expect(await riceviLaContabile(prova.db, sara, ID_TIGLI, null, 0, [await pronta(LUCA, foglio)])).toEqual({ esito: "non-trovata" });
    expect(await riceviLaFotoDellaContabile(prova.db, sara, NON_ESISTE, aPezzi(foglio), foglio.length)).toEqual({ esito: "non-trovata" });
    expect(await riceviLaFotoDellaContabile(prova.db, { ...sara, agenziaId: "00000000-0000-4000-8000-000000000002" }, ID_TIGLI, aPezzi(foglio), foglio.length)).toEqual({ esito: "non-trovata" });
    expect(await contabili()).toEqual([]);
  });
});

describe("i file finti, rotti, enormi", () => {
  test("una frase chiara, niente nel database, niente lasciato sul disco, e dopo si lavora come prima", async () => {
    const png = await sharp(foglio).png().toBuffer();
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic\0\0\0\0mif1heic"), Buffer.alloc(3000)]);
    const casi: [string, Uint8Array, string][] = [
      ["PDF chiamato .jpg", unPdf(), DELLE_FOTO["non-foto"]],
      ["PNG chiamato .jpg", png, DELLE_FOTO["non-foto"]],
      ["HEIC chiamato .jpg", heic, DELLE_FOTO["non-foto"]],
      ["vuoto", VUOTO, DELLE_FOTO["non-foto"]],
      ["foto a metà", foglio.subarray(0, Math.floor(foglio.length * 0.6)), DELLE_FOTO["non-si-prepara"]],
      ["progressiva da 48 milioni di punti", await sharp({ create: { width: 6000, height: 8000, channels: 3, background: "#eee" } }).jpeg({ progressive: true }).toBuffer(), DELLE_FOTO["non-si-prepara"]],
      ["256 milioni di punti", await sharp({ create: { width: 16_000, height: 16_000, channels: 3, background: "#eee" } }).jpeg({ quality: 40 }).toBuffer(), DELLE_FOTO["non-si-prepara"]],
      ["misure false: dice poco e ha di più", conMisure(await unaFoto({ larga: 1900, alta: 1900 }), 64, 64), ""],
      ["misure false: dice di più e ha poco", conMisure(foglio, 1990, 1990), DELLE_FOTO["non-si-prepara"]],
    ];
    for (const [nome, file, dice] of casi) {
      const no = await mandaUnaFoto(LUCA, file);
      if (dice) expect([no.stato, no.rifiuto, no.riprova], nome).toEqual([422, dice, false]);
      // Dice 64 × 64: chi apre legge solo quelli, e il resto non esiste. Non prende memoria, e non è un modo di passare.
      else expect((await sharp((await inAttesa())[0]?.contenuto).metadata().catch(() => ({ width: 64 }))).width, nome).toBe(64);
      await righe("delete from pagina_fotografata");
      await niente();
    }
    // Una foto che dopo la fine ha anche un PDF: vale la foto, e il resto non entra.
    const doppia = await mandaUnaFoto(LUCA, Buffer.concat([foglio, unPdf({ testo: "nascosto dopo la foto" })]));
    expect(doppia.stato).toBe(200);
    expect((await inAttesa())[0]?.contenuto.includes("%PDF-")).toBe(false);
    expect((await unisce(LUCA, [doppia.id ?? ""])).stato).toBe(200);
    expect((await contabili())[0]?.contenuto.includes("nascosto dopo la foto")).toBe(false);
  }, 30_000);

  test("oltre 20 MB si smette di leggere: subito se il peso è dichiarato, appena passati se non lo è", async () => {
    const MB = 1024 * 1024;
    for (const [peso, alMassimo] of [[21 * MB, 0], [null, 25], [1000, 25]] as const) {
      let letti = 0;
      const flusso = new ReadableStream<Uint8Array>({ pull: (strada) => { letti += 1; if (letti > 60) strada.close(); else strada.enqueue(letti === 1 ? new Uint8Array(foglio) : new Uint8Array(MB)); } }, { highWaterMark: 0 });
      expect(await mandaUnaFoto(LUCA, foglio, { flusso, peso }), String(peso)).toMatchObject({ stato: 422, rifiuto: DELLE_FOTO["foto-troppo-grande"], riprova: false });
      expect(letti, String(peso)).toBeLessThanOrEqual(alMassimo);
    }
    await niente();
  });

  test("la rete cade alla terza foto: le prime due restano, si rimanda solo la terza", async () => {
    const [prima, seconda] = [await pronta(LUCA, foglio), await pronta(LUCA, foglio)];
    expect((await mandaUnaFoto(LUCA, foglio, { rotto: true })).stato).toBe(503);
    expect((await inAttesa()).map((g) => g.id).sort()).toEqual([prima, seconda].sort());
    expect(inSospeso()).toEqual([]);
    expect(await unisce(LUCA, [prima, seconda, await pronta(LUCA, foglio)])).toMatchObject({ stato: 200, esito: "registrato" });
  });

  test("una rete muta si lascia dopo 15 secondi, e intanto gli altri mandano le loro", async () => {
    await telefono(ANNA);
    vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
    try {
      let chiuso = false;
      const muta = mandaUnaFoto(LUCA, foglio, { flusso: new ReadableStream({ start: (strada) => { strada.enqueue(new Uint8Array(foglio.subarray(0, 300))); }, cancel: () => { chiuso = true; } }) });
      await vi.waitFor(() => { expect(inSospeso()).toHaveLength(1); });
      expect((await mandaUnaFoto(ANNA, foglio)).stato).toBe(200);
      expect(chiuso).toBe(false);
      await vi.advanceTimersByTimeAsync(15_500);
      expect((await muta).stato).toBe(503);
      expect(chiuso).toBe(true);
    } finally {
      vi.useFakeTimers({ toFake: ["Date"] });
      il("2027-03-03");
    }
    expect(inSospeso()).toEqual([]);
  });

  test("a chi apre un file da fuori non arrivano né l'indirizzo del database né i segreti, e se la memoria finisce il sistema chiude lui e non l'app", async () => {
    expect(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET).toBeTruthy();
    const id = await pronta(LUCA, foglio);
    const visto = path.join(programmi, "visto");
    const guarda = (chi: string) => `{ echo ${chi}; cat /proc/self/oom_score_adj; env; } > '${visto}'; exit 1`;
    conProgramma("CONNETTO_FOTO", "guarda.js", `process.getBuiltinModule("node:child_process").execFileSync("/bin/sh", ["-c", ${JSON.stringify(guarda("foto").replace("env;", 'stat -c %a "$0" "$(dirname "$0")"; env;'))}, process.argv.at(-2)]);`);
    expect((await mandaUnaFoto(LUCA, foglio)).stato).toBe(503);
    const dellaFoto = readFileSync(visto, "utf8");
    // Il file arrivato e la sua cartella li legge solo l'app.
    expect(dellaFoto.split("\n").slice(2, 4)).toEqual(["600", "700"]);
    delete process.env.CONNETTO_FOTO;
    conProgramma("CONNETTO_TYPST", "guarda-typst", `#!/bin/sh\n${guarda("typst")}\n`);
    expect((await unisce(LUCA, [id])).stato).toBe(503);
    const diTypst = readFileSync(visto, "utf8");
    for (const [chi, letto] of [["foto", dellaFoto], ["typst", diTypst]] as const) {
      expect(letto.split("\n").slice(0, 2), chi).toEqual([chi, "1000"]);
      for (const nome of ["DATABASE_URL", "BETTER_AUTH_SECRET"]) expect(letto, chi).not.toContain(nome);
    }
  });

  test("se il programma si blocca, esce male o finisce la memoria: 503 e niente salvato, e la foto dopo passa", async () => {
    for (const [nome, js] of [
      ["fermo.js", "setInterval(() => {}, 1000);"],
      ["male.js", "process.exit(9);"],
      ["ucciso.js", "process.kill(process.pid, 'SIGKILL');"],
      // Dice di aver finito e non ha scritto niente.
      ["bugiardo.js", "process.exit(0);"],
      // Scrive qualcosa, e poi esce male: quello che c'è non è una foto.
      ["a-meta.js", 'process.getBuiltinModule("node:fs").writeFileSync(process.argv.at(-1), "mezza"); process.exit(9);'],
    ] as const) {
      conProgramma("CONNETTO_FOTO", nome, js);
      const inizio = performance.now();
      expect((await mandaUnaFoto(LUCA, foglio)).stato, nome).toBe(503);
      expect(performance.now() - inizio, nome).toBeLessThan(4500);
      await niente();
    }
    delete process.env.CONNETTO_FOTO;
    const id = await pronta(LUCA, foglio);
    // E se si ferma chi le unisce: le foto restano, e si riprova.
    conProgramma("CONNETTO_TYPST", "typst-fermo", "#!/bin/sh\nexec sleep 30\n");
    expect((await unisce(LUCA, [id])).stato).toBe(503);
    expect(await contabili()).toEqual([]);
    if (typst === undefined) delete process.env.CONNETTO_TYPST;
    else process.env.CONNETTO_TYPST = typst;
    expect((await unisce(LUCA, [id])).stato).toBe(200);
  }, 30_000);
});

describe("quando tutti mandano insieme", () => {
  test("una ricevuta chiesta mentre arrivano venti foto esce nel suo tempo", async () => {
    // Una ricevuta senza i suoi dati esce con un errore di Typst: qui conta quando esce, non che cosa c'è scritto.
    const pesante = await unaFoto({ larga: 2000, alta: 2000, come: { quality: 95 }, rumore: 30, girata: true });
    // Tre foto di più persone, sempre cinque per volta: Luca, Anna e due operatori.
    const altra = { ...sara, accountDiLavoroId: ID_BRUNO };
    const daSara = (chi: Operatore) => riceviLaFotoDellaContabile(prova.db, chi, ID_TIGLI, aPezzi(pesante), pesante.length).then((e) => e.esito);
    const daUnTelefono = (email: string) => mandaUnaFoto(email, pesante).then((e) => (e.stato === 200 ? "pronta" : String(e.stato)));
    // Entrano uno alla volta: il codice si legge dall'ultimo messaggio.
    await telefono(LUCA);
    await telefono(ANNA);
    let finite = 0;
    const foto = Array.from({ length: 5 }, () => [daUnTelefono(LUCA), daUnTelefono(ANNA), daSara(sara), daSara(altra)]).flat().map((f) => f.finally(() => { finite += 1; }));
    await vi.waitFor(() => { expect(finite).toBeGreaterThan(0); }, { timeout: 10_000, interval: 20 });
    const [tempi, durante] = [[] as number[], finite];
    for (let n = 0; n < 5; n += 1) {
      const inizio = performance.now();
      expect(await ricevuta()).toBe("TYPST_USCITA");
      tempi.push(performance.now() - inizio);
    }
    expect(durante).toBeLessThan(20);
    expect(Math.max(...tempi)).toBeLessThan(3500);
    expect(new Set(await Promise.all(foto))).toEqual(new Set(["pronta"]));
    expect(await inAttesa()).toHaveLength(20);
  }, 60_000);

  test("la stessa persona ne manda al massimo cinque insieme, fra foto e PDF: la sesta si rifiuta senza leggerla, e gli altri mandano le loro", async () => {
    const lascia: (() => void)[] = [];
    const sua = await pronta(LUCA, foglio);
    const appesa = () => new ReadableStream<Uint8Array>({ start: (strada) => { strada.enqueue(new Uint8Array(foglio)); lascia.push(() => { strada.close(); }); } });
    const cinque = Array.from({ length: 5 }, () => mandaUnaFoto(LUCA, foglio, { flusso: appesa() }));
    await vi.waitFor(() => { expect(inSospeso()).toHaveLength(5); });
    let letti = 0;
    const sesta = await mandaUnaFoto(LUCA, foglio, { flusso: new ReadableStream({ pull: () => { letti += 1; } }, { highWaterMark: 0 }) });
    // «riprova»: la pagina sa che la foto è buona senza leggere la frase, e la rimanda da sola.
    expect([sesta.stato, sesta.rifiuto, sesta.riprova, letti]).toEqual([422, DELLA_FILA_CON_LE_FOTO["troppi-insieme"], true, 0]);
    const q = new URLSearchParams({ modulo: randomUUID(), per: "", a: ID_MARTA, mesi: MARZO });
    const pdf = await (await telefono(LUCA))(`/casa/${ID_TIGLI}/contabile/file?${q.toString()}`, { file: aPezzi(unPdf()), peso: 100 });
    expect([pdf.stato, pdf.dati.rifiuto]).toEqual([422, DELLA_FILA["troppi-insieme"]]);
    // Unendo le foto si dice la stessa cosa di una foto: sono ancora nella pagina, e non c'è un file da scegliere di nuovo.
    const unita = await unisce(LUCA, [sua]);
    expect([unita.stato, unita.rifiuto]).toEqual([422, DELLA_FILA_CON_LE_FOTO["troppi-insieme"]]);
    expect((await mandaUnaFoto(ANNA, foglio)).stato).toBe(200);
    for (const via of lascia) via();
    expect((await Promise.all(cinque)).map((f) => f.stato)).toEqual([200, 200, 200, 200, 200]);
    expect((await mandaUnaFoto(LUCA, foglio)).stato).toBe(200);
  });

  test("in un giorno ha un massimo, che il giorno dopo riparte; il lavoro notturno le toglie tutte", async () => {
    await righe(`insert into pagina_fotografata (casa_id, agenzia_id, persona_id, contenuto, impronta, inviata_il) select $1, $2, $3, 'x', 'x', '2027-03-03 08:00+01' from generate_series(1, $4::int)`, [ID_TIGLI, ID_AGENZIA, ID_LUCA, FOTO_AL_GIORNO.cliente]);
    expect(await mandaUnaFoto(LUCA, foglio)).toMatchObject({ stato: 422, rifiuto: DELLE_FOTO["troppe-oggi"], riprova: false });
    expect((await mandaUnaFoto(ANNA, foglio)).stato).toBe(200);
    il("2027-03-04", "00:05");
    const dopo = await mandaUnaFoto(LUCA, foglio);
    expect(dopo.stato).toBe(200);
    const notte = (oggi: string) => prova.db.transaction((tx) => fotoDeiFogli.fai(tx, oggi));
    // La notte non toglie ciò che è di ieri: chi manda a cavallo di mezzanotte finisce il suo documento.
    expect(await notte("2027-03-04")).toEqual({ quante: 0 });
    expect(await notte("2027-03-05")).toEqual({ quante: FOTO_AL_GIORNO.cliente + 1 });
    expect((await inAttesa()).map((g) => g.id)).toEqual([dopo.id]);
    expect(await notte("2027-03-06")).toEqual({ quante: 1 });
    // Chi arriva dopo trova che non c'è più, e niente a metà.
    expect((await unisce(LUCA, [dopo.id ?? ""])).stato).toBe(404);
    await niente();
  });
});

describe("di chi sono", () => {
  test("le foto di Luca le unisce solo Luca, e solo per quella casa: per tutti gli altri è come se non ci fossero", async () => {
    const id = await pronta(LUCA, foglio);
    const nessuna = await unisce(LUCA, [NON_ESISTE]);
    expect(nessuna.stato).toBe(404);
    // Anna abita con lui e può mandare la sua contabile: con la foto di Luca, no. La risposta è la stessa di un numero che non c'è.
    for (const pagine of [[id], [await pronta(ANNA, foglio), id]]) expect(await unisce(ANNA, pagine)).toMatchObject({ stato: 404, testo: nessuna.testo });
    for (const email of [MARTA, PAOLO, GIORGIO, MARCO]) expect(await unisce(email, [id]), email).toMatchObject({ stato: 404, testo: nessuna.testo });
    // Numeri scritti a mano.
    for (const pagine of [[""], [id, "", id], ["1 or 1=1"], [ID_LUCA], [id, id, NON_ESISTE], [id, "%00"]]) expect((await unisce(LUCA, pagine)).stato, pagine.join()).toBe(404);
    // La stessa persona, da un'altra casa in cui abita: la foto è di quella per cui l'ha mandata.
    await aMano(`update pagina_fotografata set casa_id = '${ID_SAN_VITALE}' where id = '${id}'`);
    expect((await unisce(LUCA, [id])).stato).toBe(404);
    expect(await contabili()).toEqual([]);
    // Nessuna pagina le mostra.
    for (const indirizzo of [`/casa/${ID_TIGLI}`, `/casa/${ID_TIGLI}/contabile?modulo=${randomUUID()}`]) expect((await (await telefono(LUCA))(indirizzo)).testo).not.toContain(id);
  });

  test("ne manda solo chi abita dove il canone va a chi possiede, e solo dal suo sito; il corpo di un altro non si legge", async () => {
    let letti = 0;
    const nonLetto = () => new ReadableStream<Uint8Array>({ pull: () => { letti += 1; } }, { highWaterMark: 0 });
    for (const [email, casaId] of [[MARTA, ID_TIGLI], [PAOLO, ID_TIGLI], [MARCO, ID_TIGLI], [GIORGIO, ID_TIGLI], [LUCA, ID_SAN_VITALE], [LUCA, NON_ESISTE], [LUCA, "1%20or%201=1"]] as const) {
      expect((await mandaUnaFoto(email, foglio, { casaId, flusso: nonLetto() })).stato, `${email} ${casaId}`).toBe(404);
    }
    expect((await mandaUnaFoto(LUCA, foglio, { origine: "https://altro.esempio.it", flusso: nonLetto() })).stato).toBe(403);
    expect((await (await telefono(LUCA))(`/casa/${ID_TIGLI}/contabile/foto`)).stato).toBe(404);
    // Dove si paga in agenzia o sul conto di ƎE non c'è nessuna contabile da mandare.
    await aMano(`update incarico set dove_paga = 'agenzia', numero_visibile = null, termine_giorni = 10, compenso_trattenuto = false where casa_id = '${ID_TIGLI}'`);
    try {
      expect((await mandaUnaFoto(LUCA, foglio, { flusso: nonLetto() })).stato).toBe(404);
    } finally {
      await aMano(`update incarico set dove_paga = 'bonifico-proprietario', numero_visibile = false, termine_giorni = null, compenso_trattenuto = null where casa_id = '${ID_TIGLI}'`);
    }
    expect(letti).toBe(0);
    await niente();
  });

  test("chi le ha già mandate tutte può ancora fotografarne un'altra, per sostituirla", async () => {
    // Marzo, e aprile che si può già pagare: dopo non resta niente da mandare.
    const { stato, id: prima } = await unisce(LUCA, [await pronta(LUCA, foglio)], { mesi: `${MARZO},2027-04-01` });
    expect(stato).toBe(200);
    const { stato: poi, id: nuova } = await unisce(LUCA, [await pronta(LUCA, await unaFoto({ testo: "Quella giusta" }))], { mesi: `${MARZO},2027-04-01`, sostituisce: prima });
    expect(poi).toBe(200);
    expect(await righe("select sostituisce_id as di from contabile_di_chi_abita where id = $1", [nuova])).toEqual([{ di: prima }]);
  });

  test("nel database: di uno solo, della sua agenzia, non cambia; l'impronta di una contabile non si riscrive", async () => {
    const id = await pronta(LUCA, foglio);
    const no = (testo: string) => prova.pool.query(testo).then(() => "sì", (e: unknown) => (e as { constraint?: string }).constraint);
    expect(await no(`update pagina_fotografata set persona_id = '${ID_MARTA}' where id = '${id}'`)).toBe("pagina_fotografata_conservata");
    expect(await no(`insert into pagina_fotografata (casa_id, agenzia_id, contenuto, impronta) values ('${ID_TIGLI}', '${ID_AGENZIA}', 'x', 'x')`)).toBe("pagina_fotografata_di_uno_solo");
    expect(await no(`insert into pagina_fotografata (casa_id, agenzia_id, persona_id, da_lavoro_id, contenuto, impronta) values ('${ID_TIGLI}', '${ID_AGENZIA}', '${ID_LUCA}', '${sara.accountDiLavoroId}', 'x', 'x')`)).toBe("pagina_fotografata_di_uno_solo");
    const una = (quale: Partial<Record<"casa_id" | "agenzia_id" | "persona_id" | "contenuto", string>>) => {
      const riga = Object.entries({ casa_id: `'${ID_TIGLI}'`, agenzia_id: `'${ID_AGENZIA}'`, persona_id: `'${ID_LUCA}'`, contenuto: "'x'", impronta: "'x'", ...quale });
      return no(`insert into pagina_fotografata (${riga.map(([colonna]) => colonna).join(", ")}) values (${riga.map(([, valore]) => valore).join(", ")})`);
    };
    // Vuota, e un byte oltre 20 MB.
    expect(await una({ contenuto: "''" })).toBe("pagina_fotografata_peso");
    expect(await una({ contenuto: "decode(repeat('00', 20971521), 'hex')" })).toBe("pagina_fotografata_peso");
    const [ALTRA, LONTANA] = ["00000000-0000-4000-8000-0000000000a2", "00000000-0000-4000-8000-0000000000a3"];
    await aMano(`insert into agenzia (id, nome) values ('${ALTRA}', 'Altra agenzia'); insert into persona (id, agenzia_id, nome, cognome) values ('${LONTANA}', '${ALTRA}', 'Elisa', 'Moro')`);
    expect(await una({ persona_id: `'${LONTANA}'` })).toBe("pagina_fotografata_persona_della_stessa_agenzia");
    expect(await una({ persona_id: `'${LONTANA}'`, agenzia_id: `'${ALTRA}'` })).toBe("pagina_fotografata_casa_della_stessa_agenzia");
    await riceviLaContabile(prova.db, sara, ID_TIGLI, aPezzi(unPdf()), null);
    expect(await no("update contabile_della_consegna set impronta = 'x'")).toBe("contabile_della_consegna_conservata");
    // Un PDF ha l'impronta di sempre, anche se chi lo salva non la dice.
    expect(await righe("select impronta = encode(sha256(contenuto), 'hex') as sua from contabile_della_consegna")).toEqual([{ sua: true }]);
    // La scrive così l'app di prima, durante l'aggiornamento; e anche con le altre regole spente, come quando si rimette una copia.
    expect((await unisce(LUCA, [id])).stato).toBe(200);
    const senzaDirla = [
      "insert into contabile_della_consegna (casa_id, agenzia_id, da_lavoro_id, contenuto) select casa_id, agenzia_id, da_lavoro_id, '%PDF-a mano' from contabile_della_consegna limit 1",
      "insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, caricata_da, a_persona_id, contenuto) select gen_random_uuid(), locazione_id, agenzia_id, persona_id, caricata_da, a_persona_id, '%PDF-a mano' from contabile_di_chi_abita limit 1",
    ];
    for (const [n, tabella] of ["contabile_della_consegna", "contabile_di_chi_abita"].entries()) {
      await aMano(senzaDirla[n] ?? "");
      expect(await righe(`select impronta = encode(sha256(contenuto), 'hex') as sua from ${tabella} where contenuto = '%PDF-a mano'`), tabella).toEqual([{ sua: true }]);
    }
    await prova.pool.query(senzaDirla[0] ?? "");
  });
});
