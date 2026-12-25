// Il compenso di ƎE quando si trattiene dal canone (pezzo 6, sessione 6a; scelta J del ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md; ARCHITECTURE.md, «Esiti della sessione 6a»): la regola
// scritta nell'incarico e il conto, in centesimi interi. È l'unico punto dell'app che calcola il compenso: chi lo
// mostra o lo registra passa da qui. Niente database: lo controlla tests/compenso.test.ts.
import { euro, importoScritto, leggiImporto } from "./importi.ts";

export const COME_SI_CALCOLA = ["percentuale-canone", "percentuale-canone-e-spese", "fisso"] as const;
export type ComeSiCalcola = (typeof COME_SI_CALCOLA)[number];
export const IVA_DEL_COMPENSO = ["compresa", "da-aggiungere"] as const;
export type IvaDelCompenso = (typeof IVA_DEL_COMPENSO)[number];

// «valore»: centesimi di punto per una percentuale (5% = 500), centesimi di euro per la cifra fissa al mese.
export type RegolaDelCompenso = { come: ComeSiCalcola; valore: number; iva: IvaDelCompenso };
// Come sta nell'incarico: si salva anche a metà, come gli altri dati prima della firma.
export type RegolaScritta = { [campo in keyof RegolaDelCompenso]: RegolaDelCompenso[campo] | null };
export const REGOLA_VUOTA: RegolaScritta = { come: null, valore: null, iva: null };

// L'aliquota ordinaria dell'IVA: se cambia, cambia qui, e i conti già fatti restano salvati
// con la consegna (sessione 6b).
export const IVA_PER_CENTO = 22;
export const CENTO_PER_CENTO = 10_000;

export function regolaCompleta(r: RegolaScritta): RegolaDelCompenso | null {
  return r.come !== null && r.valore !== null && r.iva !== null ? { come: r.come, valore: r.valore, iva: r.iva } : null;
}

// Il mese di cui si trattiene il compenso, in centesimi: canone e spese (oneri accessori) di quel mese.
export type ImportiDelMese = { canone: number; oneri: number };

// A numeri interi grandi, per non perdere un centesimo per strada; metà centesimo si arrotonda per eccesso.
const arrotonda = (sopra: bigint, sotto: bigint) => Number((sopra * 2n + sotto) / (sotto * 2n));

// Il compenso su tutto ciò che è arrivato finora per quel mese, con un arrotondamento solo. Una percentuale segue la
// parte arrivata; la cifra fissa si prende intera dal primo incasso. Mai più di ciò che è arrivato.
export function compensoFinoA(regola: RegolaDelCompenso, mese: ImportiDelMese, arrivato: number): number {
  const conIva = BigInt(regola.iva === "da-aggiungere" ? 100 + IVA_PER_CENTO : 100);
  const dovuto = mese.canone + mese.oneri;
  if (arrivato <= 0 || dovuto <= 0) return 0;
  const compenso =
    regola.come === "fisso"
      ? arrotonda(BigInt(regola.valore) * conIva, 100n)
      : arrotonda(
          BigInt(regola.come === "percentuale-canone" ? mese.canone : dovuto) * BigInt(regola.valore) * conIva * BigInt(arrivato),
          BigInt(CENTO_PER_CENTO) * 100n * BigInt(dovuto),
        );
  return Math.min(compenso, arrivato);
}

// Quanto si trattiene da un incasso, o da una consegna che ne mette insieme più d'uno: il compenso su tutto ciò che è
// arrivato per quel mese, meno quanto già preso. Mai sotto zero, mai più di ciò che si consegna adesso.
export type PrimaDiAdesso = { incassato: number; preso: number };
export const compensoDaTrattenere = (regola: RegolaDelCompenso, mese: ImportiDelMese, prima: PrimaDiAdesso, incassato: number): number =>
  Math.min(Math.max(compensoFinoA(regola, mese, prima.incassato + incassato) - prima.preso, 0), incassato);

export type ParteDelConto = { incassato: number; compenso: number; netto: number };

// Un incasso per volta, in ordine (scelta J): gli acconti fanno insieme, al centesimo, il compenso del mese pagato in una
// volta sola. «giaConsegnato»: da dove si parte, se una parte del mese è già consegnata.
export function ilConto(regola: RegolaDelCompenso, mese: ImportiDelMese, incassi: readonly number[], giaConsegnato: PrimaDiAdesso = { incassato: 0, preso: 0 }): ParteDelConto[] {
  const prima = { ...giaConsegnato };
  return incassi.map((incassato) => {
    const compenso = compensoDaTrattenere(regola, mese, prima, incassato);
    prima.incassato += incassato;
    prima.preso += compenso;
    return { incassato, compenso, netto: incassato - compenso };
  });
}

// --- Al banco: la regola come la scrive l'operatore. Un campo vuoto è «da inserire», non un errore.
export type RegolaDalModulo = { come: string; valore: string; iva: string };
export type ErroriDellaRegola = Partial<Record<keyof RegolaDalModulo, "non-valido">>;

// «5», «5,5», «5.25 %»: due decimali al più, da 0,01 a 100.
function leggiPercentuale(scritta: string): number | null {
  const letta = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(scritta.replace(/[%\s]/g, ""));
  if (!letta) return null;
  const valore = Number(letta[1]) * 100 + Number((letta[2] ?? "").padEnd(2, "0"));
  return valore >= 1 && valore <= CENTO_PER_CENTO ? valore : null;
}

const fraQuesti = <T extends string>(scelte: readonly T[], scritto: string): T | null => scelte.find((s) => s === scritto) ?? null;

export function leggiLaRegola(modulo: RegolaDalModulo): { regola: RegolaScritta; errori: ErroriDellaRegola } {
  const errori: ErroriDellaRegola = {};
  const come = fraQuesti(COME_SI_CALCOLA, modulo.come);
  const iva = fraQuesti(IVA_DEL_COMPENSO, modulo.iva);
  if (modulo.iva !== "" && iva === null) errori.iva = "non-valido";
  let valore: number | null = null;
  if (come !== null && modulo.valore.trim() !== "") {
    if (come === "fisso") {
      const letto = leggiImporto(modulo.valore);
      valore = "centesimi" in letto && letto.centesimi > 0 ? letto.centesimi : null;
    } else valore = leggiPercentuale(modulo.valore);
    if (valore === null) errori.valore = "non-valido";
  }
  // Un numero senza sapere se è una percentuale o una cifra non vuol dire niente: si chiede prima come si calcola.
  if (come === null && (modulo.come !== "" || modulo.valore.trim() !== "")) errori.come = "non-valido";
  return { regola: { come, valore, iva }, errori };
}

// 550 → «5,5»; 825 → «8,25»; 500 → «5».
const percentualeScritta = (valore: number) => {
  const decimali = String(valore % 100).padStart(2, "0").replace(/0+$/, "");
  return `${String(Math.floor(valore / 100))}${decimali === "" ? "" : `,${decimali}`}`;
};

// Come sta già scritto nel campo.
export const valoreScritto = (come: ComeSiCalcola | null, valore: number | null) =>
  come === null || valore === null ? "" : come === "fisso" ? importoScritto(valore) : percentualeScritta(valore);

const SU_COSA = { "percentuale-canone": "del canone, senza le spese", "percentuale-canone-e-spese": "di canone e spese" } as const;

// La regola in parole, uguale sul foglio che si firma, nella scheda della casa e per chi possiede.
export function regolaInParole(r: RegolaDelCompenso): string {
  const quanto = r.come === "fisso" ? `${euro(r.valore)} al mese` : `${percentualeScritta(r.valore)}% ${SU_COSA[r.come]}`;
  return `${quanto}, ${r.iva === "compresa" ? "IVA compresa" : `più IVA al ${String(IVA_PER_CENTO)}%`}`;
}
