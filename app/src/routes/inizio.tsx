import { Link } from "react-router";

// Pagina minima, provvisoria: porta all'entrata dei clienti finché non si decide che cosa mostra l'indirizzo base
// (controlli di fine pezzo delle fondamenta, 13/12/2026: chi apriva l'indirizzo non trovava come entrare).
export function meta() {
  return [{ title: "Connetto" }];
}

export default function Inizio() {
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-md flex-col justify-center gap-6 px-6 py-10">
      <h1 className="text-titolo">Connetto</h1>
      <p className="text-base text-testo-secondario">In costruzione.</p>
      <Link to="/entra" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Entra in Connetto
      </Link>
    </main>
  );
}
