import { spawn } from "node:child_process";
import { afterAll, beforeAll, expect, test } from "vitest";
import { ibanInventato } from "../prova/iban-inventati";
import { caricaLeSocieta, ID_LOCAZIONE_GLICINI, ID_STUDIO_VERDI } from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_TIGLI } from "../prova/via-dei-tigli";
import { applicaMigrazioni } from "../src/db.server";
import { databaseVuoto } from "./aiuto";

// Il comando con cui chi mantiene Connetto scrive il conto di ƎE (sessione 7d), lanciato davvero: l'IBAN lo chiede, non sta fra le
// parole del comando, e non lo ristampa. Senza la verifica scritta, o con una cifra sbagliata, non salva.
let prova: Awaited<ReturnType<typeof databaseVuoto>>;
beforeAll(async () => {
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
}, 60_000);
afterAll(async () => {
  await prova.chiudi();
});

const IBAN = ibanInventato("CONTODIEE");
const COMPLETO = ["--intestatario", "ƎE Gestioni", "--verifica", "contratto del conto, letto con il titolare", "--chi", "Franco Sole"];
const lancia = (parole: string[], iban = IBAN) =>
  new Promise<{ uscita: number | null; scritto: string }>((fatto) => {
    const comando = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "comandi/lavoro.ts", "iban-ee", ...parole], { env: { ...process.env, DATABASE_URL: prova.url } });
    let scritto = "";
    for (const da of [comando.stdout, comando.stderr]) da.on("data", (pezzo: Buffer) => (scritto += pezzo.toString()));
    comando.stdin.end(`${iban}\n`);
    comando.on("close", (uscita) => {
      fatto({ uscita, scritto });
    });
  });
const conti = async () => (await prova.pool.query<{ numero: number; intestatario: string; verifica: string; scritto_da: string }>("select numero, intestatario, verifica, scritto_da from conto_bancario order by numero")).rows;

test.each([
  ["senza la verifica scritta", COMPLETO.toSpliced(2, 2), IBAN, "Manca --verifica"],
  ["con la verifica vuota", COMPLETO.with(3, "  "), IBAN, "Manca --verifica"],
  ["senza chi lo scrive", COMPLETO.slice(0, 4), IBAN, "Manca --chi"],
  ["con una cifra sbagliata", COMPLETO, `${IBAN.slice(0, -1)}X`, "cifra o una lettera sbagliata"],
  ["con un carattere in meno", COMPLETO, IBAN.slice(0, -1), "ha 26 caratteri"],
])("%s non salva, e lo dice", async (_caso, parole, iban, frase) => {
  const { uscita, scritto } = await lancia(parole, iban);
  expect(uscita).toBe(1);
  expect(scritto).toContain("Il conto non è stato salvato.");
  expect(scritto).toContain(frase);
  expect(await conti()).toEqual([]);
});

test("con tutto salva, dice a chi ridare il foglio e non ristampa l'IBAN; un cambio è una riga in più", async () => {
  await prova.pool.query("begin; set local session_replication_role = replica; update incarico set dove_paga = 'bonifico-ee'; commit");
  const { uscita, scritto } = await lancia(COMPLETO, IBAN.replace(/(.{4})/g, "$1 ").toLowerCase());
  expect([uscita, scritto]).toEqual([0, expect.stringContaining(`Conto di ƎE scritto: finisce con ${IBAN.slice(-4)}.`)]);
  expect(scritto).toContain("Luca");
  expect(scritto.replace(/\s/g, "")).not.toContain(IBAN);
  expect((await lancia(COMPLETO)).scritto).toContain("non è cambiato niente");
  expect(await lancia(COMPLETO.with(3, "app della banca del titolare"), ibanInventato("SECONDO"))).toMatchObject({ uscita: 0 });
  expect(await conti()).toEqual([
    { numero: 1, intestatario: "ƎE Gestioni", verifica: "contratto del conto, letto con il titolare", scritto_da: "Franco Sole" },
    { numero: 2, intestatario: "ƎE Gestioni", verifica: "app della banca del titolare", scritto_da: "Franco Sole" },
  ]);
}, 20_000);

test("la scheda della casa ricorda chi abita, non una società in affitto: di quella dice di segnarsela adesso", async () => {
  // La conferma di prima non parlava di società: qui si legge solo «resta scritto», ed è vero.
  expect((await lancia(COMPLETO, ibanInventato("SENZASOCIETA"))).scritto).not.toContain("una società");
  await caricaLeSocieta(prova.db);
  await prova.pool.query(`begin; set local session_replication_role = replica; update inquilino set persona_id = null, societa_id = '${ID_STUDIO_VERDI}' where locazione_id = '${ID_LOCAZIONE_GLICINI}'; commit`);
  const { uscita, scritto } = await lancia(COMPLETO, ibanInventato("CONSOCIETA"));
  expect(uscita).toBe(0);
  expect(scritto).toContain("Studio Verdi S.a.s.");
  expect(scritto).toContain("Per una società non resta scritto da nessuna parte: segnatela adesso.");
  expect(scritto).toContain("Chi ha già pagato, se ha l'account, lo trova in Connetto dal primo mese da pagare");
  // Se a pagare è solo una società, nella scheda della casa non resta scritto niente: non si dice il contrario.
  await prova.pool.query(`begin; set local session_replication_role = replica; update incarico set dove_paga = 'agenzia' where casa_id = '${ID_TIGLI}'; commit`);
  const soloLei = (await lancia(COMPLETO, ibanInventato("SOLOSOCIETA"))).scritto;
  expect(soloLei).toContain("Studio Verdi S.a.s.");
  expect(soloLei).not.toContain("Luca");
  expect(soloLei).not.toContain("Resta scritto nella scheda");
}, 20_000);

test("se il database rifiuta, dice che non ha salvato: né l'IBAN né la richiesta finiscono nel terminale", async () => {
  await prova.pool.query("create function rotto() returns trigger language plpgsql as $$ begin raise exception 'rotto'; end $$; create trigger aaa_rotto before insert on conto_bancario for each row execute function rotto()");
  const iban = ibanInventato("TERZO");
  const { uscita, scritto } = await lancia(COMPLETO, iban);
  await prova.pool.query("drop trigger aaa_rotto on conto_bancario; drop function rotto");
  expect(scritto).not.toContain(iban);
  expect(scritto).toContain("Il conto non è stato salvato");
  expect(uscita).toBe(1);
}, 20_000);
