import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { cartaDelModulo as carta, comeCollegamento, filaDelFoglio, Importo, secondarioNelFoglio, useDaUnaPagina, useTuttoDaVedere } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { verificatoInParole } from "./arrivo.ts";
import type { ArrivoScrittoDaEE } from "./arrivo.server.ts";
import { indirizzoBreve } from "./chi-e-dove.ts";
import { maiuscola, nomeDeiMesi } from "./correzione.ts";
import { euro } from "./importi.ts";
import { quandoRegistrato } from "./incasso.ts";

// I soldi arrivati a chi possiede, scritti (pezzo 7, sessione 7f): ciò che resta nel database, riletto da lì. Come «Bonifico registrato»,
// senza ricevuta e senza niente da consegnare, perché da ƎE quei soldi non passano.
export const titoloDellArrivo = ({ aChi }: Pick<ArrivoScrittoDaEE, "aChi">) => `Registrato: soldi arrivati a ${aChi}`;

export function ArrivoRegistrato({ arrivo: a, torna, oggi }: { arrivo: ArrivoScrittoDaEE; torna: string; oggi: string }) {
  // Il fuoco va sul titolo della pagina nuova (DESIGN.md, «Annunci e fuoco»).
  const titolo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titolo.current?.focus();
  }, []);
  // «Torna alla casa» compare con la pagina: il secondo di due tocchi su «Registra» porterebbe via chi non l'ha ancora letta (sessione 7m).
  const daVedere = useTuttoDaVedere(undefined, useDaUnaPagina());
  const verificato = verificatoInParole(a, { aChi: a.aChi, da: a.da, oggi });
  return (
    <section onClickCapture={daVedere} aria-labelledby="registrato" className={carta}>
      <div className="flex flex-col gap-3">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-verde-fondo text-verde">
          <Icona nome="spunta" spessa className="size-6" />
        </span>
        <h1 ref={titolo} id="registrato" tabIndex={-1} className="text-titolo outline-offset-4 wrap-anywhere">
          {titoloDellArrivo(a)}
        </h1>
        <p className="text-base text-testo-secondario wrap-anywhere">{indirizzoBreve(a)}</p>
      </div>
      <div className="flex flex-col gap-2">
        <Importo testo={euro(a.importo)} />
        <ul className="flex flex-col">
          {a.parti.map((p) => (
            <li key={p.mese} className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-linea-leggera py-3">
              <span className="flex min-w-0 items-center gap-2 text-base">
                <Icona nome={p.manca > 0 ? "orologio" : "spunta"} spessa className={`size-4 ${p.manca > 0 ? "text-ambra" : "text-verde"}`} />
                <span>
                  <span className="font-forte">{nomeDeiMesi([p.mese])}</span>
                  {p.manca > 0 ? (
                    <span className="text-ambra">
                      {" "}
                      · mancano <span className="whitespace-nowrap">{euro(p.manca)}</span>
                    </span>
                  ) : (
                    <span className="text-verde"> · pagato</span>
                  )}
                </span>
              </span>
              {/* Di un mese solo la cifra è già scritta sopra, in grande. */}
              {a.parti.length > 1 && <span className="text-base tabular-nums">{euro(p.importo)}</span>}
            </li>
          ))}
        </ul>
        <p className="border-t border-linea-leggera pt-3 text-base wrap-anywhere">{verificato ? `${maiuscola(verificato)}.` : `Scritto da ${a.da} ${quandoRegistrato(a.il, oggi)}.`}</p>
        {a.rappresentante && <p className="text-base wrap-anywhere">L&apos;ha detto {a.rappresentante}, che rappresenta la società.</p>}
        <p className="text-secondario text-testo-secondario wrap-anywhere">
          In Connetto lo legge chi possiede e chi abita la casa, se ha l&apos;account, con «ƎE» al posto del tuo nome. Se è sbagliato, per ora non si toglie: avvisa chi segue la casa.
        </p>
      </div>
      <div className={filaDelFoglio}>
        <Link to={torna} className={`${secondarioNelFoglio} ${comeCollegamento}`}>
          Torna alla casa
        </Link>
        <Link to="/lavoro/coda" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
          Torna alla coda
        </Link>
      </div>
    </section>
  );
}
