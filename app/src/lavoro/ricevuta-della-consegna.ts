import { delGiorno, giornoConIlPrimo, ilGiorno } from "../guardiano/parole.ts";
import { maiuscola, nomeDeiMesi } from "./correzione.ts";
import { euro } from "./importi.ts";
import { numeroDellaRicevuta, type NumeroDellaRicevuta } from "./incasso.ts";
import { casaInParole, conIlRuolo, inLettere, MEZZO, registrataDa, type DatiDellaRicevuta, type FileDellaRicevuta, type MezzoDellaConsegna, type ParteInRicevuta } from "./ricevuta.ts";

// Che cosa c'è scritto sulla ricevuta della consegna (pezzo 6, sessione 6c; DESIGN.md, «Campi della ricevuta della consegna»;
// scheda 3 e scelte B e D del ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md; ARCHITECTURE.md, «Esiti
// della sessione 6c»): dal conto salvato con la consegna alle parole e alle cifre che il modello (ricevute/consegna.typ)
// mette in pagina. Come per la ricevuta del canone (ricevuta.ts): niente database, niente impaginazione, e il conto non si
// rifà qui.

// Un mese: quanto era dovuto, con quali ricevute del canone è arrivato, quanto se ne consegna e quanto se ne trattiene.
export type MeseConsegnato = {
  mese: string;
  dovuto: number;
  ricevute: (NumeroDellaRicevuta & { giorno: string })[];
  incassato: number;
  calcolato: number;
  compenso: number;
  motivo: string | null;
};
export type DatiDellaConsegna = Pick<DatiDellaRicevuta, "numero" | "registrataIl" | "giorno" | "da" | "agenzia" | "casa"> & {
  // La persona indicata nell'incarico, o la società con chi la rappresenta quel giorno.
  chiRiceve: ParteInRicevuta;
  rappresentante: string | null;
  // Se ritira un'altra persona.
  delega: { nome: string; del: string } | null;
  // «indicata»: è chi riceve.
  proprietari: (ParteInRicevuta & { indicata: boolean })[];
  mesi: MeseConsegnato[];
  trattenuto: boolean;
  fattura: string | null;
  // Con un bonifico (sessione 6e) non firma nessuno: chi riceve preme «Ricevuto», e «conferma» dice chi e quando.
  mezzo: MezzoDellaConsegna;
  conferma: { da: string; giorno: string } | null;
};

const INDICATA = { femminile: "indicata nell'incarico", maschile: "indicato nell'incarico", nessuna: "persona indicata nell'incarico" } as const;
const indicata = (p: ParteInRicevuta) => INDICATA[p.societa ? "femminile" : (p.forma ?? "nessuna")];

// A chi va in mano la somma, e per chi. Chi dà la delega è la persona indicata o, per una società, chi la rappresenta.
function chiRitira({ chiRiceve, rappresentante, delega, proprietari }: DatiDellaConsegna): { consegnataA: string[]; firma: string } {
  const { chi } = chiRiceve;
  if (delega) {
    const per = `${delega.nome}, per delega di ${rappresentante ?? chi}`;
    return {
      consegnataA: [`${per} ${delGiorno(delega.del)}`, ...(rappresentante ? [`${rappresentante} rappresenta ${chi}`] : [])],
      firma: rappresentante ? `${per}, per ${chi}` : per,
    };
  }
  const ruolo = `${conIlRuolo(chiRiceve, "proprietario")}${proprietari.length > 1 ? `, ${indicata(chiRiceve)}` : ""}`;
  return {
    consegnataA: [ruolo, ...(rappresentante ? [`Rappresentata da ${rappresentante}`] : [])],
    firma: rappresentante ? `${rappresentante}, per ${chi}` : chi,
  };
}

// Di chi è la casa, quando «Consegnata a» non lo dice già.
function diChiE({ proprietari, delega }: DatiDellaConsegna): Voce[] {
  if (proprietari.length > 1) return [{ etichetta: "Proprietari", valori: proprietari.map((p) => (delega && p.indicata ? `${p.chi}, ${indicata(p)}` : p.chi)) }];
  return delega ? [{ etichetta: "Proprietà", valori: proprietari.map((p) => p.chi) }] : [];
}
type Voce = { etichetta: string; valori: string[] };

// «n. 1/2027 del 12 gennaio 2027», «di carta n. 12 del blocchetto B, del 13 gennaio 2027».
const conIlGiorno = (r: MeseConsegnato["ricevute"][number]) => `${numeroDellaRicevuta(r)}${r.blocchetto ? "," : ""} ${delGiorno(r.giorno)}`;
// Un compenso diverso da quello della regola porta il suo perché (storia 2 del pezzo 6): le stesse parole nella pagina di chi possiede.
export const calcoloEPerche = (calcolato: number, motivo: string) => `il calcolo dava ${euro(calcolato)}. Perché: ${motivo}${/[.!?…]$/.test(motivo) ? "" : "."}`;
const somma = (mesi: readonly MeseConsegnato[], quale: "incassato" | "compenso") => mesi.reduce((s, m) => s + m[quale], 0);

// Chi l'ha registrata per ƎE, e dov'è l'originale: le stesse parole nel PDF e nella pagina di chi possiede (sessione 6d). Il
// PDF nasce prima della firma: dice chi l'ha registrata, mai «firmata da» (scelta D). Con un bonifico non c'è un foglio firmato.
export const registrataEOriginale = ({ da, giorno, mezzo }: { da: string; giorno: string; mezzo: MezzoDellaConsegna }) => ({
  registrato: `Consegna registrata da ${da} per ƎE ${ilGiorno(giorno)}.`,
  originale: mezzo === "bonifico" ? "La contabile del bonifico è in Connetto." : "L'originale è il foglio firmato, in due copie: una per chi ritira, una resta in agenzia.",
});

// Al posto delle firme, con un bonifico (DESIGN.md, «Campi della ricevuta della consegna»). Per una società conferma chi la
// rappresenta quel giorno: prima del «Ricevuto» il suo nome non si sa.
const CHI_CONFERMA = { femminile: "della proprietaria", maschile: "del proprietario", nessuna: "della proprietà" } as const;
function laConferma({ mezzo, conferma, chiRiceve }: DatiDellaConsegna, uso: FileDellaRicevuta) {
  if (mezzo === "contanti") return null;
  const { chi, forma, societa } = chiRiceve;
  const titolo = `Conferma ${CHI_CONFERMA[societa ? "nessuna" : (forma ?? "nessuna")]}`;
  const daChi = societa ? `chi rappresenta ${chi}` : chi;
  if (uso === "foglio") return { titolo, testo: `${maiuscola(daChi)} conferma in Connetto con «Ricevuto», quando il bonifico è arrivato.`, arrivata: false };
  if (!conferma) return { titolo, testo: `Consegna inviata, in attesa del «Ricevuto» di ${daChi}.`.replace(/\.\.$/, "."), arrivata: false };
  return { titolo, testo: `Consegna confermata da ${conferma.da}${societa ? `, per ${chi},` : ""} ${ilGiorno(conferma.giorno)} con «Ricevuto».`, arrivata: true };
}

// Le parole del modello. «foglio» è anche l'anteprima, senza numero e senza ora.
export function inParole(d: DatiDellaConsegna, uso: FileDellaRicevuta) {
  const incassato = somma(d.mesi, "incassato");
  const compenso = somma(d.mesi, "compenso");
  const { consegnataA, firma } = chiRitira(d);
  const conBonifico = d.mezzo === "bonifico";
  return {
    uso,
    titolo: "Ricevuta della consegna",
    numero: d.numero && numeroDellaRicevuta(d.numero),
    data: giornoConIlPrimo(d.giorno),
    // Il foglio si stampa in due copie uguali, firmate tutte e due (scelta B): una per chi ritira, una resta in agenzia. Con un
    // bonifico nessuno firma, e ne basta una.
    copie: uso === "foglio" && !conBonifico ? ["Copia per chi ritira", "Copia per l'agenzia"] : [null],
    agenzia: d.agenzia,
    voci: [{ etichetta: "Consegnata a", valori: consegnataA }, ...diChiE(d), { etichetta: "Casa", valori: [casaInParole(d.casa)] }] satisfies Voce[],
    colonne: ["Mese", "Ricevuta del canone", "Incassato", "Compenso", "Netto"],
    mesi: d.mesi.map((m) => ({
      mese: nomeDeiMesi([m.mese]),
      parte: m.incassato < m.dovuto ? `una parte di ${euro(m.dovuto)}` : null,
      ricevute: m.ricevute.map(conIlGiorno),
      cifre: [euro(m.incassato), d.trattenuto ? euro(m.compenso) : "nessuno", euro(m.incassato - m.compenso)],
    })),
    correzioni: d.mesi.flatMap((m) => (m.motivo ? [`Compenso di ${nomeDeiMesi([m.mese]).toLowerCase()}: ${calcoloEPerche(m.calcolato, m.motivo)}`] : [])),
    sopraIlTotale: d.trattenuto
      ? [
          { etichetta: "Incassato", cifra: euro(incassato) },
          // Il meno vero, non il trattino (DESIGN.md, «Campi della ricevuta della consegna»).
          { etichetta: `Compenso di ƎE trattenuto${d.fattura ? `, fattura n.\u00a0${d.fattura}` : ""}`, cifra: compenso ? `−\u00a0${euro(compenso)}` : euro(0) },
        ]
      : [],
    consegnato: euro(incassato - compenso),
    inLettere: inLettere(incassato - compenso),
    mezzo: conBonifico ? "Bonifico di ƎE" : MEZZO,
    firme: conBonifico
      ? []
      : [
          { per: "Per ƎE", nome: d.da },
          { per: "Per ricevuta", nome: firma },
        ],
    conferma: laConferma(d, uso),
    ...registrataEOriginale(d),
    registrata: registrataDa(d),
  };
}
export type ParoleDellaConsegna = ReturnType<typeof inParole>;
