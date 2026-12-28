import type { CasaDelCliente, ContabileDaMandare } from "../guardiano/case-del-cliente.server.ts";
import type { ContabileDelCliente } from "../guardiano/contabili-di-chi-abita.server.ts";
import { giaScrittoInParole, nelGiorno, nomiDeiMesi } from "../lavoro/arrivo.ts";
import { CONTABILI_AL_GIORNO, fileDellaContabile, type PercheNonSiSalva } from "../lavoro/contabile-di-chi-abita.ts";
import { perIMesi } from "../lavoro/correzione.ts";
import { euro } from "../lavoro/importi.ts";
import { conIlPunto, meseDi } from "./giorni.ts";

// La contabile di chi abita, in parole (pezzo 7, sessione 7h; DESIGN.md, «Testi e forme dell'agente nella sessione 7h»): chi l'ha mandata,
// chi la conferma e gli altri che leggono quel mese. È facoltativa: da nessuna parte si dice che manca. Niente database qui.

// «di marzo», «dei mesi da marzo a maggio»; «per marzo», «per i mesi da marzo a maggio».
export const deiMesi = (mesi: readonly string[], oggi: string) => {
  const nomi = nomiDeiMesi(mesi, oggi);
  return nomi.startsWith("da ") ? `dei mesi ${nomi}` : `di ${nomi}`;
};
export const perI = (mesi: readonly string[], oggi: string) => `per ${perIMesi(nomiDeiMesi(mesi, oggi))}`;
const delMeseDi = (oggi: string) => `${oggi.slice(0, 7)}-01`;

// Come in «Le mie case»: la stessa casa vista in due modi ha due indirizzi.
export const comeDi = (casa: Pick<CasaDelCliente, "ruolo" | "perLa">) => (casa.perLa ? `${casa.ruolo}-${casa.perLa.id}` : casa.ruolo);
export const paginaDellaContabile = (casa: Pick<CasaDelCliente, "casaId" | "ruolo" | "perLa">, altro: { sostituisce?: string; modulo?: string } = {}) =>
  `/casa/${casa.casaId}/contabile?${new URLSearchParams({ come: comeDi(casa), ...altro }).toString()}`;

// Quanto manca di un mese che la pagina mostra, e se ne è già arrivata una parte; o null se non lo sa.
function delMese({ affitto, aperti }: CasaDelCliente, mese: string): { manca: number; dovuto: number | null; inParte: boolean } | null {
  const nelConto = [...(affitto?.mese ? [affitto.mese] : []), ...(affitto?.inAnticipo ?? [])].map((m) => ({ mese: m.mese, manca: m.manca, dovuto: m.canone + m.oneri }));
  const nonConfermati = aperti.flatMap((a) => [...a.diPrima, ...(a.tocca ? [a.tocca] : [])]);
  const m = [...nelConto, ...(affitto?.prossimo ? [{ ...affitto.prossimo, dovuto: null }] : []), ...nonConfermati].find((x) => x.mese === mese);
  return m ? { manca: m.manca, dovuto: m.dovuto, inParte: m.dovuto !== null && m.manca < m.dovuto } : null;
}
export const mancaDi = (casa: CasaDelCliente, mese: string) => delMese(casa, mese)?.manca ?? null;
const inTutto = (casa: CasaDelCliente, mesi: readonly string[]) => {
  const manca = mesi.map((m) => mancaDi(casa, m));
  return manca.every((m) => m !== null) ? manca.reduce((somma, m) => somma + m, 0) : null;
};

type SiApre = NonNullable<ContabileDelCliente["siApre"]>;
type Aperta = ContabileDelCliente & { siApre: SiApre };
const siApre = (c: ContabileDelCliente): c is Aperta => c.siApre !== null;
// Le sue che aspettano ancora, e quella del mese di oggi: è il fatto del mese. Se dopo l'invio ne è arrivata una parte, il fatto torna a
// essere quanto manca (PRODUCT.md §12, 26/12/2026): chi l'ha mandata deve ancora pagare il resto. Se era già arrivata prima, la contabile è del resto.
export const sueInAttesa = (casa: CasaDelCliente) => casa.contabili.filter(siApre).filter((c) => c.sua && c.aspettano.length > 0);
export const laSuaDelMese = (casa: CasaDelCliente, oggi: string) => sueInAttesa(casa).find((c) => c.aspettano.includes(delMeseDi(oggi)) && !c.siApre.unaParteDopo) ?? null;
// Quelle che deve confermare chi guarda.
export const daConfermareLui = (casa: CasaDelCliente) => casa.contabili.filter(siApre).filter((c) => c.aLui && c.aspettano.length > 0);

export type LeContabiliInPagina = {
  // Le sue da confermare: quando, che cosa succede adesso, e i collegamenti. «prima»: quella che ha sostituito. «mancano»: di un mese
  // pagato in parte, quanto resta (sessione 7m).
  daConfermare: { id: string; quando: string; mancano: string | null; poi: string; vedi: string; sostituisci: string; prima: string | null }[];
  // Le sue già chiuse, finché quel mese è aperto.
  risposte: { id: string; testo: string; vedi: string }[];
  // Di un altro: che c'è e di chi è, e nient'altro.
  degliAltri: string[];
  // «insieme»: dentro «Dove pagare», per un mese già da pagare; se no è un collegamento e basta.
  carica: { href: string; testo: string; perche: string | null; insieme: boolean } | null;
};

const chiLaConferma = (c: Pick<ContabileDelCliente, "a" | "daSolo">, cheCosa = "i soldi") => `Lo conferma ${c.a}${c.daSolo ? "" : " tramite ƎE"}, quando vede ${cheCosa} sul conto.`;
// Una nuova dopo che è arrivata una parte può essere del resto, o aver solo cambiato quella sbagliata: non si sa, e quanto manca resta scritto.
const quantoManca = (casa: CasaDelCliente, mesi: readonly string[], oggi: string) => {
  const inParte = mesi.flatMap((mese) => {
    const m = delMese(casa, mese);
    return m?.inParte && m.dovuto !== null ? [`${mesi.length > 1 ? `Di ${nomiDeiMesi([mese], oggi)} mancano` : "Mancano"} ${euro(m.manca)} su ${euro(m.dovuto)}.`] : [];
  });
  return inParte.length > 0 ? inParte.join(" ") : null;
};

export const seLHaiFatto = (inParte: boolean) => `Se hai già ${inParte ? "mandato anche il resto" : "fatto il bonifico"} non devi fare altro`;

function daConfermare(casa: CasaDelCliente, c: Aperta, oggi: string): LeContabiliInPagina["daConfermare"][number] {
  const { id, inviata, unaParteDopo, sostituisce } = c.siApre;
  const quanto = inTutto(casa, c.aspettano);
  const scaduto = casa.aperti.some((a) => a.diPrima.some((m) => c.aspettano.includes(m.mese))) || (c.aspettano.includes(delMeseDi(oggi)) && oggi > (casa.affitto?.mese?.scadenza ?? oggi));
  const cheCosa = quanto === null ? "i soldi" : `i ${euro(quanto)}`;
  const conferma = c.daSolo ? `Il canone risulta pagato quando ${c.a} vede ${cheCosa} sul conto e lo conferma.` : chiLaConferma(c, cheCosa);
  // Con un mese pagato in parte, o se dopo l'invio è arrivato qualcosa e lei aspetta ancora, può toccare a chi paga: che non deve fare nulla non si sa.
  const soloDiOggi = c.aspettano.length === 1 && c.aspettano[0] === delMeseDi(oggi);
  // Del mese di oggi, se la parte è arrivata dopo l'invio, lo dice già il titolo della casa.
  const mancano = unaParteDopo && soloDiOggi ? null : quantoManca(casa, c.aspettano, oggi);
  const nonSiSa = unaParteDopo || c.aspettano.some((m) => delMese(casa, m)?.inParte);
  // Chi legge quanto manca, e l'ha già mandato, non lo manda un'altra volta (sessione 7m).
  const seMandato = mancano === null ? "" : ` ${seLHaiFatto(true)}.`;
  const poi = nonSiSa ? `${conferma}${seMandato}` : `${conferma} Finché non conferma non devi fare nulla, e non ti arriva nessun sollecito.`;
  return {
    id,
    quando: `${soloDiOggi ? "" : `${perI(c.aspettano, oggi)}, `}inviata ${nelGiorno(inviata, oggi)}`,
    mancano,
    // Dopo la scadenza c'è anche qualcuno a cui chiedere: prima farebbe pensare che qualcosa non va.
    poi: scaduto ? `${poi} Se dopo qualche giorno è ancora così, chiama ƎE.` : poi,
    vedi: fileDellaContabile(id),
    sostituisci: paginaDellaContabile(casa, { sostituisce: id }),
    prima: sostituisce && fileDellaContabile(sostituisce),
  };
}
function comEAndata(c: Aperta, oggi: string): string | null {
  const la = `La contabile ${deiMesi(c.mesi, oggi)}, inviata ${nelGiorno(c.siApre.inviata, oggi)}`;
  switch (c.siApre.risposta) {
    case "di-meno":
      return `${la}: ${c.a} ha confermato una parte dei soldi.`;
    case "gia-confermato":
      return `${la}: ${c.a} ha risposto che sono soldi già confermati.`;
    // Chi la riceveva non può più confermare niente: la casa è di un altro, o il mese lo segue ƎE.
    case null:
      return `${la}, non aspetta più la conferma di ${c.a}: ${perI(c.aperti, oggi)} chiama ƎE.`;
    case "arrivato":
      return null;
  }
}

const laConfermera = (a: readonly ContabileDaMandare[]) => {
  const [uno, ...altri] = a;
  if (!uno || altri.length > 0) return "Se vuoi, manda la contabile a chi ha ricevuto il bonifico: aiuta a riconoscerlo.";
  return uno.daSolo ? `Se vuoi, manda la contabile a ${uno.a}: aiuta a riconoscere il bonifico.` : `Se vuoi, manda la contabile a ƎE: aiuta ${uno.a} a riconoscere il bonifico.`;
};
export function contabiliInPagina(casa: CasaDelCliente, oggi: string): LeContabiliInPagina {
  const inAttesa = sueInAttesa(casa);
  const conUna = new Set(inAttesa.flatMap((c) => c.aspettano));
  const chiuse = casa.contabili.filter(siApre).filter((c) => c.sua && c.aspettano.length === 0 && !c.sostituita && c.aperti.some((m) => !conUna.has(m)));
  const primo = casa.daMandare[0]?.mesi[0]?.mese;
  const adesso = primo !== undefined && primo <= delMeseDi(oggi);
  return {
    daConfermare: inAttesa.map((c) => daConfermare(casa, c, oggi)),
    risposte: chiuse.flatMap((c) => {
      const testo = comEAndata(c, oggi);
      return testo === null ? [] : [{ id: c.siApre.id, testo, vedi: fileDellaContabile(c.siApre.id) }];
    }),
    degliAltri: casa.contabili.flatMap((c) => (c.sua || c.aLui || c.aspettano.length === 0 ? [] : [`${c.di} ha mandato la contabile ${deiMesi(c.aspettano, oggi)}. ${chiLaConferma(c)}`])),
    carica:
      primo === undefined
        ? null
        : {
            href: paginaDellaContabile(casa),
            testo: adesso ? "Carica la contabile" : `Carica la contabile di ${meseDi(primo).toLowerCase()}`,
            perche: adesso ? laConfermera(casa.daMandare) : null,
            insieme: adesso && casa.dove === "bonifico-proprietario",
          },
  };
}

// --- La pagina per mandarla.
// «bastano»: una di queste nel documento, e la pagina non chiede se il file è quello giusto (sessione 7l). La prima è la somma di ciò che manca, poi
// quelle di ogni mese scelto.
// «valore»: di chi e di che mesi è, e non il suo posto nell'elenco. Se intanto un mese è pagato la scelta di prima non diventa un'altra (sessione 7m).
export type SceltaDeiMesi = { valore: string; aId: string; a: string; daSolo: boolean; mesi: string[]; nome: string; di: string; cifra: string | null; bastano: number[] };
const bastano = (casa: CasaDelCliente, mesi: readonly string[], inTutto: number | null) => [...new Set([...(inTutto ? [inTutto] : []), ...mesi.flatMap((mese) => casa.cheBastano.find((m) => m.mese === mese)?.cifre ?? [])])];
// Uno, o più di fila, dal più vecchio: «Marzo», «Marzo e aprile».
export const lePossibili = (casa: CasaDelCliente, oggi: string): SceltaDeiMesi[] =>
  casa.daMandare.flatMap(({ aId, a, daSolo, mesi }) =>
    mesi.map((_, n) => {
      const scelti = mesi.slice(0, n + 1).map((m) => m.mese);
      const inTutto = mesi.slice(0, n + 1).reduce((somma, m) => somma + m.manca, 0);
      return { valore: `${aId}/${scelti.join("+")}`, aId, a, daSolo, mesi: scelti, nome: nomiDeiMesi(scelti, oggi), di: deiMesi(scelti, oggi), cifra: euro(inTutto), bastano: bastano(casa, scelti, inTutto) };
    }),
  );
// Quella che prende il posto di una di prima: gli stessi mesi, quelli che aspettano ancora.
export function daSostituire(casa: CasaDelCliente, id: string, oggi: string): { scelta: SceltaDeiMesi; inviata: string } | null {
  const c = sueInAttesa(casa).find((x) => x.siApre.id === id && !x.sostituita);
  if (!c) return null;
  const quanto = inTutto(casa, c.aspettano);
  return { scelta: { valore: "", aId: c.siApre.aId, a: c.a, daSolo: c.daSolo, mesi: c.aspettano, nome: nomiDeiMesi(c.aspettano, oggi), di: deiMesi(c.aspettano, oggi), cifra: quanto === null ? null : euro(quanto), bastano: bastano(casa, c.aspettano, quanto) }, inviata: nelGiorno(c.siApre.inviata, oggi) };
}
// Dopo l'invio, dal database: quella con il numero di questa pagina.
export function mandata(casa: CasaDelCliente, modulo: string, oggi: string): { titolo: string; testo: string; poi: string; vedi: string } | null {
  const c = casa.contabili.filter(siApre).find((x) => x.sua && x.siApre.id === modulo);
  if (!c) return null;
  const { sostituisce, risposta } = c.siApre;
  const titolo = `Contabile ${deiMesi(c.mesi, oggi)}`;
  const vedi = fileDellaContabile(c.siApre.id);
  if (c.sostituita && c.aperti.length > 0) return { titolo, testo: "Hai sostituito questa contabile con un'altra.", poi: "Vale quella nuova. Questa la apri solo tu, e ƎE.", vedi };
  const poi = c.aspettano.length > 0 ? daConfermare(casa, c, oggi).poi : risposta === "arrivato" || c.aperti.length === 0 ? conIlPunto(`Il canone ${deiMesi(c.mesi, oggi)} è già pagato`) : (comEAndata(c, oggi) ?? "");
  return {
    titolo,
    testo: sostituisce ? "Contabile sostituita. Quella di prima la apri solo tu, e ƎE." : c.daSolo ? conIlPunto(`Contabile inviata a ${c.a}`) : "Contabile inviata.",
    poi,
    vedi,
  };
}

const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);
// La rete è caduta due volte, e di questi mesi una contabile c'è: può averla mandata un'altra scheda (sessione 7m).
export const nonSiSaSeEQuesta = (titolo: string) => `C'è una ${titolo.charAt(0).toLowerCase()}${titolo.slice(1)} già inviata, ma non sappiamo se è quella che hai scelto adesso. Guardala: se non è quella, dalla casa la puoi sostituire.`;
// Il file è buono, ma intanto è cambiato qualcosa: che cosa, e che non è partito niente.
export function percheNonSiSalva(no: PercheNonSiSalva, { oggi, io }: { oggi: string; io: string }): string {
  const mesi = deiMesi(no.mesi, oggi);
  switch (no.esito) {
    case "gia-pagato":
      return no.restano.length > 0
        ? `La contabile non è partita: ${perI(no.mesi, oggi)} ${giaScrittoInParole(no.scritto, oggi, io)}. ${maiuscola(perI(no.restano, oggi))} la puoi ancora mandare: scegli il canone e premi di nuovo.`
        : `La contabile non è partita, e non serve più: ${perI(no.mesi, oggi)} ${giaScrittoInParole(no.scritto, oggi, io)}.`;
    case "gia-mandata":
      return `Questa contabile non è partita: la contabile ${mesi} c'è già, mandata da un'altra pagina. Se vuoi cambiarla, torna alla casa e premi «Sostituisci la contabile».`;
    case "gia-risposta":
      return `Questa contabile non è partita: ${no.chi} ha già risposto a quella di prima. Torna alla casa per vedere com'è andata.`;
    case "cambiato":
      return `La contabile non è partita: mentre la pagina era aperta è cambiato qualcosa ${perI(no.mesi, oggi)}. Torna alla casa per vedere com'è adesso.`;
    case "troppe":
      return `La contabile non è partita: oggi ne hai già mandate ${String(CONTABILI_AL_GIORNO)}, e di più in un giorno non se ne possono mandare. Quelle già partite restano: riprova domani.`;
  }
}
