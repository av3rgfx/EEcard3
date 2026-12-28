import { PassThrough } from "node:stream";
import { createReadableStreamFromReadable } from "@react-router/node";
import { isbot } from "isbot";
import type { RenderToPipeableStreamOptions } from "react-dom/server";
import { renderToPipeableStream } from "react-dom/server";
import { isRouteErrorResponse, ServerRouter, type EntryContext, type HandleErrorFunction } from "react-router";
import { rigaDellErrore } from "./registro.server.ts";

// L'ingresso del server: quello predefinito di React Router 8 (@react-router/dev, entry.server.node.tsx), con in più
// handleError. Senza, React Router scrive nel registro l'errore intero, e un errore del database porta con sé la
// richiesta e i suoi parametri (punto aperto della sessione 2a, chiuso nella 2d; src/registro.server.ts).

export const streamTimeout = 5_000;

// Una pagina prende tutto da Connetto: dati, script, worker, stili, immagini e caratteri di un altro sito li ferma il browser, e così l'invio di un
// modulo. Vale per tutte le pagine. «unsafe-inline»: React Router scrive nella pagina il suo script d'avvio, e React gli stili di un pezzo.
// «wasm-unsafe-eval»: scanic è un WebAssembly. Mai «unsafe-eval», né «blob:» per script e worker. Senza «default-src» e «object-src»: Safari, in
// passato, ha fermato i PDF (ARCHITECTURE.md, «Esiti della sessione 7l»). I worker che leggono i documenti hanno la loro regola (server.js).
const NESSUN_SITO_ESTERNO = [
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const handleError: HandleErrorFunction = (error, { request }) => {
  if (request.signal.aborted) return;
  // Una pagina che non c'è o una richiesta rifiutata (4xx) non è un guasto: basta la riga di morgan (server.js).
  if (isRouteErrorResponse(error) && error.status < 500) return;
  const dentro: unknown = isRouteErrorResponse(error) ? (error as { error?: unknown }).error : undefined;
  console.error(rigaDellErrore(dentro ?? error, request));
};

export default function handleRequest(request: Request, responseStatusCode: number, responseHeaders: Headers, routerContext: EntryContext) {
  responseHeaders.set("Content-Security-Policy", NESSUN_SITO_ESTERNO);
  // https://httpwg.org/specs/rfc9110.html#HEAD
  if (request.method.toUpperCase() === "HEAD") {
    return new Response(null, { status: responseStatusCode, headers: responseHeaders });
  }

  return new Promise((resolve, reject) => {
    let shellRendered = false;
    const userAgent = request.headers.get("user-agent");

    // Ai motori di ricerca la pagina intera, agli altri appena pronta la cornice.
    const readyOption: keyof RenderToPipeableStreamOptions = (userAgent && isbot(userAgent)) || routerContext.isSpaMode ? "onAllReady" : "onShellReady";

    let timeoutId: ReturnType<typeof setTimeout> | undefined = setTimeout(() => {
      abort();
    }, streamTimeout + 1000);

    const { pipe, abort } = renderToPipeableStream(<ServerRouter context={routerContext} url={request.url} />, {
      [readyOption]() {
        shellRendered = true;
        const body = new PassThrough({
          final(callback) {
            clearTimeout(timeoutId);
            timeoutId = undefined;
            callback();
          },
        });
        const stream = createReadableStreamFromReadable(body);
        responseHeaders.set("Content-Type", "text/html");
        pipe(body);
        resolve(new Response(stream, { headers: responseHeaders, status: responseStatusCode }));
      },
      onShellError(error: unknown) {
        reject(error instanceof Error ? error : new Error("Cornice della pagina non disegnata"));
      },
      onError(error: unknown) {
        responseStatusCode = 500;
        // Gli errori dopo la cornice; quelli prima li scrive handleError.
        if (shellRendered) console.error(rigaDellErrore(error, request));
      },
    });
  });
}
