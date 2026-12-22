// Prima dell'app, con «node --import»: sposta l'orologio del server all'ora scritta in OROLOGIO, che poi va avanti da sé.
// Serve alle storie che accadono in un giorno preciso (docs/storie-di-prova.md): solo nella prova, mai nell'app.
const Vero = Date;
const scarto = Vero.parse(process.env.OROLOGIO ?? "") - Vero.now();
if (Number.isNaN(scarto)) throw new Error("OROLOGIO: serve un'ora, come 2027-02-01T08:15:00+01:00");
globalThis.Date = class extends Vero {
  constructor(...argomenti: [] | ConstructorParameters<typeof Date>) {
    if (argomenti.length === 0) super(Vero.now() + scarto);
    else super(...(argomenti as [number]));
  }
  static override now() {
    return Vero.now() + scarto;
  }
} as DateConstructor;
