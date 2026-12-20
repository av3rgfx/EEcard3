import { Link, useLoaderData } from "react-router";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { attivazioniDaCompletare } from "../lavoro/case.server.ts";
import { DisegnoDellaCasa } from "../lavoro/disegno-della-casa.tsx";
import { Icona } from "../lavoro/icone.tsx";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-coda";

// «Coda», la prima scheda dello spazio di lavoro (DESIGN.md, «Spazio dell'operatore», «Lavoro in coda»). Le voci
// arrivano con i pezzi che le creano (canoni, consegne, scadenze: docs/PIANO.md). Dalla sessione 2b ci sono le
// «Attivazioni da completare»: le case non ancora attive, ciascuna con la miniatura, «casa» e «persona · cosa manca».
// I numeri in cima e «Oggi» arrivano con la sessione 2c.
export function meta() {
  return [{ title: "Coda · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  return {
    operatore: { nome: chi.nome, cognome: chi.cognome },
    attivazioni: await attivazioniDaCompletare(accesso.db, chi),
  };
}

export default function Coda() {
  const { operatore, attivazioni } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="coda">
      <h1 className="text-titolo">Coda</h1>
      {attivazioni.length === 0 ? (
        <>
          <p className="text-sezione">Niente in coda</p>
          <p className="max-w-2xl text-base text-testo-secondario">
            Qui arriveranno le attivazioni da completare, gli incassi da registrare, le consegne da fare e le scadenze,
            nell&apos;ordine in cui farli.
          </p>
        </>
      ) : (
        <section aria-labelledby="attivazioni" className="flex flex-col gap-3">
          <h2 id="attivazioni" className="text-sezione">
            Attivazioni da completare
          </h2>
          <ul className="flex flex-col gap-2">
            {attivazioni.map((a) => (
              <li key={a.id}>
                <Link to={`/lavoro/case/${a.id}`} className="flex min-h-11 items-center gap-4 rounded-carta bg-carta p-4 shadow-carta hover:bg-tenue">
                  <DisegnoDellaCasa className="size-12" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-base font-forte break-words">{a.indirizzo}</span>
                    <span className="text-secondario break-words text-testo-secondario">
                      {a.chi ?? "nessun proprietario ancora"} · {a.manca}
                    </span>
                  </span>
                  <Icona nome="avanti" className="size-4 text-testo-secondario" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Telaio>
  );
}
