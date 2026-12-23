// Mette Typst accanto all'app, controllando l'impronta (pezzo 5, sessione 5c; ARCHITECTURE.md, «Esiti della sessione 5c»).
// Lo stesso comando nella sessione cloud, sul computer (npm run ambiente), nei controlli di GitHub e su Scalingo
// (scalingo-postbuild, in package.json):
//   npm run typst
// Se c'è già ed è quello giusto non scarica niente. Con un'impronta diversa si ferma e non lascia niente.
import { spawnSync } from "node:child_process";
import { chmodSync, renameSync } from "node:fs";
import path from "node:path";
import { TYPST } from "../src/typst.server.ts";
import { haLImpronta, scarica } from "./scarica.ts";

// Le due impronte SHA-256: dell'archivio pubblicato (docs/ricerca/inizio-costruzione-piattaforma.md) e del programma che
// contiene. Cambiare versione vuol dire cambiarle tutte e tre, e rifare il controllo con veraPDF (npm run pdf).
const ARCHIVIO = "a6d077d0a95eed5a2eba715b2dae06be954f624ccbf85758a03f389ded33118c";
const PROGRAMMA = "29273eaa04f6d00edd0c2bec578f565fc9c65be856bfbffc894567c68ed0b237";
const NOME = "typst-x86_64-unknown-linux-musl";

// Su un altro sistema il programma lo mette chi lavora, e lo indica a tutti i comandi con la stessa variabile.
const altrove = process.env.CONNETTO_TYPST;
const programma = altrove ?? path.resolve(TYPST.programma);
if (altrove) {
  console.log(`Typst: quello di CONNETTO_TYPST, ${altrove}`);
} else if (haLImpronta(programma, PROGRAMMA)) {
  console.log(`Typst ${TYPST.versione}: c'è già, impronta giusta`);
} else {
  if (process.platform !== "linux" || process.arch !== "x64") {
    console.error(`✗ Typst: qui serve Linux a 64 bit (x64). Su un altro sistema installa Typst ${TYPST.versione} e scrivi dov'è in CONNETTO_TYPST.`);
    process.exit(1);
  }
  const { cartella, file, esegui, fermati } = scarica({
    nome: "Typst",
    indirizzo: `https://github.com/typst/typst/releases/download/v${TYPST.versione}/${NOME}.tar.xz`,
    archivio: ARCHIVIO,
    dove: path.dirname(programma),
  });
  esegui("tar", "-xJf", file, "-C", cartella, `${NOME}/typst`);
  const estratto = path.join(cartella, NOME, "typst");
  if (!haLImpronta(estratto, PROGRAMMA)) fermati("il programma nell'archivio non ha l'impronta giusta: non lo uso.");
  chmodSync(estratto, 0o755);
  renameSync(estratto, programma);
  console.log(`Typst ${TYPST.versione}: scaricato, impronta giusta`);
}
const { stdout, error } = spawnSync(programma, ["--version"], { encoding: "utf8" });
if (error || !stdout.startsWith(`typst ${TYPST.versione} `)) {
  console.error(`✗ Typst: il programma non parte, o non è la versione ${TYPST.versione}.`);
  process.exit(1);
}
