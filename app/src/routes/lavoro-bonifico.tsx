import { useState } from "react";
import { data, Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { campoDiTesto, cartaDelModulo as carta, comeCollegamento, filaDelFoglio, PulsanteConPerche, Riquadro, secondarioNelFoglio, useFuocoSullErrore } from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { dalGiorno, ilGiorno } from "../guardiano/parole.ts";
import {
  bonificoInParole,
  campiDelBonifico,
  consegnaInRitardo,
  cosaImpedisceIlBonifico,
  forseGiaContati,
  leggiLArrivo,
  mancheranno,
  paginaDelBonifico,
  primoGiornoDArrivo,
  soldiInParole,
  type CampiDelBonifico,
  type SoldiScritti,
} from "../lavoro/bonifico.ts";
import { bonificoDaRegistrare, registraIlBonifico, type PaginaDelBonifico } from "../lavoro/bonifico.server.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { euro, leggiImporto } from "../lavoro/importi.ts";
import { IncassoRegistrato, titoloRegistrato } from "../lavoro/incasso-registrato.tsx";
import { giaPagato, giaScritto, inAnticipo, numeroDellaRicevuta, paginaDellaRicevuta } from "../lavoro/incasso.ts";
import { MeseDaPrima, MesiDaSpuntare, Niente, valoreDi } from "../lavoro/modulo-dell-incasso.tsx";
import { daRiscrivere } from "../lavoro/ricevuta.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { Controllo, inviaUnaVolta, rileggiDopoUnRifiuto, useConJavaScript, useControllo, useUnInvioSolo } from "../lavoro/una-volta-sola.tsx";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/lavoro-bonifico";

// «Registra il bonifico», arrivato sul conto di ƎE (pezzo 7, sessione 7b; schermata 11 di docs/schermate/7-revisione/; DESIGN.md,
// «Testi e forme dell'agente nella sessione 7b»). Come «Registra l'incasso»: il numero del modulo sta nell'indirizzo, e registrato
// il bonifico lo stesso indirizzo mostra la conferma. Di diverso ha il giorno in cui è arrivato, la cifra che scrive la banca,
// anche più bassa, e i soldi già scritti per quella casa, da guardare prima. Le regole sono in bonifico.ts e bonifico.server.ts.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: `${caricato.registrato ? titoloRegistrato(caricato.registrato) : "Registra il bonifico"} · Connetto` }];
}

function daIndirizzo(request: Request, personaId: string) {
  const q = new URL(request.url).searchParams;
  return { personaId, casaId: q.get("casa") ?? "", locazioneId: q.get("locazione"), societaId: q.get("societa"), modulo: q.get("modulo") ?? "", daCasa: q.get("da") === "casa" };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const di = daIndirizzo(request, params.persona);
  if (di.modulo === "") throw redirect(paginaDelBonifico({ ...di, modulo: crypto.randomUUID() }), { headers: NIENTE_CACHE });
  // La pagina chiede com'è andata mentre il bonifico si sta ancora registrando: «richiedi fra poco» (useControllo).
  if (request.method === "HEAD" && siStaRegistrando(di.modulo)) throw new Response(null, { status: 503, headers: NIENTE_CACHE });
  const oggi = oggiARoma();
  const pagina = await bonificoDaRegistrare(accesso.db, chi, di, oggi);
  if (!pagina) nonTrovata();
  return data({ ...pagina, personaId: di.personaId, casaId: di.casaId, daCasa: di.daCasa, operatore, oggi }, { headers: NIENTE_CACHE });
}

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const di = daIndirizzo(request, params.persona);
  const campi = campiDelBonifico(await request.formData());
  const oggi = oggiARoma();
  const esito = await registraIlBonifico(accesso.db, chi, di, campi);
  switch (esito.esito) {
    case "registrato":
      // Lo stesso indirizzo mostra la conferma, e sa se si è partiti dalla casa.
      return redirect(paginaDelBonifico(di));
    case "non-trovata":
      return nonTrovata();
    case "gia-pagato":
      return data(
        {
          esito: "gia-pagato" as const,
          campi,
          mesi: esito.mesi.map((m) => ({
            testo: giaPagato(m, oggi),
            ...(m.aChi === undefined ? { a: paginaDellaRicevuta({ personaId: m.personaId ?? di.personaId, casaId: di.casaId, modulo: m.modulo }), numero: numeroDellaRicevuta(m) } : { a: null, numero: null }),
          })),
        },
        { status: 409 },
      );
    case "cambiato":
      return data({ esito: "cambiato" as const, campi, scritti: esito.mesi.map((m) => giaScritto(m, oggi)) }, { status: 409 });
    case "senza-ricevuta":
      // Nel registro il tipo dell'errore e il suo codice: mai i dati della ricevuta.
      console.error(rigaDellErrore(esito.errore, request));
      return data({ esito: "senza-ricevuta" as const, campi, nonSiStampa: esito.nonSiStampa }, { status: 503 });
    default:
      return data({ esito: esito.esito, campi }, { status: esito.esito === "impedito" ? 400 : 409 });
  }
}

export async function clientAction({ request, serverAction }: Route.ClientActionArgs) {
  const campi = campiDelBonifico(await request.clone().formData());
  const esito = await inviaUnaVolta(serverAction);
  // Senza risposta si tiene ciò che Sara ha scritto: la cifra e il giorno della banca non si rileggono dal server.
  return esito.esito === "incerto" ? { ...esito, campi } : esito;
}

export const shouldRevalidate = rileggiDopoUnRifiuto;

export default function Bonifico() {
  const pagina = useLoaderData<typeof loader>();
  const torna = pagina.daCasa ? { a: `/lavoro/case/${pagina.casaId}`, testo: "Torna alla casa" } : { a: `/lavoro/persone/${pagina.personaId}`, testo: "Torna alla persona" };
  return (
    <Telaio operatore={pagina.operatore} scheda={pagina.daCasa ? "case" : "persone"}>
      {pagina.registrato ? (
        <IncassoRegistrato incasso={pagina.registrato} torna={torna} oggi={pagina.oggi} />
      ) : (
        <DaRegistrare pagina={pagina.daPagare} torna={torna} oggi={pagina.oggi} />
      )}
    </Telaio>
  );
}

function DaRegistrare({ pagina, torna, oggi }: { pagina: PaginaDelBonifico; torna: { a: string; testo: string }; oggi: string }) {
  const risposta = useActionData<typeof action>();
  const invio = useControllo(risposta);
  const avviso = useFuocoSullErrore<HTMLDivElement>(risposta);
  const { mesi, siRegistra } = pagina;
  // Quando i mesi cambiano il modulo riparte, ma la cifra e il giorno della banca restano quelli già scritti.
  const [inviati, setInviati] = useState(risposta?.campi ?? null);
  if (risposta && risposta.campi !== inviati) setInviati(risposta.campi);
  const quando = pagina.al && pagina.al < oggi ? `affitto finito ${ilGiorno(pagina.al)}` : pagina.dal > oggi ? `affitto ${dalGiorno(pagina.dal)}` : null;
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-titolo wrap-anywhere">Registra il bonifico</h1>
        <p className="text-base text-testo-secondario wrap-anywhere">
          {pagina.chi} · {indirizzoBreve(pagina)}
          {quando && ` · ${quando}`}
        </p>
      </div>
      <div ref={avviso} className={carta}>
        {risposta?.esito === "gia-pagato" && (
          <div role="alert" tabIndex={-1} data-fuoco-errore="" className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 outline-offset-2">
            {risposta.mesi.map((m) => (
              <div key={m.testo} className="flex flex-col">
                <p className="text-base text-ambra wrap-anywhere">{m.testo}</p>
                {m.a && (
                  <Link to={m.a} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
                    Apri la ricevuta<span className="sr-only"> {m.numero}</span>
                  </Link>
                )}
              </div>
            ))}
            <p className="text-base">Questo bonifico non è registrato. Se sono gli stessi soldi, non devi fare altro.</p>
          </div>
        )}
        {risposta?.esito === "cambiato" && (
          <Riquadro id="cambiato" testo={`Intanto quanto manca è cambiato, e il bonifico non è registrato. ${[...risposta.scritti, "Qui sotto ci sono le cifre di adesso: ricontrolla prima di registrare."].join(" ")}`} />
        )}
        {risposta?.esito === "senza-ricevuta" && (
          <Riquadro
            id="senza-ricevuta"
            testo={`Il bonifico non è registrato: ${risposta.nonSiStampa ? daRiscrivere(risposta.nonSiStampa) : "la ricevuta non si è preparata. Riprova; se non riesce ancora, registralo più tardi: i soldi sono sul conto."}`}
          />
        )}
        {!siRegistra ? (
          <Niente
            torna={torna}
            titolo="Qui non si registra un bonifico a ƎE"
            testo={
              pagina.dovePaga === "bonifico-proprietario"
                ? "L'incarico di questa casa dice che si paga sul conto di chi possiede. Se i soldi sono arrivati a ƎE, segnalo a chi segue la casa: in Connetto non si può ancora scrivere."
                : "Serve una casa attiva, con l'incarico firmato da tutti. Che cosa manca si legge nella scheda della casa."
            }
          />
        ) : (
          <>
            <div className="flex flex-col gap-1 border-b border-linea-leggera pb-4">
              <h2 className="text-sezione">Arrivato sul conto di ƎE</h2>
              <p className="text-base text-testo-secondario">
                {pagina.dovePaga === "agenzia" ? "Di solito questa casa paga in agenzia." : `Dall'incarico, versione ${String(pagina.versione)}.`} Controlla di vederlo sull&apos;estratto conto prima di registrarlo.
              </p>
            </div>
            {mesi.length === 0 ? (
              <>
                <Niente torna={torna} titolo="Niente da pagare" testo={`I mesi di ${pagina.chi} per questo affitto sono tutti pagati. Se sul conto c'è un altro bonifico, non registrarlo ancora: segnalo fuori da Connetto e avvisa chi segue la casa.`} />
                {pagina.appenaEntrata && <MeseDaPrima />}
                <GiaScritti scritti={pagina.scritti} oggi={oggi} />
              </>
            ) : (
              <Modulo key={mesi.map(valoreDi).join()} pagina={pagina} torna={torna} oggi={oggi} campi={inviati} respinto={risposta?.esito ?? null} invio={invio} />
            )}
          </>
        )}
      </div>
    </>
  );
}

// Gli ultimi soldi già scritti: sempre in vista, perché lo stesso bonifico può averlo già registrato un'altra persona.
const QUANTI_IN_VISTA = 3;
function RigheDeiSoldi({ scritti, oggi }: { scritti: readonly SoldiScritti[]; oggi: string }) {
  return (
    <ul className="flex flex-col">
      {scritti.map((s) => {
        const { cosa, dettaglio } = soldiInParole(s, oggi);
        return (
          <li key={s.id} className="flex flex-col border-t border-linea-leggera py-3 first:border-t-0">
            <span className="text-base wrap-anywhere">
              <span className="font-forte whitespace-nowrap tabular-nums">{euro(s.importo)}</span> {cosa}
            </span>
            <span className="text-secondario text-testo-secondario wrap-anywhere">{dettaglio}</span>
          </li>
        );
      })}
    </ul>
  );
}
function GiaScritti({ scritti, oggi }: { scritti: readonly SoldiScritti[]; oggi: string }) {
  const altri = scritti.slice(QUANTI_IN_VISTA);
  return (
    <section aria-labelledby="gia-scritti" className="flex flex-col gap-1">
      <h2 id="gia-scritti" className="text-sezione">
        Soldi già scritti
      </h2>
      {scritti.length === 0 ? <p className="text-base text-testo-secondario">Nell&apos;ultimo anno, per questa casa, niente.</p> : <RigheDeiSoldi scritti={scritti.slice(0, QUANTI_IN_VISTA)} oggi={oggi} />}
      {altri.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center self-start text-base font-forte text-rame underline underline-offset-4">{altri.length === 1 ? "Un altro" : `Altri ${String(altri.length)}`} nell&apos;ultimo anno</summary>
          <RigheDeiSoldi scritti={altri} oggi={oggi} />
        </details>
      )}
    </section>
  );
}

function Modulo({
  pagina: { chi, mesi, parziali, termine, appenaEntrata, scritti },
  torna,
  oggi,
  campi,
  respinto,
  invio,
}: {
  pagina: PaginaDelBonifico;
  torna: { a: string };
  oggi: string;
  campi: CampiDelBonifico | null;
  respinto: string | null;
  invio: ReturnType<typeof useControllo>;
}) {
  // Il più vecchio è già spuntato; il mese che viene non si spunta mai da solo. Dopo un rifiuto restano solo le spunte dei mesi che
  // hanno ancora la stessa cifra: gli altri si riguardano.
  const [spuntati, setSpuntati] = useState(() => {
    if (campi) return mesi.map(valoreDi).filter((v) => campi.mesi.includes(v));
    return mesi.filter((m) => !inAnticipo(m, oggi)).slice(0, 1).map(valoreDi);
  });
  const scelti = mesi.filter((m) => spuntati.includes(valoreDi(m)));
  const [scritto, setScritto] = useState(campi?.importo ?? "");
  const letto = leggiImporto(scritto);
  const importo = "centesimi" in letto ? letto.centesimi : null;
  const [giorno, setGiorno] = useState(campi?.arrivato ?? "");
  const arrivato = leggiLArrivo(giorno, oggi);
  // La domanda «sono altri soldi?» vale per le righe che si vedono: se cambiano, la spunta si rimette.
  const [visti, setVisti] = useState<readonly string[]>(campi?.visti ?? []);
  const forse = forseGiaContati(scritti, { mesi: scelti.map((m) => m.mese), importo, arrivato: arrivato.arrivato, oggi });
  const risposto = forse.every((s) => visti.includes(s.id));
  const impedimento = cosaImpedisceIlBonifico({ mesi: scelti, importo, arrivato, daGuardare: !risposto });
  const resta = importo && importo > 0 && scelti.length > 0 ? mancheranno(importo, scelti, parziali) : null;
  const entro = arrivato.arrivato ? consegnaInRitardo(arrivato.arrivato, termine, oggi) : null;

  // Senza JavaScript decide il server, e il motivo torna scritto.
  const conJavaScript = useConJavaScript();
  const motivo = impedimento && (conJavaScript || campi) ? bonificoInParole(impedimento, chi) : null;
  const delGiorno = arrivato.errore !== null && impedimento?.perche === arrivato.errore.perche;
  const dellImporto = impedimento?.perche === "importo" || impedimento?.perche === "troppo";
  const [controllo] = invio;
  const { occupato, esito, onSubmit } = useUnInvioSolo(invio);
  const fermo = controllo === "controllo";

  return (
    <Form method="post" aria-label="Bonifico" className="flex flex-col gap-6" onSubmit={onSubmit}>
      <fieldset disabled={fermo} className="flex min-w-0 flex-col">
        <legend className="pb-1 text-sezione">Che cosa paga</legend>
        <MesiDaSpuntare mesi={mesi} oggi={oggi} spuntati={spuntati} cambia={setSpuntati} />
        {appenaEntrata && (
          <div className="pt-3">
            <MeseDaPrima />
          </div>
        )}
      </fieldset>

      <fieldset disabled={fermo} className="flex min-w-0 flex-col gap-2">
        <label htmlFor="importo" className="text-sezione">
          Quanto è arrivato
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
            aria-invalid={dellImporto && (scritto !== "" || campi !== null) ? true : undefined}
            aria-describedby={[motivo && dellImporto && "perche-spento", resta && "resta"].filter(Boolean).join(" ") || undefined}
            className="min-h-16 w-full min-w-0 max-w-xs rounded-interno border border-contorno bg-carta px-4 py-2 text-titolo text-testo tabular-nums aria-invalid:border-ambra"
          />
          <span aria-hidden="true" className="text-titolo text-testo-secondario">
            €
          </span>
        </div>
        <p id="resta" role="status" className="text-base empty:hidden">
          {resta}
        </p>
      </fieldset>

      <fieldset disabled={fermo} className="flex min-w-0 flex-col gap-2">
        <label htmlFor="arrivato" className="text-sezione">
          Giorno in cui è arrivato sul conto
        </label>
        <p id="arrivato-aiuto" className="text-secondario text-testo-secondario">
          Quello che scrive la banca, non oggi. È il giorno che si legge sulla ricevuta.
        </p>
        <input
          id="arrivato"
          name="arrivato"
          type="date"
          autoComplete="off"
          min={primoGiornoDArrivo(oggi)}
          max={oggi}
          value={giorno}
          onChange={(evento) => {
            setGiorno(evento.target.value);
          }}
          aria-invalid={delGiorno && (giorno !== "" || campi !== null) ? true : undefined}
          aria-describedby={["arrivato-aiuto", motivo && delGiorno && "perche-spento", entro && "in-ritardo"].filter(Boolean).join(" ")}
          className={`${campoDiTesto} max-w-xs`}
        />
        <p id="in-ritardo" role="status" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra empty:hidden">
          {entro && `La consegna a chi possiede era da fare entro ${ilGiorno(entro)}: registra il bonifico, poi falla subito.`}
        </p>
      </fieldset>

      {forse.length > 0 ? (
        <fieldset disabled={fermo} className="flex min-w-0 flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3">
          <legend className="float-left w-full text-sezione text-ambra">Questi soldi li hai già scritti?</legend>
          <div role="status">
            <RigheDeiSoldi scritti={forse} oggi={oggi} />
          </div>
          <label className="flex min-h-11 items-center gap-3 border-t border-linea-leggera pt-3">
            <input
              type="checkbox"
              name="altri-soldi"
              value={forse.map((s) => s.id).join(",")}
              checked={risposto}
              onChange={(evento) => {
                setVisti(evento.target.checked ? forse.map((s) => s.id) : []);
              }}
              className="size-6 shrink-0 accent-rame"
            />
            <span className="text-base font-forte">Sono altri soldi</span>
          </label>
        </fieldset>
      ) : (
        <GiaScritti scritti={scritti} oggi={oggi} />
      )}

      {fermo ? (
        <Controllo cosa="il bonifico è registrato" />
      ) : (
        <div ref={esito} className="flex flex-col gap-3">
          {controllo === "non-registrato" && <Riquadro id="non-registrato" testo="Non è registrato: ricontrolla e riprova. La rete si è interrotta prima che arrivasse." />}
          {respinto === "altri-soldi" && !risposto && <Riquadro id="altri-soldi" testo="Non è registrato: ci sono già dei soldi scritti che potrebbero essere questi. Guardali qui sopra." />}
          {!conJavaScript && motivo && <Riquadro id="perche-spento" testo={motivo} />}
          <div className={filaDelFoglio}>
            <PulsanteConPerche id="perche-spento" testo="Registra il bonifico" perche={conJavaScript ? motivo : null} occupato={occupato} />
            {/* Nella sua colonna, larga quanto quella del pulsante con il perché. */}
            <div className="flex flex-col laterale:flex-1">
              <Link to={torna.a} className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none`}>
                Annulla
              </Link>
            </div>
          </div>
        </div>
      )}
    </Form>
  );
}
