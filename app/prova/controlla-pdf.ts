// I PDF delle ricevute controllati da veraPDF, un programma diverso da quello che li fa (pezzo 5, sessione 5c; ARCHITECTURE.md,
// «Esiti della sessione 5c»): PDF/A-2a, che si conserva nel tempo, e PDF/UA-1, che si legge con lo screen reader.
//   npm run pdf
// Lo fanno i controlli di GitHub a ogni modifica; veraPDF serve solo qui, mai all'app. Vuole Java. Ogni ricevuta di prova,
// foglio e PDF, deve passare; quelle sbagliate apposta devono essere bocciate, altrimenti il controllo non controlla.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { haLImpronta, scarica } from "../comandi/scarica.ts";
import { inParole } from "../src/lavoro/ricevuta.ts";
import { inParole as laConsegnaInParole } from "../src/lavoro/ricevuta-della-consegna.ts";
import { preparaIFile, ricevutaDelCanone, ricevutaDellaConsegna } from "../src/lavoro/ricevuta.server.ts";
import { COMUNI, TYPST } from "../src/typst.server.ts";
import { CONSEGNA_A_MARTA, CONSEGNE_DI_PROVA, RICEVUTA_DI_LUCA, RICEVUTE_DI_PROVA } from "./ricevute.ts";

// L'impronta SHA-256 dell'archivio ufficiale, che ha la firma GPG buona della chiave 13DD102B4DD69354D12DE5A83184863278B17FE7
// (controllata il 23/12/2026), e quella del programma che installa.
const VERSIONE = "1.30.4";
const ARCHIVIO = "04415ef3f149526a3048b9889723e81320ddf013bd891bcc7f0f297f3eadcc23";
const PROGRAMMA = "61f833f6766ca277784fe70b2048161b2ca65ee0de2f3ba092b822ba883c63ac";
const DOVE = path.resolve(`.verapdf/${VERSIONE}`);
const programma = path.join(DOVE, "veraPDF", "bin", `cli-${VERSIONE}.jar`);

if (!haLImpronta(programma, PROGRAMMA)) {
  const { cartella, file, esegui, fermati } = scarica({
    nome: "veraPDF",
    indirizzo: `https://software.verapdf.org/releases/1.30/verapdf-greenfield-${VERSIONE}-installer.zip`,
    archivio: ARCHIVIO,
    dove: DOVE,
  });
  esegui("unzip", "-q", file, "-d", cartella);
  // L'installatore ufficiale, senza domande: solo il programma da riga di comando.
  const pannelli = "com.izforge.izpack.panels";
  const risposte = path.join(cartella, "risposte.xml");
  writeFileSync(
    risposte,
    `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<AutomatedInstallation langpack="eng">
  <${pannelli}.htmlhello.HTMLHelloPanel id="welcome"/>
  <${pannelli}.target.TargetPanel id="install_dir"><installpath>${path.join(cartella, "veraPDF")}</installpath></${pannelli}.target.TargetPanel>
  <${pannelli}.packs.PacksPanel id="sdk_pack_select">
    <pack index="0" name="veraPDF GUI" selected="true"/>
    <pack index="1" name="veraPDF CLI" selected="true"/>
    <pack index="2" name="veraPDF Documentation" selected="false"/>
    <pack index="3" name="veraPDF Sample Plugins" selected="false"/>
  </${pannelli}.packs.PacksPanel>
  <${pannelli}.install.InstallPanel id="install"/>
  <${pannelli}.finish.FinishPanel id="finish"/>
</AutomatedInstallation>`,
  );
  esegui("java", "-jar", path.join(cartella, `verapdf-greenfield-${VERSIONE}`, `verapdf-izpack-installer-${VERSIONE}.jar`), risposte);
  if (!haLImpronta(path.join(cartella, "veraPDF", "bin", `cli-${VERSIONE}.jar`), PROGRAMMA)) fermati("il programma installato non ha l'impronta giusta: non lo uso.");
  rmSync(path.join(DOVE, "veraPDF"), { recursive: true, force: true });
  renameSync(path.join(cartella, "veraPDF"), path.join(DOVE, "veraPDF"));
}

const FORMATI = ["2a", "ua1"] as const;
type Formato = (typeof FORMATI)[number];
const cartella = mkdtempSync(path.join(tmpdir(), "connetto-pdf-"));
process.on("exit", () => {
  rmSync(cartella, { recursive: true, force: true });
});
const attesi = new Map<string, Record<Formato, "PASS" | "FAIL">>();
const daControllare = (nome: string, pdf: Buffer, atteso: Record<Formato, "PASS" | "FAIL">) => {
  writeFileSync(path.join(cartella, `${nome}.pdf`), pdf);
  attesi.set(nome, atteso);
};

const documenti = [
  ...Object.entries(RICEVUTE_DI_PROVA).map(([nome, dati]) => [nome, ricevutaDelCanone(dati)] as const),
  ...Object.entries(CONSEGNE_DI_PROVA).map(([nome, dati]) => [nome, ricevutaDellaConsegna(dati)] as const),
];
for (const [nome, documento] of documenti) {
  for (const { tipo, contenuto } of await preparaIFile(documento, new Date("2027-01-12T09:40:00Z"))) {
    daControllare(`${nome}-${tipo}`, contenuto, { "2a": "PASS", ua1: "PASS" });
  }
}

// Le ricevute sbagliate apposta, una per modello. Typst da solo si fermerebbe: qui non gli si chiede il formato che manca.
function sbagliata(nome: string, modello: string, parole: object, formati: string[], atteso: Record<Formato, "PASS" | "FAIL">) {
  const { stdout, status } = spawnSync(process.env.CONNETTO_TYPST ?? path.resolve(TYPST.programma), [...COMUNI, "--format", "pdf", ...formati, "--input", `dati=${JSON.stringify(parole)}`, "-", "-"], { input: modello });
  if (status !== 0) throw new Error(`La ricevuta «${nome}» non si è fatta`);
  daControllare(nome, stdout, atteso);
}
for (const [file, parole] of [["ricevuta", inParole(RICEVUTA_DI_LUCA, "foglio")], ["consegna", laConsegnaInParole(CONSEGNA_A_MARTA, "foglio")]] as const) {
  const modello = readFileSync(`ricevute/${file}.typ`, "utf8");
  const senzaTitolo = modello.replace(/^#set document\(title: .*, author/m, "#set document(author");
  if (senzaTitolo === modello) throw new Error(`Il titolo in ${file}.typ è cambiato: aggiorna la ricevuta sbagliata apposta`);
  sbagliata(`${file}-sbagliata-senza-formati`, modello, parole, [], { "2a": "FAIL", ua1: "FAIL" });
  // Si conserva bene, ma lo screen reader non sa come si chiama: i due controlli non sono lo stesso controllo.
  sbagliata(`${file}-sbagliata-senza-titolo`, senzaTitolo, parole, ["--pdf-standard", "a-2a"], { "2a": "PASS", ua1: "FAIL" });
}

let problemi = 0;
for (const formato of FORMATI) {
  const file = [...attesi.keys()].map((nome) => path.join(cartella, `${nome}.pdf`));
  const { stdout, error } = spawnSync("java", ["-jar", programma, "--format", "text", "--flavour", formato, ...file], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  if (error) throw error;
  for (const [nome, atteso] of attesi) {
    // Una riga per file: «PASS /cartella/nome.pdf 2a».
    const trovato = stdout.split("\n").find((riga) => riga.endsWith(`/${nome}.pdf ${formato}`))?.split(" ")[0] ?? "nessuna risposta";
    const bene = trovato === atteso[formato];
    if (!bene) problemi += 1;
    console.log(`${bene ? "✓" : "✗"} ${formato.padEnd(3)} ${nome}: ${trovato}${bene ? "" : `, atteso ${atteso[formato]}`}`);
  }
}
// Rosso, i PDF restano per guardarli.
if (problemi > 0) {
  const copia = path.resolve(".verapdf/da-guardare");
  rmSync(copia, { recursive: true, force: true });
  cpSync(cartella, copia, { recursive: true });
  console.error(`✗ ${String(problemi)} PDF non come attesi: sono in ${copia}`);
  process.exit(1);
}
console.log(`veraPDF ${VERSIONE}: ${String(attesi.size)} PDF, tutti come attesi`);
