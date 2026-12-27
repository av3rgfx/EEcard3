import { dalGiorno } from "../guardiano/parole.ts";
import type { Indirizzo } from "./chi-e-dove.ts";
import { maiuscola, meseDi } from "./correzione.ts";
import type { MezzoDellaConsegna } from "./ricevuta.ts";

// Le parole dei messaggi «canone pagato» e «canone consegnato» (pezzo 6, sessione 6d; PRODUCT.md §10.5; DESIGN.md, «Testi e
// forme dell'agente nella sessione 6d»): il fatto, il mese e la casa, mai un importo né un collegamento. La cifra e la ricevuta
// si leggono in Connetto, dopo l'accesso. «intero» è falso per un acconto. Chi li manda, e a chi, è in
// avvisi-del-canone.server.ts, incasso.server.ts e consegna.server.ts.
export type MeseNelMessaggio = { mese: string; intero: boolean };
type DiCheCosa = Pick<Indirizzo, "via" | "civico" | "interno"> & { mesi: readonly MeseNelMessaggio[]; oggi: string };
export type ComeLoRiceve = "in-agenzia" | "con-bonifico" | "bonifico-alla-societa";
export type Avviso = { oggetto: string; email: string; sms: string };

const elenco = new Intl.ListFormat("it-IT", { type: "conjunction" });
const iMesi = (mesi: readonly MeseNelMessaggio[], oggi: string) => elenco.format(mesi.map(({ mese }) => (mese.slice(0, 4) === oggi.slice(0, 4) ? meseDi(mese) : `${meseDi(mese)} ${mese.slice(0, 4)}`)));

// «il canone di dicembre 2026 e un acconto per gennaio di Via dei Tigli 14 sono pagati». «tanti»: due cose, al plurale.
function ilFatto({ via, civico, interno, mesi, oggi }: DiCheCosa, participio: "pagat" | "consegnat" | "inviat") {
  const quali = (interi: boolean) => iMesi(mesi.filter((m) => m.intero === interi), oggi);
  const [interi, acconti] = [quali(true), quali(false)];
  const tanti = interi !== "" && acconti !== "";
  let cosa = interi ? `il canone di ${interi}` : `un acconto per il canone di ${acconti}`;
  if (tanti) cosa += ` e un acconto per ${acconti}`;
  const casa = `${via} ${civico}${interno ? `, int. ${interno},` : ""}`;
  return { tanti, acconto: interi === "", testo: `${cosa} di ${casa} ${tanti ? "sono" : "è"} ${participio}${tanti ? "i" : "o"}` };
}
const DOVE_SI_LEGGE = "La cifra e la ricevuta sono in Connetto.";
const conLePuntiDue = (testo: string, poi: string | null) => maiuscola(poi ? `${testo}: ${poi}.` : `${testo}.`);
const inSms = (testo: string, poi: string | null) => `Connetto: ${testo}.${poi ? ` ${maiuscola(poi)}.` : ""}`;

// «comeLoRiceve» è null, solo il fatto: a chi ha pagato, e a chi riceve quando non può ancora ritirarlo (incasso.server.ts).
// «entra»: il giorno in cui comincia l'affitto di chi ha pagato prima con un bonifico (sessione 7b): fino ad allora in Connetto
// la casa e la ricevuta non le vede.
// «soloUnaParte»: il resto di quei mesi è già arrivato sul conto di chi riceve (sessione 7e): in agenzia non c'è tutto il canone.
export function avvisoDelPagamento(a: DiCheCosa & { comeLoRiceve: ComeLoRiceve | null; soloUnaParte?: boolean; entra?: string | null }): Avviso {
  const { tanti, acconto, testo } = ilFatto(a, "pagat");
  const arriva = tanti ? "arriveranno" : "arriverà";
  const come = { "in-agenzia": `puoi ritirar${tanti ? "li" : "lo"} in agenzia`, "con-bonifico": `ti ${arriva} con bonifico`, "bonifico-alla-societa": `${arriva} con bonifico` };
  const laParte = { "in-agenzia": "in agenzia puoi ritirare la parte pagata a ƎE", "con-bonifico": "la parte pagata a ƎE ti arriverà con bonifico", "bonifico-alla-societa": "la parte pagata a ƎE arriverà con bonifico" };
  const poi = a.comeLoRiceve && (a.soloUnaParte ? laParte : come)[a.comeLoRiceve];
  const dove = a.entra ? `La cifra e la ricevuta le trovi in Connetto ${dalGiorno(a.entra)}, quando comincia l'affitto: se ti servono prima, chiedile in agenzia.` : DOVE_SI_LEGGE;
  return { oggetto: acconto ? "Acconto pagato" : "Canone pagato", email: `${conLePuntiDue(testo, poi)}\n${dove}`, sms: inSms(testo, poi) };
}

// Dopo il «Ricevuto» di chi riceve il canone sul suo conto (sessione 7e; scelta L del ticket del pezzo 7): lo stesso fatto. ƎE non ha
// dato ricevute, e chi non abita più lì, o non ancora, in Connetto non lo legge.
export function avvisoDellArrivo(a: DiCheCosa & { loLegge: boolean }): Avviso {
  const { acconto, testo } = ilFatto(a, "pagat");
  return { oggetto: acconto ? "Acconto pagato" : "Canone pagato", email: `${maiuscola(testo)}.${a.loLegge ? "\nLa cifra e chi l'ha confermata sono in Connetto." : ""}`, sms: inSms(testo, null) };
}

// La contabile di chi abita (sessione 7h; scelta L): solo a chi deve confermare. Dice che cosa fare quando i soldi si vedono, non che ci sono.
export function avvisoDellaContabile(a: DiCheCosa): Avviso {
  const { via, civico, interno, mesi, oggi } = a;
  const cosa = `una contabile per il canone di ${iMesi(mesi, oggi)} di ${via} ${civico}${interno ? `, int. ${interno}` : ""}`;
  return {
    oggetto: "Contabile da confermare",
    email: `In Connetto c'è ${cosa}.\nDice che il bonifico è partito, non che è arrivato. Quando vedi i soldi sul conto, premi «Ricevuto» in Connetto.`,
    // Senza virgolette basse, come per il bonifico di ƎE.
    sms: `Connetto: c'è ${cosa}. Quando vedi i soldi sul conto, confermalo in Connetto.`,
  };
}

// Con un bonifico (sessione 6e) i soldi sono partiti, non ancora arrivati: «inviato», e che cosa fare quando si vedono.
// Chi ha dato la delega non ci legge chi ha ritirato, che è una terza persona: lo legge in Connetto. Se non l'ha data lui, sa
// subito che cosa fare.
export function avvisoDellaConsegna(a: DiCheCosa & { mezzo: MezzoDellaConsegna; perDelega: boolean }): Avviso {
  if (a.mezzo === "bonifico") return avvisoDelBonifico(a);
  const { tanti, acconto, testo } = ilFatto(a, "consegnat");
  const oggetto = acconto ? "Acconto consegnato" : "Canone consegnato";
  if (!a.perDelega) {
    const poi = tanti ? "li hai ritirati in agenzia" : "l'hai ritirato in agenzia";
    return { oggetto, email: `${conLePuntiDue(testo, poi)}\n${DOVE_SI_LEGGE}`, sms: inSms(testo, poi) };
  }
  const poi = `${tanti ? "li ha ritirati" : "l'ha ritirato"} in agenzia chi ha la tua delega`;
  return {
    oggetto,
    email: `${conLePuntiDue(testo, poi)}\nChi ${tanti ? "li ha ritirati" : "l'ha ritirato"}, la cifra e la ricevuta sono in Connetto. Se non hai dato una delega, chiama l'agenzia.`,
    // Più corto dell'email: con un indirizzo normale sta in un SMS solo (160 lettere).
    sms: `${inSms(`${testo} in agenzia a chi ha la tua delega`, null)} Se non l'hai data, chiama l'agenzia.`,
  };
}

function avvisoDelBonifico(a: DiCheCosa): Avviso {
  const { tanti, acconto, testo } = ilFatto(a, "inviat");
  return {
    oggetto: acconto ? "Acconto inviato" : "Canone inviato",
    email: `${conLePuntiDue(`${testo} con bonifico`, `di solito ${tanti ? "arrivano" : "arriva"} entro il giorno lavorativo dopo`)}\nQuando vedi il bonifico sul conto, premi «Ricevuto» in Connetto: lì trovi anche la cifra e la contabile.`,
    // Senza virgolette basse: non sono nell'alfabeto degli SMS, e ne servirebbero due.
    sms: inSms(`${testo} con bonifico`, "quando lo vedi sul conto, confermalo in Connetto"),
  };
}
