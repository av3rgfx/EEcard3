import { Form, Link, redirect, useLoaderData } from "react-router";
import { esci } from "../accesso/entrata.server.ts";
import { richiediLavoro } from "../accesso/lavoro.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { CercaPersona, pulsanteSecondario } from "../componenti.tsx";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/lavoro";

// «Oggi», la pagina dello spazio di lavoro dopo l'entrata. Provvisoria: il lavoro del giorno arriva con i pezzi dopo
// (docs/PIANO.md). Qui chi è entrato, la fascia della seconda passkey finché manca (DESIGN.md, primo accesso),
// «Trova una persona» (provvisoria fino alla ricerca del pezzo 2: DESIGN.md, decisione del 10/12/2026) ed «Esci».
export function meta() {
  return [{ title: "Oggi · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const chi = await richiediLavoro(accesso(), request);
  return { nome: chi.nome, passkey: chi.passkey };
}

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  return redirect("/lavoro/entra", { headers: await esci(accesso(), request) });
}

export default function Oggi() {
  const { nome, passkey } = useLoaderData<typeof loader>();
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
      <CercaPersona />
      <p className="text-base text-testo-secondario">Ciao {nome}. Il lavoro di oggi arriva nei prossimi pezzi.</p>
      <Form method="post">
        <button type="submit" className={pulsanteSecondario}>
          Esci
        </button>
      </Form>
    </main>
  );
}
