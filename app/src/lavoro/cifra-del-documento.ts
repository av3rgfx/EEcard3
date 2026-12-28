// La cifra di una contabile dentro il testo del documento (pezzo 7, sessione 7l; docs/ricerca/importo-documento.md, «Trovare la cifra»). Aiuta a non
// mandare la bolletta al posto della contabile, e basta: non conferma un pagamento, e una cifra uguale per caso in un altro foglio passa.
// Importi in centesimi. Niente database, e niente browser: lo controlla tests/cifra-del-documento.test.ts.

// Le migliaia hanno sempre lo stesso segno fra un gruppo e l'altro. Una cifra comincia e finisce lì: 11.275,00 e 1.275,001 non sono 1.275,00. Con lo
// zero davanti non sono migliaia: «0,095».
const INTERI = String.raw`((?!0[.,'’])\d{1,3}(?:([.,'’ ])\d{3})(?:\2\d{3})*|\d+)`;
const COMINCIA = String.raw`(?<![\d.,'’])`;
const FINISCE = String.raw`(?!\d|[.,'’]\d)`;
const VALUTA = String.raw`(?:€|\beuro?\b)`;
// Un consumo, il prezzo di un'unità o una percentuale non sono un importo: «95,00 kWh», «1,275 €/Smc».
const MISURA = String.raw`(?:%|[km]?wh?\b|s?mc\b|mq\b|m²|s?m[³3](?!\d))`;
const NON_DI_UNA_MISURA = `(?! ?(?:${VALUTA} ?)?(?:(?:/|al|per) ?)?${MISURA})`;
const CON_I_CENTESIMI = new RegExp(`${COMINCIA}${INTERI}[.,](\\d{2})${FINISCE}${NON_DI_UNA_MISURA}`, "gi");
// Un numero senza centesimi è un importo solo vicino alla valuta, o dopo la parola «importo»: sulla bolletta 1.275 sono i kWh.
const PRIMA_LA_VALUTA = new RegExp(`(?:${VALUTA}\\)?|\\bimporto(?: totale| (?:del )?bonifico)?) ?:? ?${INTERI}(?!\\d|[.,'’]\\d| \\d{3}(?!\\d))${NON_DI_UNA_MISURA}`, "gi");
const POI_LA_VALUTA = new RegExp(`${COMINCIA}${INTERI}${NON_DI_UNA_MISURA} ?(?:€|euro?\\b)`, "gi");

const soloCifre = (interi: string) => Number(interi.replaceAll(/\D/g, ""));
// Con lo spazio in mezzo non si sa se è una cifra sola o due colonne: «1 275,00» vale 1.275,00 e anche 275,00. Una colonna non comincia con lo zero.
const letture = (interi: string) => interi.split(" ").flatMap((pezzo, n, pezzi) => (n > 0 && pezzo.startsWith("0") ? [] : [soloCifre(pezzi.slice(n).join(""))]));

export function cifreNelTesto(testo: string, dallaFoto: boolean): Set<number> {
  let t = testo.replaceAll(/[^\S\n]+/g, " ");
  // Chi legge una foto scambia lo zero con la O, l'uno con la l e il punto con i due punti, e mette spazi dove non ci sono.
  if (dallaFoto) t = t.replaceAll(/(?<=\d[Oo]*[.,]?[Oo]*)[Oo](?![A-Za-zÀ-ÿ]*[A-NP-Za-np-zÀ-ÿ])/g, "0").replaceAll(/(?<=\d[.,]?)[lI|](?=[\d.,])|(?<![A-Za-zÀ-ÿ\d])[lI|](?=[.,]\d{3})/g, "1");
  let unito = t;
  if (dallaFoto) unito = unito.replaceAll(/(\d) ?[.:] ?(\d{3})(?= ?[.,] ?\d{2}(?!\d))/g, "$1.$2");
  // «1.275 ,00»: capita anche nei PDF, dove una cifra può essere scritta a pezzi.
  unito = unito.replaceAll(/(\d) ?([.,]) ?(\d{2})(?!\d)/g, "$1$2$3");
  const cifre = new Set<number>();
  // Anche com'è scritto: in «marzo 2027, 95,00 euro» la virgola separa due cose, e unirle nasconde la cifra.
  for (const cosi of [t, unito]) {
    for (const [, interi = "", , centesimi = ""] of cosi.matchAll(CON_I_CENTESIMI)) for (const lette of letture(interi)) cifre.add(lette * 100 + Number(centesimi));
    for (const regola of [PRIMA_LA_VALUTA, POI_LA_VALUTA]) for (const [, interi = ""] of cosi.matchAll(regola)) for (const lette of letture(interi)) cifre.add(lette * 100);
  }
  return cifre;
}
