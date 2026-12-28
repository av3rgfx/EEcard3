// Quanta memoria prende Connetto con tutto insieme (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»):
//   npm run memoria                        il carico della fine del pezzo 6, più venti foto alla volta da quattro clienti
//   npm run memoria -- --quali=peggiore    solo le peggiori ancora ammesse, invece di un terzo per tipo
//   npm run memoria -- --senza-foto        lo stesso carico senza le foto
//   npm run memoria -- --motori=0          senza chi scarica il motore che legge le foto; di solito sono dodici insieme, su una rete lenta
//   npm run memoria -- --aperta=1          le contabili aperte pesano 1 MB invece di 20: fin lì i pezzi si leggono con una richiesta sola
//   altre opzioni: --tetto=210 --secondi=45 --cpu=0.5
// Serve «npm run ambiente -- --senza-app» e «npm run build». Una prova alla volta, a macchina ferma. L'app gira in un contenitore con quel tetto e
// senza swap, su una copia dei dati grandi; il carico parte da qui, fuori dal contenitore. Solo dati inventati. Passa se il picco sta sotto il
// massimo, nessun programma si chiude per memoria finita, nessun lavoro si perde e ogni ricevuta arriva in 5 secondi.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { get } from "node:http";
import { setTimeout as aspetta } from "node:timers/promises";
import pg from "pg";
import { creaAccesso } from "../src/accesso/auth.server.ts";
import { chiediCodice, entra } from "../src/accesso/entrata.server.ts";
import { apriInvito, creaInvito, creaPasskeyConInvito } from "../src/accesso/lavoro.server.ts";
import { creaDatabase } from "../src/db.server.ts";
import { DELLA_FILA } from "../src/lavoro/contabile.ts";
import { DELLA_FILA_CON_LE_FOTO } from "../src/lavoro/foto.ts";
import { messaggiFinti } from "../src/messaggi.server.ts";
import { AMBIENTE_DELLA_PROVA } from "./ambiente-app.ts";
import { creaAutenticatore } from "./autenticatore.ts";
import { soloGrana, unaFoto } from "./foto-finte.ts";
import { unPdf } from "./pdf-finti.ts";

const opzione = (nome: string, se: string) => process.argv.find((a) => a.startsWith(`--${nome}=`))?.split("=")[1] ?? se;
const TETTO = Number(opzione("tetto", "256"));
// Deciso prima di misurare (27/12/2026): dei 256 MB del contenitore piccolo ne restano almeno 46 di margine.
const MASSIMO = 210;
const SECONDI = Number(opzione("secondi", "45"));
const CPU = opzione("cpu", "");
const APERTA = Number(opzione("aperta", "20"));
const MOTORI = Number(opzione("motori", "12"));
const CON_LE_FOTO = !process.argv.includes("--senza-foto");
const IMMAGINE = "mirror.gcr.io/library/node:22-slim";
const CONTENITORE = "eecard3-memoria";
const BASE = "postgres://eecard:solo-prova@127.0.0.1:54317";
const DB = `${BASE}/eecard_memoria`;
const PORTA = 43117;
const QUI = `http://127.0.0.1:${String(PORTA)}`;
const MB = 1024 * 1024;

const docker = (...a: string[]) => {
  const { status, stdout, stderr } = spawnSync("docker", a, { encoding: "utf8" });
  if (status !== 0) throw new Error(`docker ${a[0] ?? ""}: ${stderr}`);
  return stdout.trim();
};

// Una copia dei dati grandi: il carico scrive incassi e contabili.
const capo = new pg.Client({ connectionString: `${BASE}/postgres` });
await capo.connect();
await capo.query("drop database if exists eecard_memoria with (force)");
await capo.query("create database eecard_memoria template eecard_grande");
Object.assign(process.env, AMBIENTE_DELLA_PROVA, { CONNETTO_INDIRIZZO: QUI.replace("127.0.0.1", "localhost") });
const { db, pool, chiudi } = creaDatabase(DB);
const accesso = creaAccesso(db);
const righe = async <T extends object>(testo: string, valori: unknown[] = []) => (await pool.query<T>(testo, valori)).rows;
const biscotti = (h: Headers) => h.getSetCookie().map((c) => c.split(";")[0] ?? "").filter((c) => !c.endsWith("="));

async function cliente(email: string) {
  await pool.query("delete from limite_di_accesso; delete from limite_richieste");
  const domanda = new Request(`${QUI}/entra`, { method: "POST", headers: { origin: QUI, "user-agent": "Prova" } });
  await chiediCodice(accesso, domanda, email);
  const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1] ?? "";
  const esito = await entra(accesso, domanda, email, codice);
  if (esito.esito !== "entrato") throw new Error(`${email}: ${esito.esito}`);
  return biscotti(esito.intestazioni).join("; ");
}
async function operatore(n: number) {
  const email = `memoria${String(n)}@ee-esempio.it`;
  await pool.query(
    `with nuovo as (insert into account_di_lavoro (agenzia_id, nome, cognome) select id, 'Prova', 'Memoria' from agenzia order by id limit 1 returning id)
     insert into account (tipo, account_di_lavoro_id, email, email_verificata) select 'lavoro', id, $1, true from nuovo`,
    [email],
  );
  const invito = await creaInvito(db, email);
  const cookie = new Map<string, string>();
  const ricevi = (h: Headers) => { biscotti(h).forEach((c) => cookie.set(c.split("=")[0] ?? "", c)); };
  const domanda = () => new Request(`${QUI}/lavoro/entra`, { method: "POST", headers: { origin: QUI, cookie: [...cookie.values()].join("; ") } });
  const aperto = await apriInvito(accesso, domanda(), invito.esito === "creato" ? invito.codice : "");
  if (aperto.esito !== "valido") throw new Error(aperto.esito);
  ricevi(aperto.intestazioni);
  const creata = await creaPasskeyConInvito(accesso, domanda(), creaAutenticatore().crea(aperto.opzioni, process.env.CONNETTO_INDIRIZZO ?? ""));
  if (creata.esito !== "creata") throw new Error(creata.esito);
  ricevi(creata.intestazioni);
  return [...cookie.values()].filter((c) => c.includes("session_token")).join("; ");
}

const AGENZIA = (await righe<{ id: string }>("select id from agenzia order by id limit 1"))[0]?.id ?? "";
const operatori = [await operatore(1), await operatore(2), await operatore(3)];
const emailDiClienti = await righe<{ email: string }>("select email from account a where tipo = 'cliente' and exists (select from adesione d where d.persona_id = a.persona_id) order by email limit 12");
const clienti: string[] = [];
for (const { email } of emailDiClienti) clienti.push(await cliente(email));
// Chi abita e ha una contabile da confermare: la cambia di continuo.
const conContabile = await righe<{ email: string; casa: string; contabile: string }>(
  `select distinct on (a.email) a.email, l.casa_id as casa, b.id as contabile from contabile_di_chi_abita b join account a on a.persona_id = b.persona_id join locazione l on l.id = b.locazione_id and l.al is null
     join inquilino q on q.locazione_id = l.id and q.persona_id = b.persona_id and q.al is null
     join proprieta p on p.casa_id = l.casa_id and coalesce(p.persona_id, p.societa_id) = coalesce(b.a_persona_id, b.a_societa_id) and p.al is null
   where not exists (select from risposta_alla_contabile r where r.contabile_id = b.id) and not exists (select from contabile_di_chi_abita z where z.sostituisce_id = b.id)
     and exists (select from mese_della_contabile m join canone_del_mese k on k.locazione_id = l.id and k.mese = m.mese cross join lateral conto_del_mese(k.id) t where m.contabile_id = b.id and t.pagato < t.dovuto)
   order by a.email limit 6`);
const abitanti = conContabile.map((c) => ({ ...c, cookie: "" }));
for (const a of abitanti) a.cookie = await cliente(a.email);

const PDF_GRANDE = unPdf({ pagine: 3, peso: 20 * MB });
const [bonifico] = await righe<{ consegna: string; ricevuta: string; casa: string }>("select c.id as consegna, v.id as ricevuta, c.casa_id as casa from consegna c join ricevuta v on v.consegna_id = c.id where c.mezzo = 'bonifico' and c.agenzia_id = $1 order by v.id limit 1", [AGENZIA]);
const aMano = async (testo: string, valori: unknown[]) => {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("set local session_replication_role = replica");
    await c.query(testo, valori);
    await c.query("commit");
  } finally {
    c.release();
  }
};
await aMano("update contabile_della_consegna set contenuto = $1 where consegna_id = $2", [unPdf({ pagine: 3, peso: APERTA * MB }), bonifico?.consegna]);
// Chi paga in agenzia, con il suo mese più vecchio ancora da pagare.
const daIncassare = await righe<{ persona: string; casa: string; mese: string; manca: number }>(
  `select distinct on (l.casa_id) x.persona_id as persona, l.casa_id as casa, k.mese::text as mese, (t.dovuto - t.pagato)::int as manca
   from canone_del_mese k join locazione l on l.id = k.locazione_id and l.al is null join inquilino x on x.locazione_id = l.id and x.persona_id is not null and x.al is null
     join casa c on c.id = l.casa_id and c.agenzia_id = $1 join incarico i on i.casa_id = c.id and i.dove_paga = 'agenzia' cross join lateral conto_del_mese(k.id) t
   where t.pagato < t.dovuto and k.mese <= current_date and t.dovuto - t.pagato < 400000 order by l.casa_id, k.mese limit 400`,
  [AGENZIA],
);
const caseDiLavoro = (await righe<{ id: string }>("select id from casa where agenzia_id = $1 order by id limit 60", [AGENZIA])).map((c) => c.id);

// --- L'app nel contenitore.
spawnSync("docker", ["rm", "--force", CONTENITORE]);
const ambiente = { ...AMBIENTE_DELLA_PROVA, CONNETTO_INDIRIZZO: process.env.CONNETTO_INDIRIZZO ?? "", DATABASE_URL: DB, PORT: String(PORTA), HOST: "127.0.0.1" };
const id = docker("run", "--detach", "--name", CONTENITORE, "--network", "host", "--memory", `${String(TETTO)}m`, "--memory-swap", `${String(TETTO)}m`, ...(CPU ? ["--cpus", CPU] : []),
  "--volume", `${process.cwd()}:/app:ro`, "--workdir", "/app", ...Object.entries(ambiente).flatMap(([n, v]) => ["--env", `${n}=${v}`]), IMMAGINE, "sh", "avvio.sh");
for (let n = 0; n < 100 && !(await fetch(`${QUI}/entra`).then((r) => r.ok, () => false)); n += 1) await aspetta(200);
// Le variabili della memoria si leggono solo all'avvio: si guarda che siano nel programma vero.
const nelProgramma = docker("exec", CONTENITORE, "sh", "-c", "tr '\\0' ' ' < /proc/1/cmdline; echo; tr '\\0' '\\n' < /proc/1/environ | grep ^MALLOC_ | sort");
if (nelProgramma.split("\n").length !== 4) throw new Error(`l'app non è partita come su Scalingo: ${nelProgramma}`);

// La memoria si legge da fuori, ogni 4 millesimi di secondo, da un programma suo: il carico non lo rallenta. Due conti, tutti e due di TUTTO ciò
// che gira nel contenitore: «ferma» è ciò che il sistema non può riprendersi; «docker» quello di «docker stats», che conta anche
// i file letti da poco.
const v1 = `/sys/fs/cgroup/memory/docker/${id}`;
const V2 = [`/sys/fs/cgroup/system.slice/docker-${id}.scope`, `/sys/fs/cgroup/docker/${id}`].find((c) => existsSync(c)) ?? "";
const contatore = spawn(process.execPath, ["-e", `
  const { readFileSync } = require("node:fs"); const v1 = ${JSON.stringify(existsSync(v1))}; const dove = v1 ? ${JSON.stringify(v1)} : ${JSON.stringify(V2)};
  const leggi = (f) => readFileSync(dove + "/" + f, "utf8"); let ferma = 0, docker = 0, quando = 0, n = 0, chi = []; const inizio = Date.now();
  const stat = () => Object.fromEntries(leggi("memory.stat").trim().split("\\n").map((r) => r.split(" ")).map(([k, v]) => [k, Number(v)]));
  // Chi c'è dentro al momento del picco: la memoria propria di ogni programma (senza i file, che sono in comune).
  const dentro = () => leggi("cgroup.procs").trim().split("\\n").flatMap((p) => { try { const [, tutta, file] = readFileSync("/proc/" + p + "/statm", "utf8").split(" "); return [readFileSync("/proc/" + p + "/cmdline", "utf8").split("\\0").slice(0, 6).join(" ").slice(0, 70) + " " + Math.round((tutta - file) * 4096 / 1048576) + " MB"]; } catch { return []; } });
  setInterval(() => { try {
    const usata = Number(leggi(v1 ? "memory.usage_in_bytes" : "memory.current")), s = stat(); n += 1;
    const file = v1 ? s.total_cache - s.total_shmem : s.file - s.shmem; const f = usata - file, d = usata - (v1 ? s.total_inactive_file : s.inactive_file);
    if (f > ferma) { ferma = f; quando = Date.now() - inizio; chi = dentro(); } if (d > docker) docker = d;
  } catch { } }, 4);
  process.on("message", (m) => { if (m === "adesso") process.send({ ferma, docker, quando, n, chi }); if (m === "da capo") { ferma = docker = 0; } });`], { stdio: ["ignore", "inherit", "inherit", "ipc"] });
type Memoria = { ferma: number; docker: number; quando: number; n: number; chi: string[] };
const memoria = () => new Promise<Memoria>((dimmi) => { contatore.once("message", (m) => { dimmi(m as Memoria); }); contatore.send("adesso"); });
await aspetta(1500);
const aRiposo = await memoria();

// --- Il carico.
const tempi = new Map<string, number[]>();
const esiti = new Map<string, number>();
let acceso = true;
let nonSiIncassa = 0;
async function chiedi(nome: string, indirizzo: string, cookie: string, opzioni: RequestInit = {}) {
  const inizio = performance.now();
  let stato: string;
  let testo = "";
  let motivo = "";
  try {
    const r = await fetch(`${QUI}${indirizzo}`, { redirect: "manual", ...opzioni, headers: { cookie, origin: QUI, ...(opzioni.headers as Record<string, string> | undefined) } });
    const corpo = await r.arrayBuffer();
    if (r.status === 409) motivo = /(gia-pagato|carta-gia-registrata|cambiato|non-attiva|[a-z]+(?:-[a-z]+)+)(?=\\?",\\?"carta)/.exec(Buffer.from(corpo).toString())?.[1] ?? "?";
    if (r.headers.get("content-type")?.includes("json")) testo = Buffer.from(corpo).toString();
    // I limiti della fila: chi manda legge di riprovare, e riprova.
    const piena = [DELLA_FILA, DELLA_FILA_CON_LE_FOTO].some((frasi) => testo.includes(frasi["troppa-coda"]));
    stato = r.status === 422 && piena ? "in-coda" : String(r.status);
    if (stato === "in-coda") await aspetta(500);
  } catch (e) {
    stato = (e as { cause?: { code?: string } }).cause?.code ?? "caduta";
    if (acceso) await aspetta(200);
  }
  if (acceso) {
    tempi.set(nome, [...(tempi.get(nome) ?? []), performance.now() - inizio]);
    esiti.set(`${nome} ${stato}`, (esiti.get(`${nome} ${stato}`) ?? 0) + 1);
  }
  return { stato, motivo, dati: testo ? (JSON.parse(testo) as Record<string, string>) : {} };
}
const sempre = async (fai: (n: number) => Promise<unknown>) => {
  for (let n = 0; acceso; n += 1) await fai(n);
};
const scelto = <T>(da: readonly T[], n: number) => da[n % da.length] as T;
const pdf = { method: "POST", headers: { "content-type": "application/pdf" }, body: new Uint8Array(PDF_GRANDE) };
const lavori: Promise<unknown>[] = [
  ...Array.from({ length: 5 }, (_, i) => sempre(() => chiedi("contabile di ƎE, 20 MB, caricata", `/lavoro/case/${bonifico?.casa ?? ""}/consegna/contabile`, scelto(operatori, i), pdf))),
  ...Array.from({ length: 10 }, (_, i) => sempre(() => chiedi(`contabile di ${String(APERTA)} MB, aperta`, `/lavoro/ricevute/${bonifico?.ricevuta ?? ""}/contabile.pdf`, scelto(operatori, i)))),
  ...clienti.map((cookie) => sempre((n) => chiedi("pagina di un cliente", scelto(["/casa", "/ricevute", "/profilo", "/tessera"], n), cookie))),
  ...Array.from({ length: 4 }, (_, i) => sempre((n) => chiedi("pagina di lavoro", scelto(["/lavoro/coda", "/lavoro", `/lavoro/case/${scelto(caseDiLavoro, n)}`, `/lavoro/case/${bonifico?.casa ?? ""}/consegna?modulo=${crypto.randomUUID()}`], n + i), scelto(operatori, i)))),
  ...Array.from({ length: 2 }, (_, i) => sempre(async (n) => {
    const di = daIncassare[n * 2 + i];
    if (!di) return aspetta(500);
    const importo = (di.manca / 100).toFixed(2).replace(".", ",");
    const indirizzo = `/lavoro/persone/${di.persona}/incasso`;
    const campi = new URLSearchParams({ mesi: `${di.mese}/${String(di.manca)}`, importo });
    const anteprima = await chiedi("anteprima della ricevuta", `${indirizzo}/anteprima?casa=${di.casa}&${campi.toString()}`, scelto(operatori, i));
    const contata = acceso;
    const incasso = await chiedi("incasso, con la ricevuta", `${indirizzo}?casa=${di.casa}&modulo=${crypto.randomUUID()}`, scelto(operatori, i), { method: "POST", body: campi });
    // Dove il canone non si incassa in agenzia l'anteprima non c'è (404) e l'incasso dice perché (409): è una risposta giusta, non un lavoro perso.
    if (acceso && anteprima.stato === "404" && incasso.stato === "409" && incasso.motivo === "non-si-incassa") nonSiIncassa += 1;
    // La prova è finita fra l'anteprima e il suo incasso: la coppia non si conta.
    if (contata && !acceso && anteprima.stato === "404") esiti.set("anteprima della ricevuta 404", (esiti.get("anteprima della ricevuta 404") ?? 0) - 1);
    await aspetta(200);
  })),
  ...abitanti.slice(0, 2).map((a) => sempre(async () => {
    const modulo = crypto.randomUUID();
    const { dati } = await chiedi("contabile di chi abita, 20 MB", `/casa/${a.casa}/contabile/file?${new URLSearchParams({ modulo, per: "", sostituisce: a.contabile }).toString()}`, a.cookie, pdf);
    if (dati.esito === "registrato") a.contabile = modulo;
    // Venti al giorno per persona: qui è sempre un altro giorno.
    await aMano("update contabile_di_chi_abita set inviata_il = inviata_il - interval '2 days' where id = $1", [a.contabile]);
  })),
];
// Tre tipi che si accettano: quella che manda il telefono, la più grande, e la più pesante (solo grana, colore pieno, 12,9 MB). Vanno tutte
// girate. Cinque diverse per tipo: la stessa foto ripetuta Typst la tiene in memoria una volta sola, e l'unione sembrava pesare la metà.
const PIENO = { chromaSubsampling: "4:4:4" };
const FOTO = {
  telefono: (n: number) => unaFoto({ girata: true, rumore: 80, testo: `Foglio ${String(n)}` }),
  grande: (n: number) => unaFoto({ larga: 2000, girata: true, rumore: 60, testo: `Foglio ${String(n)}`, come: { quality: 92 } }),
  peggiore: () => soloGrana({ girata: true }),
};
const buone: Buffer[] = [];
const rifiutate: Buffer[] = [];
if (CON_LE_FOTO) {
  for (let n = 1; n <= 5; n += 1) for (const quale of opzione("quali", "telefono,grande,peggiore").split(",")) buone.push(await FOTO[quale as keyof typeof FOTO](n));
  // Tre che si rifiutano, ma arrivano lo stesso: 8 milioni di punti, 8 e 48 «progressive».
  rifiutate.push(await unaFoto({ larga: 2448, alta: 3264, rumore: 14, come: { quality: 92 } }), await unaFoto({ larga: 2448, alta: 3264, rumore: 14, come: { quality: 98, progressive: true, ...PIENO } }), await unaFoto({ larga: 6000, alta: 8000, come: { quality: 80, progressive: true } }));
}
const manda = (nome: string, casa: string, cookie: string, foto: Buffer) => chiedi(nome, `/casa/${casa}/contabile/foto`, cookie, { method: "POST", headers: { "content-type": "image/jpeg" }, body: new Uint8Array(foto) });
// Cinque per volta da ognuno dei quattro, il massimo che il server prende da una persona; poi una da rifiutare, e le cinque buone si uniscono. Chi
// trova la fila piena manda di nuovo la sua.
if (CON_LE_FOTO) for (const a of abitanti.slice(2, 6)) lavori.push(sempre(async (n) => {
  const pagine: string[] = [];
  const una = async (qui: number) => {
    let mandata = await manda("foto", a.casa, a.cookie, scelto(buone, qui + n));
    while (acceso && mandata.stato === "in-coda") mandata = await manda("foto", a.casa, a.cookie, scelto(buone, qui + n));
    if (mandata.dati.id) pagine.push(mandata.dati.id);
  };
  await Promise.all([una(0), una(1), una(2), una(3), una(4)]);
  await manda("foto da rifiutare", a.casa, a.cookie, scelto(rifiutate, n));
  if (pagine.length === 5 && acceso) {
    const modulo = crypto.randomUUID();
    const { dati } = await chiedi("cinque foto unite e salvate", `/casa/${a.casa}/contabile/file?${new URLSearchParams({ modulo, per: "", sostituisce: a.contabile, foto: pagine.join(",") }).toString()}`, a.cookie, { method: "POST" });
    if (dati.esito === "registrato") a.contabile = modulo;
  }
  // Anche i limiti al giorno: qui è sempre un altro giorno.
  await aMano("update contabile_di_chi_abita set inviata_il = inviata_il - interval '2 days' where id = $1", [a.contabile]);
  await aMano("update pagina_fotografata set inviata_il = inviata_il - interval '2 days' where casa_id = $1", [a.casa]);
}));

// Chi sceglie la prima foto scarica il motore che la legge, 4 MB: su una rete lenta l'app tiene aperta per tutto quel tempo la sua compressione.
// Come un browser di oggi, che sa leggere anche il brotli; e senza entrare, perché non serve.
const STRUMENTI = "build/client/assets/strumenti";
const cartella = readdirSync(STRUMENTI).find((nome) => nome.startsWith("tesseract.js-core")) ?? "";
const motore = `/assets/strumenti/${cartella}/${readdirSync(`${STRUMENTI}/${cartella}`).find((nome) => nome.endsWith("-simd-lstm.wasm.js")) ?? ""}`;
let motoriArrivati = 0;
const scarica = () =>
  new Promise<void>((fatto) => {
    const domanda = get(`${QUI}${motore}`, { headers: { "accept-encoding": "gzip, deflate, br" }, agent: false }, (r) => {
      if (r.statusCode !== 200 && acceso) esiti.set(`motore delle foto ${String(r.statusCode)}`, 1);
      // Circa 200 KB al secondo.
      r.on("data", (pezzo: Buffer) => {
        r.pause();
        setTimeout(() => { if (acceso) r.resume(); else domanda.destroy(); }, pezzo.length / 200);
      });
      r.on("end", () => { motoriArrivati += 1; });
      r.on("close", fatto);
    });
    domanda.on("error", () => { if (acceso) esiti.set("motore delle foto caduto", (esiti.get("motore delle foto caduto") ?? 0) + 1); setTimeout(fatto, 200); });
  });
for (let n = 0; n < MOTORI; n += 1) lavori.push(sempre(scarica));

await aspetta(SECONDI * 1000);
const alPicco = await memoria();
acceso = false;
// Quanti programmi ha chiuso il sistema per memoria finita, uno qualsiasi e non solo l'app.
const conto = [`${v1}/memory.oom_control`, `${V2}/memory.events`].find((c) => existsSync(c));
const { State: stato } = (JSON.parse(docker("inspect", CONTENITORE)) as [{ State: { OOMKilled: boolean; Running: boolean } }])[0];
// Se l'app è caduta il suo conto sparisce con lei.
const chiusi = conto ? Number(/oom_kill (\d+)/.exec(readFileSync(conto, "utf8"))?.[1] ?? "NaN") : Number(stato.OOMKilled);
docker("rm", "--force", CONTENITORE);
contatore.kill();
await Promise.allSettled(lavori);
const inMb = (b: number) => `${(b / MB).toFixed(0)} MB`;
console.log(`\nTetto ${String(TETTO)} MB, ${String(SECONDI)} s${CPU ? `, ${CPU} CPU` : ""}, ${CON_LE_FOTO ? "con" : "senza"} le foto. L'app è ${stato.Running && !stato.OOMKilled ? "rimasta accesa" : "✗ CADUTA"}. Programmi chiusi per memoria finita: ${String(chiusi)}.`);
console.log(`A riposo ${inMb(aRiposo.ferma)}. Picco: ${inMb(alPicco.ferma)} che il sistema non può riprendersi, ${inMb(alPicco.docker)} come lo conta «docker stats» (${String(alPicco.n)} letture, al secondo ${(alPicco.quando / 1000).toFixed(0)}).\nAl picco, memoria propria di ogni programma:\n  ${alPicco.chi.join("\n  ")}\n`);
for (const [nome, t] of tempi) {
  const o = t.toSorted((a, b) => a - b);
  const quanti = [...esiti].filter(([n]) => n.startsWith(`${nome} `)).map(([n, q]) => `${n.slice(nome.length + 1)} × ${String(q)}`).join(", ");
  console.log(`${nome.padEnd(36)} mediana ${(o[Math.floor(o.length / 2)] ?? 0).toFixed(0).padStart(6)} ms, al massimo ${(o.at(-1) ?? 0).toFixed(0).padStart(6)} ms   ${quanti}`);
}
console.log(`Motore delle foto: ${String(MOTORI)} insieme, ${String(motoriArrivati)} arrivati in fondo.`);
console.log(`Case dove non si incassa, con la risposta giusta: ${String(nonSiIncassa)}.`);
await chiudi();
await capo.query("drop database eecard_memoria with (force)");
await capo.end();
// Lavori persi: risposte che non sono né «fatto» né un rifiuto previsto.
const persi = [...esiti].filter(([n, quanti]) => !/ (200|302|409|in-coda)$/.test(n) && n !== "foto da rifiutare 422" && !(n === "anteprima della ricevuta 404" && quanti === nonSiIncassa));
const ricevute = Math.max(...(tempi.get("incasso, con la ricevuta") ?? [Infinity]));
const passa = { acceso: stato.Running, "nessuno chiuso": chiusi === 0, "nessun lavoro perso": persi.length === 0, "ricevute entro 5 s": ricevute <= 5_000, [`sotto ${String(MASSIMO)} MB`]: alPicco.ferma < MASSIMO * MB };
console.log(`\nESITO ${Object.values(passa).every(Boolean) ? "PASSA" : "NON PASSA"}: ${Object.entries(passa).map(([k, v]) => `${k} ${v ? "sì" : "NO"}`).join(", ")}${persi.length ? ` (${JSON.stringify(persi)})` : ""}`);
process.exit(Object.values(passa).every(Boolean) ? 0 : 1);
