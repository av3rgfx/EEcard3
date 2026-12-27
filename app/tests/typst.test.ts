import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { inParole, type DatiDellaRicevuta } from "../src/lavoro/ricevuta";
import { INSIEME } from "../src/programmi.server";
import { comeImmagine, componi, TypstNonRiuscito } from "../src/typst.server";

// Typst dietro un punto solo del codice (pezzo 5, sessione 5c; ARCHITECTURE.md, «Esiti della sessione 5c»): un tempo massimo,
// pochi programmi insieme, nessun segreto dell'app al programma. Il programma vero è quello di «npm run typst».

const DATI: DatiDellaRicevuta = {
  numero: { numero: 1, anno: 2027 },
  giorno: "2027-01-12",
  registrataIl: "2027-01-12T09:40:00.000Z",
  da: "Sara Bianchi",
  agenzia: { ragioneSociale: null, partitaIva: null, sede: null, banco: null },
  chiPaga: { chi: "Luca Benassi", forma: "maschile", societa: false },
  proprietari: [{ chi: "Marta Ferri", forma: "femminile", societa: false }],
  casa: { via: "Via dei Tigli", civico: "14", interno: "3", cap: null, comune: "Bologna" },
  mesi: [{ mese: "2027-01-01", canone: 118000, oneri: 9500, giaPagato: 0, pagato: 127500 }],
};
const QUANDO = new Date("2027-01-12T09:40:00.000Z");
const ricevuta = (dati: unknown = inParole(DATI, "pdf")) => componi({ modello: "ricevuta.typ", dati, quando: QUANDO });

const cartella = mkdtempSync(path.join(tmpdir(), "connetto-typst-"));
afterAll(() => {
  rmSync(cartella, { recursive: true });
});
// Un programma finto al posto di Typst.
const conProgramma = (nome: string, righe: string) => {
  const dove = path.join(cartella, nome);
  writeFileSync(dove, `#!/bin/sh\n${righe}\n`);
  chmodSync(dove, 0o755);
  process.env.CONNETTO_TYPST = dove;
};
const primaDiTutto = process.env.CONNETTO_TYPST;
afterEach(() => {
  if (primaDiTutto === undefined) delete process.env.CONNETTO_TYPST;
  else process.env.CONNETTO_TYPST = primaDiTutto;
});
const comeFinisce = (che: Promise<unknown>) =>
  che.then(
    () => "riuscito",
    (errore: unknown) => (errore instanceof TypstNonRiuscito ? errore.code : String(errore)),
  );

describe("Typst vero", () => {
  let pdf: Buffer;
  beforeAll(async () => {
    pdf = await ricevuta();
  });
  test("fa un PDF, uguale byte per byte con gli stessi dati e la stessa ora", async () => {
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect((await ricevuta()).equals(pdf)).toBe(true);
  });
  test("un dato non è mai codice del modello", async () => {
    const cattivo = "#panic(1) $x$ *a* \\ #read(\"/etc/passwd\") <b> @c \" ] }";
    expect(await comeFinisce(ricevuta(inParole({ ...DATI, chiPaga: { ...DATI.chiPaga, chi: cattivo } }, "foglio")))).toBe("riuscito");
  });
  test("un dato che manca al modello ferma tutto, e l'errore non porta i dati", async () => {
    const errore = await ricevuta({ uso: "pdf", titolo: "Luca Benassi" }).catch((e: unknown) => e);
    expect(errore).toBeInstanceOf(TypstNonRiuscito);
    expect((errore as TypstNonRiuscito).code).toBe("TYPST_USCITA");
    expect((errore as Error).message).not.toContain("Luca");
  });
  test("l'anteprima di un file salvato è un'immagine", async () => {
    const immagine = await comeImmagine(pdf);
    expect(immagine.subarray(1, 4).toString()).toBe("PNG");
  });
});

describe("quando Typst non va", () => {
  test("se non risponde si ferma al tempo massimo", async () => {
    conProgramma("fermo", "exec sleep 30");
    const inizio = performance.now();
    expect(await comeFinisce(componi({ modello: "ricevuta.typ", dati: {}, tempoMassimoMs: 300 }))).toBe("TYPST_TEMPO");
    expect(performance.now() - inizio).toBeLessThan(2000);
  });
  test("si ferma anche chi ha scritto metà file, e chi era in coda", async () => {
    conProgramma("a-meta", "printf '%%PDF-'; exec sleep 30");
    const inizio = performance.now();
    const tutti = Array.from({ length: INSIEME * 3 }, () => comeFinisce(componi({ modello: "ricevuta.typ", dati: {}, tempoMassimoMs: 300 })));
    expect(new Set(await Promise.all(tutti))).toEqual(new Set(["TYPST_TEMPO"]));
    expect(performance.now() - inizio).toBeLessThan(2000);
  });
  test("dopo un programma fermo, il successivo lavora", async () => {
    expect(await comeFinisce(ricevuta())).toBe("riuscito");
  });
  test("se esce con un errore, o finisce senza un PDF, non è riuscito", async () => {
    conProgramma("rotto", "echo 'error: Luca Benassi' >&2; exit 1");
    expect(await comeFinisce(ricevuta())).toBe("TYPST_USCITA");
    conProgramma("rotto-dopo", "printf '%%PDF-'; exit 1");
    expect(await comeFinisce(ricevuta())).toBe("TYPST_USCITA");
    conProgramma("vuoto", "exit 0");
    expect(await comeFinisce(ricevuta())).toBe("TYPST_USCITA");
  });
  test("se manca, lo dice", async () => {
    process.env.CONNETTO_TYPST = path.join(cartella, "non-esiste");
    expect(await comeFinisce(ricevuta())).toBe("TYPST_AVVIO");
  });
  test("se il sistema non lo apre (poca memoria, dati enormi) non ferma l'app: gli altri in coda vanno avanti", async () => {
    // Un argomento oltre i 128 KB: il sistema rifiuta di aprire il programma, subito e non con un avviso dopo.
    const enorme = () => componi({ modello: "ricevuta.typ", dati: { troppo: "x".repeat(200_000) } });
    const tutti = [...Array.from({ length: INSIEME }, () => ricevuta()), enorme(), enorme(), enorme(), ricevuta()];
    expect(await Promise.all(tutti.map(comeFinisce))).toEqual(["riuscito", "riuscito", "TYPST_AVVIO", "TYPST_AVVIO", "TYPST_AVVIO", "riuscito"]);
    expect(await comeFinisce(enorme())).toBe("TYPST_AVVIO");
    expect(await comeFinisce(ricevuta())).toBe("riuscito");
  });
  test("il programma non riceve i segreti dell'app", async () => {
    // Esce bene solo se vede il segreto: qui non deve vederlo.
    conProgramma("curioso", '[ -n "$BETTER_AUTH_SECRET$DATABASE_URL" ] && printf "%%PDF-"; exit 0');
    expect(process.env.BETTER_AUTH_SECRET).toBeTruthy();
    expect(await comeFinisce(ricevuta())).toBe("TYPST_USCITA");
  });
  test("chi registra passa davanti alle anteprime in coda", async () => {
    const ordine = path.join(cartella, "ordine");
    conProgramma("in-ordine", `case "$*" in *"--format png"*) echo anteprima;; *) echo ricevuta;; esac >> "${ordine}"; /bin/sleep 0.1; printf '%%PDF-'`);
    const anteprima = () => componi({ modello: "ricevuta.typ", dati: {}, immagine: { ppi: 90 } });
    // I posti sono tutti presi; poi arrivano tre anteprime e, per ultima, una ricevuta.
    await Promise.all([...Array.from({ length: INSIEME }, () => ricevuta()), anteprima(), anteprima(), anteprima(), ricevuta()].map(comeFinisce));
    const partiti = readFileSync(ordine, "utf8").trim().split("\n");
    expect(partiti).toHaveLength(INSIEME + 4);
    // Fra i primi che partono appena si libera un posto (insieme, l'ordine in cui scrivono può scambiarsi).
    expect(partiti.lastIndexOf("ricevuta")).toBeLessThan(INSIEME * 2);
  });
  test("non più di pochi insieme: ogni programma pesa sulla memoria dell'app", async () => {
    // Ognuno segna quanti ne trova accesi insieme a lui.
    conProgramma("conta", `: > "${cartella}/acceso-$$"; ls "${cartella}" | grep -c acceso- >> "${cartella}/insieme"; /bin/sleep 0.05; /bin/rm "${cartella}/acceso-$$"; printf '%%PDF-'`);
    expect(new Set(await Promise.all(Array.from({ length: 12 }, () => comeFinisce(ricevuta()))))).toEqual(new Set(["riuscito"]));
    const visti = readFileSync(path.join(cartella, "insieme"), "utf8").trim().split("\n").map(Number);
    expect(visti).toHaveLength(12);
    expect(Math.max(...visti)).toBeLessThanOrEqual(INSIEME);
  });
});
