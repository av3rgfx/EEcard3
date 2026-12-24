import { useState } from "react";
import { campoDiTesto } from "../componenti.tsx";
import { ilConto, IVA_PER_CENTO, leggiLaRegola, regolaCompleta, type ImportiDelMese, type RegolaDalModulo } from "./compenso.ts";
import { euro } from "./importi.ts";

// I campi dell'incarico che servono in due posti: «Al banco», quando si scrive, e la scheda di una casa già attiva, quando
// si aggiunge la regola del compenso (sessione 6a). Le regole sono in compenso.ts: qui solo la forma.

export const scelta = "flex min-h-11 items-center gap-3 text-base";
export const pallino = "size-5 shrink-0 accent-rame";

// Una domanda con poche risposte, da scegliere.
export function Scelte({
  nome,
  legenda,
  scelte,
  scelto,
  errore,
  aiuto,
  prefisso,
  onScegli,
}: {
  nome: string;
  legenda: string;
  scelte: readonly (readonly [string, string])[];
  scelto: string;
  errore: string | null;
  aiuto?: string;
  prefisso: string;
  onScegli?: (valore: string) => void;
}) {
  const descritto = [aiuto ? `${prefisso}-${nome}-aiuto` : "", errore ? `${prefisso}-${nome}-errore` : ""].filter(Boolean).join(" ");
  return (
    <fieldset className="flex flex-col gap-1" aria-invalid={errore ? true : undefined} aria-describedby={descritto || undefined}>
      <legend className="mb-1 text-base font-forte">{legenda}</legend>
      {scelte.map(([valore, etichetta]) => (
        <label key={valore} className={scelta}>
          <input
            type="radio"
            name={nome}
            value={valore}
            defaultChecked={scelto === valore}
            onChange={() => onScegli?.(valore)}
            className={pallino}
          />
          <span className="wrap-anywhere">{etichetta}</span>
        </label>
      ))}
      {aiuto && (
        <p id={`${prefisso}-${nome}-aiuto`} className="text-secondario text-testo-secondario">
          {aiuto}
        </p>
      )}
      {errore && (
        <p id={`${prefisso}-${nome}-errore`} className="text-secondario font-forte text-ambra">
          {errore}
        </p>
      )}
    </fieldset>
  );
}

const ERRORI = {
  come: "Scegli come si calcola.",
  percentuale: "Scrivi la percentuale, da 0,01 a 100, per esempio 5 o 5,5.",
  fisso: "Scrivi la cifra al mese in euro, per esempio 50 o 50,00.",
  iva: "Scegli una delle due risposte.",
} as const;

// Come si calcola il compenso trattenuto: tre domande brevi e, mentre si scrive, il conto su un mese. «mese»: quello
// della casa; null se il canone o le spese mancano ancora, e allora il conto è su un mese d'esempio.
const MESE_DI_ESEMPIO: ImportiDelMese = { canone: 100_000, oneri: 10_000 };
export function CampiDellaRegola({
  prima,
  errori,
  mese: suo,
  prefisso,
  cambia,
}: {
  prima: RegolaDalModulo;
  errori: { [campo in keyof RegolaDalModulo]?: unknown };
  mese: ImportiDelMese | null;
  prefisso: string;
  cambia?: (regola: RegolaDalModulo) => void;
}) {
  const mese = suo ?? MESE_DI_ESEMPIO;
  const [scritta, setScritta] = useState(prima);
  const segui = (nuovo: Partial<RegolaDalModulo>) => {
    const intera = { ...scritta, ...nuovo };
    setScritta(intera);
    cambia?.(intera);
  };
  const letta = leggiLaRegola(scritta);
  const regola = Object.keys(letta.errori).length > 0 ? null : regolaCompleta(letta.regola);
  const [conto] = regola ? ilConto(regola, mese, [mese.canone + mese.oneri]) : [];
  const fisso = scritta.come === "fisso";
  // Un errore resta finché la risposta è quella inviata («prima»): appena si corregge non è più segnata come sbagliata.
  const sbagliato = (campo: keyof RegolaDalModulo) => Boolean(errori[campo]) && scritta[campo] === prima[campo];
  const errore = sbagliato("valore") ? ERRORI[fisso ? "fisso" : "percentuale"] : null;
  const id = `${prefisso}-valore`;
  return (
    <div className="flex flex-col gap-4">
      <Scelte
        nome="come"
        legenda="Come si calcola il compenso"
        scelte={[
          ["percentuale-canone-e-spese", "Percentuale di canone e spese"],
          ["percentuale-canone", "Percentuale del canone, senza le spese"],
          ["fisso", "Cifra fissa al mese"],
        ]}
        scelto={scritta.come}
        errore={sbagliato("come") ? ERRORI.come : null}
        prefisso={prefisso}
        onScegli={(come) => {
          // «5» per cento e «5» euro sono due cose diverse: cambiando fra le due, il numero si riscrive.
          segui((come === "fisso") === fisso || scritta.come === "" ? { come } : { come, valore: "" });
        }}
      />
      {scritta.come !== "" && (
        <div className="flex flex-col gap-2">
          <label htmlFor={id} className="text-base font-forte">
            {fisso ? "Cifra al mese" : "Percentuale"}
          </label>
          <div className="flex max-w-40 items-center gap-2">
            <input
              id={id}
              name="valore"
              inputMode="decimal"
              value={scritta.valore}
              onChange={(evento) => {
                segui({ valore: evento.target.value });
              }}
              autoComplete="off"
              maxLength={20}
              aria-invalid={errore ? true : undefined}
              aria-describedby={errore ? `${id}-errore` : undefined}
              className={campoDiTesto}
            />
            <span className="shrink-0 text-base text-testo-secondario">{fisso ? "€" : "%"}</span>
          </div>
          {errore && (
            <p id={`${id}-errore`} className="text-secondario font-forte text-ambra">
              {errore}
            </p>
          )}
        </div>
      )}
      <Scelte
        nome="iva"
        legenda="IVA"
        scelte={[
          ["compresa", "Compresa"],
          ["da-aggiungere", `Da aggiungere, al ${String(IVA_PER_CENTO)}%`],
        ]}
        scelto={scritta.iva}
        errore={sbagliato("iva") ? ERRORI.iva : null}
        prefisso={prefisso}
        onScegli={(iva) => {
          segui({ iva });
        }}
      />
      <p role="status" id={`${prefisso}-conto`} className="rounded-interno bg-tenue px-4 py-3 text-base wrap-anywhere">
        {conto ? (
          <>
            {suo ? "Con" : "Per esempio, con"} {euro(mese.canone)} di canone
            {mese.oneri > 0 && ` e ${euro(mese.oneri)} di spese`}: a ƎE <span className="font-forte">{euro(conto.compenso)}</span>, alla proprietà{" "}
            <span className="font-forte">{euro(conto.netto)}</span>.
          </>
        ) : (
          "Quando la regola è completa, qui vedi il conto su un mese."
        )}
      </p>
    </div>
  );
}
