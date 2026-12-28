import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { connect, type Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

// server.js da solo (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»): che cosa fa di un file quando l'app ha già detto di no.
// L'app qui è finta e dice di no senza leggere; con quella vera lo guardano le prove nel browser. Il minuto dura un secondo e mezzo.
const MB = 1024 * 1024;
const PORTA = 20_000 + (process.pid % 10_000);
const cartella = mkdtempSync(path.join(tmpdir(), "connetto-server-"));
writeFileSync(
  path.join(cartella, "index.mjs"),
  `export const assetsBuildDirectory = ${JSON.stringify(path.join(cartella, "client"))}, publicPath = "/", basename = "/", ssr = true, isSpaMode = false, prerender = [], future = {}, routeDiscovery = { mode: "initial" };
export const assets = { version: "1", url: "/x.js", entry: { module: "/x.js", imports: [] }, routes: {} };
export const entry = { module: { default: () => new Response("pagina") } };
export const routes = { no: { id: "no", path: "casa/:casa/contabile/foto", module: { action: () => new Response("Una frase.", { status: 422 }) } } };\n`,
);
const MOTORE = "leggi le foto;\n".repeat(20_000);
mkdirSync(path.join(cartella, "client/assets/strumenti"), { recursive: true });
writeFileSync(path.join(cartella, "client/assets/strumenti/motore.js"), MOTORE);
const MINUTO_CORTO = `data:text/javascript,const vero = globalThis.setTimeout; globalThis.setTimeout = (fa, ms, ...a) => vero(fa, ms === 60000 ? 1500 : ms, ...a);`;
let app: ChildProcess;
let avvisi = "";
beforeAll(async () => {
  app = spawn(process.execPath, ["--import", MINUTO_CORTO, "server.js", path.join(cartella, "index.mjs")], { env: { PATH: process.env.PATH, HOST: "127.0.0.1", PORT: String(PORTA) }, stdio: ["ignore", "pipe", "pipe"] });
  app.stderr?.on("data", (pezzo: Buffer) => (avvisi += pezzo.toString()));
  await new Promise((pronta) => app.stdout?.once("data", pronta));
});
afterAll(() => {
  app.kill();
  rmSync(cartella, { recursive: true });
});

const aspetta = (ms: number) => new Promise((dopo) => setTimeout(dopo, ms));
// Un collegamento aperto a mano: un browser non dice quanti byte sono usciti, né quando glielo chiudono.
async function collegamento() {
  const strada: Socket = connect(PORTA, "127.0.0.1");
  let letto = "";
  strada.on("data", (pezzo: Buffer) => (letto += pezzo.toString())).on("error", () => undefined);
  await new Promise((pronto) => strada.once("connect", pronto));
  const manda = async (pezzo: Uint8Array | string) => {
    if (strada.destroyed || strada.write(pezzo)) return;
    await new Promise<void>((dopo) => { strada.once("drain", dopo).once("close", () => { dopo(); }); });
  };
  const comincia = (peso: number) => manda(`POST /casa/una/contabile/foto HTTP/1.1\r\nHost: connetto\r\nContent-Length: ${String(peso)}\r\n\r\n`);
  return { strada, manda, comincia, risposte: () => letto.split("HTTP/1.1 422").length - 1, letto: () => letto };
}

// Il perché è in server.js: in brotli diciassette scaricamenti insieme spegnevano l'app (prova/memoria.ts).
test("un file si comprime solo in gzip, qualunque cosa sappia leggere il browser", async () => {
  const chiedi = (sa?: string) =>
    new Promise<{ come?: string; varia?: string; corpo: Buffer }>((si, no) => {
      get({ host: "127.0.0.1", port: PORTA, path: "/assets/strumenti/motore.js", headers: sa === undefined ? {} : { "accept-encoding": sa } }, (r) => {
        const pezzi: Buffer[] = [];
        r.on("data", (pezzo: Buffer) => pezzi.push(pezzo)).on("end", () => {
          si({ come: r.headers["content-encoding"], varia: r.headers.vary, corpo: Buffer.concat(pezzi) });
        });
      }).on("error", no);
    });
  for (const sa of ["gzip, deflate, br", "gzip, deflate, br, zstd", "br;q=1.0, gzip;q=0.5", "*"]) {
    const { come, varia, corpo } = await chiedi(sa);
    expect([sa, come, varia]).toEqual([sa, "gzip", "Accept-Encoding"]);
    expect(corpo.length).toBeLessThan(MOTORE.length / 10);
    expect(gunzipSync(corpo).toString()).toBe(MOTORE);
  }
  // Chi non sa leggere il gzip lo riceve com'è.
  for (const sa of ["br", "deflate", "identity", "gzip;q=0", undefined]) {
    const { come, corpo } = await chiedi(sa);
    expect([sa, come, corpo.toString() === MOTORE]).toEqual([sa, undefined, true]);
  }
});

// L'ultima di queste spegne l'app: resta in fondo.
describe("un file, dopo un «no»", () => {
  test("poco sopra i 20 MB si legge fino in fondo: chi l'ha mandato riceve la frase, e il collegamento serve ancora, anche dopo", async () => {
    const { strada, manda, comincia, risposte, letto } = await collegamento();
    await comincia(22 * MB);
    for (let n = 0; n < 22; n += 1) await manda(new Uint8Array(MB));
    await aspetta(300);
    expect([strada.destroyed, risposte()]).toEqual([false, 1]);
    expect(letto()).toContain("Una frase.");
    // Il tempo massimo di quello di prima non chiude quello dopo.
    await comincia(5);
    await manda("cinque".slice(0, 5));
    await aspetta(1800);
    await comincia(0);
    await aspetta(200);
    expect([strada.destroyed, risposte()]).toEqual([false, 3]);
    strada.destroy();
  });

  test("oltre, non si legge più: il collegamento si chiude", async () => {
    const { strada, manda, comincia, risposte } = await collegamento();
    await comincia(400 * MB);
    let mandati = 0;
    for (; mandati < 400 && !strada.destroyed; mandati += 1) await manda(new Uint8Array(MB));
    expect([strada.destroyed, risposte()]).toEqual([true, 1]);
    // Venticinque letti, e quelli che erano già per strada.
    expect(mandati).toBeLessThan(60);
  });

  test("a goccia, si aspetta al massimo un minuto", async () => {
    const { strada, manda, comincia, risposte } = await collegamento();
    await comincia(20 * MB);
    const inizio = performance.now();
    while (!strada.destroyed && performance.now() - inizio < 4000) {
      await manda("goccia");
      await aspetta(20);
    }
    expect([strada.destroyed, risposte()]).toEqual([true, 1]);
    expect(performance.now() - inizio).toBeGreaterThan(1000);
  });

  // Chi ne manda tanti uno dietro l'altro usa sempre lo stesso collegamento: quello che si ascolta per uno si toglie quando è finito.
  test("tanti sullo stesso collegamento non lasciano niente indietro", async () => {
    const { strada, manda, comincia, risposte } = await collegamento();
    for (let n = 1; n <= 15; n += 1) {
      await comincia(5);
      await expect.poll(risposte, { interval: 5 }).toBe(n);
      await manda("dieci");
    }
    await aspetta(100);
    expect([strada.destroyed, avvisi]).toEqual([false, ""]);
    strada.destroy();
  });

  // Uno arrivato intero non lascia niente da aspettare: l'app che si spegne, a un aggiornamento, non resta accesa un minuto per lui.
  test("chi ha finito non tiene accesa l'app", async () => {
    const { strada, manda, comincia, risposte } = await collegamento();
    await comincia(0);
    await aspetta(200);
    // E uno che finisce di arrivare dopo il «no».
    await comincia(MB);
    await aspetta(200);
    await manda(new Uint8Array(MB));
    await aspetta(200);
    expect(risposte()).toBe(2);
    // E uno che cade a metà, quando la risposta è già partita: Node lo dice solo al collegamento, non più alla richiesta. Tenerli tutti in memoria
    // per un minuto spegneva l'app, anche da chi non è entrato.
    await comincia(20 * MB);
    await manda(new Uint8Array(MB));
    await aspetta(200);
    expect(risposte()).toBe(3);
    strada.destroy();
    const inizio = performance.now();
    app.kill();
    await new Promise((spenta) => app.once("exit", spenta));
    expect(performance.now() - inizio).toBeLessThan(800);
  });
});
