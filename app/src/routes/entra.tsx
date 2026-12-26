import { data, Form, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { chiediCodice, entra, type EsitoChiedi, type EsitoEntra } from "../accesso/entrata.server.ts";
import { leggiRecapito, mostraRecapito } from "../accesso/recapiti.ts";
import { GIORNI_DELLA_SESSIONE } from "../accesso/auth.server.ts";
import { cancellaCookie, ERA_DENTRO, leggiCookie, PASSO, PRIMO_ACCESSO, scriviCookie } from "../accesso/cookie.server.ts";
import { primoAccesso, type PrimoAccesso } from "../accesso/primo-accesso.server.ts";
import { clienteEntrato, percorsoSicuro, stessaOrigine, tornaA } from "../accesso/sessione.server.ts";
import { alle, ilGiornoEMese } from "../accesso/testi.server.ts";
import { campoDiTesto, pulsantePrincipale, pulsanteTesto, Riquadro } from "../componenti.tsx";
import { accesso } from "../servizi.server.ts";
import type { Route } from "./+types/entra";

// La pagina d'accesso dei clienti (DESIGN.md, «Accesso, tessera e situazioni comuni»; testi in «Testi
// dell'interfaccia», «Codice sbagliato», messaggi dei limiti 1–7). Le immagini della stanza e della tessera restano
// solo nei prototipi fino al parere sulle licenze: qui la pagina ha solo i colori e il carattere del tema.
export function meta() {
  return [{ title: "Entra in Connetto" }];
}

const MINUTI_DEL_PASSO = 10;

// Nome, recapito coperto o scritto: mai nella cache del browser.
export const headers = () => ({ "Cache-Control": "no-store" });

// Il passo del codice: l'indirizzo scritto e, se gli SMS del giorno erano finiti, il segno per dirlo (messaggio 7).
// «recapito» vuoto: si arriva dal collegamento «manca un passo» (sessione 4b), e il recapito, coperto in «verso», resta
// sul server: non sta nella pagina, nei suoi moduli né nei cookie.
type Passo = { recapito: string | null; tipo: "email" | "cellulare"; verso: string; smsFiniti: boolean };

function passoDi(scritto: string, smsFiniti: boolean): Passo | null {
  const letto = leggiRecapito(scritto);
  if (!letto) return null;
  return {
    recapito: letto.tipo === "email" ? letto.email : letto.cellulare,
    tipo: letto.tipo,
    verso: mostraRecapito(letto),
    smsFiniti: smsFiniti && letto.tipo === "cellulare",
  };
}

const passoDelPrimo = (primo: PrimoAccesso, smsFiniti: boolean): Passo => ({
  recapito: null,
  tipo: primo.tipo,
  verso: primo.verso,
  smsFiniti: smsFiniti && primo.tipo === "cellulare",
});

function leggiPasso(richiesta: Request, primo: PrimoAccesso | null): Passo | null {
  let salvato: unknown;
  try {
    salvato = JSON.parse(leggiCookie(richiesta, PASSO) ?? "");
  } catch {
    return null;
  }
  if (typeof salvato !== "object" || salvato === null) return null;
  const { recapito, smsFiniti } = salvato as { recapito?: unknown; smsFiniti?: unknown };
  if (typeof recapito === "string") return passoDi(recapito, smsFiniti === true);
  return primo ? passoDelPrimo(primo, smsFiniti === true) : null;
}

const USCITE = new Map([
  ["1", "Connetto si è chiuso su questo dispositivo. Per rientrare serve un codice."],
  ["tutti", "Connetto si è chiuso su tutti i tuoi dispositivi. Per rientrare serve un codice."],
]);

const scriviPasso = (richiesta: Request, passo: Passo | null) =>
  scriviCookie(
    richiesta,
    PASSO,
    JSON.stringify({ recapito: passo ? passo.recapito : "", smsFiniti: passo?.smsFiniti ?? false }),
    MINUTI_DEL_PASSO * 60,
  );

export async function loader({ request }: Route.LoaderArgs) {
  const q = new URL(request.url).searchParams;
  const torna = percorsoSicuro(q.get("torna"));
  if (await clienteEntrato(request)) throw tornaA(torna);
  // Dal collegamento «manca un passo»: il nome e il recapito coperto, se vale ancora. Se no la pagina è quella di sempre,
  // senza dire perché, e il cookie sparisce. Una richiesta al database, solo per chi ha quel cookie.
  const collegamento = leggiCookie(request, PRIMO_ACCESSO);
  const primo = collegamento === null ? null : await primoAccesso(accesso().db, collegamento);
  const entratoIl = primo ? null : leggiCookie(request, ERA_DENTRO);
  const scaduta = entratoIl !== null && Date.now() - Number(entratoIl) >= GIORNI_DELLA_SESSIONE * 24 * 60 * 60 * 1000;
  // Appena dopo «Esci» o «Esci da tutti i dispositivi» (routes/profilo.tsx): la frase in cima, al posto di quella dei 30
  // giorni. La prima vale anche per un dispositivo chiuso da altrove prima dei 30 giorni.
  const uscita = q.get("uscita") ?? (entratoIl === null ? "" : "1");
  const pagina = {
    torna,
    passo: leggiPasso(request, primo),
    primo: primo && { nome: primo.nome, tipo: primo.tipo, verso: primo.verso },
    scaduta,
    uscita: scaduta || primo ? null : (USCITE.get(uscita) ?? null),
  };
  return data(pagina, collegamento !== null && !primo ? { headers: { "set-cookie": cancellaCookie(request, PRIMO_ACCESSO) } } : undefined);
}

// Quello che la pagina mostra sotto il pulsante: le ore già scritte come le legge la persona («10:57»).
type ConOra<T> = T extends { alle: Date } ? Omit<T, "alle"> & { alle: string } : T;
type Errore =
  | ConOra<Exclude<EsitoEntra, { esito: "entrato" } | { esito: "fermato" }>>
  | { esito: "fermato"; il: string }
  | ConOra<Exclude<EsitoChiedi, { esito: "inviato" } | { esito: "non-valido" }>>
  | { esito: "recapito-non-valido"; scritto: string };

const perLaPagina = <T extends { esito: string }>(esito: T) =>
  ("alle" in esito && esito.alle instanceof Date ? { ...esito, alle: alle(esito.alle) } : esito) as ConOra<T>;

export async function action({ request }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const modulo = await request.formData();
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  const torna = percorsoSicuro(new URL(request.url).searchParams.get("torna"));
  const qui = `/entra?torna=${encodeURIComponent(torna)}`;
  const lasciaIlCollegamento = () => {
    const intestazioni = new Headers();
    for (const nome of [PASSO, PRIMO_ACCESSO]) intestazioni.append("set-cookie", cancellaCookie(request, nome));
    return redirect(qui, { headers: intestazioni });
  };
  const intento = campo("intento");
  if (intento === "cambia") return lasciaIlCollegamento();

  // I moduli del collegamento «manca un passo» non portano il recapito: si rilegge dal collegamento, che intanto può
  // essere scaduto o già usato. Allora si torna all'accesso normale.
  const primo = modulo.has("recapito") ? null : await primoAccesso(accesso().db, leggiCookie(request, PRIMO_ACCESSO));
  if (!modulo.has("recapito") && !primo) return lasciaIlCollegamento();
  const recapito = primo?.recapito ?? campo("recapito");
  const passoDopo = (smsFiniti: boolean) => (primo ? passoDelPrimo(primo, smsFiniti) : passoDi(recapito, smsFiniti));

  switch (intento) {
    case "chiedi": {
      const esito = await chiediCodice(accesso(), request, recapito);
      switch (esito.esito) {
        case "non-valido":
          return data<{ errore: Errore }>({ errore: { esito: "recapito-non-valido", scritto: primo ? "" : recapito } }, { status: 400 });
        case "inviato":
          return redirect(qui, { headers: { "set-cookie": scriviPasso(request, passoDopo(esito.smsFiniti)) } });
        // Troppi codici chiesti: il passo del codice resta, per scrivere l'ultimo arrivato.
        case "troppi-codici":
        case "troppi-oggi": {
          const passo = passoDopo(false);
          return data({ errore: perLaPagina(esito), passo }, { status: 429, headers: { "set-cookie": scriviPasso(request, passo) } });
        }
        default:
          return data<{ errore: Errore }>({ errore: perLaPagina(esito) }, { status: esito.esito === "non-partito" ? 503 : 429 });
      }
    }
    case "entra": {
      const esito = await entra(accesso(), request, recapito, campo("codice"));
      // Accesso fermato da ƎE: il passo del codice finisce qui, e la pagina lo dice con il giorno (messaggio 8).
      if (esito.esito === "fermato") {
        return data<{ errore: Errore }>(
          { errore: { esito: "fermato", il: ilGiornoEMese(esito.il) } },
          { status: 403, headers: { "set-cookie": cancellaCookie(request, PASSO) } },
        );
      }
      if (esito.esito !== "entrato") return data<{ errore: Errore }>({ errore: perLaPagina(esito) }, { status: 400 });
      const intestazioni = esito.intestazioni;
      for (const nome of [PASSO, PRIMO_ACCESSO]) intestazioni.append("set-cookie", cancellaCookie(request, nome));
      intestazioni.append("set-cookie", scriviCookie(request, ERA_DENTRO, String(Date.now()), 365 * 24 * 60 * 60));
      return tornaA(torna, { headers: intestazioni });
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

const NON_CORRISPONDE =
  "Il codice non corrisponde. Controlla l'ultimo messaggio arrivato: ogni nuovo codice sostituisce quello prima.";
const FERMO =
  "Per sicurezza l'entrata con il codice è ferma, dopo 10 codici sbagliati di fila. La riapre ƎE: chiama o passa in agenzia.";
const SMS_FINITI = "Oggi i codici via SMS sono finiti per tutti. Se in agenzia hai lasciato anche un'email, il codice arriva lì.";

function testoDellErrore(errore: Errore): string {
  switch (errore.esito) {
    case "recapito-non-valido":
      return "Scrivi l'email o il numero di cellulare che hai lasciato in agenzia, per esempio nome@esempio.it o 333 555 1234.";
    case "sbagliato":
      if (errore.poi === "pausa") return `${NON_CORRISPONDE} Ti resta 1 tentativo, poi una pausa di 15 minuti.`;
      if (errore.poi === "fermo") return `${NON_CORRISPONDE} Ti resta 1 tentativo, poi l'entrata con il codice si ferma.`;
      if (errore.restano === null) return NON_CORRISPONDE;
      return errore.restano === 1
        ? `${NON_CORRISPONDE} Ti resta 1 tentativo con questo codice.`
        : `${NON_CORRISPONDE} Ti restano ${String(errore.restano)} tentativi con questo codice.`;
    case "esaurito":
      return "Questo codice non vale più dopo 3 tentativi.";
    case "scaduto":
      return "Questo codice è scaduto: vale 10 minuti.";
    case "non-valido":
      return "Il codice ha 6 cifre: controlla di averle scritte tutte.";
    case "pausa":
      return `Troppi codici sbagliati di fila. Per sicurezza puoi riprovare alle ${errore.alle}.`;
    case "fermo":
      return FERMO;
    case "fermato":
      return `L'ha fermato ƎE ${errore.il}. Per riaprirlo chiama ƎE o passa in agenzia.`;
    case "troppi-codici":
      return `Hai già chiesto 3 codici. Puoi chiederne un altro alle ${errore.alle}. Intanto guarda l'ultimo messaggio arrivato, anche fra la posta indesiderata.`;
    case "troppi-oggi":
      return "Oggi hai chiesto 10 codici: puoi chiederne un altro domani.";
    case "connessione":
      return `Troppi tentativi da questa connessione. Per sicurezza puoi riprovare alle ${errore.alle}.`;
    case "non-partito":
      return "Il codice non è partito. Riprova tra poco; se non va ancora, chiama ƎE.";
  }
}

export default function Entra() {
  const caricato = useLoaderData<typeof loader>();
  const risposta = useActionData<typeof action>();
  const errore: Errore | undefined = risposta?.errore;
  const passo: Passo | null = (risposta && "passo" in risposta ? (risposta.passo as Passo | null) : null) ?? caricato.passo;
  const { scaduta, uscita, primo } = caricato;
  const navigazione = useNavigation();
  const inViaggio = navigazione.state !== "idle";
  // Codice scaduto o esaurito: al posto di «Entra» c'è «Chiedi un codice nuovo».
  const codiceMorto = errore?.esito === "esaurito" || errore?.esito === "scaduto" ? errore : null;
  // Pausa: «Entra» spento fino all'ora scritta. Entrata ferma: niente campo né «Entra», la riapre ƎE.
  const pausa = errore?.esito === "pausa" ? errore : null;
  const fermo = errore?.esito === "fermo";

  // Accesso fermato da ƎE, dopo il codice giusto: una pagina a sé, senza il motivo (DESIGN.md, messaggio 8).
  if (errore?.esito === "fermato") {
    return (
      <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
        <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
        <h1 className="text-titolo">Il tuo accesso è fermo</h1>
        <p className="text-base">{testoDellErrore(errore)}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">Connetto</p>
      <h1 className="text-titolo wrap-anywhere">{primo ? `Ciao ${primo.nome}, manca un passo` : "La tua casa, a portata di mano"}</h1>

      {!passo && primo ? (
        <>
          <p className="text-base">
            Il codice parte verso <strong className="font-forte break-all">{primo.verso}</strong>: {primo.tipo === "email" ? "l'email" : "il numero"} che
            hai lasciato in agenzia. Lo scrivi qui e sei dentro, senza password.
          </p>
          <Form method="post" className="flex flex-col gap-4">
            <input type="hidden" name="intento" value="chiedi" />
            <button type="submit" disabled={inViaggio} className={pulsantePrincipale}>
              Chiedi il codice
            </button>
            {errore && <Riquadro id="errore-recapito" testo={testoDellErrore(errore)} />}
          </Form>
          <Form method="post">
            <input type="hidden" name="intento" value="cambia" />
            <button type="submit" className={pulsanteTesto}>
              Cambia email o cellulare
            </button>
          </Form>
        </>
      ) : !passo ? (
        <>
          {scaduta && (
            <p className="rounded-interno bg-tenue px-4 py-3 text-secondario text-testo-secondario">
              Per sicurezza ogni 30 giorni serve un codice nuovo. Poi torni dove eri.
            </p>
          )}
          {/* Dopo «Esci», senza «Sei uscito», che ha un genere (DESIGN.md, «Accesso», 19/12/2026). */}
          {uscita && (
            <p className="rounded-interno bg-tenue px-4 py-3 text-secondario text-testo-secondario">
              {uscita}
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
            {errore && <Riquadro id="errore-recapito" testo={testoDellErrore(errore)} />}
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
          {passo.smsFiniti ? (
            <Riquadro id="sms-finiti" testo={SMS_FINITI} annuncio="status" />
          ) : (
            <p className="text-base">
              Il codice di 6 cifre parte verso <strong className="font-forte break-all">{passo.verso}</strong>
              {passo.recapito !== null && ` se è ${passo.tipo === "email" ? "l'email" : "il numero"} che hai lasciato in agenzia`}. Di solito arriva entro un
              minuto.
            </p>
          )}
          <Form method="post" className="flex flex-col gap-4">
            {passo.recapito !== null && <input type="hidden" name="recapito" value={passo.recapito} />}
            {fermo && <Riquadro id="errore-codice" testo={FERMO} />}
            {!fermo && codiceMorto && (
              <>
                <input type="hidden" name="intento" value="chiedi" />
                <Riquadro id="errore-codice" testo={testoDellErrore(codiceMorto)} />
                <button type="submit" disabled={inViaggio} className={pulsantePrincipale}>
                  Chiedi un codice nuovo
                </button>
              </>
            )}
            {!fermo && !codiceMorto && (
              <>
                <input type="hidden" name="intento" value="entra" />
                <label className="flex flex-col gap-2">
                  <span className="text-base font-forte">Codice di 6 cifre</span>
                  {/* Dopo «Chiedi il codice» il fuoco va qui: il prossimo gesto è scriverlo (DESIGN.md, «Accesso»). */}
                  <input
                    name="codice"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={12}
                    required
                    autoFocus
                    aria-invalid={errore ? true : undefined}
                    aria-describedby={errore ? "errore-codice" : undefined}
                    className={`${campoDiTesto} tracking-[0.3em] tabular-nums`}
                  />
                </label>
                <button
                  type="submit"
                  disabled={inViaggio || Boolean(pausa)}
                  aria-describedby={pausa ? "fine-pausa" : undefined}
                  className={pulsantePrincipale}
                >
                  Entra
                </button>
                {pausa && (
                  <p id="fine-pausa" className="text-secondario text-testo-secondario">
                    Torna attivo da solo alle {pausa.alle}.
                  </p>
                )}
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
          {/* Entrata ferma: niente «Il codice non arriva?», chiedere un codice ripeterebbe solo la stessa frase. */}
          {!fermo && (
            <details className="text-secondario">
              <summary className="flex min-h-11 cursor-pointer items-center font-forte text-rame">Il codice non arriva?</summary>
              <ol className="mt-2 flex list-decimal flex-col gap-2 pl-5 text-testo-secondario">
                <li>
                  {passo.recapito === null
                    ? `Controlla ${passo.tipo === "email" ? "l'indirizzo" : "il numero"} qui sopra: se non è più il tuo, chiama ƎE.`
                    : `Controlla ${passo.tipo === "email" ? "l'indirizzo" : "il numero"} qui sopra: se non è quello lasciato in agenzia, cambialo.`}
                </li>
                <li>
                  <Form method="post" className="inline">
                    <input type="hidden" name="intento" value="chiedi" />
                    {passo.recapito !== null && <input type="hidden" name="recapito" value={passo.recapito} />}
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
          )}
        </>
      )}
    </main>
  );
}
