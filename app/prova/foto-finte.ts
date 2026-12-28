import { randomFillSync } from "node:crypto";
import { fileURLToPath } from "node:url";
import sharp, { type JpegOptions } from "sharp";

// Il carattere è sempre quello del repository. Con quello del computer il foglio cambia da una macchina all'altra, e chi lo legge con certi caratteri
// perde la riga della cifra (sessione 7l; ARCHITECTURE.md, «Esiti della sessione 7l»). I caratteri si scelgono alla prima scritta, e poi restano: il
// browser delle prove, che nasce dopo, usa i suoi.
const delComputer = process.env.FONTCONFIG_FILE;
process.env.FONTCONFIG_FILE = fileURLToPath(new URL("caratteri.conf", import.meta.url));
await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><text y="9" font-family="Manrope">a</text></svg>')).toBuffer();
if (delComputer === undefined) delete process.env.FONTCONFIG_FILE;
else process.env.FONTCONFIG_FILE = delComputer;

// Foto inventate di un foglio inventato (pezzo 7, sessione 7j), fatte al momento. Ogni angolo ha il suo colore, per vedere se la foto è dritta:
// rosso in alto a sinistra, verde in alto a destra, blu in basso a sinistra. «segreti»: ciò che un telefono aggiunge a una foto, inventato.
export const ANGOLI = { rosso: [220, 30, 30], verde: [30, 160, 40], blu: [30, 50, 220] } as const;
export const SEGRETI = { marca: "TelefonoFinto", modello: "Modello Inventato 9", quando: "2027:03:02 21:14:33", nota: "Nota nascosta di prova", mappa: "44/1 29/1 3000/100" } as const;

type Foto = { larga?: number; alta?: number; come?: JpegOptions; girata?: boolean; segreti?: boolean; rumore?: number; testo?: string };
const colore = ([r, g, b]: readonly [number, number, number]) => `rgb(${String(r)},${String(g)},${String(b)})`;
const foglio = (w: number, h: number, testo: string) => {
  const riga = (y: number, corpo: number, scritto: string) => `<text x="130" y="${String(y)}" font-size="${String(corpo)}" font-family="Manrope" fill="#222">${scritto}</text>`;
  const angolo = (x: number, y: number, c: readonly [number, number, number]) => `<rect x="${String(x)}" y="${String(y)}" width="110" height="110" fill="${colore(c)}"/>`;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1414 2000" preserveAspectRatio="none" width="${String(w)}" height="${String(h)}"><rect width="1414" height="2000" fill="#f4f1ea"/>
    ${angolo(0, 0, ANGOLI.rosso)}${angolo(1304, 0, ANGOLI.verde)}${angolo(0, 1890, ANGOLI.blu)}
    ${riga(230, 52, "Banca Inventata S.p.A.")}${riga(330, 36, testo)}${[
      "Ordinante: Luca Benassi", "Beneficiario: Marta Ferri", "IBAN: IT60 X054 2811 1010 0000 0123 456", "Importo: 1.275,00 EUR", "Data di esecuzione: 2 marzo 2027", "Causale: canone di marzo, via dei Tigli 14",
    ].map((scritto, n) => riga(460 + n * 64, 30, scritto)).join("")}</svg>`);
};

export async function unaFoto({ larga = 1414, alta = 2000, come = { quality: 85 }, girata = false, segreti = false, rumore = 0, testo = "Contabile di bonifico eseguito" }: Foto = {}): Promise<Buffer> {
  let dritta = sharp(foglio(larga, alta, testo)).flatten({ background: "#fff" });
  if (rumore > 0) {
    const grana = await sharp({ create: { width: larga, height: alta, channels: 3, background: "#888", noise: { type: "gaussian", mean: 128, sigma: rumore } } }).raw().toBuffer();
    dritta = sharp(await dritta.composite([{ input: grana, raw: { width: larga, height: alta, channels: 3 }, blend: "soft-light" }]).removeAlpha().raw().toBuffer(), { raw: { width: larga, height: alta, channels: 3 } });
  }
  // Come la salva un telefono tenuto in verticale: i punti sono girati, e un numero dice di quanto (6: un quarto di giro a destra).
  let foto = girata ? sharp(await dritta.rotate(270).png({ compressionLevel: 0 }).toBuffer()).withMetadata({ orientation: 6 }) : dritta;
  if (segreti) foto = foto.withExif({ IFD0: { Make: SEGRETI.marca, Model: SEGRETI.modello, ImageDescription: SEGRETI.nota, DateTime: SEGRETI.quando, ...(girata && { Orientation: "6" }) }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: SEGRETI.mappa, GPSLongitudeRef: "E", GPSLongitude: "11/1 20/1 1200/100" } });
  const jpeg = await foto.jpeg(come).toBuffer();
  // La miniatura, come la tengono i telefoni, e un commento.
  return segreti ? conPezzo(conPezzo(jpeg, 0xe2, await sharp(foglio(160, 226, testo)).flatten().jpeg().toBuffer()), 0xfe, Buffer.from(SEGRETI.nota)) : jpeg;
}

// Lo stesso foglio fotografato davvero (sessione 7k): su un tavolo, storto e di traverso. «angoli»: dove sta, da 0 a 1 sulla foto, in
// alto a sinistra, in alto a destra, in basso a destra, in basso a sinistra. Il marchio rosso della banca inventata è in alto a sinistra: si vede se
// il foglio è dritto. «confuso»: un foglio chiaro su un tavolo chiaro, con un'ombra che taglia un angolo. «stampa»: che cos'altro c'è sul foglio.
// «liscio»: un tavolo senza le vene del legno. «righe»: che cosa dice il foglio, al posto della contabile; «luce»: quanta ce n'è, da 0 a 1.
type Punto = readonly [number, number];
type Quattro = readonly [Punto, Punto, Punto, Punto];
type SulTavolo = { larga?: number; alta?: number; angoli?: Quattro; confuso?: boolean; testo?: string; pagina?: number; grana?: number; stampa?: string; liscio?: boolean; tavolo?: readonly [number, number, number]; righe?: readonly string[]; luce?: number; corpo?: number; fitto?: number };
export const SUL_TAVOLO: Quattro = [[0.17, 0.13], [0.8, 0.09], [0.88, 0.87], [0.11, 0.91]];
// Dal foglio, con i lati da 0 a 1, alla foto: il quadrato visto in prospettiva (Heckbert).
function inProspettiva([a, b, c, d]: Quattro) {
  const [sx, sy] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]];
  const [d1x, d1y, d2x, d2y] = [b[0] - c[0], b[1] - c[1], d[0] - c[0], d[1] - c[1]];
  const sotto = d1x * d2y - d2x * d1y;
  const [g, k] = [(sx * d2y - d2x * sy) / sotto, (d1x * sy - sx * d1y) / sotto];
  return [b[0] - a[0] + g * b[0], d[0] - a[0] + k * d[0], a[0], b[1] - a[1] + g * b[1], d[1] - a[1] + k * d[1], a[1], g, k] as const;
}
export function sullaFoto(angoli: Quattro, u: number, v: number): Punto {
  const [m0, m1, m2, m3, m4, m5, g, k] = inProspettiva(angoli);
  const z = g * u + k * v + 1;
  return [(m0 * u + m1 * v + m2) / z, (m3 * u + m4 * v + m5) / z];
}
export const DELLA_CONTABILE = ["Data dell'ordine|3 marzo 2027", "Ordinante|LUCA BENASSI", "Beneficiario|MARTA FERRI", "IBAN del beneficiario|IT60 X054 2811 1010 0000 0123 456", "Causale|Affitto marzo 2027", "Importo|1.275,00 EUR", "Numero operazione|0000 1234 5678 PROVA"] as const;
export async function fotoDelFoglio({ larga = 1500, alta = 2000, angoli = SUL_TAVOLO, confuso = false, testo = "Contabile di bonifico eseguito", pagina = 1, grana = 1, stampa = "", liscio = false, tavolo = confuso ? [226, 221, 212] : [104, 74, 50], corpo = 34, fitto = 1, luce: quanta = 1, righe: scritte }: SulTavolo = {}): Promise<Buffer> {
  // «fitto»: con quanti punti si disegna il foglio, prima di fotografarlo.
  const [w, h] = [1000 * fitto, 1414 * fitto];
  const riga = (y: number, corpo: number, scritto: string, colore = "#26221f") => `<text x="90" y="${String(y)}" font-size="${String(corpo)}" font-family="Manrope" fill="${colore}">${scritto}</text>`;
  const righe = scritte ?? (pagina === 1 ? DELLA_CONTABILE : ["Commissioni|0,00 EUR", "Valuta|3 marzo 2027", "Documento inventato|Non è di una banca vera"]);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${String(w)}" height="${String(h)}" viewBox="0 0 1000 1414"><rect width="100%" height="100%" fill="#f7f5f0"/><rect x="90" y="80" width="120" height="70" rx="10" fill="#c81e1e"/>
    ${riga(215, 40, "Banca di Prova")}${riga(262, 25, `${testo}, pagina ${String(pagina)}`, "#6b645d")}<rect x="90" y="295" width="820" height="2" fill="#ccc6bd"/>
    ${righe.map((r, n) => riga(365 + n * 118, Math.round(corpo * 0.68), r.split("|")[0] ?? "", "#6b645d") + riga(405 + n * 118, corpo, r.split("|")[1] ?? "")).join("")}${stampa}</svg>`;
  const foglio = await sharp(Buffer.from(svg)).removeAlpha().raw().toBuffer();
  // Dal punto della foto a quello del foglio: al contrario.
  const [m0, m1, m2, m3, m4, m5, g, k] = inProspettiva(angoli.map(([x, y]) => [x * larga, y * alta] as const) as unknown as Quattro);
  const inversa = [m4 - m5 * k, m2 * k - m1, m1 * m5 - m2 * m4, m5 * g - m3, m0 - m2 * g, m2 * m3 - m0 * m5, m3 * k - m4 * g, m1 * g - m0 * k, m0 * m4 - m1 * m3] as const;
  const punti = Buffer.alloc(larga * alta * 3);
  // La grana di una foto, sempre la stessa: lo strumento che cerca il foglio deve rispondere sempre uguale.
  let seme = grana;
  for (let y = 0; y < alta; y += 1)
    for (let x = 0; x < larga; x += 1) {
      const p = y * larga + x;
      const z = inversa[6] * x + inversa[7] * y + inversa[8];
      const [u, v] = [(inversa[0] * x + inversa[1] * y + inversa[2]) / z, (inversa[3] * x + inversa[4] * y + inversa[5]) / z];
      const sulFoglio = u >= 0 && u < 1 && v >= 0 && v < 1;
      const q = sulFoglio ? (Math.floor(v * h) * w + Math.floor(u * w)) * 3 : 0;
      const vena = sulFoglio || liscio ? 0 : 9 * Math.sin(x / 23 + 3 * Math.sin(y / 310)) + 5 * Math.sin(x / 7);
      // La luce viene da destra.
      const luce = quanta * (0.72 + (0.28 * x) / larga) * (confuso && x + y < 0.5 * larga ? 0.55 : 1);
      seme = (seme * 1_103_515_245 + 12_345) % 2_147_483_648;
      const scarto = (seme / 2_147_483_648 - 0.5) * 9;
      for (let colore = 0; colore < 3; colore += 1) punti[p * 3 + colore] = Math.max(0, Math.min(255, ((sulFoglio ? (foglio[q + colore] ?? 0) : (tavolo[colore] ?? 0) + vena) * luce + scarto)));
    }
  return sharp(punti, { raw: { width: larga, height: alta, channels: 3 } }).blur(0.6).jpeg({ quality: 90 }).toBuffer();
}
// Fogli in cui lo strumento prende per bordo una cosa stampata, sempre nello stesso modo: un riquadro, con la cima del foglio fuori dalla foto; una
// fascia dello stesso colore del tavolo, con le scritte bianche; una a mezza tinta con le scritte scure, e una che arriva al bordo della foto; una
// striscia sottile; un riquadro bianco su un foglio celeste. Fuori da quel bordo ci sono la banca, la data o il totale.
const scritta = (x: number, y: number, corpo: number, colore: string, testo: string) => `<text x="${String(x)}" y="${String(y)}" font-size="${String(corpo)}" font-family="Manrope" fill="${colore}">${testo}</text>`;
const fascia = (y: number, colore: string, scritto: string, chiaro: string) => `<rect x="0" y="${String(y)}" width="1000" height="220" fill="${colore}"/>${scritta(80, y + 130, 44, chiaro, scritto)}`;
export const INGANNANO: Record<string, SulTavolo> = {
  riquadro: { angoli: [[0.173, -0.076], [0.798, -0.083], [0.868, 0.848], [0.059, 0.936]], stampa: `<rect x="60" y="184" width="880" height="608" fill="none" stroke="#111" stroke-width="5"/>${scritta(560, 1330, 44, "#26221f", "TOTALE 1.275,00")}` },
  fascia: { angoli: [[0.153, 0.078], [0.933, 0.043], [0.936, 0.855], [0.175, 0.873]], tavolo: [100, 66, 48], stampa: fascia(0, "#4e342e", "BANCA DI PROVA, 3 marzo", "#fff") },
  "mezza tinta": { angoli: [[0.098, 0.115], [0.878, 0.139], [0.82, 0.947], [0.02, 0.921]], tavolo: [120, 132, 96], stampa: fascia(1194, "#a7c4a0", "TOTALE 1.275,00 EUR", "#111") },
  "sul bordo": { angoli: [[0.168, -0.004], [0.862, -0.002], [0.861, 0.837], [0.173, 0.84]], tavolo: [170, 160, 132], stampa: fascia(0, "#b8b8b8", "BANCA DI PROVA, 3 marzo", "#111") },
  "striscia sottile": { angoli: [[0.164, 0.087], [0.817, 0.131], [0.884, 0.916], [0.156, 0.83]], tavolo: [150, 110, 80], stampa: `<rect x="0" y="0" width="1000" height="36" fill="#0b57d0"/>${scritta(80, 26, 22, "#fff", "BANCA DI PROVA, 3 marzo 2027")}` },
  "riquadro bianco": { angoli: [[0.172, 0.084], [0.789, 0.146], [0.877, 0.88], [0.159, 0.87]], tavolo: [192, 192, 190], stampa: `<rect width="1000" height="1414" fill="#a8c4dc"/><rect x="70" y="250" width="860" height="800" fill="#fff"/>${scritta(80, 140, 44, "#111", "BANCA DI PROVA, 3 marzo 2027")}${scritta(110, 420, 40, "#111", "Bonifico a MARTA FERRI")}${scritta(110, 560, 40, "#111", "Causale: affitto marzo 2027")}${scritta(80, 1180, 44, "#111", "TOTALE 1.275,00 EUR")}` },
};
// Le linee compaiono su questi due fogli e su quello di sopra. Devono comparire anche se cambia di poco come il browser riduce le foto: con sei grane si
// trovano 6, 6 e 5 volte. Il primo ha un totale in bianco su una fascia grigia, che schiarendo la carta spariva, e si trova solo se un foglio va visto
// almeno due volte. Il secondo solo se vale il più grande, e non il più visto.
export const BIANCO_SU_GRIGIO: SulTavolo & { angoli: Quattro } = { angoli: [[0.162, 0.133], [0.804, 0.131], [0.832, 0.896], [0.05, 0.858]], tavolo: [44, 62, 104], stampa: `<rect x="120" y="1100" width="760" height="124" fill="#8c8c8c"/>${scritta(300, 1170, 21, "#fff", "TOTALE 1.275,00 EUR")}` };
export const VALE_IL_PIU_GRANDE: SulTavolo = { angoli: [[0.096, 0.111], [0.901, 0.061], [0.818, 0.882], [0.075, 0.851]], tavolo: [40, 60, 90] };

// La foto più pesante che il server accetta: ogni colore di ogni punto è acceso o spento a caso, ogni volta diversa. 2000 × 2000 pesa 12,9 MB.
// Con «grigia» i punti sono bianchi o neri: arriva più leggera, ma riscritta pesa di più.
export async function soloGrana({ larga = 2000, alta = 2000, come = { quality: 100, chromaSubsampling: "4:4:4" }, girata = false, grigia = false }: Pick<Foto, "larga" | "alta" | "come" | "girata"> & { grigia?: boolean } = {}): Promise<Buffer> {
  const colori = grigia ? 1 : 3;
  const punti = randomFillSync(Buffer.alloc(larga * alta * colori)).map((v) => (v < 128 ? 0 : 255));
  const grana = sharp(punti, { raw: { width: larga, height: alta, channels: colori } }).toColourspace("srgb");
  return (girata ? grana.withMetadata({ orientation: 6 }) : grana).jpeg(come).toBuffer();
}

// Un pezzo in più all'inizio del file, subito dopo i primi due byte.
export const conPezzo = (jpeg: Buffer, pezzo: number, contenuto: Uint8Array): Buffer => {
  const testa = Buffer.from([0xff, pezzo, 0, 0]);
  testa.writeUInt16BE(contenuto.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), testa, contenuto, jpeg.subarray(2)]);
};
// Dove comincia un pezzo: le misure della foto (0xc0), o la prima passata (0xda).
export function doveComincia(jpeg: Buffer, pezzo: number): number {
  for (let qui = 2; qui + 4 < jpeg.length; qui += 2 + jpeg.readUInt16BE(qui + 2)) if (jpeg[qui + 1] === pezzo) return qui;
  throw new Error(`manca il pezzo ${pezzo.toString(16)}`);
}
// La stessa foto che dice di essere grande un'altra cosa.
export function conMisure(jpeg: Buffer, larga: number, alta: number): Buffer {
  const [falsa, qui] = [Buffer.from(jpeg), doveComincia(jpeg, 0xc0)];
  falsa.writeUInt16BE(alta, qui + 5);
  falsa.writeUInt16BE(larga, qui + 7);
  return falsa;
}

// La schermata dell'app di una banca inventata, sul telefono (sessione 7l): colori pieni, scritte grandi e piccole, chiara o scura.
export function unaSchermata({ cifra = "1.275,00 €", scura = false, titolo = "Bonifico eseguito", righe = ["A|Marta Ferri", "IBAN|IT60 X054 2811 1010 0000 0123 456", "Data|3 marzo 2027", "Causale|Affitto marzo 2027", "Commissioni|0,00 €"] }: { cifra?: string; scura?: boolean; titolo?: string; righe?: readonly string[] } = {}): Promise<Buffer> {
  const [fondo, carta, scuro, grigio] = scura ? ["#0f1115", "#1b1f27", "#f2f2f2", "#9aa3b2"] : ["#eef1f5", "#ffffff", "#15181e", "#6b7280"];
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="2340"><rect width="1080" height="2340" fill="${fondo}"/><rect width="1080" height="560" fill="#0b57d0"/>
    ${scritta(60, 90, 38, "#fff", "21:14")}${scritta(60, 250, 52, "#fff", titolo)}${scritta(60, 400, 96, "#fff", cifra)}<rect x="40" y="620" width="1000" height="${String(righe.length * 150 + 60)}" rx="28" fill="${carta}"/>
    ${righe.map((r, n) => scritta(90, 710 + n * 150, 34, grigio, r.split("|")[0] ?? "") + scritta(90, 765 + n * 150, 42, scuro, r.split("|")[1] ?? "")).join("")}<rect x="60" y="2120" width="960" height="120" rx="60" fill="#0b57d0"/>${scritta(430, 2195, 42, "#fff", "Condividi")}</svg>`)).png().toBuffer();
}
// La stessa, come lo strumento la legge sempre; e una bolletta, scelta per sbaglio.
export const SUL_FOGLIO = DELLA_CONTABILE.map((riga) => (riga.startsWith("Importo") ? "Importo|€ 1.275,00" : riga));
export const DELLA_BOLLETTA = ["Fornitore|LUCE VIVA S.p.A.", "Cliente|LUCA BENASSI", "Numero cliente|1275", "Periodo|Gennaio e febbraio 2027", "Consumo|312 kWh", "Totale da pagare|84,20 EUR", "Da pagare entro|20 marzo 2027"];
