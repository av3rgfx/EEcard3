import { startRegistration } from "@simplewebauthn/browser";
import { useEffect, useState } from "react";
import { data, Link, redirect, type ShouldRevalidateFunctionArgs, useFetcher, useLoaderData } from "react-router";
import { aggiungiPasskey, opzioniPerAggiungere, percorsoDiLavoro, rispostaDelComputer } from "../accesso/lavoro.server.ts";
import { eUnFile, stessaOrigine, tornaA } from "../accesso/sessione.server.ts";
import { alle } from "../accesso/testi.server.ts";
import { pulsantePrincipale, pulsanteSecondario, Riquadro } from "../componenti.tsx";
import { lavoro } from "../guardiano/guardiano.server.ts";
import type { Route } from "./+types/lavoro-passkey";

// La seconda passkey (DESIGN.md, primo accesso dell'operatore): proposta subito dopo la prima e rimandabile; finché
// manca, «Oggi» la ricorda. Su un altro dispositivo: il telefono o la chiavetta dell'agenzia.
export function meta() {
  return [{ title: "La seconda passkey · Connetto" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const { chi } = await lavoro(request);
  const indirizzo = new URL(request.url);
  const torna = percorsoDiLavoro(indirizzo.searchParams.get("torna"));
  if (chi.passkey >= 2) throw tornaA(torna);
  return { torna, unFile: eUnFile(torna), prima: indirizzo.searchParams.get("prima") === "1" };
}

// Il rinnovo delle opzioni non ricarica i dati della pagina: la ricarica conterebbe come uso, e la pagina lasciata
// aperta non scadrebbe mai dopo l'ora senza uso.
export function shouldRevalidate({ formData, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return formData?.get("intento") === "opzioni" ? false : defaultShouldRevalidate;
}

type Errore = { esito: "non-creata" } | { esito: "connessione"; alle: string };

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  // Prima il guardiano, senza contare come uso: le opzioni si rinnovano da sole ogni 4 minuti.
  const { accesso } = await lavoro(request, { uso: false });
  const modulo = await request.formData();
  const torna = percorsoDiLavoro(new URL(request.url).searchParams.get("torna"));
  // Fuori, o passata l'ora senza uso: all'entrata, e dopo di nuovo qui.
  const fuori = (esito: "non-permesso" | "scaduta") =>
    redirect(
      `/lavoro/entra?torna=${encodeURIComponent(`/lavoro/passkey?torna=${encodeURIComponent(torna)}`)}${esito === "scaduta" ? "&uscita=1" : ""}`,
    );
  switch (modulo.get("intento")) {
    case "opzioni": {
      const esito = await opzioniPerAggiungere(accesso, request);
      if (esito.esito === "non-permesso" || esito.esito === "scaduta") return fuori(esito.esito);
      if (esito.esito === "connessione") return data({ errore: { esito: "connessione", alle: alle(esito.alle) } satisfies Errore }, { status: 429 });
      return data({ opzioni: esito.opzioni }, { headers: esito.intestazioni });
    }
    case "aggiungi": {
      const esito = await aggiungiPasskey(accesso, request, rispostaDelComputer(modulo.get("risposta")));
      if (esito.esito === "non-permesso" || esito.esito === "scaduta") return fuori(esito.esito);
      if (esito.esito === "connessione") return data({ errore: { esito: "connessione", alle: alle(esito.alle) } satisfies Errore }, { status: 429 });
      if (esito.esito !== "creata") return data({ errore: { esito: "non-creata" } satisfies Errore }, { status: 400 });
      return tornaA(torna, { headers: esito.intestazioni });
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

const OGNI_4_MINUTI = 4 * 60 * 1000;
const erroreDi = (risposta: unknown) =>
  risposta && typeof risposta === "object" && "errore" in risposta ? (risposta.errore as Errore) : null;

export default function SecondaPasskey() {
  const { torna, unFile, prima } = useLoaderData<typeof loader>();
  const qui = `/lavoro/passkey?torna=${encodeURIComponent(torna)}`;
  const opzioni = useFetcher<typeof action>();
  const invio = useFetcher<typeof action>();
  const [erroreQui, setErroreQui] = useState<Errore | null>(null);
  const [occupato, setOccupato] = useState(false);

  // Le opzioni si chiedono subito, così al clic il computer parte senza aspettare la rete; dopo un tentativo non
  // riuscito serve una sfida nuova.
  const { submit: chiediOpzioni } = opzioni;
  const erroreInvio = erroreDi(invio.data);
  useEffect(() => {
    const chiedi = () => void chiediOpzioni({ intento: "opzioni" }, { method: "post", action: qui });
    chiedi();
    const intervallo = setInterval(chiedi, OGNI_4_MINUTI);
    return () => {
      clearInterval(intervallo);
    };
  }, [chiediOpzioni, qui, erroreInvio]);

  const pronte = opzioni.data && "opzioni" in opzioni.data ? opzioni.data.opzioni : null;
  const errore = erroreQui ?? erroreInvio ?? erroreDi(opzioni.data);

  async function aggiungi() {
    if (!pronte) return;
    setErroreQui(null);
    setOccupato(true);
    try {
      const risposta = await startRegistration({ optionsJSON: pronte });
      await invio.submit({ intento: "aggiungi", risposta: JSON.stringify(risposta) }, { method: "post", action: qui });
    } catch {
      setErroreQui({ esito: "non-creata" });
      void chiediOpzioni({ intento: "opzioni" }, { method: "post", action: qui });
    } finally {
      setOccupato(false);
    }
  }

  const testo =
    errore?.esito === "connessione"
      ? `Troppi tentativi da questa connessione. Per sicurezza puoi riprovare alle ${errore.alle}.`
      : errore
        ? "La passkey non è stata creata. Riprova: quando il computer lo chiede, usa l'impronta, il viso o il PIN."
        : null;

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <h1 className="text-titolo">{prima ? "La passkey è pronta" : "Aggiungi la seconda passkey"}</h1>
      <p className="text-base">
        Ora la seconda, sul tuo telefono o sulla chiavetta dell'agenzia: se questo computer si guasta, entri con quella.
      </p>
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => void aggiungi()}
          disabled={occupato || invio.state !== "idle" || !pronte}
          aria-describedby={testo ? "errore-seconda" : undefined}
          className={pulsantePrincipale}
        >
          Aggiungi la seconda passkey
        </button>
        {testo && <Riquadro id="errore-seconda" testo={testo} />}
        <Link to={torna} reloadDocument={unFile} className={pulsanteSecondario}>
          Più tardi
        </Link>
      </div>
    </main>
  );
}
