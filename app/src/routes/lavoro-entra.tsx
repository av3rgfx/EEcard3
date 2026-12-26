import { startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { useEffect, useRef, useState } from "react";
import { data, redirect, type ShouldRevalidateFunctionArgs, useFetcher, useLoaderData } from "react-router";
import {
  apriInvito,
  creaPasskeyConInvito,
  entraConLaPasskey,
  lavoroEntrato,
  opzioniPerEntrare,
  percorsoDiLavoro,
  rispostaDelComputer,
} from "../accesso/lavoro.server.ts";
import { stessaOrigine, tornaA } from "../accesso/sessione.server.ts";
import { alle } from "../accesso/testi.server.ts";
import { campoDiTesto, pulsantePrincipale, pulsanteTesto, Riquadro } from "../componenti.tsx";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/lavoro-entra";

// L'entrata dello spazio di lavoro (DESIGN.md, «Accesso, tessera e situazioni comuni», pagina d'accesso
// dell'operatore e primo accesso; storia 2): un indirizzo suo, salvato nei preferiti del computer in agenzia. La
// pagina dei clienti non ne parla. Le passkey funzionano solo con JavaScript: il browser parla con il dispositivo.
export function meta() {
  return [{ title: "Entra in Connetto · spazio di lavoro" }];
}

export async function loader({ request }: Route.LoaderArgs) {
  const indirizzo = new URL(request.url);
  const torna = percorsoDiLavoro(indirizzo.searchParams.get("torna"));
  if ((await lavoroEntrato(accesso(), request)).esito === "dentro") throw tornaA(torna);
  return { torna, uscita: indirizzo.searchParams.get("uscita") === "1" };
}

// Le opzioni e l'invito non cambiano i dati della pagina: niente ricarica dopo ogni rinnovo.
export function shouldRevalidate({ formData, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const intento = formData?.get("intento");
  return intento === "opzioni-entrata" || intento === "invito" ? false : defaultShouldRevalidate;
}

type Errore =
  | { esito: "non-corrisponde" | "non-vale-piu" | "non-creata" | "non-riuscita" }
  | { esito: "connessione"; alle: string };

const errore = (esito: Errore, status = 400) => data({ errore: esito }, { status });

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const modulo = await request.formData();
  const torna = percorsoDiLavoro(new URL(request.url).searchParams.get("torna"));
  switch (modulo.get("intento")) {
    case "opzioni-entrata": {
      const esito = await opzioniPerEntrare(accesso(), request);
      if (esito.esito === "connessione") return errore({ esito: "connessione", alle: alle(esito.alle) }, 429);
      return data({ opzioni: esito.opzioni }, { headers: esito.intestazioni });
    }
    case "entra": {
      const esito = await entraConLaPasskey(accesso(), request, rispostaDelComputer(modulo.get("risposta")));
      if (esito.esito === "connessione") return errore({ esito: "connessione", alle: alle(esito.alle) }, 429);
      if (esito.esito !== "entrato") return errore({ esito: "non-riuscita" });
      return tornaA(torna, { headers: esito.intestazioni });
    }
    case "invito": {
      const codice = modulo.get("codice");
      const esito = await apriInvito(accesso(), request, typeof codice === "string" ? codice : "");
      if (esito.esito === "connessione") return errore({ esito: "connessione", alle: alle(esito.alle) }, 429);
      if (esito.esito !== "valido") return errore({ esito: esito.esito });
      return data(
        { invito: { nome: esito.nome, scadeAlle: alle(esito.scadeIl), opzioni: esito.opzioni } },
        { headers: esito.intestazioni },
      );
    }
    case "crea": {
      const esito = await creaPasskeyConInvito(accesso(), request, rispostaDelComputer(modulo.get("risposta")));
      if (esito.esito === "connessione") return errore({ esito: "connessione", alle: alle(esito.alle) }, 429);
      if (esito.esito !== "creata") return errore({ esito: esito.esito });
      // Subito la proposta della seconda passkey; «Più tardi» riporta dove si voleva andare.
      return redirect(`/lavoro/passkey?prima=1&torna=${encodeURIComponent(torna)}`, { headers: esito.intestazioni });
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

const PROVA_DI_NUOVO = "Riprova: quando il computer lo chiede, usa l'impronta, il viso o il PIN.";
const NON_VALE_PIU = "Questo invito non vale più: dura un'ora e si usa una volta. Chiedi un invito nuovo a chi gestisce Connetto.";

function testoDellErrore(errore: Errore, scadeAlle: string | null) {
  switch (errore.esito) {
    case "non-corrisponde":
      return "Il codice d'invito non corrisponde. Controlla di averlo scritto come te l'hanno dettato: 8 caratteri, lettere e numeri.";
    case "non-vale-piu":
      return NON_VALE_PIU;
    case "non-creata":
      return `La passkey non è stata creata. ${PROVA_DI_NUOVO}${scadeAlle ? ` L'invito vale ancora fino alle ${scadeAlle}.` : ""}`;
    case "non-riuscita":
      return `L'entrata con la passkey non è riuscita. ${PROVA_DI_NUOVO}`;
    case "connessione":
      return `Troppi tentativi da questa connessione. Per sicurezza puoi riprovare alle ${errore.alle}.`;
  }
}

const OGNI_4_MINUTI = 4 * 60 * 1000;
const erroreDi = (risposta: unknown) =>
  risposta && typeof risposta === "object" && "errore" in risposta ? (risposta.errore as Errore) : null;

export default function LavoroEntra() {
  const { torna, uscita } = useLoaderData<typeof loader>();
  const qui = `/lavoro/entra?torna=${encodeURIComponent(torna)}`;
  const opzioni = useFetcher<typeof action>();
  const invito = useFetcher<typeof action>();
  const invio = useFetcher<typeof action>();
  const [codiceVisibile, setCodiceVisibile] = useState(false);
  const [codice, setCodice] = useState("");
  // L'errore nato nel browser: la finestra del sistema chiusa, un dispositivo senza la passkey giusta.
  const [erroreQui, setErroreQui] = useState<Errore | null>(null);
  const [occupato, setOccupato] = useState(false);

  // Le opzioni per entrare si chiedono subito e si rinnovano prima dei 5 minuti della sfida: al clic il computer
  // parte senza aspettare la rete.
  const { submit: chiediOpzioni } = opzioni;
  const { submit: chiediInvito } = invito;
  useEffect(() => {
    const chiedi = () => void chiediOpzioni({ intento: "opzioni-entrata" }, { method: "post", action: qui });
    chiedi();
    const intervallo = setInterval(chiedi, OGNI_4_MINUTI);
    return () => {
      clearInterval(intervallo);
    };
  }, [chiediOpzioni, qui]);

  // Dopo un tentativo non riuscito serve una sfida nuova: per entrare, o per creare la passkey con lo stesso invito
  // (e intanto si vede se vale ancora).
  const erroreInvio = erroreDi(invio.data);
  useEffect(() => {
    if (erroreInvio?.esito === "non-riuscita") void chiediOpzioni({ intento: "opzioni-entrata" }, { method: "post", action: qui });
    if (erroreInvio?.esito === "non-creata") void chiediInvito({ intento: "invito", codice }, { method: "post", action: qui });
    // Solo quando arriva una risposta nuova del server.
  }, [invio.data]);

  const opzioniPronte = opzioni.data && "opzioni" in opzioni.data ? opzioni.data.opzioni : null;
  const aperto = invito.data && "invito" in invito.data ? invito.data.invito : null;
  // Un invito che nel frattempo non vale più (usato su un altro computer, scaduto) lo dice prima di tutto.
  const erroreInvito = erroreDi(invito.data);
  const errore =
    erroreInvito?.esito === "non-vale-piu" ? erroreInvito : (erroreQui ?? erroreInvio ?? erroreInvito ?? erroreDi(opzioni.data));

  async function entra() {
    if (!opzioniPronte) return;
    setErroreQui(null);
    setOccupato(true);
    try {
      const risposta = await startAuthentication({ optionsJSON: opzioniPronte });
      await invio.submit({ intento: "entra", risposta: JSON.stringify(risposta) }, { method: "post", action: qui });
    } catch {
      setErroreQui({ esito: "non-riuscita" });
      void chiediOpzioni({ intento: "opzioni-entrata" }, { method: "post", action: qui });
    } finally {
      setOccupato(false);
    }
  }

  async function creaPasskey() {
    if (!aperto) return;
    setErroreQui(null);
    setOccupato(true);
    try {
      const risposta = await startRegistration({ optionsJSON: aperto.opzioni });
      await invio.submit({ intento: "crea", risposta: JSON.stringify(risposta) }, { method: "post", action: qui });
    } catch {
      setErroreQui({ esito: "non-creata" });
      void chiediInvito({ intento: "invito", codice }, { method: "post", action: qui });
    } finally {
      setOccupato(false);
    }
  }

  const inViaggio = occupato || invio.state !== "idle" || invito.state !== "idle";
  const testo = errore ? testoDellErrore(errore, aperto?.scadeAlle ?? null) : null;
  const invitoMorto = errore?.esito === "non-vale-piu";

  // Quando il modulo del codice lascia il posto al saluto, il fuoco va al saluto: chi usa la tastiera o un lettore di
  // schermo sa dove è arrivato. Solo quando compare, non dopo ogni nuovo tentativo.
  const saluto = useRef<HTMLHeadingElement>(null);
  const salutoVisibile = Boolean(aperto) && !invitoMorto;
  useEffect(() => {
    if (salutoVisibile) saluto.current?.focus();
  }, [salutoVisibile]);

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <h1 className="text-titolo">Entra in Connetto</h1>

      {aperto && salutoVisibile ? (
        <section className="flex flex-col gap-4" aria-labelledby="ciao">
          <h2 id="ciao" ref={saluto} tabIndex={-1} className="text-base font-forte">
            Ciao {aperto.nome}, crea la tua passkey per Connetto
          </h2>
          <button type="button" onClick={() => void creaPasskey()} disabled={inViaggio} className={pulsantePrincipale}>
            Crea la passkey
          </button>
          {testo && <Riquadro id="errore-passkey" testo={testo} />}
        </section>
      ) : (
        <>
          {uscita && (
            <p className="rounded-interno bg-tenue px-4 py-3 text-secondario text-testo-secondario">
              Per sicurezza, dopo un'ora senza usare Connetto si entra di nuovo. Poi torni alla pagina dove eri.
            </p>
          )}
          <button
            type="button"
            onClick={() => void entra()}
            disabled={inViaggio || !opzioniPronte}
            aria-describedby={testo && !codiceVisibile ? "errore-entrata" : undefined}
            className={pulsantePrincipale}
          >
            Entra con la passkey
          </button>
          {testo && !codiceVisibile && <Riquadro id="errore-entrata" testo={testo} />}

          {codiceVisibile ? (
            <invito.Form
              method="post"
              action={qui}
              className="flex flex-col gap-4"
              onSubmit={() => {
                setErroreQui(null);
              }}
            >
              <input type="hidden" name="intento" value="invito" />
              <label className="flex flex-col gap-2">
                <span className="text-base font-forte">Codice d'invito</span>
                <input
                  name="codice"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={12}
                  required
                  value={codice}
                  onChange={(evento) => {
                    setCodice(evento.target.value);
                  }}
                  aria-invalid={errore?.esito === "non-corrisponde" || invitoMorto ? true : undefined}
                  aria-describedby={testo ? "errore-invito" : undefined}
                  className={`${campoDiTesto} tracking-[0.2em] uppercase`}
                />
              </label>
              <button type="submit" disabled={inViaggio} className={pulsantePrincipale}>
                Continua
              </button>
              {testo && <Riquadro id="errore-invito" testo={testo} />}
            </invito.Form>
          ) : (
            <button
              type="button"
              onClick={() => {
                setCodiceVisibile(true);
                setErroreQui(null);
              }}
              className={`${pulsanteTesto} text-left`}
            >
              Primo accesso o dispositivo nuovo? Scrivi il codice d'invito
            </button>
          )}
          <p className="text-secondario text-testo-secondario">Passkey persa? Chiedi un invito nuovo a chi gestisce Connetto.</p>
        </>
      )}
    </main>
  );
}
