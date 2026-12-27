import { createHash } from "node:crypto";
import { copyFile, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { sql, type SQL } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { TroppaAttesa } from "../fila.ts";
import { nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { lancia, NON_PARTITO, PRIMA_LUI, SHELL } from "../programmi.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import { PAGINE_FOTOGRAFATE, unisciLeFoto } from "../typst.server.ts";
import { UUID } from "./case.server.ts";
import { PESO_DELLA_CONTABILE, type Rifiuto } from "./contabile.ts";
import { DELLA_FILA_CON_LE_FOTO, DELLE_FOTO, FOTO_AL_GIORNO, FOTO_DI_UN_DOCUMENTO, INIZIO_DELLA_FOTO, rifiutoDaVedere, type RifiutoDellaFoto } from "./foto.ts";
import { inUnaCartella, pesoDichiarato, pezzoDi, scrivi, seCeNePosto, unaPerVolta, type Arriva, type Chi, type Scritto } from "./pdf-da-fuori.server.ts";

// Una contabile fotografata (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»). Le foto arrivano una alla volta: ciascuna si
// riscrive subito, in un programma a parte che si apre e si chiude, e aspetta le altre. Poi diventano un PDF solo, che da lì in avanti è un PDF
// come gli altri (pdf-da-fuori.server.ts). Vale per la contabile di chi abita e per quella di ƎE. Dentro l'app una foto non si apre mai.

// Di chi sono: di chi abita, o di chi lavora in agenzia. Solo lui le unisce.
export type DiChi = { personaId: string } | { daLavoroId: string };
const chiE = (di: DiChi): Chi => ("personaId" in di ? { id: di.personaId, banco: false } : { id: di.daLavoroId, banco: true });
const SUE = (di: DiChi): SQL => ("personaId" in di ? sql`g.persona_id = ${di.personaId}` : sql`g.da_lavoro_id = ${di.daLavoroId}`);

// Nei registri va solo il codice, come per Typst.
export class FotoNonRiscritta extends Error {
  readonly code: "FOTO_AVVIO" | "FOTO_USCITA" | "FOTO_TEMPO";
  constructor(perche: FotoNonRiscritta["code"]) {
    super("La foto non si è potuta riscrivere");
    this.name = "FotoNonRiscritta";
    this.code = perche;
  }
}
const PROGRAMMA = "foto/riscrivi.js";
const NON_SI_APRE = 3;
// Il programma più piccolo che Node sa fare: poca memoria sua, e un filo solo. Con questi una foto da 2000 × 2000 ne prende circa 53 MB, e senza 84.
const MAGRO = ["--max-old-space-size=32", "--max-semi-space-size=1", "--single-threaded", "--v8-pool-size=0"];
const UN_FILO_SOLO = { UV_THREADPOOL_SIZE: "1", MALLOC_ARENA_MAX: "1" };
// True se l'ha riscritta, false se la foto non si apre. Se è il programma a non farcela, l'errore passa a chi chiama: non è colpa della foto.
async function riscrivi(arrivata: string, scritta: string): Promise<boolean> {
  const programma = process.env.CONNETTO_FOTO ?? path.resolve(PROGRAMMA);
  const finito = await lancia({
    comando: SHELL,
    argomenti: ["-c", `${PRIMA_LUI} exec "$0" "$@"`, process.execPath, ...MAGRO, programma, arrivata, scritta],
    ambiente: UN_FILO_SOLO,
    sorgente: null,
    posto: "foto",
  });
  if (finito.esito === "mai-partito") throw new TroppaAttesa();
  if (finito.esito === "tempo") throw new FotoNonRiscritta("FOTO_TEMPO");
  if (finito.esito === "non-partito" || NON_PARTITO.includes(finito.codice ?? 0)) throw new FotoNonRiscritta("FOTO_AVVIO");
  if (finito.codice === NON_SI_APRE) return false;
  if (finito.codice !== 0) throw new FotoNonRiscritta("FOTO_USCITA");
  return true;
}

export type EsitoDellaFoto = { esito: "pronta"; id: string } | { esito: "rifiutata"; perche: RifiutoDellaFoto } | { esito: "non-trovata" };
// Se può mandarne per quella casa l'ha già deciso chi chiama.
export async function riceviUnaFoto(db: Database, di: DiChi, casaId: string, { corpo, dichiarati }: Pick<Arriva, "corpo" | "dichiarati">, adesso = new Date()): Promise<EsitoDellaFoto> {
  if (dichiarati !== null && dichiarati > PESO_DELLA_CONTABILE) return { esito: "rifiutata", perche: "foto-troppo-grande" };
  if (!corpo) return { esito: "rifiutata", perche: "non-foto" };
  const { rows } = await db.execute<{ oggi: number }>(sql`
    select count(*)::integer as oggi from pagina_fotografata g where ${SUE(di)} and (g.inviata_il at time zone 'Europe/Rome')::date = ${oggiARoma(adesso)}::date`);
  if ((rows[0]?.oggi ?? 0) >= FOTO_AL_GIORNO["personaId" in di ? "cliente" : "lavoro"]) return { esito: "rifiutata", perche: "troppe-oggi" };
  return seCeNePosto(chiE(di), () =>
    inUnaCartella<EsitoDellaFoto>(async (cartella) => {
      const [arrivata, scritta] = [path.join(cartella, "arrivata"), path.join(cartella, "scritta.jpg")];
      const { peso, impronta } = await scrivi(corpo, arrivata);
      if (peso > PESO_DELLA_CONTABILE) return { esito: "rifiutata", perche: "foto-troppo-grande" };
      const perche = rifiutoDaVedere(await pezzoDi(arrivata, 0, INIZIO_DELLA_FOTO));
      if (perche) return { esito: "rifiutata", perche };
      return unaPerVolta(chiE(di), async () => {
        if (!(await riscrivi(arrivata, scritta))) return { esito: "rifiutata", perche: "non-si-prepara" };
        const id = crypto.randomUUID();
        const [persona, lavoro] = "personaId" in di ? [di.personaId, null] : [null, di.daLavoroId];
        await db.execute(sql`
          insert into pagina_fotografata (id, casa_id, agenzia_id, persona_id, da_lavoro_id, inviata_il, contenuto, impronta)
          select ${id}, c.id, c.agenzia_id, ${persona}::uuid, ${lavoro}::uuid, ${adesso.toISOString()}::timestamptz, ${await readFile(scritta)}, ${impronta} from casa c where c.id = ${casaId}`);
        return { esito: "pronta", id };
      });
    }),
  );
}

// La risposta a chi la manda: il numero, o che cosa non va. «riprova»: la foto è buona e mancava solo il posto, quindi la pagina la rimanda da
// sola; se no è questa foto a non andare, o per oggi sono finite. La frase è per chi legge, e la pagina non ci guarda dentro (sessione 7k).
const NIENTE_CACHE = { "Cache-Control": "no-store" };
export async function rispostaPerUnaFoto(richiesta: Request, ricevi: (corpo: Request["body"], dichiarati: number | null) => Promise<EsitoDellaFoto>): Promise<Response> {
  try {
    const esito = await ricevi(richiesta.body, pesoDichiarato(richiesta));
    if (esito.esito === "non-trovata") return nonTrovata();
    if (esito.esito === "rifiutata") return Response.json({ rifiuto: { ...DELLE_FOTO, ...DELLA_FILA_CON_LE_FOTO }[esito.perche], riprova: esito.perche in DELLA_FILA_CON_LE_FOTO }, { status: 422, headers: NIENTE_CACHE });
    return Response.json({ id: esito.id }, { headers: NIENTE_CACHE });
  } catch (errore) {
    if (errore instanceof Response) throw errore;
    // La rete è caduta a metà, o la foto non si è potuta riscrivere: non è colpa della foto, e non si salva niente.
    console.error(rigaDellErrore(errore, richiesta));
    return new Response(null, { status: 503, headers: NIENTE_CACHE });
  }
}

// Il PDF fatto con le foto già mandate, per conIlPdf. Se anche una sola non c'è, non è sua o è di un'altra casa, è come se non ci fosse nessuna:
// non si dice quale. L'impronta: di una foto sola la sua, di più foto quella delle loro impronte in fila.
export const daLePagine = (db: Database, di: DiChi, casaId: string, pagine: string[] | null): Arriva["daFoto"] =>
  pagine &&
  (async (cartella: string, file: string): Promise<Scritto | Rifiuto | null> => {
    if (pagine.length > FOTO_DI_UN_DOCUMENTO) return "troppe-foto";
    if (!pagine.every((id) => UUID.test(id))) return null;
    const impronte: string[] = [];
    for (const [n, id] of pagine.entries()) {
      const { rows } = await db.execute<{ contenuto: Buffer; impronta: string }>(sql`select g.contenuto, g.impronta from pagina_fotografata g where g.id = ${id} and g.casa_id = ${casaId} and ${SUE(di)}`);
      if (!rows[0]) return null;
      impronte.push(rows[0].impronta);
      await writeFile(path.join(cartella, `${String(n + 1)}.jpg`), rows[0].contenuto, { mode: 0o600 });
    }
    await copyFile(PAGINE_FOTOGRAFATE, path.join(cartella, path.basename(PAGINE_FOTOGRAFATE)));
    await unisciLeFoto(cartella, pagine.length, file);
    const impronta = impronte.length === 1 && impronte[0] ? impronte[0] : createHash("sha256").update(impronte.join("\n")).digest("hex");
    return { peso: (await stat(file)).size, impronta };
  });
