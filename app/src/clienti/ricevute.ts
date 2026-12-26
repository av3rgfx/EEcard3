import type { ConsegnaDelCliente, ElencoDelCliente, RicevutaDelCanone, RicevutaDelCliente, VoceDelCliente } from "../guardiano/ricevute-del-cliente.server.ts";
import { delGiorno, giornoConIlPrimo, ilGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { euro } from "../lavoro/importi.ts";
import { fileInParole, numeroDellaRicevuta } from "../lavoro/incasso.ts";
import { registrataEOriginale } from "../lavoro/ricevuta.ts";
import { registrataEOriginale as laConsegnaRegistrata } from "../lavoro/ricevuta-della-consegna.ts";
import { contoDellaConsegna } from "./casa.ts";
import { conIlNome, conIlPunto, meseDi, meseEAnno } from "./giorni.ts";

// La scheda «Ricevute» e una ricevuta aperta, in parole (sessione 5d; DESIGN.md, «Schermate dell'inquilino», «Ricevute», e
// «Testi e forme dell'agente nella sessione 5d»): i mesi, il mese scelto con la sua ricevuta e i suoi fatti in breve. Dalla
// sessione 6d, per chi possiede, anche le ricevute della consegna. Arriva solo ciò che il guardiano dà oggi
// (src/guardiano/ricevute-del-cliente.server.ts). Niente database qui.

export type RicevutaInPagina = {
  id: string;
  titolo: string;
  importo: string;
  testo: string;
  righe: Riga[];
  casa: string;
  // Della consegna: il numero della fattura del compenso, se c'è; di un bonifico (sessione 6e), il «Ricevuto» e la contabile.
  fattura?: string;
  conferma?: string;
  contabile?: string;
  registrata: string;
  // Vuoto se non lo può aprire; «senzaPdf» dice perché.
  pdf: string | null;
  senzaPdf?: string;
  nomeDelFile: string;
};
// «conto»: di un mese consegnato, da quanto era pagato a quanto è andato a chi possiede.
type Riga = { nome: string; valore: string; conto?: string };
export type RicevuteInPagina = {
  // Le scelte ci sono solo se c'è da scegliere: più case, più anni.
  case: { id: string; nome: string; scelta: boolean }[];
  anni: { anno: string; scelto: boolean }[];
  // I mesi con una ricevuta dell'anno scelto, dal più recente: quello che si cerca si vede senza scorrere.
  mesi: { nome: string; href: string; scelto: boolean; stato: "pagato" | "in-parte" }[];
  mese: { titolo: string; fatti: Riga[] } | null;
  // La più recente del mese scelto; le altre, con più acconti, una per riga.
  ricevuta: RicevutaInPagina | null;
  altre: { href: string; titolo: string; testo: string }[];
  // Fra tutte ce n'è una di carta: la frase sulle ricevute di prima di Connetto dice «le altre».
  altreDiCarta: boolean;
};

// Una consegna di prima della sessione 6c non ha una ricevuta da aprire.
export type RicevutaCheSiApre = RicevutaDelCanone | (ConsegnaDelCliente & { id: string });
export const siApre = (r: RicevutaDelCliente): r is RicevutaCheSiApre => r.id !== null;
export const siApreIlPdf = (r: RicevutaCheSiApre) => r.di === "canone" || r.pdf;
export const siApreLaContabile = (r: RicevutaDelCliente) => r.di === "consegna" && r.contabile;
const indirizzoDi = (r: RicevutaCheSiApre) => `/ricevute/${r.id}`;
// Il titolo del foglio. «delCanone»: accanto a una ricevuta della consegna, che spesso ha lo stesso numero. Una di carta si
// distingue da sé.
function titoloDi(r: RicevutaCheSiApre, delCanone = false) {
  if (r.di === "consegna") return `Ricevuta della consegna ${numeroDellaRicevuta(r)}`;
  return `Ricevuta ${delCanone && !r.carta ? "del canone " : ""}${numeroDellaRicevuta(r)}`;
}
const elenco = new Intl.ListFormat("it-IT");

export function ricevutaInPagina(r: RicevutaCheSiApre): RicevutaInPagina {
  const quando = `${conIlNome(r.giorno)} ${giornoConIlPrimo(r.giorno).replace(/^\S+ /, "")}`;
  const comune = {
    id: r.id,
    titolo: titoloDi(r),
    importo: euro(r.importo),
    casa: indirizzoBreve(r.casa),
    pdf: siApreIlPdf(r) ? `${indirizzoDi(r)}/ricevuta.pdf` : null,
    nomeDelFile: `${fileInParole({ ...r, dellaConsegna: r.di === "consegna" })}.pdf`,
  };
  if (r.di === "consegna") {
    const conBonifico = r.mezzo === "bonifico";
    return {
      ...comune,
      testo: conBonifico ? `Inviati a ${r.societa ?? r.chi ?? ""} con bonifico, ${quando}.` : `Consegnati a ${chiHaAvutoISoldi(r)} in contanti, in agenzia, ${quando}.${r.delegato && r.societa && r.chi ? conIlPunto(` ${r.chi} rappresentava ${r.societa}`) : ""}`,
      righe: r.mesi.map((m) => ({ nome: meseEAnno(m.mese), valore: euro(m.incassato - m.compenso), conto: contoDellaConsegna(m, m.giaPreso) })),
      ...(conBonifico && {
        conferma: r.conferma ? `«Ricevuto» premuto da ${r.conferma.da ?? r.societa ?? ""} ${ilGiorno(r.conferma.giorno)}.` : conIlPunto(`Inviata: manca il «Ricevuto» di ${r.societa ? `chi rappresenta ${r.societa}` : (r.chi ?? "")}`),
      }),
      ...(!r.pdf && { senzaPdf: `Il PDF dice anche chi rappresenta ${r.societa ?? "la società"}: lo apre solo chi la rappresenta. Se ti serve, chiama ƎE.` }),
      ...(r.contabile && { contabile: `${indirizzoDi(r)}/contabile.pdf` }),
      ...(r.fattura && { fattura: `Fattura del compenso di ƎE: n.\u00a0${r.fattura}.` }),
      registrata: Object.values(laConsegnaRegistrata(r)).join(" "),
    };
  }
  return {
    ...comune,
    // Prima chi ha pagato: con «Ricevuti da ƎE …, da Luca» i due clienti simulati che l'hanno letta credevano i soldi dati da ƎE (5f).
    testo: r.mezzo === "bonifico" ? `Pagati da ${r.chi} con bonifico, arrivato sul conto di ƎE ${quando}.` : `Pagati da ${r.chi} in contanti, in agenzia, ${quando}. Li ha ricevuti ƎE.`,
    righe: r.mesi.map((m) => ({ nome: `${meseEAnno(m.mese)}${m.aggiunto ? ", da prima di Connetto" : ""}`, valore: euro(m.importo) })),
    registrata: Object.values(registrataEOriginale({ ...r, giorno: r.registrata })).join(" "),
  };
}
// Come sul foglio: chi ha ritirato, con la delega di chi, o per quale società. Chi non la rappresenta legge solo la società.
function chiHaAvutoISoldi({ chi, societa, delegato, delegaDel }: ConsegnaDelCliente) {
  if (delegato && delegaDel) return `${delegato}, per delega di ${chi ?? societa ?? ""} ${delGiorno(delegaDel)},`;
  if (!societa) return chi ?? "";
  return chi ? `${societa}, rappresentata da ${chi},` : societa;
}

// «?casa=», «?anno=» e «?mese=2027-01»: ciò che non c'è non si dice, e si apre il mese più recente fra quelli rimasti.
// «voci»: quelle con un mese dell'anno aperto, in quella casa. Solo queste, e le loro consegne, si leggono per intero.
export function annoAperto({ voci }: ElencoDelCliente, q: URLSearchParams): { casaId: string; mesi: string[]; scelto: string; anno: string; voci: VoceDelCliente[] } | null {
  const casaId = voci.find((v) => v.casaId === q.get("casa"))?.casaId ?? voci[0]?.casaId;
  const sue = voci.filter((v) => v.casaId === casaId);
  const mesi = [...new Set(sue.flatMap((v) => v.mesi))].sort().reverse();
  const scelto = mesi.find((m) => m.slice(0, 7) === q.get("mese")) ?? mesi.find((m) => m.slice(0, 4) === q.get("anno")) ?? mesi[0];
  if (!casaId || !scelto) return null;
  const anno = scelto.slice(0, 4);
  return { casaId, mesi, scelto, anno, voci: sue.filter((v) => v.mesi.some((m) => m.startsWith(anno))) };
}

// «ricevute»: quelle dell'anno aperto, dalla più recente.
export function ricevuteInPagina(tutte: ElencoDelCliente, ricevute: readonly RicevutaDelCliente[], q: URLSearchParams): RicevuteInPagina {
  const aperto = annoAperto(tutte, q);
  if (!aperto) return { case: [], anni: [], mesi: [], mese: null, ricevuta: null, altre: [], altreDiCarta: false };
  const { casaId, mesi, scelto, anno } = aperto;
  const delMese = (mese: string) => ricevute.flatMap((r) => (r.di === "canone" ? r.mesi.filter((m) => m.mese === mese) : []));
  const [prima, ...altre] = ricevute.filter(siApre).filter((r) => r.mesi.some((m) => m.mese === scelto));
  const conLaConsegna = [prima, ...altre].some((r) => r?.di === "consegna");
  const fatti = delMese(scelto)[0];
  const manca = fatti?.conto?.manca ?? 0;
  // Con il nome (sessione 7e): «a chi possiede», letto da un altro proprietario o da chi ha comprato la casa, sembra dire a lui.
  const aChiPossiede = fatti?.conto ? fatti.conto.dovuto - manca - fatti.conto.aEE : 0;
  // Quanto è già stato consegnato, dalla prima volta; non se è tutto nella ricevuta aperta qui sopra.
  const consegne = ricevute.flatMap((r) => (r.di === "consegna" && r.mesi.some((m) => m.mese === scelto) ? [r] : [])).reverse();
  const consegnati = (["contanti", "bonifico"] as const).flatMap((mezzo) => {
    const quanto = consegne.flatMap((c) => c.mesi.filter((m) => c.mezzo === mezzo && m.mese === scelto && m.incassato > m.compenso).map((m) => `${euro(m.incassato - m.compenso)} ${ilGiorno(c.giorno)}`));
    return quanto.length > 0 ? [{ nome: mezzo === "bonifico" ? "Inviati con bonifico" : "Consegnati in agenzia", valore: elenco.format(quanto) }] : [];
  });
  const giaSopra = consegne.length === 1 && consegne[0] === prima;
  return {
    case: tutte.case.map((c) => ({ id: c.id, nome: indirizzoBreve(c), scelta: c.id === casaId })),
    anni: [...new Set(mesi.map((m) => m.slice(0, 4)))].map((a) => ({ anno: a, scelto: a === anno })),
    mesi: mesi
      .filter((m) => m.startsWith(anno))
      .map((m) => ({
        nome: meseDi(m),
        href: `/ricevute?casa=${casaId}&mese=${m.slice(0, 7)}`,
        scelto: m === scelto,
        stato: (delMese(m)[0]?.conto?.manca ?? 0) > 0 ? "in-parte" : "pagato",
      })),
    // Quanto è arrivato si dice solo se non è già tutto nella ricevuta qui sopra.
    mese: fatti?.conto
      ? {
          titolo: `${meseDi(scelto)} in breve`,
          fatti: [
            { nome: "Da pagare entro", valore: giornoConIlPrimo(fatti.conto.scadenza) },
            { nome: "Canone e spese", valore: euro(fatti.conto.dovuto) },
            ...(fatti.importo < fatti.conto.dovuto ? [{ nome: "Arrivati a ƎE", valore: euro(fatti.conto.aEE) }] : []),
            ...(aChiPossiede > 0 ? [{ nome: `Arrivati a ${elenco.format(fatti.conto.aChi)}`, valore: euro(aChiPossiede) }] : []),
            ...(manca > 0 ? [{ nome: "Mancano", valore: euro(manca) }] : []),
            ...(giaSopra ? [] : consegnati),
            ...(fatti.aggiunto ? [{ nome: "Da prima di Connetto", valore: `aggiunto da ƎE ${ilGiorno(fatti.aggiunto)}` }] : []),
          ],
        }
      : null,
    ricevuta: prima ? ricevutaInPagina(prima) : null,
    altre: altre.map((r) => ({ href: indirizzoDi(r), titolo: titoloDi(r, conLaConsegna), testo: `${euro(r.importo)} ${r.di === "canone" ? "ricevuti" : r.mezzo === "bonifico" ? "inviati" : "consegnati"} ${ilGiorno(r.giorno)}` })),
    altreDiCarta: tutte.voci.some((v) => v.carta),
  };
}
