import type { ReactNode } from "react";
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useLocation } from "react-router";
import type { Route } from "./+types/root";
import tema from "./tema.css?url";

export function links() {
  return [
    { rel: "preload", href: "/caratteri/manrope-variabile.woff2", as: "font", type: "font/woff2", crossOrigin: "anonymous" },
    { rel: "stylesheet", href: tema },
  ];
}

export function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="it">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

// Gli stati comuni (DESIGN.md, «Accesso, tessera e situazioni comuni», «Stati comuni»; proposta della 1.5 da
// confermare): una pagina che non c'è o che non è di chi chiede dice «non trovata», senza dire quale dei due; un errore
// dice la causa senza gergo, che i dati sono al sicuro, e «Riprova». «Chiama ƎE» diventa un pulsante quando ci sarà il
// numero. Mai il messaggio tecnico dell'errore: resta nel registro del server.
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  // «Riprova» riapre lo stesso indirizzo, sempre dentro Connetto: mai «//altro-sito» da un indirizzo scritto apposta.
  const { pathname, search } = useLocation();
  // Una richiesta che Connetto rifiuta (4xx) non è un guasto: si dice «non trovata» anche lì.
  const nonTrovata = isRouteErrorResponse(error) && error.status < 500;
  // Un indirizzo /lavoro/… che non c'è, chiesto da un cliente o da chi non è entrato: la pagina dei clienti, come le
  // altre che non può aprire (routes/lavoro-non-trovata.tsx, suggerimento dei clienti simulati del 19/12/2026).
  const deiClienti =
    isRouteErrorResponse(error) &&
    typeof error.data === "object" &&
    error.data !== null &&
    (error.data as { spazio?: unknown }).spazio === "clienti";
  const lavoro = pathname.startsWith("/lavoro") && !deiClienti;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      {/* Il titolo della scheda: anche qui, come in ogni pagina (WCAG 2.4.2). */}
      <title>{nonTrovata ? "Pagina non trovata · Connetto" : "Connetto non risponde"}</title>
      <p className="text-occhiello uppercase tracking-wide text-rame">{lavoro ? "ƎE · spazio di lavoro" : "Connetto"}</p>
      <h1 className="text-titolo">{nonTrovata ? "Pagina non trovata" : "Connetto non risponde"}</h1>
      <p className="text-base text-testo-secondario">
        {nonTrovata
          ? "Questa pagina non c'è, o non è fra quelle che puoi aprire. Riparti dalla pagina iniziale."
          : "Non dipende da te, e i tuoi dati sono al sicuro. Riprova tra qualche minuto; se ti serve subito pagare o un documento, chiama ƎE o passa in agenzia."}
      </p>
      {nonTrovata ? (
        <a href={lavoro ? "/lavoro" : "/"} className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
          {lavoro ? "Oggi" : "Pagina iniziale"}
        </a>
      ) : (
        <a
          href={pathname.replace(/^\/+/, "/") + search}
          className="min-h-11 w-full rounded-interno bg-principale px-5 py-3 text-center text-base font-forte text-su-principale"
        >
          Riprova
        </a>
      )}
    </main>
  );
}
