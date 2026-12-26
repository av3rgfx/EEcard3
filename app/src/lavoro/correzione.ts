import { articolato } from "../guardiano/parole.ts";
import { euro, leggiImporto } from "./importi.ts";

// La correzione di canone, oneri e giorno copiati male (pezzo 5, sessione 5a; PRODUCT.md §10.3, «Canone scritto male»):
// come si legge il modulo e come si dice che cosa cambia, le stesse parole per l'operatore e per i clienti. Niente
// database: va anche nel browser, per l'anteprima mentre si scrive.

export type DatiDelCanone = { canone: number; oneri: number; giornoDiScadenza: number };
// «pagato»: quanto è già arrivato per quel mese (sessione 5b).
export type MeseAperto = { mese: string; scadenza: string; canone: number; oneri: number; pagato: number };
export type ErroreDellaCorrezione = "non-valido" | "manca" | "uguale";
export type ErroriDellaCorrezione = Partial<Record<"canone" | "oneri" | "giornoDiScadenza" | "motivo" | "niente", ErroreDellaCorrezione>>;
export const LUNGHEZZA_DEL_MOTIVO = 200;

const importoDi = (campi: Record<string, string>, nome: string) => {
  const letto = leggiImporto((campi[nome] ?? "").slice(0, 200));
  return "centesimi" in letto ? letto.centesimi : null;
};

// Tutti e tre i dati servono: qui un campo vuoto non è «da inserire». Gli oneri a 0 sono un dato.
export function leggiLaCorrezione(campi: Record<string, string>): { dati: DatiDelCanone | null; errori: ErroriDellaCorrezione } {
  const scritto = (campi.giornoDiScadenza ?? "").trim();
  const giorno = /^\d{1,2}$/.test(scritto) ? Number(scritto) : 0;
  const canone = importoDi(campi, "canone");
  const oneri = importoDi(campi, "oneri");
  const errori: ErroriDellaCorrezione = {
    ...(canone ? {} : { canone: "non-valido" }),
    ...(oneri === null ? { oneri: "non-valido" } : {}),
    ...(giorno >= 1 && giorno <= 31 ? {} : { giornoDiScadenza: "non-valido" }),
  };
  return { dati: canone && oneri !== null && Object.keys(errori).length === 0 ? { canone, oneri, giornoDiScadenza: giorno } : null, errori };
}

export const stessiDati = (a: DatiDelCanone, b: DatiDelCanone) =>
  a.canone === b.canone && a.oneri === b.oneri && a.giornoDiScadenza === b.giornoDiScadenza;

// --- Le parole.
type Importi = Pick<DatiDelCanone, "canone" | "oneri">;
const totale = (d: Importi) => euro(d.canone + d.oneri);
const conParola = (oneri: string) => (d: Importi) => `canone ${euro(d.canone)}${d.oneri > 0 ? ` e ${oneri} ${euro(d.oneri)}` : ""}`;
const nomeDelMese = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long" });
export const meseDi = (giorno: string) => nomeDelMese.format(new Date(`${giorno}T00:00:00Z`));
const giornoDi = (data: string) => Number(data.slice(8));
// «il 5», «il 1°», «l'8», «l'11»; con «dal» e «al» lo stesso. Lo spazio serve ad «articolato», che legge «8 febbraio».
const conArticolo = (preposizione: string, giorno: number) => articolato(preposizione, `${giorno === 1 ? "1°" : String(giorno)} `).trim();
export const entroIl = (scadenza: string) => `entro ${conArticolo("il", giornoDi(scadenza))}`;
export const maiuscola = (testo: string) => testo.charAt(0).toUpperCase() + testo.slice(1);

// Ciò che i clienti leggono nel mese (PRODUCT.md §10.3): il giorno e com'era prima. Mai il motivo, né chi.
type Cifre = Pick<MeseAperto, "scadenza" | "canone" | "oneri">;
export function fraseDellaCorrezione(il: string, prima: Cifre, ora: Cifre): string {
  const entro = prima.scadenza === ora.scadenza ? "" : `da pagare entro ${conArticolo("il", giornoDi(prima.scadenza))}`;
  // Se il totale è lo stesso si dice com'era diviso; se non sono cambiate le cifre, solo il giorno.
  const divisione = prima.canone === ora.canone && prima.oneri === ora.oneri ? "" : conParola("spese")(prima);
  const cifra = totale(prima) === totale(ora) ? divisione : totale(prima);
  return `Corretto da ƎE ${conArticolo("il", giornoDi(il))} ${meseDi(il)}: prima era ${[cifra, entro].filter(Boolean).join(", ")}.`;
}

// Un mese già pagato non si corregge; uno pagato in parte sì, finché la cifra giusta non è più bassa di quanto è già
// arrivato (sessione 5b). La stessa regola del database, che decide: mese_si_corregge, migrazione 0024.
const siCorregge = (m: MeseAperto, nuovo: Importi) =>
  m.pagato === 0 || (m.pagato < m.canone + m.oneri && nuovo.canone + nuovo.oneri >= m.pagato);

// La stessa frase prima di salvare, per il mese di oggi: è quello che i clienti vedono. Niente se non è aperto, non si
// corregge o non cambia.
export function fraseNelMese(mesi: readonly MeseAperto[], nuovo: DatiDelCanone, oggi: string): string | null {
  const prima = mesi.find((m) => m.mese.slice(0, 7) === oggi.slice(0, 7));
  if (!prima || !siCorregge(prima, nuovo)) return null;
  const ora = { ...nuovo, scadenza: scadenzaDelMese(prima.mese, nuovo.giornoDiScadenza) };
  if (prima.canone === ora.canone && prima.oneri === ora.oneri && prima.scadenza === ora.scadenza) return null;
  return fraseDellaCorrezione(oggi, prima, ora);
}

// La scadenza di un mese con quel giorno: nei mesi più corti l'ultimo. La stessa regola del lavoro notturno.
export const scadenzaDelMese = (mese: string, giorno: number) => {
  const ultimo = new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)), 0)).getUTCDate();
  return `${mese.slice(0, 8)}${String(Math.min(giorno, ultimo)).padStart(2, "0")}`;
};
export const meseDopo = (mese: string) => new Date(Date.UTC(Number(mese.slice(0, 4)), Number(mese.slice(5, 7)), 1)).toISOString().slice(0, 10);

export type LocazioneAttiva = { dal: string; al: string | null; attivaDal: string };

// I mesi dovuti fino a oggi che non sono ancora aperti: li apre il lavoro notturno, con la stessa regola
// (src/notte/canoni.server.ts; le confronta tests/canone-corretto.test.ts). Corretto il giorno possono essere mesi passati.
export function mesiDaAprire({ dal, al, attivaDal }: LocazioneAttiva, giorno: number, aperti: readonly string[], oggi: string): Pick<MeseAperto, "mese" | "scadenza">[] {
  const mesi: Pick<MeseAperto, "mese" | "scadenza">[] = [];
  for (let mese = `${(dal > attivaDal ? dal : attivaDal).slice(0, 7)}-01`; mese <= oggi; mese = meseDopo(mese)) {
    const scadenza = scadenzaDelMese(mese, giorno);
    if (!aperti.includes(mese) && scadenza > attivaDal && scadenza >= dal && (al === null || scadenza <= al)) mesi.push({ mese, scadenza });
  }
  return mesi;
}

// I mesi «da prima di Connetto» che si possono aggiungere, dal più recente (sessione 5e): l'affitto era già cominciato e la
// scadenza è entro il giorno dell'attivazione, cioè quelli che la regola qui sopra non apre. Decide il database
// (mese_da_prima_valido, migrazione 0026).
export function mesiDaPrima({ dal, al, attivaDal }: LocazioneAttiva, giorno: number, ciSono: readonly string[]): Pick<MeseAperto, "mese" | "scadenza">[] {
  const mesi: Pick<MeseAperto, "mese" | "scadenza">[] = [];
  for (let mese = `${dal.slice(0, 7)}-01`; mese <= attivaDal; mese = meseDopo(mese)) {
    const scadenza = scadenzaDelMese(mese, giorno);
    if (!ciSono.includes(mese) && scadenza <= attivaDal && scadenza >= dal && (al === null || scadenza <= al)) mesi.unshift({ mese, scadenza });
  }
  return mesi;
}

// Il modulo del mese da prima di Connetto: la cifra che manca, divisa come la leggono i clienti. Una delle due può essere 0,
// se manca solo l'altra.
export type ErroriDelMese = { canone?: "non-valido" | "zero"; oneri?: "non-valido" };
export function leggiIlMeseDaPrima(campi: Record<string, string>): { importi: { canone: number; oneri: number } | null; errori: ErroriDelMese } {
  const canone = importoDi(campi, "canone");
  const oneri = importoDi(campi, "oneri");
  const errori: ErroriDelMese = {
    ...(canone === null ? { canone: "non-valido" } : canone === 0 && oneri === 0 ? { canone: "zero" } : {}),
    ...(oneri === null ? { oneri: "non-valido" } : {}),
  };
  return { importi: canone !== null && oneri !== null && canone + oneri > 0 ? { canone, oneri } : null, errori };
}

// L'anteprima prima di salvare, una riga per gruppo di mesi vicini che cambiano allo stesso modo.
export type RigaDellAnteprima = { quando: string; importo: string; entro: string | null };
export function cheCosaCambia({
  mesi,
  nuovo,
  oggi,
  ...locazione
}: LocazioneAttiva & { mesi: readonly MeseAperto[]; nuovo: DatiDelCanone; oggi: string }): RigaDellAnteprima[] {
  const righe: (Omit<RigaDellAnteprima, "quando"> & { mesi: string[]; prima: string; insieme: string })[] = [];
  const daAprire = mesiDaAprire(locazione, nuovo.giornoDiScadenza, mesi.map((m) => m.mese), oggi);
  const tutti = [...mesi.map((m) => ({ ...m, apre: false })), ...daAprire.map((m) => ({ ...m, ...nuovo, pagato: 0, apre: true }))];
  for (const m of tutti.sort((a, b) => a.mese.localeCompare(b.mese))) {
    const scadenza = scadenzaDelMese(m.mese, nuovo.giornoDiScadenza);
    const altraCifra = totale(m) !== totale(nuovo);
    const altraDivisione = m.canone !== nuovo.canone;
    const altroGiorno = scadenza !== m.scadenza;
    const resta = !siCorregge(m, nuovo);
    const pagato = m.pagato >= m.canone + m.oneri;
    const importo = resta
      ? `${totale(m)}${pagato ? "" : `, perché sono già arrivati ${euro(m.pagato)}`}`
      : altraCifra
        ? `da ${totale(m)} a ${totale(nuovo)}${m.pagato > 0 ? `, di cui ${euro(m.pagato)} già arrivati` : ""}`
        : altraDivisione
          ? `${totale(m)} come prima: ${conParola("oneri")(nuovo)}`
          : altroGiorno || m.apre
            ? totale(m)
            : "non cambia";
    const entro = m.apre ? entroIl(scadenza) : altroGiorno && !resta ? `${entroIl(scadenza)}, non più ${conArticolo("il", giornoDi(m.scadenza))}` : null;
    // Le parole davanti all'importo, per un mese solo e per più mesi vicini.
    const [prima, insieme] = m.apre
      ? ["si apre stanotte, ", "si aprono stanotte, "]
      : resta
        ? pagato
          ? ["già pagato, resta di ", "già pagati, restano di "]
          : ["resta di ", "restano di "]
        : ["", ""];
    const vicina = righe.at(-1);
    if (vicina && vicina.importo === importo && vicina.entro === entro && vicina.prima === prima && meseDopo(vicina.mesi.at(-1) ?? "") === m.mese) vicina.mesi.push(m.mese);
    else righe.push({ mesi: [m.mese], importo, entro, prima, insieme });
  }
  // Con un affitto che finisce prima della prossima scadenza non ci sono mesi dopo.
  const prossimo = scadenzaDelMese(meseDopo(oggi), nuovo.giornoDiScadenza);
  const altriMesi = locazione.al === null || prossimo <= locazione.al;
  return [
    ...righe.map(({ mesi: quali, importo, entro, prima, insieme }) => ({
      quando: nomeDeiMesi(quali),
      importo: `${quali.length > 1 ? insieme : prima}${importo}${quali.length > 1 && importo.endsWith("€") ? " al mese" : ""}`,
      entro,
    })),
    ...(altriMesi
      ? [
          {
            quando: "I mesi dopo",
            importo: totale(nuovo),
            entro: nuovo.giornoDiScadenza === 31 ? "entro la fine del mese" : `entro ${conArticolo("il", nuovo.giornoDiScadenza)}`,
          },
        ]
      : []),
  ];
}

// Se i mesi sono uno dopo l'altro: una consegna può averne in mezzo uno che non c'è.
export const diFila = (mesi: readonly string[]) => mesi.every((mese, n) => n === 0 || mese === meseDopo(mesi[n - 1] ?? ""));
export const daA = (primo: string, ultimo: string) => `da ${primo} ${/^a/.test(ultimo) ? "ad" : "a"} ${ultimo}`;
// «Febbraio 2027», «Novembre e dicembre 2026», «Da novembre 2026 a febbraio 2027», «Da febbraio ad aprile 2027»; non di fila,
// «Gennaio 2027, marzo 2027 e aprile 2027».
export function nomeDeiMesi(mesi: readonly string[]): string {
  const [primo = ""] = mesi;
  const ultimo = mesi.at(-1) ?? primo;
  const anno = (m: string) => m.slice(0, 4);
  const conAnno = (m: string) => `${meseDi(m)} ${anno(m)}`;
  if (mesi.length === 1) return maiuscola(conAnno(primo));
  const inizio = anno(primo) === anno(ultimo) ? meseDi(primo) : conAnno(primo);
  if (mesi.length === 2) return maiuscola(`${inizio} e ${conAnno(ultimo)}`);
  return maiuscola(diFila(mesi) ? daA(inizio, conAnno(ultimo)) : `${mesi.slice(0, -1).map(conAnno).join(", ")} e ${conAnno(ultimo)}`);
}

// Dopo «per»: «per marzo», ma «per i mesi da febbraio ad aprile».
export const perIMesi = (nomi: string) => (nomi.startsWith("da ") ? `i mesi ${nomi}` : nomi);

// Lo storico della casa: solo ciò che una correzione ha cambiato, con il totale che leggono i clienti.
export function cambiDellaCorrezione(prima: DatiDelCanone, dopo: DatiDelCanone): string[] {
  const conOneri = prima.oneri > 0 || dopo.oneri > 0;
  return [
    ...(prima.canone === dopo.canone ? [] : [`Canone da ${euro(prima.canone)} a ${euro(dopo.canone)}`]),
    ...(prima.oneri === dopo.oneri ? [] : [`Oneri accessori da ${euro(prima.oneri)} a ${euro(dopo.oneri)}`]),
    ...(conOneri && totale(prima) !== totale(dopo) ? [`In tutto da ${totale(prima)} a ${totale(dopo)} al mese`] : []),
    ...(prima.giornoDiScadenza === dopo.giornoDiScadenza
      ? []
      : [`Giorno entro cui si paga ${conArticolo("dal", prima.giornoDiScadenza)} ${conArticolo("al", dopo.giornoDiScadenza)}`]),
  ];
}

// La conferma dopo aver salvato: che cosa è diverso adesso, con le cifre che leggono i clienti.
export function confermaDellaCorrezione(prima: DatiDelCanone, dopo: DatiDelCanone): string {
  const giorno = `${conArticolo("il", dopo.giornoDiScadenza)}, non più ${conArticolo("il", prima.giornoDiScadenza)}`;
  const altroGiorno = prima.giornoDiScadenza !== dopo.giornoDiScadenza;
  if (prima.canone === dopo.canone && prima.oneri === dopo.oneri) return `Giorno corretto: si paga entro ${giorno}.`;
  const cifra = totale(prima) === totale(dopo) ? `${conParola("oneri")(dopo)}, in tutto ${totale(dopo)} come prima` : `da ${totale(prima)} a ${totale(dopo)} al mese`;
  return `Canone corretto: ${cifra}.${altroGiorno ? ` Si paga entro ${giorno}.` : ""}`;
}

// A chi arriva secondo: chi l'ha appena corretto, e quanto vale adesso.
export const giaCorretto = (chi: string, il: string, ora: DatiDelCanone) =>
  `Intanto ${chi} ha corretto il canone ${conArticolo("il", giornoDi(il))} ${meseDi(il)}: ora è ${totale(ora)} al mese, entro ${conArticolo("il", ora.giornoDiScadenza)}. Qui sotto ci sono i dati nuovi: se non sono ancora giusti, correggili.`;
