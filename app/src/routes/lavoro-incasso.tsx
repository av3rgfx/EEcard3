import { useEffect, useState } from "react";
import { data, Form, Link, redirect, useActionData, useLoaderData, useSearchParams } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { campoDiTesto, cartaDelModulo as carta, comeCollegamento, filaDelFoglio, PulsanteConPerche, Riquadro, secondarioNelFoglio, useDaUnaPagina, useFuocoSullErrore, useTuttoDaVedere } from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { conIlFoglio, IlFoglio, PRIMA_DI_RIDISEGNARE } from "../lavoro/foglio.tsx";
import { importoScritto, leggiImporto } from "../lavoro/importi.ts";
import { IncassoRegistrato, titoloRegistrato } from "../lavoro/incasso-registrato.tsx";
import {
  cartaDalModulo,
  cartaGiaRegistrata,
  cosaImpedisce,
  giaPagato,
  giaScritto,
  inAnticipo,
  inParole,
  leggiIlFoglio,
  manca,
  numeroDellaRicevuta,
  quantoManca,
  paginaDellaRicevuta,
  restaDaPagare,
  senzaUnMese,
  ugualeDiOggi,
  type CampiDellaCarta,
  type Impedimento,
} from "../lavoro/incasso.ts";
import { paginaDellIncasso, registraLIncasso, type PaginaDellIncasso } from "../lavoro/incasso.server.ts";
import { MeseDaPrima, MesiDaSpuntare, Niente, valoreDi } from "../lavoro/modulo-dell-incasso.tsx";
import { daRiscrivere } from "../lavoro/ricevuta.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { Controllo, inviaUnaVolta, rileggiDopoUnRifiuto, useConJavaScript, useControllo, useUnInvioSolo } from "../lavoro/una-volta-sola.tsx";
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
  return [{ title: `${caricato.registrato ? titoloRegistrato(caricato.registrato) : "Registra l'incasso"} · Connetto` }];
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
          carta: campi.carta,
          // I soldi arrivati a chi possiede non hanno una ricevuta da aprire (sessione 7a).
          mesi: esito.mesi.map((m) => ({
            testo: giaPagato(m, oggi),
            ...(m.aChi === undefined ? { a: indirizzoDi(m.personaId ?? di.personaId, di.casaId, m.modulo), numero: numeroDellaRicevuta(m) } : { a: null, numero: null }),
          })),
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
      return data({ esito: "senza-ricevuta" as const, campi, nonSiStampa: esito.nonSiStampa }, { status: 503 });
    case "impedito":
      return data({ esito: "impedito" as const, campi }, { status: 400 });
    case "cambiato":
      return data({ esito: "cambiato" as const, carta: campi.carta, scritti: esito.mesi.map((m) => giaScritto(m, oggiARoma())) }, { status: 409 });
    default:
      return data({ esito: esito.esito, carta: campi.carta }, { status: 409 });
  }
}

export async function clientAction({ request, serverAction }: Route.ClientActionArgs) {
  const carta = cartaDalModulo(await request.clone().formData());
  const esito = await inviaUnaVolta(serverAction);
  return esito.esito === "incerto" ? { ...esito, carta } : esito;
}

export const shouldRevalidate = rileggiDopoUnRifiuto;

export default function Incasso() {
  const pagina = useLoaderData<typeof loader>();
  const { personaId, oggi } = pagina;
  const persona = `/lavoro/persone/${personaId}`;
  return (
    <Telaio operatore={pagina.operatore} scheda="persone">
      {pagina.registrato ? (
        <IncassoRegistrato incasso={pagina.registrato} torna={{ a: persona, testo: "Torna alla persona" }} oggi={oggi} />
      ) : (
        <DaRegistrare pagina={pagina.daPagare} persona={persona} oggi={oggi} />
      )}
    </Telaio>
  );
}

function DaRegistrare({ pagina, persona, oggi }: { pagina: PaginaDellIncasso; persona: string; oggi: string }) {
  const risposta = useActionData<typeof action>();
  const invio = useControllo(risposta);
  const { mesi, inAgenzia } = pagina;
  const avviso = useFuocoSullErrore<HTMLDivElement>(risposta);
  const [foglio, setFoglio] = useState<{ a: string | null; diCarta: boolean }>();
  // Se quanto manca è cambiato il modulo riparte dalle cifre di adesso, ma il foglio di carta che Sara ha in mano è lo stesso:
  // senza, un tocco farebbe una ricevuta nuova. Si ricorda qui, perché quando la pagina si rilegge la risposta sparisce.
  const inviato = risposta && { foglio: ("campi" in risposta ? risposta.campi.carta : risposta.carta) ?? null };
  const [foglioInviato, setFoglioInviato] = useState(inviato?.foglio ?? null);
  if (inviato && inviato.foglio !== foglioInviato) setFoglioInviato(inviato.foglio);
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
                  {m.a && (
                    <Link to={m.a} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
                      Apri la ricevuta<span className="sr-only"> {m.numero}</span>
                    </Link>
                  )}
                </div>
              ))}
              {risposta.esito === "carta-gia-registrata" && (
                <p className="text-base">Se hai in mano un altro foglio con lo stesso numero, scrivi anche il blocchetto.</p>
              )}
            </div>
          )}
          {risposta?.esito === "cambiato" && (
            <Riquadro id="cambiato" testo={`Intanto quanto manca è cambiato, e l'incasso non è registrato. ${[...risposta.scritti, "Qui sotto ci sono le cifre di adesso: ricontrolla prima di registrare."].join(" ")}`} />
          )}
          {risposta?.esito === "senza-ricevuta" && (
            <Riquadro
              id="senza-ricevuta"
              testo={`${risposta.campi.carta ? "La ricevuta di carta non è registrata" : "L'incasso non è registrato"}: ${
                risposta.nonSiStampa
                  ? daRiscrivere(risposta.nonSiStampa)
                  : risposta.campi.carta
                    ? "la copia non si è preparata. Riprova; se non riesce ancora, tieni il foglio e registralo più tardi."
                    : "la ricevuta non si è preparata. Riprova; se non riesce ancora, usa il blocchetto delle ricevute di carta."
              }`}
            />
          )}
          {!inAgenzia ? (
            <Niente
              torna={{ a: persona, testo: "Torna alla persona" }}
              titolo="Qui non si incassa in agenzia"
              testo="Si incassa dove l'incarico, firmato da tutti, dice che si paga in agenzia. Il modo si legge nella scheda della casa."
            />
          ) : mesi.length === 0 ? (
            <>
              <Niente torna={{ a: persona, testo: "Torna alla persona" }} titolo="Niente da pagare" testo={pagina.haMesi ? "I mesi di questo affitto sono tutti pagati." : senzaUnMese(pagina.chi, pagina.dal, oggi)} />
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
              foglioInviato={foglioInviato}
              invio={invio}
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
  foglioInviato,
  invio,
  ridisegna,
}: {
  pagina: PaginaDellIncasso;
  persona: string;
  oggi: string;
  campi: { mesi: string[]; importo: string; carta: CampiDellaCarta | null } | null;
  foglioInviato: CampiDellaCarta | null;
  invio: ReturnType<typeof useControllo>;
  ridisegna: (foglio: { a: string | null; diCarta: boolean }) => void;
}) {
  const [indirizzo] = useSearchParams();
  const [spuntati, setSpuntati] = useState(() => campi?.mesi ?? mesi.filter((m) => !inAnticipo(m, oggi)).map(valoreDi));
  const scelti = mesi.filter((m) => spuntati.includes(valoreDi(m)));
  const [scritto, setScritto] = useState(() => campi?.importo ?? importoScritto(quantoManca(scelti) || null));
  const letto = leggiImporto(scritto);
  const importo = "centesimi" in letto ? letto.centesimi : null;
  const [diCarta, setDiCarta] = useState(() => Boolean(foglioInviato));
  const [sulFoglio, setSulFoglio] = useState(() => foglioInviato ?? FOGLIO_VUOTO);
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
  // Senza JavaScript decide il server, e il motivo torna scritto.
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

  const [controllo] = invio;
  const { occupato, esito, onSubmit } = useUnInvioSolo(invio);
  // Compare dov'era il pulsante della scheda: il secondo di due tocchi veloci cambierebbe il mese già spuntato (sessione 7m).
  // Il modulo rinasce anche quando un rifiuto cambia le cifre: nemmeno lì un tocco registra ciò che non si è ancora letto.
  const daVedere = useTuttoDaVedere(undefined, useDaUnaPagina());
  // Rinato mentre si controllava un invio: quanto manca è cambiato, e la cifra qui sopra non è più quella scritta da Sara.
  const [rinato, setRinato] = useState(controllo !== null);
  const cambiato = rinato && controllo === "non-registrato";

  return (
    <Form
      method="post"
      aria-label="Incasso"
      className="flex flex-col gap-6"
      onClickCapture={daVedere}
      onSubmit={(evento) => {
        setRinato(false);
        onSubmit(evento);
      }}
    >
      <fieldset disabled={controllo === "controllo"} className="flex min-w-0 flex-col">
        <legend className="pb-1 text-sezione">Che cosa paga</legend>
        <MesiDaSpuntare
          mesi={mesi}
          oggi={oggi}
          spuntati={spuntati}
          cambia={(nuovi) => {
            // La somma segue i mesi spuntati; chi riceve di meno la cambia dopo.
            setSpuntati(nuovi);
            setScritto(importoScritto(quantoManca(mesi.filter((x) => nuovi.includes(valoreDi(x)))) || null));
          }}
        />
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
        <div ref={esito} className="flex flex-col gap-3">
          {controllo === "non-registrato" && (
            <Riquadro
              id="non-registrato"
              testo={cambiato ? "Non è registrato, e intanto quanto manca è cambiato: ricontrolla prima di registrare." : "Non è registrato: riprova. La rete si è interrotta prima che arrivasse."}
            />
          )}
          {dellaSocieta && (
            <p className="rounded-interno bg-tenue px-4 py-3 text-base">Se chi paga vuole la fattura, la fa la società: avvisala subito.</p>
          )}
          {!conJavaScript && motivo && <Riquadro id="perche-spento" testo={motivo} />}
          <div className={filaDelFoglio}>
            <PulsanteConPerche
              id="perche-spento"
              testo={controllo === "non-registrato" && !cambiato ? "Riprova" : diCarta ? "Registra la ricevuta di carta" : "Registra e prepara la ricevuta"}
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
