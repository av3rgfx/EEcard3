import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, test, vi } from "vitest";
import { unaFoto } from "../prova/foto-finte";
import { unPdf } from "../prova/pdf-finti";
import type { Database } from "../src/db.server";
import { fila, TroppaAttesa } from "../src/fila";
import { rifiutoInParole } from "../src/lavoro/contabile";
import { rifiutoPerChiAbita } from "../src/lavoro/contabile-di-chi-abita";
import { riceviUnaFoto } from "../src/lavoro/foto.server";
import { ATTESA_MASSIMA_MS, conIlPdf, FILE_DEI_CLIENTI, FILE_INSIEME, scrivi, type Chi } from "../src/lavoro/pdf-da-fuori.server";
import { conLaSuaRicevuta, deiClienti } from "../src/lavoro/ricevuta.server";
import { lancia } from "../src/programmi.server";
import { componi, haLaPagina } from "../src/typst.server";
import { contabiliInArrivo } from "./aiuto";

// Chi aspetta e chi passa, con i file che arrivano da fuori (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»): il banco
// davanti, nessuno che aspetta senza fine, nessuno che riempie da solo la fila e il disco. Il database qui non serve.

const cartella = mkdtempSync(path.join(tmpdir(), "connetto-fila-"));
const typst = process.env.CONNETTO_TYPST;
const { inSospeso, via } = contabiliInArrivo();
afterEach(() => {
  vi.useRealTimers();
  if (typst === undefined) delete process.env.CONNETTO_TYPST;
  else process.env.CONNETTO_TYPST = typst;
});
afterAll(() => {
  rmSync(cartella, { recursive: true });
  via();
});
// Al posto di Typst: ci mette quanto diciamo. Di un PDF dice che si apre, e che la pagina 21 non c'è.
const conTypstLento = (secondi: string) => {
  const dove = path.join(cartella, `lento-${secondi}`);
  writeFileSync(dove, `#!/bin/sh\n/bin/sleep ${secondi}\ncase "$*" in *"--format png"*) printf '\\211PNG';; *query*) read -r riga; case "$riga" in *"page: 21"*) exit 1;; esac; printf 1;; *) printf '%%PDF-';; esac\n`);
  chmodSync(dove, 0o755);
  process.env.CONNETTO_TYPST = dove;
};
const anteprima = () => componi({ modello: "ricevuta.typ", dati: {}, immagine: { ppi: 90 } });
const ricevuta = () => componi({ modello: "ricevuta.typ", dati: {} });

const cliente = (n: number): Chi => ({ id: `cliente-${String(n)}`, banco: false });
const SARA: Chi = { id: "sara", banco: true };
// Un corpo da leggere, che conta se qualcuno l'ha letto. Con «maiFinito» arriva un pezzo e poi più niente, finché non si chiude.
function corpo({ maiFinito = false, testo = "" } = {}) {
  let letti = 0;
  let chiudi = () => undefined as unknown;
  const flusso = new ReadableStream<Uint8Array>(
    {
      pull(strada) {
        letti += 1;
        if (letti === 1) strada.enqueue(new Uint8Array(unPdf(testo ? { testo } : {})));
        if (!maiFinito) strada.close();
        else if (letti === 1) chiudi = () => { strada.close(); };
        else return new Promise(() => undefined);
      },
    },
    { highWaterMark: 0 },
  );
  return { flusso, letti: () => letti, chiudi: () => chiudi() };
}
const manda = <E>(chi: Chi, salva: () => Promise<E>, flusso = corpo().flusso) => conIlPdf({ chi, corpo: flusso, dichiarati: null, daFoto: null }, salva);
// Il tempo vero, anche quando «setTimeout» è finto.
const aspettaDavvero = (ms: number) =>
  new Promise<void>((dopo) => {
    const giro = setInterval(() => {
      clearInterval(giro);
      dopo();
    }, ms);
  });
const salvata = () => Promise.resolve({ esito: "salvata" as const });
const CODA = { esito: "rifiutata", perche: "troppa-coda" };

describe("la fila", () => {
  test("uno per volta, nell'ordine in cui arrivano; chi sta davanti passa prima di chi aspetta, ma dopo ognuno dei suoi ne passano tre degli altri", async () => {
    const una = fila(1);
    const ordine: string[] = [];
    const lavora = (chi: string, davanti = false) => una(() => new Promise<void>((fatto) => { ordine.push(chi); setTimeout(fatto, 5); }), { davanti });
    await Promise.all([lavora("a"), lavora("b"), lavora("c"), lavora("sara", true), lavora("sara di nuovo", true), lavora("e poi ancora", true), lavora("d"), lavora("e")]);
    expect(ordine).toEqual(["a", "sara", "b", "c", "d", "sara di nuovo", "e", "e poi ancora"]);
    // Chi ha già cominciato non scade più: né lui, né chi aspetta dietro.
    ordine.length = 0;
    const [lungo, dopo] = [una(() => new Promise<string>((fatto) => setTimeout(() => { fatto("finito"); }, 120)), { alMassimoMs: 40 }), una(() => Promise.resolve("anche"), {})];
    expect(await Promise.all([lungo, dopo])).toEqual(["finito", "anche"]);
    const [primo, inFila, dietro] = [lavora("primo"), una(() => new Promise<void>((fatto) => { setTimeout(fatto, 120); }), { alMassimoMs: 40 }), lavora("dietro")];
    await Promise.all([primo, inFila, dietro]);
    expect(ordine).toEqual(["primo", "dietro"]);
    // Vuotata la fila si ricomincia: chi sta davanti non paga quelli di prima.
    ordine.length = 0;
    await Promise.all([lavora("f"), lavora("g"), lavora("h"), lavora("sara", true)]);
    expect(ordine).toEqual(["f", "sara", "g", "h"]);
  });
  test("fra chi aspetta passa prima chi non è passato da più tempo: né uno solo né due d'accordo fermano gli altri", async () => {
    const una = fila(1);
    const ordine: string[] = [];
    const lavora = (di: string, davanti = false) => una(() => new Promise<void>((fatto) => { ordine.push(di); setTimeout(fatto, 5); }), { davanti, di });
    await Promise.all(["x", "x", "x", "x", "x", "luca", "anna"].map((di) => lavora(di)));
    expect(ordine).toEqual(["x", "luca", "anna", "x", "x", "x", "x"]);
    // Due d'accordo, e chi arriva quando hanno già cominciato. Con «uno diverso dall'ultimo» si alternerebbero davanti a Luca.
    ordine.length = 0;
    const loro = ["x", "y", "x", "y", "x", "y"].map((di) => lavora(di));
    await vi.waitFor(() => { expect(ordine).toHaveLength(3); }, { interval: 1 });
    await Promise.all([...loro, lavora("luca"), lavora("luca")]);
    expect(ordine).toEqual(["x", "y", "x", "luca", "y", "x", "luca", "y"]);
    // Anche fra chi lavora in agenzia; e restano i tre clienti dopo ognuno dei loro.
    ordine.length = 0;
    await Promise.all([lavora("x"), lavora("sara", true), lavora("sara", true), lavora("bruno", true), ...["x", "x", "x", "luca"].map((di) => lavora(di))]);
    expect(ordine).toEqual(["x", "sara", "luca", "x", "x", "bruno", "x", "sara"]);
    // Vuotata la fila si ricomincia: chi è passato prima non lo paga.
    ordine.length = 0;
    await Promise.all([lavora("z"), lavora("sara"), lavora("nuovo")]);
    expect(ordine).toEqual(["z", "sara", "nuovo"]);
  });
  test("chi aspetta oltre il suo massimo se ne va, e il posto resta agli altri", async () => {
    const una = fila(1);
    let finisci = () => undefined as unknown;
    const primo = una(() => new Promise<void>((fatto) => { finisci = fatto; }));
    const partito = vi.fn(() => Promise.resolve());
    const [stanco, paziente] = [una(partito, { alMassimoMs: 20 }), una(() => Promise.resolve("fatto"))];
    await expect(stanco).rejects.toBeInstanceOf(TroppaAttesa);
    finisci();
    await primo;
    expect(await paziente).toBe("fatto");
    expect(partito).not.toHaveBeenCalled();
    // E dopo la fila è libera davvero.
    expect(await una(() => Promise.resolve("ancora"), { alMassimoMs: 20 })).toBe("ancora");
  });
});

describe("i programmi: il banco davanti, e nessuno che non parte mai", () => {
  test("con anteprime una dietro l'altra, un PDF da fuori ha il suo turno", async () => {
    conTypstLento("0.1");
    let ancora = true;
    // Sei persone che aprono un'anteprima dopo l'altra: in coda ce n'è sempre qualcuna.
    const senzaFine = Array.from({ length: 6 }, async () => {
      while (ancora) await anteprima().catch(() => undefined);
    });
    await new Promise((dopo) => setTimeout(dopo, 150));
    const inizio = performance.now();
    const pagina = await haLaPagina(path.join(cartella, "contabile.pdf"), 1).finally(() => { ancora = false; });
    expect(pagina).toBe(true);
    // Chi era già in coda, al massimo quattro, e poi lui.
    expect(performance.now() - inizio).toBeLessThan(1500);
    await Promise.all(senzaFine);
  });
  test("una ricevuta passa davanti ai PDF da fuori in coda, e una lavora accanto a un PDF che si controlla", async () => {
    conTypstLento("0.3");
    const finiti: string[] = [];
    const segna = (chi: string, che: Promise<unknown>) => che.then(() => finiti.push(chi));
    const pdf = (n: number) => segna(`pdf ${String(n)}`, haLaPagina(path.join(cartella, "contabile.pdf"), 1));
    await Promise.all([pdf(1), pdf(2), pdf(3), pdf(4), segna("ricevuta", ricevuta())]);
    expect(finiti.indexOf("ricevuta")).toBeLessThan(4);
    expect(finiti.slice(2, 4)).toContain("ricevuta");
    // Come prima della 7j: un PDF che si controlla lascia lavorare il banco.
    const inizio = performance.now();
    await Promise.all([pdf(5), ricevuta()]);
    expect(performance.now() - inizio).toBeLessThan(550);
  });
  // Gli incassi si aspettano per il numero: quando il primo ha i suoi fogli, il secondo non li ha ancora chiesti. In quel momento partiva una foto,
  // e ogni ricevuta ne aspettava una sua.
  test("con più incassi insieme le foto in coda aspettano che il banco finisca, poi partono da sole; i «Ricevuto» dei clienti non le fermano", async () => {
    conTypstLento("0.1");
    const finiti: string[] = [];
    const segna = <E>(chi: string, che: Promise<E>) => che.then((esito) => { finiti.push(chi); return esito; });
    const foto = (n: number) => segna(`foto ${String(n)}`, lancia({ comando: "/bin/sleep", argomenti: ["0.3"], sorgente: null, posto: "foto" }));
    // Il numero si prende uno alla volta, e si tiene fino alla fine.
    const ilNumero = fila(1);
    const registra = (n: number, inFila?: typeof deiClienti) =>
      segna(`incasso ${String(n)}`, conLaSuaRicevuta(`modulo-${String(n)}`, () => ilNumero(async () => {
        await new Promise((dopo) => setTimeout(dopo, 30));
        await Promise.all([ricevuta(), ricevuta()]);
      }), inFila));
    await Promise.all([foto(1), foto(2), foto(3), ...[1, 2, 3, 4].map((n) => registra(n))]);
    expect(finiti).toEqual(["foto 1", "incasso 1", "incasso 2", "incasso 3", "incasso 4", "foto 2", "foto 3"]);
    finiti.length = 0;
    await Promise.all([foto(1), foto(2), foto(3), ...[1, 2, 3, 4].map((n) => registra(n, deiClienti))]);
    expect(finiti.indexOf("foto 2")).toBeLessThan(finiti.indexOf("incasso 2"));
    // Anche se l'incasso si ferma prima dei fogli, e quindi nessun programma finisce dopo di lui: la foto non resta ferma. Gli altri intanto passano.
    finiti.length = 0;
    const inizio = performance.now();
    const fermato = segna("incasso fermato", conLaSuaRicevuta("modulo-5", () => new Promise((_, no) => { setTimeout(() => { no(new Error("database")); }, 500); })).catch(() => undefined));
    expect(await Promise.all([foto(1), segna("pdf", haLaPagina(path.join(cartella, "contabile.pdf"), 1)), fermato])).toMatchObject([{ esito: "uscito" }, true, undefined]);
    expect(finiti).toEqual(["pdf", "incasso fermato", "foto 1"]);
    expect(performance.now() - inizio).toBeLessThan(2000);
  }, 30_000);
  // Un incasso che aspetta il database teneva ferme le foto, e ognuna teneva ferma la fila dei file per dieci secondi (sessione 7m, voce 59).
  test("un incasso fermo ferma le foto al massimo cinque secondi; quando finisce non ne conta un altro due volte", async () => {
    conTypstLento("0.1");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const foto = () => lancia({ comando: "/bin/sleep", argomenti: ["0"], sorgente: null, posto: "foto" });
    const [sblocca, sbloccaIlSecondo] = [Promise.withResolvers<undefined>(), Promise.withResolvers<undefined>()];
    const fermo = conLaSuaRicevuta("modulo-fermo", () => sblocca.promise);
    let partita = false;
    const inCoda = foto().finally(() => { partita = true; });
    await vi.advanceTimersByTimeAsync(4_900);
    await aspettaDavvero(80);
    expect(partita).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(await inCoda).toMatchObject({ esito: "uscito", codice: 0 });
    // Un secondo incasso ha i suoi cinque secondi, anche se intanto finisce il primo.
    const secondo = conLaSuaRicevuta("modulo-secondo", () => sbloccaIlSecondo.promise);
    partita = false;
    const altra = foto().finally(() => { partita = true; });
    sblocca.resolve(undefined);
    await fermo;
    await aspettaDavvero(80);
    expect(partita).toBe(false);
    sbloccaIlSecondo.resolve(undefined);
    await secondo;
    expect(await altra).toMatchObject({ esito: "uscito", codice: 0 });
  });
  test("se il banco non smette mai, un PDF da fuori aspetta al massimo dieci secondi, e lo si dice", async () => {
    conTypstLento("0.4");
    let ancora = true;
    const senzaFine = Array.from({ length: 6 }, async () => {
      while (ancora) await ricevuta().catch(() => undefined);
    });
    await new Promise((dopo) => setTimeout(dopo, 100));
    const inizio = performance.now();
    const esito = await manda(cliente(1), salvata).finally(() => { ancora = false; });
    expect(esito).toEqual(CODA);
    expect(performance.now() - inizio).toBeLessThan(12_000);
    expect(inSospeso()).toEqual([]);
    await Promise.all(senzaFine);
  }, 20_000);
});

describe("chi manda un file", () => {
  // Occupa la fila finché non si chiama «finisci».
  const chiLaOccupa = async () => {
    let finisci = () => undefined as unknown;
    const comincia = Promise.withResolvers<undefined>();
    const suo = manda(cliente(0), () => new Promise<{ esito: "salvata" }>((fatto) => { finisci = () => { fatto({ esito: "salvata" }); }; comincia.resolve(undefined); }));
    await comincia.promise;
    return { suo, finisci: () => finisci() };
  };
  // Finché quei file sono arrivati e aspettano.
  const inAttesa = (quanti: number) => vi.waitFor(() => { expect(inSospeso()).toHaveLength(quanti); });

  test("il PDF che carica chi lavora in agenzia passa davanti a quelli dei clienti che aspettano", async () => {
    conTypstLento("0");
    const { suo, finisci } = await chiLaOccupa();
    const ordine: string[] = [];
    const segna = (nome: string) => () => { ordine.push(nome); return salvata(); };
    const clienti = [1, 2, 3].map((n) => manda(cliente(n), segna(`cliente ${String(n)}`)));
    await inAttesa(4);
    await new Promise((dopo) => setTimeout(dopo, 100));
    const sara = manda(SARA, segna("sara"));
    await inAttesa(5);
    await new Promise((dopo) => setTimeout(dopo, 100));
    finisci();
    expect(await Promise.all([suo, sara, ...clienti])).toEqual(Array.from({ length: 5 }, () => ({ esito: "salvata" })));
    expect(ordine[0]).toBe("sara");
    expect(inSospeso()).toEqual([]);
  });

  test("anche una foto aspetta il suo turno: non si riscrive mentre si salva un altro file", async () => {
    conTypstLento("0");
    const foto = await unaFoto({ larga: 200, alta: 300 });
    const { suo, finisci } = await chiLaOccupa();
    // Al posto del database: nessuna foto oggi, e ciò che si salva.
    const execute = vi.fn(() => Promise.resolve({ rows: [{ oggi: 0 }] }));
    const flusso = new Response(new Uint8Array(foto)).body;
    const sua = riceviUnaFoto({ execute } as unknown as Database, { personaId: "luca" }, "una casa", { corpo: flusso, dichiarati: foto.length });
    await inAttesa(2);
    await new Promise((dopo) => setTimeout(dopo, 800));
    expect(execute).toHaveBeenCalledTimes(1);
    finisci();
    await suo;
    expect(await sua).toMatchObject({ esito: "pronta" });
    expect(execute).toHaveBeenCalledTimes(2);
  });

  test("dopo quaranta secondi in fila si smette di aspettare: si dice, non si salva niente e il file si toglie dal disco", async () => {
    conTypstLento("0");
    const { suo, finisci } = await chiLaOccupa();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const salva = vi.fn(salvata);
    const stanco = manda(cliente(1), salva);
    // Il file intero è sul disco, e adesso aspetta. Il tempo vero qui lo dà setInterval, che non è finto.
    await aspettaDavvero(200);
    vi.advanceTimersByTime(ATTESA_MASSIMA_MS);
    expect(await stanco).toEqual(CODA);
    expect(salva).not.toHaveBeenCalled();
    vi.useRealTimers();
    finisci();
    await suo;
    expect(inSospeso()).toEqual([]);
    // La fila è libera: quello dopo passa subito.
    expect(await manda(cliente(1), salvata)).toEqual({ esito: "salvata" });
    // Scalingo chiude una richiesta dopo un minuto: prima deve essere arrivata la nostra frase.
    expect(ATTESA_MASSIMA_MS).toBe(40_000);
  });

  // Con due turni, uno per unire le foto e uno per salvare, aspettava fino al doppio del massimo: più di quanto Scalingo tiene aperta una richiesta.
  test("un foglio fotografato aspetta una volta sola: le sue foto si uniscono e si salvano nello stesso turno", async () => {
    conTypstLento("0");
    const { suo, finisci } = await chiLaOccupa();
    const ordine: string[] = [];
    const segna = (nome: string) => () => { ordine.push(nome); return salvata(); };
    const daFoto = async (_: string, file: string) => {
      ordine.push("foto unite");
      const pdf = unPdf();
      writeFileSync(file, pdf);
      return Promise.resolve({ peso: pdf.length, impronta: "" });
    };
    const fotografato = conIlPdf({ chi: cliente(1), corpo: null, dichiarati: 0, daFoto }, segna("foto salvate"));
    await inAttesa(2);
    await new Promise((dopo) => setTimeout(dopo, 100));
    const altro = manda(cliente(2), segna("un altro"));
    await inAttesa(3);
    await new Promise((dopo) => setTimeout(dopo, 100));
    expect(ordine).toEqual([]);
    finisci();
    await Promise.all([suo, fotografato, altro]);
    expect(ordine).toEqual(["foto unite", "foto salvate", "un altro"]);
  });

  // Un PDF fatto apposta ci mette quasi cinque secondi ad aprirsi, e si apriva due volte: con cinque sempre in arrivo gli altri aspettavano 40 secondi.
  test("una persona sola, con cinque PDF lenti fatti apposta, non ferma i file degli altri", async () => {
    const dove = path.join(cartella, "lento-se-lo-dice");
    writeFileSync(dove, `#!/bin/sh\nread -r riga\ngrep -q lento "$3/contabile.pdf" && /bin/sleep 4.7\ncase "$riga" in *"page: 21"*) exit 1;; esac\nprintf 1\n`);
    chmodSync(dove, 0o755);
    process.env.CONNETTO_TYPST = dove;
    const scritto = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const lenti = Array.from({ length: FILE_INSIEME }, () => manda(cliente(1), salvata, corpo({ testo: "lento" }).flusso).catch((e: unknown) => (e as { code?: string }).code));
    await inAttesa(FILE_INSIEME);
    await new Promise((dopo) => setTimeout(dopo, 300));
    const entro = async (chi: Chi) => {
      const inizio = performance.now();
      expect(await manda(chi, salvata)).toEqual({ esito: "salvata" });
      return performance.now() - inizio;
    };
    const [luca, ...sara] = await Promise.all([entro(cliente(2)), entro(SARA), entro(SARA)]);
    expect({ luca: luca < 3000, sara: Math.max(...sara) < 6000 }, `${String(luca)} e ${sara.join()} ms`).toEqual({ luca: true, sara: true });
    // E chi manda quelli lenti legge che è il PDF, non la rete: non si salva niente. Nei registri resta una riga per ognuno, senza dati.
    expect(await Promise.all(lenti)).toEqual(lenti.map(() => ({ esito: "rifiutata", perche: "ci-mette-troppo" })));
    expect(scritto.mock.calls).toEqual(lenti.map(() => ["Un PDF arrivato da fuori non si è aperto in tempo: codice=TYPST_TEMPO"]));
    scritto.mockRestore();
    expect(inSospeso()).toEqual([]);
  }, 70_000);

  // Trovato dalla misura della memoria: con cinque file dell'agenzia sempre in arrivo, le foto dei clienti non partivano mai.
  test("se chi lavora in agenzia ne carica uno dietro l'altro, i clienti passano lo stesso", async () => {
    conTypstLento("0");
    const { suo, finisci } = await chiLaOccupa();
    let ancora = true;
    const senzaFine = Array.from({ length: 3 }, async () => {
      while (ancora) await manda(SARA, salvata);
    });
    const clienti = [1, 2, 3, 4].map((n) => manda(cliente(n), salvata));
    await inAttesa(8);
    finisci();
    expect(await Promise.all(clienti)).toEqual(clienti.map(() => ({ esito: "salvata" })));
    ancora = false;
    await Promise.all([suo, ...senzaFine]);
  });

  test("una persona ne manda al massimo cinque insieme: il sesto si rifiuta senza leggerlo, anche per chi lavora in agenzia", async () => {
    conTypstLento("0");
    for (const chi of [cliente(1), SARA]) {
      const aperti = Array.from({ length: FILE_INSIEME }, () => corpo({ maiFinito: true }));
      const suoi = aperti.map((c) => manda(chi, salvata, c.flusso));
      await inAttesa(FILE_INSIEME);
      const sesto = corpo();
      expect(await manda(chi, salvata, sesto.flusso)).toEqual({ esito: "rifiutata", perche: "troppi-insieme" });
      expect(sesto.letti()).toBe(0);
      // Un'altra persona manda il suo.
      expect(await manda(cliente(2), salvata)).toEqual({ esito: "salvata" });
      for (const c of aperti) c.chiudi();
      expect(await Promise.all(suoi)).toEqual(suoi.map(() => ({ esito: "salvata" })));
      expect(await manda(chi, salvata)).toEqual({ esito: "salvata" });
    }
  });

  // Quattro persone con cinque file a goccia, un byte ogni tanto, tenevano tutti i posti dei clienti senza mai stare zitte (sessione 7m, voce 57).
  // [quanti byte ogni volta, ogni quanti secondi, quanto pesa, dopo quanti secondi si lascia]: null se arriva tutto.
  test.each([
    ["a goccia si lascia dopo il primo minuto", 1, 4, 1_000, 64],
    ["un file piccolo su una rete pessima passa: 300 KB in cinquanta secondi", 6_000, 1, 300_000, null],
    ["lento ma vero passa: 15 MB a 62 KB al secondo, quattro minuti", 248_000, 4, 15_000_000, null],
    ["lento apposta, anche con un file grande: 30 KB al secondo", 120_000, 4, 15_000_000, 152],
  ])("%s", async (_quale, pezzo, ogni, peso, dopo) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const inizio = performance.now();
    let mandati = 0;
    // Il tempo passa mentre si aspetta un pezzo.
    const flusso = new ReadableStream<Uint8Array>(
      {
        pull(strada) {
          vi.advanceTimersByTime(ogni * 1_000);
          mandati += pezzo;
          strada.enqueue(new Uint8Array(pezzo));
          if (mandati >= peso) strada.close();
        },
      },
      { highWaterMark: 0 },
    );
    const esito = await scrivi(flusso, path.join(cartella, "goccia.pdf")).then((scritto) => scritto.peso, () => null);
    expect(esito).toBe(dopo === null ? mandati : null);
    // Un pezzo o due possono essere già in viaggio.
    if (dopo !== null) expect(Math.abs((performance.now() - inizio) / 1_000 - dopo)).toBeLessThanOrEqual(3 * ogni);
  });

  test("tutti i clienti insieme ne tengono sul disco al massimo venti: il ventunesimo si rifiuta senza leggerlo, e Sara carica lo stesso", async () => {
    conTypstLento("0");
    const aperti = Array.from({ length: FILE_DEI_CLIENTI }, () => corpo({ maiFinito: true }));
    const loro = aperti.map((c, n) => manda(cliente(Math.floor(n / FILE_INSIEME) + 1), salvata, c.flusso));
    await inAttesa(FILE_DEI_CLIENTI);
    const [altro, sara] = [corpo(), corpo()];
    expect(await manda(cliente(99), salvata, altro.flusso)).toEqual(CODA);
    expect(altro.letti()).toBe(0);
    expect(await manda(SARA, salvata, sara.flusso)).toEqual({ esito: "salvata" });
    for (const c of aperti) c.chiudi();
    await Promise.all(loro);
    expect(inSospeso()).toEqual([]);
    expect(await manda(cliente(99), salvata)).toEqual({ esito: "salvata" });
    // E i file di Sara non tolgono posto ai clienti.
    const suoi = Array.from({ length: FILE_INSIEME }, () => corpo({ maiFinito: true }));
    const diSara = suoi.map((c) => manda(SARA, salvata, c.flusso));
    const ancora = Array.from({ length: FILE_DEI_CLIENTI - 1 }, () => corpo({ maiFinito: true }));
    const deiClienti = ancora.map((c, n) => manda(cliente(Math.floor(n / FILE_INSIEME) + 1), salvata, c.flusso));
    await inAttesa(FILE_INSIEME + FILE_DEI_CLIENTI - 1);
    expect(await manda(cliente(99), salvata)).toEqual({ esito: "salvata" });
    for (const c of [...suoi, ...ancora]) c.chiudi();
    await Promise.all([...diSara, ...deiClienti]);
  });

  // Chi ha mandato delle foto non ha nessun PDF da scaricare di nuovo: per lui resta «riprova».
  test("se ci mette troppo ad aprirsi il PDF fatto con le foto, non si dà la colpa a un PDF della banca", async () => {
    conTypstLento("4.7");
    const contenuto = Buffer.from(unPdf());
    const daFoto = async (_: string, file: string) => { await writeFile(file, contenuto); return { peso: contenuto.length, impronta: "di prova" }; };
    await expect(conIlPdf({ chi: SARA, corpo: null, dichiarati: 0, daFoto }, salvata)).rejects.toMatchObject({ code: "TYPST_TEMPO" });
    expect(await manda(SARA, salvata)).toEqual({ esito: "rifiutata", perche: "ci-mette-troppo" });
  });

  test("il PDF fatto con le foto passa dagli stessi controlli di uno che arriva: il peso, e che sia un PDF", async () => {
    conTypstLento("0");
    const fatto = (contenuto: Buffer) =>
      conIlPdf({ chi: SARA, corpo: null, dichiarati: 0, daFoto: async (_, file) => { await writeFile(file, contenuto); return { peso: contenuto.length, impronta: "di prova" }; } }, salvata);
    const buono = Buffer.from(unPdf());
    expect(await fatto(buono)).toEqual({ esito: "salvata" });
    expect(await fatto(Buffer.concat([buono.subarray(0, 9), Buffer.alloc(21 * 1024 * 1024, " "), buono.subarray(9)]))).toEqual({ esito: "rifiutata", perche: "troppo-grande" });
    expect(await fatto(Buffer.from("non un PDF"))).toMatchObject({ esito: "rifiutata" });
  });

  test("le due frasi, per chi abita e per chi lavora in agenzia", () => {
    for (const frase of [rifiutoPerChiAbita, rifiutoInParole]) {
      expect(frase("troppa-coda")).toBe("In questo momento arrivano molti file, e questo non è stato salvato. Sceglilo di nuovo tra qualche minuto.");
      expect(frase("troppi-insieme")).toBe("Stai già mandando altri file. Aspetta che finiscano, poi scegli di nuovo questo.");
      expect(frase("ci-mette-troppo")).toBe("Questo PDF ci mette troppo ad aprirsi. Scaricalo di nuovo dal sito della banca.");
    }
  });
});
