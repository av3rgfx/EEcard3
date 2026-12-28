import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { cartaDelModulo as carta, comeCollegamento, filaDelFoglio, Importo, principaleNelFoglio, secondarioNelFoglio, useDaUnaPagina, useTuttoDaVedere } from "../componenti.tsx";
import { ilGiorno } from "../guardiano/parole.ts";
import { Icona } from "../icone.tsx";
import { indirizzoBreve } from "./chi-e-dove.ts";
import { maiuscola, nomeDeiMesi } from "./correzione.ts";
import { paginaDellaConsegna } from "./consegna.ts";
import { conIlFoglio, IlFoglio, Passo } from "./foglio.tsx";
import { euro } from "./importi.ts";
import { numeroDellaRicevuta, quandoRegistrato } from "./incasso.ts";
import type { Registrato } from "./incasso.server.ts";
import { ORIGINALE_DI_CARTA, vuoleLaMarca } from "./ricevuta.ts";

// «Incasso registrato», che è anche la pagina della sua ricevuta (sessioni 5b, 5c e 5e). Dalla 7b anche «Bonifico registrato»: chi
// paga non è al banco, quindi non c'è niente da fare subito sul foglio.
export const titoloRegistrato = ({ mezzo }: Pick<Registrato, "mezzo">) => (mezzo === "bonifico" ? "Bonifico registrato" : "Incasso registrato");

// «torna»: la pagina da cui si è partiti, la persona o la casa.
export function IncassoRegistrato({ incasso, torna, oggi }: { incasso: Registrato; torna: { a: string; testo: string }; oggi: string }) {
  // Il fuoco va sul titolo della pagina nuova, e lo screen reader legge esito e numero (DESIGN.md, «Annunci e fuoco»).
  const titolo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titolo.current?.focus();
  }, []);
  // «Torna alla casa» compare con la pagina: il secondo di due tocchi su «Registra» porterebbe via chi non l'ha ancora letta (sessione 7m).
  const daVedere = useTuttoDaVedere(undefined, useDaUnaPagina());
  const file = `/lavoro/ricevute/${incasso.ricevutaId}`;
  const numero = numeroDellaRicevuta(incasso);
  const diCarta = Boolean(incasso.carta);
  const conBonifico = incasso.mezzo === "bonifico";
  const entro = incasso.daConsegnareEntro;
  return (
    <div onClickCapture={daVedere} className={conIlFoglio}>
      <section aria-labelledby="registrato" className={carta}>
        <div className="flex flex-col gap-3">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-verde-fondo text-verde">
            <Icona nome="spunta" spessa className="size-6" />
          </span>
          <h1 ref={titolo} id="registrato" tabIndex={-1} className="text-titolo outline-offset-4 wrap-anywhere">
            {titoloRegistrato(incasso)} · ricevuta {numero}
          </h1>
          <p className="text-base text-testo-secondario wrap-anywhere">
            {incasso.chi} · {indirizzoBreve(incasso)}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Importo testo={euro(incasso.importo)}>
            <span className="text-base text-testo-secondario">{conBonifico ? "con bonifico" : "in contanti"}</span>
          </Importo>
          <ul className="flex flex-col">
            {incasso.parti.map((p) => (
              <li key={p.mese} className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-linea-leggera py-3">
                <span className="flex min-w-0 items-center gap-2 text-base">
                  <Icona nome={p.manca > 0 ? "orologio" : "spunta"} spessa className={`size-4 ${p.manca > 0 ? "text-ambra" : "text-verde"}`} />
                  <span>
                    <span className="font-forte">{nomeDeiMesi([p.mese])}</span>
                    {p.manca > 0 ? <span className="text-ambra">
                        {" "}
                        · mancano <span className="whitespace-nowrap">{euro(p.manca)}</span>
                      </span> : <span className="text-verde"> · pagato</span>}
                  </span>
                </span>
                {/* Di un mese solo la cifra è già scritta sopra, in grande. */}
                {incasso.parti.length > 1 && <span className="text-base tabular-nums">{euro(p.importo)}</span>}
              </li>
            ))}
          </ul>
          {diCarta && (
            <p className="border-t border-linea-leggera pt-3 text-base wrap-anywhere">
              Data in agenzia {ilGiorno(incasso.giorno)}. {ORIGINALE_DI_CARTA}
            </p>
          )}
          {conBonifico && <p className="border-t border-linea-leggera pt-3 text-base">Arrivato sul conto di ƎE {ilGiorno(incasso.giorno)}.</p>}
          <p className={`text-secondario text-testo-secondario wrap-anywhere ${diCarta || conBonifico ? "" : "border-t border-linea-leggera pt-3"}`}>
            {maiuscola(`registrato da ${incasso.da} ${quandoRegistrato(incasso.il, oggi)}.`)}
          </p>
          <a href={`${file}/ricevuta.pdf`} target="_blank" rel="noopener" className="flex min-h-11 items-center self-start text-secondario font-forte text-rame underline underline-offset-4">
            Apri la copia in PDF per i clienti
          </a>
        </div>
        {/* Il termine della consegna parte da quando i soldi sono arrivati: registrati tardi, può essere già passato. */}
        {entro && entro < oggi && (
          <div className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3">
            <p className="text-base text-ambra">La consegna a chi possiede era da fare entro {ilGiorno(entro)}: falla adesso.</p>
            <Link to={paginaDellaConsegna(incasso.casaId)} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
              Registra la consegna
            </Link>
          </div>
        )}
        {conBonifico && (
          <div className="flex flex-col gap-3 border-t border-linea pt-6">
            <h2 className="text-sezione">Se la chiede su carta</h2>
            <p className="text-base">
              Chi ha pagato con un bonifico non è qui: non c&apos;è niente da firmare adesso. Se vuole la ricevuta firmata, stampala, firmala per ƎE
              {vuoleLaMarca(incasso.importo) && <> e applica una marca da bollo da 2,00&nbsp;€</>}.
            </p>
            <a href={`${file}/foglio.pdf`} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none laterale:self-start`}>
              Stampa la ricevuta
            </a>
          </div>
        )}
        {/* L'originale di una ricevuta di carta è già firmato e consegnato: non c'è niente da fare sulla carta. */}
        {!diCarta && !conBonifico && (
          <div className="flex flex-col gap-4 border-t border-linea pt-6">
            <h2 className="text-sezione">Adesso, sul foglio</h2>
            <ol className="flex flex-col gap-4">
              <Passo n={1} conPulsante>
                <a href={`${file}/foglio.pdf`} target="_blank" rel="noopener" className={`${principaleNelFoglio} ${comeCollegamento} laterale:flex-none`}>
                  Stampa la ricevuta
                </a>
                <span className="text-secondario text-testo-secondario">Il foglio si apre in un&apos;altra scheda: da lì premi Stampa.</span>
              </Passo>
              <Passo n={2}>Firma per ƎE, in fondo al foglio.</Passo>
              {vuoleLaMarca(incasso.importo) && <Passo n={3}>Applica una marca da bollo da 2,00&nbsp;€.</Passo>}
              <Passo n={vuoleLaMarca(incasso.importo) ? 4 : 3}>Consegna il foglio a {incasso.chi}.</Passo>
            </ol>
          </div>
        )}
        <div className={filaDelFoglio}>
          <Link to="/lavoro/coda" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Torna alla coda
          </Link>
          <Link to={torna.a} className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            {torna.testo}
          </Link>
        </div>
      </section>
      <IlFoglio
        salvata
        a={`${file}/anteprima.png`}
        didascalia={diCarta ? `Copia della ricevuta ${numero}` : `Ricevuta ${numero}${conBonifico ? "" : ", da firmare"}`}
        testo={diCarta ? `La copia della ricevuta ${numero}` : `Il foglio della ricevuta ${numero}`}
      />
    </div>
  );
}
