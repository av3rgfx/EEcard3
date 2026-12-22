import type { CasaDelCliente, LeCaseDelCliente, SocietaDelCliente } from "../guardiano/case-del-cliente.server.ts";
import { affittoFinito, alGiorno, dalGiorno, delGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve } from "../lavoro/chi-e-dove.ts";
import { fraseDellaCorrezione } from "../lavoro/correzione.ts";
import { euro } from "../lavoro/importi.ts";
import { inElenco, passaDaEE } from "../lavoro/incarico.ts";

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
  // «Corretto da ƎE il 3 febbraio: prima era 910,00 €.» (sessione 5a).
  corretto: string | null;
  nota: string | null;
  // «Hai già pagato?», dopo la scadenza.
  giaPagato: string | null;
  dove: { testo: string; orari: string | null; inAgenzia: boolean } | null;
  consegna: string | null;
  chiFaCosa: { nome: string; righe: string[] }[];
};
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
const conIlPunto = (frase: string) => (frase.endsWith(".") ? frase : `${frase}.`);
const meseDi = (giorno: string) => maiuscola(nomeDelMese.format(aMezzogiorno(giorno)));
const meseEAnno = (giorno: string) => `${meseDi(giorno)} ${giorno.slice(0, 4)}`;
// «venerdì 5», «lunedì 1°»; «il 5», «il 1°», «l'8», «l'11».
const numero = (giorno: string) => (giorno.endsWith("-01") ? "1°" : String(Number(giorno.slice(8))));
const conIlNome = (giorno: string) => `${nomeDelGiorno.format(aMezzogiorno(giorno))} ${numero(giorno)}`;
const conArticolo = (giorno: string) => (/-(08|11)$/.test(giorno) ? `l'${numero(giorno)}` : `il ${numero(giorno)}`);

type Stato = "nessun-affitto" | "da-cominciare" | "senza-canone" | "da-pagare" | "non-pagato";
function statoDi(casa: CasaDelCliente, oggi: string): Stato {
  if (!casa.affitto) return "nessun-affitto";
  if (!casa.affitto.cominciato) return "da-cominciare";
  if (!casa.affitto.mese) return "senza-canone";
  return oggi <= casa.affitto.mese.scadenza ? "da-pagare" : "non-pagato";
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
  }
}

// La piccola scritta sopra il titolo: quando un canone del mese ancora non c'entra, niente.
function occhielloDi(casa: CasaDelCliente, stato: Stato, oggi: string): string | null {
  if (stato === "nessun-affitto" || stato === "da-cominciare") return null;
  return casa.ruolo === "inquilino" && stato === "da-pagare" ? "Prossimo pagamento" : meseEAnno(oggi);
}

function calmaDi(casa: CasaDelCliente, stato: Stato): string | null {
  if (stato === "senza-canone") return "Se te ne aspetti uno, chiama ƎE.";
  if (casa.ruolo === "inquilino") return null;
  if (stato !== "non-pagato") return NIENTE_DA_FARE;
  const entro = `Era da pagare entro ${conArticolo(casa.affitto?.mese?.scadenza ?? "")}.`;
  const persone = (casa.affitto?.inquilini.length ?? 0) > 1 ? ["agli inquilini", "gli inquilini"] : ["all'inquilino", "l'inquilino"];
  return `${entro} Connetto non manda solleciti ${persone[0] ?? ""}: se serve, è ƎE a sentire ${persone[1] ?? ""}. Non devi fare nulla.`;
}

// «Dove pagare» per l'inquilino (scelta D): dall'incarico firmato. I dati del conto non sono in Connetto fino al pezzo 7.
function doveDi(casa: CasaDelCliente, agenzia: LeCaseDelCliente["agenzia"]): CasaInPagina["dove"] {
  if (casa.ruolo !== "inquilino" || !casa.dove) return null;
  if (casa.dove === "agenzia") {
    return { testo: `In agenzia, ${agenzia.indirizzo ? `${agenzia.indirizzo}, ` : ""}solo contanti`, orari: agenzia.orari, inAgenzia: true };
  }
  const diChi = casa.dove === "bonifico-ee" ? "ƎE" : casa.aChi?.nome;
  const conto = diChi ? `di ${diChi}` : "della proprietà";
  return {
    testo: `Con bonifico sul conto ${conto}: i dati del bonifico sono nel foglio «Dove si paga» che ti hanno dato in agenzia.`,
    orari: null,
    inAgenzia: false,
  };
}

const giaPagatoDi = (inAgenzia: boolean) =>
  inAgenzia
    ? "Se hai pagato in agenzia e qui non risulta, chiama ƎE: controllano la ricevuta con te."
    : "Se hai fatto il bonifico e qui non risulta, chiama ƎE: controllano con te.";

// La consegna a inizio mese: quanto paga chi abita la casa, spese comprese (scelta dell'utente, 22/12/2026), e il compenso
// senza importo (scelta C). Con il bonifico al proprietario non c'è consegna.
function consegnaDi(casa: CasaDelCliente, totale: string): string | null {
  if (!casa.affitto?.mese || !casa.consegna || !casa.aChi) return null;
  const { lui, nome } = casa.aChi;
  if (casa.consegna.trattenuto) {
    if (!lui) return conIlPunto(`Dopo il pagamento ${totale}, meno il compenso di ƎE, si consegnano a ${nome}`);
    return `Dopo il pagamento ${casa.perLa ? `a ${nome}` : "ti"} arrivano ${totale}, meno il compenso di ƎE.`;
  }
  if (!lui) return conIlPunto(`Dopo il pagamento ${totale} interi si consegnano a ${nome}`);
  return `Dopo il pagamento ${casa.perLa ? `a ${nome}` : "ti"} arrivano ${totale} interi.`;
}

// «Chi fa cosa in questa casa» (scelta G): solo nomi, senza il genere di nessuno. Il termine e il compenso solo a chi
// possiede: all'inquilino il guardiano non li dà.
function chiFaCosa(casa: CasaDelCliente): CasaInPagina["chiFaCosa"] {
  const { proprietari, affitto, aChi, consegna } = casa;
  const diretto = casa.dove !== null && !passaDaEE({ dovePaga: casa.dove });
  const giorni = consegna ? `, entro ${String(consegna.termine)} ${consegna.termine === 1 ? "giorno" : "giorni"} dall'incasso` : "";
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
    ...(consegna ? [{ nome: "Compenso di ƎE", righe: [consegna.trattenuto ? "Si trattiene dal canone" : "Non si trattiene dal canone"] }] : []),
  ].filter((f) => f.righe.length > 0);
}

export function casaInPagina(casa: CasaDelCliente, agenzia: LeCaseDelCliente["agenzia"], oggi: string): CasaInPagina {
  const stato = statoDi(casa, oggi);
  const mese = casa.affitto?.mese ?? null;
  const totale = mese ? euro(mese.canone + mese.oneri) : "";
  const inquilino = casa.ruolo === "inquilino";
  const dove = doveDi(casa, agenzia);
  return {
    id: casa.casaId,
    indirizzo: indirizzoBreve(casa.indirizzo),
    ruolo: casa.ruolo,
    perLa: casa.perLa?.ragioneSociale ?? null,
    occhiello: occhielloDi(casa, stato, oggi),
    titolo: fattoDi(casa, oggi).titolo,
    calma: calmaDi(casa, stato),
    totale: mese && inquilino ? totale : null,
    importi: mese ? [`canone ${euro(mese.canone)}`, ...(mese.oneri > 0 ? [`spese ${euro(mese.oneri)}`] : [])] : [],
    corretto: mese?.corretto ? fraseDellaCorrezione(mese.corretto.il, mese.corretto.prima, mese) : null,
    nota: mese && inquilino && (casa.affitto?.inquilini.length ?? 0) > 1 ? "È l'importo per tutta la casa, non a testa." : null,
    giaPagato: inquilino && stato === "non-pagato" ? giaPagatoDi(dove?.inAgenzia ?? true) : null,
    dove,
    consegna: consegnaDi(casa, totale),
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
              stato: fattoDi(c, oggi).breve,
            })),
          },
        ];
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
    calma: piuDiUna && viste.case.every((c) => c.ruolo === "proprietario" && statoDi(c, oggi) !== "senza-canone") ? NIENTE_DA_FARE : null,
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
