// Riscrive una foto arrivata da fuori, e si chiude (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»). È un programma a parte: una
// foto non si apre mai dentro l'app. Lo fa partire src/lavoro/foto.server.ts, che prima ha già letto le misure dall'inizio del file.
//   node foto/riscrivi.js <la foto arrivata> <dove scriverla>
// Esce con 0 se l'ha scritta, 3 se la foto non si apre, 4 se intanto l'app si è spenta.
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

const [, , arrivata, scritta] = process.argv;
try {
  // «warning»: una foto rovinata o a metà si rifiuta, non si mostra a pezzi. I punti sono quelli di PUNTI_DELLA_FOTO (src/lavoro/foto.ts).
  // Dritta, e senza ciò che la foto porta con sé (luogo, ora, telefono, miniatura): sharp lo toglie se non gli si chiede di tenerlo.
  await sharp(arrivata, { failOn: "warning", limitInputPixels: 4_000_000, limitInputChannels: 3, sequentialRead: true, autoOrient: true })
    .resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toFile(scritta);
} catch {
  process.exit(3);
}
process.exit(0);
