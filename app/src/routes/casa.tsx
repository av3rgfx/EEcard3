import { Form, Link, redirect, useLoaderData } from "react-router";
import { cancellaCookie, ERA_DENTRO } from "../accesso/cookie.server.ts";
import { esci } from "../accesso/entrata.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { cliente } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/casa";

// Pagina provvisoria dopo l'entrata: la casa e il benvenuto con la tessera arrivano con il pezzo 2 (docs/PIANO.md).
// Qui chi è entrato, il collegamento a «Cosa vedi» (provvisoria, 1.5) ed «Esci».
// Nomi, case e dati della società: mai nella cache del browser (revisione di sicurezza della 2-bis d).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "La tua casa · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi } = await cliente(request);
  return { nome: chi.nome };
}

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { accesso } = await cliente(request);
  const intestazioni = await esci(accesso, request);
  // Chi esce da sé non deve leggere, la volta dopo, che sono passati 30 giorni. Legge invece che Connetto si è chiuso
  // su questo dispositivo (suggerimento dei clienti simulati, 19/12/2026).
  intestazioni.append("set-cookie", cancellaCookie(request, ERA_DENTRO));
  return redirect("/entra?uscita=1", { headers: intestazioni });
}

export default function Casa() {
  const { nome } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <h1 className="text-titolo">Ciao {nome}</h1>
      <p className="text-base text-testo-secondario">Sei dentro Connetto. La pagina della tua casa arriverà qui presto.</p>
      <Link to="/cosa-vedi" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Cosa vedi in Connetto
      </Link>
      <Form method="post">
        <button
          type="submit"
          className="min-h-11 rounded-interno bg-pulsante-secondario px-5 py-3 text-base font-forte text-testo"
        >
          Esci
        </button>
      </Form>
    </main>
  );
}
