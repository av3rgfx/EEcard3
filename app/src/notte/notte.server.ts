import { sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { esitoDelCompito, giroDellaNotte as giri, type ESITI_DEL_COMPITO } from "../db/schema.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { rigaDelCompito, rigaDellErrore } from "../registro.server.ts";
import { canoniDelMese } from "./canoni.server.ts";
import { contabiliMaiUsate, fotoDeiFogli } from "./contabili.server.ts";
import { misureDelPilota } from "./misure.server.ts";

// Il lavoro notturno (pezzo 4, sessione 4a; ARCHITECTURE.md, «Lavori a orario» ed «Esiti della sessione 4a»; scelta L):
// un programma solo, «npm run notte», con un elenco di compiti. Ogni compito guarda cosa è dovuto fino a oggi e non è
// ancora fatto (così una notte saltata si recupera), lo fa nella sua transazione, e nella stessa transazione scrive il
// suo esito. Un compito che fallisce torna indietro per intero, scrive «errore» e non ferma gli altri. Un compito nuovo
// (promemoria delle bollette, file scaduti, firme) è una voce in più in COMPITI.

export type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];
// «quante» cose ha fatto; «lasciate» quelle dovute che aspettano un dato.
export type Compito = { nome: string; fai: (tx: Transazione, oggi: string) => Promise<{ quante: number; lasciate?: number }> };
export type EsitoDelCompito = { compito: string; esito: (typeof ESITI_DEL_COMPITO)[number]; quante: number; lasciate: number };

export const COMPITI: readonly Compito[] = [canoniDelMese, misureDelPilota, contabiliMaiUsate, fotoDeiFogli];

// Il numero del blocco consultivo di PostgreSQL: uno qualsiasi, purché sempre lo stesso e di nessun altro.
const BLOCCO = 20261221;

export async function giroDellaNotte(
  db: Database,
  oggi = oggiARoma(),
  compiti: readonly Compito[] = COMPITI,
): Promise<{ esito: "girato"; compiti: EsitoDelCompito[] } | { esito: "gia-in-corso" }> {
  // Il blocco vive su un collegamento tenuto da parte per tutto il giro: se il programma muore, cade con lui. Ferma il
  // secondo giro; i doppioni li impediscono comunque gli indici unici.
  const guardia = await db.$client.connect();
  let rotto = false;
  try {
    const { rows } = await guardia.query<{ preso: boolean }>("select pg_try_advisory_lock($1) as preso", [BLOCCO]);
    if (!rows[0]?.preso) return { esito: "gia-in-corso" };
    try {
      return { esito: "girato", compiti: await gira(db, oggi, compiti) };
    } finally {
      await guardia.query("select pg_advisory_unlock($1)", [BLOCCO]);
    }
  } catch (e) {
    rotto = true;
    throw e;
  } finally {
    // Dopo un errore il collegamento si chiude: il blocco, se c'era ancora, cade con lui.
    guardia.release(rotto);
  }
}

async function gira(db: Database, oggi: string, compiti: readonly Compito[]): Promise<EsitoDelCompito[]> {
  const [giro] = await db.insert(giri).values({ giorno: oggi }).returning({ id: giri.id });
  if (!giro) throw new Error("Il giro della notte non si scrive");
  const esiti: EsitoDelCompito[] = [];
  for (const compito of compiti) {
    let esito: EsitoDelCompito;
    try {
      esito = await db.transaction(async (tx) => {
        const { quante, lasciate = 0 } = await compito.fai(tx, oggi);
        const riuscito: EsitoDelCompito = { compito: compito.nome, esito: quante > 0 ? "fatto" : "niente-da-fare", quante, lasciate };
        await tx.insert(esitoDelCompito).values({ giroId: giro.id, ...riuscito });
        return riuscito;
      });
    } catch (e) {
      console.error(rigaDelCompito(compito.nome, e));
      esito = { compito: compito.nome, esito: "errore", quante: 0, lasciate: 0 };
      await db.insert(esitoDelCompito).values({ giroId: giro.id, ...esito });
    }
    esiti.push(esito);
  }
  await db.update(giri).set({ finitoIl: sql`clock_timestamp()` }).where(sql`${giri.id} = ${giro.id}`);
  return esiti;
}

// Per la pagina «salute»: il lavoro notturno è arrivato in fondo nelle ultime 36 ore (ARCHITECTURE.md, «Avvisi di
// guasto»). Un giro ogni 24 ore: 36 lasciano passare un ritardo, non una notte saltata.
export async function laNotteHaGirato(db: Database): Promise<boolean> {
  const { rows } = await db.execute<{ si: boolean }>(
    sql`select exists (select 1 from giro_della_notte where finito_il > now() - interval '36 hours') as si`,
  );
  return rows[0]?.si === true;
}

// Il sì o il no della pagina «salute»: il database risponde e la notte ha girato. Se il database non risponde è no; il
// perché resta nel registro, non nella pagina.
export async function inSalute(db: Database, richiesta: Request): Promise<boolean> {
  try {
    return await laNotteHaGirato(db);
  } catch (e) {
    console.error(rigaDellErrore(e, richiesta));
    return false;
  }
}
