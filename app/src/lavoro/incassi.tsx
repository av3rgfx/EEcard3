import { Link } from "react-router";
import { Icona } from "../icone.tsx";

// Gli incassi registrati, uno per riga, ciascuno con la sua ricevuta (sessione 5d): quelli di oggi nella coda e gli ultimi
// nella pagina della persona. La riga apre «Incasso registrato», dove stanno il foglio e il PDF.
export type IncassoInElenco = { id: string; a: string; importo: string; cosa: string; dove: string | null; quando: string; ricevuta: string };

export function Incassi({ incassi }: { incassi: IncassoInElenco[] }) {
  return (
    <ul className="flex flex-col">
      {incassi.map((i) => (
        <li key={i.id} className="border-b border-linea last:border-b-0 max-laterale:border-contorno/35">
          <Link to={i.a} className="-mx-2 flex min-h-12 items-center gap-3 rounded-interno px-2 py-2 hover:bg-tenue">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex flex-wrap items-baseline justify-between gap-x-4 text-base">
                <span className="min-w-0 wrap-anywhere">{i.cosa}</span>
                <span className="font-forte whitespace-nowrap tabular-nums">{i.importo}</span>
              </span>
              {i.dove && <span className="text-secondario wrap-anywhere text-testo-secondario">{i.dove}</span>}
              <span className="text-secondario wrap-anywhere text-testo-secondario tabular-nums">
                {i.quando} · ricevuta {i.ricevuta}
              </span>
            </span>
            <Icona nome="avanti" className="size-4 text-testo-secondario" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
