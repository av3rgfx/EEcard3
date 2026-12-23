import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { comeImmagine, componi } from "../typst.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import { parteDellAgenzia } from "./persone.server.ts";
import type { NumeroDellaRicevuta } from "./incasso.ts";
import { fileDi, inParole, type DatiDellaRicevuta, type FileDellaRicevuta } from "./ricevuta.ts";

// I file della ricevuta (pezzo 5, sessione 5c; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione 5c»; scelte
// dell'agente H, I e M del ticket .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md): il foglio da stampare e
// il PDF da scaricare nascono nella transazione dell'incasso (incasso.server.ts), si salvano una volta e da lì in poi si
// leggono soltanto. Che cosa c'è scritto è in ricevuta.ts, com'è impaginato in ricevute/ricevuta.typ.

const MODELLO = "ricevuta.typ";
// L'anteprima a schermo: 744 punti di larghezza, il doppio di come si vede.
const PPI_DELL_ANTEPRIMA = 90;

// Ciò che non viene dall'incasso, com'è oggi: i dati di ƎE, chi paga con il suo ruolo, di chi è la casa e dov'è.
export type Intestazione = Pick<DatiDellaRicevuta, "agenzia" | "chiPaga" | "proprietari" | "casa">;
export async function intestazione(
  db: Esecutore,
  operatore: Operatore,
  di: { casaId: string; personaId: string | null; societaId: string | null },
  oggi: string,
): Promise<Intestazione> {
  const parte = sql`json_build_object('chi', parte.chi, 'societa', parte.societa_id is not null, 'forma', (select p.forma from persona p where p.id = parte.persona_id))`;
  const [riga] = (
    await db.execute<Intestazione>(sql`
      select json_build_object('ragioneSociale', g.ragione_sociale, 'partitaIva', g.partita_iva, 'sede', g.sede, 'banco', g.indirizzo) as agenzia,
        json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'cap', c.cap, 'comune', c.comune) as casa,
        (select ${parte} from (values (${di.personaId}::uuid, ${di.societaId}::uuid)) x(persona_id, societa_id)
          cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte) as "chiPaga",
        (select coalesce(json_agg(${parte} order by coalesce(parte.cognome, parte.ragione_sociale), parte.nome, x.id), '[]')
          from proprieta x cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
          where x.casa_id = c.id and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)) as proprietari
      from casa c join agenzia g on g.id = c.agenzia_id
      where c.id = ${di.casaId} and c.agenzia_id = ${operatore.agenziaId}`)
  ).rows;
  if (!riga) throw new Error("La casa di questa ricevuta non c'è");
  return riga;
}

// I suoi file, insieme. Se uno non riesce non c'è nemmeno l'altro: l'errore ferma la transazione di chi chiama.
export const preparaIFile = (dati: DatiDellaRicevuta, quando: Date): Promise<{ tipo: FileDellaRicevuta; contenuto: Buffer }[]> =>
  Promise.all(fileDi(dati.numero).map(async (tipo) => ({ tipo, contenuto: await componi({ modello: MODELLO, dati: inParole(dati, tipo), quando }) })));

// Il foglio prima di registrare, o la copia di una ricevuta di carta: lo stesso modello, senza l'ora.
export const anteprimaDelFoglio = (dati: Omit<DatiDellaRicevuta, "registrataIl">) =>
  componi({ modello: MODELLO, dati: inParole({ ...dati, registrataIl: null }, fileDi(dati.numero)[0] ?? "pdf"), immagine: { ppi: PPI_DELL_ANTEPRIMA } });

// E dopo: il foglio salvato, in piccolo. Non si rifà dai dati, che intanto possono essere cambiati.
export const foglioInPiccolo = (foglio: Buffer) => comeImmagine(foglio, PPI_DELL_ANTEPRIMA);

// Un file salvato, solo della stessa agenzia: di chi ci lavora, o della ricevuta che il guardiano ha già dato a un cliente
// (sessione 5d). Null se non c'è o non è sua: la risposta è la stessa.
export async function fileDellaRicevuta(
  db: Database,
  operatore: Pick<Operatore, "agenziaId">,
  ricevutaId: string,
  // Più di uno: il primo che c'è, prima il foglio.
  ...tipi: FileDellaRicevuta[]
): Promise<({ contenuto: Buffer } & NumeroDellaRicevuta) | null> {
  if (!UUID.test(ricevutaId)) return null;
  const { rows } = await db.execute<{ contenuto: Buffer } & NumeroDellaRicevuta>(sql`
    select f.contenuto, r.numero, r.anno, r.carta, r.blocchetto from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id
    where r.id = ${ricevutaId} and r.agenzia_id = ${operatore.agenziaId} and f.tipo = any(${sql.param(tipi)}::text[])
    order by f.tipo limit 1`);
  return rows[0] ?? null;
}

// Mai nella cache: dentro ci sono nomi, indirizzi e importi, e il computer del banco è di tutti. Un PDF si apre nel browser,
// con il nome che avrà se lo si salva; senza nome è un'immagine per la pagina.
export const rispostaConIlFile = (contenuto: Buffer, { nome }: { nome?: string } = {}) =>
  new Response(new Uint8Array(contenuto), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": nome ? "application/pdf" : "image/png",
      "X-Content-Type-Options": "nosniff",
      ...(nome && { "Content-Disposition": `inline; filename="${nome}"` }),
    },
  });
