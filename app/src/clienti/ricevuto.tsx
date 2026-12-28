import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useActionData, useFetcher, useLocation, useSearchParams } from "react-router";
import { comeCollegamento, Conferma, filaDelFoglio, fuocoLibero, pallino, PulsanteConPerche, pulsanteSulFondo, scelta, secondarioNelFoglio, useDaUnaPagina, useTuttoDaVedere } from "../componenti.tsx";
import { Controllo, useConJavaScript, useControllo } from "../lavoro/una-volta-sola.tsx";
import { conIlPunto } from "./giorni.ts";
import { ConIlNumero } from "./chiama.tsx";

// Ciò che fa chi riceve i soldi (pezzo 6, sessione 6e; DESIGN.md, «Consegna inviata», «Interazioni e stati (percorso 1)» e
// «Testi e forme dell'agente nella sessione 6e»): «Ricevuto», con «Annulla» per 8 secondi, e «Cambia».

type Esito = { esito: string; consegna?: string };

const quandoCambiaLaRete = (avvisa: () => void) => {
  window.addEventListener("online", avvisa);
  window.addEventListener("offline", avvisa);
  return () => {
    window.removeEventListener("online", avvisa);
    window.removeEventListener("offline", avvisa);
  };
};
export const useInRete = () => useSyncExternalStore(quandoCambiaLaRete, () => navigator.onLine, () => true);

// Quanto dura «Annulla»: la linea che si accorcia dura lo stesso (--durata-annulla, tema.css).
const ANNULLA_PER = 8_000;
// Dopo gli 8 secondi, se nessuno ha premuto «Annulla» e la pagina è ancora qui.
export function useFraPoco(attesa: boolean, fai: () => void) {
  const manda = useRef(fai);
  useEffect(() => {
    manda.current = fai;
  });
  useEffect(() => {
    if (!attesa) return;
    const sveglia = setTimeout(() => {
      manda.current();
    }, ANNULLA_PER);
    return () => {
      clearTimeout(sveglia);
    };
  }, [attesa]);
}
// Al posto del pulsante, mentre si può ancora annullare. «cosa»: che cosa parte, se la pagina non lo dice già qui sopra.
export function PartePoi({ id, cosa, annulla }: { id: string; cosa?: string; annulla: () => void }) {
  return (
    <div className="flex flex-col gap-3 overflow-hidden rounded-interno border border-linea bg-carta">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pt-3">
        <p role="status" id={id} className="min-w-0 flex-1 basis-40 text-base">
          <span className="font-forte">Parte tra pochi secondi.</span> {cosa && `${cosa} `}Resta su questa pagina.
        </p>
        <button type="button" className={pulsanteSulFondo} aria-describedby={id} onClick={annulla}>
          Annulla
        </button>
      </div>
      <span aria-hidden="true" className="si-accorcia h-1 bg-rame motion-reduce:invisible" />
    </div>
  );
}
export const SENZA_RETE = "Serve la rete per mandare il «Ricevuto». Torna attivo da solo quando la rete c'è.";
const RIPROVA = "Riprova tra poco; se non va ancora, chiama ƎE.";
const NON_PARTITO: Partial<Record<string, string>> = {
  "non-registrato": `Il «Ricevuto» non è partito. Il collegamento si è interrotto: la consegna resta da confermare. ${RIPROVA}`,
  "senza-ricevuta": `Il «Ricevuto» non è partito: la consegna resta da confermare. ${RIPROVA}`,
  "nome-da-riscrivere": "Il «Ricevuto» non è partito: il tuo nome ha una lettera che sulla ricevuta non si può stampare. Per correggerla chiama ƎE, poi premi di nuovo.",
};

// «Ricevuto» parte 8 secondi dopo il tocco, se la pagina è ancora aperta. Prima che la pagina abbia JavaScript il tocco non
// manda niente: apre la stessa pagina con una domanda (?ricevuto=).
export function Ricevuto({ consegna, contabile, telefono, premuto }: { consegna: string; contabile: string | null; telefono: string | null; premuto: () => void }) {
  const invio = useFetcher<Esito>();
  const senzaJavaScript = useActionData<Esito>();
  const risposta = invio.data ?? (senzaJavaScript?.consegna === consegna ? senzaJavaScript : undefined);
  const [controllo, daCapo] = useControllo(invio.data);
  const [attesa, setAttesa] = useState(false);
  const inRete = useInRete();
  const [parametri] = useSearchParams();
  const occupato = invio.state !== "idle";
  const momento = attesa ? "attesa" : controllo === "controllo" ? "controllo" : "pulsante";

  // Come per i soldi di chi abita (arrivo.tsx): il secondo di due tocchi non preme ciò che compare sotto il dito (sessione 7m).
  const daVedere = useTuttoDaVedere(momento, useDaUnaPagina());

  useFraPoco(attesa, () => {
    setAttesa(false);
    // Se intanto la rete è caduta non è partito niente: il pulsante torna, spento, con il perché.
    if (!navigator.onLine) return;
    premuto();
    void invio.submit({ intento: "ricevuto", consegna }, { method: "post" });
  });

  // Il fuoco: su «Annulla», poi di nuovo sul pulsante, anche quando diventa «Riprova». Mai se intanto la persona è altrove
  // nella pagina: gli 8 secondi passano da soli.
  const zona = useRef<HTMLDivElement>(null);
  const prima = useRef(momento);
  useEffect(() => {
    if (prima.current !== momento && momento !== "controllo" && fuocoLibero(zona.current)) zona.current?.querySelector<HTMLElement>("button")?.focus();
    prima.current = momento;
  }, [momento]);
  // Finché la pagina si rilegge il pulsante è spento, e il fuoco non lo prende.
  const rifiutato = !occupato && invio.data !== undefined && invio.data.esito in NON_PARTITO;
  useEffect(() => {
    if (rifiutato && fuocoLibero(zona.current)) zona.current?.querySelector<HTMLElement>("button")?.focus();
  }, [rifiutato]);

  const errore = occupato ? null : (NON_PARTITO[controllo ?? risposta?.esito ?? ""] ?? null);
  const laContabile = contabile && (
    <a href={contabile} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
      Vedi la contabile
    </a>
  );
  return (
    <div ref={zona} onClickCapture={daVedere} className="flex flex-col gap-3 pt-3">
      {momento === "attesa" ? (
        <PartePoi
          id={`parte-${consegna}`}
          annulla={() => {
            setAttesa(false);
          }}
        />
      ) : momento === "controllo" ? (
        <Controllo cosa="il «Ricevuto» è arrivato" seLibero />
      ) : parametri.get("ricevuto") === consegna ? (
        <LaDomanda modulo={invio.Form} consegna={consegna} occupato={occupato} premuto={premuto} />
      ) : (
        <form
          method="get"
          className={filaDelFoglio}
          onSubmit={(evento) => {
            evento.preventDefault();
            if (occupato || !inRete) return;
            daCapo();
            setAttesa(true);
          }}
        >
          <input type="hidden" name="ricevuto" value={consegna} />
          {parametri.get("come") && <input type="hidden" name="come" value={parametri.get("come") ?? ""} />}
          <PulsanteConPerche id={`ricevuto-${consegna}`} testo={errore ? "Riprova" : "Ricevuto"} perche={inRete ? null : SENZA_RETE} occupato={occupato} />
          {laContabile}
        </form>
      )}
      {errore && momento === "pulsante" && (
        <p role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo wrap-anywhere">
          <ConIlNumero testo={errore} telefono={telefono} />
        </p>
      )}
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer items-center self-start text-base font-forte text-rame underline underline-offset-4">Non lo vedi ancora?</summary>
        <p className="pb-2 text-base wrap-anywhere">
          <ConIlNumero testo="Un bonifico arriva di solito entro il giorno lavorativo dopo. Se dopo due giorni lavorativi non c'è, chiama ƎE. Intanto non devi fare nulla." telefono={telefono} />
        </p>
      </details>
    </div>
  );
}

function LaDomanda({ modulo: Modulo, consegna, occupato, premuto }: { modulo: ReturnType<typeof useFetcher>["Form"]; consegna: string; occupato: boolean; premuto: () => void }) {
  const { pathname } = useLocation();
  // Chi vede la casa in due modi (?come=) resta in quello.
  const [parametri] = useSearchParams();
  const senzaLaDomanda = new URLSearchParams(parametri);
  senzaLaDomanda.delete("ricevuto");
  // Con JavaScript la stessa attesa è in useTuttoDaVedere: un pulsante nascosto non prende il fuoco. Se arriva mentre la domanda è già
  // comparsa, l'attesa non si tronca: resta quella di com'era all'inizio (rilettura della fine del pezzo 7).
  const conJavaScript = useConJavaScript();
  const [appenaAperta] = useState(!conJavaScript);
  return (
    <Modulo method="post" onSubmit={premuto} className="flex flex-col gap-3">
      <p className="text-base font-forte">Hai visto i soldi sul conto?</p>
      <input type="hidden" name="intento" value="ricevuto" />
      <input type="hidden" name="consegna" value={consegna} />
      <div className={filaDelFoglio}>
        <div className={`${appenaAperta ? "fra-un-attimo" : ""} flex flex-col laterale:flex-1`}>
          <PulsanteConPerche id={`domanda-${consegna}`} testo="Sì, ricevuto" perche={null} occupato={occupato} />
        </div>
        <Link to={{ pathname, search: senzaLaDomanda.toString() }} replace className={`${secondarioNelFoglio} ${comeCollegamento}`}>
          Annulla
        </Link>
      </div>
    </Modulo>
  );
}

// «Cambia» (PRODUCT.md §10.3, «Come il proprietario riceve la consegna»): chiuso è una riga. Funziona anche senza JavaScript.
const COME = { agenzia: "In agenzia", bonifico: "Con bonifico" } as const;
export function ComePreferisci({ casa, preferenza, ibanManca, perLa, telefono }: { casa: string; preferenza: keyof typeof COME; ibanManca: boolean; perLa: string | null; telefono: string | null }) {
  // Se ƎE non ha ancora il conto di chi riceve lo si dice prima e dopo aver scelto (fine del pezzo 6). Dalla 7d Connetto lo sa; ma ƎE può
  // averlo fuori da Connetto, e allora non serve richiamare.
  const seMancaIlConto = ibanManca ? `Se non le hai mai dato l'IBAN${perLa ? " della società" : ""}, chiama ƎE.` : null;
  const cheCosaVuolDire = {
    agenzia: "Passi a ritirarli in contanti, negli orari di apertura.",
    bonifico: `${perLa ? conIlPunto(`ƎE li manda sul conto di ${perLa}`) : "ƎE li manda sul tuo conto."}${seMancaIlConto ? ` ${seMancaIlConto}` : ""}`,
  };
  const invio = useFetcher<Esito>();
  const [controllo, daCapo] = useControllo(invio.data);
  const conJavaScript = useConJavaScript();
  const [aperto, setAperto] = useState(false);
  const [inviata, setInviata] = useState<string | null>(null);
  const occupato = invio.state !== "idle";
  const risposto = inviata !== null && !occupato && invio.data !== undefined && controllo !== "controllo";
  const salvata = risposto && preferenza === inviata;
  // Il controllo aveva preso il posto del pulsante, con il fuoco.
  const salva = useRef<HTMLButtonElement>(null);
  const nonSalvata = risposto && controllo === "non-registrato" && !salvata;
  useEffect(() => {
    if (nonSalvata && fuocoLibero(salva.current)) salva.current?.focus();
  }, [nonSalvata]);
  return (
    <div className="flex flex-col gap-3 border-t border-linea pt-4">
      <details
        className="group"
        open={conJavaScript ? aperto && !salvata : undefined}
        onToggle={(evento) => {
          setAperto(evento.currentTarget.open);
          if (!evento.currentTarget.open) return;
          setInviata(null);
          // Con il testo grande il browser teneva fermo ciò che sta sotto, e le scelte si aprivano fuori dallo schermo.
          evento.currentTarget.firstElementChild?.scrollIntoView({ block: "nearest" });
        }}
      >
        <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-interno outline-offset-2 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-col">
            <span className="text-secondario text-testo-secondario">Come preferisci ricevere i soldi</span>
            <span className="text-base font-forte">{COME[preferenza]}</span>
          </span>
          <span className="flex min-h-11 items-center text-base font-forte text-rame underline underline-offset-4">
            <span className="group-open:hidden">Cambia</span>
            <span className="hidden group-open:inline">Chiudi</span>
          </span>
        </summary>
        <invio.Form
          key={preferenza}
          method="post"
          className="flex flex-col gap-3 pt-3"
          onSubmit={(evento) => {
            daCapo();
            setInviata(new FormData(evento.currentTarget).get("preferenza") as string);
          }}
        >
          <input type="hidden" name="intento" value="preferenza" />
          <input type="hidden" name="casa" value={casa} />
          <fieldset className="flex flex-col gap-2">
            <legend className="sr-only">Come preferisci ricevere i soldi</legend>
            {(["agenzia", "bonifico"] as const).map((come) => (
              <label key={come} className={`${scelta} items-start`}>
                <input type="radio" name="preferenza" value={come} defaultChecked={come === preferenza} className={`${pallino} mt-0.5`} />
                <span className="flex min-w-0 flex-col">
                  <span>{COME[come]}</span>
                  <span className="text-secondario text-testo-secondario">{cheCosaVuolDire[come]}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="text-secondario text-testo-secondario">Vale per i soldi che ƎE non ti ha ancora consegnato e per i mesi dopo.</p>
          {controllo === "controllo" ? (
            <Controllo cosa="la scelta è salvata" />
          ) : (
            <button ref={salva} type="submit" disabled={occupato} className={`${pulsanteSulFondo} disabled:opacity-60 laterale:self-start laterale:px-8`}>
              Salva
            </button>
          )}
          {risposto && !salvata && (
            <p role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo">
              La scelta non è salvata. Riprova tra poco.
            </p>
          )}
        </invio.Form>
      </details>
      {salvata && <Conferma testo={`Scelta salvata: ${COME[preferenza].toLowerCase()}. La vede anche ƎE.`} />}
      {salvata && preferenza === "bonifico" && seMancaIlConto && (
        <p className="text-base wrap-anywhere">
          <ConIlNumero testo={seMancaIlConto} telefono={telefono} />
        </p>
      )}
    </div>
  );
}
