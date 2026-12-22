// Il disegno generico della casa (scelta dell'agente I del pezzo 2, ticket
// .scratch/attivazione-in-ufficio/01-revisione-attivazione.md): uguale per tutte le case finché non arriva la facciata
// disegnata con le foto (pezzo 12, DESIGN.md, «Foto e illustrazione della casa»). È solo decorazione: l'indirizzo resta
// testo accanto, e lo screen reader non lo legge. Colori dai token, anche nel tema scuro.
function Tratti() {
  return (
    <>
      <rect x="0" y="0" width="64" height="64" rx="12" className="fill-accento-fondo" />
      <path d="M12 30 32 14l20 16" className="fill-none stroke-rame" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 28v22h32V28" className="fill-carta stroke-rame" strokeWidth="2" strokeLinejoin="round" />
      <rect x="21" y="33" width="7" height="7" rx="1" className="fill-tenue stroke-rame" strokeWidth="1.5" />
      <rect x="36" y="33" width="7" height="7" rx="1" className="fill-tenue stroke-rame" strokeWidth="1.5" />
      <path d="M28 50v-6a4 4 0 0 1 8 0v6" className="fill-accento-fondo stroke-rame" strokeWidth="1.5" />
    </>
  );
}

export function DisegnoDellaCasa({ className = "size-16" }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={`shrink-0 ${className}`}>
      <Tratti />
    </svg>
  );
}

// Negli elenchi lunghi il disegno si scrive una volta sola e ogni riga lo richiama: stesso aspetto, pagina più leggera
// («/lavoro/coda» è vicina al suo limite di tempo, prova/tetti-velocita.json).
export function DisegnoCondiviso({ id }: { id: string }) {
  return (
    <svg aria-hidden="true" className="hidden">
      <symbol id={id} viewBox="0 0 64 64">
        <Tratti />
      </symbol>
    </svg>
  );
}

export function RichiamoDelDisegno({ id, className = "size-16" }: { id: string; className?: string }) {
  return (
    <svg aria-hidden="true" className={`shrink-0 ${className}`}>
      <use href={`#${id}`} />
    </svg>
  );
}
