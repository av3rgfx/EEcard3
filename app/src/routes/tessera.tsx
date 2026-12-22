import { useLoaderData } from "react-router";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { TesseraCheSiGira } from "../clienti/tessera.tsx";
import { cliente } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/tessera";

// La scheda «Tessera» (DESIGN.md, «Accesso, tessera e situazioni comuni»; scelta dell'agente H del pezzo 4): la tessera
// grande, fronte e retro, i suoi dati in testo, l'adesione, a cosa serve e cosa non fa. Chi ha due ruoli ne ha due, una
// per adesione. La tessera fisica arriva con il pezzo 16: fino ad allora qui non se ne parla.
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "La tua tessera · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { telaio, tessere } = await cliente(request);
  return { telaio, tessere };
}

export default function PaginaDellaTessera() {
  const { telaio, tessere } = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={telaio} sezione="tessera">
      <h1 className="text-titolo">{tessere.length > 1 ? "Le tue tessere" : "La tua tessera"}</h1>
      {tessere.length === 0 ? (
        <p className="text-base text-testo-secondario">
          Per ora non ne hai una. La tessera nasce con l&apos;adesione, che si firma in agenzia: se l&apos;hai già firmata, chiama ƎE.
        </p>
      ) : (
        <>
          <ul className="flex flex-col gap-10">
            {tessere.map((t) => (
              <li key={t.codice}>
                <TesseraCheSiGira tessera={t}>
                  <p className="text-secondario text-testo-secondario wrap-anywhere">
                    {t.societa ? `Adesione di ${t.nome}` : "La tua adesione"}, firmata {t.firmataIl}.
                  </p>
                </TesseraCheSiGira>
              </li>
            ))}
          </ul>
          <div className="grid gap-x-8 gap-y-5 border-t border-linea pt-4 max-laterale:border-contorno/35 laterale:grid-cols-2">
            <section aria-labelledby="serve" className="flex max-w-md flex-col gap-1">
              <h2 id="serve" className="text-sezione">
                A cosa serve
              </h2>
              <p className="text-base">In agenzia la mostri, o dici il codice: ti trovano subito, senza cercare il nome.</p>
            </section>
            <section aria-labelledby="non-fa" className="flex max-w-md flex-col gap-1">
              <h2 id="non-fa" className="text-sezione">
                Cosa non fa
              </h2>
              <p className="text-base">
                Non apre Connetto e non è una carta di pagamento. Chi vede il codice non entra e non vede i tuoi dati.
              </p>
            </section>
          </div>
        </>
      )}
    </TelaioDeiClienti>
  );
}
