import { Link, useLoaderData } from "react-router";
import { cliente, cosaVedeIlCliente } from "../guardiano/guardiano.server.ts";
import { rapporto, risposta } from "../guardiano/parole.ts";
import { Risposte } from "../componenti.tsx";
import type { Route } from "./+types/cosa-vedi";

// «Cosa vedi», provvisoria (docs/PIANO.md, 1.5): per chi è entrato, le case con cui ha un rapporto che oggi gli dà
// qualcosa e i suoi dati, con le risposte del guardiano. Serve a provare la tabella di PRODUCT.md §10.7 nel browser;
// le pagine vere della casa arrivano con i pezzi dopo.
export function meta() {
  return [{ title: "Cosa vedi · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso } = await cliente(request);
  const visto = await cosaVedeIlCliente(accesso.db, chi);
  return {
    case: visto.case.map((c) => ({ id: c.id, indirizzo: c.indirizzo, rapporti: c.rapporti.map(rapporto) })),
    suoi: visto.suoi.map((r) => ({ voce: r.voce, titolo: r.titolo, risposta: risposta(r.permesso) })),
  };
}

const collegamento = "min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4";

export default function CosaVedi() {
  const { case: case_, suoi } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <Link to="/casa" className={collegamento}>
        La tua casa
      </Link>
      <h1 className="text-titolo">Cosa vedi</h1>
      <p className="text-base text-testo-secondario">
        Pagina provvisoria: dice cosa ti lascia vedere Connetto oggi, casa per casa. Le pagine della casa arrivano più
        avanti.
      </p>
      <section aria-labelledby="case" className="flex flex-col gap-3">
        <h2 id="case" className="text-sezione">
          Le tue case
        </h2>
        {case_.length === 0 ? (
          <p className="text-base text-testo-secondario">
            Oggi nessuna casa è legata a te in Connetto. Se te ne aspetti una, chiama ƎE.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {case_.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/cosa-vedi/${c.id}`}
                  className="flex min-h-11 flex-col gap-1 rounded-carta bg-carta p-5 shadow-carta"
                >
                  <span className="text-base font-forte text-rame underline underline-offset-4">{c.indirizzo}</span>
                  {c.rapporti.map((r) => (
                    <span key={r} className="text-secondario text-testo-secondario">
                      {r}
                    </span>
                  ))}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="suoi" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
        <h2 id="suoi" className="text-sezione">
          I tuoi dati
        </h2>
        <Risposte righe={suoi} />
      </section>
    </main>
  );
}
