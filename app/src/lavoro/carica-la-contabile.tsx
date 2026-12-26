import { useCallback, useEffect, useRef, useState } from "react";
import { Icona } from "../icone.tsx";
import { doveSiCarica, PRIMI_BYTE, rifiutoInParole, rifiutoSubito } from "./contabile.ts";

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
      let inizio: ArrayBuffer;
      try {
        inizio = await file.slice(0, PRIMI_BYTE).arrayBuffer();
      } catch {
        // Spostato, cancellato o su una chiavetta tolta dopo averlo scelto.
        seEAncoraLui({ stato: "rifiutata", testo: "Questo file non si legge più. Sceglilo di nuovo." });
        return;
      }
      // Ciò che si sa già qui non si manda: 20 MB su una rete lenta sono minuti.
      const no = rifiutoSubito(file.size, new Uint8Array(inizio));
      if (no) {
        seEAncoraLui({ stato: "rifiutata", testo: rifiutoInParole(no) });
        return;
      }
      if (richiesta.current !== invio) return;
      invio.upload.onprogress = ({ loaded, total }) => {
        seEAncoraLui({ stato: "in-corso", percento: total > 0 ? Math.floor((loaded / total) * 100) : 0 });
      };
      invio.onload = () => {
        const { id, avviso, rifiuto } = risposta(invio.responseText);
        seEAncoraLui(id ? { stato: "caricata", id, ...(avviso && { avviso }) } : { stato: "rifiutata", testo: rifiuto ?? NON_RIUSCITA });
      };
      invio.onerror = invio.ontimeout = () => {
        seEAncoraLui({ stato: "rifiutata", testo: NON_ARRIVATA });
      };
      invio.open("POST", doveSiCarica(casaId));
      invio.timeout = ATTESA_MASSIMA_MS;
      invio.setRequestHeader("Content-Type", "application/pdf");
      invio.send(file);
    },
    [casaId],
  );
  return { caricamento, carica };
}
type Risposta = { id?: string; avviso?: string | null; rifiuto?: string };
function risposta(testo: string): Risposta {
  try {
    return JSON.parse(testo) as Risposta;
  } catch {
    return {};
  }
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
        {stato === "in-corso" && (
          <div className="flex items-center gap-3">
            <progress max={100} value={caricamento.percento} aria-label="Quanto della contabile è già partito" className="h-2 min-w-0 flex-1 accent-rame" />
            <span className="text-secondario whitespace-nowrap text-testo-secondario tabular-nums">{caricamento.percento < 100 ? `${String(caricamento.percento)}%` : "La controllo…"}</span>
          </div>
        )}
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
