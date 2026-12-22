import { useId, type CSSProperties, type ReactNode } from "react";
import { pulsanteSulFondo } from "../componenti.tsx";
import { Icona } from "../icone.tsx";
import { misuraDelNome, type Tessera } from "./tessera.ts";

// La tessera di rame, disegnata dalla pagina (DESIGN.md, «Tessera digitale»; stile in src/tema.css, «.tessera»). È
// decorativa: per lo screen reader c'è la riga sotto, «Marta Ferri · proprietaria · EE-7730-15 · da ottobre 2026».

// I segni di assets/marchio: C–Legame regolare da 32 px, piccolo fra 16 e 31 (assets/marchio/README.md), e ƎE.
export function Legame({ piccolo = false, className }: { piccolo?: boolean; className: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 96 96" className={`shrink-0 fill-current ${className}`}>
      {piccolo ? (
        <>
          <path d="M12 60V36C12 19.43 22.75 6 39 6S66 19.43 66 36V42H54V36C54 25.96 48.4 18 39 18S24 25.96 24 36V60H12Z" />
          <path d="M84 36V60C84 76.57 73.25 90 57 90S30 76.57 30 60V54H42V60C42 70.04 47.6 78 57 78S72 70.04 72 60V36H84Z" />
        </>
      ) : (
        <>
          <path d="M12 60V34C12 18.5 24.5 6 40 6S68 18.5 68 34V43H54V34C54 26.3 47.7 20 40 20S26 26.3 26 34V60H12Z" />
          <path d="M84 36V62C84 77.5 71.5 90 56 90S28 77.5 28 62V53H42V62C42 69.7 48.3 76 56 76S70 69.7 70 62V36H84Z" />
        </>
      )}
    </svg>
  );
}

const LogoDiEE = ({ className }: { className: string }) => (
  <svg aria-hidden="true" viewBox="0 0 2140 1440" className={`fill-current ${className}`}>
    <path d="M930 1440L930 0L0 0L0 225.7L689.3 225.7L689.3 581.3L120 581.3L120 807L689.3 807L689.3 1214.3L0 1214.3L0 1440ZM1210 1440L1210 0L2140 0L2140 225.7L1450.7 225.7L1450.7 581.3L2020 581.3L2020 807L1450.7 807L1450.7 1214.3L2140 1214.3L2140 1440Z" />
  </svg>
);

// Quanto spazio ha il nome: dal margine al simbolo grande, che non copre mai (in centesimi della larghezza).
const POSTO_DEL_NOME = 57;

// Un testo che si incide una lettera alla volta (benvenuto): «da» è quante lettere sono già incise.
function Inciso({ testo, da }: { testo: string; da: number | null }) {
  if (da === null) return testo;
  return Array.from(testo).map((lettera, n) => (
    <span key={n} className="si-incide" style={{ "--lettera": da + n } as CSSProperties}>
      {lettera}
    </span>
  ));
}

// «incidi»: le lettere si incidono e passa il riflesso (benvenuto). «miniatura»: solo i marchi, per la barra laterale.
export function Fronte({ tessera, incidi = false, miniatura = false }: { tessera: Tessera; incidi?: boolean; miniatura?: boolean }) {
  const lettere = (prima: number) => (incidi ? prima : null);
  return (
    <div aria-hidden="true" className="tessera w-full text-left select-none">
      <Legame className="inciso absolute right-[6cqw] bottom-[7cqw] size-[31cqw] opacity-45" />
      <span className="inciso absolute top-[6cqw] left-[6cqw] flex items-center gap-[1.9cqw]">
        <Legame piccolo={!miniatura} className="size-[7.4cqw]" />
        <span className="text-[5.6cqw] leading-none font-[650] tracking-[-0.02em]">Connetto</span>
      </span>
      <LogoDiEE className="inciso absolute top-[6.9cqw] right-[6cqw] h-[5.2cqw]" />
      {!miniatura && (
        <div className="inciso absolute bottom-[6cqw] left-[6cqw] flex flex-col" style={{ width: `${String(POSTO_DEL_NOME)}cqw` }}>
          <span className="text-[4cqw] leading-tight font-forte">
            <Inciso testo={tessera.ruolo} da={lettere(0)} />
          </span>
          <span
            data-nome=""
            className="mt-[0.6cqw] leading-[1.08] font-bold tracking-[-0.01em] wrap-anywhere"
            style={{ fontSize: `${String(misuraDelNome(tessera.nome, POSTO_DEL_NOME))}cqw` }}
          >
            <Inciso testo={tessera.nome} da={lettere(tessera.ruolo.length)} />
          </span>
          <span className="mt-[2.4cqw] text-[5cqw] leading-tight font-forte tabular-nums">
            <Inciso testo={tessera.codice} da={lettere(tessera.ruolo.length + tessera.nome.length)} />
          </span>
          <span className="text-[3.6cqw] leading-tight font-forte">
            <Inciso testo={`da ${tessera.da}`} da={lettere(tessera.ruolo.length + tessera.nome.length + tessera.codice.length)} />
          </span>
        </div>
      )}
      {incidi && <span className="riflesso absolute inset-y-0 left-0 w-[32%] bg-linear-to-r from-transparent via-white/45 to-transparent" />}
    </div>
  );
}

function Retro({ tessera }: { tessera: Tessera }) {
  return (
    <div aria-hidden="true" className="tessera flex w-full flex-col justify-between p-[7cqw] select-none">
      <span className="inciso text-[4cqw] leading-tight font-forte">Mostrala in agenzia: con questo codice ti trovano subito.</span>
      <span className="inciso text-[12.5cqw] leading-none font-bold tracking-[-0.01em] tabular-nums">{tessera.codice}</span>
      <span className="inciso flex items-end justify-between gap-[4cqw]">
        <span className="text-[3.6cqw] leading-tight font-forte">Non apre Connetto e non serve per pagare.</span>
        <LogoDiEE className="h-[5.2cqw] shrink-0" />
      </span>
    </div>
  );
}

// La riga sotto la tessera: «Marta Ferri · proprietaria · EE-7730-15 · da ottobre 2026». La tessera è decorativa: chi usa
// uno screen reader, e chi non legge bene sul rame, legge questa. Il codice non va a capo sul trattino. «grande»: il codice
// sopra e grande, perché al banco si legge da lontano o si detta; le parole e il loro ordine nella pagina non cambiano.
export function RigaDellaTessera({ tessera, grande = false, className = "" }: { tessera: Tessera; grande?: boolean; className?: string }) {
  if (grande)
    return (
      <p className={`flex flex-wrap items-baseline gap-x-[0.25em] text-base ${className}`}>
        <span className="min-w-0 wrap-anywhere">
          {tessera.nome} · {tessera.ruolo} ·{" "}
        </span>
        <span className="order-first w-full text-titolo whitespace-nowrap tabular-nums">{tessera.codice}</span>
        <span className="sr-only"> · </span>
        <span>da {tessera.da}</span>
      </p>
    );
  return (
    <p className={`text-base wrap-anywhere ${className}`}>
      {tessera.nome} · {tessera.ruolo} · <span className="whitespace-nowrap tabular-nums">{tessera.codice}</span> · da {tessera.da}
    </p>
  );
}

// Fronte e retro: si gira toccandola, o con «Gira la tessera». È una casella vera, quindi va anche senza JavaScript.
// «children»: ciò che va letto con i dati della tessera, prima del pulsante.
export function TesseraCheSiGira({ tessera, children }: { tessera: Tessera; children?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <input id={id} type="checkbox" aria-label={`Gira la tessera ${tessera.codice}`} className="peer sr-only" />
      <label htmlFor={id} aria-hidden="true" className="block cursor-pointer perspective-distant peer-checked:[&>span]:rotate-y-180">
        <span className="gira relative block transform-3d">
          <span className="block backface-hidden">
            <Fronte tessera={tessera} />
          </span>
          <span className="absolute inset-0 block rotate-y-180 backface-hidden">
            <Retro tessera={tessera} />
          </span>
        </span>
      </label>
      <div className="flex flex-col gap-1 pb-1">
        <RigaDellaTessera tessera={tessera} grande />
        {children}
      </div>
      <label
        htmlFor={id}
        aria-hidden="true"
        className={`${pulsanteSulFondo} cursor-pointer select-none laterale:self-start laterale:px-6 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-rame`}
      >
        <Icona nome="gira" spessa className="size-4.5" />
        Gira la tessera
      </label>
    </div>
  );
}
