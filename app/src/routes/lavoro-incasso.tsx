import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { data, Form, Link, redirect, type ShouldRevalidateFunctionArgs, useActionData, useLoaderData, useNavigation, useSearchParams } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { campoDiTesto, filaDelFoglio, Importo, Numero, principaleNelFoglio, PulsanteConPerche, Riquadro, secondarioNelFoglio, useFuocoSullErrore } from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { ilGiorno } from "../guardiano/parole.ts";
import { Icona } from "../icone.tsx";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { maiuscola, nomeDeiMesi } from "../lavoro/correzione.ts";
import { euro, importoScritto, leggiImporto } from "../lavoro/importi.ts";
import {
  cartaDalModulo,
  cartaGiaRegistrata,
  cosaImpedisce,
  entroQuando,
  giaPagato,
  inAnticipo,
  inParole,
  leggiIlFoglio,
  manca,
  numeroDellaRicevuta,
  quandoRegistrato,
  quantoManca,
  paginaDellaRicevuta,
  restaDaPagare,
  ugualeDiOggi,
  type CampiDellaCarta,
  type Impedimento,
} from "../lavoro/incasso.ts";
import { paginaDellIncasso, registraLIncasso, type PaginaDellIncasso, type Registrato } from "../lavoro/incasso.server.ts";
import { ORIGINALE_DI_CARTA, vuoleLaMarca } from "../lavoro/ricevuta.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { Controllo, inviaUnaVolta, useControllo } from "../lavoro/una-volta-sola.tsx";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/lavoro-incasso";

// «Registra l'incasso» e «Incasso registrato» (pezzo 5, sessione 5b; DESIGN.md, «Incasso al banco» e «Testi e forme
// dell'agente nella sessione 5b»). Un indirizzo solo: «?casa=» è la casa in affitto, «&modulo=» il numero del modulo, che
// nasce quando la pagina si apre. Finché quel numero non è registrato c'è il modulo; dopo, la conferma: ricaricare, tornare
// indietro o inviare due volte porta sempre allo stesso incasso, che è anche la pagina della sua ricevuta. Le regole sono in
// incasso.ts e incasso.server.ts. Dalla 5c, accanto al modulo c'è il foglio come verrà e, dopo, quello salvato, con i passi
// da fare sul foglio (DESIGN.md, «Testi e forme dell'agente nella sessione 5c»). Dalla 5e lo stesso modulo registra
// «Pagato con una ricevuta di carta»: il giorno e il numero del foglio, e dopo nessun passo sulla carta.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: `${caricato.registrato ? "Incasso registrato" : "Registra l'incasso"} · Connetto` }];
}

const indirizzoDi = (personaId: string, casaId: string, modulo: string) => paginaDellaRicevuta({ personaId, casaId, modulo });

function daIndirizzo(request: Request, personaId: string) {
  const q = new URL(request.url).searchParams;
  return { personaId, casaId: q.get("casa") ?? "", modulo: q.get("modulo") ?? "" };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const di = daIndirizzo(request, params.persona);
  if (di.modulo === "") throw redirect(indirizzoDi(di.personaId, di.casaId, crypto.randomUUID()), { headers: NIENTE_CACHE });
  // La pagina chiede com'è andata mentre l'incasso è ancora in corso: «richiedi fra poco», non una risposta (useControllo).
  if (request.method === "HEAD" && siStaRegistrando(di.modulo)) throw new Response(null, { status: 503, headers: NIENTE_CACHE });
  const oggi = oggiARoma();
  const pagina = await paginaDellIncasso(accesso.db, chi, di, oggi);
  if (!pagina) nonTrovata();
  return data({ ...pagina, personaId: di.personaId, operatore, oggi }, { headers: NIENTE_CACHE });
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
    carta: cartaDalModulo(modulo),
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
    case "carta-gia-registrata": {
      const { gia } = esito;
      const a = indirizzoDi(gia.personaId ?? di.personaId, gia.casaId, gia.modulo);
      return data({ esito: "carta-gia-registrata" as const, testo: cartaGiaRegistrata(gia, oggiARoma()), a, numero: numeroDellaRicevuta(gia), campi }, { status: 409 });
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
  const [foglio, setFoglio] = useState<{ a: string | null; diCarta: boolean }>();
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
          {(risposta?.esito === "gia-pagato" || risposta?.esito === "carta-gia-registrata") && (
            <div role="alert" tabIndex={-1} data-fuoco-errore="" className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 outline-offset-2">
              {(risposta.esito === "gia-pagato" ? risposta.mesi : [risposta]).map((m) => (
                <div key={m.testo} className="flex flex-col">
                  <p className="text-base text-ambra wrap-anywhere">{m.testo}</p>
                  <Link to={m.a} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
                    Apri la ricevuta<span className="sr-only"> {m.numero}</span>
                  </Link>
                </div>
              ))}
              {risposta.esito === "carta-gia-registrata" && (
                <p className="text-base">Se hai in mano un altro foglio con lo stesso numero, scrivi anche il blocchetto.</p>
              )}
            </div>
          )}
          {risposta?.esito === "cambiato" && (
            <Riquadro id="cambiato" testo="Intanto quanto manca è cambiato, e l'incasso non è registrato. Qui sotto ci sono le cifre di adesso: ricontrolla prima di registrare." />
          )}
          {risposta?.esito === "senza-ricevuta" && (
            <Riquadro
              id="senza-ricevuta"
              testo={
                risposta.campi.carta
                  ? "La ricevuta di carta non è registrata: la copia non si è preparata. Riprova; se non riesce ancora, tieni il foglio e registralo più tardi."
                  : "L'incasso non è registrato: la ricevuta non si è preparata. Riprova; se non riesce ancora, usa il blocchetto delle ricevute di carta."
              }
            />
          )}
          {!inAgenzia ? (
            <Niente
              persona={persona}
              titolo="Qui non si incassa in agenzia"
              testo="Si incassa dove l'incarico, firmato da tutti, dice che si paga in agenzia. Il modo si legge nella scheda della casa."
            />
          ) : mesi.length === 0 ? (
            <>
              <Niente persona={persona} titolo="Niente da pagare" testo="I mesi di questo affitto sono tutti pagati." />
              {pagina.appenaEntrata && <MeseDaPrima />}
            </>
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
            a={foglio?.a}
            didascalia={foglio?.diCarta ? "La copia in PDF, come verrà salvata" : "La ricevuta, come verrà stampata"}
            testo={`Anteprima della ${foglio?.diCarta ? "copia" : "ricevuta"}, con i mesi e l'importo scritti qui accanto`}
            quando={foglio?.diCarta ? "La copia si vede qui quando mesi, importo e foglio sono a posto." : "La ricevuta si vede qui quando mesi e importo sono a posto."}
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
function IlFoglio({ a, didascalia, testo, quando }: { a: string | null | undefined; didascalia: string; testo: string; quando?: string }) {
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
              {guasto ? "Il foglio in piccolo non si è caricato. Il resto funziona lo stesso." : quando}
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

// Una casa appena entrata può avere un mese ancora aperto che Connetto non conosce: si aggiunge dalla scheda della casa.
function MeseDaPrima() {
  const [indirizzo] = useSearchParams();
  return (
    <p className="text-secondario text-testo-secondario">
      Manca un mese di prima che la casa fosse in Connetto?{" "}
      <Link to={`/lavoro/case/${encodeURIComponent(indirizzo.get("casa") ?? "")}?foglio=mese`} className="inline-flex min-h-6 items-center font-forte text-rame underline underline-offset-4">
        Aggiungilo dalla casa
      </Link>
    </p>
  );
}

const FOGLIO_VUOTO: CampiDellaCarta = { giorno: "", numero: "", blocchetto: "" };
// Il campo del foglio a cui si riferisce ogni motivo.
const CAMPO_DEL_FOGLIO: Partial<Record<Impedimento["perche"], keyof CampiDellaCarta>> = {
  "giorno-del-foglio": "giorno",
  "giorno-dopo": "giorno",
  "giorno-prima": "giorno",
  "numero-del-foglio": "numero",
  blocchetto: "blocchetto",
};

function Modulo({
  pagina: { chi, mesi, parziali, dellaSocieta, dal, appenaEntrata, contanti, incassi },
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
  campi: { mesi: string[]; importo: string; carta: CampiDellaCarta | null } | null;
  controllo: "controllo" | "non-registrato" | null;
  daCapo: () => void;
  ridisegna: (foglio: { a: string | null; diCarta: boolean }) => void;
}) {
  const [indirizzo] = useSearchParams();
  const valoreDi = (m: (typeof mesi)[number]) => `${m.mese}/${String(manca(m))}`;
  const [spuntati, setSpuntati] = useState(() => campi?.mesi ?? mesi.filter((m) => !inAnticipo(m, oggi)).map(valoreDi));
  const scelti = mesi.filter((m) => spuntati.includes(valoreDi(m)));
  const [scritto, setScritto] = useState(() => campi?.importo ?? importoScritto(quantoManca(scelti) || null));
  const letto = leggiImporto(scritto);
  const importo = "centesimi" in letto ? letto.centesimi : null;
  const [diCarta, setDiCarta] = useState(() => Boolean(campi?.carta));
  const [sulFoglio, setSulFoglio] = useState(() => campi?.carta ?? FOGLIO_VUOTO);
  const { foglio: lettoDalFoglio, errori } = leggiIlFoglio(sulFoglio, { oggi, dal });
  // I contanti e gli incassi uguali si guardano nel giorno scritto sul foglio, quando c'è.
  const giorno = diCarta ? (lettoDalFoglio?.giorno ?? sulFoglio.giorno) : oggi;
  const foglioDel = giorno === oggi ? undefined : giorno;
  const contantiDelGiorno = contanti.find((c) => c.giorno === giorno)?.importo ?? 0;
  const impedimento =
    cosaImpedisce({ mesi: scelti, importo, parziali, contantiOggi: contantiDelGiorno, ...(foglioDel && { foglioDel }) }) ?? (diCarta ? (errori[0] ?? null) : null);
  const resta = impedimento || importo === null ? null : restaDaPagare(importo, scelti);
  const richiesta = new URLSearchParams([["casa", indirizzo.get("casa") ?? ""], ...scelti.map((m) => ["mesi", valoreDi(m)]), ["importo", scritto]]);
  if (diCarta) for (const [nome, valore] of Object.entries({ "di-carta": "si", ...sulFoglio })) richiesta.set(nome, valore);
  const foglio = impedimento ? null : `${persona}/incasso/anteprima?${richiesta.toString()}`;
  useEffect(() => {
    const sveglia = setTimeout(() => {
      ridisegna({ a: foglio, diCarta });
    }, PRIMA_DI_RIDISEGNARE);
    return () => {
      clearTimeout(sveglia);
    };
  }, [foglio, diCarta, ridisegna]);
  const uguale = impedimento ? null : ugualeDiOggi(importo, incassi.filter((i) => i.giorno === giorno), foglioDel);
  // Senza JavaScript il pulsante non si spegne, perché non potrebbe riaccendersi: decide il server, e il motivo torna scritto.
  const conJavaScript = useConJavaScript();
  const motivo = impedimento && (conJavaScript || campi) ? inParole(impedimento, chi) : null;
  // Il campo a cui si riferisce il motivo: lo screen reader lo legge anche lì. Mentre si compila non è ancora un errore.
  const delFoglio = (campo: keyof CampiDellaCarta) => {
    const suo = impedimento && CAMPO_DEL_FOGLIO[impedimento.perche];
    return {
      id: `carta-${campo}`,
      name: campo,
      autoComplete: "off",
      value: sulFoglio[campo],
      onChange: (evento: { target: { value: string } }) => {
        setSulFoglio({ ...sulFoglio, [campo]: evento.target.value });
      },
      "aria-invalid": suo === campo && (campi !== null || sulFoglio[campo] !== "") ? true : undefined,
      "aria-describedby": [motivo && suo === campo && "perche-spento", campo === "blocchetto" && "carta-blocchetto-aiuto"].filter(Boolean).join(" ") || undefined,
    };
  };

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
                <span className="text-base font-forte tabular-nums">
                  {m.pagato > 0 && <span className="font-testo text-testo-secondario">mancano </span>}
                  <span className="whitespace-nowrap">{euro(manca(m))}</span>
                </span>
              </span>
            </label>
          );
        })}
        {appenaEntrata && (
          <div className="pt-3">
            <MeseDaPrima />
          </div>
        )}
      </fieldset>

      <fieldset disabled={controllo === "controllo"} className="flex min-w-0 flex-col gap-2">
        <label htmlFor="importo" className="text-sezione">
          {diCarta ? "Quanto c'è scritto sul foglio" : "Quanto ricevi in contanti"}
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
            aria-invalid={campi !== null && impedimento !== null && !errori.includes(impedimento as never) ? true : undefined}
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

      {/* Quando Connetto era fermo, o la casa è entrata dopo: i dati li dà il foglio. Senza JavaScript i campi si aprono lo
          stesso, con la spunta. */}
      <fieldset disabled={controllo === "controllo"} className="group/carta flex min-w-0 flex-col gap-4 border-t border-linea-leggera pt-4">
        <label className="flex min-h-11 items-start gap-3">
          <input
            type="checkbox"
            name="di-carta"
            value="si"
            checked={diCarta}
            onChange={(evento) => {
              setDiCarta(evento.target.checked);
            }}
            aria-describedby="di-carta-aiuto"
            className="size-6 shrink-0 accent-rame"
          />
          <span className="flex min-w-0 flex-col">
            <span className="text-base font-forte">Pagato con una ricevuta di carta</span>
            <span id="di-carta-aiuto" className="text-secondario text-testo-secondario">
              Se la ricevuta è già stata data con il blocchetto.
            </span>
          </span>
        </label>
        <div className="hidden flex-col gap-4 group-has-[[name=di-carta]:checked]/carta:flex laterale:flex-row laterale:flex-wrap">
          <div className="flex min-w-0 flex-col gap-2 laterale:flex-[1_1_11rem]">
            <label htmlFor="carta-giorno" className="text-base font-forte">
              Giorno sul foglio
            </label>
            <input {...delFoglio("giorno")} type="date" min={dal} max={oggi} className={campoDiTesto} />
          </div>
          <div className="flex min-w-0 flex-col gap-2 laterale:flex-[1_1_7rem]">
            <label htmlFor="carta-numero" className="text-base font-forte">
              Numero
            </label>
            <input {...delFoglio("numero")} inputMode="numeric" className={`${campoDiTesto} tabular-nums`} />
          </div>
          <div className="flex min-w-0 flex-col gap-2 laterale:flex-[1_1_11rem]">
            <label htmlFor="carta-blocchetto" className="text-base font-forte">
              Blocchetto <span className="font-testo text-testo-secondario">(facoltativo)</span>
            </label>
            <input {...delFoglio("blocchetto")} className={campoDiTesto} />
            <p id="carta-blocchetto-aiuto" className="text-secondario text-testo-secondario">
              Solo se ha una lettera o un numero suo, per esempio B.
            </p>
          </div>
        </div>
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
              testo={controllo === "non-registrato" ? "Riprova" : diCarta ? "Registra la ricevuta di carta" : "Registra e prepara la ricevuta"}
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
  const diCarta = Boolean(incasso.carta);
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
          {diCarta && (
            <p className="border-t border-linea-leggera pt-3 text-base wrap-anywhere">
              Data in agenzia {ilGiorno(incasso.giorno)}. {ORIGINALE_DI_CARTA}
            </p>
          )}
          <p className={`text-secondario text-testo-secondario wrap-anywhere ${diCarta ? "" : "border-t border-linea-leggera pt-3"}`}>
            {maiuscola(`registrato da ${incasso.da} ${quandoRegistrato(incasso.il, oggi)}.`)}
          </p>
          <a href={`${file}/ricevuta.pdf`} target="_blank" rel="noopener" className="flex min-h-11 items-center self-start text-secondario font-forte text-rame underline underline-offset-4">
            Apri la copia in PDF per i clienti
          </a>
        </div>
        {/* L'originale di una ricevuta di carta è già firmato e consegnato: non c'è niente da fare sulla carta. */}
        {!diCarta && (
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
        )}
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
        didascalia={diCarta ? `Copia della ricevuta ${numero}` : `Ricevuta ${numero}, da firmare`}
        testo={diCarta ? `La copia della ricevuta ${numero}` : `Il foglio della ricevuta ${numero}`}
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
