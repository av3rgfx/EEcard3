// I numeri delle misure del pilota (PRODUCT.md §13; ARCHITECTURE.md, «Misure del pilota»), solo per chi tiene in funzione
// Connetto: mai in una pagina, mai per operatore.
//   npm run misure                quanti proprietari hanno visto lo stato del canone, mese per mese
// Con --prova legge l'ambiente di prova del comando unico.
import { parseArgs } from "node:util";
import { creaDatabase } from "../src/db.server.ts";
import { numeriDeiMesi } from "../src/notte/misure.server.ts";
import { rigaDelCompito } from "../src/registro.server.ts";

const { values } = parseArgs({ options: { prova: { type: "boolean" } } });
if (values.prova) process.env.DATABASE_URL = "postgres://eecard:solo-prova@127.0.0.1:54317/eecard_prova";

const { db, chiudi } = creaDatabase(process.env.DATABASE_URL);
try {
  const numeri = await numeriDeiMesi(db);
  console.log("Proprietari che hanno visto lo stato del canone, su quelli con un canone nel mese:");
  if (numeri.length === 0) console.log("  nessun mese contato: il conteggio si fa dal giorno 10 del mese dopo.");
  for (const n of numeri) console.log(`  ${n.mese.slice(0, 7)}: ${String(n.hannoVisto)} su ${String(n.proprietari)}`);
} catch (e) {
  console.error(rigaDelCompito("i numeri delle misure", e));
  process.exitCode = 1;
} finally {
  await chiudi();
}
