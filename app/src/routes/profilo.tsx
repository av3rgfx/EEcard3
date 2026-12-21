import { Form, Link, redirect, useLoaderData } from "react-router";
import { cancellaCookie, ERA_DENTRO } from "../accesso/cookie.server.ts";
import { esci } from "../accesso/entrata.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { RigaDellaTessera } from "../clienti/tessera.tsx";
import { cliente } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/profilo";

// La scheda «Profilo» (DESIGN.md, «Accesso, tessera e situazioni comuni»): per ora la tessera, la guida per la schermata
// Home ed «Esci», che prima stava nella pagina della casa. Il resto (accesso, adesione, informativa, forma, «Esci da tutti
// i dispositivi») arriva con la sessione 4d.
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "Profilo · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, telaio, tessere } = await cliente(request);
  return { telaio, nome: `${chi.nome} ${chi.cognome}`, tessere };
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

export default function Profilo() {
  const { telaio, nome, tessere } = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={telaio} sezione="profilo">
      <h1 className="text-titolo wrap-anywhere">{nome}</h1>
      {tessere.length > 0 && (
        <section aria-labelledby="tessera" className="flex max-w-md flex-col gap-2">
          <h2 id="tessera" className="text-sezione">
            {tessere.length > 1 ? "Le tue tessere" : "La tua tessera"}
          </h2>
          {tessere.map((t) => (
            <RigaDellaTessera key={t.codice} tessera={t} />
          ))}
          <Link to="/tessera" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
            Apri la tessera
          </Link>
        </section>
      )}
      <section aria-labelledby="schermata-home" className="flex max-w-md flex-col gap-2">
        <h2 id="schermata-home" className="scroll-mt-4 text-sezione">
          Connetto sulla schermata Home
        </h2>
        <p className="text-base">Così lo apri con un tocco, come le altre app del telefono.</p>
        <h3 className="mt-2 text-base font-forte">Con un iPhone, in Safari</h3>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-base">
          <li>Tocca «Condividi». Se non lo vedi, è nel «Menu pagina» accanto all&apos;indirizzo.</li>
          <li>Scorri e tocca «Aggiungi alla schermata Home».</li>
          <li>Tocca «Aggiungi».</li>
        </ol>
        <h3 className="mt-2 text-base font-forte">Con un telefono Android</h3>
        <p className="text-base">Apri il menu del browser e tocca la voce che parla di «schermata Home».</p>
      </section>
      <Form method="post">
        <button type="submit" className="min-h-12 rounded-interno bg-pulsante-secondario px-5 text-base font-forte text-testo">
          Esci
        </button>
      </Form>
    </TelaioDeiClienti>
  );
}
