import { Link, redirect, useLoaderData } from "react-router";
import { daSeguire } from "../accesso/banco.server.ts";
import { esci } from "../accesso/entrata.server.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { quandoDaOggi } from "../accesso/testi.server.ts";
import { lavoro } from "../guardiano/guardiano.server.ts";
import { ilGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { GIORNI_DEI_BONIFICI, paginaDellaConsegna } from "../lavoro/consegna.ts";
import { euro, unita } from "../lavoro/importi.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro";

// «Oggi», la pagina dello spazio di lavoro dopo l'entrata, nel telaio (src/lavoro/telaio.tsx). Cresce con i pezzi
// (scelta H dell'agente, ticket «Revisione dell'attivazione in ufficio»): nel pezzo 2 la fascia della seconda passkey
// finché manca (DESIGN.md, primo accesso) e le entrate ferme da sole con la riga «chi è e dove» (DESIGN.md, «Riapri
// l'accesso» con un foglio: «la voce in Oggi»; «Chi è e dove»); chiamate e messaggi arrivano con i pezzi che li creano.
// Dalla fine del pezzo 6 anche i bonifici a cui manca il «Ricevuto». Senza niente da seguire, «Niente da seguire». Poi «Cosa vedi» (provvisoria, 1.5). La sua azione è «Esci», dal telaio.
export function meta() {
  return [{ title: "Oggi · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const { fermi, quanti, bonifici, quantiBonifici } = await daSeguire(accesso.db, chi);
  return {
    operatore,
    passkey: chi.passkey,
    quanti,
    quantiBonifici,
    bonifici: bonifici.map((b) => ({ a: paginaDellaConsegna(b.casaId, b.id), chi: b.chi, quanto: unita(`${euro(b.importo)}, inviati ${ilGiorno(b.giorno)}`), dove: indirizzoBreve(b) })),
    fermi: fermi.map((f) => ({
      id: f.personaId,
      nome: `${f.nome} ${f.cognome}`,
      riga: f.riga,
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
  const { operatore, passkey, fermi, quanti, bonifici, quantiBonifici } = useLoaderData<typeof loader>();
  return (
    <Telaio operatore={operatore} scheda="oggi">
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
        <section aria-labelledby="fermi" className="flex max-w-2xl flex-col gap-3">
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
                  <span className="text-secondario text-testo-secondario">{f.riga}</span>{" "}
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
      {bonifici.length > 0 && (
        <section aria-labelledby="bonifici" className="flex max-w-2xl flex-col gap-3">
          <h2 id="bonifici" className="text-sezione">
            Bonifici senza «Ricevuto»
          </h2>
          <p className="text-secondario text-testo-secondario">Degli ultimi {GIORNI_DEI_BONIFICI} giorni, dal più vecchio. Li conferma chi li riceve, dalla sua casa in Connetto: se non ci entra, per ora restano qui.</p>
          <ul className="flex flex-col gap-2">
            {bonifici.map((b) => (
              <li key={b.a}>
                <Link to={b.a} className="flex min-h-11 flex-col rounded-interno border border-linea bg-carta px-4 py-3 text-base wrap-anywhere">
                  <span className="font-forte text-rame underline underline-offset-4">{b.chi}</span> <span className="tabular-nums">{b.quanto}</span>{" "}
                  <span className="text-secondario text-testo-secondario">{b.dove}</span>
                </Link>
              </li>
            ))}
          </ul>
          {quantiBonifici > bonifici.length && (
            <p className="text-secondario text-testo-secondario">E altri {String(quantiBonifici - bonifici.length)}, più recenti: ognuno è nello «Storico» della sua casa.</p>
          )}
        </section>
      )}
      {fermi.length === 0 && bonifici.length === 0 && (
        <>
          <p className="text-sezione">Niente da seguire</p>
          <p className="max-w-2xl text-base text-testo-secondario">
            Gli incassi e le consegne da fare sono in «Coda». Qui arriveranno le chiamate avviate da Connetto, i messaggi non arrivati e le
            entrate ferme da sole.
          </p>
        </>
      )}
      <Link to="/lavoro/cosa-vedi" className={collegamento}>
        Cosa vedi in Connetto
      </Link>
    </Telaio>
  );
}
