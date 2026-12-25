// PDF piccoli e veri per le prove della contabile (sessione 6e), con dentro solo parole inventate: quante pagine si vuole, e un
// peso preciso se serve. «protetto»: chiede una password che nessuno ha. Fatti a mano, senza una libreria: un PDF è testo, con
// in fondo l'indice di dove comincia ogni pezzo.
export function unPdf({ pagine = 1, testo = "Bonifico di prova", peso = 0, protetto = false }: { pagine?: number; testo?: string; peso?: number; protetto?: boolean } = {}): Buffer {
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

// Una foto: i primi byte di un JPEG, e poi altro.
export const UNA_FOTO = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]), Buffer.from("JFIF\0"), Buffer.alloc(2000, 7)]);
// Una pagina web che si presenta come un PDF: si riconosce dal contenuto.
export const UNA_PAGINA_WEB = Buffer.from("%PDF-1.4\n<html><script>document.title = 'presa'</script></html>");
