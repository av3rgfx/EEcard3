import { useState } from "react";
import { data, Link, redirect, useLoaderData } from "react-router";
import { cancellaCookie, DAL_BENVENUTO, leggiCookie } from "../accesso/cookie.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { azioneDellaCasa, richiediFraPoco } from "../clienti/azioni-della-casa.server.ts";
import { segnaLoStatoVisto } from "../clienti/casa.server.ts";
import { casaInPagina, leCaseInPagina } from "../clienti/casa.ts";
import { CaseDovAbitavi, DatiDellaSocieta, LaCasa, LeCoseDaFare, LeMieCase, RigheInCima } from "../clienti/casa.tsx";
import { ConIlNumero } from "../clienti/chiama.tsx";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { cliente, clienteConLeCase } from "../guardiano/guardiano.server.ts";
import { Icona } from "../icone.tsx";
import { inviaUnaVolta, rileggiDopoUnRifiuto } from "../lavoro/una-volta-sola.tsx";
import type { Route } from "./+types/casa";

// La casa dei clienti a inizio mese (sessione 4c): chi ne ha una sola la trova subito, chi ne ha di più trova «Le mie
// case» divise per ruolo. In cima, per chi non vede ancora la casa o non la vede più, la casa o la società e il giorno.
// Chi ha una tessera e non ha ancora visto il benvenuto ci passa prima (scelta dell'agente I del pezzo 4).
// Nomi, case e dati della società: mai nella cache del browser (revisione di sicurezza della 2-bis d).
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: caricato.gruppi.length > 0 ? "Le mie case · Connetto" : "La tua casa · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso, tessere, daAccogliere, telaio, oggi, viste } = await clienteConLeCase(request);
  if (daAccogliere) throw redirect("/benvenuto");
  richiediFraPoco(request, viste.case, oggi);
  const sola = viste.case.length === 1 ? viste.case[0] : undefined;
  await segnaLoStatoVisto(accesso.db, chi.personaId, viste, viste.case, oggi);
  // Appena dopo il benvenuto, una volta: la riga della schermata Home e la scheda «Tessera» che lampeggia.
  const dalBenvenuto = leggiCookie(request, DAL_BENVENUTO) === "1";
  return data(
    {
      nome: chi.nome,
      telaio,
      dalBenvenuto,
      conLaTessera: tessere.length > 0,
      casa: sola ? casaInPagina(sola, viste.agenzia, oggi) : null,
      ...leCaseInPagina(viste, oggi),
    },
    dalBenvenuto ? { headers: { "set-cookie": cancellaCookie(request, DAL_BENVENUTO) } } : undefined,
  );
}

// «Ricevuto» e «Cambia», di chi ha una casa sola (sessione 6e).
export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  return azioneDellaCasa(request, await cliente(request));
}
export const clientAction = ({ serverAction }: Route.ClientActionArgs) => inviaUnaVolta(serverAction);
export const shouldRevalidate = rileggiDopoUnRifiuto;

export default function Casa() {
  const { nome, telaio, dalBenvenuto, conLaTessera, casa, righe, daFare, gruppi, calma, abitate, societa, telefono } = useLoaderData<typeof loader>();
  const titolo = gruppi.length > 0 ? "Le mie case" : `Ciao ${nome}`;
  return (
    <TelaioDeiClienti chi={telaio} sezione="casa" dalBenvenuto={dalBenvenuto}>
      {dalBenvenuto && <SullaSchermataHome />}
      {/* Con una casa sola il titolo è il fatto del mese, nel riquadro. */}
      {!casa && <h1 className="text-titolo wrap-anywhere">{titolo}</h1>}
      <RigheInCima righe={righe} telefono={telefono} />
      {casa && <LaCasa casa={casa} telefono={telefono} conLaTessera={conLaTessera} />}
      <LeCoseDaFare daFare={daFare} />
      {calma && <p className="text-base">{calma}</p>}
      <LeMieCase gruppi={gruppi} />
      {!casa && gruppi.length === 0 && righe.length === 0 && abitate.length === 0 && (
        <p className="max-w-md text-base text-testo-secondario">
          <ConIlNumero testo="Oggi nessuna casa è legata a te in Connetto. Se te ne aspetti una, chiama ƎE." telefono={telefono} />
        </p>
      )}
      <CaseDovAbitavi abitate={abitate} telefono={telefono} />
      {societa.map((s) => (
        <DatiDellaSocieta key={s.id} societa={s} />
      ))}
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
