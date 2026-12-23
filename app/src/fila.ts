// Una fila: al massimo «posti» lavori insieme, gli altri aspettano il loro turno nell'ordine in cui sono arrivati, senza
// tenere occupato niente.
export function fila(posti: number) {
  let liberi = posti;
  const inAttesa: (() => void)[] = [];
  return async <T>(lavoro: () => Promise<T>): Promise<T> => {
    if (liberi > 0) liberi -= 1;
    else await new Promise<void>((tocca) => inAttesa.push(tocca));
    try {
      return await lavoro();
    } finally {
      // Il posto passa direttamente a chi è in testa alla fila, oppure torna libero.
      const prossimo = inAttesa.shift();
      if (prossimo) prossimo();
      else liberi += 1;
    }
  };
}
