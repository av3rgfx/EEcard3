import { data, Form, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { chiediCodice, entra, type EsitoEntra } from "../accesso/entrata.server.ts";
import { leggiRecapito, mostraRecapito } from "../accesso/recapiti.ts";
import { cancellaCookie, ERA_DENTRO, leggiCookie, PASSO, scriviCookie } from "../accesso/cookie.server.ts";
import { clienteEntrato, percorsoSicuro, stessaOrigine } from "../accesso/sessione.server.ts";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/entra";

// La pagina d'accesso dei clienti (DESIGN.md, «Accesso, tessera e situazioni comuni»; testi in «Testi
// dell'interfaccia», «Codice sbagliato»). Le immagini della stanza e della tessera restano solo nei prototipi
// fino al parere sulle licenze: qui la pagina ha solo i colori e il carattere del tema.
export function meta() {
  return [{ title: "Entra in Connetto" }];
}

const MINUTI_DEL_PASSO = 10;

export async function loader({ request }: Route.LoaderArgs) {
  const torna = percorsoSicuro(new URL(request.url).searchParams.get("torna"));
  if (await clienteEntrato(request)) throw redirect(torna);
  const salvato = leggiRecapito(leggiCookie(request, PASSO) ?? "");
  const passo = salvato
    ? {
        recapito: salvato.tipo === "email" ? salvato.email : salvato.cellulare,
        tipo: salvato.tipo,
        verso: mostraRecapito(salvato),
      }
    : null;
  return { torna, passo, scaduta: leggiCookie(request, ERA_DENTRO) === "1" };
}

type Errore = Exclude<EsitoEntra, { esito: "entrato" }> | { esito: "recapito-non-valido"; scritto: string };

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const modulo = await request.formData();
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  const torna = percorsoSicuro(new URL(request.url).searchParams.get("torna"));
  const qui = `/entra?torna=${encodeURIComponent(torna)}`;

  switch (campo("intento")) {
    case "chiedi": {
      const esito = await chiediCodice(accesso(), request, campo("recapito"));
      if (esito.esito === "non-valido") {
        return data<Errore>({ esito: "recapito-non-valido", scritto: campo("recapito") }, { status: 400 });
      }
      const recapito = leggiRecapito(campo("recapito"));
      const valore = recapito?.tipo === "email" ? recapito.email : (recapito?.cellulare ?? "");
      return redirect(qui, { headers: { "set-cookie": scriviCookie(request, PASSO, valore, MINUTI_DEL_PASSO * 60) } });
    }
    case "entra": {
      const esito = await entra(accesso(), request, campo("recapito"), campo("codice"));
      if (esito.esito !== "entrato") return data<Errore>(esito, { status: 400 });
      const intestazioni = esito.intestazioni;
      intestazioni.append("set-cookie", cancellaCookie(request, PASSO));
      intestazioni.append("set-cookie", scriviCookie(request, ERA_DENTRO, "1", 365 * 24 * 60 * 60));
      return redirect(torna, { headers: intestazioni });
    }
    case "cambia":
      return redirect(qui, { headers: { "set-cookie": cancellaCookie(request, PASSO) } });
    default:
      throw new Response(null, { status: 400 });
  }
}

function testoDellErrore(errore: Errore): string {
  switch (errore.esito) {
    case "recapito-non-valido":
      return "Scrivi l'email o il numero di cellulare che hai lasciato in agenzia, per esempio nome@esempio.it o 333 555 1234.";
    case "sbagliato": {
      const base =
        "Il codice non corrisponde. Controlla l'ultimo messaggio arrivato: ogni nuovo codice sostituisce quello prima.";
      if (errore.restano === null) return base;
      return errore.restano === 1
        ? `${base} Ti resta 1 tentativo con questo codice.`
        : `${base} Ti restano ${String(errore.restano)} tentativi con questo codice.`;
    }
    case "esaurito":
      return "Questo codice non vale più dopo 3 tentativi.";
    case "scaduto":
      return "Questo codice è scaduto: vale 10 minuti.";
    case "non-valido":
      return "Il codice ha 6 cifre: controlla di averle scritte tutte.";
  }
}

const pulsantePrincipale =
  "min-h-11 w-full rounded-interno bg-principale px-5 py-3 text-base font-forte text-su-principale transition-transform duration-(--durata-pressione) active:scale-97 disabled:opacity-60 motion-reduce:active:scale-100";
const pulsanteTesto =
  "min-h-11 rounded-interno px-1 text-base font-forte text-rame underline underline-offset-4";
const campoDiTesto =
  "min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo aria-invalid:border-ambra";

function Riquadro({ id, testo }: { id: string; testo: string }) {
  return (
    <p id={id} role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra">
      {testo}
    </p>
  );
}

export default function Entra() {
  const { passo, scaduta } = useLoaderData<typeof loader>();
  const errore = useActionData<typeof action>();
  const navigazione = useNavigation();
  const inViaggio = navigazione.state !== "idle";
  // Codice scaduto o esaurito: al posto di «Entra» c'è «Chiedi un codice nuovo».
  const codiceMorto = errore?.esito === "esaurito" || errore?.esito === "scaduto" ? errore : null;

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <h1 className="text-titolo">La tua casa, a portata di mano</h1>

      {!passo ? (
        <>
          {scaduta && (
            <p className="rounded-interno bg-tenue px-4 py-3 text-secondario text-testo-secondario">
              Per sicurezza ogni 30 giorni serve un codice nuovo. Poi torni dove eri.
            </p>
          )}
          <Form method="post" className="flex flex-col gap-4">
            <input type="hidden" name="intento" value="chiedi" />
            <label className="flex flex-col gap-2">
              <span className="text-base font-forte">Email o numero di cellulare</span>
              <input
                name="recapito"
                type="text"
                inputMode="email"
                autoComplete="username webauthn"
                autoCapitalize="none"
                spellCheck={false}
                required
                defaultValue={errore?.esito === "recapito-non-valido" ? errore.scritto : ""}
                aria-invalid={errore?.esito === "recapito-non-valido" || undefined}
                aria-describedby={errore?.esito === "recapito-non-valido" ? "errore-recapito" : undefined}
                className={campoDiTesto}
              />
            </label>
            <button type="submit" disabled={inViaggio} className={pulsantePrincipale}>
              Chiedi il codice
            </button>
            {errore?.esito === "recapito-non-valido" && <Riquadro id="errore-recapito" testo={testoDellErrore(errore)} />}
          </Form>
          <p className="text-secondario text-testo-secondario">Ricevi un codice via email o SMS. Niente password da ricordare.</p>
          <details className="text-secondario">
            <summary className="flex min-h-11 cursor-pointer items-center font-forte text-rame">Hai bisogno di aiuto?</summary>
            <h2 className="mt-2 text-base font-forte">Aiuto per entrare</h2>
            <p className="mt-1 text-testo-secondario">
              Scrivi l'email o il numero di cellulare che hai lasciato in agenzia: lì arriva un codice di 6 cifre. Se non
              lo ricordi, chiama ƎE o passa in agenzia.
            </p>
          </details>
        </>
      ) : (
        <>
          <p className="text-base">
            Il codice di 6 cifre parte verso <strong className="font-forte break-all">{passo.verso}</strong> se è{" "}
            {passo.tipo === "email" ? "l'email" : "il numero"} che hai lasciato in agenzia. Di solito arriva entro un minuto.
          </p>
          <Form method="post" className="flex flex-col gap-4">
            <input type="hidden" name="recapito" value={passo.recapito} />
            {codiceMorto ? (
              <>
                <input type="hidden" name="intento" value="chiedi" />
                <Riquadro id="errore-codice" testo={testoDellErrore(codiceMorto)} />
                <button type="submit" disabled={inViaggio} className={pulsantePrincipale}>
                  Chiedi un codice nuovo
                </button>
              </>
            ) : (
              <>
                <input type="hidden" name="intento" value="entra" />
                <label className="flex flex-col gap-2">
                  <span className="text-base font-forte">Codice di 6 cifre</span>
                  <input
                    name="codice"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={12}
                    required
                    aria-invalid={errore ? true : undefined}
                    aria-describedby={errore ? "errore-codice" : undefined}
                    className={`${campoDiTesto} tracking-[0.3em] tabular-nums`}
                  />
                </label>
                <button type="submit" disabled={inViaggio} className={pulsantePrincipale}>
                  Entra
                </button>
                {errore && <Riquadro id="errore-codice" testo={testoDellErrore(errore)} />}
              </>
            )}
          </Form>
          <Form method="post">
            <input type="hidden" name="intento" value="cambia" />
            <button type="submit" className={pulsanteTesto}>
              Cambia email o cellulare
            </button>
          </Form>
          <details className="text-secondario">
            <summary className="flex min-h-11 cursor-pointer items-center font-forte text-rame">Il codice non arriva?</summary>
            <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 text-testo-secondario">
              <li>Controlla l'indirizzo qui sopra: se non è quello lasciato in agenzia, cambialo.</li>
              <li>
                <Form method="post" className="inline">
                  <input type="hidden" name="intento" value="chiedi" />
                  <input type="hidden" name="recapito" value={passo.recapito} />
                  <button type="submit" className={pulsanteTesto}>
                    Chiedi un codice nuovo
                  </button>
                </Form>
                {passo.tipo === "email" && " Guarda anche fra la posta indesiderata."}
              </li>
              <li>
                {passo.tipo === "email"
                  ? "Puoi riceverlo anche via SMS: cambia l'indirizzo e scrivi il numero di cellulare."
                  : "Puoi riceverlo anche via email: cambia il numero e scrivi l'email."}
              </li>
              <li>Se ancora non arriva, chiama ƎE o passa in agenzia.</li>
            </ol>
          </details>
        </>
      )}
    </main>
  );
}
