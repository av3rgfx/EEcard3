import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { comeCollegamento, fuocoLibero, principaleNelFoglio, pulsanteSulFondo, Riquadro, Rotella, secondarioNelFoglio, filaDelFoglio, useIlTempoDiVederla } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { rispostaDi, ScegliIFile, spedito } from "./carica-la-contabile.tsx";
import { Fogli, type Invio, type Pagina, type Stato } from "./fogli.ts";
import { FOTO_DI_UN_DOCUMENTO } from "./foto.ts";
import { giraLaFoto, NOMI_DEGLI_ANGOLI, percheNonVa, preparaLaFoto, raddrizzaLaFoto, sonoUnFoglio, TUTTA_LA_FOTO, type Angoli, type Punto } from "./prepara-la-foto.ts";

// «Controlla il foglio» (pezzo 7, sessione 7k; DESIGN.md, «Caricare documenti e contabili (percorso 1)»; disegni 03 e 04 di
// docs/schermate/7-revisione/): le foto del foglio come arriveranno a chi le apre, prima di inviarle. Questo pezzo della pagina si scarica solo
// quando arriva una foto. Non sa di chi è il documento: la contabile di ƎE lo riusa (sessione 7l).

export const nuoviFogli = (dove: string, senzaRimedio: string) =>
  new Fogli({
    senzaRimedio,
    percheNonVa,
    prepara: preparaLaFoto,
    raddrizza: raddrizzaLaFoto,
    gira: giraLaFoto,
    async manda(jpeg, segnale, partito) {
      const arrivata = await spedito(jpeg, dove, segnale, partito, "image/jpeg");
      if (!arrivata) return "caduta";
      const { id, rifiuto, riprova } = rispostaDi<{ id: string; rifiuto: string; riprova: boolean }>(arrivata.testo);
      if (id) return { id };
      if (rifiuto) return { rifiuto, riprova: riprova === true };
      return arrivata.stato >= 500 ? "sito" : "altro";
    },
  });

// «aggiungi»: ciò che si è scelto con «Aggiungi pagina». «fermo»: mentre si invia non cambia più niente.
export function ControllaIlFoglio({ fogli, stato, fermo, comincia, aggiungi }: { fogli: Fogli; stato: Stato; fermo: boolean; comincia: () => void; aggiungi: (file: File[]) => unknown }) {
  const { pagine, avviso, annuncio } = stato;
  const quante = pagine.length;
  const tutto = useRef<HTMLElement>(null);
  const titolo = useRef<HTMLHeadingElement>(null);
  // Ciò che è appena cambiato va in cima alla pagina, con il fuoco: la foto appena scelta, la pagina aggiunta o spostata, quella che ha preso il
  // posto di quella tolta. Senza, il foglio da guardare resterebbe mezzo nascosto.
  const ordine = pagine.map((p) => p.chiave).join();
  // La pagina toccata per ultima: se se ne va perché non si apre, chi la guardava deve trovare il perché.
  const guardata = useRef(0);
  const seNEAndata = useRef(false);
  useEffect(() => {
    const [erano, sono] = [fogli.visto.ordine.split(","), ordine.split(",")];
    fogli.visto.ordine = ordine;
    if (ordine === erano.join()) return;
    const tolta = erano.findIndex((c) => !sono.includes(c));
    const nuova = sono.findIndex((c) => !erano.includes(c));
    // Se n'è andata da sola: dove andare lo decide il suo avviso.
    if (tolta >= 0 && avviso) {
      seNEAndata.current = erano[tolta] === String(guardata.current);
      return;
    }
    const quale = erano[0] === "" ? -1 : nuova >= 0 ? nuova : tolta >= 0 ? Math.min(tolta, sono.length - 1) : sono.findIndex((c, n) => erano.indexOf(c) > n);
    const dove = tutto.current?.querySelectorAll<HTMLElement>("[data-pagina]")[quale] ?? titolo.current;
    dove?.focus({ preventScroll: true });
    dove?.scrollIntoView({ block: "start" });
  }, [ordine]);
  // Ciò che non va si legge subito, e il fuoco va lì, anche quando è la risposta a chi ha appena premuto su quella foto. Se arriva da solo mentre si
  // fa altro, o si mettono gli angoli di un'altra, si annuncia e lo schermo resta dov'è.
  const angoliAperti = pagine.some((p) => p.correggi && !p.preparo);
  useEffect(() => {
    if (avviso === fogli.visto.avviso) return;
    fogli.visto.avviso = avviso;
    const riquadro = tutto.current?.querySelector<HTMLElement>("#foto-avviso");
    const libero = fuocoLibero(riquadro ?? null);
    const suQuella = avviso?.di === guardata.current && (libero || tutto.current?.contains(document.activeElement));
    if (avviso && (avviso.subito || seNEAndata.current || suQuella || (!angoliAperti && libero))) riquadro?.focus();
    seNEAndata.current = false;
  }, [avviso]);
  const altra =
    quante < FOTO_DI_UN_DOCUMENTO ? (
      <ScegliIFile id="altra-pagina" testo="Aggiungi pagina" accetta="image/*" piu fermo={fermo} comincia={comincia} scegli={aggiungi} aspetto={pulsanteSulFondo} />
    ) : (
      <p className="text-secondario text-testo-secondario">Sono {String(FOTO_DI_UN_DOCUMENTO)} foto, il massimo.</p>
    );
  return (
    <section ref={tutto} aria-labelledby="controlla-il-foglio" className="flex min-w-0 flex-col gap-4">
      <h2 ref={titolo} id="controlla-il-foglio" tabIndex={-1} className="scroll-mt-4 text-sezione outline-offset-4">
        Controlla il foglio
      </h2>
      <p role="status" className="sr-only">
        {annuncio}
      </p>
      {avviso && (
        <div className="flex flex-col gap-1">
          <Riquadro id="foto-avviso" testo={avviso.testo} />
          {avviso.nome && <p className="px-4 text-secondario text-testo-secondario wrap-anywhere">{avviso.nome}</p>}
        </div>
      )}
      <ol className="flex min-w-0 flex-col gap-8">
        {pagine.map((p, n) => (
          <li key={p.chiave} onFocus={() => { guardata.current = p.chiave; }} onPointerDown={() => { guardata.current = p.chiave; }} className="flex min-w-0 flex-col gap-3">
            <UnaPagina fogli={fogli} pagina={p} n={n + 1} quante={quante} fermo={fermo} aspetta={fogli.ferma() >= 0} altra={quante === 1 ? altra : null} sopra={`${String(quante)} ${pagine.slice(0, n + 1).map((q) => `${String(q.chiave)} ${String(q.versione)}`).join()} ${String(p.preparo)}`} />
          </li>
        ))}
      </ol>
      {quante > 1 && <div className="border-t border-linea-leggera pt-4">{altra}</div>}
    </section>
  );
}

// «aspetta»: un'altra foto si è fermata, e questa non parte finché non riparte quella. «sopra»: com'è ciò che sta fino a qui; quando cambia, ciò che c'è
// sotto il dito si sposta. Quando finisce di prepararsi una pagina sopra no: qui un tocco conta.
function UnaPagina({ fogli, pagina, n, quante, fermo, aspetta, altra, sopra }: { fogli: Fogli; pagina: Pagina; n: number; quante: number; fermo: boolean; aspetta: boolean; altra: ReactNode; sopra: string }) {
  const { chiave, vista, preparo, correggi, come, strumento, invio } = pagina;
  const quale = quante > 1 ? ` la pagina ${String(n)}` : "";
  const esito = useRef<HTMLParagraphElement>(null);
  // Dopo gli angoli il pulsante premuto non c'è più: si riparte da com'è venuta. Solo dopo gli angoli: una foto che finisce di prepararsi da sola
  // non deve portare lo schermo via da quella che si sta guardando.
  const correggeva = useRef(correggi);
  useEffect(() => {
    if (correggeva.current && !correggi && fuocoLibero(esito.current)) esito.current?.focus();
    correggeva.current = correggi;
  }, [correggi]);
  // I pulsanti cambiano di posto: il secondo di due tocchi veloci toglierebbe un'altra pagina.
  const troppoPresto = useIlTempoDiVederla(sopra);
  const premi = (fai: () => void) => (evento: { timeStamp: number }) => {
    if (!troppoPresto(evento)) fai();
  };
  const testata = quante > 1 && (
    <h3 data-pagina="" tabIndex={-1} className="scroll-mt-4 text-base font-forte outline-offset-4">
      Pagina {String(n)} di {String(quante)}
    </h3>
  );
  // Con lo stesso nome dappertutto resta lo stesso pulsante, e non perde il fuoco quando la foto è pronta.
  const togli = quante > 1 && (
    <button key="togli" type="button" disabled={fermo} onClick={premi(() => { fogli.togli(chiave); })} className={pulsante}>
      <span>Togli<Nascosto testo={quale} /></span>
    </button>
  );
  if (!vista) {
    return (
      <>
        {testata}
        <div className="flex min-h-48 items-center justify-center gap-3 rounded-interno bg-tenue p-4 text-base">
          <Rotella className="text-rame" />
          Preparo la foto…
        </div>
        {togli && <div key="pulsanti" className="flex">{togli}</div>}
      </>
    );
  }
  const raddrizzo = preparo && vista.comEra.correggi;
  if (correggi && !preparo) {
    return (
      <>
        {testata}
        <GliAngoli key={pagina.versione} fogli={fogli} pagina={pagina} numero={quante > 1 ? n : null} url={vista.url} rapporto={vista.rapporto} fermo={fermo} sopra={sopra} />
        {togli && <div key="pulsanti" className="flex">{togli}</div>}
      </>
    );
  }
  return (
    <>
      {testata}
      <div className="flex min-w-0 justify-center rounded-interno bg-tenue p-4">
        <img
          src={vista.url}
          alt={`Il foglio fotografato${quante > 1 ? `, pagina ${String(n)}` : ""}, come lo vedrà chi lo apre`}
          style={{ aspectRatio: vista.rapporto, width: `min(100%, 65svh * ${String(vista.rapporto)})` }}
          // Trascinata, il browser la darebbe come un file: diventerebbe un'altra pagina, uguale.
          draggable={false}
          className={`block h-auto rounded-interno border border-linea bg-carta ${preparo ? "opacity-60" : ""}`}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <p ref={esito} tabIndex={-1} className="text-base outline-offset-2 wrap-anywhere">
          {raddrizzo ? "Preparo la foto…" : come === "intera" ? "La foto resta com'è: controlla che si legga tutto." : "Foglio raddrizzato: controlla che ci sia tutto."}
        </p>
        {!raddrizzo && <Arrivo invio={invio} aspetta={aspetta} />}
      </div>
      {invio.stato === "ferma" && (
        <div className="flex flex-col items-start gap-3 rounded-interno bg-ambra-fondo px-4 py-3">
          <p role="alert" className="text-secondario text-ambra wrap-anywhere">
            {quante > 1 && <span className="sr-only">Pagina {String(n)}. </span>}
            {invio.testo}
          </p>
          {invio.siRiprova && (
            <button type="button" disabled={fermo} onClick={() => { esito.current?.focus({ preventScroll: true }); fogli.riprova(); }} className={pulsante}>
              Riprova
            </button>
          )}
        </div>
      )}
      <div key="pulsanti" className="flex flex-wrap gap-3">
        <a href={vista.url} target="_blank" rel="noopener" onClick={(evento) => { if (troppoPresto(evento)) evento.preventDefault(); }} className={`${pulsante} ${comeCollegamento}`}>
          <span>Guarda in grande<Nascosto testo={quale} /></span>
        </a>
        {/* Mentre un foglio si raddrizza, girarlo o riaprire gli angoli butterebbe via il lavoro senza dirlo. */}
        <button type="button" disabled={fermo || raddrizzo} onClick={() => { fogli.ruota(chiave); }} className={pulsante}>
          <span>Ruota<Nascosto testo={quale} /></span>
        </button>
        {come === "dritta" ? (
          <button type="button" disabled={fermo} onClick={premi(() => { fogli.usaComE(chiave); })} className={pulsante}>
            <span>Usa così com&apos;è<Nascosto testo={quale} /></span>
          </button>
        ) : (
          strumento && !raddrizzo && (
            <button type="button" disabled={fermo} onClick={premi(() => { fogli.apriGliAngoli(chiave); })} className={pulsante}>
              <span>Raddrizza il foglio<Nascosto testo={quale && ` pagina ${String(n)}`} /></span>
            </button>
          )
        )}
        {n > 1 && (
          <button type="button" disabled={fermo} onClick={premi(() => { fogli.spostaPrima(chiave); })} className={pulsante}>
            <span>Sposta prima<Nascosto testo={quale} /></span>
          </button>
        )}
        {togli}
        {altra}
      </div>
    </>
  );
}
const pulsante = `${pulsanteSulFondo} disabled:opacity-60`;
const Nascosto = ({ testo }: { testo: string }) => (testo ? <span className="sr-only">{testo}</span> : null);

// A che punto è, senza interrompere chi guarda: «Pronta» solo quando il server ha dato il numero.
function Arrivo({ invio, aspetta }: { invio: Invio; aspetta: boolean }) {
  if (invio.stato === "ferma") return null;
  const pronta = invio.stato === "arrivata";
  return (
    <p className="flex items-center gap-2 text-secondario text-testo-secondario tabular-nums">
      {pronta && <Icona nome="spunta" spessa className="size-4 text-verde" />}
      {pronta ? "Pronta da inviare." : invio.stato === "riprovo" ? "Non è ancora arrivata: riprovo da sola fra poco." : invio.stato === "attesa" && aspetta ? "Non è ancora partita." : `La carico intanto che guardi…${invio.stato === "parte" && invio.percento > 0 ? ` ${String(invio.percento)}%` : ""}`}
    </p>
  );
}

// Gli angoli del foglio, legati alla foto e non al riquadro che la contiene. Si tocca un angolo e poi il punto dove va; oppure si trascina, o si
// sposta con i pulsanti o con le frecce della tastiera: ogni strada basta da sola. Se non se ne è toccato uno, un tocco sulla foto porta lì il più vicino.
const UN_PASSO = 0.01;
const PASSI = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as const;
const DIREZIONI = [["Su", "ArrowUp"], ["Giù", "ArrowDown"], ["Sinistra", "ArrowLeft"], ["Destra", "ArrowRight"]] as const;
const dentro = (v: number) => Math.min(1, Math.max(0, v));

const UN_TOCCO_SI_MUOVE = 6;

// «numero»: quale pagina, se sono più di una.
function GliAngoli({ fogli, pagina, numero, url, rapporto, fermo, sopra }: { fogli: Fogli; pagina: Pagina; numero: number | null; url: string; rapporto: number; fermo: boolean; sopra: string }) {
  const [angoli, setAngoli] = useState<Angoli>(pagina.angoli ?? TUTTA_LA_FOTO);
  const [scelto, setScelto] = useState(0);
  // Toccato apposta: il prossimo tocco sulla foto è suo.
  const [toccato, setToccato] = useState(false);
  const preso = useRef<{ x: number; y: number; trascinato: boolean } | null>(null);
  const [storti, setStorti] = useState(false);
  const foto = useRef<HTMLDivElement>(null);
  const punti = useRef<HTMLDivElement>(null);
  const id = useId();
  const diQuale = numero === null ? "" : ` pagina ${String(numero)}`;
  // I pulsanti di prima erano qui: il secondo di due tocchi veloci sposterebbe un angolo, o lascerebbe la foto com'è.
  const troppoPresto = useIlTempoDiVederla(sopra);
  // Aperti da un pulsante, che non c'è più: il fuoco va al primo angolo. Se si aprono da soli, con la foto appena arrivata, il fuoco resta dov'è:
  // magari si guarda un'altra pagina.
  useEffect(() => {
    if (pagina.versione === 0) return;
    const primo = punti.current?.querySelector("button") ?? null;
    if (fuocoLibero(primo)) primo?.focus();
  }, []);
  const sposta = (quale: number, dove: (p: Punto) => Punto) => {
    setStorti(false);
    setAngoli((prima) => {
      const uno = (n: 0 | 1 | 2 | 3) => (n === quale ? dove(prima[n]) : prima[n]);
      return [uno(0), uno(1), uno(2), uno(3)];
    });
  };
  const diUnPasso = (quale: number, tasto: keyof typeof PASSI) => {
    const [x, y] = PASSI[tasto];
    sposta(quale, (p) => ({ x: dentro(p.x + x * UN_PASSO), y: dentro(p.y + y * UN_PASSO) }));
  };
  const alPunto = (quale: number, { clientX, clientY }: { clientX: number; clientY: number }) => {
    const dove = foto.current?.getBoundingClientRect();
    if (dove) sposta(quale, () => ({ x: dentro((clientX - dove.left) / dove.width), y: dentro((clientY - dove.top) / dove.height) }));
  };
  const conLeFrecce = (quale: number) => (evento: KeyboardEvent) => {
    if (!(evento.key in PASSI)) return;
    evento.preventDefault();
    diUnPasso(quale, evento.key as keyof typeof PASSI);
  };
  // Un dito che tocca si muove sempre un po': fino a lì è un tocco.
  const trascina = (quale: number) => (evento: PointerEvent<HTMLButtonElement>) => {
    const da = preso.current;
    if (!da || !evento.currentTarget.hasPointerCapture(evento.pointerId)) return;
    da.trascinato ||= Math.hypot(evento.clientX - da.x, evento.clientY - da.y) > UN_TOCCO_SI_MUOVE;
    if (!da.trascinato) return;
    // Con il dito, dopo aver trascinato, il «click» non arriva: l'angolo è già al suo posto, e il prossimo tocco non è suo.
    setToccato(false);
    alPunto(quale, evento);
  };
  const ilPiuVicino = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const dove = foto.current?.getBoundingClientRect();
    if (!dove) return scelto;
    const lontano = angoli.map((p) => Math.hypot(dove.left + p.x * dove.width - clientX, dove.top + p.y * dove.height - clientY));
    return lontano.indexOf(Math.min(...lontano));
  };
  const qui = angoli[scelto] ?? angoli[0];
  const contorno = angoli.map((p) => `${String(p.x)},${String(p.y)}`).join(" ");
  const suCento = (v: number) => String(Math.round(v * 100));
  return (
    <>
      <p className="text-base">
        {pagina.angoli ? "Le linee sono sui bordi del foglio? Allora premi «Raddrizza il foglio». Se un angolo è fuori posto toccalo, poi tocca il punto dove va." : "Tocca un angolo, poi il punto dove va."}
      </p>
      <div className="flex min-w-0 justify-center rounded-interno bg-tenue p-6">
        <div
          ref={foto}
          onClick={(evento) => {
            if (fermo || troppoPresto(evento)) return;
            const quale = toccato ? scelto : ilPiuVicino(evento);
            setScelto(quale);
            setToccato(false);
            alPunto(quale, evento);
          }}
          style={{ aspectRatio: rapporto, width: `min(100%, 60svh * ${String(rapporto)})` }}
          className="relative cursor-crosshair select-none"
        >
          <img src={url} alt="La foto intera, con i quattro angoli da mettere sul foglio" draggable={false} className="block size-full" />
          <svg aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible fill-none">
            <polygon points={contorno} vectorEffect="non-scaling-stroke" className="stroke-su-principale stroke-[5]" />
            <polygon points={contorno} vectorEffect="non-scaling-stroke" className="stroke-principale stroke-[2.5]" />
          </svg>
          <div ref={punti} role="group" aria-label={`Angoli del foglio${diQuale}`}>
            {angoli.map((p, n) => (
              <button
                key={NOMI_DEGLI_ANGOLI[n]}
                type="button"
                disabled={fermo}
                aria-label={`Angolo ${NOMI_DEGLI_ANGOLI[n] ?? ""}${diQuale}`}
                aria-pressed={n === scelto}
                aria-describedby={`${id}-frecce`}
                style={{ left: `${String(p.x * 100)}%`, top: `${String(p.y * 100)}%` }}
                onFocus={() => {
                  setScelto(n);
                }}
                onKeyDown={conLeFrecce(n)}
                onPointerDown={(evento) => {
                  setScelto(n);
                  preso.current = { x: evento.clientX, y: evento.clientY, trascinato: false };
                  evento.currentTarget.setPointerCapture(evento.pointerId);
                }}
                onPointerMove={trascina(n)}
                onClick={(evento) => {
                  evento.stopPropagation();
                  setScelto(n);
                  setToccato(!preso.current?.trascinato);
                  preso.current = null;
                }}
                className="absolute flex size-11 -translate-1/2 touch-none items-center justify-center rounded-full"
              >
                <span className={`rounded-full border-2 shadow-carta ${n === scelto ? "size-7 border-su-principale bg-principale outline-2 outline-principale" : "size-5 border-carta bg-testo"}`} />
              </button>
            ))}
          </div>
        </div>
      </div>
      <p id={`${id}-frecce`} className="sr-only">
        Si sposta con le frecce della tastiera.
      </p>
      <p role="status" className="text-base font-forte">
        Angolo scelto: {NOMI_DEGLI_ANGOLI[scelto]}
        <span className="sr-only">
          {diQuale}
          , a {suCento(qui.x)} su 100 da sinistra e a {suCento(qui.y)} su 100 dall&apos;alto
        </span>
      </p>
      <div className="flex flex-wrap gap-3">
        {DIREZIONI.map(([nome, tasto]) => (
          <button key={nome} type="button" disabled={fermo} onClick={(evento) => { if (!troppoPresto(evento)) diUnPasso(scelto, tasto); }} className={pulsante}>
            <span>{nome}<Nascosto testo={diQuale} /></span>
          </button>
        ))}
        <button type="button" disabled={fermo} onClick={(evento) => { if (troppoPresto(evento)) return; setScelto((scelto + 1) % 4); setToccato(true); }} className={pulsante}>
          <span>Angolo dopo<Nascosto testo={diQuale} /></span>
        </button>
      </div>
      {storti && <Riquadro id={`${id}-storti`} testo="Così il foglio uscirebbe storto: ogni angolo va al suo posto, e nessuno sopra un altro." />}
      <div className={filaDelFoglio}>
        <button
          type="button"
          disabled={fermo}
          onClick={(evento) => {
            if (troppoPresto(evento)) return;
            if (sonoUnFoglio(angoli)) fogli.raddrizza(pagina.chiave, angoli);
            else setStorti(true);
          }}
          className={principaleNelFoglio}
        >
          <span>Raddrizza il foglio<Nascosto testo={diQuale} /></span>
        </button>
        <button type="button" disabled={fermo} onClick={(evento) => { if (!troppoPresto(evento)) fogli.usaComE(pagina.chiave); }} className={secondarioNelFoglio}>
          <span>Usa così com&apos;è<Nascosto testo={diQuale} /></span>
        </button>
      </div>
    </>
  );
}
