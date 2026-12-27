import { spawn } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { conMisure, conPezzo, doveComincia, soloGrana, unaFoto } from "../prova/foto-finte";
import { unPdf } from "../prova/pdf-finti";
import { DELLE_FOTO, FOTO_DI_UN_DOCUMENTO, INIZIO_DELLA_FOTO, PUNTI_DELLA_FOTO, rifiutoDaVedere } from "../src/lavoro/foto";
import { INSIEME, lancia, type Finito } from "../src/programmi.server";
import { componi } from "../src/typst.server";

// Una foto che arriva da fuori (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»): che cosa si rifiuta PRIMA di aprirla, il
// programma a parte che la riscrive, e la fila in cui il banco passa davanti. Dalle strade vere, con il database: tests/foto-del-foglio.test.ts.
// Solo foto inventate, fatte qui.

let cartella: string;
const VERI = { CONNETTO_TYPST: process.env.CONNETTO_TYPST };
beforeAll(() => {
  cartella = mkdtempSync(path.join(tmpdir(), "eecard3-foto-"));
});
afterEach(() => {
  if (VERI.CONNETTO_TYPST === undefined) delete process.env.CONNETTO_TYPST;
  else process.env.CONNETTO_TYPST = VERI.CONNETTO_TYPST;
});
afterAll(() => {
  rmSync(cartella, { recursive: true, force: true });
});
const vista = (foto: Uint8Array) => rifiutoDaVedere(foto.subarray(0, INIZIO_DELLA_FOTO));

describe("dall'inizio del file, prima di aprirla", () => {
  test("la foto di un foglio, anche girata, in bianco e nero o con ciò che aggiunge un telefono; 4 milioni di punti compresi", async () => {
    expect(vista(await unaFoto())).toBeNull();
    expect(vista(await unaFoto({ girata: true, segreti: true }))).toBeNull();
    expect(vista(await sharp(await unaFoto({ larga: 300, alta: 400 })).grayscale().jpeg().toBuffer())).toBeNull();
    expect(PUNTI_DELLA_FOTO).toBe(2000 * 2000);
    expect(vista(await unaFoto({ larga: 2000, alta: 2000 }))).toBeNull();
    expect(vista(await unaFoto({ larga: 2000, alta: 2001 }))).toBe("non-si-prepara");
  });

  test("dal contenuto e non dal nome: un PDF, un PNG, un WebP, una pagina o un HEIC chiamati «.jpg» non sono foto", async () => {
    const png = await sharp({ create: { width: 40, height: 40, channels: 3, background: "red" } }).png().toBuffer();
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic\0\0\0\0mif1heic"), Buffer.alloc(500)]);
    for (const file of [unPdf(), png, await sharp(png).webp().toBuffer(), heic, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), Buffer.alloc(0), Buffer.from([0xff, 0xd8])]) expect(vista(file)).toBe("non-foto");
    // Due cose insieme: comincia come un PDF, e dopo c'è una foto.
    expect(vista(Buffer.concat([Buffer.from("%PDF-1.4\n"), await unaFoto({ larga: 200, alta: 300 })]))).toBe("non-foto");
  });

  test("le foto troppo grandi da aprire, anche se pesano poco: 256 milioni di punti in un file piccolo, 48 milioni progressiva", async () => {
    const enorme = await sharp({ create: { width: 16_000, height: 16_000, channels: 3, background: "#eee" } }).jpeg({ quality: 40 }).toBuffer();
    expect(enorme.length).toBeLessThan(2_500_000);
    expect(vista(enorme)).toBe("non-si-prepara");
    expect(vista(await sharp({ create: { width: 6000, height: 8000, channels: 3, background: "#eee" } }).jpeg({ progressive: true }).toBuffer())).toBe("non-si-prepara");
  }, 30_000);

  test("i JPEG che un browser non fa: progressivi, a quattro colori, in più passate, a 12 bit", async () => {
    expect(vista(await unaFoto({ larga: 200, alta: 300, come: { progressive: true } }))).toBe("non-si-prepara");
    expect(vista(await sharp({ create: { width: 200, height: 200, channels: 3, background: "red" } }).toColourspace("cmyk").jpeg().toBuffer())).toBe("non-si-prepara");
    const buona = await unaFoto({ larga: 200, alta: 300 });
    const [misure, passata] = [doveComincia(buona, 0xc0), doveComincia(buona, 0xda)];
    const con = (dove: number, byte: number) => Buffer.from(buona).fill(byte, dove, dove + 1);
    // Senza perdita, aritmetica, e tutte le altre famiglie: il tipo è nel secondo byte.
    for (const tipo of [0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb, 0xcc, 0xcd, 0xce, 0xcf]) expect(vista(con(misure + 1, tipo)), tipo.toString(16)).toBe("non-si-prepara");
    expect(vista(con(misure + 4, 12))).toBe("non-si-prepara");
    // La prima passata porta un colore solo: gli altri verrebbero dopo, e per aspettarli chi apre tiene tutto in memoria.
    expect(vista(con(passata + 4, 1))).toBe("non-si-prepara");
  });

  test("le misure false: due nello stesso file, dopo la foto, nulle, o nascoste oltre ciò che si legge", async () => {
    const buona = await unaFoto({ larga: 200, alta: 300 });
    const qui = doveComincia(buona, 0xc0);
    const pezzo = buona.subarray(qui, qui + 2 + buona.readUInt16BE(qui + 2));
    // Piccola, e subito dopo enorme: conterebbe l'ultima.
    expect(vista(Buffer.concat([buona.subarray(0, qui), pezzo, conMisure(buona, 16_000, 16_000).subarray(qui)]))).toBe("non-si-prepara");
    expect(vista(Buffer.concat([buona.subarray(0, qui), pezzo, buona.subarray(qui)]))).toBe("non-si-prepara");
    // O la seconda è di un'altra famiglia: chi salta ciò che non conosce guarderebbe solo la prima.
    const progressiva = conMisure(buona, 16_000, 16_000).subarray(qui, qui + pezzo.length).fill(0xc2, 1, 2);
    expect(vista(Buffer.concat([buona.subarray(0, qui), pezzo, progressiva, buona.subarray(qui + pezzo.length)]))).toBe("non-si-prepara");
    // O sta dentro un pezzo che non comincia come gli altri: noi lo salteremmo, chi apre la foto lo legge.
    const nascosto = Buffer.concat([Buffer.from([0, 0xfe, 0, 2 + pezzo.length]), conMisure(buona, 16_000, 16_000).subarray(qui, qui + pezzo.length)]);
    expect(vista(Buffer.concat([buona.subarray(0, 2), nascosto, buona.subarray(2)]))).toBe("non-foto");
    expect(vista(Buffer.concat([buona.subarray(0, qui), nascosto, buona.subarray(qui)]))).toBe("non-si-prepara");
    // Un pezzo delle misure troppo corto, in fondo a ciò che si legge.
    expect(vista(Buffer.concat([buona.subarray(0, qui), Buffer.from([0xff, 0xc0, 0, 3, 8])]))).toBe("non-si-prepara");
    expect(vista(conMisure(buona, 0, 300))).toBe("non-si-prepara");
    // Zero in altezza vuol dire «lo dico dopo».
    expect(vista(conMisure(buona, 200, 0))).toBe("non-si-prepara");
    // Senza misure, e con le misure più in là di quanto si legge.
    expect(vista(Buffer.concat([buona.subarray(0, qui), buona.subarray(qui + pezzo.length)]))).toBe("non-si-prepara");
    let lontana = buona;
    for (let n = 0; n < 5; n += 1) lontana = conPezzo(lontana, 0xfe, Buffer.alloc(65_000));
    expect(vista(lontana)).toBe("non-si-prepara");
    // Tagliata prima della foto, e con la lunghezza di un pezzo che non torna.
    expect(vista(buona.subarray(0, qui + 6))).toBe("non-si-prepara");
    expect(vista(Buffer.concat([buona.subarray(0, 2), Buffer.from([0xff, 0xe0, 0, 1]), buona.subarray(2)]))).toBe("non-si-prepara");
  });

  test("la miniatura che i telefoni mettono prima della foto non conta: né per farla passare, né per fermarla", async () => {
    const [piccola, buona] = [await unaFoto({ larga: 160, alta: 226 }), await unaFoto({ larga: 800, alta: 1000 })];
    expect(vista(conPezzo(buona, 0xe1, piccola))).toBeNull();
    expect(vista(conPezzo(conMisure(buona, 16_000, 16_000), 0xe1, piccola))).toBe("non-si-prepara");
    expect(vista(conPezzo(buona, 0xe1, conMisure(piccola, 16_000, 16_000)))).toBeNull();
  });

  test("l'app non apre mai una foto da sola: la libreria che le apre sta solo nel programma a parte", () => {
    const chi = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((file) => /\.tsx?$/.test(file) && /["']sharp["']/.test(readFileSync(path.join("src", file), "utf8")));
    expect(chi).toEqual([]);
    expect(readFileSync("foto/riscrivi.js", "utf8")).toMatch(/"sharp"/);
  });

  test("le frasi dicono che cosa non va e che cosa fare, senza parole tecniche", () => {
    expect(DELLE_FOTO["troppe-foto"]).toBe("Al massimo 5 foto. Se il documento è più lungo, manda il PDF della banca.");
    expect(FOTO_DI_UN_DOCUMENTO).toBe(5);
    for (const frase of Object.values(DELLE_FOTO)) expect(frase).not.toMatch(/jpe?g|progressiv|punti|pixel|formato|errore/i);
  });
});

// Il programma vero, da solo: come lo fa partire l'app, ma guardando come esce.
const riscrivi = (arrivata: string, scritta: string, { chiudi = false } = {}) =>
  new Promise<number | null>((uscito) => {
    const programma = spawn(process.execPath, ["foto/riscrivi.js", arrivata, scritta], { env: {}, stdio: ["pipe", "ignore", "ignore"] });
    if (chiudi) programma.stdin.end();
    programma.once("close", (codice) => {
      uscito(codice);
    });
  });
describe("il programma che la riscrive", () => {
  const inUnFile = (nome: string, contenuto: Uint8Array) => {
    const file = path.join(cartella, nome);
    writeFileSync(file, contenuto);
    return file;
  };
  // Anche se il controllo dell'app sbagliasse, qui non si apre niente di diverso da un JPEG intero e piccolo.
  test("apre solo un JPEG, qualunque nome abbia il file, e solo se è intero e non è troppo grande", async () => {
    const buona = await unaFoto({ larga: 600, alta: 800 });
    const scritta = path.join(cartella, "scritta.jpg");
    const png = await sharp(buona).png().toBuffer();
    for (const [nome, contenuto] of [
      ["png.jpg", png],
      ["webp.jpg", await sharp(buona).webp().toBuffer()],
      ["tiff.jpg", await sharp(buona).tiff().toBuffer()],
      ["disegno.jpg", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'><rect width='10' height='10'/></svg>")],
      ["pdf.jpg", unPdf()],
      ["a-meta.jpg", buona.subarray(0, Math.floor(buona.length * 0.6))],
      ["bugiarda.jpg", conMisure(buona, 1900, 1900)],
      ["grande.jpg", await unaFoto({ larga: 2000, alta: 2001 })],
      ["quattro-colori.jpg", await sharp(buona).toColourspace("cmyk").jpeg().toBuffer()],
    ] as const) {
      expect(await riscrivi(inUnFile(nome, contenuto), scritta), nome).toBe(3);
      expect(existsSync(scritta) && (await sharp(scritta).metadata().catch(() => null)), nome).toBeFalsy();
    }
    expect(await riscrivi(inUnFile("buona.jpg", buona), scritta)).toBe(0);
    expect(await sharp(scritta).metadata()).toMatchObject({ format: "jpeg", width: 600, height: 800 });
    expect(statSync(scritta).mode & 0o777).toBe(0o600);
    // Stretta e lunga, dentro i 4 milioni di punti: il lato lungo scende a 2000.
    expect(await riscrivi(inUnFile("lunga.jpg", await unaFoto({ larga: 1000, alta: 4000 })), scritta)).toBe(0);
    expect(await sharp(scritta).metadata()).toMatchObject({ width: 500, height: 2000 });
  }, 60_000);

  // Quanto basta perché cinque pagine si possano sempre unire (typst.server.ts): l'unione le tiene aperte tutte insieme.
  test("una foto normale di telefono non cambia misura; una quadrata scende a 3 milioni di punti; nessuna pesa più di 800 KB", async () => {
    const scritta = path.join(cartella, "pagina.jpg");
    for (const [nome, foto, larga, alta] of [
      ["telefono", await unaFoto({ larga: 1500, alta: 2000, rumore: 80 }), 1500, 2000],
      ["sdraiata", await unaFoto({ larga: 2000, alta: 1500 }), 2000, 1500],
      ["quadrata", await unaFoto({ larga: 2000, alta: 2000 }), 1732, 1732],
      ["pesante", await soloGrana(), 1732, 1732],
      ["pesante e già rovinata", await soloGrana({ larga: 1500, come: { quality: 26 } }), 1500, 2000],
      ["pesante, bianca e nera", await soloGrana({ grigia: true }), 1732, 1732],
      ["pesante e girata", await soloGrana({ larga: 2000, alta: 1500, girata: true }), 1500, 2000],
    ] as const) {
      expect(await riscrivi(inUnFile(`${nome}.jpg`, foto), scritta), nome).toBe(0);
      expect(await sharp(scritta).metadata(), nome).toMatchObject({ width: larga, height: alta });
      expect(statSync(scritta).size, nome).toBeLessThanOrEqual(800_000);
    }
  }, 60_000);

  test("se è il disco a mancare non dice che la foto non si apre", async () => {
    expect(await riscrivi(inUnFile("intera.jpg", await unaFoto({ larga: 300, alta: 400 })), path.join(cartella, "non-esiste", "scritta.jpg"))).toBe(1);
  });

  test("se l'app si spegne, si spegne anche lui", async () => {
    expect(await riscrivi(inUnFile("sola.jpg", await unaFoto({ larga: 2000, alta: 2000 })), path.join(cartella, "sola-scritta.jpg"), { chiudi: true })).toBe(4);
  });
});

describe("la fila sola, con il banco davanti", () => {
  const conProgramma = (nome: string, comandi: string) => {
    const file = path.join(cartella, nome);
    writeFileSync(file, `#!/bin/sh\n${comandi}\n`);
    chmodSync(file, 0o755);
    return file;
  };
  const daFuori = (comando: string, tempoMassimoMs?: number) => lancia({ comando, argomenti: [], sorgente: null, posto: "foto", tempoMassimoMs });
  const ricevuta = (tempoMassimoMs?: number) => componi({ modello: "ricevuta.typ", dati: {}, ...(tempoMassimoMs !== undefined && { tempoMassimoMs }) }).then(() => "riuscita", (e: unknown) => (e as { code?: string }).code ?? String(e));

  test("una foto lavora da sola; le ricevute chieste intanto passano davanti alle altre foto", async () => {
    const ordine = path.join(cartella, "ordine");
    const [foto, typst] = [conProgramma("foto", `echo foto >> "${ordine}"; /bin/sleep 0.15; echo fine >> "${ordine}"`), conProgramma("typst", `echo ricevuta >> "${ordine}"; /bin/sleep 0.05; printf '%%PDF-'`)];
    process.env.CONNETTO_TYPST = typst;
    const tutti = [daFuori(foto), daFuori(foto), daFuori(foto), ricevuta(), ricevuta(), ricevuta()];
    await Promise.all(tutti);
    expect(readFileSync(ordine, "utf8").trim().split("\n")).toEqual(["foto", "fine", "ricevuta", "ricevuta", "ricevuta", "foto", "fine", "foto", "fine"]);
  });

  test("il tempo di una foto comincia quando tocca a lei: chi aspetta non lo perde; quello di una ricevuta conta anche la coda", async () => {
    const lenta = conProgramma("lenta", "/bin/sleep 0.3");
    process.env.CONNETTO_TYPST = conProgramma("svelto", "printf '%%PDF-'");
    const [prima, seconda, terza, in_fretta] = await Promise.all([daFuori(lenta, 600), daFuori(lenta, 600), daFuori(lenta, 600), ricevuta(100)]);
    expect([prima, seconda, terza].map((f) => f.esito)).toEqual(["uscito", "uscito", "uscito"]);
    expect(in_fretta).toBe("TYPST_TEMPO");
  });

  test("bloccato, uscito male, ucciso o mai partito: chi aspetta ha la sua risposta e la fila va avanti", async () => {
    process.env.CONNETTO_TYPST = conProgramma("svelto", "printf '%%PDF-'");
    const casi: [string, Finito][] = [
      [conProgramma("fermo", "exec /bin/sleep 30"), { esito: "tempo" }],
      [conProgramma("male", "exit 7"), { esito: "uscito", codice: 7, scritto: Buffer.alloc(0) }],
      // Come fa il sistema quando la memoria finisce.
      [conProgramma("ucciso", "kill -9 $$"), { esito: "uscito", codice: null, scritto: Buffer.alloc(0) }],
      [path.join(cartella, "non-esiste"), { esito: "non-partito" }],
      // Scrive senza fine: si ferma, e l'app non lo tiene in memoria.
      [conProgramma("chiacchierone", "exec /usr/bin/yes"), { esito: "uscito", codice: null, scritto: expect.any(Buffer) as Buffer }],
    ];
    const inizio = performance.now();
    const tutti = await Promise.all(casi.flatMap(([programma]) => [daFuori(programma, 400), ricevuta()]));
    expect(tutti.filter((_, n) => n % 2 === 0)).toEqual(casi.map(([, atteso]) => atteso));
    expect(tutti.filter((_, n) => n % 2 === 1)).toEqual(casi.map(() => "riuscita"));
    expect(performance.now() - inizio).toBeLessThan(5000);
    expect(await ricevuta()).toBe("riuscita");
    expect((await daFuori(conProgramma("bene", "exit 0"))).esito).toBe("uscito");
  }, 15_000);

  // Con troppi collegamenti aperti il sistema non dà più file: il programma non parte, e l'app deve restare accesa.
  test("se all'app non restano file da aprire, risponde che non è partito e non si spegne", async () => {
    const prova = `
      import { openSync } from "node:fs";
      const { lancia } = await import(${JSON.stringify(path.resolve("src/programmi.server.ts"))});
      const uno = () => lancia({ comando: "/bin/true", argomenti: [], sorgente: null, posto: "foto" });
      const prima = (await uno()).esito;
      const aperti = [];
      try { for (;;) aperti.push(openSync("/dev/null", "r")); } catch {}
      const senza = (await uno()).esito;
      await new Promise((fatto) => setTimeout(fatto, 50));
      const { closeSync } = await import("node:fs");
      aperti.forEach((n) => closeSync(n));
      process.stdout.write([prima, senza, (await uno()).esito].join(" "));`;
    const detto = await new Promise<string>((finito) => {
      const app = spawn("/bin/sh", ["-c", 'ulimit -n 100; exec "$0" --no-warnings --input-type=module -e "$1"', process.execPath, prova], { stdio: ["ignore", "pipe", "ignore"] });
      let scritto = "";
      app.stdout.on("data", (pezzo: Buffer) => (scritto += pezzo.toString()));
      app.once("close", (codice) => {
        finito(`${scritto} ${String(codice)}`);
      });
    });
    expect(detto).toBe("uscito non-partito uscito 0");
  });

  test("non riceve niente dell'ambiente dell'app, se non ciò che gli si dà", async () => {
    expect(process.env.BETTER_AUTH_SECRET).toBeTruthy();
    const finito = await lancia({ comando: "/usr/bin/env", argomenti: [], ambiente: { UNA: "sola" }, sorgente: null, posto: "foto" });
    expect(finito.esito === "uscito" && finito.scritto.toString()).toBe("UNA=sola\n");
    expect(INSIEME).toBe(2);
  });
});
