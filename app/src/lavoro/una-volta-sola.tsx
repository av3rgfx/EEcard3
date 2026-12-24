import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { isRouteErrorResponse, useRevalidator } from "react-router";
import { Rotella } from "../componenti.tsx";

// Il denaro si registra una volta sola: la parte della pagina (pezzo 5, sessione 5b; DESIGN.md, «Esito incerto»; la parte
// del server è in una-volta-sola.server.ts). Quando non si sa se un invio è arrivato, la pagina non fa premere di nuovo:
// chiede da sola al suo stesso indirizzo, che porta il numero del modulo, finché il server risponde. Se l'azione c'è, la
// pagina la mostra; se non c'è, si riprova con lo stesso numero. Senza JavaScript basta ricaricare.

export const ATTESA_MASSIMA = 15_000;
const FRA_UN_CONTROLLO_E_L_ALTRO = 2_000;
export type Incerto = { esito: "incerto" };
const INCERTO: Incerto = { esito: "incerto" };

// Per la «clientAction» della pagina. Una risposta del server passa com'è, anche un rimando o un «non trovata»; un errore
// del server, la rete che cade e una risposta che non arriva lasciano il dubbio.
export async function inviaUnaVolta<Esito>(invia: () => Promise<Esito>): Promise<Esito | Incerto> {
  let sveglia: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      invia(),
      new Promise<Incerto>((poi) => {
        sveglia = setTimeout(() => {
          poi(INCERTO);
        }, ATTESA_MASSIMA);
      }),
    ]);
  } catch (errore) {
    if (errore instanceof Response || (isRouteErrorResponse(errore) && errore.status < 500)) throw errore;
    return INCERTO;
  } finally {
    clearTimeout(sveglia);
  }
}

// Dopo una risposta incerta: «controllo» finché il server non risponde, poi «non-registrato» se la pagina, riletta, non ha
// trovato l'azione (se l'ha trovata, mostra quella). «daCapo» a ogni nuovo invio.
export function useControllo(risposta: { esito: string } | null | undefined) {
  const [stato, setStato] = useState<"controllo" | "non-registrato" | null>(null);
  const [vista, setVista] = useState(risposta);
  if (risposta !== vista) {
    setVista(risposta);
    if (risposta?.esito === "incerto") setStato("controllo");
  }
  const { revalidate } = useRevalidator();
  useEffect(() => {
    if (stato !== "controllo") return;
    const fine = new AbortController();
    let sveglia: ReturnType<typeof setTimeout> | undefined;
    const chiedi = async () => {
      try {
        // Un 503 è anche «lo sto ancora registrando»: si richiede fra poco.
        const { status } = await fetch(window.location.href, { method: "HEAD", cache: "no-store", signal: fine.signal });
        if (status < 500) {
          await revalidate();
          // Insieme alla pagina riletta, che React Router mostra con una transizione: prima, per un attimo si leggeva «Non è
          // registrato» anche con l'incasso già arrivato.
          startTransition(() => {
            if (!fine.signal.aborted) setStato("non-registrato");
          });
          return;
        }
      } catch {
        // La rete non c'è ancora.
      }
      if (!fine.signal.aborted) sveglia = setTimeout(() => void chiedi(), FRA_UN_CONTROLLO_E_L_ALTRO);
    };
    void chiedi();
    return () => {
      fine.abort();
      clearTimeout(sveglia);
    };
  }, [stato, revalidate]);
  const daCapo = useCallback(() => {
    setStato(null);
  }, []);
  return [stato, daCapo] as const;
}

// Al posto del pulsante, mentre si controlla: «Controllo se l'incasso è registrato…».
export function Controllo({ cosa }: { cosa: string }) {
  const riquadro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    riquadro.current?.focus();
  }, []);
  return (
    <div ref={riquadro} tabIndex={-1} role="status" className="flex items-start gap-3 rounded-interno bg-tenue px-4 py-3 outline-offset-2">
      <Rotella className="mt-0.5 text-rame" />
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-base font-forte">Controllo se {cosa}…</p>
        <p className="text-secondario text-testo-secondario">La rete si è interrotta. Appena torna, la risposta arriva qui: non premere di nuovo e non chiudere la pagina.</p>
      </div>
    </div>
  );
}
