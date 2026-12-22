import { useSyncExternalStore, ViewTransition, type ReactNode } from "react";
import { Link } from "react-router";
import { VaiAlContenuto } from "../componenti.tsx";
import type { NelTelaio } from "../guardiano/guardiano.server.ts";
import { Icona, type NomeIcona } from "../icone.tsx";
import { Fronte, Legame } from "./tessera.tsx";

// Il telaio delle pagine dei clienti (DESIGN.md, «Direzione del percorso 1», «Organizzazione»; scelta dell'agente E del
// pezzo 4): sul telefono il simbolo e le iniziali in alto e cinque schede in basso; da 860 px la barra laterale, con la
// tessera di rame in miniatura che porta a «Tessera» e in fondo la persona. La ricerca dei clienti arriva con il pezzo 12.
export type Sezione = "casa" | "ricevute" | "tessera" | "documenti" | "profilo";
const SEZIONI: { nome: Sezione; testo: string; icona: NomeIcona }[] = [
  { nome: "casa", testo: "Casa", icona: "case" },
  { nome: "ricevute", testo: "Ricevute", icona: "ricevute" },
  { nome: "tessera", testo: "Tessera", icona: "tessera" },
  { nome: "documenti", testo: "Documenti", icona: "documenti" },
  { nome: "profilo", testo: "Profilo", icona: "profilo" },
];

// Da qui la barra laterale (breakpoint «laterale» di src/tema.css).
const LATERALE = "(min-width: 860px)";
const nonCambia = () => () => undefined;

const Arrivo = ({ qui, children }: { qui: boolean; children: ReactNode }) =>
  qui ? (
    <ViewTransition name="tessera" default="none" share="auto">
      {children}
    </ViewTransition>
  ) : (
    children
  );

// «dalBenvenuto»: la tessera del benvenuto vola nella scheda «Tessera», che lampeggia (src/tema.css).
export function TelaioDeiClienti({
  chi,
  sezione,
  dalBenvenuto = false,
  children,
}: {
  chi: NelTelaio;
  sezione: Sezione;
  dalBenvenuto?: boolean;
  children: ReactNode;
}) {
  const nome = `${chi.nome} ${chi.cognome}`;
  const iniziali = `${chi.nome.slice(0, 1)}${chi.cognome.slice(0, 1)}`.toUpperCase();
  // La tessera arriva dove si vede: nella miniatura della barra laterale o nella scheda in basso. Solo cambiando pagina
  // nel browser: chi ricarica la casa non ha niente che vola.
  const laterale = useSyncExternalStore(nonCambia, () => window.matchMedia(LATERALE).matches, () => null);
  const attuale = (s: Sezione) => (s === sezione ? ("page" as const) : undefined);
  return (
    <div className="min-h-svh laterale:p-4">
      <VaiAlContenuto />
      <div className="laterale:flex laterale:min-h-[calc(100svh-2rem)] laterale:rounded-riquadro laterale:bg-pannello laterale:shadow-carta">
        <aside className="hidden w-60 shrink-0 flex-col gap-8 border-r border-linea px-5 py-6 laterale:flex">
          <Link to="/casa" className="flex min-h-11 items-center gap-3 self-start rounded-interno">
            <Legame className="size-8" />
            <span className="text-sezione">Connetto</span>
          </Link>
          <nav aria-label="Le tue pagine">
            <ul className="flex flex-col gap-1">
              {SEZIONI.map((s) => (
                <li key={s.nome}>
                  <Link
                    to={`/${s.nome}`}
                    aria-current={attuale(s.nome)}
                    className={`flex min-h-11 items-center gap-3 rounded-interno px-3 text-base font-forte ${
                      s.nome === sezione ? "bg-accento-fondo text-accento" : "text-testo hover:bg-tenue"
                    } ${dalBenvenuto && s.nome === "tessera" ? "lampeggia" : ""}`}
                  >
                    <Icona nome={s.icona} />
                    {s.testo}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="mt-auto flex flex-col gap-4">
            {chi.tessera && (
              <Link to="/tessera" className="flex flex-col gap-2 rounded-miniatura">
                <Arrivo qui={dalBenvenuto && laterale === true}>
                  <span className="block">
                    <Fronte tessera={chi.tessera} miniatura />
                  </span>
                </Arrivo>
                <span className="text-secondario tabular-nums">
                  <span className="sr-only">La tua tessera, </span>
                  {chi.tessera.codice}
                </span>
              </Link>
            )}
            <p className="border-t border-linea pt-4 text-base font-forte wrap-anywhere">{nome}</p>
          </div>
        </aside>

        <header className="flex items-center justify-between gap-3 px-4 pt-4 laterale:hidden">
          <Link to="/casa" aria-label="Connetto, la tua casa" className="grid size-11 place-items-center rounded-interno">
            <Legame className="size-8" />
          </Link>
          <Link to="/profilo" className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-full">
            <span aria-hidden="true" className="grid size-[2.25rem] place-items-center rounded-full bg-accento-fondo text-occhiello text-accento">
              {iniziali}
            </span>
            <span className="sr-only">{nome}, il tuo profilo</span>
          </Link>
        </header>

        {/* In fondo lo spazio delle schede in basso, in rem: cresce con il testo ingrandito, come loro. */}
        <main
          id="contenuto"
          tabIndex={-1}
          className="flex min-w-0 flex-1 flex-col gap-6 px-4 pt-4 pb-[7rem] outline-none laterale:max-w-3xl laterale:px-8 laterale:pt-8 laterale:pb-10"
        >
          {children}
        </main>
      </div>

      <nav
        aria-label="Le tue pagine"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-pannello/90 pb-[env(safe-area-inset-bottom)] backdrop-blur contrast-more:bg-pannello laterale:hidden"
      >
        {/* Ogni scheda è larga quanto la sua scritta e un po' di più: cinque in fila da 320 px, e con il testo ingrandito
            su due file invece di coprirsi. */}
        <ul className="flex flex-wrap">
          {SEZIONI.map((s) => (
            <li key={s.nome} className="min-w-11 grow">
              <Link
                to={`/${s.nome}`}
                aria-current={attuale(s.nome)}
                className={`flex min-h-15 flex-col items-center justify-center gap-0.5 px-1 text-occhiello ${
                  s.nome === sezione ? "text-accento" : "text-testo-secondario"
                } ${dalBenvenuto && s.nome === "tessera" ? "lampeggia" : ""}`}
              >
                <Arrivo qui={dalBenvenuto && s.nome === "tessera" && laterale === false}>
                  {/* La scheda aperta si riconosce dalla forma, non solo dal colore. */}
                  <span className={`grid h-7 w-12 place-items-center rounded-full ${s.nome === sezione ? "bg-accento-fondo" : ""}`}>
                    <Icona nome={s.icona} />
                  </span>
                </Arrivo>
                {s.testo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
