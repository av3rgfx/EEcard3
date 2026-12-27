import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { fuocoLibero, principaleNelFoglio, pulsanteSulFondo, Riquadro, Rotella, secondarioNelFoglio, filaDelFoglio, useIlTempoDiVederla } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { rispostaDi, ScegliIFile, spedito } from "./carica-la-contabile.tsx";
import { Fogli, type Invio, type Pagina, type Stato } from "./fogli.ts";
import { FOTO_DI_UN_DOCUMENTO } from "./foto.ts";
import { giraLaFoto, NOMI_DEGLI_ANGOLI, preparaLaFoto, raddrizzaLaFoto, sonoUnFoglio, type Angoli, type Punto } from "./prepara-la-foto.ts";

// «Controlla il foglio» (pezzo 7, sessione 7k; DESIGN.md, «Caricare documenti e contabili (percorso 1)»; disegni 03 e 04 di
// docs/schermate/7-revisione/): le foto del foglio come arriveranno a chi le apre, prima di inviarle. Questo pezzo della pagina si scarica solo
// quando arriva una foto. Non sa di chi è il documento: la contabile di ƎE lo riusa (sessione 7l).

export const nuoviFogli = (dove: string) =>
  new Fogli({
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
export function ControllaIlFoglio({ fogli, stato, fermo, aggiungi }: { fogli: Fogli; stato: Stato; fermo: boolean; aggiungi: (file: File[]) => unknown }) {
  const { pagine, avviso, annuncio } = stato;
  const quante = pagine.length;
  const tutto = useRef<HTMLElement>(null);
  const titolo = useRef<HTMLHeadingElement>(null);
  // Ciò che è appena cambiato va in cima alla pagina, con il fuoco: la foto appena scelta, la pagina aggiunta o spostata, quella che ha preso il
  // posto di quella tolta. Senza, il foglio da guardare resterebbe mezzo nascosto.
  const ordine = pagine.map((p) => p.chiave).join();
  const primaErano = useRef("");
  useEffect(() => {
    const [erano, sono] = [primaErano.current.split(","), ordine.split(",")];
    primaErano.current = ordine;
    if (ordine === erano.join()) return;
    const tolta = erano.findIndex((c) => !sono.includes(c));
    const nuova = sono.findIndex((c) => !erano.includes(c));
    const quale = erano[0] === "" ? -1 : nuova >= 0 ? nuova : tolta >= 0 ? Math.min(tolta, sono.length - 1) : sono.findIndex((c, n) => erano.indexOf(c) > n);
    const dove = tutto.current?.querySelectorAll<HTMLElement>("[data-pagina]")[quale] ?? titolo.current;
    dove?.focus({ preventScroll: true });
    dove?.scrollIntoView({ block: "start" });
  }, [ordine]);
  // Ciò che non va si legge subito, e il fuoco va lì.
  useEffect(() => {
    if (avviso) tutto.current?.querySelector<HTMLElement>("[data-fuoco-errore]")?.focus();
  }, [avviso]);
  const altra =
    quante < FOTO_DI_UN_DOCUMENTO ? (
      <ScegliIFile id="altra-pagina" testo="Aggiungi pagina" accetta="image/*" piu fermo={fermo} scegli={aggiungi} aspetto={pulsanteSulFondo} />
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
          <li key={p.chiave} className="flex min-w-0 flex-col gap-3">
            <UnaPagina fogli={fogli} pagina={p} n={n + 1} quante={quante} fermo={fermo} aspetta={fogli.ferma() >= 0} altra={quante === 1 ? altra : null} />
          </li>
        ))}
      </ol>
      {quante > 1 && <div className="border-t border-linea-leggera pt-4">{altra}</div>}
    </section>
  );
}

// «aspetta»: un'altra foto si è fermata, e questa non parte finché non riparte quella.
function UnaPagina({ fogli, pagina, n, quante, fermo, aspetta, altra }: { fogli: Fogli; pagina: Pagina; n: number; quante: number; fermo: boolean; aspetta: boolean; altra: ReactNode }) {
  const { chiave, vista, preparo, correggi, come, trovato, strumento, invio } = pagina;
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
  const troppoPresto = useIlTempoDiVederla(`${String(correggi)} ${come} ${String(quante)} ${String(n)}`);
  const premi = (fai: () => void) => (evento: { timeStamp: number }) => {
    if (!troppoPresto(evento)) fai();
  };
  const testata = quante > 1 && (
    <h3 data-pagina="" tabIndex={-1} className="scroll-mt-4 text-base font-forte outline-offset-4">
      Pagina {String(n)} di {String(quante)}
    </h3>
  );
  if (!vista) {
    return (
      <>
        {testata}
        <div className="flex min-h-48 items-center justify-center gap-3 rounded-interno bg-tenue p-4 text-base">
          <Rotella className="text-rame" />
          Preparo la foto…
        </div>
      </>
    );
  }
  const raddrizzo = preparo && vista.comEra.correggi;
  if (correggi && !preparo) return <>{testata}<GliAngoli key={pagina.versione} fogli={fogli} pagina={pagina} url={vista.url} rapporto={vista.rapporto} fermo={fermo} incerto={trovato === "incerto"} /></>;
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
          {raddrizzo ? "Preparo la foto…" : come === "intera" ? "La foto resta com'è: controlla che si legga tutto." : `${trovato === "da-solo" ? "Foglio trovato e raddrizzato" : "Foglio raddrizzato"}: controlla che ci sia tutto.`}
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
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={fermo} onClick={() => { fogli.ruota(chiave); }} className={pulsante}>
          <span>Ruota<Nascosto testo={quale} /></span>
        </button>
        {come === "dritta" ? (
          <button type="button" disabled={fermo} onClick={premi(() => { fogli.usaComE(chiave); })} className={pulsante}>
            <span>Usa così com&apos;è<Nascosto testo={quale} /></span>
          </button>
        ) : (
          strumento && (
            <button type="button" disabled={fermo} onClick={premi(() => { fogli.apriGliAngoli(chiave); })} className={pulsante}>
              <span>Raddrizza il foglio<Nascosto testo={quale && `, pagina ${String(n)}`} /></span>
            </button>
          )
        )}
        {n > 1 && (
          <button type="button" disabled={fermo} onClick={premi(() => { fogli.spostaPrima(chiave); })} className={pulsante}>
            <span>Sposta prima<Nascosto testo={quale} /></span>
          </button>
        )}
        {quante > 1 && (
          <button type="button" disabled={fermo} onClick={premi(() => { fogli.togli(chiave); })} className={pulsante}>
            <span>Togli<Nascosto testo={quale} /></span>
          </button>
        )}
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
// sposta con i pulsanti o con le frecce della tastiera: ogni strada basta da sola.
const DA_CAPO: Angoli = [{ x: 0.08, y: 0.08 }, { x: 0.92, y: 0.08 }, { x: 0.92, y: 0.92 }, { x: 0.08, y: 0.92 }];
const UN_PASSO = 0.01;
const PASSI = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as const;
const DIREZIONI = [["Su", "ArrowUp"], ["Giù", "ArrowDown"], ["Sinistra", "ArrowLeft"], ["Destra", "ArrowRight"]] as const;
const dentro = (v: number) => Math.min(1, Math.max(0, v));

function GliAngoli({ fogli, pagina, url, rapporto, fermo, incerto }: { fogli: Fogli; pagina: Pagina; url: string; rapporto: number; fermo: boolean; incerto: boolean }) {
  const [angoli, setAngoli] = useState<Angoli>(pagina.angoli ?? DA_CAPO);
  const [scelto, setScelto] = useState(0);
  const [storti, setStorti] = useState(false);
  const foto = useRef<HTMLDivElement>(null);
  const punti = useRef<HTMLDivElement>(null);
  const id = useId();
  // Aperti da un pulsante, che non c'è più: il fuoco va al primo angolo. Se si aprono da soli il fuoco resta dov'è: magari si guarda un'altra pagina.
  useEffect(() => {
    if (incerto) return;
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
  const trascina = (quale: number) => (evento: PointerEvent<HTMLButtonElement>) => {
    if (evento.currentTarget.hasPointerCapture(evento.pointerId)) alPunto(quale, evento);
  };
  const qui = angoli[scelto] ?? angoli[0];
  const contorno = angoli.map((p) => `${String(p.x)},${String(p.y)}`).join(" ");
  const suCento = (v: number) => String(Math.round(v * 100));
  return (
    <>
      <p className="text-base">
        {incerto ? "Non siamo sicuri di dove finisce il foglio. Se un angolo è fuori posto toccalo, poi tocca il punto dove va." : "Tocca un angolo, poi il punto dove va."}
      </p>
      <div className="flex min-w-0 justify-center rounded-interno bg-tenue p-6">
        <div
          ref={foto}
          onClick={(evento) => {
            if (!fermo) alPunto(scelto, evento);
          }}
          style={{ aspectRatio: rapporto, width: `min(100%, 60svh * ${String(rapporto)})` }}
          className="relative cursor-crosshair select-none"
        >
          <img src={url} alt="La foto intera, con i quattro angoli da mettere sul foglio" draggable={false} className="block size-full" />
          <svg aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full overflow-visible fill-none">
            <polygon points={contorno} vectorEffect="non-scaling-stroke" className="stroke-su-principale stroke-[5]" />
            <polygon points={contorno} vectorEffect="non-scaling-stroke" className="stroke-principale stroke-[2.5]" />
          </svg>
          <div ref={punti} role="group" aria-label="Angoli del foglio">
            {angoli.map((p, n) => (
              <button
                key={NOMI_DEGLI_ANGOLI[n]}
                type="button"
                disabled={fermo}
                aria-label={`Angolo ${NOMI_DEGLI_ANGOLI[n] ?? ""}`}
                aria-pressed={n === scelto}
                aria-describedby={`${id}-frecce`}
                style={{ left: `${String(p.x * 100)}%`, top: `${String(p.y * 100)}%` }}
                onFocus={() => {
                  setScelto(n);
                }}
                onKeyDown={conLeFrecce(n)}
                onPointerDown={(evento) => {
                  setScelto(n);
                  evento.currentTarget.setPointerCapture(evento.pointerId);
                }}
                onPointerMove={trascina(n)}
                onClick={(evento) => {
                  evento.stopPropagation();
                  setScelto(n);
                }}
                className="absolute flex size-11 -translate-1/2 touch-none items-center justify-center rounded-full"
              >
                <span className={`rounded-full border-2 border-su-principale shadow-carta ${n === scelto ? "size-7 bg-principale outline-2 outline-principale" : "size-5 bg-inciso"}`} />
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
          , a {suCento(qui.x)} su 100 da sinistra e a {suCento(qui.y)} su 100 dall&apos;alto
        </span>
      </p>
      <div className="flex flex-wrap gap-3">
        {DIREZIONI.map(([nome, tasto]) => (
          <button key={nome} type="button" disabled={fermo} onClick={() => { diUnPasso(scelto, tasto); }} className={pulsante}>
            {nome}
          </button>
        ))}
        <button type="button" disabled={fermo} onClick={() => { setScelto((scelto + 1) % 4); }} className={pulsante}>
          Angolo dopo
        </button>
      </div>
      {storti && <Riquadro id={`${id}-storti`} testo="Così il foglio uscirebbe storto: ogni angolo va al suo posto, e nessuno sopra un altro." />}
      <div className={filaDelFoglio}>
        <button
          type="button"
          disabled={fermo}
          onClick={() => {
            if (sonoUnFoglio(angoli)) fogli.raddrizza(pagina.chiave, angoli);
            else setStorti(true);
          }}
          className={principaleNelFoglio}
        >
          Raddrizza il foglio
        </button>
        <button type="button" disabled={fermo} onClick={() => { fogli.usaComE(pagina.chiave); }} className={secondarioNelFoglio}>
          Usa così com&apos;è
        </button>
      </div>
    </>
  );
}
