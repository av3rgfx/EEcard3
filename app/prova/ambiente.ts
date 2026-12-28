// Comando unico dell'ambiente di prova (ARCHITECTURE.md, «Verifica operativa», «Ambiente di prova», e «Strumenti di
// lavoro», «PostgreSQL 17»), uguale nella sessione cloud, sul computer e nei controlli di GitHub:
//   npm run ambiente                 Docker, PostgreSQL 17 vuoto, migrazioni, dati inventati, Typst e l'app
//   npm run ambiente -- --senza-app  lo stesso, senza accendere l'app (controlli, preparazione)
// È usa e getta: ogni volta riparte da un PostgreSQL vuoto. Solo dati inventati, nessun servizio esterno.
import { spawn, spawnSync } from "node:child_process";
import { openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as aspetta } from "node:timers/promises";
import pg from "pg";
import { applicaMigrazioni, creaDatabase } from "../src/db.server.ts";
import * as descrizione from "../src/db/schema.ts";
import { differenzeDallaDescrizione } from "./controlli-database.ts";
import { caricaDatiGrandi, generaDatiGrandi, SEME } from "./dati-grandi.ts";
import { caricaViaDeiTigli, PERSONE } from "./via-dei-tigli.ts";
import { AMBIENTE_DELLA_PROVA } from "./ambiente-app.ts";

const CONTENITORE = "eecard3-postgres";
const IMMAGINE = "postgres:17";
// La copia di Google prima, Docker Hub di ripiego: il 27/11/2026 le due hanno rifiutato in momenti diversi.
const SORGENTI = [process.env.IMMAGINE_COPIA ?? "mirror.gcr.io/library/postgres:17", "docker.io/library/postgres:17"];
const PORTA = 54317;
const BASE = `postgres://eecard:solo-prova@127.0.0.1:${String(PORTA)}`;
const INDIRIZZI = { prova: `${BASE}/eecard_prova`, grande: `${BASE}/eecard_grande` };

const senzaApp = process.argv.includes("--senza-app");
const passo = (testo: string) => {
  console.log(`\n▸ ${testo}`);
};
const fermati = (testo: string): never => {
  console.error(`\n✗ ${testo}`);
  process.exit(1);
};
const docker = (...argomenti: string[]) => spawnSync("docker", argomenti, { encoding: "utf8" });
const conTempo = async <T>(nome: string, lavoro: () => Promise<T>) => {
  const inizio = performance.now();
  const esito = await lavoro();
  console.log(`  ${nome}: ${((performance.now() - inizio) / 1000).toFixed(1)} s`);
  return esito;
};

async function accendiDocker() {
  passo("Docker");
  if (docker("info").status === 0) {
    console.log("  già acceso");
    return;
  }
  const sistema = spawnSync("systemctl", ["is-system-running"], { encoding: "utf8" }).stdout.trim();
  if (["running", "degraded", "starting"].includes(sistema)) {
    // Sul computer (Arch Linux): il servizio di sistema, con la password se serve.
    const comando = process.getuid?.() === 0 ? ["systemctl", "start", "docker"] : ["sudo", "systemctl", "start", "docker"];
    console.log(`  lo accendo con: ${comando.join(" ")}`);
    spawnSync(comando[0] ?? "", comando.slice(1), { stdio: "inherit" });
  } else if (process.getuid?.() === 0) {
    // Nella sessione cloud non c'è systemd: il demone parte in disparte, con il registro in un file temporaneo.
    const registro = join(tmpdir(), "eecard3-dockerd.log");
    console.log(`  lo accendo in disparte (registro in ${registro})`);
    const uscita = openSync(registro, "a");
    const demone = spawn("dockerd", [], { detached: true, stdio: ["ignore", uscita, uscita] });
    demone.on("error", () => fermati("Docker non è installato qui (manca dockerd)."));
    demone.unref();
  } else {
    fermati("Docker è spento e non so accenderlo qui: accendilo e rilancia il comando.");
  }
  for (let n = 0; n < 60; n += 1) {
    if (docker("info").status === 0) {
      console.log("  acceso");
      return;
    }
    await aspetta(1000);
  }
  fermati(
    "Docker non risponde dopo un minuto. Sul computer, se è acceso, il tuo utente forse non è nel gruppo docker: " +
      "vedi il registro con journalctl -u docker.",
  );
}

function preparaImmagine() {
  passo(`Immagine ${IMMAGINE}`);
  if (docker("image", "inspect", IMMAGINE).status === 0) {
    console.log("  già scaricata");
    return;
  }
  for (const sorgente of SORGENTI) {
    console.log(`  scarico da ${sorgente}`);
    const scarica = spawnSync("docker", ["pull", sorgente], { stdio: ["ignore", "ignore", "inherit"] });
    if (scarica.status === 0 && docker("tag", sorgente, IMMAGINE).status === 0) {
      console.log("  scaricata");
      return;
    }
    console.log("  non riuscito, provo la prossima");
  }
  fermati(`Nessuna copia di ${IMMAGINE} ha risposto.`);
}

async function accendiPostgres() {
  passo("PostgreSQL 17, vuoto");
  docker("rm", "--force", "--volumes", CONTENITORE);
  const avvio = docker(
    "run", "--detach", "--name", CONTENITORE, "--publish", `127.0.0.1:${String(PORTA)}:5432`,
    "--env", "POSTGRES_USER=eecard", "--env", "POSTGRES_PASSWORD=solo-prova", "--env", "POSTGRES_DB=eecard_prova",
    "--tmpfs", "/var/lib/postgresql/data",
    IMMAGINE,
    // Solo per la diagnosi (ARCHITECTURE.md, «Velocità con molti utenti»): le richieste più pesanti e i piani lenti.
    "-c", "shared_preload_libraries=pg_stat_statements,auto_explain",
    "-c", "auto_explain.log_min_duration=250ms",
    "-c", "pg_stat_statements.track=all",
  );
  if (avvio.status !== 0) fermati(`PostgreSQL non è partito: ${avvio.stderr.trim()}`);
  for (let n = 0; n < 60; n += 1) {
    const prova = new pg.Client({ connectionString: INDIRIZZI.prova });
    try {
      await prova.connect();
      const versione = await prova.query<{ server_version: string }>("show server_version");
      await prova.query("create database eecard_grande");
      await prova.end();
      console.log(`  PostgreSQL ${versione.rows[0]?.server_version ?? "?"} su 127.0.0.1:${String(PORTA)}`);
      return;
    } catch {
      await prova.end().catch(() => undefined);
      await aspetta(500);
    }
  }
  fermati("PostgreSQL non risponde dopo 30 secondi.");
}

async function preparaDatabase(nome: keyof typeof INDIRIZZI, carica: (c: ReturnType<typeof creaDatabase>) => Promise<void>) {
  passo(`Database eecard_${nome}`);
  const collegamento = creaDatabase(INDIRIZZI[nome]);
  try {
    // In uno schema a parte, fuori dalla descrizione dei dati: serve solo alla diagnosi.
    await collegamento.pool.query("create schema if not exists diagnosi; create extension if not exists pg_stat_statements schema diagnosi");
    await conTempo("migrazioni", () => applicaMigrazioni(collegamento.db));
    const differenze = await differenzeDallaDescrizione(collegamento.db, descrizione);
    if (differenze.length > 0) {
      fermati(`Le migrazioni non coincidono con la descrizione dei dati. Manca:\n${differenze.join("\n")}\n` +
        "Genera la migrazione con: npm run migrazione");
    }
    console.log("  migrazioni e descrizione dei dati coincidono");
    await carica(collegamento);
  } finally {
    await collegamento.chiudi();
  }
}

passo("Typst, per i PDF delle ricevute");
if (spawnSync("npm", ["run", "--silent", "typst"], { stdio: "inherit" }).status !== 0) fermati("Senza Typst gli incassi non si registrano.");
await accendiDocker();
preparaImmagine();
await accendiPostgres();
await preparaDatabase("prova", async ({ db }) => {
  await conTempo("Via dei Tigli 14", () => caricaViaDeiTigli(db));
});
await preparaDatabase("grande", async ({ db, pool }) => {
  // Fino a oggi, non al giorno delle storie: le pagine misurate leggono la data vera.
  const oggi = new Date().toLocaleDateString("sv", { timeZone: "Europe/Rome" });
  const dati = await conTempo("dati grandi, generati", () => Promise.resolve(generaDatiGrandi(SEME, 2000, oggi)));
  await conTempo(`dati grandi, caricati (${String(dati.case.length)} case, seme ${String(SEME)}, fino al ${oggi})`, () =>
    caricaDatiGrandi(db, dati));
  await pool.query("analyze");
});

passo("Pronto");
console.log(`  DATABASE_URL=${INDIRIZZI.prova}`);
console.log(`  dati grandi: ${INDIRIZZI.grande}`);
console.log("  Persone di Via dei Tigli 14 (solo dati inventati):");
for (const p of PERSONE) console.log(`    ${p.tipo.padEnd(30)} ${p.nome} ${p.cognome}, ${p.email}`);

if (!senzaApp) {
  passo("App su http://127.0.0.1:5173 (Ctrl+C per fermarla)");
  console.log("  accesso dei clienti: http://127.0.0.1:5173/entra");
  console.log("  codici e messaggi della prova: http://127.0.0.1:5173/prova/codici");
  // Le passkey vogliono un nome per l'app: lo spazio di lavoro si apre come localhost.
  console.log("  spazio di lavoro: http://localhost:5173/lavoro/entra");
  console.log("  invito per Sara, da un altro terminale: npm run lavoro -- --prova invito sara.bianchi@ee-esempio.it");
  const app = spawn("npx", ["react-router", "dev", "--host", "127.0.0.1", "--port", "5173"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: INDIRIZZI.prova, CONNETTO_PROVA: "1", ...AMBIENTE_DELLA_PROVA },
  });
  app.on("exit", (codice) => process.exit(codice ?? 0));
}
