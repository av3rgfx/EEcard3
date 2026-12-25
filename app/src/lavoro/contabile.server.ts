import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as FlussoDiNode } from "node:stream/web";
import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { fila } from "../fila.ts";
import { haLaPagina } from "../typst.server.ts";
import { UUID } from "./case.server.ts";
import { PAGINE_DELLA_CONTABILE, PESO_DELLA_CONTABILE, PRIMI_BYTE, rifiutoSubito, type GiaIn, type Rifiuto } from "./contabile.ts";

// La contabile che arriva da fuori (pezzo 6, sessione 6e; ARCHITECTURE.md, «Esiti della sessione 6e»). Si carica appena Sara la
// sceglie, prima di registrare: così un file sbagliato si scopre subito, e «Registra la consegna» manda solo il suo numero.
// Da lì in poi non cambia (migrazione 0030); una che non è servita la toglie il lavoro notturno (contabili.server.ts).

export type EsitoDellaContabile = { esito: "caricata"; id: string; giaIn: GiaIn | null } | { esito: "rifiutata"; perche: Rifiuto } | { esito: "non-trovata" };

// Una contabile da controllare o da salvare per volta: l'app sta in 256 MB. Chi aspetta ha già la sua sul disco.
const unaPerVolta = fila(1);
// Il file non sta mai intero in memoria, né arrivando né uscendo: la strada verso il database ne fa più copie, e con cinque da
// 20 MB caricate e dieci aperte insieme l'app si fermava (fine del pezzo 6).
const PEZZO_CHE_ARRIVA = 256 * 1024;

// «dichiarati»: il peso scritto nella richiesta, che può mancare o essere falso. Il corpo si scrive sul disco man mano, contando.
export async function riceviLaContabile(
  db: Database,
  operatore: Operatore,
  casaId: string,
  corpo: ReadableStream<Uint8Array> | null,
  dichiarati: number | null,
): Promise<EsitoDellaContabile> {
  if (!UUID.test(casaId)) return { esito: "non-trovata" };
  const { rows } = await db.execute(sql`select 1 from casa where id = ${casaId} and agenzia_id = ${operatore.agenziaId}`);
  if (rows.length === 0) return { esito: "non-trovata" };
  if (dichiarati !== null && dichiarati > PESO_DELLA_CONTABILE) return { esito: "rifiutata", perche: "troppo-grande" };
  if (!corpo) return { esito: "rifiutata", perche: "non-pdf" };

  const cartella = await mkdtemp(path.join(tmpdir(), "connetto-contabile-"));
  try {
    const file = path.join(cartella, "contabile.pdf");
    const peso = await scrivi(corpo, file);
    const perche = rifiutoSubito(peso, await inizioDi(file)) ?? (await unaPerVolta(() => rifiutoDaDentro(file)));
    if (perche) return { esito: "rifiutata", perche };
    const id = crypto.randomUUID();
    // I pezzi si uniscono nel database, che ha la sua memoria.
    await unaPerVolta(() =>
      db.transaction(async (tx) => {
        await tx.execute(sql`create temp table pezzo_della_contabile (n integer, contenuto bytea) on commit drop`);
        let n = 0;
        for await (const pezzo of createReadStream(file, { highWaterMark: PEZZO_CHE_ARRIVA })) await tx.execute(sql`insert into pezzo_della_contabile values (${n++}, ${pezzo})`);
        await tx.execute(sql`
          insert into contabile_della_consegna (id, casa_id, agenzia_id, da_lavoro_id, contenuto)
          select ${id}, ${casaId}, ${operatore.agenziaId}, ${operatore.accountDiLavoroId}, string_agg(contenuto, ''::bytea order by n) from pezzo_della_contabile`);
      }),
    );
    return { esito: "caricata", id, giaIn: await eGiaIn(db, operatore, id) };
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
}

// Lo stesso file, byte per byte, in una consegna già registrata dell'agenzia: di solito è il PDF del mese scorso, scelto per
// sbaglio. Si dice e non si ferma: un bonifico solo può pagare due case (fine del pezzo 6).
async function eGiaIn(db: Database, operatore: Operatore, id: string): Promise<GiaIn | null> {
  const { rows } = await db.execute<GiaIn>(sql`
    select c.via, c.civico, c.interno, c.comune, u.giorno, r.numero, r.anno
    from contabile_della_consegna nuova join contabile_della_consegna b on b.impronta = nuova.impronta and b.agenzia_id = nuova.agenzia_id
      join consegna u on u.id = b.consegna_id join casa c on c.id = u.casa_id left join ricevuta r on r.consegna_id = u.id
    where nuova.id = ${id} and nuova.agenzia_id = ${operatore.agenziaId} order by u.registrata_il desc limit 1`);
  return rows[0] ?? null;
}

// Quanti byte sono arrivati davvero. Oltre il massimo si smette di leggere.
async function scrivi(corpo: ReadableStream<Uint8Array>, file: string): Promise<number> {
  let peso = 0;
  await pipeline(
    Readable.fromWeb(corpo as FlussoDiNode<Uint8Array>),
    async function* finoAlMassimo(pezzi: AsyncIterable<Uint8Array>) {
      for await (const pezzo of pezzi) {
        peso += pezzo.length;
        if (peso > PESO_DELLA_CONTABILE) return;
        yield pezzo;
      }
    },
    createWriteStream(file, { mode: 0o600 }),
  );
  return peso;
}

async function inizioDi(file: string): Promise<Uint8Array> {
  const aperto = await open(file);
  try {
    const { buffer, bytesRead } = await aperto.read(new Uint8Array(PRIMI_BYTE), 0, PRIMI_BYTE, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await aperto.close();
  }
}

async function rifiutoDaDentro(file: string): Promise<Rifiuto | null> {
  if (!(await haLaPagina(file, 1))) return "non-si-apre";
  return (await haLaPagina(file, PAGINE_DELLA_CONTABILE + 1)) ? "troppe-pagine" : null;
}

// --- La contabile di una consegna, per chi la può aprire: chi lavora nella sua agenzia, o chi ha la ricevuta di quella consegna
// dal guardiano. Si legge a pezzi, uno per volta, e due alla volta fra tutti quelli che aprono: dieci aperture insieme non
// tengono in memoria né dieci file da 20 MB né le copie di dieci pezzi.
const PEZZO = 1024 * 1024;
const dueAllaVolta = fila(2);
export async function rispostaConLaContabile(db: Database, { agenziaId }: Pick<Operatore, "agenziaId">, ricevutaId: string): Promise<Response | null> {
  if (!UUID.test(ricevutaId)) return null;
  const [riga] = (
    await db.execute<{ id: string; peso: number; numero: number; anno: number }>(sql`
      select b.id, octet_length(b.contenuto) as peso, r.numero, r.anno from ricevuta r join contabile_della_consegna b on b.consegna_id = r.consegna_id
      where r.id = ${ricevutaId} and r.agenzia_id = ${agenziaId}`)
  ).rows;
  if (!riga) return null;
  let da = 1;
  const corpo = new ReadableStream<Uint8Array>(
    {
      async pull(strada) {
        const { rows } = await dueAllaVolta(() => db.execute<{ pezzo: Buffer }>(sql`select substring(contenuto from ${da}::integer for ${PEZZO}::integer) as pezzo from contabile_della_consegna where id = ${riga.id}`));
        if (rows[0]) strada.enqueue(new Uint8Array(rows[0].pezzo));
        da += PEZZO;
        if (da > riga.peso) strada.close();
      },
    },
    // Niente in anticipo: chi chiede solo le intestazioni (HEAD) non legge il file.
    { highWaterMark: 0 },
  );
  return new Response(corpo, {
    headers: {
      "Cache-Control": "no-store",
      // Lo diciamo noi, e il browser non prova a indovinare: un file che viene da fuori non diventa mai una pagina. Le altre due
      // valgono anche se un programma lo aprisse come tale: nessuno script, e nessun altro sito lo mette dentro una sua pagina.
      // Senza «sandbox»: i Safari di prima del 2025 con quello non aprono i PDF (bugs.webkit.org 284594).
      "Content-Type": "application/pdf",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "script-src 'none'; frame-ancestors 'none'",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Content-Disposition": `inline; filename="Contabile-della-consegna-${String(riga.numero)}-${String(riga.anno)}.pdf"`,
      "Content-Length": String(riga.peso),
    },
  });
}
