import { useEffect, useRef } from "react";
import { Form, Link, redirect, useLoaderData, useNavigation } from "react-router";
import { cancellaCookie, ERA_DENTRO } from "../accesso/cookie.server.ts";
import { esci, esciDaTutti } from "../accesso/entrata.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { ConIlNumero } from "../clienti/casa.tsx";
import { profiloInPagina } from "../clienti/profilo.ts";
import { TelaioDeiClienti } from "../clienti/telaio.tsx";
import { RigaDellaTessera } from "../clienti/tessera.tsx";
import { filaDelFoglio, principaleNelFoglio, secondarioNelFoglio } from "../componenti.tsx";
import { cliente, clienteConIlProfilo } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/profilo";

// La scheda «Profilo» (DESIGN.md, «Accesso, tessera e situazioni comuni», e testi della sessione 4d): la tessera, come si
// entra, l'adesione, l'informativa, «Come ti chiama Connetto», la guida per la schermata Home, «Esci» ed «Esci da tutti i
// dispositivi». «Disdici l'adesione» e l'entrata con l'impronta arrivano con il pezzo 15.
export const headers = () => ({ "Cache-Control": "no-store" });

export function meta() {
  return [{ title: "Profilo · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, telaio, tessere, forma, profilo } = await clienteConIlProfilo(request);
  return {
    telaio,
    nome: `${chi.nome} ${chi.cognome}`,
    tessere,
    ...profiloInPagina(profilo, forma),
    telefono: profilo.telefono,
    // La conferma di «Esci da tutti i dispositivi» sta nell'indirizzo: si apre anche senza JavaScript.
    daTutti: new URL(request.url).searchParams.get("esci") === "tutti",
  };
}

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { accesso, chi } = await cliente(request);
  const intento = (await request.formData()).get("intento");
  if (intento !== "esci" && intento !== "esci-da-tutti") throw new Response(null, { status: 400 });
  const daTutti = intento === "esci-da-tutti";
  const intestazioni = daTutti ? await esciDaTutti(accesso, request, chi) : await esci(accesso, request);
  // Chi esce da sé non deve leggere, la volta dopo, che sono passati 30 giorni. Legge invece che Connetto si è chiuso
  // su questo dispositivo (suggerimento dei clienti simulati, 19/12/2026) o su tutti.
  intestazioni.append("set-cookie", cancellaCookie(request, ERA_DENTRO));
  return redirect(`/entra?uscita=${daTutti ? "tutti" : "1"}`, { headers: intestazioni });
}

export default function Profilo() {
  const { telaio, nome, tessere, adesioni, recapiti, informativa, forma, telefono, daTutti } = useLoaderData<typeof loader>();
  const occupato = useNavigation().state !== "idle";
  const domanda = useRef<HTMLHeadingElement>(null);
  const apre = useRef<HTMLAnchorElement>(null);
  // La conferma si apre qui: il fuoco va alla domanda, e con «Annulla» torna a chi l'ha aperta.
  const prima = useRef(daTutti);
  useEffect(() => {
    if (daTutti) {
      // In cima allo schermo: con il testo ingrandito i pulsanti finivano sotto le schede in basso.
      domanda.current?.focus({ preventScroll: true });
      domanda.current?.scrollIntoView({ block: "start" });
    } else if (prima.current) apre.current?.focus();
    prima.current = daTutti;
  }, [daTutti]);
  return (
    <TelaioDeiClienti chi={telaio} sezione="profilo">
      <h1 className="text-titolo wrap-anywhere">{nome}</h1>
      {tessere.length > 0 && (
        <Parte id="tessera" titolo={tessere.length > 1 ? "Le tue tessere" : "La tua tessera"}>
          {tessere.map((t) => (
            <RigaDellaTessera key={t.codice} tessera={t} />
          ))}
          <Link to="/tessera" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
            Apri la tessera
          </Link>
        </Parte>
      )}
      <Parte id="come-entri" titolo="Come entri">
        <p className="text-base">Con un codice via email o SMS, senza password.</p>
        <dl className="flex flex-col">
          <Recapito nome="Email">{recapiti.email ?? "nessuna"}</Recapito>
          <Recapito nome="Cellulare">{recapiti.cellulare ?? "nessuno"}</Recapito>
        </dl>
        <p className="text-secondario text-testo-secondario">
          Si cambiano in agenzia. <ConIlNumero testo="Se perdi il telefono, chiama ƎE." telefono={telefono} /> Se perdi un tablet o un
          computer, usa «Esci da tutti i dispositivi», in fondo a questa pagina.
        </p>
      </Parte>
      {adesioni.length > 0 && (
        <Parte id="adesione" titolo={adesioni.length > 1 ? "Adesioni" : "Adesione"}>
          <ul className="flex flex-col gap-4">
            {adesioni.map((a) => (
              <li key={a.codice} className="flex flex-col gap-1">
                <p className="text-base wrap-anywhere">{a.firma}</p>
                <p className="text-base">{a.vale}</p>
                <p className="text-secondario text-testo-secondario">{a.prezzo}</p>
              </li>
            ))}
          </ul>
        </Parte>
      )}
      <Parte id="informativa" titolo="Informativa sui tuoi dati">
        <p className="text-base">
          {informativa ? `L'hai ricevuta in agenzia ${informativa}. Per averne un'altra copia, chiedila lì.` : "Non risulta ancora consegnata: chiedila in agenzia."}
        </p>
      </Parte>
      <Parte id="forma" titolo="Come ti chiama Connetto">
        <p className="text-base">{forma}.</p>
        <p className="text-secondario text-testo-secondario">Si sceglie in agenzia.</p>
      </Parte>
      <Parte id="schermata-home" titolo="Connetto sulla schermata Home">
        <p className="text-base">Così lo apri con un tocco, come le altre app del telefono.</p>
        <h3 className="mt-2 text-base font-forte">Con un iPhone, in Safari</h3>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-base">
          <li>Tocca «Condividi». Se non lo vedi, è nel «Menu pagina» accanto all&apos;indirizzo.</li>
          <li>Scorri e tocca «Aggiungi alla schermata Home».</li>
          <li>Tocca «Aggiungi».</li>
        </ol>
        <h3 className="mt-2 text-base font-forte">Con un telefono Android</h3>
        <p className="text-base">Apri il menu del browser e tocca la voce che parla di «schermata Home».</p>
      </Parte>
      {daTutti ? (
        <section aria-labelledby="esci" className="flex max-w-md flex-col gap-4 rounded-carta bg-carta p-6 shadow-carta">
          {/* Sotto gli 860 px lo spazio in cima (tema.css) serve alla ricerca del lavoro, che qui non c'è: si riprende. */}
          <h2 ref={domanda} id="esci" tabIndex={-1} className="scroll-mt-4 text-sezione outline-offset-4 max-laterale:-scroll-mt-[4rem]">
            Uscire da tutti i dispositivi?
          </h2>
          <p className="text-base">
            Connetto si chiude qui e su ogni altro telefono, tablet o computer dove l&apos;hai aperto. Per rientrare serve un codice nuovo su
            ciascuno.
          </p>
          <p className="text-base">
            <ConIlNumero testo="Se hai perso un dispositivo che riceve i codici, per SMS o email, non basta: chiama ƎE, che ferma l'accesso." telefono={telefono} />
          </p>
          <Form method="post" className={filaDelFoglio}>
            <button type="submit" name="intento" value="esci-da-tutti" disabled={occupato} className={principaleNelFoglio}>
              Esci da tutti
            </button>
            <Link to="/profilo#esci" preventScrollReset className={secondarioNelFoglio}>
              Annulla
            </Link>
          </Form>
        </section>
      ) : (
        <Form method="post" id="esci" className="flex max-w-md scroll-mt-4 flex-wrap items-center gap-x-6 gap-y-3">
          <button
            type="submit"
            name="intento"
            value="esci"
            disabled={occupato}
            className="min-h-12 rounded-interno bg-pulsante-secondario px-5 text-base font-forte text-testo"
          >
            Esci
          </button>
          <Link
            ref={apre}
            to="/profilo?esci=tutti#esci"
            preventScrollReset
            className="min-h-11 py-2 text-base font-forte text-rame underline underline-offset-4"
          >
            Esci da tutti i dispositivi
          </Link>
        </Form>
      )}
    </TelaioDeiClienti>
  );
}

function Parte({ id, titolo, children }: { id: string; titolo: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex max-w-md flex-col gap-2">
      <h2 id={id} className="scroll-mt-4 text-sezione">
        {titolo}
      </h2>
      {children}
    </section>
  );
}

const Recapito = ({ nome, children }: { nome: string; children: string }) => (
  <div className="flex flex-col gap-1 border-b border-linea py-3">
    <dt className="text-secondario text-testo-secondario">{nome}</dt>
    <dd className="text-base wrap-anywhere">{children}</dd>
  </div>
);
