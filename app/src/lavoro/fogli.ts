import { DELLE_FOTO, FOTO_DI_UN_DOCUMENTO } from "./foto.ts";
import { FotoNonVa, giraGliAngoli, sullaFotoDiPartenza, TUTTA_LA_FOTO, type Angoli, type Immagine, type PercheNonVa, type Preparata } from "./prepara-la-foto.ts";

// Le pagine fotografate di un documento, finché la pagina è aperta (pezzo 7, sessione 7k; ARCHITECTURE.md, «Esiti della sessione 7k»). Una foto per
// volta si prepara, e una per volta parte, mentre si guarda: ognuna tiene il numero che le dà il server, e alla fine i numeri si uniscono in
// ordine. Ciò che si vede è lo stesso file che parte. Niente resta nella memoria del browser: chi ricarica la pagina ricomincia.

// «attesa»: deve ancora partire. «riprovo»: non è arrivata, e riparte da sola fra poco. «ferma»: non ci riprova più da sola.
export type Invio = { stato: "attesa" | "riprovo" } | { stato: "parte"; percento: number } | { stato: "arrivata"; numero: string } | { stato: "ferma"; testo: string; siRiprova: boolean };
export type Pagina = {
  chiave: number;
  file: File;
  // Cambia ogni volta che cambia ciò che si vede: ciò che arriva per una di prima non conta più.
  versione: number;
  preparo: boolean;
  intera: Immagine | null;
  dritta: Immagine | null;
  come: "intera" | "dritta";
  // Di quanti quarti è girata, verso destra: la foto intera, e il foglio raddrizzato.
  giri: { intera: number; dritta: number };
  // Dove sembra essere il foglio, o dove l'ha messo chi guarda; null: non si vede. Sulla foto intera com'è girata adesso.
  angoli: Angoli | null;
  strumento: boolean;
  // Le linee sul foglio sono da guardare: finché non si raddrizza, o si lascia la foto com'è, non parte.
  correggi: boolean;
  // «com'era»: ciò che la pagina sapeva quando questa immagine è comparsa. Se cambiarla non riesce, si torna lì.
  vista: (Immagine & { url: string; comEra: Pick<Pagina, "come" | "giri" | "angoli" | "correggi"> }) | null;
  // Da quando si vede: chi gira una foto tre volte ne manda una sola.
  daQuando: number;
  invio: Invio;
};
// «rileggi»: cresce quando il server risponde altro, e la pagina va riletta. I mesi, intanto, possono essere stati pagati, o l'ingresso scaduto.
// «leggo»: quante scelte si stanno ancora leggendo, prima di sapere se sono foto. Dell'avviso, «di»: la pagina che non si è riusciti a cambiare, e
// quando ci si riesce non è più vero; «subito»: risponde a chi ha appena scelto un file, e non arriva mentre si fa altro.
type Avviso = { testo: string; nome: string | null; di: number | null; subito: boolean };
// «mancano»: i nomi delle foto scelte che non si sono aperte. L'avviso può restare fuori dallo schermo, e se ne va; questi restano fino all'invio.
export type Stato = { pagine: readonly Pagina[]; avviso: Avviso | null; mancano: readonly string[]; annuncio: string; rileggi: number; leggo: number };

export type Risposta = { id: string } | { rifiuto: string; riprova: boolean } | "caduta" | "sito" | "altro";
export type Strumenti = {
  percheNonVa: (file: File) => Promise<PercheNonVa | null>;
  prepara: (file: File) => Promise<Preparata>;
  raddrizza: (file: File, intera: Blob, angoli: Angoli) => Promise<Immagine | null>;
  gira: (jpeg: Blob, giri: number) => Promise<Immagine>;
  manda: (jpeg: Blob, segnale: AbortSignal, partito: (percento: number) => void) => Promise<Risposta>;
  // Il server non la prende, e riprovare non serve: che cosa si può fare dipende da chi manda.
  senzaRimedio: string;
};

// Quanto si aspetta prima di mandarla, e prima di ogni nuova prova. Finite queste si ferma e lo dice: con il disco del server pieno il
// collegamento cade ogni volta, e riprovare per sempre consumerebbe la rete di chi manda.
export const PRIMA_DI_MANDARLA_MS = 1_200;
export const PRIMA_DI_RIPROVARE_MS = [2_000, 5_000, 12_000] as const;
export const PRIMA_DI_RIUNIRE_MS = 3_000;
// Quanto si aspetta un lavoro lasciato a metà da chi ha cambiato idea: un file lontano può non arrivare mai.
export const UN_LAVORO_LASCIATO_MS = 10_000;

const NON_VA: Record<PercheNonVa, string> = {
  "non-si-legge": "Questa foto non si legge più. Sceglila di nuovo.",
  heic: "Questa foto è in un formato dell'iPhone che questo browser non sa aprire. Caricala dall'iPhone, oppure salvala come JPEG e riprova.",
  "non-si-apre": "Questa foto non si apre: è rovinata, o in un formato che questo browser non conosce. Rifalla, o manda il PDF della banca.",
  "non-si-prepara": DELLE_FOTO["non-si-prepara"],
  browser: "Questo browser nasconde le immagini alle pagine, e la foto arriverebbe illeggibile. Manda il PDF della banca, o prova con un altro browser.",
};

export class Fogli {
  readonly #strumenti: Strumenti;
  readonly #chiAscolta = new Set<() => void>();
  #stato: Stato = { pagine: [], avviso: null, mancano: [], annuncio: "", rileggi: 0, leggo: 0 };
  #prossimaChiave = 1;
  // I lavori sulle foto, uno dopo l'altro: due foto aperte insieme possono finire la memoria di un telefono. Anche fra le pagine di prima e quelle
  // nuove, quando si sceglie un altro file mentre una si prepara.
  static #lavori: Promise<void> = Promise.resolve();
  static #alMassimo = (lavoro: Promise<unknown>) => Promise.race([lavoro.then(() => undefined), new Promise<void>((r) => setTimeout(r, UN_LAVORO_LASCIATO_MS))]);
  // Come lasciare a metà ciò che si sta facendo di una pagina.
  readonly #aMeta = new Map<number, () => void>();
  #chiuso = false;
  #corsa: Promise<void> | undefined;
  #inViaggio: { chiave: number; ferma: AbortController } | undefined;
  #fretta = false;
  #sveglia: ReturnType<typeof setTimeout> | undefined;

  constructor(strumenti: Strumenti) {
    this.#strumenti = strumenti;
  }

  // Ciò che si è già mostrato a chi guarda. Chi lavora può nascondere questo pezzo di pagina e farlo tornare, mentre scrive altro: il fuoco resta lì.
  readonly visto: { ordine: string; avviso: Avviso | null } = { ordine: "", avviso: null };
  readonly ascolta = (chi: () => void) => {
    this.#chiAscolta.add(chi);
    return () => this.#chiAscolta.delete(chi);
  };
  readonly adesso = () => this.#stato;

  // Tutte o nessuna: se sono troppe non se ne prende una parte, perché mancherebbe una pagina senza dirlo.
  aggiungi(file: readonly File[]) {
    if (this.#chiuso) return;
    const { pagine, mancano } = this.#stato;
    if (pagine.length + file.length > FOTO_DI_UN_DOCUMENTO) {
      this.avvisa(DELLE_FOTO["troppe-foto"]);
      return;
    }
    const nuove = file.map((f): Pagina => ({
      chiave: this.#prossimaChiave++, file: f, versione: 0, preparo: true, intera: null, dritta: null, come: "intera", giri: { intera: 0, dritta: 0 },
      angoli: null, strumento: false, correggi: false, vista: null, daQuando: 0, invio: { stato: "attesa" },
    }));
    // Una che mancava, scelta di nuovo, non manca più: se nemmeno adesso si apre, il suo nome torna.
    this.#dici({ pagine: [...pagine, ...nuove], avviso: null, mancano: mancano.filter((nome) => !file.some((f) => f.name === nome)) });
    for (const { chiave } of nuove) this.#inFila(chiave, (p) => this.#prepara(p));
  }

  // Un file che sta in un altro posto, e non sul telefono, si legge piano: intanto non si invia, se no mancherebbe una pagina senza dirlo.
  async leggendo<T>(lettura: Promise<T>): Promise<T> {
    this.#dici({ leggo: this.#stato.leggo + 1 });
    try {
      return await lettura;
    } finally {
      this.#dici({ leggo: this.#stato.leggo - 1 });
    }
  }
  // Ciò che si è scelto non va, e le pagine che ci sono restano. Si legge finché non cambiano le pagine o si invia: dopo potrebbe non essere più vero.
  avvisa(testo: string, nome: string | null = null, subito = true) {
    this.#dici({ avviso: { testo, nome, di: null, subito } });
  }
  // Prima di metterne altre al posto di queste: se non ne va nessuna, dice perché. Una per volta e in fila con gli altri lavori, fino alla prima che va.
  // Anche qui un lavoro che non finisce si aspetta solo un po': può essere proprio la foto che si vuole cambiare.
  nessunaVa(altre: readonly File[]): Promise<string | null> {
    const prima = Fogli.#alMassimo(Fogli.#lavori);
    const esito = prima.then(async () => {
      const perche = new Set<string>();
      for (const file of altre) {
        const no = await this.#strumenti.percheNonVa(file);
        if (!no) return null;
        perche.add(NON_VA[no]);
      }
      return [...perche].join(" ");
    });
    Fogli.#lavori = prima.then(() => Fogli.#alMassimo(esito));
    return esito;
  }
  togli(chiave: number) {
    const n = this.#posto(chiave);
    this.#via(chiave);
    this.#dici({ avviso: null, annuncio: `Pagina ${String(n + 1)} tolta.` });
    // Se era quella ferma, le altre aspettavano lei.
    this.#fraPoco();
  }
  // Una pagina si scambia con quella prima.
  spostaPrima(chiave: number) {
    const n = this.#posto(chiave);
    const pagine = [...this.#stato.pagine];
    const [prima, questa] = [pagine[n - 1], pagine[n]];
    if (!prima || !questa) return;
    pagine.splice(n - 1, 2, questa, prima);
    this.#dici({ pagine, avviso: null, annuncio: `Adesso è la pagina ${String(n)}.` });
  }
  ruota(chiave: number) {
    this.#cambiaCiòCheSiVede(chiave, (p) => ({
      giri: { ...p.giri, [p.come]: (p.giri[p.come] + 1) % 4 },
      ...(p.come === "intera" && p.angoli && { angoli: giraGliAngoli(p.angoli) }),
    }), "Foto girata.");
  }
  usaComE(chiave: number) {
    this.#cambiaCiòCheSiVede(chiave, () => ({ come: "intera", correggi: false }), "La foto resta com'è.");
  }
  apriGliAngoli(chiave: number) {
    this.#cambiaCiòCheSiVede(chiave, () => ({ come: "intera", correggi: true }), "");
  }
  // «angoli»: sulla foto com'è girata adesso. Rimasti ai bordi della foto, un foglio da raddrizzare non c'è.
  raddrizza(chiave: number, angoli: Angoli) {
    if (angoli.every(({ x, y }, n) => x === TUTTA_LA_FOTO[n]?.x && y === TUTTA_LA_FOTO[n].y)) {
      this.usaComE(chiave);
      return;
    }
    this.#cambia(chiave, (p) => ({ ...this.#daRifare(p), angoli, correggi: false }));
    this.#inFila(chiave, async (p) => {
      const dritta = await this.#strumenti.raddrizza(p.file, p.intera?.jpeg ?? p.file, sullaFotoDiPartenza(angoli, p.giri.intera));
      if (dritta) this.#mostra(p, dritta, { dritta, come: "dritta", giri: { ...p.giri, dritta: 0 } }, "Foglio raddrizzato.");
      else if (this.#questa(chiave)?.versione === p.versione) {
        this.#nonCambia(chiave, "Non riusciamo a raddrizzare questo foglio. La foto resta com'è: se si legge, va bene lo stesso.");
        this.#cambia(chiave, () => ({ preparo: false, strumento: false }));
        this.#fraPoco();
      }
    });
  }
  // Quelle che si erano fermate per la rete o per la fila ripartono, dalla prima.
  riprova() {
    this.#dici({ pagine: this.#stato.pagine.map((p) => (p.invio.stato === "ferma" && p.invio.siRiprova ? { ...p, invio: { stato: "attesa" }, daQuando: -Infinity } : p)) });
    void this.#manda();
  }
  // Una foto non c'è più sul server, e non si sa quale: ripartono tutte, le stesse.
  dimenticaINumeri() {
    this.#dici({ pagine: this.#stato.pagine.map((p) => (p.invio.stato === "arrivata" ? { ...p, invio: { stato: "attesa" } } : p)) });
  }
  // Quella che si è fermata, e che «Invia» o «Riprova» rimandano. Le altre, intanto, non partono: senza rete non arriverebbero nemmeno loro.
  ferma = (): number => this.#stato.pagine.findIndex(({ invio }) => invio.stato === "ferma" && invio.siRiprova);
  // Perché non si può ancora inviare. Ciò che non è ancora partito, o è caduto, non ferma: «Invia» lo manda.
  perche(): string | null {
    const { pagine, leggo } = this.#stato;
    const rotta = pagine.findIndex(({ invio }) => invio.stato === "ferma" && !invio.siRiprova);
    if (rotta >= 0) return pagine.length > 1 ? `La pagina ${String(rotta + 1)} non si può mandare: toglila.` : "Questa foto non si può mandare: scegli un altro file.";
    if (leggo > 0 || pagine.some((p) => p.preparo)) return "Aspetta che la foto sia pronta.";
    const aperta = pagine.findIndex((p) => p.correggi);
    if (aperta < 0) return null;
    return pagine.length > 1 ? `Prima raddrizza la pagina ${String(aperta + 1)}, o usala così com'è.` : "Prima raddrizza il foglio, o usa la foto così com'è.";
  }
  // I numeri in ordine, quando ci sono tutti; null: una pagina non è arrivata, e lo dice lei.
  async numeri(): Promise<string[] | null> {
    this.#fretta = true;
    try {
      this.riprova();
      do await this.#manda();
      while (!this.#eFerma() && this.#daMandare());
    } finally {
      this.#fretta = false;
    }
    const numeri = this.#stato.pagine.map(({ invio }) => (invio.stato === "arrivata" ? invio.numero : ""));
    return numeri.length > 0 && numeri.every(Boolean) ? numeri : null;
  }
  // Le unisce, con ciò che manda la pagina. «ferma»: una foto non è arrivata, e lo dice lei; o intanto la pagina si è chiusa.
  async unisci(manda: (numeri: string[]) => Promise<{ testo: string; stato: number } | null>, segnale: AbortSignal) {
    this.#dici({ avviso: null });
    let [sparite, rotta] = [false, false];
    for (;;) {
      // Quelle che mancano partono adesso.
      const numeri = await this.numeri();
      if (!numeri || segnale.aborted) return "ferma";
      const arrivata = await manda(numeri);
      if (arrivata?.stato === 404 && !sparite) {
        // Una foto non c'è più sul server, e non si sa quale: si rimandano tutte, che sono ancora qui. Una volta sola.
        sparite = true;
        this.dimenticaINumeri();
      } else if (arrivata && arrivata.stato >= 500 && !rotta) {
        // Con lo stesso numero del modulo: se la prima volta era riuscita, non se ne salva un'altra.
        rotta = true;
        await new Promise((r) => setTimeout(r, PRIMA_DI_RIUNIRE_MS));
      } else return arrivata;
    }
  }
  chiudi() {
    if (this.#chiuso) return;
    this.#chiuso = true;
    clearTimeout(this.#sveglia);
    for (const { chiave } of this.#stato.pagine) this.#via(chiave);
    this.#chiAscolta.clear();
  }

  // --- Dentro.
  #dici(nuovo: Partial<Stato>) {
    // Lo stesso annuncio due volte di fila non si sentirebbe: uno spazio in più, e per il lettore di schermo è un altro.
    const ripetuto = Boolean(nuovo.annuncio) && nuovo.annuncio === this.#stato.annuncio;
    this.#stato = { ...this.#stato, ...nuovo, ...(ripetuto && { annuncio: `${nuovo.annuncio ?? ""}\u00a0` }) };
    for (const chi of this.#chiAscolta) chi();
  }
  readonly #posto = (chiave: number) => this.#stato.pagine.findIndex((p) => p.chiave === chiave);
  readonly #questa = (chiave: number) => this.#stato.pagine.find((p) => p.chiave === chiave);
  #cambia(chiave: number, come: (p: Pagina) => Partial<Pagina>, annuncio?: string) {
    this.#dici({ pagine: this.#stato.pagine.map((p) => (p.chiave === chiave ? { ...p, ...come(p) } : p)), ...(annuncio !== undefined && { annuncio }) });
  }
  #via(chiave: number) {
    this.#lascia(chiave);
    const url = this.#questa(chiave)?.vista?.url;
    if (url) URL.revokeObjectURL(url);
    this.#dici({ pagine: this.#stato.pagine.filter((p) => p.chiave !== chiave) });
  }
  // Ciò che si faceva di questa pagina non serve più: il viaggio si ferma, e il lavoro si aspetta solo un po', perché può non finire mai.
  #lascia(chiave: number) {
    if (this.#inViaggio?.chiave === chiave) this.#inViaggio.ferma.abort();
    const aMeta = this.#aMeta.get(chiave);
    if (aMeta) setTimeout(aMeta, UN_LAVORO_LASCIATO_MS);
  }
  // Ciò che era partito era un'altra immagine: il suo numero non vale più.
  #daRifare(p: Pagina): Partial<Pagina> {
    this.#lascia(p.chiave);
    return { versione: p.versione + 1, preparo: true, invio: { stato: "attesa" } };
  }
  #inFila(chiave: number, lavoro: (p: Pagina) => Promise<void>) {
    const versione = this.#questa(chiave)?.versione;
    Fogli.#lavori = Fogli.#lavori.then(async () => {
      const p = this.#questa(chiave);
      if (p?.versione !== versione || !p) return;
      try {
        await Promise.race([lavoro(p), new Promise<void>((lascia) => void this.#aMeta.set(chiave, lascia))]);
      } catch (errore) {
        // Tolta intanto, o già cambiata di nuovo: non c'è niente da dire.
        const adesso = this.#questa(chiave);
        if (!adesso || adesso.versione !== versione) return;
        // Era già pronta, e non si riesce a cambiarla: resta quella che si vede, e non riapre gli angoli. Se non riesce niente non se ne uscirebbe.
        if (adesso.vista) {
          const { comEra } = adesso.vista;
          this.#cambia(chiave, () => ({ ...comEra, correggi: false, preparo: false }));
          this.#nonCambia(chiave, "Questa foto è rimasta com'era: non riusciamo a cambiarla. Se si legge, va bene lo stesso.");
          this.#fraPoco();
          return;
        }
        this.#via(chiave);
        this.#dici({ mancano: [...this.#stato.mancano, p.file.name] });
        this.#nonVa(NON_VA[errore instanceof FotoNonVa ? errore.perche : "non-si-prepara"], p.file.name);
      }
    });
  }
  // Scelte insieme possono non andare in più d'una: di ognuna si dice il nome, e ogni perché una volta sola.
  #nonVa(testo: string, nome: string) {
    const { avviso } = this.#stato;
    this.#dici({ avviso: { testo: !avviso ? testo : avviso.testo.includes(testo) ? avviso.testo : `${avviso.testo} ${testo}`, nome: avviso?.nome ? `${avviso.nome}, ${nome}` : nome, di: null, subito: false } });
  }
  #nonCambia(chiave: number, testo: string) {
    this.#dici({ avviso: { testo, nome: null, di: chiave, subito: false } });
  }
  #mostra({ chiave, versione }: Pagina, immagine: Immagine, altro: Partial<Pagina>, annuncio: string) {
    const prima = this.#questa(chiave);
    if (prima?.versione !== versione) return;
    if (prima.vista) URL.revokeObjectURL(prima.vista.url);
    const { come, giri, angoli, correggi } = { ...prima, ...altro };
    const vista = { ...immagine, url: URL.createObjectURL(immagine.jpeg), comEra: { come, giri, angoli, correggi } };
    if (this.#stato.avviso?.di === chiave) this.#dici({ avviso: null });
    this.#cambia(chiave, () => ({ ...altro, preparo: false, vista, daQuando: performance.now() }), annuncio);
    this.#fraPoco();
  }
  async #prepara(p: Pagina) {
    const { intera, angoli, strumento } = await this.#strumenti.prepara(p.file);
    const doppia = await this.#giaQui(p.chiave, intera.jpeg);
    if (!this.#questa(p.chiave)) return;
    if (doppia !== null) {
      this.#via(p.chiave);
      this.#nonVa(`Questa foto c'è già: è la pagina ${String(doppia + 1)}.`, p.file.name);
      return;
    }
    const n = this.#posto(p.chiave);
    const comE = angoli ? "Foglio trovato: controlla le linee." : "La foto resta com'è.";
    const quante = this.#stato.pagine.length;
    this.#mostra(p, intera, { intera, angoli, strumento, correggi: angoli !== null }, quante > 1 ? `Pagina ${String(n + 1)} di ${String(quante)}${n > 0 ? " aggiunta" : ""}. ${comE}` : comE);
  }
  // La stessa foto scelta due volte dà lo stesso JPEG, byte per byte.
  async #giaQui(chiave: number, jpeg: Blob): Promise<number | null> {
    for (const [n, p] of this.#stato.pagine.entries()) {
      if (p.chiave === chiave || p.intera?.jpeg.size !== jpeg.size) continue;
      const [a, b] = [new Uint8Array(await p.intera.jpeg.arrayBuffer()), new Uint8Array(await jpeg.arrayBuffer())];
      if (a.every((v, i) => v === b[i])) return n;
    }
    return null;
  }
  #cambiaCiòCheSiVede(chiave: number, come: (p: Pagina) => Partial<Pagina>, annuncio: string) {
    // Finché si prepara per la prima volta non c'è niente da girare.
    if (!this.#questa(chiave)?.intera) return;
    this.#cambia(chiave, (p) => ({ ...this.#daRifare(p), ...come(p) }));
    this.#inFila(chiave, async (p) => {
      const base = p[p.come];
      if (!base) return;
      const giri = p.giri[p.come];
      this.#mostra(p, giri ? await this.#strumenti.gira(base.jpeg, giri) : base, {}, annuncio);
    });
  }

  #fraPoco() {
    clearTimeout(this.#sveglia);
    this.#sveglia = setTimeout(() => void this.#manda(), PRIMA_DI_MANDARLA_MS);
  }
  readonly #eFerma = () => this.#stato.pagine.some((p) => p.invio.stato === "ferma");
  readonly #daMandare = () =>
    this.#stato.pagine.find((p) => p.invio.stato === "attesa" && p.vista && !p.preparo && !p.correggi && (this.#fretta || performance.now() - p.daQuando >= PRIMA_DI_MANDARLA_MS));
  // Una corsa sola: chi arriva mentre le foto partono aspetta quella.
  #manda(): Promise<void> {
    this.#corsa ??= (async () => {
      for (let p = this.#daMandare(); p; p = this.#daMandare()) {
        await this.#mandaUna(p);
        // Senza rete non arriverebbero nemmeno le altre.
        const invio = this.#questa(p.chiave)?.invio;
        if (invio?.stato === "ferma" && invio.siRiprova) break;
      }
    })().finally(() => {
      this.#corsa = undefined;
    });
    return this.#corsa;
  }
  async #mandaUna({ chiave, versione, vista }: Pagina) {
    if (!vista) return;
    const ferma = new AbortController();
    this.#inViaggio = { chiave, ferma };
    const eAncoraLei = () => !ferma.signal.aborted && this.#questa(chiave)?.versione === versione;
    const ora = (invio: Invio) => {
      if (eAncoraLei()) this.#cambia(chiave, () => ({ invio }));
    };
    for (let volta = 0; eAncoraLei(); volta += 1) {
      ora({ stato: "parte", percento: 0 });
      const risposta = await this.#strumenti.manda(vista.jpeg, ferma.signal, (percento) => {
        ora({ stato: "parte", percento });
      });
      if (typeof risposta === "object" && "id" in risposta) {
        ora({ stato: "arrivata", numero: risposta.id });
        return;
      }
      const siRiprova = risposta === "caduta" || risposta === "sito" || (typeof risposta === "object" && risposta.riprova);
      const pausa = PRIMA_DI_RIPROVARE_MS[volta];
      if (!siRiprova || pausa === undefined) {
        ora({ stato: "ferma", testo: this.#perNonArrivare(risposta), siRiprova });
        if (risposta === "altro" && eAncoraLei()) this.#dici({ rileggi: this.#stato.rileggi + 1 });
        return;
      }
      ora({ stato: "riprovo" });
      await new Promise<void>((basta) => {
        const sveglia = setTimeout(basta, pausa);
        ferma.signal.addEventListener("abort", () => {
          clearTimeout(sveglia);
          basta();
        }, { once: true });
      });
    }
  }

  // «La rete si è interrotta» solo se è la rete. Il numero della pagina lo mette chi la mostra: se se ne toglie un'altra, cambia.
  #perNonArrivare(risposta: Exclude<Risposta, { id: string }>): string {
    if (typeof risposta === "object") return risposta.rifiuto;
    switch (risposta) {
      case "caduta":
        return "Questa foto non è arrivata: la rete si è interrotta, o qui va troppo piano. È ancora qui, non serve rifarla.";
      case "sito":
        return "Questa foto non è arrivata: in questo momento non riusciamo a prenderla. È ancora qui: riprova tra qualche minuto, o manda il PDF della banca.";
      default:
        return this.#strumenti.senzaRimedio;
    }
  }
}
