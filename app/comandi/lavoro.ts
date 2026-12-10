// Comando di chi mantiene Connetto per gli account di lavoro (ARCHITECTURE.md, «Accesso», «Account di lavoro»):
//   npm run lavoro -- invito <email>            invito di 8 caratteri: un'ora, una volta sola, solo per quell'account
//   npm run lavoro -- passkey <email>           le passkey dell'account, numerate
//   npm run lavoro -- togli <email> <numero>    toglie quella passkey e chiude le sessioni aperte dell'account
// Con --prova lavora sull'ambiente di prova del comando unico (eecard_prova, valori inventati); senza, usa
// DATABASE_URL e BETTER_AUTH_SECRET di dove gira (dalla 1.6, Scalingo).
import { parseArgs } from "node:util";
import { AMBIENTE_DELLA_PROVA } from "../prova/ambiente-app.ts";
import { creaInvito } from "../src/accesso/inviti.server.ts";
import { passkeyDi, togliPasskey } from "../src/accesso/lavoro.server.ts";
import { quando } from "../src/accesso/testi.server.ts";
import { creaDatabase } from "../src/db.server.ts";
import { messaggiFinti } from "../src/messaggi.server.ts";

const USO = [
  "Uso:",
  "  npm run lavoro -- invito <email>",
  "  npm run lavoro -- passkey <email>",
  "  npm run lavoro -- togli <email> <numero>",
  "Aggiungi --prova per l'ambiente di prova del comando unico.",
].join("\n");

const { values, positionals } = parseArgs({ allowPositionals: true, options: { prova: { type: "boolean" } } });
const [azione, email, numero] = positionals;

// Con --prova sempre e solo il database di prova: mai il segreto e i messaggi finti della prova su un database vero.
if (values.prova) {
  Object.assign(process.env, AMBIENTE_DELLA_PROVA, { DATABASE_URL: "postgres://eecard:solo-prova@127.0.0.1:54317/eecard_prova" });
}

if (!email || !["invito", "passkey", "togli"].includes(azione ?? "")) {
  console.error(USO);
  process.exit(2);
}

const { db, chiudi } = creaDatabase(process.env.DATABASE_URL);
let uscita = 0;
try {
  if (azione === "invito") {
    const invito = await creaInvito(db, email);
    if (invito.esito === "nessun-account") {
      console.error("Nessun account di lavoro con questa email.");
      uscita = 1;
    } else {
      console.log(`Invito per ${invito.nome}: ${invito.codice}`);
      console.log(`Vale fino a ${quando(invito.scadeIl)}, una volta sola, solo per questo account.`);
      console.log("Dettalo di persona o al telefono, chiamando tu il numero dell'agenzia: mai per email o messaggio.");
      console.log("Se ce n'era uno ancora valido, ora non vale più.");
    }
  } else if (azione === "passkey") {
    const elenco = await passkeyDi(db, email);
    if (elenco.length === 0) console.log("Nessuna passkey per questo account.");
    elenco.forEach((p, i) => {
      console.log(`  ${String(i + 1)}. ${p.nome ?? "senza nome"}, creata ${quando(p.creataIl)}`);
    });
  } else {
    const scelta = Number(numero);
    if (!Number.isInteger(scelta) || scelta < 1) {
      console.error(`Scrivi il numero della passkey, come lo dà «npm run lavoro -- passkey ${email}».`);
      uscita = 2;
    } else if ((await togliPasskey(db, email, scelta)).esito === "non-trovata") {
      console.error(`Nessuna passkey con quel numero: guarda l'elenco con «npm run lavoro -- passkey ${email}».`);
      uscita = 1;
    } else {
      console.log("Passkey tolta. Le sessioni aperte dell'account sono chiuse; avvisi mandati.");
    }
  }
  // Nella prova gli avvisi arrivano al finto servizio di questo comando, non a quello dell'app: si vedono qui.
  for (const m of messaggiFinti()) console.log(`  (prova) avviso «${m.tipo}» a ${m.a}`);
} finally {
  await chiudi();
}
process.exit(uscita);
