// Importi, date e durate scritti come capita al banco (scelta dell'agente F del pezzo 2, ticket
// .scratch/attivazione-in-ufficio/01-revisione-attivazione.md). Gli importi in centesimi interi, senza arrotondamenti
// (ARCHITECTURE.md, «Dati e permessi», «Importi»). Un campo vuoto è «da inserire», non un errore: lo dice il modulo.
// Niente database: lo controlla tests/importi.test.ts.

export type Letto<T> = T | { vuoto: true };

// Fino a 10 milioni di euro: un canone, un deposito o un'assicurazione più grandi sono un errore di battitura.
const MASSIMO = 1_000_000_000;

// «850», «850,00», «1.180,5», «1180,50», «850.50», «€ 1.180,00». Il punto separa le migliaia se seguito da gruppi di tre
// cifre; un solo punto con una o due cifre dopo è la virgola dei decimali, come la scrive chi usa la tastiera inglese.
export function leggiImporto(scritto: string): Letto<{ centesimi: number } | { errore: "non-valido" }> {
  const testo = scritto.replace(/€/g, "").replace(/\s+/g, "");
  if (testo === "") return { vuoto: true };
  const errore = { errore: "non-valido" } as const;
  let interi: string;
  let decimali = "";
  const conVirgola = /^(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})$/.exec(testo);
  const conPuntoDecimale = /^(\d+)\.(\d{1,2})$/.exec(testo);
  if (conVirgola) {
    interi = conVirgola[1] ?? "";
    decimali = conVirgola[2] ?? "";
  } else if (conPuntoDecimale) {
    interi = conPuntoDecimale[1] ?? "";
    decimali = conPuntoDecimale[2] ?? "";
  } else if (/^(\d{1,3}(?:\.\d{3})+|\d+)$/.test(testo)) {
    interi = testo;
  } else {
    return errore;
  }
  const cifre = interi.replace(/\./g, "");
  if (cifre.length > 10) return errore;
  const centesimi = Number(cifre) * 100 + Number(decimali.padEnd(2, "0"));
  if (!Number.isSafeInteger(centesimi) || centesimi > MASSIMO) return errore;
  return { centesimi };
}

const formatoEuro = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: true });

// 118050 → «1.180,50 €». Intl in italiano non mette il punto sotto i 10.000: lo si aggiunge a mano, sempre uguale.
export function euro(centesimi: number): string {
  const [interi = "0", decimali = "00"] = formatoEuro.format(centesimi / 100).replace(/\./g, "").split(",");
  return `${interi.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${decimali} €`;
}

// Una cifra in una frase non va a capo prima di «€».
export const unita = (testo: string) => testo.replaceAll(" €", "\u00a0€");

// Come sta già scritto in un campo: «1.180,50», vuoto se manca.
export const importoScritto = (centesimi: number | null) => (centesimi === null ? "" : euro(centesimi).replace(" €", ""));

// «2027-02-01» (dal calendario), «01/02/2027», «1-2-2027», «1.2.2027». L'anno con quattro cifre: «1/2/27» è ambiguo.
export function leggiData(scritta: string): Letto<{ giorno: string } | { errore: "non-valida" }> {
  const testo = scritta.trim();
  if (testo === "") return { vuoto: true };
  const errore = { errore: "non-valida" } as const;
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(testo);
  const nostra = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(testo);
  const parti = iso ? [iso[1], iso[2], iso[3]] : nostra ? [nostra[3], nostra[2], nostra[1]] : null;
  if (!parti) return errore;
  const [anno, mese, giorno] = parti.map(Number) as [number, number, number];
  if (anno < 1900 || anno > 2200 || mese < 1 || mese > 12 || giorno < 1) return errore;
  const ultimo = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  if (giorno > ultimo) return errore;
  return { giorno: `${String(anno)}-${String(mese).padStart(2, "0")}-${String(giorno).padStart(2, "0")}` };
}

// «4» e «4 anni» sono anni; «18 mesi» mesi. Fino a 50 anni, come il database (locazione_durata).
export function leggiDurata(scritta: string): Letto<{ mesi: number } | { errore: "non-valida" }> {
  const testo = scritta.trim().toLowerCase();
  if (testo === "") return { vuoto: true };
  const letta = /^(\d{1,3})\s*(anni|anno|mesi|mese)?$/.exec(testo);
  if (!letta) return { errore: "non-valida" };
  const numero = Number(letta[1]);
  const mesi = letta[2]?.startsWith("mes") ? numero : numero * 12;
  if (mesi < 1 || mesi > 600) return { errore: "non-valida" };
  return { mesi };
}
