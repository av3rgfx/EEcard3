import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore, type SubmitEvent } from "react";
import { isRouteErrorResponse, useNavigation, useRevalidator, type ShouldRevalidateFunctionArgs } from "react-router";
import { fuocoLibero, Rotella } from "../componenti.tsx";

// Il denaro si registra una volta sola: la parte della pagina (pezzo 5, sessione 5b; DESIGN.md, «Esito incerto»; la parte
// del server è in una-volta-sola.server.ts). Quando non si sa se un invio è arrivato, la pagina non fa premere di nuovo:
// chiede da sola al suo stesso indirizzo, che porta il numero del modulo, finché il server risponde. Se l'azione c'è, la
// pagina la mostra; se non c'è, si riprova con lo stesso numero. Senza JavaScript basta ricaricare.

export const ATTESA_MASSIMA = 15_000;
const FRA_UN_CONTROLLO_E_L_ALTRO = 2_000;
export type Incerto = { esito: "incerto" };
// Ogni volta una risposta nuova: due uguali di fila, per la pagina, sarebbero la stessa, e la seconda non la controllerebbe.
const incerto = (): Incerto => ({ esito: "incerto" });

// Per la «clientAction» della pagina. Una risposta del server passa com'è, anche un rimando o un «non trovata»; un errore
// del server, la rete che cade e una risposta che non arriva lasciano il dubbio.
export async function inviaUnaVolta<Esito>(invia: () => Promise<Esito>): Promise<Esito | Incerto> {
  let sveglia: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      invia(),
      new Promise<Incerto>((poi) => {
        sveglia = setTimeout(() => {
          poi(incerto());
        }, ATTESA_MASSIMA);
      }),
    ]);
  } catch (errore) {
    if (errore instanceof Response || (isRouteErrorResponse(errore) && errore.status < 500)) throw errore;
    return incerto();
  } finally {
    clearTimeout(sveglia);
  }
}

// Per la «shouldRevalidate» della pagina. Dopo un rifiuto le cifre si rileggono sempre; quando non si sa come è andata, le
// rilegge il controllo, appena c'è la rete.
export function rileggiDopoUnRifiuto({ actionResult, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const esito = (actionResult as { esito?: string } | undefined)?.esito;
  return esito === undefined ? defaultShouldRevalidate : esito !== "incerto";
}

// Vero da quando la pagina ha JavaScript: prima, il server non sa che cosa Sara spunta o scrive, e il pulsante non si spegne
// perché non potrebbe riaccendersi.
const maiCambia = () => () => undefined;
export const useConJavaScript = () => useSyncExternalStore(maiCambia, () => true, () => false);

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

// Il secondo tocco non conta, nemmeno prima che il pulsante si spenga (PRODUCT.md §7.5). «esito» è il riferimento di ciò che
// sta intorno al pulsante: quando si scopre che non è registrato, il fuoco va lì.
export function useUnInvioSolo([controllo, daCapo]: ReturnType<typeof useControllo>) {
  const inviato = useRef(false);
  const occupato = useNavigation().state !== "idle";
  useEffect(() => {
    if (!occupato) inviato.current = false;
  }, [occupato]);
  const esito = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (controllo === "non-registrato") esito.current?.querySelector<HTMLElement>("[data-fuoco-errore]")?.focus();
  }, [controllo]);
  const onSubmit = (evento: SubmitEvent<HTMLFormElement>) => {
    if (inviato.current) {
      evento.preventDefault();
      return;
    }
    inviato.current = true;
    daCapo();
  };
  return { occupato, esito, onSubmit };
}

// Al posto del pulsante, mentre si controlla: «Controllo se l'incasso è registrato…».
// «seLibero»: come in Conferma, per ciò che parte da solo dopo un po'.
export function Controllo({ cosa, seLibero = false }: { cosa: string; seLibero?: boolean }) {
  const riquadro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!seLibero || fuocoLibero(riquadro.current)) riquadro.current?.focus();
  }, [seLibero]);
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
