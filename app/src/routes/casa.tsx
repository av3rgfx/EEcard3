import { useState } from "react";
import { data, Link, redirect, useLoaderData } from "react-router";
import { cancellaCookie, DAL_BENVENUTO, leggiCookie } from "../accesso/cookie.server.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cliente } from "../guardiano/guardiano.server.ts";
import { Icona } from "../icone.tsx";
import type { Route } from "./+types/casa";

// La casa dei clienti: per ora il saluto, nel telaio con le cinque schede (sessione 4b), e il collegamento a «Cosa vedi»
// (provvisoria, 1.5). La casa a inizio mese arriva con la 4c. Chi ha una tessera e non ha ancora visto il benvenuto ci
// passa prima (scelta dell'agente I del pezzo 4).
// Nomi, case e dati della società: mai nella cache del browser (revisione di sicurezza della 2-bis d).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "La tua casa · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, daAccogliere, telaio } = await cliente(request);
  if (daAccogliere) throw redirect("/benvenuto");
  // Appena dopo il benvenuto, una volta: la riga della schermata Home e la scheda «Tessera» che lampeggia.
  const dalBenvenuto = leggiCookie(request, DAL_BENVENUTO) === "1";
  return data(
    { nome: chi.nome, telaio, dalBenvenuto },
    dalBenvenuto ? { headers: { "set-cookie": cancellaCookie(request, DAL_BENVENUTO) } } : undefined,
  );
}

export default function Casa() {
  const { nome, telaio, dalBenvenuto } = useLoaderData<typeof loader>();
  return (
    <TelaioDeiClienti chi={telaio} sezione="casa" dalBenvenuto={dalBenvenuto}>
      {dalBenvenuto && <SullaSchermataHome />}
      <h1 className="text-titolo wrap-anywhere">Ciao {nome}</h1>
      <p className="text-base text-testo-secondario">Sei dentro Connetto. La pagina della tua casa arriverà qui presto.</p>
      <Link to="/cosa-vedi" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Cosa vedi in Connetto
      </Link>
    </TelaioDeiClienti>
  );
}

// Una volta sola, dopo il benvenuto; la guida resta nel profilo. Non serve al computer, né a chi ha già aperto Connetto
// dalla schermata Home.
function SullaSchermataHome() {
  const [aperta, setAperta] = useState(true);
  if (!aperta) return null;
  return (
    <div className="flex items-center gap-2 rounded-carta bg-carta py-1 pr-1 pl-4 shadow-carta laterale:hidden [@media(display-mode:standalone)]:hidden">
      <Link
        to="/profilo#schermata-home"
        className="flex min-h-11 min-w-0 flex-1 items-center text-base font-forte text-rame underline underline-offset-4"
      >
        Metti Connetto sulla schermata Home
      </Link>
      <button
        type="button"
        aria-label="Chiudi"
        onClick={() => {
          setAperta(false);
          // Il pulsante che aveva il fuoco sparisce: il fuoco passa alla pagina, non si perde.
          document.getElementById("contenuto")?.focus();
        }}
        className="grid size-11 shrink-0 place-items-center rounded-interno text-testo-secondario"
      >
        <Icona nome="chiudi" />
      </button>
    </div>
  );
}
