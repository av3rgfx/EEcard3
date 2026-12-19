import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from "react";
import { Form } from "react-router";

// Pezzi comuni delle pagine d'accesso (DESIGN.md, «Componenti e token»): pulsanti, campo di testo e il riquadro
// ambra dell'errore al suo posto.
export const pulsantePrincipale =
  "min-h-11 w-full rounded-interno bg-principale px-5 py-3 text-base font-forte text-su-principale transition-transform duration-(--durata-pressione) active:scale-97 disabled:opacity-60 motion-reduce:active:scale-100";
export const pulsanteSecondario =
  "min-h-11 w-full rounded-interno bg-pulsante-secondario px-5 py-3 text-center text-base font-forte text-testo";
export const pulsanteTesto = "min-h-11 rounded-interno px-1 text-base font-forte text-rame underline underline-offset-4";
export const campoDiTesto =
  "min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo aria-invalid:border-ambra";

// Il riquadro ambra sotto il pulsante («Errore al suo posto»). Ciò che non è un errore di chi legge si annuncia senza
// interrompere.
export function Riquadro({ id, testo, annuncio = "alert" }: { id: string; testo: string; annuncio?: "alert" | "status" }) {
  return (
    <p id={id} role={annuncio} className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra">
      {testo}
    </p>
  );
}

// «Trova una persona», provvisoria fino alla ricerca dell'operatore del pezzo 2 (DESIGN.md, decisione del 10/12/2026):
// nome, cognome, email o cellulare, al massimo 10 risultati.
export function CercaPersona({ scritto = "" }: { scritto?: string }) {
  return (
    <Form method="get" action="/lavoro/persone" role="search" className="flex flex-col gap-2">
      <label htmlFor="cerca" className="text-base font-forte">
        Trova una persona
      </label>
      <p id="cerca-aiuto" className="text-secondario text-testo-secondario">
        Nome, email o cellulare
      </p>
      <div className="flex gap-2">
        <input
          id="cerca"
          name="cerca"
          type="search"
          defaultValue={scritto}
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          aria-describedby="cerca-aiuto"
          className="min-h-12 w-full rounded-full border border-contorno bg-carta px-4 py-3 text-base text-testo"
        />
        <button type="submit" className="min-h-12 shrink-0 rounded-full bg-pulsante-secondario px-5 text-base font-forte text-testo">
          Cerca
        </button>
      </div>
    </Form>
  );
}

// I pulsanti dei fogli (DESIGN.md, «Componenti e token», «Pulsanti nei fogli»): sul telefono uno sotto l'altro, a tutta
// larghezza e alti 52 px, il principale sopra; sul computer affiancati, larghi e alti uguali (48 px), il principale a
// sinistra (decisione dell'utente del 13/12/2026): l'ordine della pagina è quello degli occhi, di Tab e dello screen reader.
const nelFoglio = "min-h-13 w-full whitespace-nowrap rounded-interno px-5 py-3 text-base font-forte laterale:min-h-12 laterale:flex-1";
export const principaleNelFoglio = `${nelFoglio} bg-principale text-su-principale transition-transform duration-(--durata-pressione) active:scale-97 disabled:opacity-60 motion-reduce:active:scale-100`;
export const secondarioNelFoglio = `${nelFoglio} bg-pulsante-secondario text-center text-testo`;
// Il pulsante spento «con il perché» (DESIGN.md, «Interazioni e stati (percorso 1)»): leggibile, raggiungibile con Tab,
// la pressione non lo abbassa.
const spentoNelFoglio = `${nelFoglio} border border-contorno bg-pulsante-secondario text-testo-secondario`;
// Se non ci stanno affiancati (tre pulsanti, testo grande) vanno a capo invece di uscire dal foglio.
export const filaDelFoglio = "flex flex-col gap-3 laterale:flex-row laterale:flex-wrap";

// Un foglio: dal basso sul telefono, al centro sul computer (DESIGN.md, «Chiama»). Si apre con la pagina; «Annulla» ed
// Esc chiamano «chiudi», che riporta la pagina senza il foglio.
const ChiudiIlFoglio = createContext<() => void>(() => undefined);

export function Foglio({ id, titolo, chiudi, children }: { id: string; titolo: string; chiudi: () => void; children: ReactNode }) {
  const finestra = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const aperta = finestra.current;
    if (aperta && !aperta.open) aperta.showModal();
  }, []);
  return (
    <ChiudiIlFoglio.Provider value={chiudi}>
      <dialog
        ref={finestra}
        aria-labelledby={`${id}-titolo`}
        onCancel={(evento) => {
          evento.preventDefault();
          chiudi();
        }}
        className="mx-0 mt-auto mb-0 max-h-[92svh] w-full max-w-none overflow-y-auto rounded-t-carta bg-carta p-6 text-testo shadow-carta backdrop:bg-[rgb(0_0_0/0.45)] laterale:m-auto laterale:max-w-lg laterale:rounded-carta"
      >
        <div className="flex flex-col gap-4">
          <h2 id={`${id}-titolo`} className="text-sezione">
            {titolo}
          </h2>
          {children}
        </div>
      </dialog>
    </ChiudiIlFoglio.Provider>
  );
}

// «Annulla»: chiude il foglio in cui si trova.
export function AnnullaNelFoglio({ testo = "Annulla" }: { testo?: string }) {
  const chiudi = useContext(ChiudiIlFoglio);
  return (
    <button type="button" className={secondarioNelFoglio} onClick={chiudi}>
      {testo}
    </button>
  );
}

// Il pulsante che resta spento finché manca qualcosa, con il motivo sotto: se lo si tocca, il motivo si rilegge.
// Durante l'invio è spento davvero: un secondo tocco non conta.
export function PulsanteConPerche({
  testo,
  perche,
  id,
  occupato = false,
}: {
  testo: string;
  perche: string | null;
  id: string;
  occupato?: boolean;
}) {
  const [annuncio, setAnnuncio] = useState(0);
  return (
    <div className="flex flex-col gap-2 laterale:flex-1">
      <button
        type="submit"
        disabled={occupato}
        aria-disabled={perche ? true : undefined}
        aria-describedby={perche ? id : undefined}
        onClick={(evento) => {
          if (!perche) return;
          evento.preventDefault();
          setAnnuncio((n) => n + 1);
        }}
        className={perche ? spentoNelFoglio : principaleNelFoglio}
      >
        {testo}
      </button>
      {perche && (
        <p id={id} key={annuncio} role={annuncio > 0 ? "status" : undefined} className="text-secondario text-testo-secondario">
          {perche}
        </p>
      )}
    </div>
  );
}

// La conferma al suo posto (DESIGN.md, «Interazioni e stati (percorso 1)»): riquadro tenue verde con la spunta; il fuoco
// va lì e lo screen reader la legge con calma.
export function Conferma({ testo }: { testo: string }) {
  const riquadro = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    riquadro.current?.focus();
  }, [testo]);
  return (
    <p
      ref={riquadro}
      tabIndex={-1}
      role="status"
      className="flex items-center gap-3 rounded-interno bg-verde-fondo px-4 py-3 text-base text-testo outline-offset-2"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-verde stroke-[2.2]">
        <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span>{testo}</span>
    </p>
  );
}

// Le risposte del guardiano nelle pagine «Cosa vedi» (provvisorie, 1.5): una riga per voce, «No» in tono secondario.
export function Risposte({ righe }: { righe: { voce: string; titolo: string; risposta: string }[] }) {
  return (
    <dl className="flex flex-col">
      {righe.map((r) => (
        <div key={r.voce} className="flex flex-col gap-1 border-b border-linea-leggera py-3 last:border-b-0">
          <dt className="text-base">{r.titolo}</dt>
          <dd className={`text-secondario ${r.risposta === "No" ? "text-testo-secondario" : "font-forte"}`}>{r.risposta}</dd>
        </div>
      ))}
    </dl>
  );
}
