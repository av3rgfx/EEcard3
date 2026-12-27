import { randomFillSync } from "node:crypto";
import sharp, { type JpegOptions } from "sharp";

// Foto inventate di un foglio inventato (pezzo 7, sessione 7j), fatte al momento. Ogni angolo ha il suo colore, per vedere se la foto è dritta:
// rosso in alto a sinistra, verde in alto a destra, blu in basso a sinistra. «segreti»: ciò che un telefono aggiunge a una foto, inventato.
export const ANGOLI = { rosso: [220, 30, 30], verde: [30, 160, 40], blu: [30, 50, 220] } as const;
export const SEGRETI = { marca: "TelefonoFinto", modello: "Modello Inventato 9", quando: "2027:03:02 21:14:33", nota: "Nota nascosta di prova", mappa: "44/1 29/1 3000/100" } as const;

type Foto = { larga?: number; alta?: number; come?: JpegOptions; girata?: boolean; segreti?: boolean; rumore?: number; testo?: string };
const colore = ([r, g, b]: readonly [number, number, number]) => `rgb(${String(r)},${String(g)},${String(b)})`;
const foglio = (w: number, h: number, testo: string) => {
  const riga = (y: number, corpo: number, scritto: string) => `<text x="130" y="${String(y)}" font-size="${String(corpo)}" font-family="sans-serif" fill="#222">${scritto}</text>`;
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
