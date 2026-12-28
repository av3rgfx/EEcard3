import { cheImmagine } from "./foto.ts";
import { PRIMI_BYTE, rifiutoSubito, type Rifiuto } from "./contabile.ts";

// Un file scelto in una pagina, fino al server (pezzo 6, sessione 6e; pezzo 7, sessioni 7h e 7k): che cos'è, quanto ne è partito, che cosa ha risposto.

// Oltre, la rete è caduta senza dirlo.
const ATTESA_MASSIMA_MS = 5 * 60_000;
// Se tace nei due sensi il telefono può non accorgersene. Il server lascia un file dopo quindici secondi di silenzio (pdf-da-fuori.server.ts);
// quando è partito tutto lo tiene in fila al massimo quaranta secondi, e ci lavora per pochi: gli ultimi byte possono essere ancora in viaggio.
// Se ci si sbaglia non si perde niente: la pagina chiede com'è andata, e lo stesso invio non si scrive due volte (sessione 7m).
const NON_PARTE_PIU_MS = 30_000;
const NON_RISPONDE_MS = 90_000;

export function rispostaDi<R extends object>(testo: string): Partial<R> {
  try {
    return JSON.parse(testo) as Partial<R>;
  } catch {
    return {};
  }
}

// Ciò che si sa già qui non si manda: 20 MB su una rete lenta sono minuti. «non-si-legge»: spostato, cancellato o su una chiavetta tolta dopo
// averlo scelto. Anche per la contabile di chi abita (sessione 7h).
export const NON_SI_LEGGE = "Questo file non si legge più. Sceglilo di nuovo.";
export async function cheNonVa(file: File): Promise<Rifiuto | "non-si-legge" | null> {
  try {
    return rifiutoSubito(file.size, new Uint8Array(await file.slice(0, PRIMI_BYTE).arrayBuffer()));
  } catch {
    return "non-si-legge";
  }
}
// Che cos'è ciò che si è scelto, dove vanno bene anche le foto (sessione 7k). Una foto pesante qui si prende: la pagina la riduce prima di mandarla.
export async function cheCosE(file: File): Promise<"pdf" | "foto" | Rifiuto | "non-si-legge"> {
  try {
    if (cheImmagine(new Uint8Array(await file.slice(0, 12).arrayBuffer()))) return "foto";
  } catch {
    return "non-si-legge";
  }
  return (await cheNonVa(file)) ?? "pdf";
}
// Il file com'è, senza il suo nome.
export function spedisci(invio: XMLHttpRequest, file: Blob | null, dove: string, quando: { partito: (percento: number) => void; risposta: (testo: string, stato: number) => void; caduta: () => void }, tipo = "application/pdf") {
  let sveglia: ReturnType<typeof setTimeout>;
  const ancora = (ms: number) => {
    clearTimeout(sveglia);
    sveglia = setTimeout(() => {
      invio.abort();
    }, ms);
  };
  invio.upload.onprogress = ({ loaded, total }) => {
    ancora(loaded < total ? NON_PARTE_PIU_MS : NON_RISPONDE_MS);
    quando.partito(total > 0 ? Math.floor((loaded / total) * 100) : 0);
  };
  invio.onload = () => {
    clearTimeout(sveglia);
    quando.risposta(invio.responseText, invio.status);
  };
  // «onabort»: anche il browser la può fermare, se chi guarda ferma una pagina che si ricarica piano.
  invio.onerror = invio.ontimeout = invio.onabort = () => {
    clearTimeout(sveglia);
    quando.caduta();
  };
  invio.open("POST", dove);
  invio.timeout = ATTESA_MASSIMA_MS;
  invio.setRequestHeader("Content-Type", tipo);
  ancora(file ? NON_PARTE_PIU_MS : NON_RISPONDE_MS);
  invio.send(file);
}
// Lo stesso, per chi aspetta la risposta. Fermato da chi l'ha chiesto, è come se fosse caduto: chi chiede non ascolta più.
export const spedito = (file: Blob | null, dove: string, segnale: AbortSignal, partito: (percento: number) => void, tipo?: string): Promise<{ testo: string; stato: number } | null> =>
  new Promise((fatto) => {
    const caduta = () => {
      fatto(null);
    };
    if (segnale.aborted) {
      caduta();
      return;
    }
    const invio = new XMLHttpRequest();
    segnale.addEventListener("abort", () => {
      invio.abort();
      caduta();
    });
    spedisci(invio, file, dove, { partito, caduta, risposta: (testo, stato) => { fatto({ testo, stato }); } }, tipo);
  });

export const QuantoEPartito = ({ percento }: { percento: number }) => (
  <div className="flex items-center gap-3">
    <progress max={100} value={percento} aria-label="Quanto della contabile è già partito" className="h-2 min-w-0 flex-1 accent-rame" />
    <span className="text-secondario whitespace-nowrap text-testo-secondario tabular-nums">{percento < 100 ? `${String(percento)}%` : "La controllo…"}</span>
  </div>
);

// Il pulsante che apre la scelta dei file: il campo vero resta quello del browser, con la sua tastiera, e si vede solo il pulsante. «piu»: anche
// più di uno insieme. «comincia»: si apre la finestra, e non si sa ancora se si sceglierà.
export function ScegliIFile({ id, testo, accetta, piu = false, fermo, comincia, scegli, aspetto, descritto, sbagliato, campo }: { id: string; testo: string; accetta: string; piu?: boolean; fermo: boolean; comincia: () => void; scegli: (file: File[]) => unknown; aspetto: string; descritto?: string; sbagliato?: boolean | undefined; campo?: React.RefObject<HTMLInputElement | null> }) {
  return (
    <div className="contents">
      <input
        ref={campo}
        id={id}
        type="file"
        accept={accetta}
        multiple={piu}
        disabled={fermo}
        aria-describedby={descritto}
        aria-invalid={sbagliato ? true : undefined}
        // Si può riscegliere lo stesso file: se il campo lo tiene ancora, il browser non dice niente.
        onClick={(evento) => {
          evento.currentTarget.value = "";
          comincia();
        }}
        onChange={(evento) => {
          // In Safari un tocco non glielo dà: così si sa se chi ha scelto è ancora qui, quando arriva la risposta.
          evento.target.focus({ preventScroll: true });
          void scegli([...(evento.target.files ?? [])]);
        }}
        className="peer sr-only"
      />
      <label htmlFor={id} className={`${aspetto} cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:cursor-default peer-disabled:opacity-60`}>
        {testo}
      </label>
    </div>
  );
}
