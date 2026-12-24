import { useState } from "react";
import { Form } from "react-router";
import { AnnullaNelFoglio, CampiDaCorreggere, campoDiTesto, filaDelFoglio, Foglio, principaleNelFoglio, Riquadro, secondarioNelFoglio, spentoNelFoglio } from "../componenti.tsx";
import { CampiDellaRegola } from "./campi-dell-incarico.tsx";
import { leggiLaRegola, regolaCompleta, type ImportiDelMese, type RegolaDalModulo } from "./compenso.ts";
import type { ErroreDellaFirma, ErroriDelFoglio } from "./compenso.server.ts";
import { idDelFirmatario, type StatoDellIncarico } from "./incarico.ts";

// «Aggiungi la regola del compenso» a una casa già attiva (sessione 6a, scelta K; DESIGN.md, «Testi e forme dell'agente
// nella sessione 6a»), in tre passi nello stesso foglio: come si calcola, il foglio aggiornato da stampare, il giorno
// scritto accanto a ogni firma. Le regole sono in compenso.server.ts: qui solo la forma.
export type RispostaDelCompenso = { tipo: "compenso"; errori: ErroriDelFoglio; campi: RegolaDalModulo & { firme: { id: string; giorno: string }[] } };

const ERRORI_DELLA_FIRMA: Record<ErroreDellaFirma, string> = {
  manca: "Scrivi il giorno scritto accanto alla firma.",
  "non-valida": "Scrivi il giorno come sul foglio, per esempio 21/01/2027.",
  "dopo-oggi": "Il giorno della firma non può essere dopo oggi.",
  "prima-dell-attivazione": "È prima che la casa fosse attiva: controlla il giorno.",
  "senza-rappresentante": "Quel giorno la società non ha un rappresentante in Connetto: controlla il giorno, o la pagina della società.",
};
const titoletto = "text-occhiello uppercase tracking-wide text-testo-secondario";

export function FoglioDelCompenso({
  stato,
  mese,
  qui,
  cambiata,
  risposta,
  chiudi,
  occupato,
}: {
  stato: StatoDellIncarico;
  // Il canone di oggi; null se nella locazione manca ancora.
  mese: ImportiDelMese | null;
  qui: string;
  cambiata: boolean;
  risposta: RispostaDelCompenso | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  // Solo i tre campi: finiscono nell'indirizzo del foglio da stampare, e le firme non ci vanno.
  const { come = "", valore = "", iva = "" } = risposta?.campi ?? {};
  const inviata: RegolaDalModulo = { come, valore, iva };
  const [regola, setRegola] = useState(inviata);
  const [annuncio, setAnnuncio] = useState(0);
  const errori = risposta?.errori ?? {};
  const letta = leggiLaRegola(regola);
  const siStampa = regolaCompleta(letta.regola) !== null && Object.keys(letta.errori).length === 0;
  const quanti = Object.keys(errori).filter((e) => e !== "firme").length + Object.keys(errori.firme ?? {}).length;
  const classi = (aspetto: string) => `${aspetto} flex items-center justify-center self-start`;
  return (
    <Foglio id="foglio-compenso" titolo="Aggiungi la regola del compenso" chiudi={chiudi}>
      <p className="text-base text-testo-secondario">
        L&apos;incarico firmato dice che il compenso si trattiene, non quanto. La regola vale quando il foglio aggiornato è firmato da tutti i
        proprietari: il resto dell&apos;incarico non cambia.
      </p>
      {cambiata && <Riquadro id="compenso-cambiato" testo="L'incarico è cambiato mentre lo scrivevi: ricontrolla, stampa di nuovo e fallo firmare." />}
      <Form method="post" action={qui} className="flex flex-col gap-6">
        <input type="hidden" name="intento" value="compenso" />
        <input type="hidden" name="versione" value={stato.versione ?? ""} />
        <CampiDaCorreggere quanti={quanti} risposta={risposta} />
        <section aria-labelledby="compenso-regola" className="flex flex-col gap-3">
          <h3 id="compenso-regola" className={titoletto}>
            1. La regola
          </h3>
          <CampiDellaRegola
            prima={inviata}
            errori={errori}
            mese={mese ? { ...mese, esempio: false } : { canone: 100_000, oneri: 10_000, esempio: true }}
            prefisso="compenso"
            cambia={setRegola}
          />
        </section>
        <section aria-labelledby="compenso-stampa" className="flex flex-col gap-3 border-t border-linea pt-4">
          <h3 id="compenso-stampa" className={titoletto}>
            2. Il foglio da firmare
          </h3>
          {siStampa ? (
            <a href={`${qui}/incarico?${new URLSearchParams(regola).toString()}`} target="_blank" rel="noopener" className={classi(secondarioNelFoglio)}>
              Stampa l&apos;incarico aggiornato
            </a>
          ) : (
            <>
              <button
                type="button"
                aria-disabled
                aria-describedby="compenso-perche"
                onClick={() => {
                  setAnnuncio((n) => n + 1);
                }}
                className={classi(spentoNelFoglio)}
              >
                Stampa l&apos;incarico aggiornato
              </button>
              <p id="compenso-perche" key={annuncio} role={annuncio > 0 ? "status" : undefined} className="text-secondario text-testo-secondario">
                Prima scrivi la regola intera, qui sopra.
              </p>
            </>
          )}
        </section>
        <section aria-labelledby="compenso-firme" className="flex flex-col gap-3 border-t border-linea pt-4">
          <h3 id="compenso-firme" className={titoletto}>
            3. Le firme
          </h3>
          <p id="compenso-firme-aiuto" className="text-base">
            Quando il foglio è firmato da tutti, scrivi il giorno accanto a ogni firma.
          </p>
          {stato.firmatari.map((f) => {
            const id = idDelFirmatario(f);
            const errore = errori.firme?.[id];
            return (
              <div key={id} className="flex flex-col gap-2">
                <label htmlFor={`compenso-firma-${id}`} className="text-base font-forte wrap-anywhere">
                  {f.tipo === "persona" ? `${f.nome} ha firmato il` : `Firma per ${f.ragioneSociale} del`}
                </label>
                <input
                  id={`compenso-firma-${id}`}
                  name={`firma_${id}`}
                  type="date"
                  defaultValue={risposta?.campi.firme.find((x) => x.id === id)?.giorno ?? ""}
                  autoComplete="off"
                  aria-invalid={errore ? true : undefined}
                  aria-describedby={[errore && `compenso-firma-${id}-errore`, "compenso-firme-aiuto"].filter(Boolean).join(" ")}
                  className={`${campoDiTesto} max-w-60`}
                />
                {errore && (
                  <p id={`compenso-firma-${id}-errore`} className="text-secondario font-forte text-ambra">
                    {ERRORI_DELLA_FIRMA[errore]}
                  </p>
                )}
              </div>
            );
          })}
        </section>
        <div className={filaDelFoglio}>
          <button type="submit" disabled={occupato} className={principaleNelFoglio}>
            Salva l&apos;incarico firmato
          </button>
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}
