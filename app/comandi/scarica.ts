import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

// Un programma da scaricare, usato solo se la sua impronta SHA-256 è quella scritta nel repository (Typst in typst.ts,
// veraPDF in prova/controlla-pdf.ts). Se qualcosa non va ci si ferma, e non resta niente.
export const impronta = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
export const haLImpronta = (file: string, attesa: string) => existsSync(file) && impronta(file) === attesa;

export function scarica({ nome, indirizzo, archivio, dove }: { nome: string; indirizzo: string; archivio: string; dove: string }) {
  const fermati = (testo: string): never => {
    console.error(`✗ ${nome}: ${testo}`);
    process.exit(1);
  };
  const esegui = (comando: string, ...argomenti: string[]) => {
    const { status, stderr, error } = spawnSync(comando, argomenti, { encoding: "utf8", stdio: ["ignore", "ignore", "pipe"] });
    if (status !== 0) fermati(`«${comando}» non è riuscito. Indirizzo: ${indirizzo}\n${error?.message ?? stderr}`);
  };
  mkdirSync(dove, { recursive: true });
  const cartella = mkdtempSync(path.join(dove, "scarico-"));
  process.on("exit", () => {
    rmSync(cartella, { recursive: true, force: true });
  });
  const file = path.join(cartella, "archivio");
  esegui("curl", "--fail", "--silent", "--show-error", "--location", "--proto", "=https", "--proto-redir", "=https", "--retry", "3", "--max-time", "120", "--output", file, indirizzo);
  if (impronta(file) !== archivio) fermati("l'archivio scaricato non ha l'impronta giusta: non lo uso.");
  return { cartella, file, esegui, fermati };
}
