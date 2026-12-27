import type { CornerPoints } from "scanic";
import { cheImmagine, INIZIO_DELLA_FOTO, rifiutoDaVedere } from "./foto.ts";

// Una foto del foglio preparata dentro il telefono, prima di mandarla (pezzo 7, sessione 7k; ARCHITECTURE.md, «Esiti della sessione 7k»):
// aperta, ridotta, e se si trova un foglio raddrizzata e schiarita. Per ridurla basta il browser: lo strumento che trova il foglio può non
// partire, e la foto si manda lo stesso. Esce sempre un JPEG che il server prende, controllato qui con la sua stessa regola, e quel file è
// anche ciò che si vede nella pagina.

export type Punto = { x: number; y: number };
// Da 0 a 1 sulla foto, mai sul riquadro che la mostra: in alto a sinistra, in alto a destra, in basso a destra, in basso a sinistra.
export type Angoli = readonly [Punto, Punto, Punto, Punto];
// Da dove si parte se il foglio non si trova: raddrizzata così, la foto resta intera.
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

// «angoli»: dove potrebbe essere il foglio. «dritta»: la foto raddrizzata, solo se lo strumento è sicuro. Se mancano tutti e due un foglio non c'è,
// come nella schermata di un'app. «strumento»: falso se non è partito, e raddrizzare non si può nemmeno a mano.
export type Immagine = { jpeg: Blob; rapporto: number };
export type Preparata = { intera: Immagine; angoli: Angoli | null; dritta: Immagine | null; strumento: boolean };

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

// Una sola occhiata non basta: lo strumento spesso si dice sicuro anche quando prende per bordo una riga stampata, e la cima del foglio resterebbe
// fuori; o quando prende per foglio tutta la foto. Si guarda la stessa foto a più misure, e ci si fida solo se più occhiate dicono lo stesso: tre
// se è il foglio più grande che si è visto, cinque se ce n'era uno più grande. Misure su foto finte in ARCHITECTURE.md, «Esiti della sessione 7k».
const OCCHIATE = [1000, 800, 600, 900, 700, 500];
const FIDUCIA = 0.75;
const LO_STESSO_PUNTO = 0.015;
const QUASI_TUTTA = 0.9;
const [BASTANO, SE_NE_CE_UNO_PIU_GRANDE] = [3, 5];
async function cerca({ scanDocument }: Strumento, foto: HTMLCanvasElement): Promise<{ angoli: Angoli; sicuro: boolean } | null> {
  if (eUnaSchermata(foto)) return null;
  const { tela, penna } = ridotta(foto, Math.max(...OCCHIATE));
  const { width: larga, height: alta } = tela;
  const uguali = (a: Angoli, b: Angoli) => a.every((p, n) => Math.hypot((p.x - (b[n]?.x ?? 0)) * larga, (p.y - (b[n]?.y ?? 0)) * alta) <= LO_STESSO_PUNTO * Math.hypot(larga, alta));
  // Ci si fida solo se il foglio finisce lì da ogni parte. Se c'è un dubbio si chiede: gli angoli partono dal foglio trovato e, se di sicuro va avanti,
  // da tutta la foto.
  const conLaFine = (angoli: Angoli, visto: boolean) => {
    const fine = doveFinisce({ tela, penna }, angoli);
    return { angoli: fine === "oltre" ? TUTTA_LA_FOTO : angoli, sicuro: visto && fine === "qui" };
  };
  // Dal più grande.
  let visti: Angoli[] = [];
  const quante = (questo: Angoli) => visti.filter((v) => uguali(v, questo)).length;
  try {
    for (const maxProcessingDimension of OCCHIATE) {
      const { corners, isValid, confidence } = await scanDocument(tela, { mode: "detect", maxProcessingDimension });
      if (!corners || !isValid || (confidence ?? 0) < FIDUCIA) continue;
      const visto = daiLoro(corners, larga, alta);
      if (quantoGrande(visto) > QUASI_TUTTA) continue;
      visti = [...visti, visto].sort((a, b) => quantoGrande(b) - quantoGrande(a));
      const sicuro = visti.find((questo, n) => quante(questo) >= (n === 0 ? BASTANO : SE_NE_CE_UNO_PIU_GRANDE));
      if (sicuro) return conLaFine(sicuro, true);
    }
    // Non basta per fidarsi, ma chi mette gli angoli parte dal foglio visto più volte: spesso è già quello giusto.
    const [questo] = visti.toSorted((a, b) => quante(b) - quante(a));
    return questo ? conLaFine(questo, false) : null;
  } finally {
    svuota(tela);
  }
}
// Il bordo di un riquadro stampato o di una fascia colorata lo vedono tutte le occhiate allo stesso modo, ma lì il foglio non finisce. Va avanti («oltre») se
// appena fuori da un lato c'è qualcosa di chiaro come la carta, o se non finiscono lì nemmeno i due bordi che ci arrivano: dove il foglio finisce
// davvero, di qua e di là del loro prolungamento c'è lo stesso tavolo. Se è così da una parte sola c'è un dubbio («forse»): può essere un'ombra, o una
// striscia dello stesso colore del tavolo. Le misure sono in parti del foglio trovato; i colori vanno da 0 a 255.
const [FUORI_DA, FUORI_FINO_A] = [0.03, 0.16];
const COME_LA_CARTA = 0.85;
const NE_BASTANO = 0.004;
const UN_ALTRO_COLORE = 15;
function doveFinisce({ tela: { width: larga, height: alta }, penna }: Tela, [a, b, c, d]: Angoli): "qui" | "forse" | "oltre" {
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
  const bordi = lati.map((lato) => (cECartaFuori(lato) ? [] : [ilBordoFinisce(lato, 0), ilBordoFinisce(lato, 1)]));
  return bordi.some((due) => !due.includes(true)) ? "oltre" : bordi.some((due) => due.includes(false)) ? "forse" : "qui";
}
type Colore = readonly [number, number, number];
type Lato = (t: number, s: number) => Colore | null;
const luceDi = ([r, g, b]: Colore) => (r * 77 + g * 150 + b * 29) / 256;
function cECartaFuori(lato: Lato): boolean {
  let [chiari, quanti] = [0, 0];
  for (let t = 0.01; t < 1; t += 0.01) {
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
// Null: la foto è già finita, non c'è niente da confrontare, e da quell'angolo non si sa. Decide l'altro; se non lo dice nessuno dei due, si chiede.
function ilBordoFinisce(lato: Lato, angolo: 0 | 1): boolean | null {
  const verso = angolo === 0 ? 1 : -1;
  let [r, g, b, quanti] = [0, 0, 0, 0];
  for (let s = FUORI_DA; s < 2 * FUORI_DA; s += 0.002)
    for (const t of [0.02, 0.03, 0.04]) {
      const [di, la] = [lato(angolo + verso * t, -s), lato(angolo - verso * t, -s)];
      if (di && la) [r, g, b, quanti] = [r + di[0] - la[0], g + di[1] - la[1], b + di[2] - la[2], quanti + 1];
    }
  return quanti > 0 ? Math.max(Math.abs(r), Math.abs(g), Math.abs(b)) <= UN_ALTRO_COLORE * quanti : null;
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

async function raddrizzata({ extractDocument }: Strumento, foto: HTMLCanvasElement, angoli: Angoli): Promise<Immagine | null> {
  const punto = ({ x, y }: Punto) => ({ x: x * foto.width, y: y * foto.height });
  const [topLeft, topRight, bottomRight, bottomLeft] = [punto(angoli[0]), punto(angoli[1]), punto(angoli[2]), punto(angoli[3])];
  const { output } = await extractDocument(foto, { topLeft, topRight, bottomRight, bottomLeft }, { output: "canvas" });
  if (!(output instanceof HTMLCanvasElement)) return null;
  const foglio = ridotta(output, LATO);
  svuota(output);
  try {
    schiarisci(foglio);
    return await inJpeg(foglio.tela);
  } finally {
    svuota(foglio.tela);
  }
}

// La luce cambia da un lato all'altro del foglio: la si stima dal punto più chiaro di ogni quadretto, che è la carta, la si ammorbidisce e si divide.
// Un quadretto molto più scuro del resto è un colore del foglio, non un'ombra: resta com'è.
const QUADRETTO = 16;
const INTORNO = 3;
const CARTA = 0.92;
const NON_E_UN_OMBRA = 0.4;
function schiarisci({ tela, penna }: Tela) {
  const { width: larga, height: alta } = tela;
  const immagine = penna.getImageData(0, 0, larga, alta);
  const punti = immagine.data;
  const [colonne, righe] = [Math.ceil(larga / QUADRETTO), Math.ceil(alta / QUADRETTO)];
  const chiari = new Float32Array(colonne * righe);
  for (let y = 0; y < alta; y += 1)
    for (let x = 0; x < larga; x += 1) {
      const n = (y * larga + x) * 4;
      const q = ((y / QUADRETTO) | 0) * colonne + ((x / QUADRETTO) | 0);
      chiari[q] = Math.max(chiari[q] ?? 0, ((punti[n] ?? 0) * 77 + (punti[n + 1] ?? 0) * 150 + (punti[n + 2] ?? 0) * 29) / 256);
    }
  const minimo = NON_E_UN_OMBRA * chiari.reduce((a, b) => Math.max(a, b), 1);
  const luce = chiari.map((_, q) => {
    const [cx, cy] = [q % colonne, (q / colonne) | 0];
    let [somma, quanti] = [0, 0];
    for (let y = Math.max(0, cy - INTORNO); y <= Math.min(righe - 1, cy + INTORNO); y += 1)
      for (let x = Math.max(0, cx - INTORNO); x <= Math.min(colonne - 1, cx + INTORNO); x += 1) {
        somma += chiari[y * colonne + x] ?? 0;
        quanti += 1;
      }
    return Math.max(minimo, somma / quanti);
  });
  for (let y = 0; y < alta; y += 1)
    for (let x = 0; x < larga; x += 1) {
      const n = (y * larga + x) * 4;
      const qui = luce[((y / QUADRETTO) | 0) * colonne + ((x / QUADRETTO) | 0)] ?? 255;
      for (let c = n; c < n + 3; c += 1) {
        const v = (punti[c] ?? 0) / qui;
        punti[c] = v > CARTA ? 255 : 255 * (v / CARTA) ** 1.6;
      }
    }
  penna.putImageData(immagine, 0, 0);
}

// --- Ciò che usa la pagina. Una foto per volta: chi chiama aspetta la prima.

export async function preparaLaFoto(file: File): Promise<Preparata> {
  if (!iPuntiSiLeggono()) throw new FotoNonVa("browser");
  const foto = await apri(file);
  try {
    const intera = await inJpeg(foto);
    const strumento = await loStrumento();
    try {
      const trovato = strumento && (await cerca(strumento, foto));
      return { intera, angoli: trovato?.angoli ?? null, dritta: strumento && trovato?.sicuro ? await raddrizzata(strumento, foto, trovato.angoli) : null, strumento: strumento !== null };
    } catch {
      // Lo strumento si è rotto su questa foto: la foto c'è lo stesso.
      return { intera, angoli: null, dritta: null, strumento: false };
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
