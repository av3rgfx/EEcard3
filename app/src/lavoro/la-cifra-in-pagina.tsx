import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { principaleNelFoglio, Rotella, secondarioNelFoglio, useIlTempoDiVederla } from "../componenti.tsx";
import { controllaLaCifra, type DaLeggere, type Esito, type GiaLetti } from "./controlla-la-cifra.ts";
import { euro, unita } from "./importi.ts";

// «È il file giusto?» accanto a «Invia» (pezzo 7, sessione 7l; DESIGN.md, «Testi e forme dell'agente nella sessione 7l»). Lo strumento che legge si
// scarica da qui, solo quando c'è qualcosa da leggere.

export type Avviso = Exclude<Esito["esito"], "trovata" | "non-si-apre">;
// «quale»: che cosa si guarda e con che cifre. Ciò che vale per uno non vale per un altro. Stato null: non c'è niente da controllare.
export type LaCifra = { quale: string | null; stato: Esito | "leggo" | null; avviso: Avviso | null };

const numeri = new WeakMap<Blob, number>();
let quanti = 0;
function numeroDi(file: Blob): number {
  const numero = numeri.get(file) ?? ++quanti;
  numeri.set(file, numero);
  return numero;
}

// «pausa»: si sta facendo altro, e un telefono fa una cosa per volta. Ciò che si sa già resta.
export function useLaCifra(cosa: DaLeggere | null, attese: readonly number[], pausa: boolean): LaCifra {
  const [finito, setFinito] = useState<{ quale: string; esito: Esito } | null>(null);
  const giaLetti = useRef<GiaLetti>(null);
  const quale = cosa && attese.length > 0 ? `${(cosa.tipo === "pdf" ? [cosa.file] : cosa.pagine).map(numeroDi).join()} ${attese.join()}` : null;
  const daFare = quale !== null && !pausa && finito?.quale !== quale;
  useEffect(() => {
    if (!daFare || !cosa) return;
    const smetti = new AbortController();
    giaLetti.current ??= new WeakMap();
    void controllaLaCifra(cosa, attese, giaLetti.current, () => import("./leggi-il-documento.ts"), smetti.signal).then((esito) => {
      if (!smetti.signal.aborted) setFinito({ quale, esito });
    });
    return () => {
      smetti.abort();
    };
  }, [quale, daFare]);
  const stato = quale === null ? null : finito?.quale === quale ? finito.esito : "leggo";
  return { quale, stato, avviso: stato && stato !== "leggo" && stato.esito !== "trovata" && stato.esito !== "non-si-apre" ? stato.esito : null };
}

// «importo»: quale manca, in parole; «chi»: chi vedrà il documento; «foto»: quante, zero se è un PDF; «partito»: è già caricato, e non si sceglie più.
export type InParole = { importo: string; chi: readonly string[]; foto: number; partito: boolean };
export function avvisoInParole(avviso: Avviso, { importo, chi, foto, partito }: InParole): { titolo: string; testo: string } {
  const loVede = `${chi.length > 1 ? "vedranno" : "vedrà"} ${chi.join(" e ")}.`.replace(/\.\.$/, ".");
  if (avviso === "manca") return { titolo: "Hai scelto il file giusto?", testo: `Non troviamo ${importo}. Questo documento lo ${loVede}` };
  if (avviso === "non-parte") return { titolo: "Questa volta non riusciamo a controllare l'importo.", testo: `Guarda tu che sia la contabile giusta: la ${loVede}` };
  const titolo = foto === 0 ? "Questo PDF non si legge bene." : foto > 1 ? "Queste foto non si leggono bene." : "Questa foto non si legge bene.";
  const poi = foto === 0 || partito ? "Guarda tu che sia la contabile giusta: la" : foto > 1 ? "Prova a rifarle con più luce, oppure caricale così: le" : "Prova a rifarla con più luce, oppure caricala così: la";
  return { titolo, testo: `Non possiamo controllare l'importo. ${poi} ${loVede}` };
}
export const rifaiOScegli = (avviso: Avviso | null, foto: number) => (avviso === "non-si-legge" && foto === 1 ? "Rifai la foto" : "Scegli un altro file");

const AVVISO = "cifra-avviso";
// «La contabile è caricata.»
export const CARICATA = "contabile-caricata";
// Dove si sceglie il file: sotto l'avviso c'è lo stesso, e quando l'avviso se ne va resta questo.
export const IL_FILE = "file";
// «Invia», con ciò che si sa della cifra. Chi preme mentre si legge non preme due volte: si aspetta, e poi parte o si vede l'avviso. Aspettare vale per
// ciò che c'era allora: se intanto cambia qualcosa si preme di nuovo. «Che cosa»: i mesi e a chi, e le scelte del file cominciate, anche se poi si tiene
// quello di prima. «Fin qui»: tutto ciò che si vede fino ai pulsanti.
export function useInviaConLaCifra({ quale: delFile, stato, avviso }: LaCifra, cheCosa: string, finQui: string, manda: () => unknown, caricata: boolean) {
  const quale = `${delFile ?? ""} ${cheCosa}`;
  const [premuto, setPremuto] = useState<string | null>(null);
  const aspetta = premuto === quale && stato === "leggo";
  const troppoPresto = useIlTempoDiVederla(`${finQui} ${avviso ?? ""}`);
  const zona = useRef<HTMLDivElement>(null);
  const guardaLAvviso = () => {
    document.getElementById(AVVISO)?.focus({ preventScroll: true });
    // Con i suoi pulsanti, se ci stanno.
    zona.current?.scrollIntoView({ block: "nearest" });
  };
  useEffect(() => {
    if (premuto === null || aspetta) return;
    setPremuto(null);
    if (premuto !== quale) return;
    if (avviso) guardaLAvviso();
    else void manda();
  }, [premuto, aspetta]);
  // Con l'avviso i pulsanti cambiano: chi era su uno di quelli spariti, con la tastiera, non riparte dalla cima della pagina.
  const eraQui = useRef(false);
  useEffect(() => {
    const eQui = () => {
      eraQui.current = zona.current?.contains(document.activeElement) ?? false;
    };
    const segui = ({ type, target }: FocusEvent) => {
      if (type === "focusin") eQui();
      // Se il pulsante è sparito, o si è spento mentre parte, non se n'è andato chi premeva. Il browser lo dice un attimo prima di toglierlo: si guarda dopo.
      else
        queueMicrotask(() => {
          if ((target as Node).isConnected && !(target as HTMLElement).matches(":disabled")) eQui();
        });
    };
    document.addEventListener("focusin", segui);
    document.addEventListener("focusout", segui);
    return () => {
      document.removeEventListener("focusin", segui);
      document.removeEventListener("focusout", segui);
    };
  }, []);
  useLayoutEffect(() => {
    if (!eraQui.current || document.activeElement !== document.body) return;
    if (caricata) document.getElementById(CARICATA)?.focus();
    else if (avviso) guardaLAvviso();
    else (zona.current?.querySelector("button") ?? document.getElementById(IL_FILE))?.focus();
  }, [avviso, caricata]);
  // «comunque»: vale per questa volta, e non si tiene da nessuna parte.
  const premi = (evento: { preventDefault: () => void; timeStamp: number }, comunque = false) => {
    evento.preventDefault();
    if (aspetta || troppoPresto(evento)) return;
    if (stato === "leggo") setPremuto(quale);
    else if (avviso && !comunque) guardaLAvviso();
    else void manda();
  };
  return { premi, aspetta, zona };
}
export const COMUNQUE = "Carica comunque";
// Non è il pulsante del modulo: con «Invio» da tastiera, da un altro campo, non si carica niente comunque.
export const CaricaComunque = ({ fermo, forte, premi }: { fermo: boolean; forte: boolean; premi: (evento: React.MouseEvent, comunque: boolean) => void }) => (
  <button
    type="button"
    disabled={fermo}
    onClick={(evento) => {
      premi(evento, true);
    }}
    className={`${forte ? principaleNelFoglio : secondarioNelFoglio} disabled:opacity-60`}>
    {COMUNQUE}
  </button>
);

// Sopra i pulsanti, dove si guarda prima di premere. Mentre legge, e se la cifra c'è, è una riga sola alta uguale: il pulsante non si sposta.
export function LaCifraInPagina({ cifra: { stato, avviso }, parole }: { cifra: LaCifra; parole: InParole }) {
  if (!stato) return null;
  const detto = avviso && avvisoInParole(avviso, parole);
  return (
    <div role="status">
      {detto ? (
        <p id={AVVISO} tabIndex={-1} className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo outline-offset-2 wrap-anywhere">
          <strong className="font-forte">{detto.titolo}</strong> {unita(detto.testo)}
        </p>
      ) : (
        <p className="flex min-h-6 items-center gap-3 text-base wrap-anywhere">
          {stato === "leggo" ? (
            <>
              <Rotella className="text-rame" />
              Controlliamo che ci sia l'importo…
            </>
          ) : (
            stato.esito === "trovata" && `Nel documento c'è l'importo: ${unita(euro(stato.cifra))}.`
          )}
        </p>
      )}
    </div>
  );
}
