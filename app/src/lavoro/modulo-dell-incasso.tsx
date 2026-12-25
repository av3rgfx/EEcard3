import { Link, useSearchParams } from "react-router";
import { comeCollegamento, secondarioNelFoglio } from "../componenti.tsx";
import { nomeDeiMesi } from "./correzione.ts";
import { euro } from "./importi.ts";
import { entroQuando, manca, type MeseDaIncassare } from "./incasso.ts";

// I pezzi in comune fra «Registra l'incasso» e «Registra il bonifico» (sessioni 5b e 7b).

// Un mese come lo manda il modulo: con quanto mancava quando la pagina si è aperta. Se intanto è cambiato, il server lo vede.
export const valoreDi = (m: MeseDaIncassare) => `${m.mese}/${String(manca(m))}`;

export function MesiDaSpuntare({ mesi, oggi, spuntati, cambia }: { mesi: readonly (MeseDaIncassare & { daPrima: string | null })[]; oggi: string; spuntati: readonly string[]; cambia: (nuovi: string[]) => void }) {
  return mesi.map((m) => {
    const valore = valoreDi(m);
    return (
      <label key={m.mese} className="flex min-h-14 items-center gap-3 border-b border-linea-leggera py-3 last:border-b-0">
        <input
          type="checkbox"
          name="mesi"
          value={valore}
          checked={spuntati.includes(valore)}
          onChange={(evento) => {
            cambia(evento.target.checked ? [...spuntati, valore] : spuntati.filter((s) => s !== valore));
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
  });
}

export function Niente({ torna, titolo, testo }: { torna: { a: string; testo: string }; titolo: string; testo: string }) {
  return (
    <>
      <div className="flex flex-col gap-1">
        <h2 className="text-sezione">{titolo}</h2>
        <p className="text-base">{testo}</p>
      </div>
      <Link to={torna.a} className={`${secondarioNelFoglio} ${comeCollegamento} laterale:flex-none laterale:self-start`}>
        {torna.testo}
      </Link>
    </>
  );
}

// Una casa appena entrata può avere un mese ancora aperto che Connetto non conosce: si aggiunge dalla scheda della casa.
export function MeseDaPrima() {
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
