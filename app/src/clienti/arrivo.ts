import type { AffittoAperto, ArrivoDelMese, CasaDelCliente, MeseAperto } from "../guardiano/case-del-cliente.server.ts";
import type { EsitoArrivo } from "../lavoro/arrivo.server.ts";
import { arrivoInParole, forseGiaConfermati, giaScrittoInParole, lUltimoInParole, soldiGiaInParole } from "../lavoro/arrivo.ts";
import { stessoMese } from "../lavoro/bonifico.ts";
import { euro } from "../lavoro/importi.ts";
import { inElenco } from "../lavoro/incarico.ts";
import { conIlPunto, maiuscola, meseConLAnno } from "./giorni.ts";

// Dove il canone va sul conto di chi possiede (pezzo 7, sessione 7e; DESIGN.md, «Testi e forme dell'agente nella sessione 7e»):
// «Ricevuto» e «È arrivato di meno» per chi lo riceve, e che cosa ne leggono tutti. Le parole nascono qui, sul server, da ciò che il
// guardiano dà oggi; il pulsante è in arrivo.tsx.

export type RicevutoInPagina = {
  affitto: string;
  // Il numero di questa conferma, nato con la pagina: la prima difesa contro i soldi scritti due volte.
  modulo: string;
  // Il mese con quanto manca, e la versione dell'incarico: ciò che si legge qui. Se intanto cambiano, il server non registra.
  mese: string;
  incarico: string;
  per: string;
  manca: number;
  nome: string;
  titolo: string;
  // «1.275,00 €», e «da Luca Benassi»: chi abitava lì in quel mese.
  cifra: string;
  da: string;
  // Per «È arrivato di meno»: com'è il mese.
  delMese: string;
  // Dal giorno dopo la scadenza è la cosa da fare; prima c'è già, meno in vista.
  daFare: boolean;
  // Le righe sotto il pulsante: l'ultimo già scritto, e gli altri mesi che aspettano dopo questo.
  ultimo: string | null;
  altri: string | null;
  // Prima del pulsante: i mesi da prima di Connetto ancora aperti, che segue ƎE. Questi soldi possono essere i loro.
  daPrima: string | null;
  // Che cosa potrebbe essere gli stessi soldi: sempre, o solo con la stessa cifra.
  scritti: { id: string; testo: string; importo: number; sempre: boolean }[];
  inquilini: string;
};

export const QUANTO = "Scrivi quanto è arrivato, per esempio 1.180,00.";
export const troppo = (nome: string, manca: number) => `Per ${nome} mancano ${euro(manca)}: qui non si scrive di più. Se è arrivato di più, conferma il mese e chiama ƎE.`;
const nelMese = (mese: string, oggi: string) => meseConLAnno(mese, oggi).toLowerCase();

// Più di tanti mesi non si elencano: si dice quanti sono, e fino a quale. L'elenco intero con il totale è del pezzo 9.
const IN_FILA = 3;
const quantiMesi = (mesi: readonly Pick<MeseAperto, "mese">[], oggi: string) => {
  const fino = nelMese(mesi.at(-1)?.mese ?? oggi, oggi);
  return `${String(mesi.length)} mesi, fino ${fino.startsWith("a") ? "ad" : "a"} ${fino}`;
};
// «marzo (910,00 €)», o quanti sono.
const conQuantoManca = (mesi: readonly Pick<MeseAperto, "mese" | "manca">[], oggi: string) =>
  mesi.length > IN_FILA ? quantiMesi(mesi, oggi) : inElenco(mesi.map((m) => `${nelMese(m.mese, oggi)} (${euro(m.manca)})`));

// Per quanto un mese non confermato resta in «Da fare», contato dalla scadenza: dopo resta in vista nella casa, ma non chiede più
// niente (sessione 7e, da confermare). Chi non ha pagato davvero lo segue ƎE. Conta per ogni mese: uno vecchio mai confermato non toglie da
// «Da fare» quelli dopo.
export const GIORNI_IN_DA_FARE = 60;
const daQuantiGiorni = (scadenza: string, oggi: string) => (Date.parse(oggi) - Date.parse(scadenza)) / 86_400_000;

function ilRicevuto(casa: CasaDelCliente, a: AffittoAperto, tocca: NonNullable<AffittoAperto["tocca"]>, oggi: string): RicevutoInPagina {
  const { mese, manca, dovuto, scadenza, scritti, seguitiDaEE } = tocca;
  const nome = nelMese(mese, oggi);
  const societa = casa.perLa?.ragioneSociale ?? null;
  const sulConto = societa ? `sul conto di ${societa}` : "sul tuo conto";
  const passati = daQuantiGiorni(scadenza, oggi);
  const daFare = [tocca, ...tocca.dopo].some((m) => {
    // Il mese in corso di una casa che adesso paga a ƎE: può essere arrivato qui, ma non è la prima cosa da pensare.
    const qui = casa.dove === "bonifico-proprietario" || m.mese < `${oggi.slice(0, 7)}-01`;
    const da = daQuantiGiorni(m.scadenza, oggi);
    return qui && da > 0 && da <= GIORNI_IN_DA_FARE;
  });
  const domanda = manca < dovuto ? `Vedi altri ${euro(manca)} di ${nome} ${sulConto}?` : `${passati > 0 ? "Hai visto" : "Vedi già"} i soldi di ${nome} ${sulConto}?`;
  const sempre = new Set(forseGiaConfermati(scritti, { locazioneId: a.id, mesi: [mese], importo: null, oggi }).map((s) => s.id));
  // L'acconto dello stesso mese, o quello scritto da ƎE per un mese finito, si legge già sopra, con chi l'ha verificato e come.
  const giaSopra = new Set([...casa.confermatiDiPrima, ...(casa.affitto?.mese?.mese === mese ? casa.affitto.mese.arrivi : [])].map((s) => s.id));
  const ultimo = casa.ricevuti[0] && !giaSopra.has(casa.ricevuti[0].id) ? casa.ricevuti[0] : null;
  const altri = a.diPrima.filter((m) => m.mese > mese && m.confermano.some((c) => c.lui));
  const inquilini = inElenco(tocca.inquilini);
  return {
    affitto: a.id,
    modulo: crypto.randomUUID(),
    mese: `${mese}/${String(manca)}`,
    incarico: casa.versione ?? "",
    per: casa.perLa?.id ?? "",
    manca,
    nome,
    titolo: domanda,
    cifra: euro(manca),
    da: inquilini ? `da ${inquilini}` : "",
    delMese: manca < dovuto ? conIlPunto(`Di ${nome} mancano ancora ${euro(manca)}`) : conIlPunto(`${maiuscola(nome)} è di ${euro(dovuto)}`),
    daFare,
    ultimo: ultimo ? lUltimoInParole(ultimo, oggi, societa) : null,
    altri: altri.length > 0 ? `Dopo questo ${altri.length > 1 ? "restano" : "resta"} da confermare ${conQuantoManca(altri, oggi)}.` : null,
    daPrima:
      seguitiDaEE.length > 1
        ? `Restano aperti anche ${conQuantoManca(seguitiDaEE, oggi)}: se i soldi sono di uno di questi mesi, chiama ƎE.`
        : seguitiDaEE[0]
          ? `Resta aperto anche ${conQuantoManca(seguitiDaEE, oggi)}: se i soldi sono di ${nelMese(seguitiDaEE[0].mese, oggi)}, chiama ƎE.`
          : null,
    scritti: scritti.filter((s) => sempre.has(s.id) || (s.aLui && stessoMese(s.scritto, oggi))).map((s) => ({ id: s.id, testo: soldiGiaInParole(s, oggi, societa), importo: s.importo, sempre: sempre.has(s.id) })),
    inquilini,
  };
}
export const iRicevuti = (casa: CasaDelCliente, oggi: string): RicevutoInPagina[] => casa.aperti.flatMap((a) => (a.tocca ? [ilRicevuto(casa, a, a.tocca, oggi)] : []));

// Dopo «registrato» la pagina dice ciò che è scritto nel database, trovato con il numero del modulo, e mai ciò che ha inviato.
export const registratiDi = (casa: CasaDelCliente, oggi: string) =>
  casa.ricevuti.filter((s) => s.come === "confermati" && !s.daEE).map((s) => ({ id: s.id, testo: soldiGiaInParole(s, oggi, casa.perLa?.ragioneSociale ?? null).replace(/^Hai già /, "Hai ").replace(/^Sono già /, "Sono ") }));

// Chi deve dire che i soldi di un mese sono arrivati, se è uno solo dei proprietari di adesso.
type Mese = Pick<MeseAperto, "confermano">;
export const chiLoConferma = (m: Mese) => m.confermano.map((c) => c.nome).join(" o ") || null;
export const confermaLui = (m: Mese) => m.confermano.some((c) => c.lui);

// Di un mese, chi ha confermato, quando e quanto, e se l'ha scritto ƎE come l'ha verificato: per tutti quelli che lo leggono. Per una
// società si dice la società.
export const arriviInParole = (arrivi: readonly ArrivoDelMese[], oggi: string) =>
  arrivi.map((a) => ({ id: a.id, testo: arrivoInParole({ ...a, scritto: a.giorno, mesi: [] }, { tu: a.tu, suoi: a.suoi, oggi }) }));

// I mesi già finiti confermati da poco da un altro, o da ƎE, dall'ultimo: il messaggio dice che sono in Connetto (sessione 7e).
export const confermatiDiPrima = (casa: CasaDelCliente, oggi: string) =>
  casa.confermatiDiPrima.map((s) => ({ id: s.id, testo: arrivoInParole(s, { tu: s.aLui && casa.perLa === null, suoi: s.aLui, oggi }) }));

// I mesi di prima ancora aperti, dal più vecchio, tranne quello che chi guarda può confermare adesso e quelli che confermerà dopo: ha
// già il suo posto. Nessun ritardo e nessun rimprovero: per chi paga, quanto manca e chi lo conferma.
export function mesiDiPrima(casa: CasaDelCliente, oggi: string): string[] {
  return casa.aperti.flatMap((a) => {
    const altri = a.diPrima.filter((m) => !confermaLui(m));
    const inFondo = altri.length > IN_FILA ? altri.slice(IN_FILA - 1) : [];
    const righe = (inFondo.length > 0 ? altri.slice(0, IN_FILA - 1) : altri).map((m) => {
      const chi = chiLoConferma(m);
      const nome = maiuscola(nelMese(m.mese, oggi));
      const quanto = `${m.manca < m.dovuto ? "altri " : ""}${euro(m.manca)}`;
      if (!chi) return `${nome}: ${m.manca < m.dovuto ? "mancano" : "non risultano"} ${euro(m.manca)}. Per questo mese chiama ƎE.`;
      if (casa.ruolo === "inquilino") return `${nome}: ${chi} non ha ancora confermato ${quanto}. Se li hai già mandati non devi fare altro.`;
      return `${nome}: ${quanto}${m.inquilini.length > 0 ? ` da ${inElenco(m.inquilini)}` : ""}. Li conferma ${chi}, quando li vede sul conto.`;
    });
    return inFondo.length > 0 ? [...righe, `E così altri ${quantiMesi(inFondo, oggi)}.`] : righe;
  });
}

// In «Le mie case», dopo il fatto del mese: nessun mese aperto sparisce quando ne comincia un altro (scelta N).
export function mesiDiPrimaInBreve(casa: CasaDelCliente, oggi: string): string {
  const mesi = casa.aperti.flatMap((a) => a.diPrima);
  const nomi = (quali: readonly MeseAperto[]) => (quali.length > IN_FILA ? quantiMesi(quali, oggi) : inElenco(quali.map((m) => nelMese(m.mese, oggi))));
  const suoi = mesi.filter(confermaLui);
  const degliAltri = mesi.filter((m) => !confermaLui(m));
  return [
    suoi.length > 0 ? ` Di prima ${suoi.length > 1 ? "restano" : "resta"} da confermare ${nomi(suoi)}.` : "",
    degliAltri.length > 0 ? ` Di prima non ${degliAltri.length > 1 ? "sono ancora confermati" : "è ancora confermato"} ${nomi(degliAltri)}.` : "",
  ].join("");
}

// Perché non si è registrato niente (scelta B): che cosa è cambiato mentre la pagina era aperta, con chi ha scritto, quando e quanto.
// La pagina intanto si rilegge: le cifre nuove sono già sotto. «io»: il nome di chi conferma.
export function percheNo(esito: Exclude<EsitoArrivo, { esito: "registrato" | "non-trovata" }>, { mese, oggi, io }: { mese: string; oggi: string; io: string }): string {
  const nome = nelMese(mese, oggi);
  const [scritto] = "mesi" in esito ? esito.mesi : [];
  switch (esito.esito) {
    case "gia-pagato":
      return `Non si è registrato niente di nuovo: per ${nome} ${scritto ? giaScrittoInParole(scritto, oggi, io) : "non manca più niente"}.`;
    case "cambiato":
      return `Non si è registrato niente: mentre la pagina era aperta quanto manca per ${nome} è cambiato${scritto ? `, ${giaScrittoInParole(scritto, oggi, io)}` : ""}. Guarda la cifra nuova e, se la vedi sul conto, conferma quella.`;
    case "incarico-cambiato": {
      const dove = {
        agenzia: "si paga in agenzia",
        "bonifico-ee": "va sul conto di ƎE",
        "bonifico-proprietario": esito.aChi === io ? "va ancora sul tuo conto" : `va sul conto di ${esito.aChi ?? "chi possiede la casa"}`,
      };
      return `Non si è registrato niente: mentre la pagina era aperta ƎE ha cambiato l'incarico della casa. Adesso il canone ${esito.dove ? dove[esito.dove] : "aspetta una scelta su dove pagarlo"}. Se vedi già i soldi di ${nome} sul conto e qui c'è ancora «Ricevuto», premilo di nuovo; se non c'è, chiama ƎE.`;
    }
    case "altri-soldi":
      return "Non si è ancora registrato niente: guarda se sono gli stessi soldi.";
    case "impedito":
      return esito.impedimento.perche === "troppo" ? troppo(nome, esito.impedimento.totale) : QUANTO;
    // Il secondo è solo di chi lavora in agenzia.
    case "senza-rappresentante":
    case "rappresentante-cambiato":
      return "Non si è registrato niente: oggi la società non ha chi la rappresenta. Chiama ƎE.";
  }
}
