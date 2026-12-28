import { useEffect, useRef, useState, type ReactNode } from "react";
import { data, Form, Link, redirect, useActionData, useLoaderData, useNavigation } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import {
  campoDiTesto,
  cartaDelModulo,
  comeCollegamento,
  filaDelFoglio,
  Importo,
  principaleNelFoglio,
  PulsanteConPerche,
  Riquadro,
  secondarioNelFoglio,
  useDaUnaPagina,
  useFuocoSullErrore,
  useIlTempoDiVederla,
  useTuttoDaVedere,
  pallino,
  scelta,
} from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { ilGiorno } from "../guardiano/parole.ts";
import { Icona } from "../icone.tsx";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { regolaCompleta, regolaInParole } from "../lavoro/compenso.ts";
import {
  altroConto,
  anteprimaDellaRicevuta,
  appenaRegistrata,
  cambiatoIntanto,
  campiDalModulo,
  campoDi,
  chiHaRitirato,
  consegnatoAMano,
  contabileInSospeso,
  CONTROLLA_LA_CONTABILE,
  cosaImpedisce,
  giaConsegnato,
  ilCompenso,
  ilRiepilogo,
  inParole,
  LUNGHEZZA_DELLA_FATTURA,
  LUNGHEZZA_DI_CHI_RITIRA,
  mezzoDaUsare,
  paginaDellaConsegna as indirizzoDi,
  statoDelBonifico,
  vaControllatoIlCompenso,
  type CampiDellaConsegna,
  type DaConsegnare,
  type Impedimento,
  type RigaDellaConsegna,
  type UltimaConsegna,
} from "../lavoro/consegna.ts";
import { paginaDellaConsegna, registraLaConsegna, type ConsegnaRegistrata } from "../lavoro/consegna.server.ts";
import { ContabileDellaConsegna, useContabileDellaConsegna } from "../lavoro/contabile-della-consegna.tsx";
import { LUNGHEZZA_DEL_MOTIVO, maiuscola, meseDi, nomeDeiMesi } from "../lavoro/correzione.ts";
import { conIlFoglio, IlFoglio, Passo, PRIMA_DI_RIDISEGNARE, useFoglioDelModulo } from "../lavoro/foglio.tsx";
import { aGruppi } from "../lavoro/iban.ts";
import { euro, importoScritto, unita } from "../lavoro/importi.ts";
import { numeroDellaRicevuta, quandoRegistrato } from "../lavoro/incasso.ts";
import { daRiscrivere, type MezzoDellaConsegna } from "../lavoro/ricevuta.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import { senzaInvisibili } from "../lavoro/testo.ts";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { Controllo, inviaUnaVolta, rileggiDopoUnRifiuto, useConJavaScript, useControllo, useUnInvioSolo } from "../lavoro/una-volta-sola.tsx";
import { rigaDellErrore } from "../registro.server.ts";
import type { Route } from "./+types/lavoro-consegna";

// «Registra la consegna» in contanti e «Consegna registrata» (pezzo 6, sessione 6b; DESIGN.md, «Consegna» e «Testi e forme
// dell'agente nella sessione 6b»). Come per l'incasso, un indirizzo solo: «?modulo=» nasce quando la pagina si apre; finché
// quel numero non è registrato c'è il modulo, dopo la conferma. Si apre dalla coda, da «Al banco» di chi riceve e dalla
// scheda della casa. Le regole sono in consegna.ts e consegna.server.ts. Dalla 6c, accanto al modulo c'è la ricevuta come verrà
// e, dopo, quella salvata, con i passi da fare sulle due copie (DESIGN.md, «Testi e forme dell'agente nella sessione 6c»).
// Dalla 6e si sceglie il mezzo: con il bonifico c'è la contabile da caricare, e niente da stampare o da far firmare.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: `${caricato.registrata ? "Consegna registrata" : "Registra la consegna"} · Connetto` }];
}

const daIndirizzo = (request: Request, casaId: string) => ({ casaId, modulo: new URL(request.url).searchParams.get("modulo") ?? "" });

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const di = daIndirizzo(request, params.casa);
  if (di.modulo === "") throw redirect(indirizzoDi(di.casaId, crypto.randomUUID()), { headers: NIENTE_CACHE });
  // La pagina chiede com'è andata mentre la consegna è ancora in corso: «richiedi fra poco», non una risposta (useControllo).
  if (request.method === "HEAD" && siStaRegistrando(di.modulo)) throw new Response(null, { status: 503, headers: NIENTE_CACHE });
  const oggi = oggiARoma();
  const pagina = await paginaDellaConsegna(accesso.db, chi, di, oggi);
  if (!pagina) nonTrovata();
  const appena = pagina.registrata !== null && appenaRegistrata(pagina.registrata, new Date());
  return data({ ...pagina, appena, casaId: di.casaId, operatore, oggi }, { headers: NIENTE_CACHE });
}

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const di = daIndirizzo(request, params.casa);
  const campi = campiDalModulo(await request.formData());
  const esito = await registraLaConsegna(accesso.db, chi, di, campi);
  switch (esito.esito) {
    case "registrato":
      return redirect(indirizzoDi(di.casaId, di.modulo));
    case "non-trovata":
      return nonTrovata();
    case "gia-consegnato": {
      const oggi = oggiARoma();
      return data({ esito: esito.esito, campi, consegne: esito.consegne.map((c) => ({ testo: giaConsegnato(c, oggi), a: indirizzoDi(di.casaId, c.modulo) })) }, { status: 409 });
    }
    case "senza-ricevuta":
      // Nel registro il tipo dell'errore e il suo codice: mai i dati della ricevuta.
      console.error(rigaDellErrore(esito.errore, request));
      return data({ esito: esito.esito, campi, nonSiStampa: esito.nonSiStampa }, { status: 503 });
    case "impedito":
      return data({ esito: esito.esito, campi, impedimento: esito.impedimento }, { status: 400 });
    default:
      return data({ esito: esito.esito, campi }, { status: 409 });
  }
}

// Se non si sa come è andata, i campi inviati restano: intanto il conto può cambiare, e il modulo che rinasce deve avere ciò
// che è partito, non tutto quello che c'è da consegnare adesso (rilettura della 6f).
export async function clientAction({ request, serverAction }: Route.ClientActionArgs) {
  const campi = campiDalModulo(await request.clone().formData());
  const esito = await inviaUnaVolta(serverAction);
  return esito.esito === "incerto" ? { ...esito, campi } : esito;
}

export const shouldRevalidate = rileggiDopoUnRifiuto;

export default function Consegna() {
  const pagina = useLoaderData<typeof loader>();
  const casa = `/lavoro/case/${pagina.casaId}`;
  return (
    <Telaio operatore={pagina.operatore} scheda="case">
      {pagina.registrata ? (
        <Registrata consegna={pagina.registrata} appena={pagina.appena} casa={casa} oggi={pagina.oggi} />
      ) : (
        <DaRegistrare key={pagina.casaId} ora={pagina.daConsegnare} casaId={pagina.casaId} casa={casa} oggi={pagina.oggi} />
      )}
    </Telaio>
  );
}

function DaRegistrare({ ora, casaId, casa, oggi }: { ora: DaConsegnare; casaId: string; casa: string; oggi: string }) {
  const risposta = useActionData<typeof action>();
  const invio = useControllo(risposta);
  // Fino alla pagina dopo, se la consegna è registrata. Un campo spento non prende il fuoco: dopo un rifiuto si aspetta che torni acceso.
  const inViaggio = useNavigation().state !== "idle";
  const avviso = useFuocoSullErrore<HTMLDivElement>(inViaggio ? null : risposta);
  const gia = risposta?.esito === "gia-consegnato" ? risposta.consegne : null;
  // I campi dell'ultimo invio. Si ricordano qui, perché quando il controllo rilegge la pagina React Router butta la risposta.
  const [inviati, setInviati] = useState(risposta?.campi ?? null);
  if (risposta && risposta.campi !== inviati) setInviati(risposta.campi);
  const [daVedere, setDaVedere] = useState<FormData | null>();
  const foglio = useFoglioDelModulo(anteprimaDellaRicevuta(casaId), daVedere);
  // Delle mie contano solo le contabili che c'erano già: quella che carico adesso è di questa consegna.
  const [giaCaricate] = useState(() => ora.caricate.map((c) => c.id));
  // Qui e non nel modulo, che riparte quando il conto cambia: la contabile resta, con il suo avviso (fine del pezzo 6).
  // Il netto lo dice il modulo, con ciò che ci si scrive: è la cifra che si cerca nella contabile.
  const [netto, setNetto] = useState<number | null>(null);
  const contabile = useContabileDellaConsegna(casaId, inviati?.contabile ?? "", netto, inViaggio || invio[0] === "controllo");
  // L'invio non è arrivato, e intanto un'altra persona ha consegnato gli stessi incassi: i soldi possono essere usciti due volte.
  const daUnAltro = invio[0] === "non-registrato" && Boolean(inviati?.incassi.some((id) => !ora.incassi.some((i) => i.id === id)));
  // Il bonifico può essere già partito su un conto che non è più il suo: si dice anche se il rifiuto è per un altro motivo, o se quei
  // soldi li ha consegnati un'altra persona (sessione 7d). Quando si può solo riprovare, dopo la rete caduta, lo dice il modulo.
  const rifiutati = daUnAltro ? inviati : risposta?.campi;
  const contoCambiato = risposta?.esito === "conto-cambiato" || (rifiutati && altroConto(ora, rifiutati));
  const inSospeso = contabileInSospeso(ora.caricate.filter((c) => !c.mia || giaCaricate.includes(c.id)), oggi);
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-titolo wrap-anywhere">Registra la consegna</h1>
        <p className="text-base text-testo-secondario wrap-anywhere">
          {ora.chi} · {indirizzoBreve(ora)}
        </p>
      </div>
      <div className={conIlFoglio}>
        {/* Gli avvisi stanno fuori dal modulo, che può rinascere o sparire: chi li legge non perde il fuoco. */}
        <div ref={avviso} className={cartaDelModulo}>
          {contoCambiato && (
            <Riquadro id="conto-cambiato" testo={`Intanto è cambiato il conto in banca di ${ora.chi}, e la consegna non è registrata. ${CONTROLLA_LA_CONTABILE}`} />
          )}
          {gia && (
            <div role="alert" tabIndex={-1} data-fuoco-errore="" className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 outline-offset-2">
              {gia.map((c) => (
                <div key={c.a} className="flex flex-col">
                  <p className="text-base text-ambra wrap-anywhere">{c.testo}</p>
                  <Link to={c.a} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
                    Apri la consegna
                  </Link>
                </div>
              ))}
              {ora.incassi.length > 0 && <p className="text-base">Qui sotto c&apos;è quello che resta da consegnare.</p>}
            </div>
          )}
          {risposta?.esito === "cambiato" && (
            <Riquadro id="cambiato" testo="Il conto è cambiato, e la consegna non è registrata. Qui sotto ci sono le cifre di adesso: ricontrolla prima di registrare." />
          )}
          {risposta?.esito === "impedito" && risposta.impedimento.perche === "contanti" && (
            // Il mezzo qui sotto è già diventato «Bonifico»: senza dirlo, con una contabile già caricata nessuno se ne accorge.
            <Riquadro id="non-in-contanti" testo={`La consegna non è registrata. ${inParole(risposta.impedimento, ora.chi)}`} />
          )}
          {daUnAltro && (
            <GiaConsegnati>
              {ora.ultima && <LUltima consegna={ora.ultima} casaId={casaId} />}
              {ora.incassi.length > 0 && <p className="text-base">Qui sotto c&apos;è quello che resta da consegnare.</p>}
            </GiaConsegnati>
          )}
          {(risposta?.esito === "preferenza-cambiata" || (risposta?.esito === "cambiato" && risposta.campi.preferenza !== (ora.preferenza ?? "agenzia"))) && (
            <Riquadro
              id="preferenza-cambiata"
              testo={`Intanto è cambiato come ${ora.chi} riceve i soldi: adesso ${ora.preferenza === "bonifico" ? "con bonifico" : "in agenzia"}. La consegna non è registrata: controlla il mezzo qui sotto.`}
            />
          )}
          {risposta?.esito === "senza-ricevuta" && (
            <Riquadro
              id="senza-ricevuta"
              testo={`La consegna non è registrata: ${
                risposta.nonSiStampa ? daRiscrivere(risposta.nonSiStampa) : "la ricevuta non si è preparata. Riprova; se non riesce ancora, i soldi restano a ƎE finché non si registra."
              }`}
            />
          )}
          {inSospeso && ora.incassi.length > 0 && ora.siConsegna && <p className={daControllare}>{inSospeso}</p>}
          {ora.incassi.length === 0 ? (
            <Niente titolo="Niente da consegnare" casa={casa}>
              <p className="text-base">Quando ƎE incassa un canone di questa casa, in agenzia o con un bonifico, qui c&apos;è quanto consegnare.</p>
              {!gia && !daUnAltro && ora.ultima && <LUltima consegna={ora.ultima} casaId={casaId} />}
            </Niente>
          ) : ora.siConsegna ? (
            // Quando gli incassi o la regola cambiano, il modulo riparte da quelli nuovi.
            <Modulo
              key={JSON.stringify([ora.incassi.map((i) => i.id), ora.mesi, ora.regola])}
              ora={ora}
              casa={casa}
              oggi={oggi}
              campi={inviati}
              delServer={risposta?.esito === "impedito" ? risposta.impedimento : null}
              invio={invio}
              daUnAltro={daUnAltro}
              contabile={contabile}
              seguiIlNetto={setNetto}
              ridisegna={setDaVedere}
            />
          ) : (
            <Niente titolo="Adesso non si può consegnare" casa={casa}>
              <p className="text-base">{inParole({ perche: "incarico" }, ora.chi)} Che cosa manca si legge nella scheda della casa.</p>
            </Niente>
          )}
        </div>
        {ora.incassi.length > 0 && ora.siConsegna && (
          <IlFoglio
            a={foglio?.a}
            nonRiuscito={foglio?.nonRiuscito}
            didascalia="La ricevuta, come verrà"
            testo="Anteprima della ricevuta della consegna, con ciò che è scritto qui accanto"
            quando="La ricevuta si vede qui quando tutto è a posto e la consegna si può registrare."
          />
        )}
      </div>
    </>
  );
}

// Compare quando la pagina si rilegge, senza una risposta del server: il fuoco ci va da qui.
function GiaConsegnati({ children }: { children: ReactNode }) {
  const riquadro = useRef<HTMLDivElement>(null);
  useEffect(() => {
    riquadro.current?.focus();
  }, []);
  return (
    <div ref={riquadro} role="alert" tabIndex={-1} className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 outline-offset-2">
      <p className="text-base text-ambra wrap-anywhere">
        La tua consegna non è registrata: intanto questi soldi risultano già consegnati. Controlla che non siano stati dati due volte.
      </p>
      {children}
    </div>
  );
}

function Niente({ titolo, casa, children }: { titolo: string; casa: string; children: ReactNode }) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 className="text-sezione">{titolo}</h2>
        {children}
      </div>
      <Link to={casa} className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none laterale:self-start`}>
        Torna alla casa
      </Link>
    </>
  );
}

const LUltima = ({ consegna: u, casaId }: { consegna: UltimaConsegna; casaId: string }) => (
  <div className="flex flex-col">
    <p className="text-base wrap-anywhere">
      L&apos;ultima: {unita(euro(u.importo))} a {u.ritira}, {ilGiorno(u.giorno)}.
    </p>
    <Link to={indirizzoDi(casaId, u.modulo)} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
      Apri la consegna
    </Link>
  </div>
);

const etichetta = "text-base font-forte";
// Un dubbio da togliersi prima di registrare: non è un errore, e il pulsante resta acceso.
const daControllare = "rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere";
const aiuto = "text-secondario text-testo-secondario";
// Dove mandare il bonifico (sessione 7d): intestatario e IBAN di chi riceve, scritti con quella persona davanti. Un tocco li sceglie interi.
function ContoDiChiRiceve({ ora }: { ora: DaConsegnare }) {
  return (
    <section aria-labelledby="conto-di-chi-riceve" className="flex min-w-0 flex-col gap-2 border-t border-linea-leggera pt-4">
      <h2 id="conto-di-chi-riceve" className="text-sezione">
        Il conto su cui mandarli
      </h2>
      {ora.conto ? (
        <>
          <dl className="flex flex-col gap-2">
            <div className="flex flex-col">
              <dt className="text-secondario text-testo-secondario">Intestato a</dt>
              <dd className="text-base font-forte select-all wrap-anywhere">{ora.conto.intestatario}</dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-secondario text-testo-secondario">IBAN</dt>
              <dd className="text-sezione tabular-nums select-all">{aGruppi(ora.conto.iban)}</dd>
            </div>
          </dl>
          <p className={aiuto}>Scritto {ilGiorno(ora.conto.giorno)}. Se te ne arriva un altro per email o SMS non usarlo: si cambia solo in agenzia.</p>
        </>
      ) : (
        <p className="text-base wrap-anywhere">
          Non è ancora in Connetto: si scrive in agenzia, dalla pagina di{" "}
          <Link to={ora.societaId ? `/lavoro/societa/${ora.societaId}` : `/lavoro/persone/${ora.personaId ?? ""}`} className="font-forte text-rame underline underline-offset-4">
            {ora.chi}
          </Link>
          {ora.chi.endsWith(".") ? "" : "."}
        </p>
      )}
    </section>
  );
}

const conIlMezzo = (mezzo: MezzoDellaConsegna) => (mezzo === "bonifico" ? "con bonifico" : "in contanti");
// Il mezzo della preferenza: «in agenzia» se nessuno l'ha mai segnata.
const preferito = (preferenza: DaConsegnare["preferenza"]): MezzoDellaConsegna => (preferenza === "bonifico" ? "bonifico" : "contanti");
const MEZZI = [
  ["contanti", "Contanti"],
  ["bonifico", "Bonifico"],
] as const;
const rigaDelConto = "flex flex-wrap items-baseline justify-between gap-x-4 text-base";

function Modulo({
  ora,
  casa,
  oggi,
  campi,
  delServer,
  invio,
  daUnAltro,
  contabile: delBonifico,
  seguiIlNetto,
  ridisegna,
}: {
  ora: DaConsegnare;
  casa: string;
  oggi: string;
  campi: CampiDellaConsegna | null;
  delServer: Impedimento | null;
  invio: ReturnType<typeof useControllo>;
  daUnAltro: boolean;
  contabile: ReturnType<typeof useContabileDellaConsegna>;
  seguiIlNetto: (netto: number | null) => void;
  ridisegna: (campi: FormData | null) => void;
}) {
  const [spuntati, setSpuntati] = useState(() => ora.incassi.map((i) => i.id).filter((id) => !campi || campi.incassi.includes(id)));
  const [scritti, setScritti] = useState(() => {
    const { fattura = "", correzioni = {}, altraPersona = false, nome = "", delegaDel = "", controllata = false } = campi ?? {};
    return { fattura, correzioni, altraPersona, nome, delegaDel, controllata };
  });
  const scrivi = (nuovi: Partial<typeof scritti>) => {
    setScritti({ ...scritti, ...nuovi });
  };
  // Il mezzo scelto per questa volta: finché nessuno sceglie, segue ciò che chi riceve preferisce, anche se intanto cambia.
  const [scelto, setScelto] = useState(campi && campi.mezzo !== preferito(campi.preferenza) ? campi.mezzo : null);
  // Una contabile sparita la conosce solo il server: è come non averla caricata, e lo si dice finché non se ne sceglie un'altra.
  const sparita = delServer?.perche === "contabile" && delBonifico.caricata !== null && delBonifico.caricata.id === campi?.contabile;
  const { righe, incassato, compenso, netto, visto } = ilRiepilogo(ora, { ...scritti, incassi: spuntati });
  const { mezzo, soloBonifico } = mezzoDaUsare(ora, netto, scelto);
  const conBonifico = mezzo === "bonifico";
  const contabile = (conBonifico && !sparita && delBonifico.caricata?.id) || "";
  useEffect(() => {
    seguiIlNetto(netto);
  }, [netto, seguiIlNetto]);
  const adesso = { ...scritti, incassi: spuntati, visto: "", mezzo, contabile, preferenza: ora.preferenza ?? "agenzia", conto: ora.conto?.id ?? "" };
  // La delega già servita la conosce solo il server: vale finché nome e data restano quelli.
  const stessaDelega = campi?.altraPersona && scritti.altraPersona && campi.nome === scritti.nome && campi.delegaDel === scritti.delegaDel;
  const loSaIlServer = delServer?.perche === "delega-usata" && stessaDelega;
  const daQui = cosaImpedisce(ora, adesso, oggi) ?? (loSaIlServer ? delServer : null);
  const impedimento = daQui?.perche === "contabile" && sparita ? delServer : daQui;
  const senzaRegola = ora.trattenuto && regolaCompleta(ora.regola) === null;
  const aMano = consegnatoAMano(ora.incassi.filter((i) => spuntati.includes(i.id)));
  const conJavaScript = useConJavaScript();
  // Il secondo di due tocchi su «Registra la consegna» toglierebbe la spunta a un incasso. Il modulo rinasce anche quando un rifiuto cambia
  // le cifre: nemmeno lì un tocco registra ciò che non si è ancora letto.
  const appenaAperta = useTuttoDaVedere(undefined, useDaUnaPagina());
  // Quando la contabile arriva, i pulsanti che l'hanno mandata spariscono e questi salgono dov'erano: il secondo di due tocchi registrerebbe la
  // consegna. Se è partita da sola nessuno stava premendo, e il primo tocco conta subito.
  const troppoPresto = useIlTempoDiVederla(delBonifico.caricata?.premuta ? delBonifico.caricata.id : null, false);
  const inCaricamento = impedimento?.perche === "contabile" && (delBonifico.parteDaSolo || delBonifico.inCorso || delBonifico.aspetta);
  // Il netto non si trova, o non si sa: che cosa fare è sopra, accanto al file.
  const decide = impedimento?.perche === "contabile" && delBonifico.caricata === null && delBonifico.cifra.avviso !== null;
  const motivo = impedimento && (conJavaScript || campi || senzaRegola) ? (inCaricamento ? "La contabile si sta caricando." : decide ? "Prima scegli un altro file, o carica comunque questo." : inParole(impedimento, ora.chi)) : null;
  const daCorreggere = impedimento && campoDi(impedimento);
  // Il campo a cui si riferisce il motivo: lo screen reader lo legge anche lì. Mentre si compila non è ancora un errore.
  const delModulo = (nome: string, valore: string, descritto?: string) => ({
    id: nome,
    name: nome,
    autoComplete: "off",
    "aria-invalid": daCorreggere === nome && (campi !== null || valore !== "") ? true : undefined,
    "aria-describedby": [motivo && daCorreggere === nome && "perche-spento", descritto].filter(Boolean).join(" ") || undefined,
  });
  const campo = (nome: string, valore: string, cambia: (scritto: string) => void, descritto?: string) => ({
    ...delModulo(nome, valore, descritto),
    value: valore,
    onChange: (evento: { target: { value: string } }) => {
      cambia(senzaInvisibili(evento.target.value));
    },
    className: campoDiTesto,
  });

  const [controllo] = invio;
  // L'invio non è arrivato, e la pagina riletta può dire altro da ciò che Sara aveva davanti.
  const nonRegistrata = controllo === "non-registrato" ? campi : null;
  const intanto = nonRegistrata && cambiatoIntanto(ora, nonRegistrata);
  const { occupato, esito, onSubmit } = useUnInvioSolo(invio);
  const fermo = controllo === "controllo";
  const conFattura = ora.trattenuto && !senzaRegola && compenso !== 0;

  // Il foglio accanto segue ciò che è scritto, appena così si può registrare.
  const modulo = useRef<HTMLFormElement>(null);
  const daVedere = impedimento ? null : JSON.stringify({ ...adesso, visto });
  useEffect(() => {
    // Mentre si controlla se è registrata i campi sono spenti, e un modulo spento si legge vuoto.
    if (fermo) return;
    const sveglia = setTimeout(() => {
      ridisegna(daVedere && modulo.current ? new FormData(modulo.current) : null);
    }, PRIMA_DI_RIDISEGNARE);
    return () => {
      clearTimeout(sveglia);
    };
  }, [daVedere, ridisegna, fermo]);

  return (
    <Form ref={modulo} method="post" aria-label="Consegna" className="flex flex-col gap-6" onClickCapture={appenaAperta} onSubmit={onSubmit}>
      <input type="hidden" name="visto" value={visto} />
      <input type="hidden" name="preferenza" value={adesso.preferenza} />
      <input type="hidden" name="conto" value={adesso.conto} />
      <input type="hidden" name="contabile" value={contabile} />
      <fieldset disabled={fermo} className="flex min-w-0 flex-col">
        <legend className="pb-1 text-sezione">Che cosa consegni</legend>
        {ora.incassi.map((i) => (
          <label key={i.id} className="flex min-h-14 items-center gap-3 border-b border-linea-leggera py-3 last:border-b-0">
            <input
              type="checkbox"
              name="incassi"
              value={i.id}
              checked={spuntati.includes(i.id)}
              onChange={(evento) => {
                setSpuntati(evento.target.checked ? [...spuntati, i.id] : spuntati.filter((s) => s !== i.id));
              }}
              className="size-6 shrink-0 accent-rame"
            />
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4">
              <span className="flex min-w-0 flex-[1_1_10rem] flex-col">
                <span className="text-base font-forte">{nomeDeiMesi(ora.mesi.filter((m) => i.parti.some((p) => p.meseId === m.id)).map((m) => m.mese))}</span>
                <span className={`${aiuto} wrap-anywhere`}>
                  da {i.chi}, {ilGiorno(i.giorno)}
                </span>
              </span>
              <span className="text-base font-forte whitespace-nowrap tabular-nums">{euro(i.parti.reduce((somma, p) => somma + p.importo, 0))}</span>
            </span>
          </label>
        ))}
        {aMano && <p className={`${daControllare} mt-3`}>{aMano}</p>}
      </fieldset>

      {righe.length > 0 && (
        <fieldset disabled={fermo} aria-label="Il conto" className="flex min-w-0 flex-col gap-4 border-t border-linea-leggera pt-4">
          {righe.map((r) => (
            <Mese
              key={r.id}
              riga={r}
              ora={ora}
              conNetto={righe.length > 1}
              correzione={scritti.correzioni[r.id]}
              correggi={(nuova) => {
                scrivi({ correzioni: nuova ? { ...scritti.correzioni, [r.id]: nuova } : Object.fromEntries(Object.entries(scritti.correzioni).filter(([mese]) => mese !== r.id)) });
              }}
              campo={campo}
            />
          ))}
          <div role="status" className="flex flex-col gap-1 border-t border-linea pt-4">
            <p className="text-base">
              Da consegnare a <span className="font-forte wrap-anywhere">{ora.chi}</span>
            </p>
            {netto === null ? (
              <p className="text-titolo text-ambra">Da calcolare</p>
            ) : (
              <Importo testo={euro(netto)}>
                <span className="text-base text-testo-secondario">{conIlMezzo(mezzo)}</span>
              </Importo>
            )}
            {righe.length > 1 && compenso ? (
              <p className={`${aiuto} tabular-nums`}>
                {euro(incassato)} meno il compenso di ƎE, {euro(compenso)}
              </p>
            ) : null}
          </div>
        </fieldset>
      )}

      {righe.length > 0 && netto !== null && (
        <fieldset disabled={fermo} aria-describedby="mezzo-aiuto" className="flex min-w-0 flex-col border-t border-linea-leggera pt-4">
          <legend className="float-left pb-1 text-sezione">Come li consegni</legend>
          <div className="clear-both flex flex-wrap gap-x-8">
            {MEZZI.map(([valore, etichettaDelMezzo]) => (
              <label key={valore} className={scelta}>
                <input
                  type="radio"
                  name="mezzo"
                  value={valore}
                  checked={mezzo === valore}
                  disabled={soloBonifico && valore === "contanti"}
                  onChange={() => {
                    setScelto(valore);
                  }}
                  className={pallino}
                />
                <span className={soloBonifico && valore === "contanti" ? "text-testo-secondario" : undefined}>
                  {etichettaDelMezzo}
                  {ora.preferenza && valore === preferito(ora.preferenza) && <span className="text-testo-secondario">, come preferisce</span>}
                </span>
              </label>
            ))}
          </div>
          <p id="mezzo-aiuto" className={`${aiuto} wrap-anywhere`}>
            {soloBonifico
              ? inParole({ perche: "contanti", giaOggi: ora.contantiOggi }, ora.chi)
              : ora.preferenza && mezzo !== preferito(ora.preferenza) && `Vale solo per questa volta: ${ora.chi} continua a preferire ${conBonifico ? "l'agenzia" : "il bonifico"}.`}
          </p>
        </fieldset>
      )}

      {!senzaRegola && conBonifico && <ContoDiChiRiceve ora={ora} />}

      {conFattura && (
        <div className="flex min-w-0 flex-col gap-2 border-t border-linea-leggera pt-4">
          <label htmlFor="fattura" className="text-sezione">
            Fattura del compenso
          </label>
          <input
            {...campo("fattura", scritti.fattura, (fattura) => {
              scrivi({ fattura });
            }, "fattura-aiuto")}
            disabled={fermo}
            maxLength={LUNGHEZZA_DELLA_FATTURA}
            className={`${campoDiTesto} max-w-xs`}
          />
          <p id="fattura-aiuto" className={aiuto}>
            Il numero, per esempio 12/2027.
          </p>
        </div>
      )}

      {!senzaRegola && conBonifico && (
        <ContabileDellaConsegna
          contabile={delBonifico}
          netto={netto}
          chi={ora.chi}
          sparita={sparita}
          descritto={motivo !== null && daCorreggere === "contabile" ? "perche-spento" : null}
        />
      )}

      {!senzaRegola && !conBonifico && (
        <fieldset disabled={fermo} aria-labelledby="chi-ritira" className="group/delega flex min-w-0 flex-col gap-4 border-t border-linea-leggera pt-4">
          <div className="flex flex-col gap-1">
            <p id="chi-ritira" className="text-sezione">
              Chi ritira
            </p>
            <p className="text-base wrap-anywhere">
              {scritti.altraPersona && "Un'altra persona, al posto di "}
              {ora.rappresentante ? `${ora.rappresentante.chi}, che rappresenta ${ora.chi}` : ora.societaId ? inParole({ perche: "rappresentante" }, ora.chi) : ora.chi}
            </p>
          </div>
          <label className="flex min-h-11 items-start gap-3">
            <input
              type="checkbox"
              name="altra-persona"
              value="si"
              checked={scritti.altraPersona}
              onChange={(evento) => {
                scrivi({ altraPersona: evento.target.checked });
              }}
              aria-describedby="altra-persona-aiuto"
              className="size-6 shrink-0 accent-rame"
            />
            <span className="flex min-w-0 flex-col">
              <span className={etichetta}>Ritira un&apos;altra persona</span>
              <span id="altra-persona-aiuto" className={`${aiuto} wrap-anywhere`}>
                Con una delega scritta di {ora.rappresentante?.chi ?? ora.chi}. Vale per un ritiro solo.
              </span>
            </span>
          </label>
          <div className="hidden flex-col gap-4 group-has-[[name=altra-persona]:checked]/delega:flex laterale:flex-row laterale:flex-wrap">
            <div className="flex min-w-0 flex-col gap-2 laterale:flex-[2_1_14rem]">
              <label htmlFor="nome" className={etichetta}>
                Nome e cognome di chi ritira
              </label>
              <input
                {...campo("nome", scritti.nome, (nome) => {
                  scrivi({ nome });
                })}
                maxLength={LUNGHEZZA_DI_CHI_RITIRA}
              />
            </div>
            <div className="flex min-w-0 flex-col gap-2 laterale:flex-[1_1_11rem]">
              <label htmlFor="delega-del" className={etichetta}>
                Data della delega
              </label>
              <input
                {...campo("delega-del", scritti.delegaDel, (delegaDel) => {
                  scrivi({ delegaDel });
                })}
                type="date"
                min={ora.rappresentante?.dal}
                max={oggi}
              />
            </div>
            <label className="flex min-h-11 basis-full items-start gap-3">
              <input
                {...delModulo("controllata", "")}
                type="checkbox"
                value="si"
                checked={scritti.controllata}
                onChange={(evento) => {
                  scrivi({ controllata: evento.target.checked });
                }}
                className="size-6 shrink-0 accent-rame"
              />
              <span className="text-base">Ho controllato la delega e il documento d&apos;identità</span>
            </label>
          </div>
        </fieldset>
      )}

      {fermo ? (
        <Controllo cosa="la consegna è registrata" />
      ) : (
        <div ref={esito} className="flex flex-col gap-3">
          {nonRegistrata && !daUnAltro && (
            <Riquadro
              id="non-registrato"
              testo={intanto ? `Non è registrata, e intanto è cambiato ${intanto}: ricontrolla prima di registrare.${altroConto(ora, nonRegistrata) ? ` ${CONTROLLA_LA_CONTABILE}` : ""}` : "Non è registrata: riprova. La rete si è interrotta prima che arrivasse."}
            />
          )}
          {!conJavaScript && motivo && <Riquadro id="perche-spento" testo={motivo} />}
          <div
            className={filaDelFoglio}
            onClickCapture={(evento) => {
              if (troppoPresto(evento)) evento.preventDefault();
            }}>
            <div className="flex flex-col laterale:flex-1">
              <PulsanteConPerche
                id="perche-spento"
                testo={nonRegistrata && !intanto ? "Riprova" : "Registra la consegna"}
                perche={conJavaScript ? motivo : null}
                occupato={occupato}
              />
              {senzaRegola && (
                <Link to={`${casa}?foglio=compenso`} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
                  Aggiungi la regola del compenso
                </Link>
              )}
            </div>
            <div className="flex flex-col laterale:flex-1">
              <Link to={casa} className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none`}>
                Annulla
              </Link>
            </div>
          </div>
        </div>
      )}
    </Form>
  );
}

type Correzione = CampiDellaConsegna["correzioni"][string];

// Il conto di un mese: incassato, compenso e, se i mesi sono più d'uno, quanto resta. Il compenso è già calcolato; se la
// fattura ha un'altra cifra si corregge qui, solo per questo mese, con il motivo.
function Mese({
  riga: r,
  ora,
  conNetto,
  correzione,
  correggi,
  campo,
}: {
  riga: RigaDellaConsegna;
  ora: DaConsegnare;
  conNetto: boolean;
  correzione: Correzione | undefined;
  correggi: (nuova: Correzione | null) => void;
  campo: (nome: string, valore: string, cambia: (scritto: string) => void, descritto?: string) => object;
}) {
  const regola = regolaCompleta(ora.regola);
  const delMese = ora.mesi.find((m) => m.id === r.id);
  const { prima = { incassato: 0, preso: 0 } } = delMese ?? {};
  const mese = meseDi(r.mese);
  const { compenso: scritto = importoScritto(r.calcolato), motivo = "" } = correzione ?? {};
  return (
    <section aria-label={nomeDeiMesi([r.mese])} className="group/mese flex flex-col gap-2">
      <h2 className="text-base font-forte">{nomeDeiMesi([r.mese])}</h2>
      <dl className="flex flex-col gap-1 tabular-nums">
        <div className={rigaDelConto}>
          <dt>Incassato</dt>
          <dd className="whitespace-nowrap">{euro(r.incassato)}</dd>
        </div>
        <div className={rigaDelConto}>
          <dt className="flex min-w-0 flex-[1_1_10rem] flex-col">
            Compenso di ƎE
            <span className={aiuto}>
              {!ora.trattenuto ? "non si trattiene dal canone" : regola ? regolaInParole(regola) : "manca la regola"}
              {prima.incassato > 0 && ora.trattenuto && `: di ${mese}, ${euro(prima.preso)} già contati`}
            </span>
          </dt>
          <dd className="whitespace-nowrap">
            {r.compenso !== null ? ilCompenso(ora.trattenuto, r.compenso) : <span className="text-ambra">{regola ? "da correggere" : "da inserire"}</span>}
          </dd>
        </div>
        {conNetto && r.compenso !== null && (
          <div className={`${rigaDelConto} font-forte`}>
            <dt>Da consegnare</dt>
            <dd className="whitespace-nowrap">{euro(r.incassato - r.compenso)}</dd>
          </div>
        )}
      </dl>
      {delMese && vaControllatoIlCompenso(ora, delMese, r.calcolato) && correzione === undefined && (
        <p className={daControllare}>{maiuscola(mese)} è un mese da prima di Connetto: se il suo compenso era già stato trattenuto, correggilo qui sotto.</p>
      )}
      {ora.trattenuto && regola && (
        <>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="correggi"
              value={r.id}
              checked={correzione !== undefined}
              onChange={(evento) => {
                correggi(evento.target.checked ? { compenso: importoScritto(r.calcolato), motivo: "" } : null);
              }}
              className="size-6 shrink-0 accent-rame"
            />
            <span className="text-base">Il compenso di {mese} in fattura è diverso</span>
          </label>
          <div className="hidden flex-col gap-4 group-has-[[name=correggi]:checked]/mese:flex laterale:flex-row laterale:flex-wrap">
            <div className="flex min-w-0 flex-col gap-2 laterale:flex-[1_1_9rem]">
              <label htmlFor={`compenso-${r.id}`} className={etichetta}>
                Compenso in fattura (€)
              </label>
              <input
                {...campo(`compenso-${r.id}`, scritto, (compenso) => {
                  correggi({ compenso, motivo });
                })}
                inputMode="decimal"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-2 laterale:flex-[2_1_14rem]">
              <label htmlFor={`motivo-${r.id}`} className={etichetta}>
                Perché
              </label>
              <input
                {...campo(`motivo-${r.id}`, motivo, (nuovo) => {
                  correggi({ compenso: scritto, motivo: nuovo });
                }, `motivo-${r.id}-aiuto`)}
                maxLength={LUNGHEZZA_DEL_MOTIVO}
              />
              <p id={`motivo-${r.id}-aiuto`} className={aiuto}>
                Vale solo per {mese}. Si stampa sulla ricevuta: lo legge anche chi ritira.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

const COME_SI_STAMPA = "Si aprono in un'altra scheda: da lì premi Stampa, senza fronte-retro.";

function Registrata({ consegna: c, appena, casa, oggi }: { consegna: ConsegnaRegistrata; appena: boolean; casa: string; oggi: string }) {
  // Il fuoco va sul titolo della pagina nuova, e lo screen reader legge l'esito (DESIGN.md, «Annunci e fuoco»).
  const titolo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titolo.current?.focus();
  }, []);
  // «Torna alla coda» compare con la pagina: il secondo di due tocchi su «Registra» porterebbe via chi non l'ha ancora letta (sessione 7m).
  const daVedere = useTuttoDaVedere(undefined, useDaUnaPagina());
  const { ricevuta } = c;
  const conBonifico = c.mezzo === "bonifico";
  const numero = ricevuta && numeroDellaRicevuta(ricevuta);
  const file = ricevuta && `/lavoro/ricevute/${ricevuta.id}`;
  return (
    <div onClickCapture={daVedere} className={conIlFoglio}>
      <section aria-labelledby="registrata" className={cartaDelModulo}>
        <div className="flex flex-col gap-3">
          <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-verde-fondo text-verde">
            <Icona nome="spunta" spessa className="size-6" />
          </span>
          <h1 ref={titolo} id="registrata" tabIndex={-1} className="text-titolo outline-offset-4 wrap-anywhere">
            Consegna registrata{numero && ` · ricevuta ${numero}`}
          </h1>
          <p className="text-base text-testo-secondario wrap-anywhere">
            {c.chi} · {indirizzoBreve(c)}
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Importo testo={euro(c.importo)}>
            <span className="text-base text-testo-secondario">{conIlMezzo(c.mezzo)}</span>
          </Importo>
          <p className="text-base wrap-anywhere">{chiHaRitirato(c, appena)}</p>
          {conBonifico && <p className="text-base font-forte wrap-anywhere">{statoDelBonifico(c, oggi)}</p>}
          <p className={`${aiuto} wrap-anywhere`}>{maiuscola(`registrata da ${c.da} ${quandoRegistrato(c.il, oggi)}.`)}</p>
        </div>
        {/* Prima del conto: con più mesi il pulsante uscirebbe dallo schermo. */}
        {file && conBonifico && (
          <div className="flex flex-col items-start gap-3 border-t border-linea pt-6">
            <h2 className="text-sezione">{c.conferma ? "La contabile" : "Adesso tocca a chi riceve"}</h2>
            {!c.conferma && (
              <p className={`${aiuto} wrap-anywhere`}>
                Niente da stampare o da far firmare: {c.rappresentante ? `chi rappresenta ${c.chi}` : c.chi} trova in Connetto la contabile e la ricevuta, e preme «Ricevuto» quando vede i soldi sul conto. Se non entra in Connetto, dagliele tu: la ricevuta è in «Apri la copia in PDF», qui sotto.
              </p>
            )}
            <a href={`${file}/contabile.pdf`} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
              Apri la contabile
            </a>
          </div>
        )}
        {file && !conBonifico && !appena && (
          <div className="flex flex-col items-start gap-3 border-t border-linea pt-6">
            <h2 className="text-sezione">Le due copie</h2>
            <p className={`${aiuto} wrap-anywhere`}>Firmate, una va a {c.ritira} e l&apos;altra resta in agenzia. Se ne manca una si stampano di nuovo: il numero non cambia.</p>
            <a href={`${file}/foglio.pdf`} target="_blank" rel="noopener" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
              Stampa di nuovo le due copie
            </a>
            <p className={aiuto}>{COME_SI_STAMPA}</p>
          </div>
        )}
        {file && !conBonifico && appena && (
          <div className="flex flex-col gap-4 border-t border-linea pt-6">
            <h2 className="text-sezione">Adesso, sulle due copie</h2>
            <ol className="flex flex-col gap-4">
              <Passo n={1} conPulsante>
                <a href={`${file}/foglio.pdf`} target="_blank" rel="noopener" className={`${principaleNelFoglio} ${comeCollegamento} laterale:flex-none`}>
                  Stampa le due copie
                </a>
                <span className={aiuto}>{COME_SI_STAMPA}</span>
              </Passo>
              <Passo n={2}>Firma per ƎE, su tutte e due.</Passo>
              <Passo n={3}>
                Consegna {euro(c.importo)} a {c.ritira} e fai firmare per ricevuta, su tutte e due.
              </Passo>
              <Passo n={4}>Una copia va a {c.ritira}, l&apos;altra resta in agenzia.</Passo>
            </ol>
          </div>
        )}
        <div className="flex flex-col gap-1 border-t border-linea pt-6">
          <h2 className="text-sezione">Il conto</h2>
          <ul className="flex flex-col">
            {c.parti.map((p) => (
              <li key={p.mese} className="flex flex-col gap-1 border-t border-linea-leggera py-3 tabular-nums first:border-t-0">
                <span className="text-base font-forte">{nomeDeiMesi([p.mese])}</span>
                <span className={rigaDelConto}>
                  <span>Incassato</span> <span className="whitespace-nowrap">{euro(p.incassato)}</span>
                </span>
                <span className={rigaDelConto}>
                  <span>Compenso di ƎE</span> <span className="whitespace-nowrap">{ilCompenso(c.trattenuto, p.compenso)}</span>
                </span>
                {p.motivo && (
                  <span className={`${aiuto} wrap-anywhere`}>
                    Il calcolo dava {euro(p.calcolato)}. Perché: {p.motivo}
                  </span>
                )}
              </li>
            ))}
            {c.fattura && <li className="border-t border-linea-leggera py-3 text-base wrap-anywhere">Fattura del compenso n. {c.fattura}</li>}
            {file ? (
              <li>
                <a href={`${file}/ricevuta.pdf`} target="_blank" rel="noopener" className="flex min-h-11 items-center self-start text-secondario font-forte text-rame underline underline-offset-4">
                  Apri la copia in PDF
                </a>
                {c.conferma && (
                  <a
                    href={`${file}/ricevuta-inviata.pdf`}
                    target="_blank"
                    rel="noopener"
                    className="flex min-h-11 items-center self-start text-secondario font-forte text-rame underline underline-offset-4"
                  >
                    Apri quella di prima del «Ricevuto»
                  </a>
                )}
              </li>
            ) : (
              <li className={aiuto}>Quando è stata registrata, Connetto non faceva ancora la ricevuta della consegna: non c&apos;è un foglio da stampare.</li>
            )}
          </ul>
        </div>
        <div className={filaDelFoglio}>
          <Link to="/lavoro/coda" className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Torna alla coda
          </Link>
          <Link to={casa} className={`${secondarioNelFoglio} ${comeCollegamento}`}>
            Torna alla casa
          </Link>
        </div>
      </section>
      {file && <IlFoglio salvata a={`${file}/anteprima.png`} didascalia={`Ricevuta della consegna ${numero ?? ""}${appena && !conBonifico ? ", da firmare" : ""}`} testo={`Il foglio della ricevuta della consegna ${numero ?? ""}`} />}
    </div>
  );
}
