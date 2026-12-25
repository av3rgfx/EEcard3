// Pezzi piccoli che le pagine dei clienti hanno in comune.
export const collegamento = "inline-flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4";

const CHIAMA = "chiama ƎE";
// «chiama ƎE» con il numero, che si tocca e chiama, da quando ƎE lo dà (scelta dell'agente D del pezzo 4).
export function ConIlNumero({ testo, telefono }: { testo: string; telefono: string | null }) {
  const dove = testo.indexOf(CHIAMA) + CHIAMA.length;
  if (!telefono || !testo.includes(CHIAMA)) return testo;
  return (
    <>
      {testo.slice(0, dove)} al{" "}
      <a href={`tel:${telefono.replace(/[^+\d]/g, "")}`} className="font-forte whitespace-nowrap text-rame underline underline-offset-4">
        {telefono}
      </a>
      {testo.slice(dove)}
    </>
  );
}
