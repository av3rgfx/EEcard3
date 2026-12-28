import { useCallback, useEffect, useRef, useState } from "react";
import { useRevalidator } from "react-router";
import { Icona } from "../icone.tsx";
import { useConJavaScript } from "../lavoro/una-volta-sola.tsx";
import type { ContoInPagina } from "./casa.ts";
import { collegamento } from "./chiama.tsx";

// Intestatario, IBAN e causale da copiare nell'app della banca (sessione 7d; DESIGN.md, «Testi e forme dell'agente nella sessione 7d»).
// Un IBAN, o la cifra da pagare, può cambiare mentre la pagina è aperta: si controlla quando la persona ci torna, quando torna la
// rete e ogni volta che copia, e se ciò che ha copiato non è più quello scritto qui glielo dice.
// La pagina si rilegge solo se è cambiata: se la rete cade mentre rilegge, React Router mette «Connetto non risponde» al posto di
// tutto, e l'IBAN sparisce mentre la persona fa il bonifico nell'app della banca. Perciò prima si guarda la pagina di adesso, a parte.
const laCasaIn = (pagina: Document) => {
  const casa = pagina.getElementById("la-casa")?.cloneNode(true) as HTMLElement | undefined;
  // «Copia» e il suo esito ci sono solo qui: la pagina appena chiesta non ha ancora JavaScript.
  casa?.querySelectorAll("button, [role=status]").forEach((e) => {
    e.remove();
  });
  return casa?.textContent;
};
function useRileggiSeCambia() {
  const { revalidate } = useRevalidator();
  const inCorso = useRef<AbortController>(null);
  useEffect(() => () => inCorso.current?.abort(), []);
  return useCallback(async () => {
    inCorso.current?.abort();
    const { signal } = (inCorso.current = new AbortController());
    try {
      const risposta = await fetch(window.location.href, { cache: "no-store", signal });
      if (risposta.status >= 500) return;
      const adesso = new DOMParser().parseFromString(await risposta.text(), "text/html");
      if (laCasaIn(adesso) !== laCasaIn(document)) await revalidate();
    } catch {
      // Senza rete, o usciti dalla pagina: resta tutto com'è.
    }
  }, [revalidate]);
}

// Ciò che si è copiato è ancora fra i dati da usare: il nome può cambiare, «Causale per marzo» o «Causale», e il testo restare quello.
export const eAncoraQuello = (conto: ContoInPagina, copiato: string) => conto.voci.some((v) => v.copia === copiato);

export function DatiDelBonifico({ conto }: { conto: ContoInPagina }) {
  const conJavaScript = useConJavaScript();
  const rileggi = useRileggiSeCambia();
  const [copiato, setCopiato] = useState<{ nome: string; copia: string; riuscito: boolean } | null>(null);
  useEffect(() => {
    const torna = () => {
      if (document.visibilityState === "visible") void rileggi();
    };
    document.addEventListener("visibilitychange", torna);
    window.addEventListener("online", torna);
    return () => {
      document.removeEventListener("visibilitychange", torna);
      window.removeEventListener("online", torna);
    };
  }, [rileggi]);
  const copia = async (nome: string, testo: string) => {
    let riuscito = true;
    try {
      await navigator.clipboard.writeText(testo);
    } catch {
      riuscito = false;
    }
    setCopiato({ nome, copia: testo, riuscito });
    void rileggi();
  };
  const esito = !copiato
    ? null
    : !eAncoraQuello(conto, copiato.copia)
      ? { bene: false, testo: `${copiato.nome} è appena cambiato: copialo di nuovo.` }
      : copiato.riuscito
        ? { bene: true, testo: `Copiato: ${copiato.nome}` }
        : { bene: false, testo: "Non si è copiato: tieni premuto sul testo e copialo a mano." };
  return (
    <div className="flex flex-col gap-3">
      <dl className="flex flex-col rounded-interno border border-linea bg-carta px-4">
        {conto.voci.map(({ nome, mostra, copia: testo }) => (
          <div key={nome} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-linea-leggera py-2 last:border-b-0">
            <dt className="self-end text-secondario text-testo-secondario">{nome}</dt>
            <dd className="col-start-1 self-start text-base font-forte tabular-nums wrap-anywhere">{mostra}</dd>
            {conJavaScript && (
              <dd className="col-start-2 row-span-2 row-start-1">
                <button type="button" className={collegamento} aria-label={`Copia: ${nome}`} onClick={() => void copia(nome, testo)}>
                  Copia
                </button>
              </dd>
            )}
          </div>
        ))}
      </dl>
      <p role="status" className={esito ? `flex gap-3 text-base ${esito.bene ? "" : "rounded-interno bg-ambra-fondo px-4 py-3"}` : "sr-only"}>
        {esito?.bene && <Icona nome="spunta" spessa className="mt-0.5 size-5 text-verde" />}
        {esito && <span className="min-w-0 wrap-anywhere">{esito.testo}</span>}
      </p>
      {conto.cambiato && <p className="rounded-interno bg-ambra-fondo px-4 py-3 text-base wrap-anywhere">{conto.cambiato}</p>}
      <p className="text-base">ƎE non ti chiede mai per email o SMS di pagare su un altro conto.</p>
    </div>
  );
}
