import { deflateSync } from "node:zlib";

// PDF piccoli e veri per le prove della contabile (sessione 6e), con dentro solo parole inventate: quante pagine si vuole, e un
// peso preciso se serve. «protetto»: chiede una password che nessuno ha. Fatti a mano, senza una libreria: un PDF è testo, con
// in fondo l'indice di dove comincia ogni pezzo.
export function unPdf({ pagine = 1, testo = "Bonifico di prova di 1.275,00 EUR a Marta Ferri, per marzo", peso = 0, protetto = false }: { pagine?: number; testo?: string; peso?: number; protetto?: boolean } = {}): Buffer {
  const numeri = Array.from({ length: pagine }, (_, n) => 4 + n * 2);
  const oggetti = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${String(pagine)} /Kids [${numeri.map((n) => `${String(n)} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...numeri.flatMap((n, i) => {
      const scritto = `BT /F1 18 Tf 72 760 Td (${testo}, pagina ${String(i + 1)}) Tj ET`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${String(n + 1)} 0 R >>`,
        `<< /Length ${String(scritto.length)} >>\nstream\n${scritto}\nendstream`,
      ];
    }),
    ...(protetto ? [`<< /Filter /Standard /V 1 /R 2 /P -4 /O <${"5a".repeat(32)}> /U <${"a5".repeat(32)}> >>`] : []),
  ];
  const chiusura = (riempi: number) => {
    const tutti = riempi > 0 ? [...oggetti, `<< /Length ${String(riempi)} >>\nstream\n${" ".repeat(riempi)}\nendstream`] : oggetti;
    let corpo = "%PDF-1.4\n";
    const dove = tutti.map((oggetto, n) => {
      const inizio = corpo.length;
      corpo += `${String(n + 1)} 0 obj\n${oggetto}\nendobj\n`;
      return inizio;
    });
    const indice = corpo.length;
    const cifra = `/Root 1 0 R${protetto ? ` /Encrypt ${String(oggetti.length)} 0 R /ID [<${"01".repeat(16)}> <${"01".repeat(16)}>]` : ""}`;
    corpo += `xref\n0 ${String(tutti.length + 1)}\n0000000000 65535 f \n${dove.map((d) => `${String(d).padStart(10, "0")} 00000 n \n`).join("")}`;
    return `${corpo}trailer\n<< /Size ${String(tutti.length + 1)} ${cifra} >>\nstartxref\n${String(indice)}\n%%EOF\n`;
  };
  const vuoto = chiusura(0).length;
  if (peso <= vuoto) return Buffer.from(chiusura(0), "latin1");
  // Quanto riempire per arrivare al peso giusto: le cifre che contano la lunghezza cambiano anche loro, e si riprova.
  let riempi = peso - vuoto;
  for (let giro = 0; giro < 5; giro += 1) riempi += peso - chiusura(riempi).length;
  return Buffer.from(chiusura(riempi), "latin1");
}

// Un PDF vero di una pagina, piccolo da mandare e grande da aprire: il suo indice sta in tre pezzi compressi, ognuno gonfio di
// spazi. Quello da 40 MB per pezzo pesa 123 KB.
export function unPdfGonfio(mbPerPezzo: number): Buffer {
  const oggetti = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Count 1 /Kids [3 0 R] >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >>"];
  const pezzi = [Buffer.from("%PDF-1.5\n")];
  const dove: number[] = [];
  const quanto = () => pezzi.reduce((peso, p) => peso + p.length, 0);
  const metti = (numero: number, dice: string, contenuto: Buffer) => {
    const stretto = deflateSync(contenuto, { level: 9 });
    dove.push(quanto());
    pezzi.push(Buffer.from(`${String(numero)} 0 obj\n<< ${dice} /Length ${String(stretto.length)} /Filter /FlateDecode >>\nstream\n`), stretto, Buffer.from("\nendstream\nendobj\n"));
  };
  oggetti.forEach((oggetto, n) => {
    const inizio = `${String(n + 1)} 0 `;
    metti(4 + n, `/Type /ObjStm /N 1 /First ${String(inizio.length)}`, Buffer.concat([Buffer.from(inizio + oggetto), Buffer.alloc(mbPerPezzo * 1024 * 1024, " ")]));
  });
  const riga = (tipo: number, a: number, b = 0) => {
    const byte = Buffer.alloc(7);
    byte[0] = tipo;
    byte.writeUInt32BE(a, 1);
    byte.writeUInt16BE(b, 5);
    return byte;
  };
  const indice = quanto();
  metti(7, "/Type /XRef /Size 8 /W [1 4 2] /Root 1 0 R", Buffer.concat([riga(0, 0, 65535), riga(2, 4), riga(2, 5), riga(2, 6), ...dove.map((d) => riga(1, d)), riga(1, indice)]));
  return Buffer.concat([...pezzi, Buffer.from(`startxref\n${String(indice)}\n%%EOF\n`)]);
}

// Un foglio passato allo scanner: ogni pagina è un'immagine JPEG, e di testo non ce n'è (sessione 7l).
export function unPdfDiImmagini(...jpeg: { dati: Buffer; larga: number; alta: number }[]): Buffer {
  const pezzi: Buffer[] = [Buffer.from("%PDF-1.4\n")];
  const dove: number[] = [];
  const metti = (dice: string, dentro?: Buffer) => {
    dove.push(pezzi.reduce((peso, p) => peso + p.length, 0));
    pezzi.push(Buffer.from(`${String(dove.length)} 0 obj\n${dice}\n`), ...(dentro ? [Buffer.from("stream\n"), dentro, Buffer.from("\nendstream\n")] : []), Buffer.from("endobj\n"));
  };
  metti("<< /Type /Catalog /Pages 2 0 R >>");
  metti(`<< /Type /Pages /Count ${String(jpeg.length)} /Kids [${jpeg.map((_, n) => `${String(3 + n * 3)} 0 R`).join(" ")}] >>`);
  const disegna = Buffer.from("595 0 0 842 0 0 cm /Foto Do");
  jpeg.forEach(({ dati, larga, alta }, n) => {
    const qui = 3 + n * 3;
    metti(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Foto ${String(qui + 2)} 0 R >> >> /Contents ${String(qui + 1)} 0 R >>`);
    metti(`<< /Length ${String(disegna.length)} >>`, disegna);
    metti(`<< /Type /XObject /Subtype /Image /Width ${String(larga)} /Height ${String(alta)} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${String(dati.length)} >>`, dati);
  });
  const indice = pezzi.reduce((peso, p) => peso + p.length, 0);
  pezzi.push(Buffer.from(`xref\n0 ${String(dove.length + 1)}\n0000000000 65535 f \n${dove.map((d) => `${String(d).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${String(dove.length + 1)} /Root 1 0 R >>\nstartxref\n${String(indice)}\n%%EOF\n`));
  return Buffer.concat(pezzi);
}

// Una foto: i primi byte di un JPEG, e poi altro.
export const UNA_FOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from("JFIF\0"), Buffer.alloc(2000, 7)]);
// Una pagina web che si presenta come un PDF: si riconosce dal contenuto.
export const UNA_PAGINA_WEB = Buffer.from("%PDF-1.4\n<html><script>document.title = 'presa'</script></html>");
