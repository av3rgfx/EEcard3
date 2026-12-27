// Riscrive una foto arrivata da fuori, e si chiude (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»). È un programma a parte: una
// foto non si apre mai dentro l'app. Lo fa partire src/lavoro/foto.server.ts, che prima ha già letto le misure dall'inizio del file.
//   node foto/riscrivi.js <la foto arrivata> <dove scriverla>
// Esce con 0 se l'ha scritta, 3 se la foto non si apre, 4 se intanto l'app si è spenta.
import { writeFileSync } from "node:fs";
import sharp from "sharp";

// Leggibile solo a chi fa girare l'app.
process.umask(0o077);
// L'app tiene aperta questa strada e non ci scrive niente: se si chiude, l'app non c'è più e nessuno aspetta.
process.stdin.on("end", () => process.exit(4)).resume();

// Solo JPEG, qualunque nome abbia il file: ogni altro formato resta chiuso, anche se il controllo dell'app sbagliasse.
sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({ operation: ["VipsForeignLoadJpegFile"] });
// Una foto e un filo solo: niente da tenere in memoria per dopo.
sharp.cache(false);
sharp.concurrency(1);

// Com'è una pagina riscritta. Chi le unisce ne tiene aperte cinque insieme, ha un tetto di memoria (src/typst.server.ts) e con queste misure ci sta
// sempre: 1500 × 2000, la foto normale di un telefono, resta com'è, e una quadrata scende a 1732.
const LATO = 2000;
const PUNTI = 3_000_000;
const PESO = 800_000;

const [, , arrivata, scritta] = process.argv;
// «warning»: una foto rovinata o a metà si rifiuta, non si mostra a pezzi. I punti sono quelli di PUNTI_DELLA_FOTO (src/lavoro/foto.ts).
const apri = () => sharp(arrivata, { failOn: "warning", limitInputPixels: 4_000_000, limitInputChannels: 3, sequentialRead: true, autoOrient: true });
let pagina;
try {
  const { width, height } = await apri().metadata();
  const lato = Math.floor(Math.min(LATO, Math.sqrt((PUNTI * Math.max(width, height)) / Math.min(width, height))));
  // Dritta, e senza ciò che la foto porta con sé (luogo, ora, telefono, miniatura): sharp lo toglie se non gli si chiede di tenerlo.
  const con = (quality) => apri().resize({ width: lato, height: lato, fit: "inside", withoutEnlargement: true }).jpeg({ quality }).toBuffer();
  pagina = await con(82);
  // Un foglio pesa meno. Una foto tutta grana si rifà con meno qualità, finché ci sta: alla peggiore, punti bianchi o neri a caso, servono tutti e tre i giri in più.
  for (const quality of [50, 25, 10]) if (pagina.length > PESO) pagina = await con(quality);
} catch {
  process.exit(3);
}
// Fuori: se è il disco a mancare, non è colpa della foto, e si esce con 1.
writeFileSync(scritta, pagina);
process.exit(0);
