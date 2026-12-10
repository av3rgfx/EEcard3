import { Link, useLoaderData } from "react-router";
import { cosaVedeLOperatore, lavoro } from "../guardiano/guardiano.server.ts";
import { risposta } from "../guardiano/parole.ts";
import { Risposte } from "../componenti.tsx";
import type { Route } from "./+types/lavoro-cosa-vedi";

// «Cosa vedi» dell'operatore, provvisoria (1.5): le risposte del guardiano per le case e le persone della sua agenzia.
// Lo spazio delle bollette mai, anche se è della sua agenzia (voce 3 di «Cosa chiede il percorso 3 alle fondamenta»).
export function meta() {
  return [{ title: "Cosa vedi · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  await lavoro(request);
  return {
    righe: cosaVedeLOperatore().map((r) => ({
      voce: r.voce,
      titolo: r.titolo,
      risposta: r.mai ? "No, mai: è solo di chi lo usa" : risposta(r.permesso, { tu: false }),
    })),
  };
}

export default function CosaVediAlLavoro() {
  const { righe } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <Link to="/lavoro" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Oggi
      </Link>
      <h1 className="text-titolo">Cosa vedi</h1>
      <p className="text-base text-testo-secondario">
        Pagina provvisoria: dice cosa ti lascia vedere Connetto nelle case e per le persone della tua agenzia. Di
        un&apos;altra agenzia, niente.
      </p>
      <section aria-labelledby="voci" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
        <h2 id="voci" className="text-sezione">
          Nelle case e per le persone della tua agenzia
        </h2>
        <Risposte righe={righe} />
      </section>
    </main>
  );
}
