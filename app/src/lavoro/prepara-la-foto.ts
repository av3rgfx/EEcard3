import type { CornerPoints } from "scanic";
import { cheImmagine, INIZIO_DELLA_FOTO, rifiutoDaVedere } from "./foto.ts";

// Una foto del foglio preparata dentro il telefono, prima di mandarla (pezzo 7, sessione 7k; ARCHITECTURE.md, «Esiti della sessione 7k»):
// aperta e ridotta; se c'è un foglio si dice dove, e si raddrizza solo quando chi guarda lo chiede. Per ridurla basta il browser: lo strumento che
// trova il foglio può non partire, e la foto si manda lo stesso. Esce sempre un JPEG che il server prende, controllato qui con la sua stessa
// regola, e quel file è anche ciò che si vede nella pagina.

export type Punto = { x: number; y: number };
// Da 0 a 1 sulla foto, mai sul riquadro che la mostra: in alto a sinistra, in alto a destra, in basso a destra, in basso a sinistra.
export type Angoli = readonly [Punto, Punto, Punto, Punto];
// Da dove si parte se il foglio non si trova, e chi guarda vuole raddrizzarlo lo stesso.
export const TUTTA_LA_FOTO: Angoli = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
export const NOMI_DEGLI_ANGOLI = ["in alto a sinistra", "in alto a destra", "in basso a destra", "in basso a sinistra"] as const;

// «browser»: nasconde i punti delle immagini alle pagine, e al loro posto dà puntini a caso (Firefox, se gli si chiede di non farsi riconoscere).
export type PercheNonVa = "non-si-legge" | "heic" | "non-si-apre" | "non-si-prepara" | "browser";
export class FotoNonVa extends Error {
  readonly perche: PercheNonVa;
  constructor(perche: PercheNonVa) {
    super("La foto non si può preparare");
    this.perche = perche;
  }
}

// «angoli»: dove sembra essere il foglio. Null: non si vede, come nella schermata di un'app. «strumento»: falso se non è partito, e raddrizzare non si
// può nemmeno a mano.
export type Immagine = { jpeg: Blob; rapporto: number };
export type Preparata = { intera: Immagine; angoli: Angoli | null; strumento: boolean };

// Il lato lungo di ciò che parte, e quello su cui si lavora: ritagliando un foglio più piccolo della foto ne restano abbastanza. Una foto intera da
// 48 milioni di punti non si tiene mai aperta: su iPhone una tela ha un massimo (WebKit, «CanvasBase.cpp»), e la memoria di tutte insieme anche.
const LATO = 2000;
const LATO_DI_LAVORO = 3000;
const QUALITA = 0.85;

type Tela = { tela: HTMLCanvasElement; penna: CanvasRenderingContext2D };
function unaTela(larga: number, alta: number): Tela {
  const tela = document.createElement("canvas");
  [tela.width, tela.height] = [Math.max(1, Math.round(larga)), Math.max(1, Math.round(alta))];
  const penna = tela.getContext("2d", { willReadFrequently: true });
  if (!penna) throw new FotoNonVa("non-si-prepara");
  // Un JPEG non ha il trasparente: senza un fondo bianco diventa nero.
  penna.fillStyle = "#fff";
  penna.fillRect(0, 0, tela.width, tela.height);
  penna.imageSmoothingQuality = "high";
  return { tela, penna };
}
// La memoria di una tela su iPhone resta occupata finché non la si svuota: cinque foto di fila la finirebbero.
const svuota = (...tele: HTMLCanvasElement[]) => {
  for (const tela of tele) tela.width = tela.height = 0;
};
const lato = (massimo: number, { larga, alta }: { larga: number; alta: number }) => Math.min(1, massimo / Math.max(larga, alta));
function ridotta(da: HTMLCanvasElement, massimo: number): Tela {
  const quanto = lato(massimo, { larga: da.width, alta: da.height });
  const piccola = unaTela(da.width * quanto, da.height * quanto);
  piccola.penna.drawImage(da, 0, 0, piccola.tela.width, piccola.tela.height);
  return piccola;
}

// Il browser la apre dritta, secondo ciò che dice la foto.
async function apri(file: Blob): Promise<HTMLCanvasElement> {
  let inizio: Uint8Array;
  try {
    inizio = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  } catch {
    throw new FotoNonVa("non-si-legge");
  }
  const indirizzo = URL.createObjectURL(file);
  try {
    const foto = new Image();
    await new Promise((aperta, no) => {
      foto.onload = aperta;
      foto.onerror = no;
      foto.src = indirizzo;
    }).catch(() => {
      throw new FotoNonVa(cheImmagine(inizio) === "heic" ? "heic" : "non-si-apre");
    });
    const misure = { larga: foto.naturalWidth, alta: foto.naturalHeight };
    const quanto = lato(LATO_DI_LAVORO, misure);
    const { tela, penna } = unaTela(misure.larga * quanto, misure.alta * quanto);
    penna.drawImage(foto, 0, 0, tela.width, tela.height);
    // Quando la memoria non basta certi telefoni non danno un errore: la tela resta vuota, e partirebbe un foglio bianco.
    if (tuttaUguale(tela)) throw new FotoNonVa("non-si-prepara");
    return tela;
  } finally {
    URL.revokeObjectURL(indirizzo);
  }
}
// Solo per sapere se va. Null: va.
export const percheNonVa = (file: Blob): Promise<PercheNonVa | null> =>
  apri(file).then(
    (tela) => {
      svuota(tela);
      return null;
    },
    (errore: unknown) => (errore instanceof FotoNonVa ? errore.perche : "non-si-apre"),
  );
function tuttaUguale(tela: HTMLCanvasElement): boolean {
  const piccola = ridotta(tela, 100);
  const punti = piccola.penna.getImageData(0, 0, piccola.tela.width, piccola.tela.height).data;
  svuota(piccola.tela);
  const [r, g, b] = punti;
  return r !== undefined && g !== undefined && b !== undefined && punti.every((v, n) => n % 4 === 3 || Math.abs(v - (n % 4 === 0 ? r : n % 4 === 1 ? g : b)) < 5);
}
// Un quadratino bianco si deve rileggere bianco. Qualche browser cambia i punti di pochissimo, e va bene.
function iPuntiSiLeggono(): boolean {
  const { tela, penna } = unaTela(8, 8);
  const punti = penna.getImageData(0, 0, 8, 8).data;
  svuota(tela);
  return punti.every((v) => v > 245);
}

// Il JPEG che parte, girato di tanti quarti di giro verso destra. Il controllo è quello del server, prima di mandarla.
async function inJpeg(da: HTMLCanvasElement, giri = 0): Promise<Immagine> {
  const quanto = lato(LATO, { larga: da.width, alta: da.height });
  const [larga, alta] = [Math.round(da.width * quanto), Math.round(da.height * quanto)];
  const { tela, penna } = giri % 2 ? unaTela(alta, larga) : unaTela(larga, alta);
  penna.translate(tela.width / 2, tela.height / 2);
  penna.rotate((giri * Math.PI) / 2);
  penna.drawImage(da, -larga / 2, -alta / 2, larga, alta);
  const rapporto = tela.width / tela.height;
  const jpeg = await new Promise<Blob | null>((fatto) => {
    tela.toBlob(fatto, "image/jpeg", QUALITA);
  });
  svuota(tela);
  if (!jpeg || rifiutoDaVedere(new Uint8Array(await jpeg.slice(0, INIZIO_DELLA_FOTO).arrayBuffer()))) throw new FotoNonVa("non-si-prepara");
  return { jpeg, rapporto };
}

// Lo strumento, dal nostro sito e solo quando arriva una foto (ARCHITECTURE.md, «Scanner dei documenti»): sta dietro questo punto solo. Se non
// arriva in tempo o non parte, si va avanti senza; alla foto dopo si riprova. Si aspetta una volta sola: con cinque foto sarebbe quasi un minuto.
type Strumento = typeof import("scanic");
let inArrivo: Promise<Strumento> | undefined;
let quantoSiAspetta = 10_000;
async function loStrumento(): Promise<Strumento | null> {
  let sveglia: ReturnType<typeof setTimeout> | undefined;
  try {
    inArrivo ??= import("scanic");
    return await Promise.race([
      inArrivo,
      new Promise<null>((basta) => {
        sveglia = setTimeout(() => {
          quantoSiAspetta = 0;
          basta(null);
        }, quantoSiAspetta);
      }),
    ]);
  } catch {
    inArrivo = undefined;
    return null;
  } finally {
    clearTimeout(sveglia);
  }
}

// Dove sembra essere il foglio: da lì partono le linee, e chi guarda dice se vanno bene. Una sola occhiata non basta: lo strumento spesso prende per
// bordo una riga stampata, o per foglio tutta la foto. Si guarda la stessa foto a più misure, e vale il foglio più grande fra quelli visti almeno due
// volte. Perché non si raddrizza mai da soli, con le misure: ARCHITECTURE.md, «Esiti della sessione 7k».
const OCCHIATE = [1000, 800, 600, 900, 700, 500];
const FIDUCIA = 0.75;
const LO_STESSO_PUNTO = 0.015;
const QUASI_TUTTA = 0.9;
async function cerca({ scanDocument }: Strumento, foto: HTMLCanvasElement): Promise<Angoli | null> {
  if (eUnaSchermata(foto)) return null;
  const { tela, penna } = ridotta(foto, Math.max(...OCCHIATE));
  const { width: larga, height: alta } = tela;
  const uguali = (a: Angoli, b: Angoli) => a.every((p, n) => Math.hypot((p.x - (b[n]?.x ?? 0)) * larga, (p.y - (b[n]?.y ?? 0)) * alta) <= LO_STESSO_PUNTO * Math.hypot(larga, alta));
  try {
    const visti: Angoli[] = [];
    for (const maxProcessingDimension of OCCHIATE) {
      const { corners, isValid, confidence } = await scanDocument(tela, { mode: "detect", maxProcessingDimension });
      if (!corners || !isValid || (confidence ?? 0) < FIDUCIA) continue;
      const visto = daiLoro(corners, larga, alta);
      if (quantoGrande(visto) <= QUASI_TUTTA) visti.push(visto);
    }
    const [questo] = visti.filter((a) => visti.filter((b) => uguali(a, b)).length > 1).sort((a, b) => quantoGrande(b) - quantoGrande(a));
    return questo && finisceQui({ tela, penna }, questo) ? questo : null;
  } finally {
    svuota(tela);
  }
}
// Il bordo di un riquadro stampato o di una fascia colorata si vede bene, ma lì il foglio non finisce. Va avanti se appena fuori da un lato c'è
// qualcosa di chiaro come la carta, se più in là il colore cambia di colpo lungo tutto il lato (è un altro bordo), o se non finiscono lì nemmeno i
// due bordi che ci arrivano: dove il foglio finisce davvero, di qua e di là del loro prolungamento c'è lo stesso tavolo. Le misure sono in parti del
// foglio trovato; i colori vanno da 0 a 255.
const [FUORI_DA, FUORI_FINO_A] = [0.03, 0.16];
const COME_LA_CARTA = 0.85;
const NE_BASTANO = 0.004;
const UN_ALTRO_COLORE = 15;
// Quanto cambia, rispetto alla luce della carta, e da dove si comincia a guardare.
const [UN_ALTRO_BORDO, SUBITO_FUORI] = [0.1, 0.012];
function finisceQui({ tela: { width: larga, height: alta }, penna }: Tela, [a, b, c, d]: Angoli): boolean {
  const { data } = penna.getImageData(0, 0, larga, alta);
  // «u» va da sinistra a destra del foglio trovato, «v» dall'alto in basso: sotto 0 e oltre 1 si è fuori. Null: lì la foto è finita.
  const punto = (u: number, v: number): Colore | null => {
    const x = Math.round(((a.x * (1 - u) + b.x * u) * (1 - v) + (d.x * (1 - u) + c.x * u) * v) * larga);
    const y = Math.round(((a.y * (1 - u) + b.y * u) * (1 - v) + (d.y * (1 - u) + c.y * u) * v) * alta);
    const n = (y * larga + x) * 4;
    return x < 0 || y < 0 || x >= larga || y >= alta ? null : [data[n] ?? 0, data[n + 1] ?? 0, data[n + 2] ?? 0];
  };
  // Un lato per volta: «t» va lungo il lato, «s» dal lato verso l'interno.
  const lati = [punto, (t: number, s: number) => punto(t, 1 - s), (t: number, s: number) => punto(s, t), (t: number, s: number) => punto(1 - s, t)];
  const dentro = Array.from({ length: 19 * 19 }, (_, n) => luceDi(punto(((n % 19) + 1) / 20, (Math.floor(n / 19) + 1) / 20) ?? [0, 0, 0])).sort((x, y) => x - y);
  const cambia = UN_ALTRO_BORDO * (dentro[Math.floor(dentro.length * 0.8)] ?? 0);
  return lati.every((lato) => !cECartaFuori(lato) && !cEUnAltroBordo(lato, cambia) && (ilBordoFinisce(lato, 0) || ilBordoFinisce(lato, 1)));
}
type Colore = readonly [number, number, number];
type Lato = (t: number, s: number) => Colore | null;
const luceDi = ([r, g, b]: Colore) => (r * 77 + g * 150 + b * 29) / 256;
function cECartaFuori(lato: Lato): boolean {
  let [chiari, quanti] = [0, 0];
  // Non fino agli angoli: con linee appena più larghe del foglio lì anche «dentro» c'è il tavolo, e il tavolo fuori sembrerebbe carta.
  for (let t = 0.03; t < 0.98; t += 0.01) {
    let carta = 0;
    for (let s = 0.02; s < 0.07; s += 0.005) carta = Math.max(carta, luceDi(lato(t, s) ?? [0, 0, 0]));
    for (let s = FUORI_DA; s < FUORI_FINO_A; s += 0.005) {
      const fuori = lato(t, -s);
      if (!fuori) continue;
      quanti += 1;
      if (luceDi(fuori) > COME_LA_CARTA * carta) chiari += 1;
    }
  }
  return chiari > NE_BASTANO * quanti;
}
// Il colore di mezzo, riga per riga, dal lato verso fuori: una riga di scritte o la vena del legno non lo spostano. Si smette dove la foto finisce.
function cEUnAltroBordo(lato: Lato, cambia: number): boolean {
  const righe: number[][] = [];
  for (let s = SUBITO_FUORI; s < 1.2; s += 0.004) {
    const riga: Colore[] = [];
    for (let t = 0.03; t < 0.98; t += 0.02) {
      const fuori = lato(t, -s);
      if (fuori) riga.push(fuori);
    }
    if (riga.length < 30) break;
    const qui = ([0, 1, 2] as const).map((c) => riga.map((p) => p[c]).sort((x, y) => x - y)[riga.length >> 1] ?? 0);
    const prima = righe.at(-3);
    if (prima && qui.some((v, c) => Math.abs(v - (prima[c] ?? 0)) > cambia)) return true;
    righe.push(qui);
  }
  return false;
}
// Se vicino a quell'angolo la foto è già finita non c'è niente da confrontare: lo dice l'altro.
function ilBordoFinisce(lato: Lato, angolo: 0 | 1): boolean {
  const verso = angolo === 0 ? 1 : -1;
  let [r, g, b, quanti] = [0, 0, 0, 0];
  for (let s = FUORI_DA; s < 2 * FUORI_DA; s += 0.002)
    for (const t of [0.02, 0.03, 0.04]) {
      const [di, la] = [lato(angolo + verso * t, -s), lato(angolo - verso * t, -s)];
      if (di && la) [r, g, b, quanti] = [r + di[0] - la[0], g + di[1] - la[1], b + di[2] - la[2], quanti + 1];
    }
  return quanti > 0 && Math.max(Math.abs(r), Math.abs(g), Math.abs(b)) <= UN_ALTRO_COLORE * quanti;
}
// Quanta parte della foto, da 0 a 1.
const quantoGrande = (angoli: Angoli) => Math.abs(angoli.reduce((somma, a, n) => somma + a.x * (angoli[(n + 1) % 4]?.y ?? 0) - (angoli[(n + 1) % 4]?.x ?? 0) * a.y, 0)) / 2;
const fraZeroEUno = (v: number) => Math.min(1, Math.max(0, v));
const daiLoro = ({ topLeft, topRight, bottomRight, bottomLeft }: CornerPoints, larga: number, alta: number): Angoli => {
  const punto = ({ x, y }: Punto): Punto => ({ x: fraZeroEUno(x / larga), y: fraZeroEUno(y / alta) });
  return [punto(topLeft), punto(topRight), punto(bottomRight), punto(bottomLeft)];
};
// La schermata di un'app è fatta di colori pieni: due punti vicini sono quasi sempre identici (oltre 94 su 100; in una foto, anche molto
// compressa, al massimo 84). Il riquadro bianco dell'app della banca sembrerebbe un foglio, e tagliarlo toglierebbe il resto.
const PIATTA = 0.9;
function eUnaSchermata(foto: HTMLCanvasElement): boolean {
  const [larga, alta] = [Math.min(512, foto.width), Math.min(512, foto.height)];
  const dati = foto.getContext("2d")?.getImageData((foto.width - larga) >> 1, (foto.height - alta) >> 1, larga, alta);
  if (!dati) return false;
  const punti = new Uint32Array(dati.data.buffer);
  let uguali = 0;
  for (let n = 1; n < punti.length; n += 1) if (punti[n] === punti[n - 1]) uguali += 1;
  return uguali / punti.length > PIATTA;
}

// Raddrizzata e basta. Schiarire la carta cancellava le scritte chiare: un timbro sbiadito, il bianco su una fascia grigia (ARCHITECTURE.md, «Esiti
// della sessione 7k»).
async function raddrizzata({ extractDocument }: Strumento, foto: HTMLCanvasElement, angoli: Angoli): Promise<Immagine | null> {
  const punto = ({ x, y }: Punto) => ({ x: x * foto.width, y: y * foto.height });
  const [topLeft, topRight, bottomRight, bottomLeft] = [punto(angoli[0]), punto(angoli[1]), punto(angoli[2]), punto(angoli[3])];
  const { output } = await extractDocument(foto, { topLeft, topRight, bottomRight, bottomLeft }, { output: "canvas" });
  if (!(output instanceof HTMLCanvasElement)) return null;
  try {
    return await inJpeg(output);
  } finally {
    svuota(output);
  }
}

// --- Ciò che usa la pagina. Una foto per volta: chi chiama aspetta la prima.

export async function preparaLaFoto(file: File): Promise<Preparata> {
  if (!iPuntiSiLeggono()) throw new FotoNonVa("browser");
  const foto = await apri(file);
  try {
    const intera = await inJpeg(foto);
    const strumento = await loStrumento();
    try {
      return { intera, angoli: strumento && (await cerca(strumento, foto)), strumento: strumento !== null };
    } catch {
      // Lo strumento si è rotto su questa foto: la foto c'è lo stesso.
      return { intera, angoli: null, strumento: false };
    }
  } finally {
    svuota(foto);
  }
}
// Con gli angoli scelti da chi guarda, dalla foto di partenza e non da quella già ridotta, «intera»; se intanto è sparita dal telefono, da questa.
// Null: non ci si riesce, e resta com'è.
export async function raddrizzaLaFoto(file: File, intera: Blob, angoli: Angoli): Promise<Immagine | null> {
  const strumento = await loStrumento();
  if (!strumento) return null;
  const foto = await apri(file).catch(() => apri(intera));
  try {
    return await raddrizzata(strumento, foto, angoli);
  } catch {
    return null;
  } finally {
    svuota(foto);
  }
}
export async function giraLaFoto(jpeg: Blob, giri: number): Promise<Immagine> {
  const foto = await apri(jpeg);
  try {
    return await inJpeg(foto, giri);
  } finally {
    svuota(foto);
  }
}

// Un foglio visto di traverso resta un quadrilatero senza rientranze, con gli angoli in giro nel loro ordine. Se no, uno è finito dove doveva
// stare un altro, e raddrizzando il foglio uscirebbe storto o capovolto.
export function sonoUnFoglio(angoli: Angoli): boolean {
  const giro = angoli.map((a, n) => {
    const [b, c] = [angoli[(n + 1) % 4] ?? a, angoli[(n + 2) % 4] ?? a];
    return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  });
  return giro.every((v) => v > 0.005);
}
// Gli stessi angoli sulla foto girata di un quarto verso destra: quello che era in basso a sinistra adesso è in alto a sinistra.
export const giraGliAngoli = ([a, b, c, d]: Angoli): Angoli => {
  const gira = ({ x, y }: Punto): Punto => ({ x: 1 - y, y: x });
  return [gira(d), gira(a), gira(b), gira(c)];
};
// Dalla foto com'è girata adesso a quella di partenza. L'ordine resta quello di chi guarda, così il foglio esce dritto per lui.
export const sullaFotoDiPartenza = (angoli: Angoli, giri: number): Angoli => {
  let punti = angoli;
  for (let n = 0; n < giri; n += 1) {
    const indietro = ({ x, y }: Punto): Punto => ({ x: y, y: 1 - x });
    punti = [indietro(punti[0]), indietro(punti[1]), indietro(punti[2]), indietro(punti[3])];
  }
  return punti;
};
