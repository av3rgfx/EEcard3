import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, open, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as FlussoDiNode } from "node:stream/web";
import { sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { fila, TroppaAttesa } from "../fila.ts";
import { haLaPagina, TypstNonRiuscito } from "../typst.server.ts";
import type { Esecutore } from "./case.server.ts";
import { PAGINE_DELLA_CONTABILE, PESO_DELLA_CONTABILE, PRIMI_BYTE, rifiutoSubito, type Rifiuto, type RifiutoDellaFila } from "./contabile.ts";

// Un PDF che arriva da fuori: come si riceve, si controlla, si salva e si apre (pezzo 6, sessione 6e; ARCHITECTURE.md, «Esiti della sessione
// 6e»). Una lavorazione sola per tutte e due le contabili, quella di ƎE (contabile.server.ts) e quella di chi abita (sessione 7h,
// contabile-di-chi-abita.server.ts). Chi può caricarlo e chi può aprirlo lo decide chi chiama, prima. Una contabile fotografata passa di qui
// dopo che le sue foto sono diventate un PDF (sessione 7j, foto.server.ts).

// Chi lo manda. «banco»: chi lavora in agenzia, che nella fila passa davanti ai clienti (fila.ts).
export type Chi = { id: string; banco: boolean };
// Un file da controllare, riscrivere o salvare per volta, PDF o foto: l'app sta in 256 MB. Chi aspetta ha già il suo sul disco. Scalingo chiude
// una richiesta dopo un minuto: chi ha aspettato troppo legge prima la nostra frase, e a chi passa restano venti secondi per un lavoro di pochi.
export const ATTESA_MASSIMA_MS = 40_000;
const laFila = fila(1);
export const unaPerVolta = <Esito>(chi: Chi, lavoro: () => Promise<Esito>) => laFila(lavoro, { davanti: chi.banco, di: chi.id, alMassimoMs: ATTESA_MASSIMA_MS });
// Il file non sta mai intero in memoria, né arrivando né uscendo: la strada verso il database ne fa più copie, e con cinque da
// 20 MB caricate e dieci aperte insieme l'app si fermava (fine del pezzo 6).
const UN_PEZZO = 256 * 1024;
// La rete che cambia a metà (dal Wi-Fi al cellulare) qui sembra ancora aperta: senza un limite si aspettano minuti byte che non arrivano, e
// chi ha mandato il file legge «Controllo se è arrivata…» senza poter premere di nuovo. Lenta non è muta: a ogni pezzo si ricomincia.
const SILENZIO_MS = 15_000;
// E chi manda un byte ogni tanto non è mai muto: con cinque file ciascuno, quattro persone terrebbero tutti i posti dei clienti. Dopo il primo
// minuto un file deve essere arrivato ad almeno 50 KB al secondo, meno di un cellulare con poco segnale; uno piccolo in un minuto arriva
// comunque (sessione 7m).
const PRIMO_MINUTO_MS = 60_000;
const BYTE_AL_MS = 50;
// Quanti file stanno insieme sul disco, che è temporaneo e di tutti: cinque per persona, così una sola non lo riempie, e venti fra tutti i
// clienti, cioè 400 MB. Che una sola non faccia aspettare le altre lo fa la fila, che passa a turno. Chi lavora in agenzia ha solo il suo limite: i clienti non gli tolgono il posto. Oltre, si dice di no prima di
// leggere un byte (sessione 7j).
export const FILE_INSIEME = 5;
export const FILE_DEI_CLIENTI = 20;
const inArrivo: Chi[] = [];
export async function seCeNePosto<Esito>(chi: Chi, ricevi: () => Promise<Esito>): Promise<Esito | { esito: "rifiutata"; perche: RifiutoDellaFila }> {
  if (inArrivo.filter((c) => c.id === chi.id).length >= FILE_INSIEME) return { esito: "rifiutata", perche: "troppi-insieme" };
  if (!chi.banco && inArrivo.filter((c) => !c.banco).length >= FILE_DEI_CLIENTI) return { esito: "rifiutata", perche: "troppa-coda" };
  inArrivo.push(chi);
  try {
    return await ricevi();
  } catch (errore) {
    if (errore instanceof TroppaAttesa) return { esito: "rifiutata", perche: "troppa-coda" };
    throw errore;
  } finally {
    inArrivo.splice(inArrivo.indexOf(chi), 1);
  }
}
// Una cartella che apre solo l'app, tolta sempre.
export async function inUnaCartella<Esito>(lavoro: (cartella: string) => Promise<Esito>): Promise<Esito> {
  const cartella = await mkdtemp(path.join(tmpdir(), "connetto-contabile-"));
  try {
    return await lavoro(cartella);
  } finally {
    await rm(cartella, { recursive: true, force: true });
  }
}

// Il file già controllato. «aPezzi» lo porta nella transazione, da chiamare prima di bloccare qualcosa: sono fino a 20 MB. I pezzi si
// uniscono nel database, che ha la sua memoria (IL_CONTENUTO). «impronta»: del file com'è arrivato.
export type PdfDaSalvare = { impronta: string; aPezzi: (tx: Esecutore) => Promise<void> };
export const IL_CONTENUTO = sql`(select string_agg(contenuto, ''::bytea order by n) from pezzo_della_contabile)`;

// Quanto pesa ciò che è sul disco, e l'impronta di ciò che è arrivato.
export type Scritto = { peso: number; impronta: string };
// Il peso scritto nella richiesta; null: arriva a pezzi, e si saprà alla fine. Se non c'è né l'uno né l'altro, non c'è neanche un corpo.
export function pesoDichiarato(richiesta: Request): number | null {
  const peso = richiesta.headers.get("content-length");
  return peso === null && richiesta.headers.has("transfer-encoding") ? null : Number(peso);
}

// Ciò che arriva. «dichiarati»: il peso scritto nella richiesta, che può mancare o essere falso. Con «daFoto» il file si fa dalle foto già
// mandate, e il corpo non c'è; null: non sono sue, o non ci sono più.
export type Arriva = { chi: Chi; corpo: ReadableStream<Uint8Array> | null; dichiarati: number | null; daFoto: ((cartella: string, file: string) => Promise<Scritto | Rifiuto | null>) | null };

type NonSalvata = { esito: "rifiutata"; perche: Rifiuto } | { esito: "non-trovata" };
export async function conIlPdf<Esito>({ chi, corpo, dichiarati, daFoto }: Arriva, salva: (pdf: PdfDaSalvare) => Promise<Esito>): Promise<Esito | NonSalvata> {
  if (daFoto && dichiarati !== 0) return { esito: "rifiutata", perche: "mescolati" };
  if (dichiarati !== null && dichiarati > PESO_DELLA_CONTABILE) return { esito: "rifiutata", perche: "troppo-grande" };
  if (!daFoto && !corpo) return { esito: "rifiutata", perche: "non-pdf" };
  return seCeNePosto(chi, () =>
    inUnaCartella<Esito | NonSalvata>(async (cartella) => {
      const file = path.join(cartella, "contabile.pdf");
      const aPezzi = async (tx: Esecutore) => {
        await tx.execute(sql`create temp table pezzo_della_contabile (n integer, contenuto bytea) on commit drop`);
        let n = 0;
        for await (const pezzo of createReadStream(file, { highWaterMark: UN_PEZZO })) await tx.execute(sql`insert into pezzo_della_contabile values (${n++}, ${pezzo})`);
      };
      const arrivato = !daFoto && corpo ? await scrivi(corpo, file) : null;
      const daFuori = arrivato && (await rifiutoDaVedere(file, arrivato.peso));
      if (daFuori) return { esito: "rifiutata", perche: daFuori };
      // Un turno solo, anche per unire le foto: chi ha aspettato non torna in fondo alla fila per salvare.
      return unaPerVolta(chi, async () => {
        const scritto = arrivato ?? (daFoto && (await daFoto(cartella, file)));
        if (!scritto) return { esito: "non-trovata" };
        if (typeof scritto === "string") return { esito: "rifiutata", perche: scritto };
        const perche = (arrivato ? null : await rifiutoDaVedere(file, scritto.peso)) ?? (await rifiutoDaDentro(file, arrivato !== null));
        return perche ? { esito: "rifiutata", perche } : salva({ impronta: scritto.impronta, aPezzi });
      });
    }),
  );
}
// Senza aprirlo: il peso, come comincia e come finisce.
const rifiutoDaVedere = async (file: string, peso: number): Promise<Rifiuto | null> => rifiutoSubito(peso, await pezzoDi(file, 0)) ?? ((await finisce(file, peso)) ? null : "non-si-apre");

// Quanti byte sono arrivati davvero, e la loro impronta. Il corpo si scrive sul disco man mano, contando: oltre il massimo, o se non arriva
// più niente o quasi, si smette di leggere.
export async function scrivi(corpo: ReadableStream<Uint8Array>, file: string): Promise<Scritto> {
  let peso = 0;
  const inizio = performance.now();
  const conto = createHash("sha256");
  const silenzio = new AbortController();
  const attesa = setTimeout(() => {
    silenzio.abort();
  }, SILENZIO_MS);
  try {
    await pipeline(
      Readable.fromWeb(corpo as FlussoDiNode<Uint8Array>),
      async function* finoAlMassimo(pezzi: AsyncIterable<Uint8Array>) {
        for await (const pezzo of pezzi) {
          attesa.refresh();
          peso += pezzo.length;
          if (performance.now() - inizio > PRIMO_MINUTO_MS + peso / BYTE_AL_MS) silenzio.abort();
          if (peso > PESO_DELLA_CONTABILE) return;
          conto.update(pezzo);
          yield pezzo;
        }
      },
      createWriteStream(file, { mode: 0o600 }),
      { signal: silenzio.signal },
    );
  } finally {
    clearTimeout(attesa);
  }
  return { peso, impronta: conto.digest("hex") };
}

export async function pezzoDi(file: string, da: number, quanti = PRIMI_BYTE): Promise<Uint8Array> {
  const aperto = await open(file);
  try {
    const { buffer, bytesRead } = await aperto.read(new Uint8Array(quanti), 0, quanti, da);
    return buffer.subarray(0, bytesRead);
  } finally {
    await aperto.close();
  }
}
// Scaricato a metà, chi lo apre lo «ripara» e mostra le pagine che trova. Un PDF finisce con questa parola, entro gli ultimi 1024 byte: dopo,
// certe banche lasciano spazi, a capo o zeri, che non contano.
const A_VUOTO = new Set([0, 9, 10, 12, 13, 32]);
async function finisce(file: string, peso: number): Promise<boolean> {
  let fine = peso;
  while (fine > 0) {
    const da = Math.max(0, fine - UN_PEZZO);
    const ultimo = (await pezzoDi(file, da, fine - da)).findLastIndex((byte) => !A_VUOTO.has(byte));
    fine = da + ultimo + 1;
    if (ultimo >= 0) break;
  }
  const inizio = Math.max(0, fine - PRIMI_BYTE);
  return Buffer.from(await pezzoDi(file, inizio, fine - inizio)).includes("%%EOF");
}

// Se il tempo finisce la colpa è del file solo quando il file è suo («arrivato»): chi ha mandato delle foto non ha un PDF da scaricare di nuovo.
async function rifiutoDaDentro(file: string, arrivato: boolean): Promise<Rifiuto | null> {
  try {
    if (!(await haLaPagina(file, 1))) return "non-si-apre";
    return (await haLaPagina(file, PAGINE_DELLA_CONTABILE + 1)) ? "troppe-pagine" : null;
  } catch (errore) {
    if (arrivato && errore instanceof TypstNonRiuscito && errore.code === "TYPST_TEMPO") {
      // Chi l'ha mandato lo legge, ma se rallenta il server si deve vedere anche nei registri.
      console.error(`Un PDF arrivato da fuori non si è aperto in tempo: codice=${errore.code}`);
      return "ci-mette-troppo";
    }
    throw errore;
  }
}

// --- Un PDF salvato, per chi lo può aprire. Si legge a pezzi, uno per volta, e due alla volta fra tutti quelli che aprono: dieci aperture
// insieme non tengono in memoria né dieci file da 20 MB né le copie di dieci pezzi. Un pezzo è grande come quelli che arrivano: con 1 MB le sue
// copie in viaggio pesavano fino a 40 MB in più (sessione 7j). Un file fino a 1 MB, cioè quasi tutti, i suoi pezzi li ha con una richiesta sola.
const dueAllaVolta = fila(2);
const IN_UNA_VOLTA = 1024 * 1024;
// «nome»: lo sceglie Connetto, mai chi ha caricato il file.
export function rispostaConIlPdf(db: Database, { tabella, id, peso, nome }: { tabella: "contabile_della_consegna" | "contabile_di_chi_abita"; id: string; peso: number; nome: string }): Response {
  let da = 1;
  const passo = peso <= IN_UNA_VOLTA ? IN_UNA_VOLTA : UN_PEZZO;
  const corpo = new ReadableStream<Uint8Array>(
    {
      async pull(strada) {
        const { rows } = await dueAllaVolta(() =>
          db.execute<{ pezzo: Buffer }>(sql`
            select substring(contenuto from qui for ${UN_PEZZO}::integer) as pezzo
            from ${sql.identifier(tabella)} cross join generate_series(${da}::integer, ${Math.min(da + passo - 1, peso)}::integer, ${UN_PEZZO}::integer) qui where id = ${id} order by qui`),
        );
        for (const { pezzo } of rows) strada.enqueue(new Uint8Array(pezzo));
        da += passo;
        if (da > peso) strada.close();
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
      "Content-Disposition": `inline; filename="${nome}.pdf"`,
      "Content-Length": String(peso),
    },
  });
}
