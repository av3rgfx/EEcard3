import { useLoaderData } from "react-router";
import { cosaVedeLOperatore, lavoro } from "../guardiano/guardiano.server.ts";
import { risposta } from "../guardiano/parole.ts";
import { Risposte } from "../componenti.tsx";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-cosa-vedi";

// «Cosa vedi» dell'operatore, provvisoria (1.5): le risposte del guardiano per le case e le persone della sua agenzia.
// Lo spazio delle bollette mai, anche se è della sua agenzia (voce 3 di «Cosa chiede il percorso 3 alle fondamenta»).
// Nel telaio dello spazio di lavoro, come ogni sua pagina, dalla scheda «Oggi» che la collega.
export function meta() {
  return [{ title: "Cosa vedi · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi } = await lavoro(request);
  return {
    operatore: { nome: chi.nome, cognome: chi.cognome },
    righe: cosaVedeLOperatore().map((r) => ({
      voce: r.voce,
      titolo: r.titolo,
      risposta: r.mai ? "No, mai: è solo di chi lo usa" : risposta(r.permesso, { tu: false }),
    })),
  };
}

export default function CosaVediAlLavoro() {
  const { operatore, righe } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="oggi">
      <h1 className="text-titolo">Cosa vedi</h1>
      <p className="max-w-2xl text-base text-testo-secondario">
        Pagina provvisoria: dice cosa ti lascia vedere Connetto nelle case e per le persone della tua agenzia. Di
        un&apos;altra agenzia, niente.
      </p>
      <section aria-labelledby="voci" className="flex max-w-2xl flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
        <h2 id="voci" className="text-sezione">
          Nelle case e per le persone della tua agenzia
        </h2>
        <Risposte righe={righe} />
      </section>
    </Telaio>
  );
}
