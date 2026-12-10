// Pezzi comuni delle pagine d'accesso (DESIGN.md, «Componenti e token»): pulsanti, campo di testo e il riquadro
// ambra dell'errore al suo posto.
export const pulsantePrincipale =
  "min-h-11 w-full rounded-interno bg-principale px-5 py-3 text-base font-forte text-su-principale transition-transform duration-(--durata-pressione) active:scale-97 disabled:opacity-60 motion-reduce:active:scale-100";
export const pulsanteSecondario =
  "min-h-11 w-full rounded-interno bg-pulsante-secondario px-5 py-3 text-center text-base font-forte text-testo";
export const pulsanteTesto = "min-h-11 rounded-interno px-1 text-base font-forte text-rame underline underline-offset-4";
export const campoDiTesto =
  "min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo aria-invalid:border-ambra";

// Il riquadro ambra sotto il pulsante («Errore al suo posto»). Ciò che non è un errore di chi legge si annuncia senza
// interrompere.
export function Riquadro({ id, testo, annuncio = "alert" }: { id: string; testo: string; annuncio?: "alert" | "status" }) {
  return (
    <p id={id} role={annuncio} className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra">
      {testo}
    </p>
  );
}
