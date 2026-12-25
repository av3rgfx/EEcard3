import type { CasaDelCliente, ConsegnaDelMese, ContoDellaConsegna, LeCaseDelCliente, MeseDellaCasa, PagamentoDelMese, SocietaDelCliente } from "../guardiano/case-del-cliente.server.ts";
import { affittoFinito, alGiorno, articolato, dalGiorno, delGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { fraseDellaCorrezione } from "../lavoro/correzione.ts";
import { ilConto, regolaInParole } from "../lavoro/compenso.ts";
import { euro } from "../lavoro/importi.ts";
import { numeroDellaRicevuta } from "../lavoro/incasso.ts";
import { inElenco, passaDaEE } from "../lavoro/incarico.ts";
import { calcoloEPerche } from "../lavoro/ricevuta-della-consegna.ts";
import { ORIGINALE_DI_CARTA } from "../lavoro/ricevuta.ts";

// La casa a inizio mese detta in parole (sessione 4c; DESIGN.md, «Schermate del proprietario», «Schermate
// dell'inquilino» e «Testi e forme dell'agente nella sessione 4c»): «Mese: il fatto». Da ciò che il guardiano dà oggi
// (src/guardiano/case-del-cliente.server.ts) al testo che la pagina riceve, sul server: al browser arrivano solo le
// parole. Niente database qui.

export type CasaInPagina = {
  id: string;
  indirizzo: string;
  ruolo: CasaDelCliente["ruolo"];
  perLa: string | null;
  // La piccola scritta di rame sopra il titolo: il mese con l'anno, o «Prossimo pagamento» per chi deve pagare.
  occhiello: string | null;
  titolo: string;
  // La riga calma sotto il titolo: che cosa c'è da fare, quasi sempre niente.
  calma: string | null;
  // Solo per chi paga: il totale in grande.
  totale: string | null;
  importi: string[];
  // Da dove viene la cifra, se non è quella con cui il mese si è aperto: «Corretto da ƎE il 3 febbraio: prima era 910,00 €.»
  // (sessione 5a), «Da prima di Connetto: l'ha aggiunto ƎE il 20 gennaio.» (sessione 5e). Un mese aggiunto non si corregge.
  corretto: string | null;
  nota: string | null;
  // «Hai già pagato?», dopo la scadenza.
  giaPagato: string | null;
  // «ricevuta»: che cosa si riceve pagando in agenzia.
  dove: { testo: string; orari: string | null; inAgenzia: boolean; ricevuta: string | null } | null;
  // Quanto riceve chi possiede e chi si muove, con il conto sotto: prima del pagamento «consegna», dopo «soldi».
  consegna: Soldi | null;
  // Dopo un pagamento (sessione 5d): ogni pagamento con la sua ricevuta (il testo manca se lo dice già il titolo), dove sono
  // i soldi per chi possiede, i mesi pagati in anticipo e, per chi paga, il prossimo.
  pagamenti: PagamentoInPagina[];
  soldi: Soldi[];
  inAnticipo: (PagamentoInPagina & { testo: string; consegna?: Collegamento })[];
  prossimo: string | null;
  chiFaCosa: { nome: string; righe: string[] }[];
};
type Collegamento = { href: string; nome: string };
export type PagamentoInPagina = { testo: string | null; ricevuta: Collegamento | null };
export type GruppoDiCase = { chiave: string; titolo: string; case: { id: string; href: string; indirizzo: string; stato: string }[] };
export type SocietaInPagina = Omit<SocietaDelCliente, "rappresentanti"> & { rappresentanti: { nome: string; quando: string; documento: string }[] };
export type LeCaseInPagina = {
  // Chi non vede ancora la casa, o non la vede più (proposta 2 del 21/12/2026).
  righe: string[];
  gruppi: GruppoDiCase[];
  calma: string | null;
  abitate: { indirizzo: string; testo: string }[];
  societa: SocietaInPagina[];
  // Il telefono di ƎE, quando c'è: «chiama ƎE» lo dice.
  telefono: string | null;
};

const NIENTE_DA_FARE = "Per ora non devi fare nulla.";

const nomeDelMese = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long" });
const nomeDelGiorno = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "long" });
const aMezzogiorno = (giorno: string) => new Date(`${giorno}T12:00:00Z`);
const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);
// Una frase che finisce con «S.r.l.» ha già il suo punto.
export const conIlPunto = (frase: string) => (frase.endsWith(".") ? frase : `${frase}.`);
export const meseDi = (giorno: string) => maiuscola(nomeDelMese.format(aMezzogiorno(giorno)));
export const meseEAnno = (giorno: string) => `${meseDi(giorno)} ${giorno.slice(0, 4)}`;
// «venerdì 5», «lunedì 1°»; «il 5», «il 1°», «l'8», «l'11».
const numero = (giorno: string) => (giorno.endsWith("-01") ? "1°" : String(Number(giorno.slice(8))));
export const conIlNome = (giorno: string) => `${nomeDelGiorno.format(aMezzogiorno(giorno))} ${numero(giorno)}`;
const conArticolo = (giorno: string) => (/-(08|11)$/.test(giorno) ? `l'${numero(giorno)}` : `il ${numero(giorno)}`);

// «in-parte»: è arrivato qualcosa e manca il resto, prima o dopo la scadenza.
type Stato = "nessun-affitto" | "da-cominciare" | "senza-canone" | "da-pagare" | "non-pagato" | "in-parte" | "pagato";
function statoDi(casa: CasaDelCliente, oggi: string): Stato {
  if (!casa.affitto) return "nessun-affitto";
  if (!casa.affitto.cominciato) return "da-cominciare";
  if (!casa.affitto.mese) return "senza-canone";
  const { mese } = casa.affitto;
  if (mese.manca === 0) return "pagato";
  if (mese.pagamenti.length > 0) return "in-parte";
  return oggi <= mese.scadenza ? "da-pagare" : "non-pagato";
}

// Il fatto del mese, per il titolo della casa («Febbraio: …») e per la riga in «Le mie case» (senza il mese).
function fattoDi(casa: CasaDelCliente, oggi: string): { titolo: string; breve: string } {
  const { affitto } = casa;
  const mese = (fatto: string, breve = maiuscola(fatto)) => ({ titolo: `${meseDi(oggi)}: ${fatto}`, breve });
  const intero = (testo: string) => ({ titolo: testo, breve: testo });
  const scadenza = affitto?.mese?.scadenza ?? oggi;
  const chi = inElenco(affitto?.inquilini ?? []);
  switch (statoDi(casa, oggi)) {
    case "nessun-affitto":
      return intero("Oggi la casa non è in affitto");
    case "da-cominciare":
      return intero(`In affitto ${dalGiorno(affitto?.dal ?? oggi)}${chi ? `: ${chi}` : ""}`);
    case "senza-canone":
      return mese("nessun canone in Connetto");
    case "da-pagare": {
      if (casa.ruolo === "inquilino") return mese(`paghi entro ${conIlNome(scadenza)}`);
      const paga = `${chi || "chi abita la casa"} ${(affitto?.inquilini.length ?? 0) > 1 ? "pagano" : "paga"} entro ${conIlNome(scadenza)}`;
      return mese(paga, maiuscola(paga));
    }
    case "non-pagato": {
      const era = `era da pagare entro ${conArticolo(scadenza)}`;
      return casa.ruolo === "inquilino" ? mese(era) : mese("non ancora pagato", `Non ancora pagato: ${era}`);
    }
    case "in-parte": {
      const mancano = `mancano ${euro(affitto?.mese?.manca ?? 0)}`;
      return mese(casa.ruolo === "inquilino" ? mancano : "pagato in parte", `Pagato in parte: ${mancano}`);
    }
    // Con un pagamento solo si dice chi e quando; con più di uno, sotto, uno per riga.
    case "pagato": {
      const pagamenti = affitto?.mese?.pagamenti ?? [];
      const unico = pagamenti.length === 1 ? pagamenti[0] : undefined;
      const quando = `Pagato${unico ? ` ${ilGiornoDelMese(unico.giorno)}` : ""}`;
      // I due stati del mese (DESIGN.md, «Le mie case»): consegnato quando non c'è più niente che aspetta.
      const consegne = pagamenti.flatMap((p) => p.consegna?.giorno ?? []).sort();
      const consegnato = consegne.length === pagamenti.length ? consegne.at(-1) : undefined;
      const breve = consegnato ? `${quando}, consegnato ${ilGiornoDelMese(consegnato)}` : undefined;
      if (casa.ruolo === "proprietario" && unico) return mese(haPagato(unico), breve);
      // Una ricevuta di carta si riconosce già dal titolo: è il foglio che chi ha pagato ha in mano (sessione 5e).
      const diCarta = unico?.carta && unico.ricevutaId ? ` · ricevuta ${numeroDellaRicevuta(unico)}` : "";
      return { titolo: `${meseDi(oggi)} è pagato${diCarta}`, breve: breve ?? quando };
    }
  }
}

// --- I pagamenti in parole (sessione 5d; testi decisi dall'utente il 22/12/2026, PRODUCT.md §12).
const nudo = (giorno: string) => `${numero(giorno)} ${nomeDelMese.format(aMezzogiorno(giorno))}`;
const ilGiornoDelMese = (giorno: string) => articolato("il", nudo(giorno));
const conIlMese = (giorno: string) => `${conIlNome(giorno)} ${nomeDelMese.format(aMezzogiorno(giorno))}`;
const haPagato = (p: PagamentoDelMese, quanto = "") => `${p.chi} ha pagato ${quanto}${ilGiornoDelMese(p.giorno)}, in agenzia`;
const laRicevuta = (p: PagamentoDelMese) => (p.ricevutaId ? { href: `/ricevute/${p.ricevutaId}`, nome: numeroDellaRicevuta(p) } : null);

// Per chi abita la casa: come, dove, quando e il numero, se non è già nel titolo (parole scelte dall'utente il 24/12/2026).
// Chi ha pagato si dice solo a chi non è stato. «parte»: di un acconto, quanto («500,00 €», «300,00 € di aprile»).
function pagatoCosi(p: PagamentoDelMese, { parte = "", nelTitolo = false, inAnticipo = false } = {}): string {
  const numero = nelTitolo && p.carta ? "" : `Ricevuta ${numeroDellaRicevuta(p)}.`;
  const ricevuta = p.ricevutaId
    ? [numero, p.carta && ORIGINALE_DI_CARTA].filter(Boolean).join(" ")
    : "La ricevuta comprende un mese prima del tuo arrivo: ce l'ha chi ha pagato.";
  const chi = p.lui ? (parte ? `${parte} pagati` : "Pagato") : parte ? `${p.chi} ha pagato ${parte}` : `Ha pagato ${p.chi}`;
  return `${chi}${inAnticipo ? " in anticipo," : ""} in contanti, in agenzia, ${conIlMese(p.giorno)}. ${ricevuta}`;
}

function pagamentiDi(casa: CasaDelCliente, stato: Stato): PagamentoInPagina[] {
  const pagamenti = casa.affitto?.mese?.pagamenti ?? [];
  const intero = stato === "pagato" && pagamenti.length === 1;
  return pagamenti.map((p) => ({
    testo:
      casa.ruolo === "inquilino"
        ? pagatoCosi(p, intero ? { nelTitolo: true } : { parte: euro(p.importo) })
        : intero
          ? null
          : `${haPagato(p, `${euro(p.importo)} `)}.`,
    ricevuta: laRicevuta(p),
  }));
}

// Che cosa resta di ogni incasso del mese a chi possiede, in ordine, e il conto da leggere sotto: lo fa src/lavoro/compenso.ts.
// «resta» manca se l'incasso va tutto al compenso. Senza la regola, in un incarico firmato prima che la chiedesse, si legge
// «meno il compenso di ƎE» senza una cifra (scelta K).
// «consegne»: quelle già fatte di questo mese; il compenso già preso conta come al banco (mesiInJson in consegna.server.ts):
// la cifra più alta fra calcolata e trattenuta.
type Resto = { resta: string | null; conto: string | null };
const NON_SI_TRATTIENE = "Il compenso di ƎE non si trattiene dal canone.";
const GIA_TRATTENUTO = "Il compenso di ƎE per questo mese è già stato trattenuto.";
const SENZA_COMPENSO = "Senza il compenso di ƎE.";
function cheCosaResta({ trattenuto, regola }: NonNullable<CasaDelCliente["consegna"]>, mese: MeseDellaCasa, incassi: readonly number[], consegne: readonly ConsegnaDelMese[] = []): Resto[] {
  if (!trattenuto) return incassi.map((i) => ({ resta: euro(i), conto: NON_SI_TRATTIENE }));
  if (!regola) return incassi.map((i) => ({ resta: `${euro(i)}, meno il compenso di ƎE,`, conto: null }));
  const consegnato = consegne.reduce((s, c) => ({ incassato: s.incassato + c.incassato, preso: s.preso + Math.max(c.calcolato, c.compenso) }), { incassato: 0, preso: 0 });
  // Per il conto vale la cifra più alta; per le parole solo ciò che è stato trattenuto davvero: un compenso tolto non è «già stato
  // trattenuto». Una cifra fissa si prende una volta sola, dal primo incasso, e se non basta il resto dal seguente (scelta J).
  let preso = consegne.reduce((s, c) => s + c.compenso, 0);
  return ilConto(regola, mese, incassi, consegnato).map(({ incassato, compenso, netto }) => {
    const gia = preso > 0;
    preso += compenso;
    if (netto === 0) return { resta: null, conto: null };
    if (compenso === 0) return { resta: euro(netto), conto: gia ? GIA_TRATTENUTO : SENZA_COMPENSO };
    return { resta: euro(netto), conto: `${euro(incassato)} meno il ${gia && regola.come === "fisso" ? "resto del " : ""}compenso di ƎE, ${euro(compenso)}.` };
  });
}

// Quanto riceve chi possiede e chi si muove, in una frase sola con il conto sotto (testi scelti dall'utente il 24/12/2026;
// DESIGN.md, «Schermate del proprietario»). Con ƎE si ritirano in agenzia, anche se al banco non l'hanno segnato (scelta
// dell'utente, 23/12/2026; per un'altra agenzia il testo è un altro, PRODUCT.md §12). «tu»: chi guarda è la persona a cui
// vanno i soldi; chi rappresenta una società li ritira per lei. A chi abita la casa il guardiano non dà la consegna.
// Il conto manca quando la cifra della frase non è quella che riceve: senza la regola, o se va tutta al compenso.
// «chi» e «ricevuta»: dopo la consegna, chi ha ritirato e la ricevuta, se c'è.
export type Soldi = { frase: string; conto: string | null; chi?: string; ricevuta?: Collegamento };
function aChiVanno(casa: CasaDelCliente) {
  if (!casa.consegna || !casa.aChi) return null;
  const { lui, nome } = casa.aChi;
  const tu = lui && casa.perLa === null;
  return {
    consegna: casa.consegna,
    lui,
    nome,
    perLa: lui && !tu ? ` per ${nome}` : "",
    manda: (resta: string) => `ƎE ${tu ? "ti " : ""}manda ${resta} con bonifico${tu ? "" : ` a ${nome}`}`,
  };
}
const TUTTO_AL_COMPENSO = "vanno tutti al compenso di ƎE: da consegnare non resta niente.";

// Il conto di un mese consegnato, com'è stato salvato, con la correzione e il suo perché: anche nella sua ricevuta
// (ricevute.ts). «giaPreso»: il compenso di quel mese era già in un'altra consegna.
const laCorrezione = (c: ContoDellaConsegna) => (c.motivo ? maiuscola(calcoloEPerche(c.calcolato, c.motivo)) : null);
export function contoDellaConsegna(c: ContoDellaConsegna, giaPreso: boolean): string {
  const corretto = laCorrezione(c);
  let conto = `${euro(c.incassato)} meno il compenso di ƎE, ${euro(c.compenso)}.`;
  if (!c.trattenuto) conto = NON_SI_TRATTIENE;
  else if (c.compenso === 0) conto = giaPreso && !corretto ? GIA_TRATTENUTO : SENZA_COMPENSO;
  return corretto ? `${conto} ${corretto}` : conto;
}
// Una consegna fatta, per un mese (sessione 6d; DESIGN.md, «Testi e forme dell'agente nella sessione 6d»): il giorno, quanto,
// il conto salvato, chi ha ritirato e con quale delega, e la ricevuta. «prese»: le altre consegne di quel mese.
function consegnata(c: ConsegnaDelMese, prese: readonly ConsegnaDelMese[]): Soldi {
  const netto = c.incassato - c.compenso;
  const giorno = ilGiornoDelMese(c.giorno);
  const ricevuta = c.ricevuta ? { ricevuta: { href: `/ricevute/${c.ricevuta.id}`, nome: numeroDellaRicevuta({ ...c.ricevuta, carta: null, blocchetto: null }) } } : {};
  if (netto === 0) return { frase: `${euro(c.incassato)} sono andati tutti al compenso di ƎE, ${giorno}.`, conto: laCorrezione(c), ...ricevuta };
  return { frase: `Consegnato in agenzia ${giorno}: ${euro(netto)}.`, conto: contoDellaConsegna(c, prese.some((p) => p.compenso > 0)), chi: chiHaRitirato(c), ...ricevuta };
}
function chiHaRitirato({ giorno, chi, tu, societa, delegato, delegaDel }: ConsegnaDelMese): string {
  if (delegato && delegaDel) {
    const anno = delegaDel.slice(0, 4);
    const del = `${articolato("del", nudo(delegaDel))}${anno === giorno.slice(0, 4) ? "" : ` ${anno}`}`;
    return `Ha ritirato ${delegato}, per ${tu ? "tua delega" : `delega di ${chi}`} ${del}.`;
  }
  return tu ? "L'hai ritirato tu." : conIlPunto(`Ha ritirato ${chi}${societa ? ` per ${societa}` : ""}`);
}

// Dopo il pagamento: il canone è pagato, e dove sono i soldi è un'altra cosa (PRODUCT.md §10.3). Una voce per incasso: ciò
// che aspetta ha la sua riga («aspetta»: c'è qualcosa da dare a chi possiede). Gli incassi consegnati insieme ne hanno una
// sola, sull'ultimo: gli altri sono vuoti. «Ricevuto» arriva con la sessione 6e.
function soldiPerIncasso(casa: CasaDelCliente, mese: MeseDellaCasa): ({ soldi: Soldi; aspetta: boolean } | null)[] {
  const { pagamenti } = mese;
  const consegne = [...new Map(pagamenti.flatMap((p) => (p.consegna ? [[p.consegna.id, p.consegna] as const] : []))).values()];
  const aspettano = pagamenti.filter((p) => p.consegna === null);
  const chi = aChiVanno(casa);
  const resti = chi ? cheCosaResta(chi.consegna, mese, aspettano.map((p) => p.importo), consegne) : [];
  return pagamenti.map((p, n) => {
    const { consegna } = p;
    if (consegna) {
      const ancora = pagamenti.slice(n + 1).some((altro) => altro.consegna?.id === consegna.id);
      return ancora ? null : { soldi: consegnata(consegna, consegne.filter((c) => c.id !== consegna.id)), aspetta: false };
    }
    if (!chi) return null;
    const { resta, conto } = resti[aspettano.indexOf(p)] ?? { resta: null, conto: null };
    if (resta === null) return { soldi: { frase: `${euro(p.importo)} ${TUTTO_AL_COMPENSO}`, conto }, aspetta: false };
    if (chi.consegna.preferita === "bonifico") {
      const entro = ilGiornoDelMese(giorniDopo(p.giorno, chi.consegna.termine));
      return { soldi: { frase: `${chi.manda(resta)} entro ${entro}.`, conto }, aspetta: true };
    }
    const loAspettano = chi.lui ? `${chi.perLa} ti aspettano` : ` aspettano ${chi.nome}`;
    return { soldi: { frase: `${resta}${loAspettano} in agenzia ${articolato("dal", nudo(p.giorno))}.`, conto }, aspetta: true };
  });
}
// Prima gli altri mesi che aspettano ancora, poi il mese di oggi; se ci sono tutti e due, ogni riga dice il suo. Che cosa può
// fare chi li riceve si dice una volta, sull'ultima riga che aspetta.
function soldiDi(casa: CasaDelCliente, oggi: string): Soldi[] {
  const mese = casa.affitto?.mese;
  const daPrima = casa.daPrima.length > 0;
  const righe = [...casa.daPrima, ...(mese ? [mese] : [])].flatMap((m) =>
    soldiPerIncasso(casa, m).flatMap((voce, n) => {
      // Degli altri mesi, ciò che è già consegnato sta in «Ricevute».
      if (!voce || (m !== mese && m.pagamenti[n]?.consegna)) return [];
      return [{ ...voce, soldi: { ...voce.soldi, frase: daPrima ? `${meseConLAnno(m.mese, oggi)}: ${voce.soldi.frase.replace(/^C/, "c")}` : voce.soldi.frase } }];
    }),
  );
  const ultima = casa.aChi?.lui ? righe.findLastIndex((r) => r.aspetta) : -1;
  const chePuoFare = casa.consegna?.preferita === "bonifico" ? "Non devi fare nulla." : "Passa quando vuoi, negli orari di apertura.";
  return righe.map(({ soldi }, n) => (n === ultima ? { ...soldi, frase: `${soldi.frase} ${chePuoFare}` } : soldi));
}
const meseConLAnno = (mese: string, oggi: string) => (mese.slice(0, 4) === oggi.slice(0, 4) ? meseDi(mese) : meseEAnno(mese));
// I mesi di cui c'è qualcosa da dare a chi possiede, anche quelli in anticipo.
function mesiCheAspettano(casa: CasaDelCliente): MeseDellaCasa[] {
  const { mese = null, inAnticipo = [] } = casa.affitto ?? {};
  return [...casa.daPrima, ...(mese ? [mese] : []), ...inAnticipo].filter((m) => soldiPerIncasso(casa, m).some((voce) => voce?.aspetta));
}
// In «Le mie case», dopo il fatto del mese: «I soldi di gennaio e febbraio ti aspettano in agenzia.»; con più di due mesi,
// quanti sono. Se aspetta solo il mese di oggi basta il suo fatto. Due affitti nello stesso mese lo nominano una volta.
function cheAspettanoInBreve(casa: CasaDelCliente, oggi: string): string {
  const aspettano = mesiCheAspettano(casa);
  if (aspettano.every((m) => m === casa.affitto?.mese)) return "";
  const mesi = [...new Set(aspettano.map((m) => m.mese).sort())].map((m) => meseConLAnno(m, oggi).toLowerCase());
  const inAgenzia = casa.aChi?.lui ? "ti aspettano in agenzia" : `aspettano ${casa.aChi?.nome ?? ""} in agenzia`;
  return ` I soldi di ${mesi.length > 2 ? `${String(mesi.length)} mesi` : inElenco(mesi)} ${casa.consegna?.preferita === "bonifico" ? "arrivano con bonifico" : inAgenzia}.`;
}
const giorniDopo = (giorno: string, giorni: number) => new Date(aMezzogiorno(giorno).getTime() + giorni * 86_400_000).toISOString().slice(0, 10);

// I mesi dopo quello di oggi già arrivati, tutti o in parte. La ricevuta si apre da qui solo se non è già sopra; lo stesso
// vale per quella della consegna; chi l'ha ritirata si dice qui se sopra non c'è (tutto andato al compenso).
function inAnticipoDi(casa: CasaDelCliente): CasaInPagina["inAnticipo"] {
  const mese = casa.affitto?.mese;
  const sopra = new Set(mese?.pagamenti.map((p) => p.ricevutaId));
  const consegneSopra = new Set(mese?.pagamenti.map((p) => p.consegna?.id));
  const soldiSopra = mese ? soldiPerIncasso(casa, mese) : [];
  const chiSopra = new Set(mese?.pagamenti.filter((_, n) => soldiSopra[n]?.soldi.chi).map((p) => p.consegna?.id));
  return (casa.affitto?.inAnticipo ?? []).flatMap((m) => {
    const intero = m.manca === 0 && m.pagamenti.length === 1;
    const soldi = soldiPerIncasso(casa, m).map((voce) => voce?.soldi);
    return m.pagamenti.map((p, n) => {
      const stessa = p.ricevutaId !== null && sopra.has(p.ricevutaId);
      const nome = nomeDelMese.format(aMezzogiorno(m.mese));
      let testo: string;
      let consegna: Collegamento | undefined;
      if (casa.ruolo === "inquilino") {
        const giaPagato = `${maiuscola(nome)} è già pagato, in anticipo`;
        const parte = `${euro(p.importo)} di ${nome}`;
        if (stessa) testo = `${intero ? giaPagato : `${parte}, in anticipo`}, con la stessa ricevuta.`;
        else testo = intero ? `${giaPagato}. ${pagatoCosi(p)}` : pagatoCosi(p, { parte, inAnticipo: true });
      } else {
        const quando = stessa ? ", in anticipo, con la stessa ricevuta" : ` ${ilGiornoDelMese(p.giorno)}, in anticipo`;
        const suoi = soldi[n];
        if (suoi && !consegneSopra.has(p.consegna?.id)) consegna = suoi.ricevuta;
        const chi = chiSopra.has(p.consegna?.id) ? null : suoi?.chi;
        if (suoi) consegneSopra.add(p.consegna?.id);
        if (chi) chiSopra.add(p.consegna?.id);
        testo = [`${maiuscola(nome)}: ${p.chi} ha già pagato${intero ? "" : ` ${euro(p.importo)}`}${quando}.`, suoi?.frase, suoi?.conto, chi].filter(Boolean).join(" ");
      }
      return { testo, ricevuta: stessa ? null : laRicevuta(p), ...(consegna && { consegna }) };
    });
  });
}

function prossimoDi(casa: CasaDelCliente): string | null {
  const prossimo = casa.affitto?.prossimo;
  if (!prossimo) return null;
  return `${meseDi(prossimo.mese)}: ${prossimo.inParte ? "mancano " : ""}${euro(prossimo.manca)}, entro ${conArticolo(prossimo.scadenza)}`;
}

// La piccola scritta sopra il titolo: quando un canone del mese ancora non c'entra, niente.
function occhielloDi(casa: CasaDelCliente, stato: Stato, oggi: string): string | null {
  if (stato === "nessun-affitto" || stato === "da-cominciare") return null;
  const primaDellaScadenza = stato === "da-pagare" || (stato === "in-parte" && oggi <= (casa.affitto?.mese?.scadenza ?? ""));
  return casa.ruolo === "inquilino" && primaDellaScadenza ? "Prossimo pagamento" : meseEAnno(oggi);
}

function calmaDi(casa: CasaDelCliente, stato: Stato, oggi: string): string | null {
  if (stato === "senza-canone") return "Se te ne aspetti uno, chiama ƎE.";
  const mese = casa.affitto?.mese;
  const scadenza = mese?.scadenza ?? "";
  const scaduto = oggi > scadenza;
  if (casa.ruolo === "inquilino") {
    if (stato !== "in-parte") return null;
    return scaduto ? `Erano da pagare entro ${conArticolo(scadenza)}.` : `Da pagare entro ${conIlNome(scadenza)}.`;
  }
  // Pagato: che cosa succede adesso lo dicono i soldi, e può esserci qualcosa da fare (ritirarli).
  if (stato === "pagato") return null;
  const arrivati =
    mese && stato === "in-parte" ? `Sono arrivati ${euro(mese.canone + mese.oneri - mese.manca)}, mancano ${euro(mese.manca)}: ` : "";
  // Con una parte già arrivata c'è forse qualcosa da ritirare: chi si muove lo dicono i soldi, come nel mese pagato.
  // Lo stesso con i soldi di un altro mese che aspettano ancora, anche di quello che viene.
  const loDiconoISoldi = (stato === "in-parte" && soldiDi(casa, oggi).length > 0) || mesiCheAspettano(casa).length > 0;
  if (arrivati && !scaduto) return `${arrivati}da pagare entro ${conArticolo(scadenza)}.${loDiconoISoldi ? "" : ` ${NIENTE_DA_FARE}`}`;
  if (!arrivati && stato !== "non-pagato") return loDiconoISoldi ? null : NIENTE_DA_FARE;
  const entro = `${arrivati ? `${arrivati}erano` : "Era"} da pagare entro ${conArticolo(scadenza)}.`;
  const persone = (casa.affitto?.inquilini.length ?? 0) > 1 ? ["agli inquilini", "gli inquilini"] : ["all'inquilino", "l'inquilino"];
  return `${entro} Connetto non manda solleciti ${persone[0] ?? ""}: se serve, è ƎE a sentire ${persone[1] ?? ""}.${loDiconoISoldi ? "" : " Non devi fare nulla."}`;
}

// «Dove pagare» per l'inquilino (scelta D): dall'incarico firmato. I dati del conto non sono in Connetto fino al pezzo 7.
const RICEVUTA_IN_AGENZIA = "In agenzia ti danno subito la ricevuta firmata, e la trovi anche qui.";
function doveDi(casa: CasaDelCliente, stato: Stato, agenzia: LeCaseDelCliente["agenzia"]): CasaInPagina["dove"] {
  // Un mese pagato non ha più niente da pagare da nessuna parte.
  if (casa.ruolo !== "inquilino" || !casa.dove || stato === "pagato") return null;
  if (casa.dove === "agenzia") {
    return { testo: `In agenzia, ${agenzia.indirizzo ? `${agenzia.indirizzo}, ` : ""}solo contanti`, orari: agenzia.orari, inAgenzia: true, ricevuta: RICEVUTA_IN_AGENZIA };
  }
  const diChi = casa.dove === "bonifico-ee" ? "ƎE" : casa.aChi?.nome;
  const conto = diChi ? `di ${diChi}` : "della proprietà";
  return {
    testo: `Con bonifico sul conto ${conto}: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.`,
    orari: null,
    inAgenzia: false,
    ricevuta: null,
  };
}

const giaPagatoDi = (inAgenzia: boolean) =>
  inAgenzia
    ? "Se hai pagato in agenzia e qui non risulta, chiama ƎE: controllano la ricevuta con te."
    : "Se hai fatto il bonifico e qui non risulta, chiama ƎE: controllano con te.";

// La consegna prima del pagamento: quanto riceverà chi possiede, spese comprese, e chi si muove (testi del 24/12/2026). Con il
// bonifico al proprietario non c'è consegna.
const inGiorni = (n: number) => `${String(n)} ${n === 1 ? "giorno" : "giorni"}`;
function consegnaDi(casa: CasaDelCliente): Soldi | null {
  const chi = aChiVanno(casa);
  const mese = casa.affitto?.mese;
  if (!chi || !mese) return null;
  const inquilini = casa.affitto?.inquilini ?? [];
  const quando = `Quando ${inElenco(inquilini) || "chi abita la casa"} ${inquilini.length > 1 ? "hanno" : "ha"} pagato, `;
  const totale = mese.canone + mese.oneri;
  const { resta = null, conto = null } = cheCosaResta(chi.consegna, mese, [totale])[0] ?? {};
  if (resta === null) return { frase: `${quando}${euro(totale)} ${TUTTO_AL_COMPENSO}`, conto };
  if (chi.consegna.preferita === "bonifico") return { frase: `${quando}${chi.manda(resta)}, entro ${inGiorni(chi.consegna.termine)}.`, conto };
  const inAgenzia = chi.lui ? `${conIlPunto(`ritiri ${resta} in agenzia${chi.perLa}`)} Ti avvisiamo noi.` : `${chi.nome} ritira ${resta} in agenzia.`;
  return { frase: `${quando}${inAgenzia}`, conto };
}

// «Chi fa cosa in questa casa» (scelta G): solo nomi, senza il genere di nessuno. Il termine e il compenso solo a chi
// possiede: all'inquilino il guardiano non li dà.
function chiFaCosa(casa: CasaDelCliente): CasaInPagina["chiFaCosa"] {
  const { proprietari, affitto, aChi, consegna } = casa;
  const diretto = casa.dove !== null && !passaDaEE({ dovePaga: casa.dove });
  // Chi ritira in agenzia passa quando vuole: il termine, accanto, faceva pensare che dopo i soldi non ci fossero più.
  const giorni = consegna?.preferita === "bonifico" ? `, entro ${inGiorni(consegna.termine)} dall'incasso` : "";
  const compenso = consegna?.trattenuto ? `Si trattiene dal canone${consegna.regola ? `: ${regolaInParole(consegna.regola)}` : ""}` : "Non si trattiene dal canone";
  return [
    { nome: "Proprietà", righe: proprietari },
    { nome: "In affitto", righe: affitto?.inquilini ?? [] },
    ...(aChi && diretto ? [{ nome: "Il bonifico va a", righe: [aChi.nome] }] : []),
    ...(aChi && !diretto
      ? [
          // Il soggetto è ƎE: con «Il canone si consegna a» Chiara simulata credeva di dover pagare Marta (sessione 4e).
          { nome: "ƎE consegna il canone a", righe: [`${aChi.nome}${giorni}`] },
          { nome: "Chi conferma a ƎE di averlo ricevuto", righe: [aChi.nome] },
        ]
      : []),
    ...(consegna ? [{ nome: "Compenso di ƎE", righe: [compenso] }] : []),
  ].filter((f) => f.righe.length > 0);
}

const importiDi = (mese: MeseDellaCasa, conArrivati: boolean) => [
  `canone ${euro(mese.canone)}`,
  ...(mese.oneri > 0 ? [`spese ${euro(mese.oneri)}`] : []),
  ...(conArrivati ? [`già arrivati ${euro(mese.canone + mese.oneri - mese.manca)}`, `mancano ${euro(mese.manca)}`] : []),
];

export function casaInPagina(casa: CasaDelCliente, agenzia: LeCaseDelCliente["agenzia"], oggi: string): CasaInPagina {
  const stato = statoDi(casa, oggi);
  const mese = casa.affitto?.mese ?? null;
  const totale = mese ? euro(mese.canone + mese.oneri) : "";
  const inquilino = casa.ruolo === "inquilino";
  const dove = doveDi(casa, stato, agenzia);
  const pagato = stato === "pagato";
  const arrivato = mese !== null && mese.pagamenti.length > 0;
  return {
    id: casa.casaId,
    indirizzo: indirizzoBreve(casa.indirizzo),
    ruolo: casa.ruolo,
    perLa: casa.perLa?.ragioneSociale ?? null,
    occhiello: occhielloDi(casa, stato, oggi),
    titolo: fattoDi(casa, oggi).titolo,
    calma: calmaDi(casa, stato, oggi),
    // Con un acconto la cifra che conta è quella che manca, e la dice il titolo.
    totale: mese && inquilino && stato !== "in-parte" ? totale : null,
    // Chi ha già pagato tutto le voci le ha nella ricevuta.
    importi: mese && !(pagato && inquilino) ? importiDi(mese, inquilino && arrivato) : [],
    corretto: mese?.corretto
      ? fraseDellaCorrezione(mese.corretto.il, mese.corretto.prima, mese)
      : mese?.aggiunto
        ? `Da prima di Connetto: l'ha aggiunto ƎE ${ilGiornoDelMese(mese.aggiunto)}.`
        : null,
    nota: mese && inquilino && !pagato && (casa.affitto?.inquilini.length ?? 0) > 1 ? "È l'importo per tutta la casa, non a testa." : null,
    giaPagato: inquilino && mese && (stato === "non-pagato" || stato === "in-parte") && oggi > mese.scadenza ? giaPagatoDi(dove?.inAgenzia ?? true) : null,
    dove,
    consegna: arrivato ? null : consegnaDi(casa),
    pagamenti: pagamentiDi(casa, stato),
    soldi: soldiDi(casa, oggi),
    inAnticipo: inAnticipoDi(casa),
    prossimo: inquilino && pagato ? prossimoDi(casa) : null,
    chiFaCosa: chiFaCosa(casa),
  };
}

// --- «Le mie case»: divise per ruolo, e quelle di una società sotto il suo nome (scelta P). La stessa casa vista in due
// modi (chi la possiede e la abita, o la possiede anche per una società) ha due indirizzi: il secondo dice come.
const comeDi = (casa: CasaDelCliente) => (casa.perLa ? `${casa.ruolo}-${casa.perLa.id}` : casa.ruolo);
export const casaDaAprire = (case_: readonly CasaDelCliente[], id: string, come: string | null) => {
  const queste = case_.filter((c) => c.casaId === id);
  return queste.find((c) => comeDi(c) === come) ?? queste[0] ?? null;
};
function indirizzoDellaPagina(case_: readonly CasaDelCliente[], casa: CasaDelCliente) {
  const qui = `/casa/${casa.casaId}`;
  return casaDaAprire(case_, casa.casaId, null) === casa ? qui : `${qui}?come=${comeDi(casa)}`;
}

export function leCaseInPagina(viste: LeCaseDelCliente, oggi: string): LeCaseInPagina {
  const gruppo = (chiave: string, titolo: string, quali: CasaDelCliente[]): GruppoDiCase[] =>
    quali.length === 0
      ? []
      : [
          {
            chiave,
            titolo,
            case: quali.map((c) => ({
              id: c.casaId,
              href: indirizzoDellaPagina(viste.case, c),
              indirizzo: indirizzoBreve(c.indirizzo),
              stato: conChiAspetta(fattoDi(c, oggi).breve, cheAspettanoInBreve(c, oggi)),
            })),
          },
        ];
  const conChiAspetta = (fatto: string, aspettano: string) => (aspettano ? `${conIlPunto(fatto)}${aspettano}` : fatto);
  const sue = viste.case.filter((c) => c.perLa === null);
  const piuDiUna = viste.case.length > 1;
  return {
    // Due appartamenti nello stesso palazzo, dallo stesso giorno, danno la stessa riga: si legge una volta.
    righe: [
      ...new Set(viste.nonAncora.map((c) =>
        conIlPunto(`${c.via} ${c.civico} la vedrai ${dalGiorno(c.dal)}, il primo giorno ${c.perLa ? `dell'affitto di ${c.perLa}` : "del tuo affitto"}`),
      )),
      ...viste.nonPiu.map(
        (s) => `Fino ${alGiorno(s.al)} rappresentavi ${s.ragioneSociale}: da allora le sue case non le vedi più. Se non è giusto, chiama ƎE.`,
      ),
    ],
    gruppi: piuDiUna
      ? [
          ...gruppo("abiti", "Dove abiti", sue.filter((c) => c.ruolo === "inquilino")),
          ...gruppo("tue", "Le tue case", sue.filter((c) => c.ruolo === "proprietario")),
          ...viste.societa.flatMap((s) => gruppo(s.id, `Per ${s.ragioneSociale} · la rappresenti tu`, viste.case.filter((c) => c.perLa?.id === s.id))),
        ]
      : [],
    calma: piuDiUna && viste.case.every((c) => c.ruolo === "proprietario" && mesiCheAspettano(c).length === 0 && !["senza-canone", "pagato", "in-parte"].includes(statoDi(c, oggi))) ? NIENTE_DA_FARE : null,
    abitate: viste.diPrima.map((c) => ({ indirizzo: indirizzoBreve(c.indirizzo), testo: affittoFinito(c) })),
    societa: viste.societa.map((s) => ({
      ...s,
      rappresentanti: s.rappresentanti.map((r) => ({
        nome: r.nome,
        quando: `${dalGiorno(r.dal)}${r.al ? ` ${alGiorno(r.al)}` : ""}`,
        documento: `controllata su ${r.documento} ${delGiorno(r.documentoDel)}`,
      })),
    })),
    telefono: viste.agenzia.telefono,
  };
}
