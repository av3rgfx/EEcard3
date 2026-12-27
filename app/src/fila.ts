// Chi ha aspettato il suo massimo: se ne va senza aver fatto niente.
export class TroppaAttesa extends Error {
  readonly code = "TROPPA_ATTESA";
  constructor() {
    super("Troppi davanti nella fila");
    this.name = "TroppaAttesa";
  }
}

// Una fila: al massimo «posti» lavori insieme, gli altri aspettano il loro turno nell'ordine in cui sono arrivati, senza
// tenere occupato niente. «davanti»: passa prima di chi aspetta, mai prima di chi lavora. Senza «alMassimoMs» si aspetta finché serve.
export function fila(posti: number) {
  let liberi = posti;
  const [davanti, dietro]: [(() => void)[], (() => void)[]] = [[], []];
  const turno = (attesa: (() => void)[], alMassimoMs: number | undefined) =>
    new Promise<void>((tocca, basta) => {
      const orologio =
        alMassimoMs === undefined
          ? undefined
          : setTimeout(() => {
              attesa.splice(attesa.indexOf(parti), 1);
              basta(new TroppaAttesa());
            }, alMassimoMs);
      const parti = () => {
        clearTimeout(orologio);
        tocca();
      };
      attesa.push(parti);
    });
  return async <T>(lavoro: () => Promise<T>, chi: { davanti?: boolean; alMassimoMs?: number } = {}): Promise<T> => {
    if (liberi > 0) liberi -= 1;
    else await turno(chi.davanti ? davanti : dietro, chi.alMassimoMs);
    try {
      return await lavoro();
    } finally {
      // Il posto passa direttamente a chi è in testa alla fila, oppure torna libero.
      const prossimo = davanti.shift() ?? dietro.shift();
      if (prossimo) prossimo();
      else liberi += 1;
    }
  };
}
