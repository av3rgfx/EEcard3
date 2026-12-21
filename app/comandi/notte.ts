// Il lavoro notturno (ARCHITECTURE.md, «Lavori a orario» ed «Esiti della sessione 4a»): lo lancia Scalingo con cron.json,
// dalla seconda accensione. Fa ciò che è dovuto fino a oggi e non è ancora fatto; rilanciarlo non crea doppioni.
//   npm run notte
//   npm run notte -- --prova [--oggi 2027-03-10]    sull'ambiente di prova del comando unico, come se fosse quel giorno
// «--oggi» vale solo con «--prova»: su un database vero aprirebbe mesi non ancora dovuti e cancellerebbe prima del tempo
// le righe delle misure. Esce con 1 se un compito è fallito.
import { parseArgs } from "node:util";
import { creaDatabase } from "../src/db.server.ts";
import { oggiARoma } from "../src/guardiano/guardiano.server.ts";
import { leggiData } from "../src/lavoro/importi.ts";
import { giroDellaNotte } from "../src/notte/notte.server.ts";
import { rigaDelCompito } from "../src/registro.server.ts";

const { values } = parseArgs({ options: { prova: { type: "boolean" }, oggi: { type: "string" } } });
const scritto = values.oggi === undefined ? null : leggiData(values.oggi);
if (scritto && (!values.prova || !("giorno" in scritto))) {
  console.error("Uso: npm run notte -- [--prova [--oggi AAAA-MM-GG]]. «--oggi» vale solo con «--prova».");
  process.exit(2);
}
if (values.prova) process.env.DATABASE_URL = "postgres://eecard:solo-prova@127.0.0.1:54317/eecard_prova";

const { db, chiudi } = creaDatabase(process.env.DATABASE_URL);
let uscita = 0;
try {
  const oggi = scritto && "giorno" in scritto ? scritto.giorno : oggiARoma();
  const inizio = performance.now();
  const giro = await giroDellaNotte(db, oggi);
  if (giro.esito === "gia-in-corso") {
    console.log("Un altro giro del lavoro notturno è in corso: questo non fa niente.");
  } else {
    console.log(`Lavoro notturno del ${oggi}, ${((performance.now() - inizio) / 1000).toFixed(1)} s`);
    for (const c of giro.compiti) {
      const parole = { fatto: `fatto, ${String(c.quante)}`, "niente-da-fare": "niente da fare", errore: "ERRORE (sopra, nel registro)" }[c.esito];
      console.log(`  ${c.compito}: ${parole}${c.lasciate > 0 ? `; ${String(c.lasciate)} in attesa di un dato` : ""}`);
      if (c.esito === "errore") uscita = 1;
    }
  }
} catch (e) {
  // Il giro non è partito o non è arrivato in fondo: nel registro mai l'errore intero (ARCHITECTURE.md, «Registri»).
  console.error(rigaDelCompito("il giro", e));
  uscita = 1;
} finally {
  await chiudi();
}
process.exit(uscita);
