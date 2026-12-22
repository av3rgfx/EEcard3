// La tessera digitale com'è detta nelle pagine (PRODUCT.md §10.2, «Tessera»; DESIGN.md, «Accesso, tessera e situazioni
// comuni»). Niente database: va anche nel browser. Chi la vede lo decide il guardiano (funzione «cliente»).

// Come arriva dal database: l'adesione, il suo codice e, per una società, quando la persona la rappresenta.
export type TesseraLetta = {
  codice: string;
  ruolo: "proprietario" | "inquilino";
  giorno: string;
  // Di una società: quale, con che nome, e se l'adesione l'ha firmata la persona che chiede.
  societaId: string | null;
  ragioneSociale: string | null;
  firmataDaTe: boolean;
  rappresenta: { dal: string | null; al: string | null }[] | null;
};
export type Forma = "femminile" | "maschile" | null;
export type Tessera = {
  codice: string;
  nome: string;
  ruolo: string;
  // Il mese della firma dell'adesione, «ottobre 2026», e il giorno, «22 gennaio 2027».
  da: string;
  firmataIl: string;
  // Di chi è: della persona, o di una società che rappresenta.
  societa: boolean;
};

const mese = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long", year: "numeric" });
const giornoLungo = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
const data = (giorno: string) => new Date(`${giorno}T12:00:00Z`);
export const meseEAnno = (giorno: string) => mese.format(data(giorno));

// Il ruolo nella forma scelta in agenzia; senza forma, senza genere (scelta dell'agente H). Una società è «proprietaria».
const RUOLI = {
  proprietario: { femminile: "proprietaria", maschile: "proprietario", nessuna: "possiede casa" },
  inquilino: { femminile: "inquilina", maschile: "inquilino", nessuna: "in affitto" },
} as const;

export const inPagina = (t: TesseraLetta, chi: { nome: string; cognome: string; forma: Forma }): Tessera => ({
  codice: t.codice,
  nome: t.ragioneSociale ?? `${chi.nome} ${chi.cognome}`,
  ruolo: RUOLI[t.ruolo][t.ragioneSociale ? "femminile" : (chi.forma ?? "nessuna")],
  da: meseEAnno(t.giorno),
  firmataIl: giornoLungo.format(data(t.giorno)).replace(/^1 /, "1° "),
  societa: t.ragioneSociale !== null,
});

// Il benvenuto (scelta I): con la forma «Benvenuta in Connetto» e il saluto; senza, il saluto fa da titolo.
export function benvenuto(nome: string, forma: Forma, tessera: Tessera) {
  const saluto = `Ciao ${nome}, ecco ${tessera.societa ? `la tessera di ${tessera.nome}` : "la tua tessera"}`;
  return forma === null
    ? { titolo: saluto, saluto: null }
    : { titolo: forma === "femminile" ? "Benvenuta in Connetto" : "Benvenuto in Connetto", saluto };
}

// Il codice di una tessera scritto in «Trova cliente o casa», con o senza trattini, spazi e «EE»: «EE-7730-15»,
// «ee773015», «7730 15». Nella forma con cui è salvato, o null se il testo non è un codice di tessera. Le sole cifre
// devono essere sei: un numero più lungo è un cellulare o una partita IVA.
export function codiceDellaTesseraCercato(testo: string): string | null {
  const cifre = /^(?:[eEƎǝ]{2})?(\d{4})(\d{2})$/.exec(testo.replace(/[\s.\-–—]/g, ""));
  return cifre ? `EE-${cifre[1] ?? ""}-${cifre[2] ?? ""}` : null;
}

// --- Il nome sulla tessera (DESIGN.md, «Nome lungo sulla tessera»): intero, in due righe al massimo; se non ci sta i
// caratteri si rimpiccioliscono un poco alla volta. Le larghezze delle lettere sono quelle di Manrope 700, misurate nel
// file del carattere e arrotondate per eccesso, così il conto si fa sul server e la pagina non si muove dopo. In centesimi
// della larghezza della tessera (cqw): vale uguale per quella grande e per la miniatura.
const PIU_GRANDE = 7;
const PASSO = 0.25;
const PIU_PICCOLO = 1;
const larghezzaDellaLettera = (lettera: string) => {
  if (" 'ilIjìÌ’.,·".includes(lettera)) return 0.3;
  if ("frłt/1()-".includes(lettera)) return 0.45;
  if ("wmMW".includes(lettera)) return 0.98;
  return lettera === lettera.toLowerCase() ? 0.64 : 0.77;
};
const larghezzaDi = (testo: string) => Array.from(testo).reduce((somma, lettera) => somma + larghezzaDellaLettera(lettera), 0);

export function misuraDelNome(nome: string, larghezza: number): number {
  const parole = nome.split(/\s+/).map(larghezzaDi);
  for (let misura = PIU_GRANDE; misura > PIU_PICCOLO; misura -= PASSO) {
    const posto = larghezza / misura;
    let righe = 1;
    let occupato = 0;
    for (const parola of parole) {
      const conQuesta = occupato === 0 ? parola : occupato + 0.3 + parola;
      if (conQuesta <= posto) occupato = conQuesta;
      else {
        righe += 1;
        occupato = parola;
      }
    }
    if (righe <= 2 && parole.every((parola) => parola <= posto)) return misura;
  }
  return PIU_PICCOLO;
}
