import { isRouteErrorResponse, Link, useLoaderData } from "react-router";
import { ricevutaInPagina } from "../clienti/ricevute.ts";
import { LaRicevuta, TornaAlleRicevute } from "../clienti/ricevute.tsx";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { clienteConLeRicevute, nonTrovata } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/ricevuta";

// Una ricevuta aperta (sessione 5d): da «Vedi la ricevuta» della casa e da «Ricevute». Una che non c'è, una che non è sua e
// una che non lo è più danno la stessa risposta, «Ricevuta non trovata». Nomi e importi: mai nella cache del browser.
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: caricato ? `${caricato.ricevuta.titolo} · Connetto` : "Ricevuta non trovata · Connetto" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { telaio, ricevute } = await clienteConLeRicevute(request, params.ricevuta);
  const ricevuta = ricevute.find((r) => r.id === params.ricevuta);
  if (!ricevuta) return nonTrovata();
  return { telaio, ricevuta: ricevutaInPagina(ricevuta) };
}

export default function Ricevuta() {
  const { telaio, ricevuta } = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={telaio} sezione="ricevute">
      <TornaAlleRicevute />
      <LaRicevuta ricevuta={ricevuta} titolo="h1" />
    </TelaioDeiClienti>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const nonC = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <h1 className="text-titolo">{nonC ? "Ricevuta non trovata" : "Connetto non risponde"}</h1>
      <p className="text-base text-testo-secondario">
        {nonC ? "Questo indirizzo non porta a una delle tue ricevute." : "I tuoi dati sono al sicuro. Riprova tra qualche minuto."}
      </p>
      <Link to="/ricevute" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Le tue ricevute
      </Link>
    </main>
  );
}
