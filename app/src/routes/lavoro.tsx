import { Form, Link, redirect, useLoaderData } from "react-router";
import { entrateFermeDaSole } from "../accesso/banco.server.ts";
import { esci } from "../accesso/entrata.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { quandoDaOggi } from "../accesso/testi.server.ts";
import { CercaPersona, pulsanteSecondario } from "../componenti.tsx";
import { lavoro } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/lavoro";

// «Oggi», la pagina dello spazio di lavoro dopo l'entrata. Provvisoria: il lavoro del giorno arriva con i pezzi dopo
// (docs/PIANO.md). Qui chi è entrato, la fascia della seconda passkey finché manca (DESIGN.md, primo accesso),
// «Trova una persona» (provvisoria fino alla ricerca del pezzo 2: DESIGN.md, decisione del 10/12/2026), le entrate
// ferme da sole (DESIGN.md, «Riapri l'accesso» con un foglio: «la voce in Oggi»), «Cosa vedi» (provvisoria, 1.5) ed
// «Esci».
export function meta() {
  return [{ title: "Oggi · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const { fermi, quanti } = await entrateFermeDaSole(accesso.db, chi);
  return {
    nome: chi.nome,
    passkey: chi.passkey,
    quanti,
    fermi: fermi.map((f) => ({
      id: f.personaId,
      nome: `${f.nome} ${f.cognome}`,
      perche: `${String(f.errori)} codici sbagliati di fila · ${quandoDaOggi(f.il)}`,
    })),
  };
}

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { accesso } = await lavoro(request);
  return redirect("/lavoro/entra", { headers: await esci(accesso, request) });
}

const collegamento = "min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4";

export default function Oggi() {
  const { nome, passkey, fermi, quanti } = useLoaderData<typeof loader>();
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <h1 className="text-titolo">Oggi</h1>
      {passkey < 2 && (
        <p className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra">
          Hai una sola passkey: se perdi questo computer non entri.{" "}
          <Link to="/lavoro/passkey?torna=%2Flavoro" className="font-forte underline underline-offset-4">
            Aggiungi la seconda.
          </Link>
        </p>
      )}
      {fermi.length > 0 && (
        <section aria-labelledby="fermi" className="flex flex-col gap-3">
          <h2 id="fermi" className="text-sezione">
            Fermi da soli
          </h2>
          <p className="text-secondario text-testo-secondario">
            L&apos;entrata con il codice si è fermata dopo troppi codici sbagliati. Prima di riaprire, controlla che sia
            davvero la persona.
          </p>
          <ul className="flex flex-col gap-2">
            {fermi.map((f) => (
              <li key={f.id}>
                <Link
                  to={`/lavoro/persone/${f.id}`}
                  className="flex min-h-11 flex-col rounded-interno border border-linea bg-carta px-4 py-3 text-base"
                >
                  <span className="font-forte text-rame underline underline-offset-4">{f.nome}</span>{" "}
                  <span className="text-secondario text-testo-secondario">{f.perche}</span>
                </Link>
              </li>
            ))}
          </ul>
          {quanti > fermi.length && (
            <p className="text-secondario text-testo-secondario">
              E altri {String(quanti - fermi.length)}, più vecchi. Se una di queste persone chiama o passa in agenzia, la trovi
              cercando il nome.
            </p>
          )}
        </section>
      )}
      <CercaPersona />
      <p className="text-base text-testo-secondario">Ciao {nome}. Il lavoro di oggi arriverà qui presto.</p>
      <Link to="/lavoro/cosa-vedi" className={collegamento}>
        Cosa vedi in Connetto
      </Link>
      <Form method="post">
        <button type="submit" className={pulsanteSecondario}>
          Esci
        </button>
      </Form>
    </main>
  );
}
