// Comando di chi mantiene Connetto per gli account di lavoro (ARCHITECTURE.md, «Accesso», «Account di lavoro») e, dalla sessione 7d,
// per il conto di ƎE:
//   npm run lavoro -- invito <email>            invito di 8 caratteri: un'ora, una volta sola, solo per quell'account
//   npm run lavoro -- passkey <email>           le passkey dell'account, numerate
//   npm run lavoro -- togli <email> <numero>    toglie quella passkey e chiude le sessioni aperte dell'account
//   npm run lavoro -- iban-ee --intestatario "…" --verifica "…" --chi "…"
//                                               il conto di ƎE su cui si paga, uno per tutte le case; l'IBAN lo chiede dopo, così non
//                                               resta nella cronologia dei comandi. «verifica»: con che cosa è stato controllato;
//                                               «chi»: chi lo scrive. Con più agenzie anche --agenzia "…".
// Con --prova lavora sull'ambiente di prova del comando unico (eecard_prova, valori inventati); senza, usa
// DATABASE_URL e BETTER_AUTH_SECRET di dove gira (dalla 1.6, Scalingo).
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { AMBIENTE_DELLA_PROVA } from "../prova/ambiente-app.ts";
import { creaInvito } from "../src/accesso/inviti.server.ts";
import { passkeyDi, togliPasskey } from "../src/accesso/lavoro.server.ts";
import { quando } from "../src/accesso/testi.server.ts";
import { creaDatabase, type Database } from "../src/db.server.ts";
import { chiDeveRiavereIlFoglio, scriviIlContoDiEE } from "../src/lavoro/conto.server.ts";
import type { ErroriDelConto } from "../src/lavoro/conto.ts";
import { CARATTERI_DELL_IBAN, leggiIban } from "../src/lavoro/iban.ts";
import { messaggiFinti } from "../src/messaggi.server.ts";
import { rigaDelComando } from "../src/registro.server.ts";

const USO = [
  "Uso:",
  "  npm run lavoro -- invito <email>",
  "  npm run lavoro -- passkey <email>",
  "  npm run lavoro -- togli <email> <numero>",
  '  npm run lavoro -- iban-ee --intestatario "…" --verifica "con che cosa l\'hai controllato" --chi "chi lo scrive"',
  "Aggiungi --prova per l'ambiente di prova del comando unico.",
].join("\n");

const { values, positionals } = parseArgs({ allowPositionals: true, options: { prova: { type: "boolean" }, intestatario: { type: "string" }, verifica: { type: "string" }, chi: { type: "string" }, agenzia: { type: "string" } } });
const [azione, email, numero] = positionals;

// Con --prova sempre e solo il database di prova: mai il segreto e i messaggi finti della prova su un database vero.
if (values.prova) {
  Object.assign(process.env, AMBIENTE_DELLA_PROVA, { DATABASE_URL: "postgres://eecard:solo-prova@127.0.0.1:54317/eecard_prova" });
}

if (azione !== "iban-ee" && (!email || !["invito", "passkey", "togli"].includes(azione ?? ""))) {
  console.error(USO);
  process.exit(2);
}

// Il conto di ƎE (sessione 7d): senza la verifica scritta, o con una cifra sbagliata, non salva niente e lo dice. Non ristampa mai
// l'IBAN per intero.
const CHE_COSA_MANCA: { [C in keyof ErroriDelConto]-?: (e: NonNullable<ErroriDelConto[C]>) => string } = {
  intestatario: (e) => (e === "lungo" ? "L'intestatario è troppo lungo." : "Manca --intestatario: a chi è intestato il conto, com'è in banca."),
  iban: (e) =>
    e.errore === "manca"
      ? "Manca l'IBAN."
      : e.errore === "lunghezza"
        ? `L'IBAN ha ${String(e.quanti)} caratteri: quello italiano ne ha ${String(CARATTERI_DELL_IBAN)}.`
        : e.errore === "forma"
          ? "Così non è un IBAN: quello italiano comincia con IT, poi due cifre e una lettera."
          : "Nell'IBAN c'è una cifra o una lettera sbagliata: rileggilo.",
  verifica: () => "Manca --verifica: con che cosa hai controllato nome e IBAN, per esempio «contratto del conto, letto con il titolare».",
  chi: () => "Manca --chi: chi lo scrive, con nome e cognome.",
  verificatoCon: () => "",
  documento: () => "",
};
async function contoDiEE(db: Database): Promise<number> {
  const domanda = createInterface({ input: process.stdin, output: process.stdout });
  const iban = await domanda.question("IBAN del conto di ƎE: ");
  domanda.close();
  const esito = await scriviIlContoDiEE(db, { agenzia: values.agenzia, intestatario: values.intestatario ?? "", iban, verifica: values.verifica ?? "", chi: values.chi ?? "" });
  if (esito.esito === "quale-agenzia") {
    console.error(`Di quale agenzia? Aggiungi --agenzia con uno di questi nomi: ${esito.nomi.join(", ")}.`);
    return 2;
  }
  if (esito.esito === "errori") {
    console.error("Il conto non è stato salvato.");
    for (const [campo, errore] of Object.entries(esito.errori)) console.error(`  ${(CHE_COSA_MANCA[campo as keyof ErroriDelConto] as (e: unknown) => string)(errore)}`);
    return 1;
  }
  if (esito.esito === "uguale") {
    console.log(`È già questo il conto di ${esito.agenzia}: non è cambiato niente.`);
    return 0;
  }
  const letto = leggiIban(iban);
  console.log(`Conto di ${esito.agenzia} ${esito.esito}: finisce con ${"iban" in letto ? letto.iban.slice(-4) : ""}.`);
  const tutte = await chiDeveRiavereIlFoglio(db, esito.id);
  if (tutte.length === 0) console.log("Nessuno deve riavere «Dove si paga».");
  else {
    console.log(
      tutte.some((c) => c.inquilini.length > 0)
        ? "«Dove si paga» va consegnato di nuovo, in agenzia o con raccomandata, mai per email o SMS. Resta scritto nella scheda della casa finché non è fatto:"
        : "Chi paga su questo conto va avvisato, mai per email o SMS:",
    );
    for (const c of tutte) console.log(`  ${c.indirizzo}: ${[...c.inquilini, ...c.societa].join(", ")}`);
    if (tutte.some((c) => c.societa.length > 0)) console.log("Per una società non resta scritto da nessuna parte: segnatela adesso.");
    console.log("Chi ha già pagato, se ha l'account, lo trova in Connetto dal primo mese da pagare: se ha un bonifico automatico, va avvisato.");
  }
  return 0;
}

const { db, chiudi } = creaDatabase(process.env.DATABASE_URL);
let uscita = 0;
try {
  if (azione === "iban-ee" || !email) uscita = await contoDiEE(db);
  else if (azione === "invito") {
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
} catch (e) {
  if (azione !== "iban-ee") throw e;
  // Mai l'errore intero: porta con sé la richiesta, e l'IBAN.
  console.error("Il conto non è stato salvato: il database ha risposto con un errore.");
  console.error(rigaDelComando("iban-ee", e));
  uscita = 1;
} finally {
  await chiudi();
}
process.exit(uscita);
