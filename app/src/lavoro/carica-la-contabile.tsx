import { useCallback, useEffect, useRef, useState } from "react";
import { Icona } from "../icone.tsx";
import { cheImmagine } from "./foto.ts";
import { doveSiCarica, PRIMI_BYTE, rifiutoInParole, rifiutoSubito, type Rifiuto } from "./contabile.ts";

// Il caricamento della contabile in «Registra la consegna» (pezzo 6, sessione 6e; DESIGN.md, «Testi e forme dell'agente nella
// sessione 6e»): il PDF parte appena scelto, con la sua barra, e il modulo manda solo il suo numero. Così un rifiuto si legge
// subito, e se la consegna non si registra il file non va rimandato.

export type Caricamento = { stato: "vuoto" } | { stato: "in-corso"; percento: number } | { stato: "caricata"; id: string; avviso?: string } | { stato: "rifiutata"; testo: string };
export const VUOTO: Caricamento = { stato: "vuoto" };
const NON_ARRIVATA = "La contabile non è arrivata: la rete si è interrotta. Scegli di nuovo il file.";
const NON_RIUSCITA = "La contabile non si è caricata. Scegli di nuovo il file; se non riesce ancora, ricarica la pagina.";
// Oltre, la rete è caduta senza dirlo.
const ATTESA_MASSIMA_MS = 5 * 60_000;

// «prima»: il numero di quella già caricata, quando il modulo rinasce dopo un rifiuto.
export function useContabile(casaId: string, prima: string) {
  const [caricamento, setCaricamento] = useState<Caricamento>(prima ? { stato: "caricata", id: prima } : VUOTO);
  const richiesta = useRef<XMLHttpRequest>(null);
  const ferma = () => {
    const inCorso = richiesta.current;
    richiesta.current = null;
    inCorso?.abort();
  };
  useEffect(() => ferma, []);
  const carica = useCallback(
    async (file: File | undefined) => {
      ferma();
      if (!file) {
        setCaricamento(VUOTO);
        return;
      }
      // Solo XMLHttpRequest dice quanto è già partito.
      const invio = new XMLHttpRequest();
      richiesta.current = invio;
      const seEAncoraLui = (nuovo: Caricamento) => {
        if (richiesta.current === invio) setCaricamento(nuovo);
      };
      setCaricamento({ stato: "in-corso", percento: 0 });
      const no = await cheNonVa(file);
      if (no) {
        seEAncoraLui({ stato: "rifiutata", testo: no === "non-si-legge" ? NON_SI_LEGGE : rifiutoInParole(no) });
        return;
      }
      if (richiesta.current !== invio) return;
      spedisci(invio, file, doveSiCarica(casaId), {
        partito(percento) {
          seEAncoraLui({ stato: "in-corso", percento });
        },
        risposta(testo) {
          const { id, avviso, rifiuto } = rispostaDi<Risposta>(testo);
          seEAncoraLui(id ? { stato: "caricata", id, ...(avviso && { avviso }) } : { stato: "rifiutata", testo: rifiuto ?? NON_RIUSCITA });
        },
        caduta() {
          seEAncoraLui({ stato: "rifiutata", testo: NON_ARRIVATA });
        },
      });
    },
    [casaId],
  );
  return { caricamento, carica };
}
type Risposta = { id?: string; avviso?: string | null; rifiuto?: string };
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
  invio.upload.onprogress = ({ loaded, total }) => {
    quando.partito(total > 0 ? Math.floor((loaded / total) * 100) : 0);
  };
  invio.onload = () => {
    quando.risposta(invio.responseText, invio.status);
  };
  // «onabort»: anche il browser la può fermare, se chi guarda ferma una pagina che si ricarica piano.
  invio.onerror = invio.ontimeout = invio.onabort = quando.caduta;
  invio.open("POST", dove);
  invio.timeout = ATTESA_MASSIMA_MS;
  invio.setRequestHeader("Content-Type", tipo);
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
// più di uno insieme.
export function ScegliIFile({ id, testo, accetta, piu = false, fermo, scegli, aspetto, descritto, campo }: { id: string; testo: string; accetta: string; piu?: boolean; fermo: boolean; scegli: (file: File[]) => unknown; aspetto: string; descritto?: string; campo?: React.RefObject<HTMLInputElement | null> }) {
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
        // Si può riscegliere lo stesso file: se il campo lo tiene ancora, il browser non dice niente.
        onClick={(evento) => {
          evento.currentTarget.value = "";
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

// Il campo del browser, com'è: dice da sé il nome del file scelto, e accetta anche un file trascinato sopra.
export function CampoDellaContabile({
  caricamento,
  carica,
  fermo,
  chi,
  descritto,
  sbagliata,
}: Omit<ReturnType<typeof useContabile>, "carica"> & { carica: (file: File | undefined) => unknown; fermo: boolean; chi: string; descritto: string | false | null; sbagliata: boolean }) {
  const { stato } = caricamento;
  return (
    <div className="flex min-w-0 flex-col gap-2 border-t border-linea-leggera pt-4">
      <label htmlFor="contabile" className="text-sezione">
        Contabile del bonifico
      </label>
      <input
        id="contabile"
        type="file"
        accept="application/pdf,.pdf"
        disabled={fermo}
        aria-invalid={stato === "rifiutata" || sbagliata ? true : undefined}
        aria-describedby={["contabile-esito", "contabile-aiuto", descritto].filter(Boolean).join(" ")}
        // Dopo un rifiuto, o se la contabile è sparita, si può riscegliere lo stesso file: se il campo lo tiene ancora, il browser
        // non dice niente.
        onClick={(evento) => {
          if (stato === "rifiutata" || stato === "vuoto") evento.currentTarget.value = "";
        }}
        onChange={(evento) => {
          void carica(evento.target.files?.[0]);
        }}
        className="min-h-11 w-full min-w-0 rounded-interno text-base outline-offset-2 file:mr-3 file:min-h-11 file:rounded-interno file:border file:border-solid file:border-contorno file:bg-pannello file:px-4 file:text-base file:font-forte file:text-testo"
      />
      {/* La barra si legge con calma; il rifiuto subito (DESIGN.md, «Annunci e fuoco»). */}
      <div id="contabile-esito">
        {stato === "in-corso" && <QuantoEPartito percento={caricamento.percento} />}
        {stato === "rifiutata" && (
          <p role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere">
            {caricamento.testo}
          </p>
        )}
        {/* È arrivata, ma quel file è già di un'altra consegna: si può registrare lo stesso. */}
        {stato === "caricata" && caricamento.avviso && (
          <p role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere">
            {caricamento.avviso}
          </p>
        )}
        <p role="status" className="text-base">
          {stato === "caricata" && (
            <span className="flex items-center gap-2">
              <Icona nome="spunta" spessa className="size-5 shrink-0 text-verde" />
              La contabile è caricata.
            </span>
          )}
        </p>
      </div>
      <p id="contabile-aiuto" className="text-secondario text-testo-secondario wrap-anywhere">
        Il PDF scaricato dal sito della banca, fino a 20&nbsp;MB. {`Lo apre anche ${chi}.`.replace(/\.\.$/, ".")}
      </p>
      <noscript>
        <p className="text-base">Per caricare la contabile serve JavaScript, che in questo browser è spento.</p>
      </noscript>
    </div>
  );
}
