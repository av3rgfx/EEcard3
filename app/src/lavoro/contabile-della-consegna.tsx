import { useState } from "react";
import { Riquadro } from "../componenti.tsx";
import { NON_SI_LEGGE, rispostaDi } from "./carica-la-contabile.tsx";
import { doveSiCarica, rifiutoInParole, type Rifiuto } from "./contabile.ts";
import { euro, unita } from "./importi.ts";
import { DoveSiPreme, type EsitoDellInvio, IlDocumento, type LaContabile, SENZA_DOCUMENTO, useLaContabile } from "./la-contabile-da-mandare.tsx";

// La contabile in «Registra la consegna» (pezzo 6, sessione 6e; pezzo 7, sessione 7l; DESIGN.md, «Testi e forme dell'agente nella sessione 7l»): lo
// stesso pezzo di chi abita. Il documento parte prima, e il modulo manda solo il suo numero: un rifiuto si legge subito, e se la consegna non si
// registra il file non va rimandato. Un PDF parte da solo, appena si vede che dentro c'è il netto; le foto quando sono tutte, e un PDF quando il netto
// non si sa, con «Carica la contabile».

const inParole = (no: Rifiuto | "non-si-legge") => (no === "non-si-legge" ? NON_SI_LEGGE : rifiutoInParole(no));
const NON_RIUSCITA = "La contabile non si è caricata. Riprova; se non riesce ancora, ricarica la pagina.";

// «prima»: il numero di quella già caricata, quando il modulo rinasce dopo un rifiuto. «netto»: quello di adesso, come sta nel modulo. «fermo»: la
// consegna è in viaggio, o si controlla se è registrata.
export function useContabileDellaConsegna(casaId: string, prima: string, netto: number | null, fermo: boolean) {
  const [esito, setEsito] = useState<EsitoDellInvio | null>(null);
  const strada = doveSiCarica(casaId);
  return useLaContabile({
    doveLeFoto: `${strada}/foto`,
    senzaRimedio: "Questa foto non è arrivata. Ricarica la pagina e riprova; se non riesce ancora, carica il PDF della banca.",
    strada,
    attese: netto !== null && netto > 0 ? [netto] : [],
    inParole,
    esito,
    setEsito,
    // Se la rete cade si carica di nuovo: una contabile arrivata e mai usata si cancella di notte.
    controllo: "non-registrato",
    parte: () => undefined,
    risposta({ testo }) {
      const { id, avviso } = rispostaDi<{ id: string; avviso: string | null }>(testo);
      return id ? { id, avviso: avviso ?? null } : { esito: "no", testo: NON_RIUSCITA };
    },
    ridisegnata: "",
    daSolo: true,
    fermo,
    prima,
  });
}

// «sparita»: il server non ce l'ha più. È come non averla caricata, e lo si dice finché non se ne sceglie un'altra.
export function ContabileDellaConsegna({ contabile, netto, chi, sparita, descritto }: { contabile: LaContabile; netto: number | null; chi: string; sparita: boolean; descritto: string | null }) {
  const questa = { ...contabile, ...(sparita && SENZA_DOCUMENTO), inCorso: contabile.inCorso || contabile.sceltaFerma };
  return (
    <section ref={contabile.corpo} aria-labelledby="contabile-titolo" {...contabile.trascina} className="flex min-w-0 flex-col gap-4 border-t border-linea-leggera pt-4">
      <h2 id="contabile-titolo" className="text-sezione">
        Contabile del bonifico
      </h2>
      <IlDocumento contabile={questa} campo={{ descritto, sbagliato: sparita }} />
      <p className="text-secondario text-testo-secondario wrap-anywhere">{`La apre anche ${chi}.`.replace(/\.\.$/, ".")}</p>
      {(questa.siPuoInviare || questa.caricata) && (
        <DoveSiPreme contabile={questa} parole={{ importo: `il netto della consegna${netto === null ? "" : ` (${unita(euro(netto))})`}`, chi: [chi] }} pulsante="Carica la contabile" perche={questa.perche} controlla={null} fuoriDalModulo />
      )}
      {questa.errore && <Riquadro id="contabile-esito" testo={questa.errore} />}
      <noscript>
        <p className="text-base">Per caricare la contabile serve JavaScript, che in questo browser è spento.</p>
      </noscript>
    </section>
  );
}
