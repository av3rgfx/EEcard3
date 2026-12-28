import { useState } from "react";
import { data, Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { campoDiTesto, cartaDelModulo as carta, comeCollegamento, filaDelFoglio, pallino, PulsanteConPerche, Riquadro, scelta, secondarioNelFoglio, useFuocoSullErrore, useIlTempoDiVederla } from "../componenti.tsx";
import { conIlPunto } from "../clienti/giorni.ts";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { dalGiorno, ilGiorno } from "../guardiano/parole.ts";
import { BASI_AMMESSE, campiDiChiLavora, COME_LO_DICE, cosaImpedisceLArrivo, forseGiaConfermati, impedimentoInParole, leggiLaVerifica, paginaDellArrivo, soldiPerEE, type CampiDiChiLavora, type VerificaScritta } from "../lavoro/arrivo.ts";
import { ArrivoRegistrato, titoloDellArrivo } from "../lavoro/arrivo-registrato.tsx";
import { arrivoDaScrivere, registraLArrivo, type GiaScritto, type PaginaDellArrivo } from "../lavoro/arrivo.server.ts";
import { mancheranno, primoGiornoDArrivo } from "../lavoro/bonifico.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { euro, leggiImporto } from "../lavoro/importi.ts";
import { giaPagato, giaScritto, inAnticipo, manca } from "../lavoro/incasso.ts";
import { inElenco, type DovePaga } from "../lavoro/incarico.ts";
import { MesiDaSpuntare, Niente, valoreDi } from "../lavoro/modulo-dell-incasso.tsx";
import { GiaScritti, SonoAltriSoldi } from "../lavoro/soldi-gia-scritti.tsx";
import { Telaio } from "../lavoro/telaio.tsx";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { Controllo, inviaUnaVolta, rileggiDopoUnRifiuto, useConJavaScript, useControllo, useUnInvioSolo } from "../lavoro/una-volta-sola.tsx";
import type { Route } from "./+types/lavoro-arrivo";

// «Soldi arrivati a Marta Ferri» (pezzo 7, sessione 7f; PRODUCT.md §7, regola 13, e §10.3; schermata 12 di docs/schermate/7-revisione/;
// DESIGN.md, «Testi e forme dell'agente nella sessione 7f»): ƎE scrive al posto di chi ha ricevuto i soldi, che può non entrare mai in
// Connetto, e dice su che cosa si è basata. Come «Registra il bonifico»: il numero del modulo sta nell'indirizzo, e lo stesso indirizzo
// mostra la conferma. Né la base né «è arrivato tutto» sono già segnati: li dice chi scrive. Le regole sono in arrivo.ts e arrivo.server.ts.

const NIENTE_CACHE = { "Cache-Control": "no-store" };
export const headers = () => NIENTE_CACHE;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [{ title: `${caricato.registrato ? titoloDellArrivo(caricato.registrato) : `Soldi arrivati a ${caricato.daScrivere.aChi}`} · Connetto` }];
}

function daIndirizzo(request: Request, casaId: string) {
  const q = new URL(request.url).searchParams;
  return { casaId, locazioneId: q.get("locazione") ?? "", aChiId: q.get("a") ?? "", modulo: q.get("modulo") ?? "" };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const di = daIndirizzo(request, params.casa);
  if (di.modulo === "") throw redirect(paginaDellArrivo({ ...di, modulo: crypto.randomUUID() }), { headers: NIENTE_CACHE });
  // La pagina chiede com'è andata mentre si sta ancora registrando: «richiedi fra poco» (useControllo).
  if (request.method === "HEAD" && siStaRegistrando(di.modulo)) throw new Response(null, { status: 503, headers: NIENTE_CACHE });
  const oggi = oggiARoma();
  const pagina = await arrivoDaScrivere(accesso.db, chi, di, oggi);
  if (!pagina) nonTrovata();
  return data({ ...pagina, ...di, operatore, oggi }, { headers: NIENTE_CACHE });
}

// Le stesse frasi di «Registra il bonifico»: chi, quando, quanto, e la ricevuta se i soldi sono arrivati a ƎE.
const comeScritto = ({ ricevuta, aChi, chi, ...g }: GiaScritto) => (aChi === null ? { ...g, chi: chi ?? "ƎE", aChi: undefined, ...(ricevuta ?? { numero: null, anno: Number(g.il.slice(0, 4)), carta: null, blocchetto: null }) } : { ...g, aChi, chi });

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const di = daIndirizzo(request, params.casa);
  const campi = campiDiChiLavora(await request.formData());
  const oggi = oggiARoma();
  const { mesi, visti, incarico, rappresentante, verifica, quanto } = campi;
  // «Tutto» è la somma di ciò che la pagina mostrava; senza una scelta la cifra manca, e il server lo dice.
  const importo = quanto === "tutto" ? {} : { importo: quanto === "meno" ? campi.importo : "" };
  const esito = await registraLArrivo(accesso.db, { operatore: chi, verifica }, di, { mesi, visti, incarico, rappresentante, ...importo });
  switch (esito.esito) {
    case "registrato":
      return redirect(paginaDellArrivo(di));
    case "non-trovata":
      return nonTrovata();
    case "gia-pagato":
      return data({ esito: "gia-pagato" as const, campi, testi: esito.mesi.map((m) => giaPagato(comeScritto(m), oggi)) }, { status: 409 });
    case "cambiato":
      return data({ esito: "cambiato" as const, campi, testi: esito.mesi.map((m) => giaScritto(comeScritto(m), oggi)) }, { status: 409 });
    case "incarico-cambiato":
      return data({ esito: "incarico-cambiato" as const, campi, dove: esito.dove, aChi: esito.aChi }, { status: 409 });
    case "rappresentante-cambiato":
      return data({ esito: "rappresentante-cambiato" as const, campi, chi: esito.chi }, { status: 409 });
    default:
      return data({ esito: esito.esito, campi }, { status: esito.esito === "impedito" ? 400 : 409 });
  }
}

export async function clientAction({ request, serverAction }: Route.ClientActionArgs) {
  const campi = campiDiChiLavora(await request.clone().formData());
  const esito = await inviaUnaVolta(serverAction);
  // Senza risposta si tiene ciò che Sara ha scritto: come lo sa, e il giorno, non si rileggono dal server.
  return esito.esito === "incerto" ? { ...esito, campi } : esito;
}

export const shouldRevalidate = rileggiDopoUnRifiuto;

export default function Arrivo() {
  const pagina = useLoaderData<typeof loader>();
  const torna = `/lavoro/case/${pagina.casaId}`;
  return (
    <Telaio operatore={pagina.operatore} scheda="case">
      {pagina.registrato ? <ArrivoRegistrato arrivo={pagina.registrato} torna={torna} oggi={pagina.oggi} /> : <DaScrivere pagina={pagina.daScrivere} locazioneId={pagina.locazioneId} societaId={pagina.aChiId} torna={torna} oggi={pagina.oggi} />}
    </Telaio>
  );
}

const DOVE_VA_ADESSO = (dove: DovePaga | null, aChi: string | null) =>
  dove === "bonifico-proprietario" ? `con bonifico sul conto di ${aChi ?? "chi possiede"}` : dove === "bonifico-ee" ? "con bonifico sul conto di ƎE" : dove === "agenzia" ? "in agenzia" : "in un altro modo";

const righeDi = (scritti: PaginaDellArrivo["scritti"], aChi: string, oggi: string) => scritti.map((s) => ({ id: s.id, importo: s.importo, ...soldiPerEE(s, { aChi, oggi }) }));

type DiPagina = { pagina: PaginaDellArrivo; locazioneId: string; societaId: string; torna: string; oggi: string };
function DaScrivere({ pagina, locazioneId, societaId, torna, oggi }: DiPagina) {
  const risposta = useActionData<typeof action>();
  const invio = useControllo(risposta);
  const avviso = useFuocoSullErrore<HTMLDivElement>(risposta);
  // Questa pagina compare dov'era il pulsante che la apre, e una risposta sposta tutto sotto il dito: il secondo di due tocchi veloci
  // cadrebbe su una scelta, che qui dice che cosa è stato verificato. Per un momento non ascolta niente.
  const troppoPresto = useIlTempoDiVederla(risposta);
  const { aChi, mesi, incarico, dal, al } = pagina;
  // Quando i mesi cambiano il modulo riparte, ma ciò che Sara ha scritto resta.
  const [inviati, setInviati] = useState(risposta?.campi ?? null);
  if (risposta && risposta.campi !== inviati) setInviati(risposta.campi);
  const quando = al && al < oggi ? `affitto finito ${ilGiorno(al)}` : dal && dal > oggi ? `affitto ${dalGiorno(dal)}` : null;
  const altrove = incarico.dove !== "bonifico-proprietario" || incarico.aChi !== aChi;
  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-titolo wrap-anywhere">Soldi arrivati a {aChi}</h1>
        <p className="text-base text-testo-secondario wrap-anywhere">
          {indirizzoBreve(pagina)}
          {pagina.inquilini.length > 0 && ` · ${inElenco(pagina.inquilini)}`}
          {quando && ` · ${quando}`}
        </p>
      </div>
      <div
        ref={avviso}
        className={carta}
        onClickCapture={(evento) => {
          if (!troppoPresto(evento)) return;
          evento.preventDefault();
          evento.stopPropagation();
        }}
      >
        {risposta?.esito === "gia-pagato" && (
          <div role="alert" tabIndex={-1} data-fuoco-errore="" className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 outline-offset-2">
            {risposta.testi.map((t) => (
              <p key={t} className="text-base text-ambra wrap-anywhere">
                {t}
              </p>
            ))}
            <p className="text-base">Quello che hai scritto adesso non è registrato. Se sono gli stessi soldi, non devi fare altro.</p>
          </div>
        )}
        {risposta?.esito === "cambiato" && (
          <Riquadro id="cambiato" testo={`Intanto quanto manca è cambiato, e non è registrato niente. ${[...risposta.testi, "Qui sotto ci sono le cifre di adesso: ricontrolla prima di registrare."].join(" ")}`} />
        )}
        {risposta?.esito === "incarico-cambiato" && (
          <Riquadro id="incarico-cambiato" testo={`${conIlPunto(`Intanto l'incarico di questa casa è cambiato: adesso si paga ${DOVE_VA_ADESSO(risposta.dove, risposta.aChi)}`)} Non è registrato niente: ricontrolla prima di registrare.`} />
        )}
        {risposta?.esito === "rappresentante-cambiato" && <Riquadro id="rappresentante-cambiato" testo={`Adesso ${aChi} è rappresentata da ${risposta.chi}. Non è registrato niente: ricontrolla chi te l'ha detto.`} />}
        {risposta?.esito === "senza-rappresentante" && <Riquadro id="senza-rappresentante" testo={`Oggi nessuno rappresenta ${aChi}, e nessuno può averlo detto. Non è registrato niente: serve l'estratto conto.`} />}
        <p className="border-b border-linea-leggera pb-4 text-base wrap-anywhere">
          Il bonifico è andato sul <span className="font-forte">conto di {aChi}</span>: ƎE non lo incassa, non fa ricevuta e non ha niente da consegnare.
          {altrove && ` L'incarico adesso dice che si paga ${DOVE_VA_ADESSO(incarico.dove, incarico.aChi)}: qui ci sono solo i mesi di prima.`}
        </p>
        {mesi.length === 0 ? (
          <>
            <Niente
              torna={{ a: torna, testo: "Torna alla casa" }}
              titolo="Nessun mese da pagare"
              testo={`${pagina.haMesi ? `I mesi che possono essere arrivati a ${aChi} sono tutti pagati.` : `Per questo affitto non c'è un mese che può essere arrivato a ${aChi}.`} Se sono arrivati altri soldi non scriverli ancora: segnalo fuori da Connetto e avvisa chi segue la casa.`}
            />
            <GiaScritti righe={righeDi(pagina.scritti, aChi, oggi)} perChi={`sul conto di ${aChi} per questa casa`} />
          </>
        ) : (
          <Modulo
            key={[...mesi.map(valoreDi), pagina.rappresentante?.id].join()}
            pagina={pagina}
            locazioneId={locazioneId}
            societaId={societaId}
            torna={torna}
            oggi={oggi}
            campi={inviati}
            respinto={risposta?.esito ?? null}
            invio={invio}
          />
        )}
      </div>
    </>
  );
}

const NIENTE_SCRITTO: VerificaScritta = { base: "", come: "", accreditato: "" };

function Modulo({
  pagina: { aChi, societa, rappresentante, incarico, mesi, scritti },
  locazioneId,
  societaId,
  torna,
  oggi,
  campi,
  respinto,
  invio,
}: DiPagina & { campi: CampiDiChiLavora | null; respinto: string | null; invio: ReturnType<typeof useControllo> }) {
  // Il più vecchio è già spuntato; il mese che viene mai. Dopo un rifiuto restano solo le spunte dei mesi che hanno ancora la stessa
  // cifra, e «è arrivato tutto» solo se sono ancora tutti: tutto, adesso, sarebbe un'altra somma.
  const valori = mesi.map(valoreDi);
  const [spuntati, setSpuntati] = useState(() => (campi ? valori.filter((v) => campi.mesi.includes(v)) : mesi.filter((m) => !inAnticipo(m, oggi)).slice(0, 1).map(valoreDi)));
  const scelti = mesi.filter((m) => spuntati.includes(valoreDi(m)));
  const totale = scelti.reduce((somma, m) => somma + manca(m), 0);
  const [quanto, setQuanto] = useState(campi && (campi.quanto === "meno" || campi.mesi.every((m) => valori.includes(m))) ? campi.quanto : "");
  const [scritto, setScritto] = useState(campi?.importo ?? "");
  const letto = leggiImporto(scritto);
  const importo = quanto === "tutto" ? totale : quanto === "meno" && "centesimi" in letto ? letto.centesimi : null;
  // La base della verifica: mai una già segnata. Cambiandola si svuota ciò che era scritto per l'altra; e se la società la rappresenta un
  // altro, chi l'ha detto si sceglie di nuovo.
  const nessuno = societa && !rappresentante;
  const basi = BASI_AMMESSE.filter((b) => b !== "detto" || !nessuno);
  const [verifica, setVerifica] = useState(campi && campi.rappresentante === (rappresentante?.id ?? "") ? campi.verifica : NIENTE_SCRITTO);
  const scriviLaVerifica = (cambia: Partial<VerificaScritta>) => {
    setVerifica({ ...verifica, ...cambia });
  };
  const letta = leggiLaVerifica(verifica, oggi);
  // La domanda «sono altri soldi?» vale per le righe che si vedono: se cambiano, la spunta si rimette.
  const [visti, setVisti] = useState<readonly string[]>(campi?.visti ?? []);
  const forse = forseGiaConfermati(scritti, { locazioneId, mesi: scelti.map((m) => m.mese), importo, accreditato: letta.verifica?.accreditato ?? null, oggi });
  const risposto = forse.every((s) => visti.includes(s.id));
  const impedimento = cosaImpedisceLArrivo({ mesi: scelti, importo, verifica: letta, daGuardare: !risposto });
  const resta = quanto === "meno" && importo && importo > 0 && scelti.length > 0 ? mancheranno(importo, scelti, true) : null;

  // Senza JavaScript decide il server, e il motivo torna scritto.
  const conJavaScript = useConJavaScript();
  const motivo = impedimento && (conJavaScript || campi) ? impedimentoInParole(impedimento, { aChi, quanto }) : null;
  const dellImporto = quanto === "meno" && (impedimento?.perche === "importo" || impedimento?.perche === "troppo");
  const delGiorno = impedimento?.perche === "giorno-d-arrivo" || impedimento?.perche === "giorno-futuro" || impedimento?.perche === "giorno-lontano";
  const [controllo] = invio;
  const { occupato, esito, onSubmit } = useUnInvioSolo(invio);
  const fermo = controllo === "controllo";
  const chiLHaDetto = rappresentante && societa ? `${rappresentante.nome}, che rappresenta ${aChi}` : aChi;
  // «key={verifica.base}», più sotto: a ogni cambio di base il campo del giorno riparte vuoto. Una data lasciata a metà React non la vede, e in
  // un campo nascosto il browser non manda il modulo senza poter dire perché.
  const giorno = (nome: "arrivato" | "accreditato", base: string, aiuto: string) => ({
    id: nome,
    name: nome,
    type: "date",
    autoComplete: "off",
    min: primoGiornoDArrivo(oggi),
    max: oggi,
    value: verifica.base === base ? verifica.accreditato : "",
    onChange: (evento: { target: { value: string } }) => {
      scriviLaVerifica({ accreditato: evento.target.value });
    },
    "aria-invalid": verifica.base === base && delGiorno && (verifica.accreditato !== "" || campi !== null) ? (true as const) : undefined,
    "aria-describedby": [aiuto, motivo && delGiorno && "perche-spento"].filter(Boolean).join(" "),
    className: `${campoDiTesto} max-w-xs`,
  });

  return (
    <Form method="post" aria-label="Soldi arrivati" className="flex flex-col gap-6" onSubmit={onSubmit}>
      <input type="hidden" name="incarico" value={incarico.versione} />
      {rappresentante && <input type="hidden" name="rappresentante" value={rappresentante.id} />}
      <fieldset disabled={fermo} className="flex min-w-0 flex-col">
        <legend className="pb-1 text-sezione">Per quale mese</legend>
        <MesiDaSpuntare mesi={mesi} oggi={oggi} spuntati={spuntati} cambia={setSpuntati} />
      </fieldset>

      <fieldset disabled={fermo} className="group/quanto flex min-w-0 flex-col">
        <legend className="pb-1 text-sezione">Quanto è arrivato</legend>
        {(
          [
            // Senza JavaScript, con più mesi da spuntare, la somma scritta qui resterebbe quella di prima.
            ["tutto", totale > 0 && (conJavaScript || mesi.length === 1) ? `È arrivato tutto: ${euro(totale)}` : "È arrivato tutto"],
            ["meno", "È arrivato di meno"],
          ] as const
        ).map(([valore, testo]) => (
          <label key={valore} className={scelta}>
            <input
              type="radio"
              name="quanto"
              value={valore}
              checked={quanto === valore}
              onChange={() => {
                setQuanto(valore);
                if (valore === "tutto") setScritto("");
              }}
              className={pallino}
            />
            <span>{testo}</span>
          </label>
        ))}
        {/* I campi di una scelta si vedono quando è segnata, anche senza JavaScript. */}
        <div className="hidden flex-col gap-2 pt-2 group-has-[[value=meno]:checked]/quanto:flex">
          <label htmlFor="importo" className="text-base font-forte">
            Quanto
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
              className={`${campoDiTesto} max-w-40 tabular-nums`}
            />
            <span aria-hidden="true" className="text-base text-testo-secondario">
              €
            </span>
          </div>
          <p id="resta" role="status" className="text-base empty:hidden">
            {resta}
          </p>
        </div>
      </fieldset>

      <fieldset disabled={fermo} aria-describedby="come-lo-sai" className="group/base flex min-w-0 flex-col">
        <legend className="pb-1 text-sezione">Come lo sai</legend>
        <p id="come-lo-sai" className="pb-1 text-secondario text-testo-secondario wrap-anywhere">
          {nessuno ? (
            <>
              Oggi in Connetto nessuno rappresenta {aChi}, e nessuno può averlo detto: serve l&apos;estratto conto. Se la rappresenta qualcuno,{" "}
              <Link to={`/lavoro/societa/${encodeURIComponent(societaId)}`} className="inline-flex min-h-6 items-center font-forte text-rame underline underline-offset-4">
                aggiungilo nella sua pagina
              </Link>
              .
            </>
          ) : (
            "Resta scritto, e lo leggono anche chi possiede e chi abita la casa."
          )}
        </p>
        {basi.map((base) => (
          <label key={base} className={scelta}>
            <input
              type="radio"
              name="base"
              value={base}
              checked={verifica.base === base}
              onChange={() => {
                setVerifica({ ...NIENTE_SCRITTO, base });
              }}
              className={pallino}
            />
            <span className="min-w-0 wrap-anywhere">{base === "detto" ? `Me l'ha detto ${chiLHaDetto}` : "Ho visto l'estratto conto"}</span>
          </label>
        ))}
        {basi.includes("detto") && (
          <div className="hidden flex-col gap-4 pt-3 group-has-[[value=detto]:checked]/base:flex">
            <fieldset className="flex min-w-0 flex-col">
              <legend className="text-base font-forte">Come te l&apos;ha detto</legend>
              <div className="flex flex-wrap gap-x-8">
                {COME_LO_DICE.map(([come, testo]) => (
                  <label key={come} className={scelta}>
                    <input
                      type="radio"
                      name="come"
                      value={come}
                      checked={verifica.come === come}
                      onChange={() => {
                        scriviLaVerifica({ come });
                      }}
                      className={pallino}
                    />
                    <span>{testo}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-col gap-2">
              <label htmlFor="arrivato" className="text-base font-forte">
                Giorno in cui sono arrivati (facoltativo)
              </label>
              <input key={verifica.base} {...giorno("arrivato", "detto", "arrivato-aiuto")} />
              <p id="arrivato-aiuto" className="text-secondario text-testo-secondario">
                Solo se te l&apos;ha detto.
              </p>
            </div>
          </div>
        )}
        {basi.includes("estratto-conto") && (
          <div className="hidden flex-col gap-2 pt-3 group-has-[[value=estratto-conto]:checked]/base:flex">
            <p className="text-base wrap-anywhere">L&apos;estratto del conto di {aChi}, con la riga dei soldi arrivati. Si guarda e non si conserva.</p>
            <label htmlFor="accreditato" className="pt-2 text-base font-forte">
              Giorno dell&apos;accredito
            </label>
            <input key={verifica.base} {...giorno("accreditato", "estratto-conto", "accreditato-aiuto")} />
            <p id="accreditato-aiuto" className="text-secondario text-testo-secondario">
              Quello scritto sull&apos;estratto conto, non oggi.
            </p>
          </div>
        )}
      </fieldset>

      {forse.length > 0 ? (
        <SonoAltriSoldi domanda="Questi soldi sono già scritti?" righe={righeDi(forse, aChi, oggi)} risposto={risposto} rispondi={setVisti} fermo={fermo} />
      ) : (
        <GiaScritti righe={righeDi(scritti, aChi, oggi)} perChi={`sul conto di ${aChi} per questa casa`} />
      )}

      {fermo ? (
        <Controllo cosa="è registrato" />
      ) : (
        <div ref={esito} className="flex flex-col gap-3">
          {controllo === "non-registrato" && <Riquadro id="non-registrato" testo="Non è registrato: ricontrolla e riprova. La rete si è interrotta prima che arrivasse." />}
          {respinto === "altri-soldi" && !risposto && <Riquadro id="altri-soldi" testo="Non è registrato: ci sono già dei soldi scritti che potrebbero essere questi. Guardali qui sopra." />}
          {!conJavaScript && motivo && <Riquadro id="perche-spento" testo={motivo} />}
          <div className={filaDelFoglio}>
            {/* La cifra sta nel pulsante: chi cambia i mesi dopo aver detto «tutto» la rilegge prima di premere. */}
            <PulsanteConPerche id="perche-spento" testo={importo && !impedimento ? `Registra ${euro(importo)} arrivati` : "Registra i soldi arrivati"} perche={conJavaScript ? motivo : null} occupato={occupato} />
            <div className="flex flex-col laterale:flex-1">
              <Link to={torna} className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none`}>
                Annulla
              </Link>
            </div>
          </div>
        </div>
      )}
    </Form>
  );
}
