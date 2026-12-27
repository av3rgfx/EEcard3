// Chi ha aspettato il suo massimo: se ne va senza aver fatto niente.
export class TroppaAttesa extends Error {
  readonly code = "TROPPA_ATTESA";
  constructor() {
    super("Troppi davanti nella fila");
    this.name = "TroppaAttesa";
  }
}

// Una fila: al massimo «posti» lavori insieme, gli altri aspettano il loro turno senza tenere occupato niente. «di»: di chi è il lavoro. Fra chi
// aspetta passa prima chi non è passato da più tempo, e a parità chi è arrivato prima: né uno solo né più persone d'accordo, con tanti lavori in
// fila, fanno aspettare gli altri. «davanti»: passa prima di chi aspetta, mai prima di chi lavora; ma dopo ognuno dei suoi ne passano tre degli
// altri, se aspettano, così nessuno resta fermo per sempre. Senza «alMassimoMs» si aspetta finché serve.
const POI_GLI_ALTRI = 3;
type Attesa = { di: string | undefined; parti: () => void };
export function fila(posti: number) {
  let liberi = posti;
  let passati = POI_GLI_ALTRI;
  const [davanti, dietro]: [Attesa[], Attesa[]] = [[], []];
  // L'ultimo turno di ognuno, finché qualcuno aspetta.
  const passato = new Map<string, number>();
  let turni = 0;
  const segna = (di: string | undefined) => {
    turni += 1;
    if (di !== undefined) passato.set(di, turni);
  };
  const quando = ({ di }: Attesa) => (di === undefined ? 0 : (passato.get(di) ?? 0));
  const togli = (attesa: Attesa[]) => {
    const [primo] = attesa.toSorted((a, b) => quando(a) - quando(b));
    if (primo) attesa.splice(attesa.indexOf(primo), 1);
    return primo;
  };
  const turno = (attesa: Attesa[], di: string | undefined, alMassimoMs: number | undefined) =>
    new Promise<void>((tocca, basta) => {
      const orologio =
        alMassimoMs === undefined
          ? undefined
          : setTimeout(() => {
              attesa.splice(attesa.indexOf(suo), 1);
              basta(new TroppaAttesa());
            }, alMassimoMs);
      const suo = {
        di,
        parti: () => {
          clearTimeout(orologio);
          tocca();
        },
      };
      attesa.push(suo);
    });
  const prossimo = () => {
    const tocca = passati >= POI_GLI_ALTRI || dietro.length === 0 ? togli(davanti) : undefined;
    passati = tocca ? 0 : passati + 1;
    return tocca ?? togli(dietro);
  };
  return async <T>(lavoro: () => Promise<T>, chi: { davanti?: boolean; di?: string; alMassimoMs?: number } = {}): Promise<T> => {
    if (liberi > 0) {
      liberi -= 1;
      segna(chi.di);
    } else await turno(chi.davanti ? davanti : dietro, chi.di, chi.alMassimoMs);
    try {
      return await lavoro();
    } finally {
      // Il posto passa direttamente a chi tocca, oppure torna libero.
      const primo = prossimo();
      if (primo) {
        segna(primo.di);
        primo.parti();
      } else {
        liberi += 1;
        passati = POI_GLI_ALTRI;
        passato.clear();
      }
    }
  };
}
