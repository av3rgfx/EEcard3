import { useIlTempoDiVederla } from "../componenti.tsx";
import { euro } from "./importi.ts";

// I soldi già scritti per una casa, da guardare prima di scriverne altri: «Registra il bonifico» (sessione 7b) e «Soldi arrivati a …»
// (7f). Sempre in vista gli ultimi, perché gli stessi soldi può averli già scritti un'altra persona.
export type RigaDeiSoldi = { id: string; importo: number; cosa: string; dettaglio: string };

function Righe({ righe }: { righe: readonly RigaDeiSoldi[] }) {
  return (
    <ul className="flex flex-col">
      {righe.map((s) => (
        <li key={s.id} className="flex flex-col border-t border-linea-leggera py-3 first:border-t-0">
          <span className="text-base wrap-anywhere">
            <span className="font-forte whitespace-nowrap tabular-nums">{euro(s.importo)}</span> {s.cosa}
          </span>
          <span className="text-secondario text-testo-secondario wrap-anywhere">{s.dettaglio}</span>
        </li>
      ))}
    </ul>
  );
}

const QUANTI_IN_VISTA = 3;
export function GiaScritti({ righe, perChi }: { righe: readonly RigaDeiSoldi[]; perChi: string }) {
  const altri = righe.slice(QUANTI_IN_VISTA);
  return (
    <section aria-labelledby="gia-scritti" className="flex flex-col gap-1">
      <h2 id="gia-scritti" className="text-sezione">
        Soldi già scritti
      </h2>
      {righe.length === 0 ? <p className="text-base text-testo-secondario wrap-anywhere">Nell&apos;ultimo anno, {perChi}, niente.</p> : <Righe righe={righe.slice(0, QUANTI_IN_VISTA)} />}
      {altri.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center self-start text-base font-forte text-rame underline underline-offset-4">{altri.length === 1 ? "Un altro" : `Altri ${String(altri.length)}`} nell&apos;ultimo anno</summary>
          <Righe righe={altri} />
        </details>
      )}
    </section>
  );
}

// Al loro posto, quando uno di quelli potrebbe essere proprio questi soldi: la domanda, con la spunta che risponde. La spunta compare dove
// c'era altro, e il secondo di due tocchi veloci ci cadrebbe sopra: per un momento non ascolta (sessione 7f).
export function SonoAltriSoldi({ domanda, righe, risposto, rispondi, fermo }: { domanda: string; righe: readonly RigaDeiSoldi[]; risposto: boolean; rispondi: (visti: string[]) => void; fermo: boolean }) {
  const quali = righe.map((s) => s.id).join(",");
  const troppoPresto = useIlTempoDiVederla(quali);
  return (
    <fieldset disabled={fermo} className="flex min-w-0 flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3">
      <legend className="float-left w-full text-sezione text-ambra">{domanda}</legend>
      <div role="status">
        <Righe righe={righe} />
      </div>
      <label className="flex min-h-11 items-center gap-3 border-t border-linea-leggera pt-3">
        <input
          type="checkbox"
          name="altri-soldi"
          value={quali}
          checked={risposto}
          onChange={(evento) => {
            if (!troppoPresto(evento)) rispondi(evento.target.checked ? righe.map((s) => s.id) : []);
          }}
          className="size-6 shrink-0 accent-rame"
        />
        <span className="text-base font-forte">Sono altri soldi</span>
      </label>
    </fieldset>
  );
}
