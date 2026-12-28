import { createContext, type ReactNode, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { NavigationType, useNavigationType } from "react-router";

// Pezzi comuni delle pagine d'accesso (DESIGN.md, «Componenti e token»): pulsanti, campo di testo e il riquadro
// ambra dell'errore al suo posto.
export const pulsantePrincipale =
  "min-h-12 w-full rounded-full bg-principale px-5 py-3 text-base font-forte text-su-principale transition-transform duration-(--durata-pressione) active:scale-97 disabled:opacity-60 motion-reduce:active:scale-100";
export const pulsanteSecondario =
  "min-h-12 w-full rounded-full bg-pulsante-secondario px-5 py-3 text-center text-base font-forte text-testo";
// Un'azione secondaria appoggiata sul fondo della pagina: col contorno si vede sul grigio del telefono e sul bianco del
// computer (il grigio di «pulsanteSecondario» lì sparirebbe).
export const pulsanteSulFondo =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-contorno bg-carta px-5 py-2 text-center text-base font-forte text-testo hover:bg-tenue";
export const pulsanteTesto = "min-h-11 rounded-full px-1 text-base font-forte text-rame underline underline-offset-4";
export const campoDiTesto =
  "min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo aria-invalid:border-ambra";
// Una risposta fra poche, da scegliere: la riga e il suo pallino.
export const scelta = "flex min-h-11 items-center gap-3 text-base";
export const pallino = "size-5 shrink-0 accent-rame";

// Il riquadro ambra sotto il pulsante («Errore al suo posto»). Ciò che non è un errore di chi legge si annuncia senza
// interrompere.
export function Riquadro({ id, testo, annuncio = "alert" }: { id: string; testo: string; annuncio?: "alert" | "status" }) {
  return (
    <p id={id} role={annuncio} tabIndex={-1} data-fuoco-errore="" className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra outline-offset-2 wrap-anywhere">
      {testo}
    </p>
  );
}

// Dopo un invio con un errore il fuoco va al primo riquadro dell'errore o al primo campo segnato del modulo, nell'ordine
// della pagina: il riepilogo in cima a un modulo con più dati, il campo in un modulo con un campo solo (fine del pezzo 3:
// il pulsante spento durante l'invio perdeva il fuoco, e con la tastiera si ripartiva dalla cima della pagina).
// «seLibero»: l'errore arriva da solo dopo un po', e chi intanto scrive altrove nella pagina resta dov'è (sessione 7m).
export function useFuocoSullErrore<Elemento extends HTMLElement = HTMLFormElement>(risposta: unknown, seLibero = false) {
  const modulo = useRef<Elemento>(null);
  useEffect(() => {
    if (risposta && (!seLibero || fuocoLibero(modulo.current))) modulo.current?.querySelector<HTMLElement>("[data-fuoco-errore], input[aria-invalid='true']")?.focus();
  }, [risposta, seLibero]);
  return modulo;
}

// Ciò che compare dove c'era altro: il secondo di due tocchi veloci cadrebbe lì, e risponderebbe prima che si legga. Per un momento non
// ascolta, e ogni tocco che non ascolta fa ripartire l'attesa: tre tocchi in fila non rispondono più di due (sessione 7f). Non si spegne:
// spento vorrebbe un perché (DESIGN.md, «Pulsanti spenti «con il perché»»), e non si raggiungerebbe con Tab. Conta quando la persona ha
// toccato, non quando il telefono se ne accorge. «cambiato»: quando cambia, la cosa è nuova e l'attesa riparte. «giaNuova»: falso per ciò
// che c'è da quando la pagina si apre, e non ha preso il posto di niente: lì il primo tocco conta subito.
const IL_TEMPO_DI_VEDERLA = 700;
export function useIlTempoDiVederla(cambiato?: unknown, giaNuova = true) {
  const daQuando = useRef(-Infinity);
  const nuova = useRef(giaNuova);
  // Prima che si veda: un effetto normale arriva un attimo dopo, e un tocco in quell'attimo passerebbe.
  useLayoutEffect(() => {
    if (nuova.current) daQuando.current = performance.now();
    nuova.current = true;
  }, [cambiato]);
  return useCallback(({ timeStamp }: { timeStamp: number }) => {
    if (timeStamp - daQuando.current >= IL_TEMPO_DI_VEDERLA) return false;
    daQuando.current = timeStamp;
    return true;
  }, []);
}

// Lo stesso per un riquadro intero, o per la pagina che si legge dopo un invio: per un momento niente di ciò che c'è dentro risponde, né con il
// dito né con Invio (sessione 7m). Va sull'elemento che contiene tutto. Il fuoco e Tab vanno come sempre.
export function useTuttoDaVedere(cambiato?: unknown, giaNuovo = true) {
  const troppoPresto = useIlTempoDiVederla(cambiato, giaNuovo);
  return useCallback(
    (evento: React.MouseEvent) => {
      if (!troppoPresto(evento)) return;
      evento.preventDefault();
      evento.stopPropagation();
    },
    [troppoPresto],
  );
}
// Una pagina aperta da un'altra pagina di Connetto può comparire sotto il dito. Aperta dall'indirizzo, da un messaggio o ricaricata, no: lì il
// primo tocco conta subito.
export const useDaUnaPagina = () => useNavigationType() !== NavigationType.Pop;

// In cima a un modulo con più campi, dopo un invio con errori: quanti campi correggere. Il fuoco ci va a ogni invio
// («risposta» cambia), così chi usa un lettore di schermo sente l'errore e poi trova i campi segnati.
export function CampiDaCorreggere({ quanti, risposta }: { quanti: number; risposta: unknown }) {
  const riepilogo = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (quanti > 0) riepilogo.current?.focus();
  }, [risposta, quanti]);
  if (quanti === 0) return null;
  return (
    <p ref={riepilogo} tabIndex={-1} role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra outline-offset-2">
      {quanti === 1 ? "C'è un campo da correggere: è segnato qui sotto." : `Ci sono ${String(quanti)} campi da correggere: sono segnati qui sotto.`}
    </p>
  );
}

// I pulsanti dei fogli (DESIGN.md, «Componenti e token», «Pulsanti nei fogli»): sul telefono uno sotto l'altro, a tutta
// larghezza e alti 52 px, il principale sopra; sul computer affiancati, larghi e alti uguali (48 px), il principale a
// sinistra (decisione dell'utente del 13/12/2026): l'ordine della pagina è quello degli occhi, di Tab e dello screen reader.
// Sul telefono, dove è largo quanto il foglio, il testo ingrandito va a capo invece di uscire dal pulsante.
const nelFoglio = "min-h-13 w-full rounded-full px-5 py-3 text-center text-base font-forte laterale:min-h-12 laterale:flex-1 laterale:whitespace-nowrap";
export const principaleNelFoglio = `${nelFoglio} bg-principale text-su-principale transition-transform duration-(--durata-pressione) active:scale-97 disabled:opacity-60 motion-reduce:active:scale-100`;
export const secondarioNelFoglio = `${nelFoglio} bg-pulsante-secondario text-testo`;
// Il pulsante spento «con il perché» (DESIGN.md, «Interazioni e stati (percorso 1)»): leggibile, raggiungibile con Tab,
// la pressione non lo abbassa.
export const spentoNelFoglio = `${nelFoglio} border border-contorno bg-pulsante-secondario text-testo-secondario`;
// Un collegamento con la forma di quei pulsanti.
export const comeCollegamento = "flex items-center justify-center";
// La carta di un modulo da solo nella sua pagina: «Registra l'incasso», «Registra la consegna».
export const cartaDelModulo = "flex w-full max-w-2xl min-w-0 flex-col gap-6 rounded-carta bg-carta p-6 shadow-carta";
// Se non ci stanno affiancati (tre pulsanti, testo grande) vanno a capo invece di uscire dal foglio.
export const filaDelFoglio = "flex flex-col gap-3 laterale:flex-row laterale:flex-wrap";

// L'importo grande non va mai a capo e non si taglia: se non ci sta si rimpicciolisce, fino a 30 px (DESIGN.md, «Dati
// limite»). Accanto, se c'è posto, come è stato pagato.
export function Importo({ testo, children }: { testo: string; children?: ReactNode }) {
  return (
    <p className="@container flex flex-wrap items-baseline gap-x-3">
      <span
        className="text-importo leading-tight whitespace-nowrap tabular-nums"
        style={{ fontSize: `clamp(30px, ${String(Math.floor(180 / testo.length))}cqi, var(--text-importo))` }}
      >
        {testo}
      </span>
      {children}
    </p>
  );
}

function Spunta() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-verde stroke-[2.2]">
      <path d="M20 6 9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Il numero di un passo, o la spunta quando è fatto («Da chiudere» al banco, i passi sul foglio della ricevuta). Chi non lo
// vede lo sente dall'elenco numerato.
export function Numero({ n, fatta }: { n: number; fatta: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-8 shrink-0 items-center justify-center rounded-full text-secondario font-forte ${fatta ? "bg-verde-fondo text-verde" : "bg-accento-fondo text-accento"}`}
    >
      {fatta ? <Spunta /> : n}
    </span>
  );
}

// Un foglio: dal basso sul telefono, al centro sul computer (DESIGN.md, «Chiama»). Si apre con la pagina; «Annulla» ed
// Esc chiamano «chiudi», che riporta la pagina senza il foglio.
const ChiudiIlFoglio = createContext<() => void>(() => undefined);

export function Foglio({ id, titolo, chiudi, children }: { id: string; titolo: string; chiudi: () => void; children: ReactNode }) {
  const finestra = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const aperta = finestra.current;
    if (!aperta || aperta.open) return;
    aperta.showModal();
    // Il browser mette il fuoco sul primo comando: fra due scelte sembrerebbe scelta quella, non quella di adesso (sessione 6e).
    if (document.activeElement?.matches("input[type=radio]")) aperta.querySelector<HTMLElement>("input[type=radio]:checked")?.focus();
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
        className="mx-0 mt-auto mb-0 max-h-[92svh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-carta bg-carta p-6 text-testo shadow-carta backdrop:bg-velo laterale:m-auto laterale:max-w-lg laterale:rounded-carta"
      >
        <div className="flex flex-col gap-4">
          <h2 id={`${id}-titolo`} className="text-sezione wrap-anywhere">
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

// L'attesa: un cerchio che gira, fermo con il movimento ridotto (DESIGN.md, «Attesa dopo la pressione»).
export function Rotella({ className }: { className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`size-5 shrink-0 fill-none stroke-current stroke-[2.6] motion-safe:animate-spin ${className}`}>
      <circle cx="12" cy="12" r="9" className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" strokeLinecap="round" />
    </svg>
  );
}

// Il pulsante che resta spento finché manca qualcosa, con il motivo sotto: se lo si tocca, il motivo si rilegge.
// Durante l'invio è spento davvero: un secondo tocco non conta; dopo 300 ms compare l'attesa, senza cambiare larghezza.
export function PulsanteConPerche({
  testo,
  perche,
  id,
  occupato = false,
  secondario = false,
  premi,
}: {
  testo: string;
  perche: string | null;
  id: string;
  occupato?: boolean;
  // Grigio, quando non è la cosa da fare adesso.
  secondario?: boolean;
  // Non manda il modulo in cui sta: fa questo.
  premi?: (evento: React.MouseEvent) => void;
}) {
  const [annuncio, setAnnuncio] = useState(0);
  return (
    <div className="flex flex-col gap-2 laterale:flex-1">
      <button
        type={premi ? "button" : "submit"}
        disabled={occupato}
        aria-disabled={perche ? true : undefined}
        aria-describedby={perche ? id : undefined}
        onClick={(evento) => {
          if (!perche) {
            premi?.(evento);
            return;
          }
          evento.preventDefault();
          setAnnuncio((n) => n + 1);
        }}
        className={perche ? spentoNelFoglio : secondario ? `${secondarioNelFoglio} disabled:opacity-60` : principaleNelFoglio}
      >
        <span className="relative">
          {testo}
          {occupato && (
            <Rotella className="absolute top-1/2 left-full ml-2 -translate-y-1/2 opacity-100 transition-opacity duration-0 delay-(--durata-prima-dell-attesa) starting:opacity-0" />
          )}
        </span>
      </button>
      {perche && (
        <p id={id} key={annuncio} role={annuncio > 0 ? "status" : undefined} className="text-secondario text-testo-secondario wrap-anywhere">
          {perche}
        </p>
      )}
    </div>
  );
}

// La conferma al suo posto (DESIGN.md, «Interazioni e stati (percorso 1)»): riquadro tenue verde con la spunta; il fuoco
// va lì e lo screen reader la legge con calma.
// «seLibero»: arriva da sola dopo un po', quindi il fuoco lo prende solo se nessuno intanto è andato altrove. È libero anche
// se sta su ciò che contiene la destinazione: su Safari un tocco dà il fuoco a <main>, non al pulsante.
export const fuocoLibero = (dove: Element | null) => {
  const adesso = document.activeElement;
  return !adesso || !dove || adesso.contains(dove) || dove.contains(adesso);
};
export function Conferma({ testo, seLibero = false }: { testo: string; seLibero?: boolean }) {
  const riquadro = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!seLibero || fuocoLibero(riquadro.current)) riquadro.current?.focus();
  }, [testo, seLibero]);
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
      <span className="min-w-0 wrap-anywhere">{testo}</span>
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

// Il primo Tab salta marchio, schede e comandi del telaio (WCAG 2.4.1; Sara simulata con la sola tastiera, fine del pezzo
// 2). Con JavaScript sposta il fuoco senza cambiare l'indirizzo, così «Indietro» non si ferma qui. Vuole un elemento con
// id «contenuto» e tabIndex -1.
export function VaiAlContenuto() {
  return (
    <a
      href="#contenuto"
      onClick={(evento) => {
        const contenuto = document.getElementById("contenuto");
        if (!contenuto) return;
        evento.preventDefault();
        contenuto.focus();
      }}
      className="sr-only z-50 rounded-interno bg-pannello px-4 py-3 text-base font-forte text-rame underline underline-offset-4 shadow-carta focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
    >
      Vai al contenuto
    </a>
  );
}
