import { useEffect, useRef, useState } from "react";
import { Form, Link, useSubmit } from "react-router";
import { Importo, pulsantePrincipale, pulsanteSecondario } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { unita } from "../lavoro/importi.ts";
import { Dato, Sezione, TornaIndietro, VediLaContabile } from "./casa.tsx";
import { collegamento } from "./chiama.tsx";
import type { RicevutaInPagina, RicevuteInPagina } from "./ricevute.ts";

// La scheda «Ricevute» e una ricevuta aperta (sessione 5d; DESIGN.md, «Schermate dell'inquilino» e «Testi e forme
// dell'agente nella sessione 5d»): un riquadro solo, la ricevuta con «Invia» e «Scarica»; sopra i mesi a pillola, sotto
// elenchi puliti. Le parole arrivano già scritte dal server (ricevute.ts).

export const TornaAlleRicevute = () => <TornaIndietro a="/ricevute" testo="Tutte le ricevute" />;

// La casa e l'anno con i menu del telefono, a pillola accanto al titolo; solo se c'è da scegliere. La scelta vale subito;
// senza JavaScript c'è il pulsante.
export function ScegliCasaEAnno({ case_, anni }: { case_: RicevuteInPagina["case"]; anni: RicevuteInPagina["anni"] }) {
  const manda = useSubmit();
  if (case_.length < 2 && anni.length < 2) return null;
  const menu = (nome: string, etichetta: string, voci: { valore: string; testo: string; scelta: boolean }[]) =>
    voci.length > 1 && (
      <label className="relative flex max-w-full min-w-0 items-center">
        <span className="sr-only">{etichetta}</span>
        <select
          name={nome}
          value={voci.find((v) => v.scelta)?.valore}
          onChange={(evento) => void manda(evento.currentTarget.form, { preventScrollReset: true })}
          className="min-h-11 w-full appearance-none truncate rounded-full border border-contorno bg-carta py-2 pr-10 pl-4 text-base font-forte text-testo"
        >
          {voci.map((v) => (
            <option key={v.valore} value={v.valore}>
              {v.testo}
            </option>
          ))}
        </select>
        <Icona nome="giu" className="pointer-events-none absolute right-4 size-4" spessa />
      </label>
    );
  return (
    <Form method="get" className="flex min-w-0 flex-wrap items-center gap-3">
      {menu("casa", "Casa", case_.map((c) => ({ valore: c.id, testo: c.nome, scelta: c.scelta })))}
      {/* Con una casa sola da scegliere resta quella: l'anno si cerca dentro la casa aperta. */}
      {menu("anno", "Anno", anni.map((a) => ({ valore: a.anno, testo: a.anno, scelta: a.scelto })))}
      <noscript>
        <button className="min-h-11 rounded-full bg-pulsante-secondario px-4 text-base font-forte">Mostra</button>
      </noscript>
    </Form>
  );
}

// I mesi con una ricevuta, o con soldi arrivati a chi possiede: sul telefono una fila da scorrere, sul computer a capo. Lo stato è un'icona, e lo dice anche a chi
// non la vede. I 6 px attorno lasciano posto al contorno del fuoco. «relative»: i testi solo per chi ascolta sono in
// posizione assoluta, e senza uscirebbero dalla fila allargando tutta la pagina.
export function MesiAPillola({ mesi }: { mesi: RicevuteInPagina["mesi"] }) {
  if (mesi.length === 0) return null;
  return (
    <nav aria-label="Mesi con un pagamento" className="relative -mx-4 -my-1.5 overflow-x-auto px-4 py-1.5 laterale:-mx-1.5 laterale:px-1.5">
      <ul className="flex gap-2 laterale:flex-wrap">
        {mesi.map((m) => (
          <li key={m.href} className="shrink-0">
            <Link
              to={m.href}
              preventScrollReset
              aria-current={m.scelto ? "true" : undefined}
              className={`flex min-h-11 items-center gap-2 rounded-full border px-4 text-base font-forte ${
                m.scelto ? "border-principale bg-principale text-su-principale" : "border-contorno bg-carta text-testo hover:bg-tenue"
              }`}
            >
              <Icona
                nome={m.stato === "pagato" ? "spunta" : "meno"}
                spessa
                className={`size-4 ${m.scelto ? "" : m.stato === "pagato" ? "text-verde" : "text-ambra"}`}
              />
              {m.nome}
              <span className="sr-only">, {m.stato === "pagato" ? "pagato" : "pagato in parte"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// «titolo»: h1 nella ricevuta aperta, h2 sotto «Ricevute».
export function LaRicevuta({ ricevuta, titolo: Titolo }: { ricevuta: RicevutaInPagina; titolo: "h1" | "h2" }) {
  const id = `ricevuta-${ricevuta.id}`;
  const piuMesi = ricevuta.righe.length > 1;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-riquadro bg-carta p-5 shadow-carta">
      <div className="flex flex-col gap-2">
        {!piuMesi && <Mese testo={ricevuta.righe[0]?.nome} />}
        <Titolo id={id} className={`wrap-anywhere ${Titolo === "h1" ? "text-titolo" : "text-sezione"}`}>
          {ricevuta.titolo}
        </Titolo>
        <Importo testo={ricevuta.importo} />
        {!piuMesi && <Conto testo={ricevuta.righe[0]?.conto} />}
      </div>
      {piuMesi && (
        <ul className="flex flex-col border-y border-linea">
          {ricevuta.righe.map((r, n) => (
            <li key={`${String(n)}-${r.nome}`} className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-linea-leggera py-2 text-base last:border-b-0">
              <span className="text-testo-secondario">{r.nome}</span> <span className="whitespace-nowrap tabular-nums">{r.valore}</span>
              <Conto testo={r.conto} />
            </li>
          ))}
        </ul>
      )}
      <p className="flex gap-3 text-base">
        <Icona nome="spunta" spessa className="mt-0.5 size-5 text-verde" />
        <span className="min-w-0 wrap-anywhere">{ricevuta.testo}</span>
      </p>
      {ricevuta.conferma && <p className="text-base wrap-anywhere">{ricevuta.conferma}</p>}
      <p className="text-base wrap-anywhere">{ricevuta.casa}</p>
      {ricevuta.fattura && <p className="text-base wrap-anywhere">{ricevuta.fattura}</p>}
      {/* «key»: passando a un'altra ricevuta il file di prima non resta, e «Invia» non può mandare quella sbagliata. */}
      {ricevuta.pdf ? <InviaOScarica key={ricevuta.pdf} pdf={ricevuta.pdf} nome={ricevuta.nomeDelFile} titolo={ricevuta.titolo} /> : <p className="text-base wrap-anywhere">{ricevuta.senzaPdf}</p>}
      {ricevuta.contabile && (
        <a href={ricevuta.contabile} target="_blank" rel="noopener" className={collegamento}>
          Vedi la contabile
        </a>
      )}
      <p className="text-secondario text-testo-secondario wrap-anywhere">{ricevuta.registrata}</p>
    </section>
  );
}

// I soldi arrivati sul conto di chi possiede (sessione 7h): lo stesso riquadro, senza niente da scaricare. La contabile è la prova di chi l'ha
// mandata, non una ricevuta: per questo è un collegamento e non un pulsante.
export function SoldiArrivatiAChiPossiede({ arrivati }: { arrivati: NonNullable<RicevuteInPagina["arrivati"]> }) {
  return (
    <section aria-labelledby="arrivati" className="flex flex-col gap-4 rounded-riquadro bg-carta p-5 shadow-carta">
      <div className="flex flex-col gap-2">
        <Mese testo={arrivati.mese} />
        <h2 id="arrivati" className="text-sezione wrap-anywhere">
          {arrivati.titolo}
        </h2>
      </div>
      <ul className="flex flex-col gap-4">
        {arrivati.righe.map((r) => (
          <li key={r.id} className="flex gap-3 text-base">
            <Icona nome="spunta" spessa className="mt-0.5 size-5 text-verde" />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="wrap-anywhere">{unita(r.testo)}</p>
              {r.contabili.map((c) => (
                <VediLaContabile key={c.href} {...c} />
              ))}
            </div>
          </li>
        ))}
      </ul>
      {arrivati.ricevutaFirmata && <p className="text-base wrap-anywhere">{arrivati.ricevutaFirmata}</p>}
      {arrivati.altre.length > 0 && (
        <div className="flex flex-col gap-1 border-t border-linea pt-4">
          <h3 className="text-secondario font-forte text-testo-secondario">Altre contabili di questo mese</h3>
          {arrivati.altre.map((c) => (
            <VediLaContabile key={c.href} {...c} />
          ))}
        </div>
      )}
    </section>
  );
}

const Mese = ({ testo }: { testo: string | undefined }) => (
  <p className="flex items-center gap-2 text-secondario font-forte text-rame">
    <span aria-hidden="true" className="h-0.5 w-5 shrink-0 rounded-full bg-rame" />
    {testo}
  </p>
);

// Di un mese consegnato (sessione 6d): da quanto era pagato a quanto è andato a chi possiede.
const Conto = ({ testo }: { testo: string | undefined }) => testo && <p className="basis-full text-secondario text-testo-secondario tabular-nums wrap-anywhere">{unita(testo)}</p>;

const SCARICATA = "Ricevuta scaricata. La trovi nella cartella Download: allegala alla tua email o al messaggio.";
const conIcona = "flex min-w-fit flex-1 items-center justify-center gap-2";

// «Invia» apre il «Condividi» del dispositivo con il PDF; dove non si può, lo scarica e dice dove trovarlo (DESIGN.md,
// «Invia»). Il file si prende prima del tocco: Safari apre «Condividi» solo mentre risponde al tocco
// (docs/ricerca/inizio-costruzione-piattaforma.md, §8). I due pulsanti sono collegamenti al file: senza JavaScript
// scaricano tutti e due.
function InviaOScarica({ pdf, nome, titolo }: { pdf: string; nome: string; titolo: string }) {
  const file = useRef<File | null>(null);
  const [esito, setEsito] = useState("");
  useEffect(() => {
    if (!("canShare" in navigator)) return;
    const ferma = new AbortController();
    fetch(pdf, { signal: ferma.signal })
      .then(async (risposta) => {
        // Con la sessione finita arriva la pagina d'accesso: non è una ricevuta.
        if (!risposta.ok || risposta.redirected || risposta.headers.get("content-type") !== "application/pdf") return;
        file.current = new File([await risposta.blob()], nome, { type: "application/pdf" });
      })
      // Senza il file resta «Scarica».
      .catch(() => undefined);
    return () => {
      ferma.abort();
    };
  }, [pdf, nome]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <a
          href={pdf}
          download={nome}
          className={`${pulsantePrincipale} ${conIcona} w-auto`}
          onClick={(evento) => {
            const files = file.current ? [file.current] : [];
            if (files.length === 0 || !navigator.canShare({ files })) {
              setEsito(SCARICATA);
              return;
            }
            evento.preventDefault();
            setEsito("");
            navigator.share({ files, title: titolo }).catch((errore: unknown) => {
              // Chi chiude «Condividi» senza scegliere non ha sbagliato niente.
              if ((errore as Error).name !== "AbortError") setEsito("Il telefono non ha aperto «Condividi». Tocca «Scarica» e allega il file.");
            });
          }}
        >
          <Icona nome="invia" spessa className="size-4.5" />
          Invia
        </a>
        <a href={pdf} download={nome} className={`${pulsanteSecondario} ${conIcona} w-auto`}>
          <Icona nome="scarica" spessa className="size-4.5" />
          Scarica
        </a>
      </div>
      <p role="status" className={esito ? "rounded-interno bg-tenue px-4 py-3 text-base" : "sr-only"}>
        {esito}
      </p>
    </div>
  );
}

// Con più acconti nello stesso mese: le altre ricevute, una per riga.
export function AltreDelMese({ altre }: { altre: RicevuteInPagina["altre"] }) {
  if (altre.length === 0) return null;
  return (
    <Sezione id="altre" titolo="Altre ricevute di questo mese">
      <ul>
        {altre.map((r) => (
          <li key={r.href} className="border-b border-linea last:border-b-0">
            <Link to={r.href} className="flex min-h-11 items-center gap-4 py-3 hover:bg-tenue">
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-base font-forte wrap-anywhere">{r.titolo}</span>
                <span className="text-secondario text-testo-secondario">{r.testo}</span>
              </span>
              <Icona nome="avanti" className="size-4 text-testo-secondario" />
            </Link>
          </li>
        ))}
      </ul>
    </Sezione>
  );
}

export function FattiDelMese({ titolo, fatti }: NonNullable<RicevuteInPagina["mese"]>) {
  return (
    <Sezione id="mese" titolo={titolo}>
      <dl className="flex flex-col">
        {fatti.map((f) => (
          <Dato key={f.nome} nome={f.nome}>
            {f.valore}
          </Dato>
        ))}
      </dl>
    </Sezione>
  );
}
