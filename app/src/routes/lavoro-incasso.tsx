import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { data, Form, Link, redirect, type ShouldRevalidateFunctionArgs, useActionData, useLoaderData, useNavigation, useSearchParams } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { filaDelFoglio, Importo, Numero, principaleNelFoglio, PulsanteConPerche, Riquadro, secondarioNelFoglio, useFuocoSullErrore } from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { Icona } from "../icone.tsx";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { maiuscola, nomeDeiMesi } from "../lavoro/correzione.ts";
import { euro, importoScritto, leggiImporto } from "../lavoro/importi.ts";
import {
  cosaImpedisce,
  entroQuando,
  giaPagato,
  inAnticipo,
  inParole,
  manca,
  numeroDellaRicevuta,
  quandoRegistrato,
  quantoManca,
  restaDaPagare,
  ugualeDiOggi,
} from "../lavoro/incasso.ts";
import { paginaDellIncasso, registraLIncasso, type PaginaDellIncasso, type Registrato } from "../lavoro/incasso.server.ts";
import { vuoleLaMarca } from "../lavoro/ricevuta.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import { Controllo, inviaUnaVolta, useControllo } from "../lavoro/una-volta-sola.tsx";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/lavoro-incasso";

// «Registra l'incasso» e «Incasso registrato» (pezzo 5, sessione 5b; DESIGN.md, «Incasso al banco» e «Testi e forme
// dell'agente nella sessione 5b»). Un indirizzo solo: «?casa=» è la casa in affitto, «&modulo=» il numero del modulo, che
// nasce quando la pagina si apre. Finché quel numero non è registrato c'è il modulo; dopo, la conferma: ricaricare, tornare
// indietro o inviare due volte porta sempre allo stesso incasso, che è anche la pagina della sua ricevuta. Le regole sono in
// incasso.ts e incasso.server.ts. Dalla 5c, accanto al modulo c'è il foglio come verrà e, dopo, quello salvato, con i passi
// da fare sul foglio (DESIGN.md, «Testi e forme dell'agente nella sessione 5c»).

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: `${caricato.registrato ? "Incasso registrato" : "Registra l'incasso"} · Connetto` }];
}

const indirizzoDi = (personaId: string, casaId: string, modulo: string) =>
  `/lavoro/persone/${encodeURIComponent(personaId)}/incasso?${new URLSearchParams({ casa: casaId, modulo }).toString()}`;

function daIndirizzo(request: Request, personaId: string) {
  const q = new URL(request.url).searchParams;
  return { personaId, casaId: q.get("casa") ?? "", modulo: q.get("modulo") ?? "" };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso } = await lavoro(request);
  const di = daIndirizzo(request, params.persona);
  if (di.modulo === "") throw redirect(indirizzoDi(di.personaId, di.casaId, crypto.randomUUID()), { headers: NIENTE_CACHE });
  const oggi = oggiARoma();
  const pagina = await paginaDellIncasso(accesso.db, chi, di, oggi);
  if (!pagina) nonTrovata();
  return data({ ...pagina, personaId: di.personaId, operatore: { nome: chi.nome, cognome: chi.cognome }, oggi }, { headers: NIENTE_CACHE });
}

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const di = daIndirizzo(request, params.persona);
  const modulo = await request.formData();
  const importo = modulo.get("importo");
  const campi = {
    mesi: modulo.getAll("mesi").filter((m) => typeof m === "string"),
    importo: typeof importo === "string" ? importo : "",
  };
  const esito = await registraLIncasso(accesso.db, chi, di, campi);
  switch (esito.esito) {
    case "registrato":
      return redirect(indirizzoDi(di.personaId, di.casaId, di.modulo));
    case "non-trovata":
      return nonTrovata();
    case "gia-pagato": {
      const oggi = oggiARoma();
      return data(
        {
          esito: "gia-pagato" as const,
          mesi: esito.mesi.map((m) => ({ testo: giaPagato(m, oggi), a: indirizzoDi(m.personaId ?? di.personaId, di.casaId, m.modulo), numero: numeroDellaRicevuta(m) })),
        },
        { status: 409 },
      );
    }
    case "senza-ricevuta":
      // Nel registro il tipo dell'errore e il suo codice: mai i dati della ricevuta.
      console.error(rigaDellErrore(esito.errore, request));
      return data({ esito: "senza-ricevuta" as const, campi }, { status: 503 });
    case "impedito":
      return data({ esito: "impedito" as const, campi }, { status: 400 });
    default:
      return data({ esito: esito.esito }, { status: 409 });
  }
}

export const clientAction = ({ serverAction }: Route.ClientActionArgs) => inviaUnaVolta(serverAction);

// Dopo un rifiuto i mesi si rileggono sempre; quando non si sa come è andata, li rilegge il controllo, appena c'è la rete.
export function shouldRevalidate({ actionResult, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const esito = (actionResult as { esito?: string } | undefined)?.esito;
  return esito === undefined ? defaultShouldRevalidate : esito !== "incerto";
}

export default function Incasso() {
  const pagina = useLoaderData<typeof loader>();
  const { personaId, oggi } = pagina;
  const persona = `/lavoro/persone/${personaId}`;
  return (
    <Telaio operatore={pagina.operatore} scheda="persone">
      {pagina.registrato ? (
        <IncassoRegistrato incasso={pagina.registrato} persona={persona} oggi={oggi} />
      ) : (
        <DaRegistrare pagina={pagina.daPagare} persona={persona} oggi={oggi} />
      )}
    </Telaio>
  );
}

// Vero da quando la pagina ha JavaScript: prima, il server non sa che cosa Sara spunta o scrive.
const maiCambia = () => () => undefined;
const useConJavaScript = () => useSyncExternalStore(maiCambia, () => true, () => false);

const carta = "flex w-full max-w-2xl min-w-0 flex-col gap-6 rounded-carta bg-carta p-6 shadow-carta";
// La carta e, dove c'è posto, il foglio accanto, mai più stretto di 280 px: si stringe la carta. Sul telefono un A4 intero
// non si leggerebbe: lì resta la carta sola.
const conIlFoglio = "flex flex-col gap-6 due-colonne:flex-row due-colonne:items-start";
const comeCollegamento = "flex items-center justify-center";

function DaRegistrare({ pagina, persona, oggi }: { pagina: PaginaDellIncasso; persona: string; oggi: string }) {
  const risposta = useActionData<typeof action>();
  const [controllo, daCapo] = useControllo(risposta);
  const { mesi, inAgenzia } = pagina;
  const avviso = useFuocoSullErrore<HTMLDivElement>(risposta);
  const [foglio, setFoglio] = useState<string | null>();
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-titolo wrap-anywhere">Registra l&apos;incasso</h1>
        <p className="text-base text-testo-secondario wrap-anywhere">
          {pagina.chi} · {indirizzoBreve(pagina)}
        </p>
      </div>
      <div className={conIlFoglio}>
        {/* Gli avvisi stanno fuori dal modulo, che può rinascere o sparire: chi li legge non perde il fuoco. */}
        <div ref={avviso} className={carta}>
          {risposta?.esito === "gia-pagato" && (
            <div role="alert" tabIndex={-1} data-fuoco-errore="" className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 outline-offset-2">
              {risposta.mesi.map((m) => (
                <div key={m.testo} className="flex flex-col">
                  <p className="text-base text-ambra wrap-anywhere">{m.testo}</p>
                  <Link to={m.a} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
                    Apri la ricevuta<span className="sr-only"> {m.numero}</span>
                  </Link>
                </div>
              ))}
            </div>
          )}
          {risposta?.esito === "cambiato" && (
            <Riquadro id="cambiato" testo="Intanto quanto manca è cambiato, e l'incasso non è registrato. Qui sotto ci sono le cifre di adesso: ricontrolla prima di registrare." />
          )}
          {risposta?.esito === "senza-ricevuta" && (
            <Riquadro
              id="senza-ricevuta"
              testo="L'incasso non è registrato: la ricevuta non si è preparata. Riprova; se non riesce ancora, usa il blocchetto delle ricevute di carta."
            />
          )}
          {!inAgenzia ? (
            <Niente
              persona={persona}
              titolo="Qui non si incassa in agenzia"
              testo="Si incassa dove l'incarico, firmato da tutti, dice che si paga in agenzia. Il modo si legge nella scheda della casa."
            />
          ) : mesi.length === 0 ? (
            <Niente persona={persona} titolo="Niente da pagare" testo="I mesi di questo affitto sono tutti pagati." />
          ) : (
            // Quando i mesi o le cifre cambiano, il modulo riparte da quelli nuovi.
            <Modulo
              key={mesi.map((m) => `${m.mese}/${String(manca(m))}`).join()}
              pagina={pagina}
              persona={persona}
              oggi={oggi}
              campi={risposta && "campi" in risposta ? risposta.campi : null}
              controllo={controllo}
              daCapo={daCapo}
              ridisegna={setFoglio}
            />
          )}
        </div>
        {inAgenzia && mesi.length > 0 && (
          <IlFoglio
            a={foglio}
            didascalia="La ricevuta, come verrà stampata"
            testo="Anteprima della ricevuta, con i mesi e l'importo scritti qui accanto"
          />
        )}
      </div>
    </>
  );
}

// Dopo quanto tempo senza scrivere si ridisegna il foglio.
const PRIMA_DI_RIDISEGNARE = 300;

// Il foglio in piccolo, accanto alla carta: «undefined» prima di disegnarlo, «null» quando così non si registra. Lo schermo
// stretto non lo scarica («lazy» su ciò che è nascosto). Allo screen reader dice solo che cos'è: le stesse cose sono scritte
// nella pagina.
function IlFoglio({ a, didascalia, testo }: { a: string | null | undefined; didascalia: string; testo: string }) {
  const [fallito, setFallito] = useState<string | null>(null);
  const guasto = fallito !== null && fallito === a;
  return (
    <figure className="sticky top-6 hidden min-w-70 max-w-[23.25rem] flex-1 flex-col gap-2 due-colonne:flex">
      <figcaption className="text-secondario text-testo-secondario">{didascalia}</figcaption>
      <div className="grid aspect-[210/297] w-full place-items-center overflow-hidden rounded-miniatura border border-linea bg-tenue">
        {a && !guasto ? (
          <img
            src={a}
            alt={testo}
            width={744}
            height={1052}
            loading="lazy"
            decoding="async"
            onError={() => {
              setFallito(a);
            }}
            className="size-full"
          />
        ) : (
          a !== undefined && (
            <p className="max-w-56 text-center text-secondario text-testo-secondario">
              {guasto ? "Il foglio in piccolo non si è caricato. Il resto funziona lo stesso." : "La ricevuta si vede qui quando mesi e importo sono a posto."}
            </p>
          )
        )}
      </div>
    </figure>
  );
}

function Niente({ persona, titolo, testo }: { persona: string; titolo: string; testo: string }) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-sezione">{titolo}</h2>
        <p className="text-base">{testo}</p>
      </div>
      <Link to={persona} className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none laterale:self-start`}>
        Torna alla persona
      </Link>
    </>
  );
}

function Modulo({
  pagina: { chi, mesi, parziali, dellaSocieta, contantiOggi, incassiDiOggi },
  persona,
  oggi,
  campi,
  controllo,
  daCapo,
  ridisegna,
}: {
  pagina: PaginaDellIncasso;
  persona: string;
  oggi: string;
  campi: { mesi: string[]; importo: string } | null;
  controllo: "controllo" | "non-registrato" | null;
  daCapo: () => void;
  ridisegna: (indirizzo: string | null) => void;
}) {
  const [indirizzo] = useSearchParams();
  const valoreDi = (m: (typeof mesi)[number]) => `${m.mese}/${String(manca(m))}`;
  const [spuntati, setSpuntati] = useState(() => campi?.mesi ?? mesi.filter((m) => !inAnticipo(m, oggi)).map(valoreDi));
  const scelti = mesi.filter((m) => spuntati.includes(valoreDi(m)));
  const [scritto, setScritto] = useState(() => campi?.importo ?? importoScritto(quantoManca(scelti) || null));
  const letto = leggiImporto(scritto);
  const importo = "centesimi" in letto ? letto.centesimi : null;
  const impedimento = cosaImpedisce({ mesi: scelti, importo, parziali, contantiOggi });
  const resta = impedimento || importo === null ? null : restaDaPagare(importo, scelti);
  const richiesta = new URLSearchParams([["casa", indirizzo.get("casa") ?? ""], ...scelti.map((m) => ["mesi", valoreDi(m)]), ["importo", scritto]]);
  const foglio = impedimento ? null : `${persona}/incasso/anteprima?${richiesta.toString()}`;
  useEffect(() => {
    const sveglia = setTimeout(() => {
      ridisegna(foglio);
    }, PRIMA_DI_RIDISEGNARE);
    return () => {
      clearTimeout(sveglia);
    };
  }, [foglio, ridisegna]);
  const uguale = impedimento ? null : ugualeDiOggi(importo, incassiDiOggi);
  // Senza JavaScript il pulsante non si spegne, perché non potrebbe riaccendersi: decide il server, e il motivo torna scritto.
  const conJavaScript = useConJavaScript();
  const motivo = impedimento && (conJavaScript || campi) ? inParole(impedimento, chi) : null;

  // Il secondo tocco non conta, nemmeno prima che il pulsante si spenga (PRODUCT.md §7.5).
  const inviato = useRef(false);
  const occupato = useNavigation().state !== "idle";
  useEffect(() => {
    if (!occupato) inviato.current = false;
  }, [occupato]);

  const nonRegistrato = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (controllo === "non-registrato") nonRegistrato.current?.querySelector<HTMLElement>("[data-fuoco-errore]")?.focus();
  }, [controllo]);

  return (
    <Form
      method="post"
      aria-label="Incasso"
      className="flex flex-col gap-6"
      onSubmit={(evento) => {
        if (inviato.current) {
          evento.preventDefault();
          return;
        }
        inviato.current = true;
        daCapo();
      }}
    >
      <fieldset disabled={controllo === "controllo"} className="flex min-w-0 flex-col">
        <legend className="pb-1 text-sezione">Che cosa paga</legend>
        {mesi.map((m) => {
          const valore = valoreDi(m);
          return (
            <label key={m.mese} className="flex min-h-14 items-center gap-3 border-b border-linea-leggera py-3 last:border-b-0">
              <input
                type="checkbox"
                name="mesi"
                value={valore}
                checked={spuntati.includes(valore)}
                onChange={(evento) => {
                  // La somma segue i mesi spuntati; chi riceve di meno la cambia dopo.
                  const nuovi = evento.target.checked ? [...spuntati, valore] : spuntati.filter((s) => s !== valore);
                  setSpuntati(nuovi);
                  setScritto(importoScritto(quantoManca(mesi.filter((x) => nuovi.includes(valoreDi(x)))) || null));
                }}
                className="size-6 shrink-0 accent-rame"
              />
              <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
                <span className="flex min-w-0 flex-col">
                  <span className="text-base font-forte">{nomeDeiMesi([m.mese])}</span>
                  <span className="text-secondario text-testo-secondario">{entroQuando(m, oggi)}</span>
                </span>
                <span className="text-base font-forte tabular-nums whitespace-nowrap">
                  {m.pagato > 0 && <span className="font-testo text-testo-secondario">mancano </span>}
                  {euro(manca(m))}
                </span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <fieldset disabled={controllo === "controllo"} className="flex min-w-0 flex-col gap-2">
        <label htmlFor="importo" className="text-sezione">
          Quanto ricevi in contanti
        </label>
        <div className="flex items-center gap-3">
          <input
            id="importo"
            name="importo"
            inputMode="decimal"
            autoComplete="off"
            value={scritto}
            onChange={(evento) => {
              setScritto(evento.target.value);
            }}
            aria-invalid={campi !== null && impedimento !== null ? true : undefined}
            aria-describedby={motivo ? "perche-spento" : [resta && "resta", uguale && "uguale"].filter(Boolean).join(" ") || undefined}
            className="min-h-16 w-full min-w-0 max-w-xs rounded-interno border border-contorno bg-carta px-4 py-2 text-titolo text-testo tabular-nums aria-invalid:border-ambra"
          />
          <span aria-hidden="true" className="text-titolo text-testo-secondario">
            €
          </span>
        </div>
        <p id="resta" role="status" className="text-base empty:hidden">
          {resta}
        </p>
        <p id="uguale" role="status" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere empty:hidden">
          {uguale}
        </p>
      </fieldset>

      {controllo === "controllo" ? (
        <Controllo cosa="l'incasso è registrato" />
      ) : (
        <div ref={nonRegistrato} className="flex flex-col gap-3">
          {controllo === "non-registrato" && <Riquadro id="non-registrato" testo="Non è registrato: riprova. La rete si è interrotta prima che arrivasse." />}
          {dellaSocieta && (
            <p className="rounded-interno bg-tenue px-4 py-3 text-base">Se chi paga vuole la fattura, la fa la società: avvisala subito.</p>
          )}
          {!conJavaScript && motivo && <Riquadro id="perche-spento" testo={motivo} />}
          <div className={filaDelFoglio}>
            <PulsanteConPerche
              id="perche-spento"
              testo={controllo === "non-registrato" ? "Riprova" : "Registra e prepara la ricevuta"}
              perche={conJavaScript ? motivo : null}
              occupato={occupato}
            />
            {/* Nella sua colonna, larga quanto quella del pulsante con il perché. */}
            <div className="flex flex-col laterale:flex-1">
              <Link to={persona} className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none`}>
                Annulla
              </Link>
            </div>
          </div>
        </div>
      )}
    </Form>
  );
}

function IncassoRegistrato({ incasso, persona, oggi }: { incasso: Registrato; persona: string; oggi: string }) {
  // Il fuoco va sul titolo della pagina nuova, e lo screen reader legge esito e numero (DESIGN.md, «Annunci e fuoco»).
  const titolo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titolo.current?.focus();
  }, []);
  const file = `/lavoro/ricevute/${incasso.ricevutaId}`;
  const numero = numeroDellaRicevuta(incasso);
  return (
    <div className={conIlFoglio}>
      <section aria-labelledby="registrato" className={carta}>
        <div className="flex flex-col gap-3">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-verde-fondo text-verde">
            <Icona nome="spunta" spessa className="size-6" />
          </span>
          <h1 ref={titolo} id="registrato" tabIndex={-1} className="text-titolo outline-offset-4 wrap-anywhere">
            Incasso registrato · ricevuta {numero}
          </h1>
          <p className="text-base text-testo-secondario wrap-anywhere">
            {incasso.chi} · {indirizzoBreve(incasso)}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Importo testo={euro(incasso.importo)}>
            <span className="text-base text-testo-secondario">in contanti</span>
          </Importo>
          <ul className="flex flex-col">
            {incasso.parti.map((p) => (
              <li key={p.mese} className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-linea-leggera py-3">
                <span className="flex min-w-0 items-center gap-2 text-base">
                  <Icona nome={p.manca > 0 ? "orologio" : "spunta"} spessa className={`size-4 ${p.manca > 0 ? "text-ambra" : "text-verde"}`} />
                  <span>
                    <span className="font-forte">{nomeDeiMesi([p.mese])}</span>
                    {p.manca > 0 ? <span className="text-ambra">
                        {" "}
                        · mancano <span className="whitespace-nowrap">{euro(p.manca)}</span>
                      </span> : <span className="text-verde"> · pagato</span>}
                  </span>
                </span>
                {(incasso.parti.length > 1 || p.manca > 0) && <span className="text-base tabular-nums">{euro(p.importo)}</span>}
              </li>
            ))}
          </ul>
          <p className="border-t border-linea-leggera pt-3 text-secondario text-testo-secondario wrap-anywhere">
            {maiuscola(`registrato da ${incasso.da} ${quandoRegistrato(incasso.il, oggi)}.`)}
          </p>
          <a href={`${file}/ricevuta.pdf`} target="_blank" rel="noopener" className="flex min-h-11 items-center self-start text-secondario font-forte text-rame underline underline-offset-4">
            Apri la copia in PDF per i clienti
          </a>
        </div>
        <div className="flex flex-col gap-4 border-t border-linea pt-6">
          <h2 className="text-sezione">Adesso, sul foglio</h2>
          <ol className="flex flex-col gap-4">
            <Passo n={1} conPulsante>
              <a href={`${file}/foglio.pdf`} target="_blank" rel="noopener" className={`${principaleNelFoglio} ${comeCollegamento} laterale:flex-none`}>
                Stampa la ricevuta
              </a>
              <span className="text-secondario text-testo-secondario">Il foglio si apre in un&apos;altra scheda: da lì premi Stampa.</span>
            </Passo>
            <Passo n={2}>Firma per ƎE, in fondo al foglio.</Passo>
            {vuoleLaMarca(incasso.importo) && <Passo n={3}>Applica una marca da bollo da 2,00&nbsp;€.</Passo>}
            <Passo n={vuoleLaMarca(incasso.importo) ? 4 : 3}>Consegna il foglio a {incasso.chi}.</Passo>
          </ol>
        </div>
        <div className={filaDelFoglio}>
          <Link to="/lavoro/coda" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Torna alla coda
          </Link>
          <Link to={persona} className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Torna alla persona
          </Link>
        </div>
      </section>
      <IlFoglio
        a={`${file}/anteprima.png`}
        didascalia={`Ricevuta ${numero}, da firmare`}
        testo={`Il foglio della ricevuta ${numero}`}
      />
    </div>
  );
}

// Un passo sul foglio, con il suo numero.
function Passo({ n, conPulsante, children }: { n: number; conPulsante?: boolean; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <div className={conPulsante ? "pt-2" : undefined}>
        <Numero n={n} fatta={false} />
      </div>
      <div className={`flex min-w-0 flex-1 flex-col gap-2 text-base wrap-anywhere ${conPulsante ? "" : "pt-1"}`}>{children}</div>
    </li>
  );
}
