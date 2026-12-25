import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Numero } from "../componenti.tsx";

// Il foglio della ricevuta accanto alla carta, prima e dopo aver registrato: per l'incasso (sessione 5c; DESIGN.md, «Testi e
// forme dell'agente nella sessione 5c») e per la consegna (sessione 6c).

// La carta e, dove c'è posto, il foglio accanto, mai più stretto di 280 px: si stringe la carta. Sul telefono un A4 intero
// non si leggerebbe: lì resta la carta sola.
export const conIlFoglio = "flex flex-col gap-6 due-colonne:flex-row due-colonne:items-start";
// La stessa misura di «due-colonne» in tema.css.
const DUE_COLONNE = "(min-width: 1120px)";

// Dopo quanto tempo senza scrivere si ridisegna il foglio.
export const PRIMA_DI_RIDISEGNARE = 300;

// Il foglio in piccolo: «undefined» prima di disegnarlo, «null» quando così non si registra. Lo schermo stretto non lo scarica
// («lazy» su ciò che è nascosto). Allo screen reader dice solo che cos'è: le stesse cose sono scritte nella pagina. «salvata»: la
// ricevuta è già fatta.
export function IlFoglio({
  a,
  didascalia,
  testo,
  quando,
  nonRiuscito = false,
  salvata = false,
}: {
  a: string | null | undefined;
  didascalia: string;
  testo: string;
  quando?: string;
  nonRiuscito?: boolean;
  salvata?: boolean;
}) {
  const [fallito, setFallito] = useState<string | null>(null);
  const guasto = nonRiuscito || (fallito !== null && fallito === a);
  return (
    <figure className="sticky top-6 hidden min-w-70 max-w-[23.25rem] flex-1 flex-col gap-2 due-colonne:flex">
      <figcaption className="text-secondario text-testo-secondario">{didascalia}</figcaption>
      <div className="grid aspect-[210/297] w-full place-items-center overflow-hidden rounded-miniatura border border-linea bg-tenue">
        {a && !guasto ? (
          <img
            src={a}
            alt={testo}
            width={744}
            height={1052}
            loading="lazy"
            decoding="async"
            onError={() => {
              setFallito(a);
            }}
            className="size-full"
          />
        ) : (
          a !== undefined && (
            <p className="max-w-56 text-center text-secondario text-testo-secondario">
              {/* Se il server non sa disegnarlo, forse non sa fare nemmeno la ricevuta: solo di quella salvata si può dire che c'è. */}
              {guasto ? `Il foglio in piccolo non si è caricato.${salvata ? " Il resto funziona lo stesso." : ""}` : quando}
            </p>
          )
        )}
      </div>
    </figure>
  );
}

const quandoCambia = (avvisa: () => void) => {
  const schermo = window.matchMedia(DUE_COLONNE);
  schermo.addEventListener("change", avvisa);
  return () => {
    schermo.removeEventListener("change", avvisa);
  };
};

// Il foglio di un modulo con un nome o un motivo scritti a mano: si chiede con un invio, perché nell'indirizzo resterebbero
// nella cronologia e nei registri. «campi»: null quando così non si registra. Dove il foglio non si vede non si chiede.
export function useFoglioDelModulo(indirizzo: string, campi: FormData | null | undefined) {
  const siVede = useSyncExternalStore(quandoCambia, () => window.matchMedia(DUE_COLONNE).matches, () => false);
  const [foglio, setFoglio] = useState<{ a: string | null; nonRiuscito?: true }>();
  useEffect(() => {
    if (!siVede || !campi) return;
    const fine = new AbortController();
    const chiedi = async () => {
      try {
        const risposta = await fetch(indirizzo, { method: "POST", body: campi, signal: fine.signal });
        // Il server sa qualcosa che la pagina non sa ancora: così non si registra.
        if (risposta.status === 404) setFoglio({ a: null });
        else if (risposta.headers.get("content-type") !== "image/png") setFoglio({ a: null, nonRiuscito: true });
        else {
          const immagine = await risposta.blob();
          if (!fine.signal.aborted) setFoglio({ a: URL.createObjectURL(immagine) });
        }
      } catch {
        if (!fine.signal.aborted) setFoglio({ a: null, nonRiuscito: true });
      }
    };
    void chiedi();
    return () => {
      fine.abort();
    };
  }, [siVede, indirizzo, campi]);
  // L'immagine di prima si libera quando non si vede più.
  const a = foglio?.a;
  useEffect(
    () => () => {
      if (a) URL.revokeObjectURL(a);
    },
    [a],
  );
  return campi === null ? { a: null } : foglio;
}

// Un passo sul foglio, con il suo numero.
export function Passo({ n, conPulsante, children }: { n: number; conPulsante?: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <div className={conPulsante ? "pt-2" : undefined}>
        <Numero n={n} fatta={false} />
      </div>
      <div className={`flex min-w-0 flex-1 flex-col gap-2 text-base wrap-anywhere ${conPulsante ? "" : "pt-1"}`}>{children}</div>
    </li>
  );
}
