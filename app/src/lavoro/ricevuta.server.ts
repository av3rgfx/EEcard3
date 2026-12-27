import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { fila } from "../fila.ts";
import { mentreIlBancoRegistra } from "../programmi.server.ts";
import { comeImmagine, componi, TypstNonRiuscito } from "../typst.server.ts";
import { UUID, type Esecutore } from "./case.server.ts";
import { parteDellAgenzia } from "./persone.server.ts";
import type { NumeroDellaRicevuta } from "./incasso.ts";
import { cheNonSiStampa, FILE_DELLA_RICEVUTA, fileDi, inParole, type DatiDellaRicevuta, type FileDellaRicevuta, type ParteInRicevuta } from "./ricevuta.ts";
import { inParole as laConsegnaInParole, type DatiDellaConsegna } from "./ricevuta-della-consegna.ts";
import { mentreSiRegistra } from "./una-volta-sola.server.ts";

// I file della ricevuta (pezzo 5, sessione 5c; PRODUCT.md §10.3; ARCHITECTURE.md, «Esiti della sessione 5c»; scelte
// dell'agente H, I e M del ticket .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md): il foglio da stampare e
// il PDF da scaricare nascono nella transazione dell'incasso (incasso.server.ts), si salvano una volta e da lì in poi si
// leggono soltanto. Che cosa c'è scritto è in ricevuta.ts, com'è impaginato in ricevute/ricevuta.typ. Dalla sessione 6c fa
// lo stesso la consegna (consegna.server.ts, ricevuta-della-consegna.ts e ricevute/consegna.typ).
type Documento = { modello: string; parole: (uso: FileDellaRicevuta) => object; tipi: readonly FileDellaRicevuta[] };
export const ricevutaDelCanone = (dati: DatiDellaRicevuta): Documento => ({ modello: "ricevuta.typ", parole: (uso) => inParole(dati, uso), tipi: fileDi(dati.numero) });
export const ricevutaDellaConsegna = (dati: DatiDellaConsegna): Documento => ({ modello: "consegna.typ", parole: (uso) => laConsegnaInParole(dati, uso), tipi: dati.conferma ? ["confermata"] : FILE_DELLA_RICEVUTA });

// L'anteprima a schermo: 744 punti di larghezza, il doppio di come si vede.
const PPI_DELL_ANTEPRIMA = 90;

// Quanti incassi e consegne insieme tengono un collegamento al database, dei dieci che l'app ha (src/db.server.ts). Il
// numero della ricevuta li mette comunque in fila, e chi ha il numero aspetta i suoi due file: senza questo limite, con
// Typst fermo il banco pieno li occuperebbe tutti, e si fermerebbero anche le pagine dei clienti. Il «Ricevuto» dei clienti ha
// la sua fila: molti premuti insieme non fanno aspettare chi sta al banco (fine del pezzo 6). E solo il banco ferma le foto: con «Ricevuto»
// un cliente fermerebbe quelle degli altri.
const quattro = fila(4);
const alBanco = <Esito>(registra: () => Promise<Esito>) => mentreIlBancoRegistra(() => quattro(registra));
export const deiClienti = fila(2);

// Registra «modulo» con la sua ricevuta: in fila con gli altri e, se la ricevuta non si fa, non è registrato niente. La
// transazione è già tornata indietro, e il numero è ancora libero. «nonSiStampa»: il carattere che la ferma ogni volta, in un
// nome o un indirizzo già salvato; null se vale la pena di riprovare.
export type SenzaRicevuta = { esito: "senza-ricevuta"; errore: TypstNonRiuscito; nonSiStampa: string | null };
export async function conLaSuaRicevuta<Esito>(modulo: string, registra: () => Promise<Esito>, inFila = alBanco): Promise<Esito | SenzaRicevuta> {
  try {
    return await mentreSiRegistra(modulo, () => inFila(registra));
  } catch (errore) {
    if (errore instanceof TypstNonRiuscito) return { esito: "senza-ricevuta", errore, nonSiStampa: errore.nonSiStampa };
    throw errore;
  }
}

// Chi registra, com'è scritto sulla ricevuta.
export const nomeDi = (operatore: Operatore) => `${operatore.nome} ${operatore.cognome}`;

// Ciò che non viene dall'incasso o dalla consegna, com'è oggi: i dati di ƎE, chi paga o chi riceve con la sua forma, di chi è
// la casa e dov'è. «indicata»: chi possiede ed è anche chi riceve.
export type Intestazione = Pick<DatiDellaRicevuta, "agenzia" | "casa"> & { parte: ParteInRicevuta; proprietari: DatiDellaConsegna["proprietari"] };
export async function intestazione(
  db: Esecutore,
  operatore: Operatore,
  di: { casaId: string; personaId: string | null; societaId: string | null },
  oggi: string,
): Promise<Intestazione> {
  const CHI = sql`'chi', parte.chi, 'societa', parte.societa_id is not null, 'forma', (select p.forma from persona p where p.id = parte.persona_id)`;
  const [riga] = (
    await db.execute<Intestazione>(sql`
      select json_build_object('ragioneSociale', g.ragione_sociale, 'partitaIva', g.partita_iva, 'sede', g.sede, 'banco', g.indirizzo) as agenzia,
        json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'cap', c.cap, 'comune', c.comune) as casa,
        (select json_build_object(${CHI}) from (values (${di.personaId}::uuid, ${di.societaId}::uuid)) x(persona_id, societa_id)
          cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte) as parte,
        (select coalesce(json_agg(json_build_object(${CHI}, 'indicata', coalesce(x.persona_id = ${di.personaId}::uuid or x.societa_id = ${di.societaId}::uuid, false)) order by coalesce(parte.cognome, parte.ragione_sociale), parte.nome, x.id), '[]')
          from proprieta x cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
          where x.casa_id = c.id and x.dal <= ${oggi}::date and (x.al is null or x.al >= ${oggi}::date)) as proprietari
      from casa c join agenzia g on g.id = c.agenzia_id
      where c.id = ${di.casaId} and c.agenzia_id = ${operatore.agenziaId}`)
  ).rows;
  if (!riga) throw new Error("La casa di questa ricevuta non c'è");
  return riga;
}

// I suoi file, insieme. Se uno non riesce non c'è nemmeno l'altro: l'errore ferma la transazione di chi chiama.
export const preparaIFile = ({ modello, parole, tipi }: Documento, quando: Date): Promise<{ tipo: FileDellaRicevuta; contenuto: Buffer }[]> =>
  Promise.all(
    tipi.map(async (tipo) => {
      const dati = parole(tipo);
      try {
        return { tipo, contenuto: await componi({ modello, dati, quando }) };
      } catch (errore) {
        // «ƎE» è un disegno del modello, non una lettera.
        if (errore instanceof TypstNonRiuscito && errore.code === "TYPST_USCITA") errore.nonSiStampa = cheNonSiStampa(JSON.stringify(dati).replaceAll("ƎE", ""));
        throw errore;
      }
    }),
  );

// Il foglio prima di registrare, o la copia di una ricevuta di carta: lo stesso modello, senza l'ora.
export const anteprimaDelFoglio = ({ modello, parole, tipi }: Documento) =>
  componi({ modello, dati: parole(tipi[0] ?? "pdf"), immagine: { ppi: PPI_DELL_ANTEPRIMA } });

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
): Promise<({ contenuto: Buffer; confermata: boolean } & NumeroDellaRicevuta) | null> {
  if (!UUID.test(ricevutaId)) return null;
  const { rows } = await db.execute<{ contenuto: Buffer; confermata: boolean } & NumeroDellaRicevuta>(sql`
    select f.contenuto, exists (select from file_della_ricevuta z where z.ricevuta_id = r.id and z.tipo = 'confermata') as confermata, r.numero, r.anno, r.carta, r.blocchetto, r.consegna_id is not null as "dellaConsegna" from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id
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
