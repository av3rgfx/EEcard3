import { useEffect, useRef, ViewTransition } from "react";
import { Form, redirect, useLoaderData, useNavigation } from "react-router";
import { DAL_BENVENUTO, scriviCookie } from "../accesso/cookie.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { apriIlBenvenuto } from "../clienti/tessera.server.ts";
import { benvenuto } from "../clienti/tessera.ts";
import { Fronte, RigaDellaTessera } from "../clienti/tessera.tsx";
import { pulsantePrincipale } from "../componenti.tsx";
import { cliente } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/benvenuto";

// Il benvenuto al primo accesso con una tessera (DESIGN.md, «Benvenuto al primo accesso»; scelta dell'agente I del pezzo
// 4): la tessera della prima adesione si distende, le lettere si incidono, un riflesso; poi «Entra nella tua casa». Una
// volta per account: chi lo apre lo segna visto con la stessa istruzione che controlla se lo era già. Chi non ha una
// tessera, o l'ha già visto, va alla casa. Con il movimento ridotto solo una dissolvenza (src/tema.css).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "Ecco la tua tessera · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso, forma, tessere, daAccogliere } = await cliente(request);
  const tessera = tessere[0];
  if (!tessera || !daAccogliere || !(await apriIlBenvenuto(accesso.db, chi.accountId))) throw redirect("/casa");
  return { tessera, ...benvenuto(chi.nome, forma, tessera) };
}

// «Entra nella tua casa»: la casa sa che si arriva da qui.
export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  await cliente(request);
  return redirect("/casa", { headers: { "set-cookie": scriviCookie(request, DAL_BENVENUTO, "1", 60) } });
}

export default function Benvenuto() {
  const { tessera, titolo, saluto } = useLoaderData<typeof loader>();
  const inViaggio = useNavigation().state !== "idle";
  // Si arriva qui da sé, dopo il codice: il fuoco va al titolo, così chi usa uno screen reader sa dov'è.
  const inCima = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    inCima.current?.focus();
  }, []);
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <div className="flex flex-col gap-2 text-center">
        <h1 ref={inCima} tabIndex={-1} className="text-titolo outline-none wrap-anywhere">
          {titolo}
        </h1>
        {saluto && <p className="text-base wrap-anywhere">{saluto}</p>}
      </div>
      <Form method="post" className="flex flex-col gap-6">
        {/* La tessera si tocca per entrare; con la tastiera e lo screen reader c'è il pulsante sotto. */}
        <button type="submit" tabIndex={-1} aria-hidden="true" disabled={inViaggio} className="si-distende block w-full cursor-pointer">
          <ViewTransition name="tessera" default="none" share="auto">
            <span className="block">
              <Fronte tessera={tessera} incidi />
            </span>
          </ViewTransition>
        </button>
        <RigaDellaTessera tessera={tessera} className="text-center" />
        <div className="compare-dopo flex flex-col gap-3">
          <p aria-hidden="true" className="text-center text-secondario text-testo-secondario">
            Tocca la tessera per entrare
          </p>
          <button type="submit" disabled={inViaggio} className={pulsantePrincipale}>
            Entra nella tua casa
          </button>
        </div>
      </Form>
    </main>
  );
}
