import type { CasaDelCliente, ConsegnaDelMese, ContoDellaConsegna, LeCaseDelCliente, MeseDellaCasa, PagamentoDelMese, SocietaDelCliente } from "../guardiano/case-del-cliente.server.ts";
import { affittoFinito, alGiorno, articolato, dalGiorno, delGiorno, ilGiorno } from "../guardiano/parole.ts";
import { nelGiorno } from "../lavoro/arrivo.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { daA, diFila, fraseDellaCorrezione } from "../lavoro/correzione.ts";
import { ilConto, regolaInParole } from "../lavoro/compenso.ts";
import { euro } from "../lavoro/importi.ts";
import { numeroDellaRicevuta, SOGLIA_DEI_CONTANTI } from "../lavoro/incasso.ts";
import { causaleDi } from "../lavoro/conto.ts";
import { aGruppi } from "../lavoro/iban.ts";
import { inElenco, passaDaEE, type DovePaga } from "../lavoro/incarico.ts";
import { arriviInParole, chiLoConferma, confermaLui, confermatiDiPrima, iRicevuti, mesiDiPrima, mesiDiPrimaInBreve, registratiDi, tramiteEE, type RicevutoInPagina } from "./arrivo.ts";
import { comeDi, contabiliInPagina, daConfermareLui, delMeseDi, laSuaDelMese, seLHaiFatto, sueInAttesa, type LeContabiliInPagina } from "./contabile.ts";
import { aMezzogiorno, conArticolo, conIlMese, conIlNome, conIlPunto, ilGiornoDelMese, maiuscola, meseConLAnno, meseDi, meseEAnno, nomeDelMese, nudo } from "./giorni.ts";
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
  // «ricevuta»: che cosa si riceve pagando in agenzia. «conto»: i dati del bonifico, solo per chi paga lì (sessione 7d); «copia» è
  // ciò che finisce negli appunti, l'IBAN senza spazi.
  dove: { titolo: string; testo: string | null; conto: ContoInPagina | null; orari: string | null; inAgenzia: boolean; ricevuta: string | null } | null;
  // Quanto riceve chi possiede e chi si muove, con il conto sotto: prima del pagamento «consegna», dopo «soldi».
  consegna: Soldi | null;
  // Come riceve i soldi, solo per chi li riceve: la può cambiare (sessione 6e). «ibanManca»: ƎE non ha ancora il suo conto.
  preferenza: "agenzia" | "bonifico" | null;
  ibanManca: boolean;
  // Dopo un pagamento (sessione 5d): ogni pagamento con la sua ricevuta (il testo manca se lo dice già il titolo), dove sono
  // i soldi per chi possiede, i mesi pagati in anticipo e, per chi paga, il prossimo.
  pagamenti: PagamentoInPagina[];
  soldi: Soldi[];
  inAnticipo: (PagamentoInPagina & { testo: string; consegna?: Collegamento })[];
  prossimo: string | null;
  chiFaCosa: { nome: string; righe: string[] }[];
  // Dove il canone va a chi possiede (sessione 7e). «ricevuti»: «Ricevuto» e «È arrivato di meno», uno per affitto, per chi può
  // premerli; «registrati»: ciò che ha già confermato, con il numero del suo modulo. «confermati»: chi ha confermato questo mese,
  // quando e quanto, e a chi chiedere una ricevuta; «confermatiDiPrima», lo stesso per i mesi già finiti. «mesiDiPrima»: quelli ancora aperti che confermerà un altro.
  ricevuti: RicevutoInPagina[];
  registrati: { id: string; testo: string }[];
  confermati: { id: string; testo: string }[];
  ricevutaFirmata: string | null;
  confermatiDiPrima: { id: string; testo: string }[];
  mesiDiPrima: string[];
  // La contabile di chi abita (sessione 7h), per chi l'ha mandata, chi ne può mandare una e gli altri che leggono quel mese. A chi la deve
  // confermare la dice «ricevuti».
  contabili: LeContabiliInPagina;
};
export type ContoInPagina = { voci: { nome: string; mostra: string; copia: string }[]; cambiato: string | null };
type Collegamento = { href: string; nome: string };
export type PagamentoInPagina = { testo: string | null; ricevuta: Collegamento | null };
export type GruppoDiCase = { chiave: string; titolo: string; case: { id: string; href: string; indirizzo: string; stato: string }[] };
export type SocietaInPagina = Omit<SocietaDelCliente, "rappresentanti"> & { rappresentanti: { nome: string; quando: string; documento: string }[] };
// Una cosa da fare in «Le mie case» (sessione 7e; DESIGN.md, «Schermate del proprietario»): in quale casa, per chi, e dove si fa.
// Prima il mese più vecchio.
export type DaFare = { href: string; casa: string; ruolo: string; mese: string; titolo: string; testo: string };
export type LeCaseInPagina = {
  daFare: DaFare[];
  // Chi non vede ancora la casa, o non la vede più (proposta 2 del 21/12/2026).
  righe: string[];
  gruppi: GruppoDiCase[];
  calma: string | null;
  abitate: { indirizzo: string; testo: string; aperti: string | null }[];
  societa: SocietaInPagina[];
  // Il telefono di ƎE, quando c'è: «chiama ƎE» lo dice.
  telefono: string | null;
};

const NIENTE_DA_FARE = "Per ora non devi fare nulla.";

// Quanto è già arrivato di un mese, a ƎE e a chi possiede; e quanto è arrivato solo a chi possiede.
const arrivati = (m: MeseDellaCasa) => m.canone + m.oneri - m.manca;
const arrivatiAChiPossiede = (m: MeseDellaCasa) => arrivati(m) - m.pagamenti.reduce((somma, p) => somma + p.importo, 0);

// «in-parte»: è arrivato qualcosa e manca il resto, prima o dopo la scadenza.
type Stato = "nessun-affitto" | "da-cominciare" | "senza-canone" | "da-pagare" | "non-pagato" | "in-parte" | "pagato";
function statoDi(casa: CasaDelCliente, oggi: string): Stato {
  if (!casa.affitto) return "nessun-affitto";
  if (!casa.affitto.cominciato) return "da-cominciare";
  if (!casa.affitto.mese) return "senza-canone";
  const { mese } = casa.affitto;
  if (mese.manca === 0) return "pagato";
  if (arrivati(mese) > 0) return "in-parte";
  return oggi <= mese.scadenza ? "da-pagare" : "non-pagato";
}

// Il fatto del mese, per il titolo della casa («Febbraio: …») e per la riga in «Le mie case» (senza il mese).
function fattoDi(casa: CasaDelCliente, oggi: string): { titolo: string; breve: string } {
  const { affitto } = casa;
  const mese = (fatto: string, breve = maiuscola(fatto)) => ({ titolo: `${meseDi(oggi)}: ${fatto}`, breve });
  const intero = (testo: string) => ({ titolo: testo, breve: testo });
  const scadenza = affitto?.mese?.scadenza ?? oggi;
  const chi = inElenco(affitto?.inquilini ?? []);
  const stato = statoDi(casa, oggi);
  const laContabile = stato === "pagato" ? null : daUnaContabile(casa, oggi);
  if (laContabile) return mese(laContabile.titolo, laContabile.breve);
  switch (stato) {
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
      // Dove il canone va a chi possiede nessuno qui sa se è stato pagato: si dice che cosa manca, la conferma (sessione 7e).
      if (vaAChiPossiede(casa)) return confermaLui(affitto?.mese ?? NESSUNO) ? mese("da confermare", `Da confermare: ${euro(affitto?.mese?.manca ?? 0)}`) : mese("non ancora confermato");
      const era = `era da pagare entro ${conArticolo(scadenza)}`;
      return casa.ruolo === "inquilino" ? mese(era) : mese("non ancora pagato", `Non ancora pagato: ${era}`);
    }
    case "in-parte": {
      // A chi paga la cifra che manca sta grande sotto il titolo, una volta sola (revisione del pezzo 7, disegno 10).
      return mese(casa.ruolo === "inquilino" ? "manca ancora una parte" : "pagato in parte", `Pagato in parte: mancano ${euro(affitto?.mese?.manca ?? 0)}`);
    }
    // Con un pagamento solo si dice chi e quando; con più di uno, sotto, uno per riga. Se una parte è arrivata a chi possiede,
    // il pagamento in agenzia non è tutto il mese.
    case "pagato": {
      const pagamenti = affitto?.mese?.pagamenti ?? [];
      const unico = unicoPagamento(affitto?.mese);
      const quando = `Pagato${unico ? `${unico.mezzo === "bonifico" ? " con bonifico arrivato" : ""} ${ilGiornoDelMese(unico.giorno)}` : ""}`;
      // I due stati del mese (DESIGN.md, «Le mie case»): consegnato quando non c'è più niente che aspetta.
      // Un bonifico è consegnato quando chi l'ha avuto preme «Ricevuto»; finché manca è inviato.
      const consegne = pagamenti.flatMap((p) => p.consegna ?? []);
      const inviate = consegne.filter((c) => c.mezzo === "bonifico" && c.conferma === null);
      const ultimo = (inviate.length > 0 ? inviate.map((c) => c.giorno) : consegne.map((c) => c.conferma?.giorno ?? c.giorno)).sort().at(-1);
      const breve = ultimo && affitto?.mese && arrivatiAChiPossiede(affitto.mese) === 0 && consegne.length === pagamenti.length ? `${quando}, ${inviate.length > 0 ? "inviato con bonifico" : "consegnato"} ${ilGiornoDelMese(ultimo)}` : undefined;
      const arrivo = affitto?.mese?.arrivi.at(-1);
      if (pagamenti.length === 0 && arrivo) return { titolo: `${meseDi(oggi)} è pagato`, breve: `Pagato, confermato ${ilGiornoDelMese(arrivo.giorno)}` };
      const delBonifico = titoloDelBonifico(casa);
      if (delBonifico) return mese(delBonifico, breve);
      if (casa.ruolo === "proprietario" && unico) return mese(haPagato(unico), breve);
      // Una ricevuta di carta si riconosce già dal titolo: è il foglio che chi ha pagato ha in mano (sessione 5e).
      const diCarta = unico?.carta && unico.ricevutaId ? ` · ricevuta ${numeroDellaRicevuta(unico)}` : "";
      return { titolo: `${meseDi(oggi)} è pagato${diCarta}`, breve: breve ?? quando };
    }
  }
}

// «Contabile da confermare» (sessione 7h; DESIGN.md, «Organizzazione»): finché aspetta una risposta è il fatto del mese per chi l'ha mandata e
// per chi la conferma. Gli altri leggono il fatto di sempre, e più sotto che c'è.
function daUnaContabile(casa: CasaDelCliente, oggi: string): { titolo: string; breve: string } | null {
  const sua = laSuaDelMese(casa, oggi);
  if (sua) return { titolo: `contabile inviata${sua.daSolo ? ` a ${sua.a}` : ""}`, breve: `Contabile da confermare, inviata ${nelGiorno(sua.siApre.inviata, oggi)}` };
  const [prima, ...altre] = daConfermareLui(casa).filter((c) => c.aspettano.includes(`${oggi.slice(0, 7)}-01`));
  if (!prima) return null;
  return { titolo: altre.length > 0 ? `${String(altre.length + 1)} contabili da confermare` : `${prima.di} ${casa.perLa ? "" : "ti "}ha mandato la contabile`, breve: `Contabile da confermare: ${euro(casa.affitto?.mese?.manca ?? 0)}` };
}

const diChiSono = ({ contabili, cifra }: RicevutoInPagina) => {
  const [una, ...altre] = contabili;
  if (!una) return null;
  return altre.length > 0
    ? { titolo: `${String(contabili.length)} contabili da confermare`, testo: conIlPunto(`${cifra}, da ${inElenco([...new Set(contabili.map((c) => c.di))])}`) }
    : { titolo: "Contabile da confermare", testo: conIlPunto(`${cifra}, inviata ${una.inviata} da ${una.di}`) };
};

const vaAChiPossiede = (casa: CasaDelCliente) => casa.dove === "bonifico-proprietario";
const NESSUNO = { confermano: [] };

// Il pagamento, se è il solo e ha pagato tutto il mese.
const unicoPagamento = (m: MeseDellaCasa | null | undefined) => (m?.manca === 0 && m.pagamenti.length === 1 && arrivatiAChiPossiede(m) === 0 ? m.pagamenti[0] : undefined);

// Il mese pagato e consegnato tutto con bonifico (sessione 6e; DESIGN.md, «Conferma al suo posto»): il titolo dice se tocca a
// chi guarda, e dopo il «Ricevuto» che è arrivato. Se tocca a un altro resta chi ha pagato.
function titoloDelBonifico(casa: CasaDelCliente): string | null {
  const consegne = casa.affitto?.mese?.pagamenti.map((p) => p.consegna) ?? [];
  if (casa.ruolo !== "proprietario" || casa.affitto?.mese?.manca !== 0 || consegne.length === 0 || !consegne.every((c) => c?.mezzo === "bonifico")) return null;
  if (consegne.every((c) => c?.conferma)) return "la consegna è arrivata";
  return consegne.some((c) => c?.tocca) ? `ƎE ${casa.perLa ? "" : "ti "}ha mandato i soldi con bonifico` : null;
}

// --- I pagamenti in parole (sessione 5d; testi decisi dall'utente il 22/12/2026, PRODUCT.md §12).
// Di un bonifico si sa il giorno in cui è arrivato, non quello in cui è partito (sessione 7b).
const haPagato = (p: PagamentoDelMese, quanto = "") => `${p.chi} ha pagato ${quanto}${p.mezzo === "bonifico" ? `con bonifico, arrivato ${ilGiornoDelMese(p.giorno)}` : `${ilGiornoDelMese(p.giorno)}, in agenzia`}`;
const laRicevuta = (p: PagamentoDelMese) => (p.ricevutaId ? { href: `/ricevute/${p.ricevutaId}`, nome: numeroDellaRicevuta(p) } : null);

// Per chi abita la casa: come, dove, quando e il numero, se non è già nel titolo (parole scelte dall'utente il 24/12/2026).
// Chi ha pagato si dice solo a chi non è stato. «parte»: di un acconto, quanto («500,00 €», «300,00 € di aprile»).
function pagatoCosi(p: PagamentoDelMese, { parte = "", nelTitolo = false, inAnticipo = false } = {}): string {
  const numero = nelTitolo && p.carta ? "" : `Ricevuta ${numeroDellaRicevuta(p)}.`;
  const ricevuta = p.ricevutaId
    ? [numero, p.carta && ORIGINALE_DI_CARTA].filter(Boolean).join(" ")
    : "La ricevuta comprende un mese prima del tuo arrivo: ce l'ha chi ha pagato.";
  const chi = p.lui ? (parte ? `${parte} pagati` : "Pagato") : parte ? `${p.chi} ha pagato ${parte}` : `Ha pagato ${p.chi}`;
  const come = p.mezzo === "bonifico" ? "con bonifico, arrivato a ƎE" : "in contanti, in agenzia,";
  return `${chi}${inAnticipo ? " in anticipo," : ""} ${come} ${conIlMese(p.giorno)}. ${ricevuta}`;
}

function pagamentiDi(casa: CasaDelCliente): PagamentoInPagina[] {
  const pagamenti = casa.affitto?.mese?.pagamenti ?? [];
  const intero = unicoPagamento(casa.affitto?.mese) !== undefined;
  const nelTitolo = intero && titoloDelBonifico(casa) === null;
  return pagamenti.map((p) => ({
    testo:
      casa.ruolo === "inquilino"
        ? pagatoCosi(p, intero ? { nelTitolo: true } : { parte: euro(p.importo) })
        : nelTitolo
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
// «netto»: la cifra di «resta», in centesimi; vuota se senza la regola non si sa.
type Resto = { resta: string | null; netto: number | null; conto: string | null };
const NON_SI_TRATTIENE = "Il compenso di ƎE non si trattiene dal canone.";
const GIA_TRATTENUTO = "Il compenso di ƎE per questo mese è già stato trattenuto.";
const SENZA_COMPENSO = "Senza il compenso di ƎE.";
function cheCosaResta({ trattenuto, regola }: NonNullable<CasaDelCliente["consegna"]>, mese: MeseDellaCasa, incassi: readonly number[], consegne: readonly ConsegnaDelMese[] = []): Resto[] {
  if (!trattenuto) return incassi.map((i) => ({ resta: euro(i), netto: i, conto: NON_SI_TRATTIENE }));
  if (!regola) return incassi.map((i) => ({ resta: `${euro(i)}, meno il compenso di ƎE,`, netto: null, conto: null }));
  const consegnato = consegne.reduce((s, c) => ({ incassato: s.incassato + c.incassato, preso: s.preso + Math.max(c.calcolato, c.compenso) }), { incassato: 0, preso: 0 });
  // Per il conto vale la cifra più alta; per le parole solo ciò che è stato trattenuto davvero: un compenso tolto non è «già stato
  // trattenuto». Una cifra fissa si prende una volta sola, dal primo incasso, e se non basta il resto dal seguente (scelta J).
  let preso = consegne.reduce((s, c) => s + c.compenso, 0);
  return ilConto(regola, mese, incassi, consegnato).map(({ incassato, compenso, netto }) => {
    const gia = preso > 0;
    preso += compenso;
    if (netto === 0) return { resta: null, netto, conto: null };
    if (compenso === 0) return { resta: euro(netto), netto, conto: gia ? GIA_TRATTENUTO : SENZA_COMPENSO };
    return { resta: euro(netto), netto, conto: `${euro(incassato)} meno il ${gia && regola.come === "fisso" ? "resto del " : ""}compenso di ƎE, ${euro(compenso)}.` };
  });
}

// Quanto riceve chi possiede e chi si muove, in una frase sola con il conto sotto (testi scelti dall'utente il 24/12/2026;
// DESIGN.md, «Schermate del proprietario»). Con ƎE si ritirano in agenzia, anche se al banco non l'hanno segnato (scelta
// dell'utente, 23/12/2026; per un'altra agenzia il testo è un altro, PRODUCT.md §12). «tu»: chi guarda è la persona a cui
// vanno i soldi; chi rappresenta una società li ritira per lei. A chi abita la casa il guardiano non dà la consegna.
// Il conto manca quando la cifra della frase non è quella che riceve: senza la regola, o se va tutta al compenso.
// «chi» e «ricevuta»: dopo la consegna, chi ha ritirato, o a chi tocca il «Ricevuto», e la ricevuta, se c'è.
// «stato» e «bonifico»: di una consegna con bonifico (sessione 6e). «conferma»: «Ricevuto» lo può premere chi guarda.
export type Soldi = {
  frase: string;
  conto: string | null;
  stato?: { nome: "Inviata" | "Consegnata"; quando?: string };
  chi?: string;
  bonifico?: { id: string; conferma: boolean; contabile: string | null };
  ricevuta?: Collegamento;
};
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
// Tutti i mesi che la pagina mostra a chi possiede: quelli di prima, quello di oggi e quelli in anticipo.
const iMesi = ({ daPrima, affitto }: CasaDelCliente) => [...daPrima, ...(affitto?.mese ? [affitto.mese] : []), ...(affitto?.inAnticipo ?? [])];
// Da 5.000 € in su, tolto il compenso, i contanti non si possono dare: arriva con bonifico, anche a chi preferisce l'agenzia
// (PRODUCT.md §10.3). Conta tutto ciò che aspetta nella casa, come nel modulo di chi consegna (consegna.ts) e nel messaggio;
// prima del pagamento, il mese di oggi.
function arrivaConBonifico(casa: CasaDelCliente): { conBonifico: boolean; perche: string } {
  const { consegna, affitto } = casa;
  if (!consegna) return { conBonifico: false, perche: "" };
  if (consegna.preferita === "bonifico") return { conBonifico: true, perche: "" };
  const mese = affitto?.mese;
  const daPagare = mese && arrivati(mese) === 0 ? cheCosaResta(consegna, mese, [mese.canone + mese.oneri]) : [];
  const aspettano = iMesi(casa).flatMap((m) =>
    cheCosaResta(consegna, m, m.pagamenti.flatMap((p) => (p.consegna ? [] : [p.importo])), leConsegneDi(m)),
  );
  const somma = (resti: Resto[]) => resti.reduce((s, r) => s + (r.netto ?? 0), 0);
  const oltre = Math.max(somma(daPagare), somma(aspettano)) >= SOGLIA_DEI_CONTANTI;
  return { conBonifico: oltre, perche: oltre ? `Da ${euro(SOGLIA_DEI_CONTANTI)} in su ƎE non può darli in contanti.` : "" };
}
const leConsegneDi = (m: MeseDellaCasa) => [...new Map(m.pagamenti.flatMap((p) => (p.consegna ? [[p.consegna.id, p.consegna] as const] : []))).values()];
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
  const ricevuta = laSuaRicevuta(c);
  if (netto === 0) return { frase: `${euro(c.incassato)} sono andati tutti al compenso di ƎE, ${giorno}.`, conto: laCorrezione(c), ...ricevuta };
  if (c.mezzo === "bonifico") return { frase: `Inviato con bonifico ${giorno}: ${euro(netto)}.`, conto: contoDellaConsegna(c, prese.some((p) => p.compenso > 0)), ...delBonifico(c), ...ricevuta };
  return { frase: `Consegnato in agenzia ${giorno}: ${euro(netto)}.`, conto: contoDellaConsegna(c, prese.some((p) => p.compenso > 0)), chi: chiHaRitirato(c), ...ricevuta };
}
const laSuaRicevuta = (c: ConsegnaDelMese) =>
  c.ricevuta ? { ricevuta: { href: `/ricevute/${c.ricevuta.id}`, nome: numeroDellaRicevuta({ ...c.ricevuta, carta: null, blocchetto: null }) } } : {};

// Per chi non deve premere: chi deve lo legge in «Non lo vedi ancora?» (ricevuto.tsx).
const QUANDO_ARRIVA = "Un bonifico arriva di solito entro il giorno lavorativo dopo.";
// Un bonifico (sessione 6e; DESIGN.md, «Consegna inviata» e «Stati, sempre parola e icona»): «Inviata» finché chi l'ha avuto non
// preme «Ricevuto», poi «Consegnata» con chi e quando. A chi non può premerlo si dice a chi tocca.
function delBonifico(c: ConsegnaDelMese): Pick<Soldi, "stato" | "chi" | "bonifico"> {
  const contabile = c.contabile && c.ricevuta ? `/ricevute/${c.ricevuta.id}/contabile.pdf` : null;
  const { conferma } = c;
  const aChi = c.societa ?? c.chi ?? "";
  const quando = conferma && `confermata da ${conferma.tu ? "te" : (conferma.da ?? aChi)} ${ilGiornoDelMese(conferma.giorno)}`;
  const tocca = c.aspetta ? `Il «Ricevuto» lo preme ${c.societa ? `chi rappresenta ${c.societa}` : aChi}, quando vede i soldi sul conto. ${QUANDO_ARRIVA}` : conIlPunto(`È andato a ${aChi}`);
  return {
    stato: quando ? { nome: "Consegnata", quando } : { nome: "Inviata" },
    ...(!quando && { chi: c.tocca ? "Premi «Ricevuto» solo quando vedi i soldi sul conto." : tocca }),
    ...((c.tocca || contabile) && { bonifico: { id: c.id, conferma: c.tocca, contabile } }),
  };
}
// Un bonifico da confermare, o confermato oggi, si legge intero, in una riga sola e con la cifra che si vede sul conto, anche
// se è per più mesi; dopo, ogni mese dice la sua parte. Da confermare, prima.
const bonificiInteri = (casa: CasaDelCliente, oggi: string) =>
  [...Map.groupBy(iMesi(casa).flatMap((m) => leConsegneDi(m).map((c) => ({ ...c, mese: m.mese, prese: leConsegneDi(m).some((p) => p.id !== c.id && p.compenso > 0) }))), (c) => c.id).values()]
    .filter(([c]) => c && c.mezzo === "bonifico" && (c.aspetta || c.conferma?.giorno === oggi))
    .sort(([a], [b]) => Number(b?.aspetta) - Number(a?.aspetta));
function ilBonificoIntero(parti: ReturnType<typeof bonificiInteri>[number], casa: CasaDelCliente, oggi: string): Soldi[] {
  const [c] = parti;
  if (!c) return [];
  const mesi = [...new Set(parti.map((p) => meseConLAnno(p.mese, oggi).toLowerCase()))];
  // Molti mesi di fila non si elencano uno per uno: ognuno è nella ricevuta (fine del pezzo 6).
  const quali = mesi.length > 3 && diFila([...new Set(parti.map((p) => p.mese))]) ? `i mesi ${daA(mesi[0] ?? "", mesi.at(-1) ?? "")}` : inElenco(mesi);
  const soloQuesto = casa.daPrima.length === 0 && parti.every((p) => p.mese === casa.affitto?.mese?.mese);
  const somma = (che: "incassato" | "compenso") => parti.reduce((s, p) => s + p[che], 0);
  const conto =
    parti.length === 1 || !c.trattenuto
      ? contoDellaConsegna(c, c.prese)
      : somma("compenso") === 0
        ? parti.every((p) => p.prese && !p.motivo)
          ? "Il compenso di ƎE per questi mesi è già stato trattenuto."
          : SENZA_COMPENSO
        : `${euro(somma("incassato"))} meno il compenso di ƎE, ${euro(somma("compenso"))}. Mese per mese è nella ricevuta.`;
  return [{ frase: `Inviato con bonifico ${ilGiornoDelMese(c.giorno)}: ${euro(c.importo)}${soloQuesto ? "" : `, per ${quali}`}.`, conto, ...delBonifico(c), ...laSuaRicevuta(c) }];
}
const quelliDaConfermare = (casa: CasaDelCliente, oggi: string) => bonificiInteri(casa, oggi).filter(([c]) => c?.tocca);
// Le consegne che chi guarda può confermare in questa casa: la pagina chiede di loro com'è andata (routes/casa.tsx).
export const daConfermare = (casa: CasaDelCliente, oggi: string) => quelliDaConfermare(casa, oggi).flatMap(([c]) => c?.id ?? []);

// Per una società, chi non la rappresenta legge la società e non la persona (sessione 7e).
function chiHaRitirato({ giorno, chi, tu, societa, delegato, delegaDel }: ConsegnaDelMese): string {
  if (delegato && delegaDel) {
    const anno = delegaDel.slice(0, 4);
    const del = `${articolato("del", nudo(delegaDel))}${anno === giorno.slice(0, 4) ? "" : ` ${anno}`}`;
    return `Ha ritirato ${delegato}, per ${tu ? "tua delega" : `delega di ${chi ?? societa ?? ""}`} ${del}.`;
  }
  return tu ? "L'hai ritirato tu." : conIlPunto(chi ? `Ha ritirato ${chi}${societa ? ` per ${societa}` : ""}` : `Ha ritirato ${societa ?? ""}`);
}

// Dopo il pagamento: il canone è pagato, e dove sono i soldi è un'altra cosa (PRODUCT.md §10.3). Una voce per incasso: ciò
// che aspetta ha la sua riga («aspetta»: c'è qualcosa da dare a chi possiede). Gli incassi consegnati insieme ne hanno una
// sola, sull'ultimo: gli altri sono vuoti.
function soldiPerIncasso(casa: CasaDelCliente, mese: MeseDellaCasa): ({ soldi: Soldi; aspetta: boolean } | null)[] {
  const { pagamenti } = mese;
  const consegne = leConsegneDi(mese);
  const aspettano = pagamenti.filter((p) => p.consegna === null);
  const chi = aChiVanno(casa);
  const { conBonifico } = arrivaConBonifico(casa);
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
    if (conBonifico) {
      const entro = ilGiornoDelMese(giorniDopo(p.giorno, chi.consegna.termine));
      return { soldi: { frase: `${chi.manda(resta)} entro ${entro}.`, conto }, aspetta: true };
    }
    const loAspettano = chi.lui ? `${chi.perLa} ti aspettano` : ` aspettano ${chi.nome}`;
    // Di un bonifico il giorno è quello della banca, e in agenzia i contanti non c'erano ancora: si dice solo dove sono.
    const dalGiornoInCui = p.mezzo === "bonifico" ? "" : ` ${articolato("dal", nudo(p.giorno))}`;
    return { soldi: { frase: `${resta}${loAspettano} in agenzia${dalGiornoInCui}.`, conto }, aspetta: true };
  });
}
// Prima gli altri mesi che aspettano ancora, poi il mese di oggi; se ci sono tutti e due, ogni riga dice il suo. Che cosa può
// fare chi li riceve si dice una volta, sull'ultima riga che aspetta.
function soldiDi(casa: CasaDelCliente, oggi: string): Soldi[] {
  const mese = casa.affitto?.mese;
  const daPrima = casa.daPrima.length > 0;
  const interi = bonificiInteri(casa, oggi);
  const giaDetti = new Set(interi.map(([c]) => c?.id));
  const righe = [...casa.daPrima, ...(mese ? [mese] : [])].flatMap((m) =>
    soldiPerIncasso(casa, m).flatMap((voce, n) => {
      const consegna = m.pagamenti[n]?.consegna;
      // Degli altri mesi, ciò che è già consegnato sta in «Ricevute».
      if (!voce || (consegna && (m !== mese || giaDetti.has(consegna.id)))) return [];
      return [{ ...voce, soldi: { ...voce.soldi, frase: daPrima ? `${meseConLAnno(m.mese, oggi)}: ${voce.soldi.frase.replace(/^[CI]/, (l) => l.toLowerCase())}` : voce.soldi.frase } }];
    }),
  );
  const ultima = casa.aChi?.lui ? righe.findLastIndex((r) => r.aspetta) : -1;
  const { conBonifico, perche } = arrivaConBonifico(casa);
  const chePuoFare = conBonifico ? "Non devi fare nulla." : "Passa quando vuoi, negli orari di apertura.";
  return [
    ...interi.flatMap((parti) => ilBonificoIntero(parti, casa, oggi)),
    ...righe.map(({ soldi }, n) => (n === ultima ? { ...soldi, frase: `${soldi.frase} ${chePuoFare}`, conto: conIlPerche(soldi.conto, perche) } : soldi)),
  ];
}
const conIlPerche = (conto: string | null, perche: string) => [conto, perche].filter(Boolean).join(" ") || null;
// I mesi di cui c'è qualcosa da dare a chi possiede, anche quelli in anticipo.
const mesiCheAspettano = (casa: CasaDelCliente) => iMesi(casa).filter((m) => soldiPerIncasso(casa, m).some((voce) => voce?.aspetta));
const inOrdine = (mesi: readonly { mese: string }[], oggi: string) => {
  const nomi = [...new Set(mesi.map((m) => m.mese).sort())].map((m) => meseConLAnno(m, oggi).toLowerCase());
  return nomi.length > 2 ? `${String(nomi.length)} mesi` : inElenco(nomi);
};
// In «Le mie case», dopo il fatto del mese: «I soldi di gennaio e febbraio ti aspettano in agenzia.»; con più di due mesi,
// quanti sono. Se aspetta solo il mese di oggi basta il suo fatto. Due affitti nello stesso mese lo nominano una volta.
// Un bonifico che chi guarda deve confermare si dice sempre, in fondo (sessione 6e).
function cheAspettanoInBreve(casa: CasaDelCliente, oggi: string): string {
  const mese = casa.affitto?.mese;
  const daLui = quelliDaConfermare(casa, oggi).flat();
  // «inviato con bonifico l'8 febbraio» c'è già, se è il solo mese e non aspetta altro.
  const giaDetto = daLui.every((c) => c.mese === mese?.mese) && mese?.manca === 0 && arrivatiAChiPossiede(mese) === 0 && mese.pagamenti.every((p) => p.consegna);
  const premi = giaDetto ? " Quando vedi i soldi sul conto, premi «Ricevuto»." : ` I soldi di ${inOrdine(daLui, oggi)} sono inviati con bonifico: quando li vedi sul conto, premi «Ricevuto».`;
  return `${nonAncoraConsegnati(casa, oggi)}${daLui.length > 0 ? premi : ""}`;
}
function nonAncoraConsegnati(casa: CasaDelCliente, oggi: string): string {
  const aspettano = mesiCheAspettano(casa);
  if (aspettano.every((m) => m === casa.affitto?.mese)) return "";
  const inAgenzia = casa.aChi?.lui ? "ti aspettano in agenzia" : `aspettano ${casa.aChi?.nome ?? ""} in agenzia`;
  return ` I soldi di ${inOrdine(aspettano, oggi)} ${arrivaConBonifico(casa).conBonifico ? "arrivano con bonifico" : inAgenzia}.`;
}
const giorniDopo = (giorno: string, giorni: number) => new Date(aMezzogiorno(giorno).getTime() + giorni * 86_400_000).toISOString().slice(0, 10);

// I mesi dopo quello di oggi già arrivati, tutti o in parte. La ricevuta si apre da qui solo se non è già sopra; lo stesso
// vale per quella della consegna; chi l'ha ritirata si dice qui se sopra non c'è (tutto andato al compenso).
// Un bonifico intero è già in cima, con i suoi mesi: qui resta solo chi ha pagato. Di ciò che è arrivato a chi possiede si dice
// chi l'ha confermato, quando e quanto, senza ricevuta (sessione 7e).
function inAnticipoDi(casa: CasaDelCliente, oggi: string): CasaInPagina["inAnticipo"] {
  const mese = casa.affitto?.mese;
  const interi = new Set(bonificiInteri(casa, oggi).map(([c]) => c?.id));
  const sopra = new Set(mese?.pagamenti.map((p) => p.ricevutaId));
  const consegneSopra = new Set(mese?.pagamenti.map((p) => p.consegna?.id));
  const soldiSopra = mese ? soldiPerIncasso(casa, mese) : [];
  const chiSopra = new Set(mese?.pagamenti.filter((_, n) => soldiSopra[n]?.soldi.chi).map((p) => p.consegna?.id));
  return (casa.affitto?.inAnticipo ?? []).flatMap((m) => {
    const intero = unicoPagamento(m) !== undefined;
    const aChiPossiede = arrivatiAChiPossiede(m);
    const soldi = soldiPerIncasso(casa, m).map((voce, n) => (interi.has(m.pagamenti[n]?.consegna?.id) ? undefined : voce?.soldi));
    const pagati = m.pagamenti.map((p, n) => {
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
        const quando = stessa ? ", in anticipo, con la stessa ricevuta" : `${p.mezzo === "bonifico" ? " con bonifico, arrivato" : ""} ${ilGiornoDelMese(p.giorno)}, in anticipo`;
        const suoi = soldi[n];
        if (suoi && !consegneSopra.has(p.consegna?.id)) consegna = suoi.ricevuta;
        const chi = chiSopra.has(p.consegna?.id) ? null : suoi?.chi;
        if (suoi) consegneSopra.add(p.consegna?.id);
        if (chi) chiSopra.add(p.consegna?.id);
        testo = [`${maiuscola(nome)}: ${p.chi} ha già pagato${intero ? "" : ` ${euro(p.importo)}`}${quando}.`, suoi?.frase, suoi?.conto, suoi?.stato?.quando && `${suoi.stato.nome}, ${suoi.stato.quando}.`, chi].filter(Boolean).join(" ");
      }
      return { testo, ricevuta: stessa ? null : laRicevuta(p), ...(consegna && { consegna }) };
    });
    if (aChiPossiede === 0) return pagati;
    const nome = maiuscola(nomeDelMese.format(aMezzogiorno(m.mese)));
    const testo = [m.manca === 0 ? `${nome} è già pagato, in anticipo.` : `${nome}, in anticipo:`, ...arriviInParole(m.arrivi, oggi).map((a) => a.testo)].join(" ");
    return [...pagati, { testo, ricevuta: null }];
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
  return casa.ruolo === "inquilino" && primaDellaScadenza && !laSuaDelMese(casa, oggi) ? "Prossimo pagamento" : meseEAnno(oggi);
}

function calmaDi(casa: CasaDelCliente, stato: Stato, oggi: string): string | null {
  if (stato === "senza-canone") return "Se te ne aspetti uno, chiama ƎE.";
  const mese = casa.affitto?.mese;
  const scadenza = mese?.scadenza ?? "";
  const scaduto = oggi > scadenza;
  if (casa.ruolo === "inquilino") {
    // Ha mandato la contabile: che cosa succede adesso lo dice lei.
    if (laSuaDelMese(casa, oggi)) return null;
    if (stato === "non-pagato" && vaAChiPossiede(casa)) return `Era da pagare entro ${conArticolo(scadenza)}.`;
    if (stato !== "in-parte") return null;
    return scaduto ? `Erano da pagare entro ${conArticolo(scadenza)}.` : `Da pagare entro ${conIlNome(scadenza)}.`;
  }
  // Pagato: che cosa succede adesso lo dicono i soldi, e può esserci qualcosa da fare (ritirarli).
  if (stato === "pagato") return null;
  const sonoArrivati =
    mese && stato === "in-parte" ? `Sono arrivati ${euro(arrivati(mese))}, mancano ${euro(mese.manca)}: ` : "";
  // Con una parte già arrivata c'è forse qualcosa da ritirare: chi si muove lo dicono i soldi, come nel mese pagato.
  // Lo stesso con i soldi di un altro mese che aspettano ancora, anche di quello che viene, o con un mese di prima da confermare.
  const loDiconoISoldi = (stato === "in-parte" && soldiDi(casa, oggi).length > 0) || mesiCheAspettano(casa).length > 0 || bonificiInteri(casa, oggi).length > 0 || iRicevuti(casa, oggi).some((r) => r.daFare);
  if (sonoArrivati && !scaduto) return `${sonoArrivati}da pagare entro ${conArticolo(scadenza)}.${loDiconoISoldi ? "" : ` ${NIENTE_DA_FARE}`}`;
  if (!sonoArrivati && stato !== "non-pagato") return loDiconoISoldi ? null : NIENTE_DA_FARE;
  // Dopo la scadenza, dove il canone va a chi possiede (sessione 7e): a chi lo conferma lo chiede «Ricevuto», gli altri aspettano lui.
  if (vaAChiPossiede(casa) && mese) {
    const chi = chiLoConferma(mese);
    const arrivatiFinora = sonoArrivati ? `${sonoArrivati.replace(/: $/, "")}. ` : "";
    if (confermaLui(mese)) return arrivatiFinora.trim() || null;
    if (!chi) return `${arrivatiFinora}Se vedi i soldi sul conto, chiama ƎE.`;
    return `${arrivatiFinora}${sonoArrivati ? "Il resto lo" : "Lo"} conferma ${chi}${tramiteEE(mese)}, quando vede i soldi sul conto. Non devi fare nulla.`;
  }
  const entro = `${sonoArrivati ? `${sonoArrivati}erano` : "Era"} da pagare entro ${conArticolo(scadenza)}.`;
  const persone = (casa.affitto?.inquilini.length ?? 0) > 1 ? ["agli inquilini", "gli inquilini"] : ["all'inquilino", "l'inquilino"];
  return `${entro} Connetto non manda solleciti ${persone[0] ?? ""}: se serve, è ƎE a sentire ${persone[1] ?? ""}.${loDiconoISoldi ? "" : " Non devi fare nulla."}`;
}

// «Dove pagare» per l'inquilino (scelta D): dall'incarico firmato. Dalla 7d, con l'IBAN scritto in Connetto, ci sono i dati del bonifico
// da copiare; finché manca, mandano al foglio.
// Dalla 7b chi paga sul conto di ƎE legge che cosa succede dopo: il bonifico lo segna ƎE, quando arriva.
// Se ne è arrivata solo una parte si parla del resto: il bonifico di prima l'ha già fatto, e qualcosa da fare c'è.
const loSegnaEE = (inParte: boolean) => `${seLHaiFatto(inParte)}: ƎE lo segna quando arriva, di solito entro due giorni lavorativi.`;
// Sul conto di chi possiede lo conferma chi lo riceve (sessione 7e): così chi ha pagato non telefona per saperlo.
const loConferma = (casa: CasaDelCliente, inParte: boolean) => {
  const daChi = casa.affitto?.mese ?? { confermano: casa.aChi ? [casa.aChi] : [] };
  const chi = chiLoConferma(daChi);
  return chi ? `${seLHaiFatto(inParte)}: ${chi} lo conferma${tramiteEE(daChi)} quando vede i soldi sul conto, e lo leggi qui.` : null;
};
const RICEVUTA_IN_AGENZIA = "In agenzia ti danno subito la ricevuta firmata, e la trovi anche qui.";
// Per quali mesi serve un bonifico su questo conto: quelli che mancano, anche di prima, e di cui non ha già mandato la contabile (sessione 7m).
// La causale dice il mese a chi riceve: con quella di marzo, chi manda il resto di febbraio gli fa confermare il mese sbagliato.
function mesiDellaCausale(casa: CasaDelCliente, oggi: string): string[] {
  const mese = casa.affitto?.mese;
  // Il resto dei mesi che andavano a chi possiede non si manda sul conto di ƎE.
  // Né su quello di chi li riceve adesso, se quei mesi li conferma un altro, o nessuno: resterebbero aperti con i soldi già arrivati.
  const diPrima = casa.dove === "bonifico-proprietario" ? casa.aperti.flatMap((a) => a.diPrima.filter((m) => m.confermano.some((c) => c.nome === casa.aChi?.nome)).map((m) => m.mese)) : [];
  // Il primo del mese, finché la notte non l'ha scritto, quello in corso manca comunque. Se invece non è dovuto, il primo da pagare è quello dopo.
  const nonScritto = casa.affitto?.daScrivere ? delMeseDi(oggi) : casa.affitto?.prossimo?.mese;
  const diOggi = mese ? (mese.manca > 0 ? mese.mese : null) : nonScritto;
  const mancano = [...diPrima, ...(diOggi ? [diOggi] : [])];
  const mandate = new Set(sueInAttesa(casa).flatMap((c) => (c.siApre.unaParteDopo ? [] : c.aspettano)));
  const restano = mancano.filter((m) => !mandate.has(m));
  const quali = restano.length > 0 ? restano : mancano.length > 0 ? mancano : mese ? [mese.mese] : [];
  // Con quattro o più, i due più vecchi, che si pagano per primi, e l'ultimo.
  return quali.length > 3 ? [...quali.slice(0, 2), ...quali.slice(-1)] : quali;
}
function contoDi(casa: CasaDelCliente, oggi: string): ContoInPagina | null {
  if (!casa.conto) return null;
  const { intestatario, iban, cambiatoIl } = casa.conto;
  const mesi = mesiDellaCausale(casa, oggi);
  return {
    voci: [
      { nome: "Intestato a", mostra: intestatario, copia: intestatario },
      { nome: "IBAN", mostra: aGruppi(iban), copia: iban },
      ...mesi.map((mese) => {
        const causale = causaleDi(meseEAnno(mese), casa.indirizzo);
        return { nome: mesi.length > 1 ? `Causale per ${meseConLAnno(mese, oggi).toLowerCase()}` : "Causale", mostra: causale, copia: causale };
      }),
    ],
    cambiato: cambiatoIl && `Conto cambiato ${ilGiorno(cambiatoIl)}: se in banca hai salvato quello di prima, cambialo.`,
  };
}
function doveDi(casa: CasaDelCliente, stato: Stato, agenzia: LeCaseDelCliente["agenzia"], oggi: string): CasaInPagina["dove"] {
  // Un mese pagato non ha più niente da pagare da nessuna parte.
  if (casa.ruolo !== "inquilino" || !casa.dove || (stato === "pagato" && mesiDiPrima(casa, oggi).length === 0)) return null;
  if (casa.dove === "agenzia") {
    return { titolo: "Dove pagare", conto: null, testo: `In agenzia, ${agenzia.indirizzo ? `${agenzia.indirizzo}, ` : ""}solo contanti`, orari: agenzia.orari, inAgenzia: true, ricevuta: RICEVUTA_IN_AGENZIA };
  }
  const diChi = casa.dove === "bonifico-ee" ? "ƎE" : casa.aChi?.nome;
  const sulConto = `Con bonifico sul conto ${diChi ? `di ${diChi}` : "della proprietà"}`;
  const conto = contoDi(casa, oggi);
  return {
    titolo: conto && diChi ? `Dove pagare: con bonifico a ${diChi}` : "Dove pagare",
    // Il foglio che ha in mano può essere di un conto che non vale più: allora non ci si manda nessuno.
    testo: conto ? null : casa.foglioSuperato ? `${sulConto}. Il foglio «Dove si paga» che hai è di prima: per i dati di adesso chiama ƎE.` : `${sulConto}: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.`,
    conto,
    orari: null,
    inAgenzia: false,
    ricevuta: casa.dove === "bonifico-ee" ? loSegnaEE(stato === "in-parte") : stato === "pagato" ? null : loConferma(casa, stato === "in-parte"),
  };
}

const giaPagatoDi = (dove: DovePaga | null, inParte: boolean) => {
  if (dove === "bonifico-ee") return `Se l'hai ${inParte ? "mandato" : "fatto"} da più di due giorni lavorativi e qui non risulta, chiama ƎE: controllano con te.`;
  if (dove === "bonifico-proprietario") return `Se l'hai ${inParte ? "mandato" : "fatto"} da qualche giorno e qui non risulta ancora confermato, chiama ƎE: controllano con te.`;
  return "Se hai pagato in agenzia e qui non risulta, chiama ƎE: controllano la ricevuta con te.";
};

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
  const { conBonifico, perche } = arrivaConBonifico(casa);
  if (conBonifico) return { frase: `${quando}${chi.manda(resta)}, entro ${inGiorni(chi.consegna.termine)}.`, conto: conIlPerche(conto, perche) };
  const inAgenzia = chi.lui ? `${conIlPunto(`ritiri ${resta} in agenzia${chi.perLa}`)} Ti avvisiamo noi.` : `${chi.nome} ritira ${resta} in agenzia.`;
  return { frase: `${quando}${inAgenzia}`, conto };
}

// «Chi fa cosa in questa casa» (scelta G): solo nomi, senza il genere di nessuno. Il termine e il compenso solo a chi
// possiede: all'inquilino il guardiano non li dà.
function chiFaCosa(casa: CasaDelCliente): CasaInPagina["chiFaCosa"] {
  const { proprietari, affitto, aChi, consegna, conto } = casa;
  const diretto = casa.dove !== null && !passaDaEE({ dovePaga: casa.dove });
  // Chi ritira in agenzia passa quando vuole: il termine, accanto, faceva pensare che dopo i soldi non ci fossero più.
  const giorni = consegna && arrivaConBonifico(casa).conBonifico ? `, entro ${inGiorni(consegna.termine)} dall'incasso` : "";
  const altri = proprietari.filter((p) => p !== aChi?.nome);
  const perChi = altri.length > 0 ? [conIlPunto(`Anche la parte di ${inElenco(altri)}`)] : [];
  const compenso = consegna?.trattenuto ? `Si trattiene dal canone${consegna.regola ? `: ${regolaInParole(consegna.regola)}` : ""}` : "Non si trattiene dal canone";
  return [
    { nome: "Proprietà", righe: proprietari },
    { nome: "In affitto", righe: affitto?.inquilini ?? [] },
    ...(aChi && diretto ? [{ nome: "Il bonifico va a", righe: [aChi.nome] }] : []),
    ...(aChi && !diretto
      ? [
          // Il soggetto è ƎE: con «Il canone si consegna a» Chiara simulata credeva di dover pagare Marta (sessione 4e).
          // A chi possiede si dice anche che sono anche i soldi degli altri proprietari, e come si cambia chi lo riceve (fine del pezzo 6).
          { nome: "ƎE consegna il canone a", righe: [`${aChi.nome}${giorni}`, ...(consegna ? [...perChi, "Per cambiare chi lo riceve, chiama ƎE."] : [])] },
          { nome: "Chi conferma a ƎE di averlo ricevuto", righe: [aChi.nome] },
        ]
      : []),
    // Solo a chi li riceve: così vede se nome e IBAN sono giusti prima che ci arrivino i soldi (sessione 7d).
    ...(conto && casa.ruolo === "proprietario"
      ? [{ nome: "Il conto per i bonifici", righe: [conto.intestatario, aGruppi(conto.iban), `Scritto ${ilGiorno(conto.scrittoIl)}. Per cambiarlo vieni in agenzia con un documento.`] }]
      : []),
    ...(consegna ? [{ nome: "Compenso di ƎE", righe: [compenso] }] : []),
  ].filter((f) => f.righe.length > 0);
}

const importiDi = (mese: MeseDellaCasa, conArrivati: boolean) => [
  `canone ${euro(mese.canone)}`,
  ...(mese.oneri > 0 ? [`spese ${euro(mese.oneri)}`] : []),
  ...(conArrivati ? [`già arrivati ${euro(arrivati(mese))}`] : []),
];

// Una ricevuta di ƎE qui non c'è: quei soldi da ƎE non sono passati (scelta M della revisione).
const laRicevutaLaDa = (casa: CasaDelCliente) => {
  const chi = [...new Set(casa.affitto?.mese?.arrivi.map((a) => a.aChi))];
  return casa.ruolo === "inquilino" && chi.length > 0 ? conIlPunto(`Se ti serve una ricevuta firmata, chiedila a ${inElenco(chi)}`) : null;
};

export function casaInPagina(casa: CasaDelCliente, agenzia: LeCaseDelCliente["agenzia"], oggi: string): CasaInPagina {
  const stato = statoDi(casa, oggi);
  const mese = casa.affitto?.mese ?? null;
  const totale = mese ? euro(mese.canone + mese.oneri) : "";
  const inquilino = casa.ruolo === "inquilino";
  const dove = doveDi(casa, stato, agenzia, oggi);
  const pagato = stato === "pagato";
  const arrivato = mese !== null && arrivati(mese) > 0;
  // Chi ha mandato la contabile di questo mese non ha più niente da fare: quanto e dove pagare tornano se resta un mese senza (disegno 07).
  const contabili = contabiliInPagina(casa, oggi);
  const inviata = laSuaDelMese(casa, oggi) !== null;
  return {
    id: casa.casaId,
    indirizzo: indirizzoBreve(casa.indirizzo),
    ruolo: casa.ruolo,
    perLa: casa.perLa?.ragioneSociale ?? null,
    occhiello: occhielloDi(casa, stato, oggi),
    titolo: fattoDi(casa, oggi).titolo,
    calma: calmaDi(casa, stato, oggi),
    // Con un acconto la cifra che conta è quella che manca.
    totale: mese && inquilino && !inviata ? (stato === "in-parte" ? euro(mese.manca) : totale) : null,
    // Chi ha già pagato tutto le voci le ha nella ricevuta.
    importi: mese && !((pagato || inviata) && inquilino) ? importiDi(mese, inquilino && arrivato) : [],
    corretto: mese?.corretto
      ? fraseDellaCorrezione(mese.corretto.il, mese.corretto.prima, mese)
      : mese?.aggiunto
        ? `Da prima di Connetto: l'ha aggiunto ƎE ${ilGiornoDelMese(mese.aggiunto)}.`
        : null,
    nota: mese && inquilino && !pagato && !inviata && (casa.affitto?.inquilini.length ?? 0) > 1 ? "È l'importo per tutta la casa, non a testa." : null,
    giaPagato: inquilino && mese && !inviata && (stato === "non-pagato" || stato === "in-parte") && oggi > mese.scadenza ? giaPagatoDi(casa.dove, stato === "in-parte") : null,
    dove: inviata && !contabili.carica?.insieme ? null : dove,
    consegna: arrivato ? null : consegnaDi(casa),
    pagamenti: pagamentiDi(casa),
    soldi: soldiDi(casa, oggi),
    preferenza: casa.consegna && casa.aChi?.lui ? (casa.consegna.preferita ?? "agenzia") : null,
    ibanManca: casa.aChi?.lui === true && casa.conto === null,
    inAnticipo: inAnticipoDi(casa, oggi),
    prossimo: inquilino && pagato ? prossimoDi(casa) : null,
    chiFaCosa: chiFaCosa(casa),
    ricevuti: iRicevuti(casa, oggi),
    registrati: registratiDi(casa, oggi),
    confermati: mese ? arriviInParole(mese.arrivi, oggi) : [],
    ricevutaFirmata: laRicevutaLaDa(casa),
    confermatiDiPrima: confermatiDiPrima(casa, oggi),
    mesiDiPrima: mesiDiPrima(casa, oggi),
    contabili,
  };
}

// --- «Le mie case»: divise per ruolo, e quelle di una società sotto il suo nome (scelta P). La stessa casa vista in due
// modi (chi la possiede e la abita, o la possiede anche per una società) ha due indirizzi: il secondo dice come.
export const casaDaAprire = (case_: readonly CasaDelCliente[], id: string, come: string | null) => {
  const queste = case_.filter((c) => c.casaId === id);
  return queste.find((c) => comeDi(c) === come) ?? queste[0] ?? null;
};
function indirizzoDellaPagina(case_: readonly CasaDelCliente[], casa: CasaDelCliente) {
  const qui = `/casa/${casa.casaId}`;
  return casaDaAprire(case_, casa.casaId, null) === casa ? qui : `${qui}?come=${comeDi(casa)}`;
}

// Chi non abita più lì e ha un mese ancora aperto (scelta N): lo sistema con ƎE.
const apertiDiPrima = (aperti: LeCaseDelCliente["diPrima"][number]["aperti"], oggi: string) =>
  aperti.length > 0 ? `${maiuscola(inElenco(aperti.map((m) => `${meseConLAnno(m.mese, oggi).toLowerCase()} (${euro(m.manca)})`)))}: non ${aperti.length > 1 ? "risultano ancora confermati" : "risulta ancora confermato"}. Per ${aperti.length > 1 ? "questi mesi" : "questo mese"} chiama ƎE.` : null;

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
              stato: conChiAspetta(fattoDi(c, oggi).breve, `${cheAspettanoInBreve(c, oggi)}${mesiDiPrimaInBreve(c, oggi)}`),
            })),
          },
        ];
  const conChiAspetta = (fatto: string, aspettano: string) => (aspettano ? `${conIlPunto(fatto)}${aspettano}` : fatto);
  const sue = viste.case.filter((c) => c.perLa === null);
  const piuDiUna = viste.case.length > 1;
  // «Da fare»: una voce per cosa, con la casa, il ruolo e un solo pulsante. Chi ha una casa sola la trova già nella sua pagina.
  const daFare = viste.case.flatMap((c): DaFare[] => {
    const comune = { href: indirizzoDellaPagina(viste.case, c), casa: indirizzoBreve(c.indirizzo), ruolo: c.perLa ? `per ${c.perLa.ragioneSociale}` : "la possiedi tu" };
    return [
      ...iRicevuti(c, oggi).filter((x) => x.daFare).map((x) => ({ ...comune, mese: x.mese, ...(diChiSono(x) ?? { titolo: x.titolo, testo: conIlPunto([x.cifra, x.da].filter(Boolean).join(" ")) }) })),
      ...quelliDaConfermare(c, oggi).flatMap(([b]) => (b ? [{ ...comune, mese: b.mese, titolo: "È arrivato il bonifico di ƎE?", testo: `${euro(b.importo)}, inviato ${ilGiornoDelMese(b.giorno)}.` }] : [])),
    ];
  }).sort((a, b) => a.mese.localeCompare(b.mese));
  return {
    daFare: piuDiUna ? daFare : [],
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
    calma: piuDiUna && daFare.length === 0 && viste.case.every((c) => c.ruolo === "proprietario" && mesiCheAspettano(c).length === 0 && daConfermare(c, oggi).length === 0 && !["senza-canone", "pagato", "in-parte"].includes(statoDi(c, oggi))) ? NIENTE_DA_FARE : null,
    abitate: viste.diPrima.map((c) => ({ indirizzo: indirizzoBreve(c.indirizzo), testo: affittoFinito(c), aperti: apertiDiPrima(c.aperti, oggi) })),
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
