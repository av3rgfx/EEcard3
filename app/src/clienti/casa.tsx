import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import { Conferma, Importo, pulsantePrincipale, pulsanteSecondario, pulsanteSulFondo } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { DisegnoDellaCasa } from "../lavoro/disegno-della-casa.tsx";
import { unita } from "../lavoro/importi.ts";
import { ComeEAndata, RicevutoSulConto, useArrivo } from "./arrivo.tsx";
import type { CasaInPagina, DaFare, GruppoDiCase, LeCaseInPagina, SocietaInPagina, Soldi } from "./casa.ts";
import { collegamento, ConIlNumero } from "./chiama.tsx";
import { DatiDelBonifico } from "./dati-del-bonifico.tsx";
import { ComePreferisci, Ricevuto } from "./ricevuto.tsx";

// La casa dei clienti a inizio mese (sessione 4c; DESIGN.md, «Rifinitura delle schermate interne»): un solo riquadro in
// cima, con il disegno, il fatto del mese, gli importi e dove pagare; sotto, elenchi puliti. Le parole arrivano già
// scritte dal server (casa.ts).

// «canone 850,00 €» → «canone» e «850,00 €», per incolonnare gli importi.
const VOCE = /^(.*?)\s(\d.*)$/;

export function LaCasa({ casa, telefono, conLaTessera }: { casa: CasaInPagina; telefono: string | null; conLaTessera: boolean }) {
  // Con due ricevute nella pagina, spesso con lo stesso numero, ognuna dice di che cosa è (revisione della 6d).
  const daConfermare = casa.soldi.some((s) => s.bonifico?.conferma);
  const conLaConsegna = casa.soldi.some((s) => s.ricevuta) || casa.inAnticipo.some((p) => p.consegna);
  // «Ricevuto» dove il canone va sul suo conto (sessione 7e): dal giorno dopo la scadenza in alto, prima in fondo e più quieto.
  const arrivo = useArrivo(casa);
  const inAlto = casa.ricevuti.filter((r) => r.daFare);
  const ricevuti = (quali: CasaInPagina["ricevuti"]) => quali.map((r) => <RicevutoSulConto key={r.affitto} r={r} arrivo={arrivo} principale={r === inAlto[0] && !daConfermare} telefono={telefono} />);
  const comeEAndata = <ComeEAndata arrivo={arrivo} telefono={telefono} />;
  return (
    <>
      <div id="la-casa" className="flex flex-col rounded-riquadro bg-carta p-3 shadow-carta due-colonne:flex-row">
        {/* L'immagine come la foto di un annuncio, con l'indirizzo in un'etichetta. Sul telefono è una fascia bassa: il fatto
            del mese viene prima. L'etichetta sta nel flusso: col testo ingrandito cresce invece di coprire il disegno. */}
        <div className="flex shrink-0 flex-row-reverse items-end justify-between gap-2 rounded-interno bg-accento-fondo p-3 due-colonne:w-60 due-colonne:flex-col due-colonne:items-center">
          <DisegnoDellaCasa className="-my-2 size-22 shrink-0 due-colonne:my-auto due-colonne:size-48" />
          <p className="min-w-0 self-end rounded-carta bg-carta px-3 py-1 text-secondario font-forte wrap-anywhere due-colonne:self-start">{casa.indirizzo}</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 px-2 pt-4 pb-2 laterale:p-5">
          {casa.perLa && <p className="text-secondario text-testo-secondario wrap-anywhere">per {casa.perLa}</p>}
          {/* Il fatto del mese e quanto: una cosa sola, letta insieme. */}
          <div className="flex flex-col gap-2">
            {casa.occhiello && (
              <p className="flex items-center gap-2 text-secondario font-forte text-rame">
                <span aria-hidden="true" className="h-0.5 w-5 shrink-0 rounded-full bg-rame" />
                {casa.occhiello}
              </p>
            )}
            <h1 className="text-titolo text-balance wrap-anywhere">{casa.titolo}</h1>
            {casa.calma && (
              <p className="text-base">
                <ConIlNumero testo={casa.calma} telefono={telefono} />
              </p>
            )}
            {casa.totale && <Importo testo={casa.totale} />}
          </div>
          {casa.importi.length > 0 &&
            (casa.ruolo === "inquilino" && casa.importi.length > 1 ? (
              // Righe, non pastiglie: non si toccano, e in colonna si vede come si arriva al totale. Con una voce sola
              // l'importo è lo stesso del totale: resta la frase, senza ripetere la cifra in colonna.
              <ul className="flex flex-col border-y border-linea">
                {casa.importi.map((voce) => {
                  const [, nome = voce, quanto = ""] = VOCE.exec(voce) ?? [];
                  return (
                    <li key={voce} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-linea-leggera py-2 text-base last:border-b-0">
                      <span className="text-testo-secondario">{nome}</span> <span className="whitespace-nowrap tabular-nums">{quanto}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={`text-base tabular-nums ${casa.totale ? "text-testo-secondario" : ""}`}>{unita(casa.importi.join(" e "))}</p>
            ))}
          {/* Subito sotto le cifre che ha cambiato (sessione 5a). */}
          {casa.corretto && <p className="text-base wrap-anywhere">{casa.corretto}</p>}
          {casa.nota && <p className="text-secondario text-testo-secondario">{casa.nota}</p>}
          <Contabili quali={casa.contabili} telefono={telefono} />
          {/* Dove il canone va a chi possiede (sessione 7e): chi ha confermato, quando e quanto. Ciò che si è appena confermato lo dice già
              la conferma. */}
          {(casa.confermati.length > 0 || casa.ricevutaFirmata) && (
            <div className="flex flex-col gap-2">
              <Confermati quali={casa.confermati.filter((c) => c.id !== arrivo.registrato?.id)} telefono={telefono} />
              {casa.ricevutaFirmata && <p className="text-base wrap-anywhere">{casa.ricevutaFirmata}</p>}
            </div>
          )}
          {arrivo.inAlto && comeEAndata}
          {ricevuti(inAlto)}
          {/* Il canone è pagato; dove sono i soldi è un'altra cosa, e si legge a parte (PRODUCT.md §10.3). Ciò che si può già
              ritirare viene prima di ciò che deve ancora arrivare: spesso è la stessa cifra. */}
          {casa.soldi.length > 0 && (
            <section aria-labelledby="soldi" className="flex flex-col gap-3 rounded-interno border border-linea bg-tenue p-4">
              <h2 id="soldi" className="text-sezione">
                Dove sono i soldi
              </h2>
              {casa.soldi.map((soldi, n) => (
                // Un bonifico resta lo stesso dopo il «Ricevuto», anche se cambia posto: la conferma sta dov'era il pulsante.
                <ConIlConto key={soldi.bonifico?.id ?? `${String(n)}-${soldi.frase}`} {...soldi} telefono={telefono} />
              ))}
            </section>
          )}
          {casa.consegna && <ConIlConto {...casa.consegna} telefono={telefono} />}
          {/* L'arancione è uno solo: se c'è un «Ricevuto» da premere, è il suo. */}
          <Pagamenti pagamenti={casa.pagamenti} soloQui={!casa.dove && !daConfermare && inAlto.length === 0} conLaConsegna={conLaConsegna} telefono={telefono} />
          <Pagamenti pagamenti={casa.inAnticipo} soloQui={false} conLaConsegna={conLaConsegna} telefono={telefono} />
          <Confermati quali={casa.confermatiDiPrima} telefono={telefono} />
          {casa.mesiDiPrima.length > 0 && (
            <section aria-labelledby="di-prima" className="flex flex-col gap-1">
              <h2 id="di-prima" className="text-base font-forte">
                {casa.mesiDiPrima.length > 1 ? "Mesi di prima ancora aperti" : "Un mese di prima ancora aperto"}
              </h2>
              {casa.mesiDiPrima.map((m) => (
                <p key={m} className="text-base wrap-anywhere">
                  <ConIlNumero testo={unita(m)} telefono={telefono} />
                </p>
              ))}
            </section>
          )}
          {!arrivo.inAlto && comeEAndata}
          {ricevuti(casa.ricevuti.filter((r) => !r.daFare))}
          {/* In fondo: aperto, il suo «Salva» non sta accanto a un altro pulsante. */}
          {casa.preferenza && <ComePreferisci casa={casa.id} preferenza={casa.preferenza} ibanManca={casa.ibanManca} perLa={casa.perLa} telefono={telefono} />}
          {casa.prossimo && (
            <dl className="flex flex-col gap-1 border-t border-linea pt-4">
              <dt className="text-secondario text-testo-secondario">Prossimo pagamento</dt>
              <dd className="text-base font-forte">{unita(casa.prossimo)}</dd>
            </dl>
          )}
          {casa.dove && (
            <section aria-labelledby="dove" className="flex flex-col gap-3 rounded-interno border border-linea bg-tenue p-4">
              <h2 id="dove" className="text-sezione wrap-anywhere">
                {casa.dove.titolo}
              </h2>
              {casa.dove.testo && (
                <p className="text-base wrap-anywhere">
                  <ConIlNumero testo={casa.dove.testo} telefono={telefono} />
                </p>
              )}
              {casa.dove.conto && <DatiDelBonifico conto={casa.dove.conto} />}
              {casa.dove.orari && <p className="text-secondario text-testo-secondario wrap-anywhere">Orari: {casa.dove.orari}</p>}
              {casa.dove.inAgenzia && conLaTessera && (
                <>
                  <p className="text-base">Mostra la tessera: ti trovano subito.</p>
                  <Link to="/tessera" className={`${pulsantePrincipale} text-center laterale:w-auto laterale:self-start laterale:px-8`}>
                    Apri la tessera
                  </Link>
                </>
              )}
              {casa.dove.ricevuta && <p className="text-base">{casa.dove.ricevuta}</p>}
              {casa.contabili.carica?.insieme && <CaricaLaContabile {...casa.contabili.carica} />}
            </section>
          )}
          {casa.contabili.carica && !(casa.dove && casa.contabili.carica.insieme) && <CaricaLaContabile {...casa.contabili.carica} />}
          {casa.giaPagato && (
            <section aria-labelledby="gia-pagato" className="flex flex-col gap-1">
              <h2 id="gia-pagato" className="text-base font-forte">
                Hai già pagato?
              </h2>
              <p className="text-base">
                <ConIlNumero testo={casa.giaPagato} telefono={telefono} />
              </p>
            </section>
          )}
        </div>
      </div>
      {casa.chiFaCosa.length > 0 && (
        <Sezione id="chi-fa-cosa" titolo="Chi fa cosa in questa casa">
          <dl className="flex flex-col">
            {casa.chiFaCosa.map((f) => (
              <Dato key={f.nome} nome={f.nome}>
                {f.righe.length === 1 ? (
                  unita(f.righe[0] ?? "")
                ) : (
                  <ul>
                    {f.righe.map((riga, n) => (
                      <li key={`${String(n)}-${riga}`}>{unita(riga)}</li>
                    ))}
                  </ul>
                )}
              </Dato>
            ))}
          </dl>
        </Sezione>
      )}
    </>
  );
}

// La contabile di chi abita (sessione 7h; disegno 07 di docs/schermate/7-revisione/): per chi l'ha mandata, a che punto è, chi la conferma e
// come la rivede o la cambia; per gli altri, che c'è.
function Contabili({ quali: { daConfermare, risposte, degliAltri }, telefono }: { quali: CasaInPagina["contabili"]; telefono: string | null }) {
  return (
    <>
      {daConfermare.map((c) => (
        <div key={c.id} className="flex flex-col gap-3">
          <p className="flex gap-3 text-base">
            <Icona nome="orologio" className="mt-0.5 size-5 shrink-0 text-testo-secondario" />
            <span className="min-w-0 wrap-anywhere">
              <span className="font-forte">Contabile da confermare</span>, {unita(c.quando)}
            </span>
          </p>
          {c.mancano && <p className="text-base font-forte tabular-nums wrap-anywhere">{unita(c.mancano)}</p>}
          <p className="text-base wrap-anywhere">
            <ConIlNumero testo={unita(c.poi)} telefono={telefono} />
          </p>
          <div className="flex flex-col">
            <VediLaContabile href={c.vedi} testo="Vedi la contabile" />
            <Link to={c.sostituisci} className={collegamento}>
              Sostituisci la contabile
            </Link>
            {c.prima && <VediLaContabile href={c.prima} testo="Vedi quella di prima" />}
          </div>
        </div>
      ))}
      {risposte.map((c) => (
        <div key={c.id} className="flex flex-col">
          <p className="text-base wrap-anywhere">
            <ConIlNumero testo={unita(c.testo)} telefono={telefono} />
          </p>
          <VediLaContabile href={c.vedi} testo="Vedi la contabile" />
        </div>
      ))}
      {degliAltri.map((testo, n) => (
        <p key={`${String(n)}-${testo}`} className="flex gap-3 text-base">
          <Icona nome="orologio" className="mt-0.5 size-5 shrink-0 text-testo-secondario" />
          <span className="min-w-0 wrap-anywhere">{unita(testo)}</span>
        </p>
      ))}
    </>
  );
}
export const VediLaContabile = ({ href, testo }: { href: string; testo: string }) => (
  <a href={href} target="_blank" rel="noopener" className={collegamento}>
    {testo}
  </a>
);
// Facoltativa: un pulsante quieto dopo i dati del bonifico, che sono ciò che serve; per il mese che viene, un collegamento e basta.
const CaricaLaContabile = ({ href, testo, perche }: NonNullable<CasaInPagina["contabili"]["carica"]>) =>
  perche ? (
    <div className="flex flex-col gap-3">
      <p className="text-base wrap-anywhere">{perche}</p>
      <Link to={href} className={`${pulsanteSulFondo} laterale:self-start laterale:px-8`}>
        {testo}
      </Link>
    </div>
  ) : (
    <Link to={href} className={collegamento}>
      {testo}
    </Link>
  );

// Quanto riceve chi possiede e, sotto, da dove viene la cifra (sessione 6a).
// La cifra che riceve è ciò per cui chi possiede apre la pagina: nella frase è l'unica cosa in evidenza.
const LA_CIFRA = /\d[\d.]*,\d\d\u00a0€/;
function ConIlConto({ frase, conto, stato, chi, bonifico, ricevuta, telefono }: Soldi & { telefono: string | null }) {
  // «Ricevuto» premuto qui: appena è registrato, la conferma prende il suo posto e resta finché si lascia la pagina.
  const [premuto, setPremuto] = useState(false);
  const arrivata = stato?.nome === "Consegnata";
  const dettaglio = stato?.quando ?? (bonifico?.conferma && "aspetta il tuo «Ricevuto»");
  const testo = unita(frase);
  const cifra = conto === null ? undefined : LA_CIFRA.exec(testo)?.[0];
  const [prima = "", ...dopo] = cifra === undefined ? [testo] : testo.split(cifra);
  return (
    <div className="flex flex-col gap-1 wrap-anywhere">
      <p className="text-base">
        {prima}
        {cifra !== undefined && <strong className="font-forte tabular-nums">{cifra}</strong>}
        {dopo.join(cifra)}
      </p>
      {conto && <p className="text-secondario text-testo-secondario tabular-nums">{unita(conto)}</p>}
      {/* Di un bonifico (sessione 6e): a che punto è, «Ricevuto» per chi l'ha avuto, e la contabile. */}
      {stato && (
        <p className="flex gap-2 pt-1 text-base">
          <Icona nome={arrivata ? "spunta" : "meno"} spessa={arrivata} className={`mt-0.5 size-5 shrink-0 ${arrivata ? "text-verde" : "text-testo-secondario"}`} />
          <span className="min-w-0">
            <span className="font-forte">{stato.nome}</span>
            {dettaglio && `, ${dettaglio}`}
          </span>
        </p>
      )}
      {/* Dopo la consegna: chi ha ritirato, o a chi tocca, e la sua ricevuta (sessione 6d). */}
      {chi && <p className="text-base">{chi}</p>}
      {bonifico?.conferma && (
        <Ricevuto
          consegna={bonifico.id}
          contabile={bonifico.contabile}
          telefono={telefono}
          premuto={() => {
            setPremuto(true);
          }}
        />
      )}
      {premuto && arrivata && <Conferma testo="Consegna confermata. Lo vede anche ƎE." seLibero />}
      {bonifico?.contabile && !bonifico.conferma && (
        <a href={bonifico.contabile} target="_blank" rel="noopener" className={collegamento}>
          Vedi la contabile
        </a>
      )}
      {ricevuta && <RicevutaDellaConsegna {...ricevuta} />}
    </div>
  );
}
const RicevutaDellaConsegna = ({ href, nome, className = "" }: NonNullable<Soldi["ricevuta"]> & { className?: string }) => (
  <Link to={href} className={`${collegamento} ${className}`}>
    Vedi la ricevuta della consegna {nome}
  </Link>
);

// Chi ha confermato di aver ricevuto il canone sul suo conto, quando e quanto (sessione 7e).
const Confermati = ({ quali, telefono }: { quali: CasaInPagina["confermati"]; telefono: string | null }) =>
  quali.map((c) => (
    <p key={c.id} className="flex gap-3 text-base">
      <Icona nome="spunta" spessa className="mt-0.5 size-5 text-verde" />
      <span className="min-w-0 wrap-anywhere">
        <ConIlNumero testo={unita(c.testo)} telefono={telefono} />
      </span>
    </p>
  ));

// I pagamenti arrivati (sessione 5d), ognuno con la sua ricevuta. Un pagamento solo, quando non c'è altro da fare, ha il
// pulsante; se no restano collegamenti, e l'arancione è di «Apri la tessera».
function Pagamenti({
  pagamenti,
  soloQui,
  conLaConsegna,
  telefono,
}: {
  pagamenti: (CasaInPagina["pagamenti"][number] & Pick<CasaInPagina["inAnticipo"][number], "consegna">)[];
  soloQui: boolean;
  conLaConsegna: boolean;
  telefono: string | null;
}) {
  const pulsante = soloQui && pagamenti.length === 1;
  // Come nei titoli di «Ricevute» (ricevute.ts): il numero di una ricevuta di carta la distingue già da quella della consegna.
  const delCanone = (nome: string) => conLaConsegna && (pulsante || !nome.startsWith("di carta"));
  return pagamenti.map(({ testo, ricevuta, consegna }, n) => (
    <div key={`${String(n)}-${ricevuta?.href ?? ""}`} className={`flex flex-col ${pulsante ? "gap-4" : "gap-2"}`}>
      {testo && (
        <p className="flex gap-3 text-base">
          <Icona nome="spunta" spessa className="mt-0.5 size-5 text-verde" />
          <span className="min-w-0 wrap-anywhere">
            <ConIlNumero testo={unita(testo)} telefono={telefono} />
          </span>
        </p>
      )}
      {ricevuta && (
        <Link to={ricevuta.href} className={pulsante ? `${pulsantePrincipale} text-center laterale:w-auto laterale:self-start laterale:px-8` : `${collegamento} ml-8`}>
          Vedi la ricevuta{delCanone(ricevuta.nome) ? " del canone" : ""}
          {pulsante ? "" : ` ${ricevuta.nome}`}
        </Link>
      )}
      {consegna && <RicevutaDellaConsegna {...consegna} className="ml-8" />}
    </div>
  ));
}

// Un titolo con una riga sottile, poi righe semplici, senza riquadri.
export function Sezione({ id, titolo, children }: { id: string; titolo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col">
      <h2 id={id} className="border-b border-linea pb-2 text-sezione max-laterale:border-contorno/35 wrap-anywhere">
        {titolo}
      </h2>
      {children}
    </section>
  );
}

// «Da fare» in cima a «Le mie case» (DESIGN.md, «Schermate del proprietario»; sessione 7e): una voce per cosa, con la casa, per chi, e un
// solo pulsante che porta dove si fa. L'arancione è della prima.
export function LeCoseDaFare({ daFare }: { daFare: DaFare[] }) {
  if (daFare.length === 0) return null;
  return (
    <section aria-labelledby="da-fare" className="flex flex-col gap-3">
      <h2 id="da-fare" className="text-sezione">
        Da fare
      </h2>
      <ul className="flex flex-col gap-3">
        {daFare.map((d, n) => (
          <li key={`${d.href}-${d.titolo}`} className="flex flex-col gap-3 rounded-carta bg-carta p-4 shadow-carta laterale:flex-row laterale:items-center laterale:gap-6">
            <div className="flex min-w-0 flex-1 flex-col gap-1 wrap-anywhere">
              <p className="text-secondario text-testo-secondario">
                {d.casa} · {d.ruolo}
              </p>
              <h3 className="text-base font-forte">{unita(d.titolo)}</h3>
              <p className="text-base tabular-nums">{unita(d.testo)}</p>
            </div>
            <Link to={d.href} aria-label={`Apri la casa: ${d.casa}`} className={`${n === 0 ? pulsantePrincipale : pulsanteSecondario} text-center laterale:w-auto laterale:shrink-0 laterale:px-8`}>
              Apri la casa
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// «Le mie case» (scelta P): i gruppi, e in ognuno le case a schede, con il disegno grande, l'indirizzo e lo stato del mese.
export function LeMieCase({ gruppi }: { gruppi: GruppoDiCase[] }) {
  return gruppi.map((g) => (
    <section key={g.chiave} aria-labelledby={`gruppo-${g.chiave}`} className="flex flex-col gap-3">
      <h2 id={`gruppo-${g.chiave}`} className="text-sezione wrap-anywhere">
        {g.titolo}
      </h2>
      <ul className="grid gap-3 due-colonne:grid-cols-2">
        {g.case.map((c) => (
          <li key={c.href}>
            <Link to={c.href} className="flex h-full flex-col rounded-carta bg-carta p-3 shadow-carta hover:bg-tenue">
              <span className="grid place-items-center rounded-interno bg-accento-fondo p-2">
                <DisegnoDellaCasa className="size-24" />
              </span>
              <span className="flex flex-1 items-center gap-4 p-1 pt-3">
                <span className="flex min-w-0 flex-1 flex-col gap-1 self-start">
                  <span className="text-base font-forte wrap-anywhere">{c.indirizzo}</span>
                  <span className="text-secondario text-testo-secondario wrap-anywhere">{c.stato}</span>
                </span>
                <Icona nome="avanti" className="size-4 text-testo-secondario" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ));
}

// Chi non vede ancora la casa, o non la vede più: in cima, prima di tutto il resto.
export function RigheInCima({ righe, telefono }: { righe: string[]; telefono: string | null }) {
  return righe.map((riga) => (
    <p key={riga} className="max-w-2xl rounded-interno border border-linea bg-carta px-4 py-3 text-base wrap-anywhere">
      <ConIlNumero testo={riga} telefono={telefono} />
    </p>
  ));
}

export function CaseDovAbitavi({ abitate, telefono }: { abitate: LeCaseInPagina["abitate"]; telefono: string | null }) {
  if (abitate.length === 0) return null;
  return (
    <Sezione id="abitate" titolo="Case dove abitavi">
      <ul>
        {abitate.map((c, n) => (
          <li key={`${String(n)}-${c.indirizzo}`} className="flex flex-col gap-1 border-b border-linea py-3 last:border-b-0">
            <span className="text-base font-forte wrap-anywhere">{c.indirizzo}</span>
            <span className="text-secondario text-testo-secondario wrap-anywhere">{c.testo}.</span>
            {c.aperti && (
              <span className="text-base wrap-anywhere">
                <ConIlNumero testo={unita(c.aperti)} telefono={telefono} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </Sezione>
  );
}

// I dati della società per chi la rappresenta oggi (DESIGN.md, «La casa di una società»).
export function DatiDellaSocieta({ societa }: { societa: SocietaInPagina }) {
  const id = `societa-${societa.id}`;
  return (
    <Sezione id={id} titolo={societa.ragioneSociale}>
      <p className="pt-3 text-secondario text-testo-secondario">La rappresenti tu: vedi i suoi dati.</p>
      <dl className="flex flex-col">
        <Dato nome="Partita IVA">{societa.partitaIva}</Dato>
        <Dato nome="Sede">{societa.sede}</Dato>
        <Dato nome="Chi la rappresenta e chi l'ha rappresentata prima">
          <ul className="flex flex-col gap-2">
            {societa.rappresentanti.map((r) => (
              <li key={`${r.nome}-${r.quando}`} className="flex flex-col">
                <span>
                  {r.nome}, {r.quando}
                </span>
                <span className="text-secondario text-testo-secondario">{r.documento}</span>
              </li>
            ))}
          </ul>
        </Dato>
      </dl>
    </Sezione>
  );
}

// Nome a sinistra e risposta a destra già sul telefono: si scorre una colonna sola. Con il testo ingrandito, o se non ci
// stanno, vanno una sotto l'altra.
export const Dato = ({ nome, children }: { nome: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-linea py-3 last:border-b-0 max-laterale:border-contorno/35 laterale:gap-x-6">
    <dt className="flex-[1_1_8rem] text-secondario text-testo-secondario laterale:max-w-60">{nome}</dt>
    <dd className="min-w-0 flex-[1_1_8rem] text-base wrap-anywhere">{children}</dd>
  </div>
);

export const TornaIndietro = ({ a, testo }: { a: string; testo: string }) => (
  <Link to={a} className={`${collegamento} gap-2`}>
    <Icona nome="avanti" className="size-4 rotate-180" />
    {testo}
  </Link>
);
export const TornaAlleCase = () => <TornaIndietro a="/casa" testo="Le mie case" />;
