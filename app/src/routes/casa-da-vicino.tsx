import { isRouteErrorResponse, Link, useLoaderData } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { azioneDellaCasa, richiediFraPoco } from "../clienti/azioni-della-casa.server.ts";
import { segnaLoStatoVisto } from "../clienti/casa.server.ts";
import { casaDaAprire, casaInPagina } from "../clienti/casa.ts";
import { LaCasa, TornaAlleCase } from "../clienti/casa.tsx";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cliente, clienteConLeCase, nonTrovata } from "../guardiano/guardiano.server.ts";
import { inviaUnaVolta, rileggiDopoUnRifiuto } from "../lavoro/una-volta-sola.tsx";
import type { Route } from "./+types/casa-da-vicino";

// Una casa da «Le mie case» (sessione 4c). Una casa che non c'è, una che non è sua, una non ancora attiva e una dove
// abitava prima danno la stessa risposta, «Casa non trovata». «?come=»: chi la possiede e la abita, o la vede anche per
// una società, sceglie come aprirla.
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: caricato ? `${caricato.casa.indirizzo} · Connetto` : "Casa non trovata · Connetto" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, telaio, tessere, oggi, viste } = await clienteConLeCase(request);
  const casa = casaDaAprire(viste.case, params.casa, new URL(request.url).searchParams.get("come"));
  if (!casa) nonTrovata();
  richiediFraPoco(request, [casa], oggi);
  await segnaLoStatoVisto(accesso.db, chi.personaId, viste, [casa], oggi);
  return {
    telaio,
    casa: casaInPagina(casa, viste.agenzia, oggi),
    telefono: viste.agenzia.telefono,
    piuDiUna: viste.case.length > 1,
    conLaTessera: tessere.length > 0,
  };
}

// «Ricevuto» e «Cambia» (sessione 6e).
export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  return azioneDellaCasa(request, await cliente(request));
}
export const clientAction = ({ serverAction }: Route.ClientActionArgs) => inviaUnaVolta(serverAction);
export const shouldRevalidate = rileggiDopoUnRifiuto;

export default function CasaDaVicino() {
  const { telaio, casa, telefono, piuDiUna, conLaTessera } = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={telaio} sezione="casa">
      {piuDiUna && <TornaAlleCase />}
      {/* «key»: un'altra casa, o la stessa vista per la società, non eredita ciò che si stava confermando. */}
      <LaCasa key={`${casa.id}-${casa.ruolo}-${casa.perLa ?? ""}`} casa={casa} telefono={telefono} conLaTessera={conLaTessera} />
    </TelaioDeiClienti>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const nonC = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <h1 className="text-titolo">{nonC ? "Casa non trovata" : "Connetto non risponde"}</h1>
      <p className="text-base text-testo-secondario">
        {nonC ? "Questo indirizzo non porta a una delle tue case." : "I tuoi dati sono al sicuro. Riprova tra qualche minuto."}
      </p>
      <Link to="/casa" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        La tua casa
      </Link>
    </main>
  );
}
