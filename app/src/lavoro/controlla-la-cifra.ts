import type { conIlLettore, conIlPdf, Letto } from "./leggi-il-documento.ts";

// È il file giusto? Prima dell'invio, dentro il telefono, si cerca nel documento una delle cifre attese (pezzo 7, sessione 7l; DESIGN.md, «Caricare
// documenti e contabili»). Aiuta e basta: comunque vada si può inviare, e ciò che si è letto resta qui, finché la pagina è aperta.

// «foto»: le immagini che partono, in ordine.
export type DaLeggere = { tipo: "pdf"; file: Blob } | { tipo: "foto"; pagine: readonly Blob[] };
// «manca»: si legge, e la cifra non c'è. «non-parte»: lo strumento non è arrivato, non ce la fa o ci mette troppo. «non-si-apre»: un PDF che il
// server rifiuta; non c'è niente da controllare, e perché non va lo dice lui.
export type Esito = { esito: "trovata"; cifra: number } | { esito: "manca" | "non-si-legge" | "non-parte" | "non-si-apre" };
export type Strumenti = { conIlPdf: typeof conIlPdf; conIlLettore: typeof conIlLettore };
// Ciò che si è già letto di ogni immagine: se cambiano i mesi cambia il confronto, e non si rilegge.
export type GiaLetti = WeakMap<Blob, Map<string, Letto>>;

// Con lo strumento da scaricare e cinque foto. Oltre, chi manda non aspetta più.
export const QUANTO_SI_ASPETTA_MS = 25_000;
// Quante ne prende il server.
const PAGINE_DI_UN_PDF = 20;
const FINE_DEL_PDF = "%%EOF";
// I nomi sono di pdf.js. Con la password, o arrivato a metà: senza la fine. Un PDF rovinato dentro ma intero il server lo prende, e allora che
// l'importo non è stato controllato va detto.
const loRifiutaIlServer = async (cosa: DaLeggere, { name }: Error) =>
  name === "PasswordException" || (name === "InvalidPDFException" && cosa.tipo === "pdf" && !(await cosa.file.slice(-1024).text().catch(() => FINE_DEL_PDF)).includes(FINE_DEL_PDF));

// Quale, fra quelle attese; la prima che c'è.
export const quellaTrovata = (cifre: ReadonlySet<number>, attese: readonly number[]): number | null => attese.find((cifra) => cifre.has(cifra)) ?? null;

export async function controllaLaCifra(cosa: DaLeggere, attese: readonly number[], giaLetti: GiaLetti, strumenti: () => Promise<Strumenti>, segnale: AbortSignal): Promise<Esito> {
  // Il tempo è nostro: gli strumenti, se un file non arriva o la memoria finisce, possono non rispondere mai.
  const basta = new AbortController();
  const smetti = () => {
    basta.abort();
  };
  segnale.addEventListener("abort", smetti);
  const sveglia = setTimeout(smetti, QUANTO_SI_ASPETTA_MS);
  try {
    return await Promise.race([
      cerca(cosa, attese, giaLetti, strumenti, basta.signal),
      new Promise<never>((_, no) => {
        basta.signal.addEventListener("abort", () => {
          no(new Error("Tempo finito"));
        });
      }),
    ]);
  } catch (errore) {
    return { esito: errore instanceof Error && (await loRifiutaIlServer(cosa, errore)) ? "non-si-apre" : "non-parte" };
  } finally {
    clearTimeout(sveglia);
    segnale.removeEventListener("abort", smetti);
    // Se è già andata, chiude ciò che è rimasto aperto.
    smetti();
  }
}

async function cerca(cosa: DaLeggere, attese: readonly number[], giaLetti: GiaLetti, strumenti: () => Promise<Strumenti>, segnale: AbortSignal): Promise<Esito> {
  let siLegge = false;
  const guarda = ({ cifre, leggibile }: Letto): Esito | null => {
    siLegge ||= leggibile;
    const cifra = quellaTrovata(cifre, attese);
    return cifra === null ? null : { esito: "trovata", cifra };
  };
  const nonCe = (): Esito => ({ esito: siLegge ? "manca" : "non-si-legge" });

  // Ogni immagine due volte: com'è e, se la cifra non si trova in nessuna, contando le ombre. La seconda volta trova quelle fatte con poca luce.
  const nelleImmagini = async (quante: number, chi: (n: number) => Blob, quale: (n: number) => string, immagine: (n: number) => Promise<Blob>): Promise<Esito | null> => {
    const giri = [false, true].flatMap((ombre) => Array.from({ length: quante }, (_, n) => ({ n, ombre, chiave: `${quale(n)} ${String(ombre)}` })));
    const diGia = ({ n, chiave }: { n: number; chiave: string }) => giaLetti.get(chi(n))?.get(chiave);
    for (const giro of giri) {
      const letto = diGia(giro);
      const trovata = letto && guarda(letto);
      if (trovata) return trovata;
    }
    const restano = giri.filter((giro) => !diGia(giro));
    if (restano.length === 0) return null;
    return (await strumenti()).conIlLettore(segnale, async (leggi) => {
      for (const { n, ombre, chiave } of restano) {
        const letto = await leggi(await immagine(n), ombre);
        const suoi = giaLetti.get(chi(n)) ?? new Map<string, Letto>();
        giaLetti.set(chi(n), suoi.set(chiave, letto));
        const trovata = guarda(letto);
        if (trovata) return trovata;
      }
      return null;
    });
  };

  if (cosa.tipo === "foto") {
    const { pagine } = cosa;
    const questa = (n: number) => pagine[n] ?? new Blob();
    return (await nelleImmagini(pagine.length, questa, () => "foto", (n) => Promise.resolve(questa(n)))) ?? nonCe();
  }
  const { file } = cosa;
  return (await strumenti()).conIlPdf(file, segnale, async (tutte) => {
    const senzaTesto: { numero: number; immagine: () => Promise<Blob> }[] = [];
    for (const [numero, { testo, immagine }] of tutte.slice(0, PAGINE_DI_UN_PDF).entries()) {
      const letto = await testo();
      const trovata = letto && guarda(letto);
      if (trovata) return trovata;
      if (!letto) senzaTesto.push({ numero, immagine });
    }
    const questa = (n: number) => senzaTesto[n];
    return (await nelleImmagini(senzaTesto.length, () => file, (n) => String(questa(n)?.numero), (n) => questa(n)?.immagine() ?? Promise.resolve(new Blob()))) ?? nonCe();
  });
}
