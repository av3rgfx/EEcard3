import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, test } from "vitest";

// Come parte l'app dove gira davvero (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»): Scalingo lancia la riga «web» di
// Procfile. Qui «node» è finto: dice che cosa riceve, e se ha preso il posto di chi l'ha lanciato.
const cartella = mkdtempSync(path.join(tmpdir(), "connetto-avvio-"));
writeFileSync(path.join(cartella, "node"), '#!/bin/sh\nprintf "%s\\n" "$$" "$MALLOC_ARENA_MAX $MALLOC_MMAP_THRESHOLD_ $MALLOC_TRIM_THRESHOLD_" "$DATABASE_URL" "$*"\n');
chmodSync(path.join(cartella, "node"), 0o755);
afterAll(() => {
  rmSync(cartella, { recursive: true });
});
const parte = (comando: string) =>
  new Promise<{ pid: number | undefined; righe: string[] }>((fatto, no) => {
    const programma = spawn("bash", ["-c", comando], { env: { PATH: `${cartella}:${process.env.PATH ?? ""}`, DATABASE_URL: "di-prova" }, stdio: ["ignore", "pipe", "inherit"] });
    let scritto = "";
    programma.stdout.on("data", (pezzo: Buffer) => (scritto += pezzo.toString()));
    programma.once("error", no).once("close", () => { fatto({ pid: programma.pid, righe: scritto.trim().split("\n") }); });
  });

describe("l'avvio dell'app", () => {
  const web = /^web: (.+)$/m.exec(readFileSync("Procfile", "utf8"))?.[1] ?? "";
  test("con le tre variabili che fanno restituire la memoria al sistema, e con quelle di Scalingo", async () => {
    const { righe } = await parte(web);
    expect(righe.slice(1)).toEqual(["2 65536 131072", "di-prova", "server.js ./build/server/index.js"]);
  });
  // «npm start» tiene acceso npm accanto all'app: 23 MB dei 256.
  test("resta acceso solo node, che riceve da sé il segnale di spegnersi", async () => {
    const { pid, righe } = await parte(web);
    expect(righe[0]).toBe(String(pid));
  });
  test("«npm start» fa partire la stessa cosa", async () => {
    const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: { start: string } };
    expect((await parte(scripts.start)).righe.slice(1)).toEqual((await parte(web)).righe.slice(1));
  });
});
