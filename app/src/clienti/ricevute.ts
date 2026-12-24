import type { RicevutaDelCliente } from "../guardiano/ricevute-del-cliente.server.ts";
import { giornoConIlPrimo, ilGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { euro } from "../lavoro/importi.ts";
import { fileInParole, numeroDellaRicevuta } from "../lavoro/incasso.ts";
import { registrataEOriginale } from "../lavoro/ricevuta.ts";
import { conIlNome, meseDi, meseEAnno } from "./casa.ts";

// La scheda «Ricevute» e una ricevuta aperta, in parole (sessione 5d; DESIGN.md, «Schermate dell'inquilino», «Ricevute», e
// «Testi e forme dell'agente nella sessione 5d»): i mesi, il mese scelto con la sua ricevuta e i suoi fatti in breve. Arriva
// solo ciò che il guardiano dà oggi (src/guardiano/ricevute-del-cliente.server.ts). Niente database qui.

export type RicevutaInPagina = {
  id: string;
  titolo: string;
  importo: string;
  testo: string;
  righe: Riga[];
  casa: string;
  registrata: string;
  pdf: string;
  nomeDelFile: string;
};
type Riga = { nome: string; valore: string };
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

const indirizzoDi = (r: RicevutaDelCliente) => `/ricevute/${r.id}`;
const titoloDi = (r: RicevutaDelCliente) => `Ricevuta ${numeroDellaRicevuta(r)}`;

export function ricevutaInPagina(r: RicevutaDelCliente): RicevutaInPagina {
  const quando = `${conIlNome(r.giorno)} ${giornoConIlPrimo(r.giorno).replace(/^\S+ /, "")}`;
  return {
    id: r.id,
    titolo: titoloDi(r),
    importo: euro(r.importo),
    // Prima chi ha pagato: con «Ricevuti da ƎE …, da Luca» i due clienti simulati che l'hanno letta credevano i soldi dati da ƎE (5f).
    testo: `Pagati da ${r.chi} in contanti, in agenzia, ${quando}. Li ha ricevuti ƎE.`,
    righe: r.mesi.map((m) => ({ nome: `${meseEAnno(m.mese)}${m.aggiunto ? ", da prima di Connetto" : ""}`, valore: euro(m.importo) })),
    casa: indirizzoBreve(r.casa),
    registrata: Object.values(registrataEOriginale({ ...r, giorno: r.registrata })).join(" "),
    pdf: `${indirizzoDi(r)}/ricevuta.pdf`,
    nomeDelFile: `${fileInParole(r)}.pdf`,
  };
}

// «?casa=», «?anno=» e «?mese=2027-01»: ciò che non c'è non si dice, e si apre il mese più recente fra quelli rimasti.
export function ricevuteInPagina(ricevute: readonly RicevutaDelCliente[], q: URLSearchParams): RicevuteInPagina {
  const laCasa = ricevute.find((r) => r.casaId === q.get("casa")) ?? ricevute[0];
  const sue = ricevute.filter((r) => r.casaId === laCasa?.casaId);
  const mesi = [...new Set(sue.flatMap((r) => r.mesi.map((m) => m.mese)))].sort().reverse();
  const scelto = mesi.find((m) => m.slice(0, 7) === q.get("mese")) ?? mesi.find((m) => m.slice(0, 4) === q.get("anno")) ?? mesi[0];
  if (!laCasa || !scelto) return { case: [], anni: [], mesi: [], mese: null, ricevuta: null, altre: [], altreDiCarta: false };
  const anno = scelto.slice(0, 4);
  const delMese = (mese: string) => sue.flatMap((r) => r.mesi.filter((m) => m.mese === mese));
  const [prima, ...altre] = sue.filter((r) => r.mesi.some((m) => m.mese === scelto));
  const fatti = delMese(scelto)[0];
  const manca = fatti?.conto?.manca ?? 0;
  return {
    case: [...new Map(ricevute.map((r) => [r.casaId, r.casa]))].map(([id, casa]) => ({ id, nome: indirizzoBreve(casa), scelta: id === laCasa.casaId })),
    anni: [...new Set(mesi.map((m) => m.slice(0, 4)))].map((a) => ({ anno: a, scelto: a === anno })),
    mesi: mesi
      .filter((m) => m.startsWith(anno))
      .map((m) => ({
        nome: meseDi(m),
        href: `/ricevute?casa=${laCasa.casaId}&mese=${m.slice(0, 7)}`,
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
            ...(fatti.importo < fatti.conto.dovuto ? [{ nome: "Arrivati a ƎE", valore: euro(fatti.conto.dovuto - manca) }] : []),
            ...(manca > 0 ? [{ nome: "Mancano", valore: euro(manca) }] : []),
            ...(fatti.aggiunto ? [{ nome: "Da prima di Connetto", valore: `aggiunto da ƎE ${ilGiorno(fatti.aggiunto)}` }] : []),
          ],
        }
      : null,
    ricevuta: prima ? ricevutaInPagina(prima) : null,
    altre: altre.map((r) => ({ href: indirizzoDi(r), titolo: titoloDi(r), testo: `${euro(r.importo)} ricevuti ${ilGiorno(r.giorno)}` })),
    altreDiCarta: ricevute.some((r) => r.carta),
  };
}
