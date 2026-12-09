// Unione automatica delle proposte di Dependabot (ARCHITECTURE.md, «Verifica operativa», «Aggiornamenti»).
// Entrano da sole, quando tutti i controlli sono verdi, solo le versioni piccole e medie delle librerie
// dell'app; aspettano una sessione con gli agenti le versioni grandi, le librerie «0.x» e ogni proposta
// che tocca altro, compresi i file dei controlli. Nel dubbio aspetta: la regola sbaglia solo per prudenza.
// Gira su Node 22 senza librerie: i tipi si tolgono da sé. Le prove sono in app/tests/unione-dependabot.test.ts.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

export interface Proposta {
  autore: string;
  repository: string;
  repositoryTesta: string | null;
  ramoBase: string;
  aperta: boolean;
  commit: { autore: string | null; verificato: boolean; messaggio: string }[];
  file: string[];
}

export interface Aggiornamento {
  nome: string;
  versione: string;
  tipo: string;
}

export type Decisione = { unisci: true } | { unisci: false; motivo: string };

const DEPENDABOT = "dependabot[bot]";
const FILE_AMMESSI = new Set(["app/package.json", "app/package-lock.json"]);
const TIPI_AMMESSI = new Set(["version-update:semver-minor", "version-update:semver-patch"]);
const VERSIONE = /^\d+\.\d+\.\d+$/;

// Il blocco che Dependabot scrive in fondo al messaggio del commit:
// ---\nupdated-dependencies:\n- dependency-name: …\n  dependency-version: …\n  update-type: …\n...
// Si leggono solo le righe note; qualunque altra riga rende illeggibile tutto il blocco.
export function leggiAggiornamenti(messaggio: string): Aggiornamento[] | null {
  const righe = messaggio.replace(/\r\n/g, "\n").split("\n");
  const inizio = righe.indexOf("updated-dependencies:");
  if (inizio < 1 || righe[inizio - 1] !== "---") return null;
  const fine = righe.indexOf("...", inizio);
  if (fine < 0) return null;

  const voci: Partial<Aggiornamento>[] = [];
  for (const riga of righe.slice(inizio + 1, fine)) {
    const trovata = /^(- |  )([a-z-]+): (.+)$/.exec(riga);
    if (!trovata) return null;
    const [, rientro, chiave, grezzo] = trovata as unknown as [string, string, string, string];
    const valore = grezzo.replace(/^"(.*)"$/, "$1");
    if (rientro === "- ") {
      if (chiave !== "dependency-name") return null;
      voci.push({ nome: valore });
      continue;
    }
    const voce = voci.at(-1);
    if (!voce) return null;
    if (chiave === "dependency-version") voce.versione = valore;
    else if (chiave === "update-type") voce.tipo = valore;
    else if (chiave !== "dependency-type" && chiave !== "dependency-group") return null;
  }

  if (voci.length === 0) return null;
  const complete: Aggiornamento[] = [];
  for (const v of voci) {
    if (!v.nome || !v.versione || !v.tipo) return null;
    complete.push({ nome: v.nome, versione: v.versione, tipo: v.tipo });
  }
  return complete;
}

export function decidi(p: Proposta): Decisione {
  const aspetta = (motivo: string): Decisione => ({ unisci: false, motivo });

  if (p.autore !== DEPENDABOT) return aspetta(`la proposta è di ${p.autore}, non di Dependabot`);
  if (p.repositoryTesta !== p.repository) return aspetta("la proposta viene da un altro repository");
  if (p.ramoBase !== "main") return aspetta(`la proposta va verso ${p.ramoBase}, non verso main`);
  if (!p.aperta) return aspetta("la proposta non è aperta");

  if (p.commit.length !== 1) return aspetta(`la proposta ha ${p.commit.length} commit invece di uno`);
  const [commit] = p.commit as [Proposta["commit"][number]];
  if (commit.autore !== DEPENDABOT || !commit.verificato) {
    return aspetta("il commit non è di Dependabot con la firma verificata");
  }

  if (p.file.length === 0) return aspetta("la proposta non cambia nessun file");
  const altri = p.file.filter((f) => !FILE_AMMESSI.has(f));
  if (altri.length > 0) return aspetta(`la proposta cambia anche ${altri.join(", ")}`);

  const aggiornamenti = leggiAggiornamenti(commit.messaggio);
  if (!aggiornamenti) return aspetta("le versioni nel messaggio del commit non si leggono");

  for (const a of aggiornamenti) {
    if (!VERSIONE.test(a.versione)) return aspetta(`${a.nome}: versione ${a.versione} scritta in un modo che non conosco`);
    if (a.versione.startsWith("0.")) return aspetta(`${a.nome} ${a.versione} è una libreria 0.x`);
    if (!TIPI_AMMESSI.has(a.tipo)) {
      const grande = a.tipo === "version-update:semver-major";
      return aspetta(`${a.nome} ${a.versione}: ${grande ? "versione grande" : `aggiornamento ${a.tipo}`}`);
    }
  }
  return { unisci: true };
}

// --- Da qui in giù solo nel flusso di GitHub: legge la proposta con gh e attiva o spegne l'unione automatica.

function gh(argomenti: string[]): string {
  return execFileSync("gh", argomenti, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
}

function leggi<T>(percorso: string): T {
  return JSON.parse(gh(["api", percorso])) as T;
}

function leggiPagine<T>(percorso: string): T[] {
  const tutte: T[] = [];
  for (let pagina = 1; pagina <= 30; pagina++) {
    const parte = leggi<T[]>(`${percorso}?per_page=100&page=${String(pagina)}`);
    tutte.push(...parte);
    if (parte.length < 100) return tutte;
  }
  throw new Error("troppe pagine");
}

interface PullGitHub {
  state: string;
  user: { login: string };
  base: { ref: string };
  head: { repo: { full_name: string } | null };
  auto_merge: unknown;
}

interface CommitGitHub {
  author: { login: string } | null;
  commit: { message: string; verification: { verified: boolean } | null };
}

function principale(): void {
  const numero = process.env.NUMERO ?? "";
  const repository = process.env.REPOSITORY ?? "";
  if (!/^\d+$/.test(numero) || !/^[\w.-]+\/[\w.-]+$/.test(repository)) throw new Error("NUMERO o REPOSITORY mancanti");

  const pull = leggi<PullGitHub>(`repos/${repository}/pulls/${numero}`);
  const commit = leggiPagine<CommitGitHub>(`repos/${repository}/pulls/${numero}/commits`);
  const file = leggiPagine<{ filename: string; previous_filename?: string }>(`repos/${repository}/pulls/${numero}/files`);

  const decisione = decidi({
    autore: pull.user.login,
    repository,
    repositoryTesta: pull.head.repo?.full_name ?? null,
    ramoBase: pull.base.ref,
    aperta: pull.state === "open",
    commit: commit.map((c) => ({
      autore: c.author?.login ?? null,
      verificato: c.commit.verification?.verified === true,
      messaggio: c.commit.message,
    })),
    // Un file spostato conta anche con il nome vecchio, come nei controlli.
    file: file.flatMap((f) => (f.previous_filename ? [f.filename, f.previous_filename] : [f.filename])),
  });

  let esito: string;
  if (decisione.unisci) {
    gh(["pr", "merge", numero, "--repo", repository, "--auto", "--merge"]);
    esito = "Unione automatica attiva: la proposta entra da sola quando tutti i controlli sono verdi.";
  } else {
    if (pull.auto_merge) gh(["pr", "merge", numero, "--repo", repository, "--disable-auto"]);
    // Su una riga sola: un testo letto dalla proposta non diventa un comando del flusso («::…»).
    esito = `Aspetta una sessione con gli agenti: ${decisione.motivo.replace(/[\r\n]+/g, " ")}.`;
  }
  console.log(esito);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${esito}\n`);
}

if (import.meta.filename === process.argv[1]) principale();
