import { useState, type ReactNode } from "react";
import { Form, Link } from "react-router";
import { campoDiTesto, filaDelFoglio, Numero, pallino, principaleNelFoglio, Riquadro, scelta, secondarioNelFoglio, spentoNelFoglio, useFuocoSullErrore } from "../componenti.tsx";
import { dalGiorno, giornoConIlPrimo, ilGiorno } from "../guardiano/parole.ts";
import { Icona } from "../icone.tsx";
import { paginaDellArrivo, soldiPerEE } from "./arrivo.ts";
import type { AffittoDaRicevere } from "./arrivo.server.ts";
import { paginaDelBonifico } from "./bonifico.ts";
import { CampiDellaRegola, Scelte } from "./campi-dell-incarico.tsx";
import { data as giorno, indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { valoreScritto, type ImportiDelMese, type RegolaDalModulo } from "./compenso.ts";
import { COME_ARRIVA_IL_FOGLIO, COME_ARRIVA_L_INFORMATIVA, type ComeArrivaIlFoglio, type ComeArrivaLInformativa, type ErroriDiComeArriva, type ModuloDiComeArriva } from "./conto.ts";
import { paginaDellaConsegna, type DaConsegnareInElenco } from "./consegna.ts";
import { nomeDeiMesi } from "./correzione.ts";
import { DisegnoDellaCasa } from "./disegno-della-casa.tsx";
import { CambiaLaPreferenza, IN_CHE_MODO } from "./foglio-della-preferenza.tsx";
import {
  adesioneDellaProprieta,
  chiNonHaFirmato,
  cosaMancaPerAttivare,
  datiDelCanoneInParole,
  datiInParole,
  idDelFirmatario,
  inElenco,
  nomeDelFirmatario,
  passaDaEE,
  percheSpento,
  siCopianoDalContratto,
  type DatoDelCanone,
  type DovePaga,
  type Firma,
  type Firmatario,
  type StatoDellIncarico,
} from "./incarico.ts";
import { euro } from "./importi.ts";
import { entroQuando } from "./incasso.ts";
import type { AffittoDaPagare, DaIncassare } from "./incasso.server.ts";
import type { ErroriDellaFirma, ErroriDellIncarico, ModuloDellIncarico } from "./incarico.server.ts";

// «Da chiudere con … per …» nella pagina della persona (DESIGN.md, «Al banco», 27/10 e 21/12/2026; scelte dell'agente
// A–D, F, G, J e M del pezzo 3): finché c'è una casa da attivare, e il giorno in cui si attiva (la visita continua con
// informativa e accesso), una carta per casa, le cose numerate nell'ordine della visita con «Adesso:» in cima; ciò che
// c'è già è spuntato. 1. incarico, 2. adesione, 3. informativa, 4. accesso, con «Crea l'account» (sessione 3c, scelta
// H). Per una società il gruppo «Per Glicini Immobiliare S.r.l. · firmi come rappresentante, …» con incarico e adesione
// della società; sotto, le cose della persona. Per l'inquilino (sessione 3c, proposta 3) una carta per casa con 1.
// «Dove si paga», 2. informativa, 3. adesione gratuita, se la vuole, 4. accesso. Le regole sono in incarico.server.ts,
// adesione.server.ts, inquilino.server.ts e account-al-banco.server.ts: qui solo la forma.

export type CasaAlBanco = {
  casaId: string;
  casa: string;
  // Attivata oggi: la carta resta fino a sera, con «attiva da oggi».
  attiva: boolean;
  // I dati del canone che mancano nella locazione: senza, la casa non si attiva (sessione 4a).
  datiMancanti: DatoDelCanone[];
  // Canone e spese, se sono già scritti: il conto del compenso è quello di questa casa.
  mese: ImportiDelMese | null;
  perLaSocieta: { societaId: string; ragioneSociale: string; controllo: string } | null;
  stato: StatoDellIncarico;
};

// La persona al banco, come la usano le carte.
export type PersonaAlBanco = {
  id: string;
  nome: string;
  cognome: string;
  conAccount: boolean;
  forma: "femminile" | "maschile" | null;
  informativa: string | null;
  informativaCome: ComeArrivaLInformativa | null;
  // Senza adesione nessun account (sessione 3c): la sua, o della società che rappresenta oggi.
  puoAvereAccount: boolean;
  accountCreatoIl: string | null;
  adesioneDaInquilino: string | null;
};

// La casa di cui la persona è inquilina, con «Dove si paga» (sessione 3c): «manca» dice perché non si stampa ancora.
export type CasaDellInquilinoAlBanco = {
  casaId: string;
  casa: string;
  dovePaga: string | null;
  manca: string | null;
  // Come è arrivato il foglio, o perché manca (sessione 7d): «conto» è l'identificativo del conto scritto sul foglio, «finale» le sue
  // ultime cifre; «cambiatoIl» se il foglio che ha in mano è di prima.
  consegnatoIl: string | null;
  come: ComeArrivaIlFoglio | null;
  conto: string | null;
  finale: string | null;
  cambiatoIl: string | null;
  // Con il bonifico, l'IBAN non è ancora in Connetto: sul foglio c'è una riga da scrivere a mano.
  ibanManca: boolean;
  // Il conto è cambiato mentre lo si consegnava: il foglio stampato è vecchio.
  daRistampare: boolean;
};

export type CampiDellaFirma = { fonte: string; giorno: string; portato: string; deleghe: { personaId: string; del: string; controllata: boolean }[] };
export type RispostaDellIncarico =
  | { casaId: string; tipo: "salva"; esito: "errori"; errori: ErroriDellIncarico; campi: ModuloDellIncarico }
  | { casaId: string; tipo: "salva"; esito: "bloccato" | "casa-attiva" }
  | { casaId: string; tipo: "firma"; esito: "errori"; errori: ErroriDellaFirma; campi: CampiDellaFirma }
  | {
      casaId: string;
      tipo: "firma";
      esito: "dati-mancanti" | "dati-cambiati" | "non-proprietario" | "non-rappresenta" | "casa-attiva";
      campi: CampiDellaFirma;
    }
  | { casaId: string; tipo: "adesione"; esito: "non-proprietario" | "non-rappresenta" | "casa-attiva" }
  | { casaId: string; tipo: "dove-si-paga"; esito: "incarico-non-firmato" | "non-inquilino" }
  | { casaId: string; tipo: "dove-si-paga" | "informativa"; esito: "errori"; errori: ErroriDiComeArriva; campi: ModuloDiComeArriva }
  | { casaId: string; tipo: "adesione-inquilino"; esito: "non-inquilino" };

// Quelli della regola del compenso (come, valore, iva) li dice CampiDellaRegola.
const ERRORI_DEI_DATI: Record<Exclude<keyof ModuloDellIncarico, keyof RegolaDalModulo>, string> = {
  termine: "Scrivi un numero di giorni da 1 a 60.",
  parziali: "Scegli una delle due risposte.",
  compenso: "Scegli una delle due risposte.",
  dove: "Scegli uno dei tre modi.",
  indicata: "Scegli uno dei proprietari di oggi.",
  numero: "Scegli una delle due risposte.",
  preferenza: "Scegli una delle due risposte.",
};
const ERRORI_DEL_GIORNO: Record<NonNullable<ErroriDellaFirma["giorno"]>, string> = {
  manca: "Scrivi il giorno scritto sul foglio firmato.",
  "non-valida": "Scrivi il giorno come sul foglio, per esempio 21/01/2027.",
  "dopo-oggi": "Il giorno della firma non può essere dopo oggi.",
  "prima-dei-dati": "Il foglio è firmato prima dei dati che porta: controlla il giorno.",
};
const ERRORI_DELLA_DELEGA: Record<NonNullable<ErroriDellaFirma["delega"]>, string> = {
  manca: "Scrivi la data della delega.",
  "non-valida": "Scrivi la data della delega, per esempio 18/01/2027.",
  "dopo-la-firma": "La delega è datata dopo la firma: controlla la data.",
  "non-controllata": "Spunta «Delega controllata» dopo averla letta.",
};

// «Firmato il 21/01/2027, al banco» / «Firmato per delega da Marta Ferri il …» / «… foglio riportato da …».
function firmaInParole(f: Firma, perUnAltro: boolean): string {
  const da = perUnAltro ? (f.delegaDel ? ` per delega da ${f.firmataDa}` : ` da ${f.firmataDa}`) : "";
  const dove = f.fonte === "banco" ? "al banco" : f.portatoDa ? `su un foglio riportato da ${f.portatoDa}` : "su un foglio riportato";
  return `Firmato${da} il ${giorno(f.giorno)}, ${dove}`;
}

// I pulsanti dei fogli, che qui vanno a capo: «Firmato da Andrea Conti per Glicini Immobiliare S.r.l.» non sta in una riga
// del telefono.
// Anche dentro un nome o una ragione sociale senza spazi (fine del pezzo 3, dati limite).
const aCapo = (classi: string) => classi.replace("laterale:whitespace-nowrap", "wrap-anywhere");

// Per la forma scelta dalla persona; senza, un testo senza genere (scelta Q).
const ADESIONE_PER_FORMA = { femminile: "Adesione da proprietaria", maschile: "Adesione da proprietario", nessuna: "Adesione già firmata" };

// L'adesione per questa casa (scelte F e J): la propria, firmata oggi o già prima («vale anche per questa casa»); o
// quella di un altro proprietario, che basta per attivare la casa. Senza nessuna, da firmare.
function adesioneInParole(
  mio: Firmatario,
  firmatari: readonly Firmatario[],
  forma: "femminile" | "maschile" | null,
  oggi: string,
): { fatta: boolean; testo: string } {
  const a = mio.adesione;
  if (a) {
    if (a.giorno === oggi)
      return { fatta: true, testo: mio.tipo === "societa" ? `Firmata da ${a.firmataDa} il ${giorno(a.giorno)}, al banco` : `Firmata il ${giorno(a.giorno)}, al banco` };
    const di = mio.tipo === "societa" ? "Adesione della società" : ADESIONE_PER_FORMA[forma ?? "nessuna"];
    return { fatta: true, testo: `${di}: attiva dal ${giornoConIlPrimo(a.giorno)}, vale anche per questa casa.` };
  }
  const altra = adesioneDellaProprieta(firmatari);
  if (altra?.adesione)
    return { fatta: true, testo: `Per questa casa basta quella di ${nomeDelFirmatario(altra)}, attiva dal ${giornoConIlPrimo(altra.adesione.giorno)}.` };
  return { fatta: false, testo: "Si stampa il foglio, separato dall'incarico, e si fa firmare." };
}

export function DaChiudere({
  persona,
  casa,
  oggi,
  risposta,
  occupato,
}: {
  persona: PersonaAlBanco;
  casa: CasaAlBanco;
  oggi: string;
  risposta: RispostaDellIncarico | null;
  occupato: boolean;
}) {
  const { stato, perLaSocieta } = casa;
  const nomeIntero = `${persona.nome} ${persona.cognome}`;
  const mio = perLaSocieta
    ? stato.firmatari.find((f) => f.tipo === "societa" && f.societaId === perLaSocieta.societaId)
    : stato.firmatari.find((f) => f.tipo === "persona" && f.personaId === persona.id);
  if (!mio) return null;
  const id = `da-chiudere-${casa.casaId}${perLaSocieta ? `-${perLaSocieta.societaId}` : ""}`;
  const incarico = `Incarico di gestione per ${casa.casa}`;
  const adesione = adesioneInParole(mio, stato.firmatari, persona.forma, oggi);
  // Le cose della visita, numerate: incarico, adesione, informativa e accesso.
  const cose = [
    { chiave: "incarico", nome: incarico, fatta: Boolean(mio.firma) },
    { chiave: "adesione", nome: `Adesione di ${nomeDelFirmatario(mio)}`, fatta: adesione.fatta },
    { chiave: "informativa", nome: "Informativa", fatta: persona.informativa !== null },
    { chiave: "accesso", nome: "Accesso", fatta: persona.conAccount },
  ];
  const fatte = cose.filter((c) => c.fatta).length;
  const adesso = cose.findIndex((c) => !c.fatta);
  const laMia = risposta?.casaId === casa.casaId ? risposta : null;
  // Per attivare la casa manca anche altro, oltre ai dati del canone: una firma dell'incarico o l'adesione della proprietà.
  const mancanoFirme = chiNonHaFirmato(stato).length > 0 || !adesioneDellaProprieta(stato.firmatari);
  const primeDue = (
    <>
      <ElementoDellIncarico persona={persona} nomeIntero={nomeIntero} casa={casa} mio={mio} risposta={laMia} occupato={occupato} prefisso={id} />
      <ElementoDellAdesione
        persona={persona}
        nomeIntero={nomeIntero}
        casa={casa}
        mio={mio}
        adesione={adesione}
        principale={adesso === 1}
        risposta={laMia?.tipo === "adesione" ? laMia : null}
        occupato={occupato}
        prefisso={id}
      />
    </>
  );

  return (
    <section aria-labelledby={`${id}-titolo`} className="flex flex-col gap-4 rounded-carta bg-carta p-6 shadow-carta">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-titolo`} className="text-sezione wrap-anywhere">
          Da chiudere con {nomeIntero} per {casa.casa}
        </h2>
        <p className="text-secondario text-testo-secondario">
          {fatte} di {cose.length} fatte{casa.attiva ? " · la casa è attiva da oggi" : ""}
        </p>
      </div>
      {adesso >= 0 ? (
        <p className="rounded-interno bg-accento-fondo px-4 py-3 text-base font-forte wrap-anywhere">
          Adesso: {adesso + 1}. {cose[adesso]?.nome}
        </p>
      ) : (
        <p className="rounded-interno bg-tenue px-4 py-3 text-base wrap-anywhere">
          {casa.attiva
            ? `Qui è tutto fatto. ${casa.casa} è attiva da oggi.`
            : // I dati del canone li dice, uno per uno, la nota qui sotto: qui solo la firma o l'adesione che manca.
              `Qui è tutto fatto.${mancanoFirme ? ` Per attivare la casa ${cosaMancaPerAttivare(stato.firmatari, [])}.` : ""}`}
        </p>
      )}
      {/* I dati del canone non sono una cosa da firmare: stanno nella locazione, ma senza la casa non si attiva (4a). */}
      {!casa.attiva && casa.datiMancanti.length > 0 && (
        <p className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere">
          Per attivare la casa {datiDelCanoneInParole(casa.datiMancanti, mancanoFirme)}: {siCopianoDalContratto(casa.datiMancanti)}.{" "}
          <Link to={`/lavoro/case/${casa.casaId}?foglio=locazione&campo=${casa.datiMancanti[0] ?? ""}`} className="font-forte underline underline-offset-4">
            Completa la locazione
          </Link>
          .
        </p>
      )}
      {perLaSocieta ? (
        <div className="flex flex-col gap-3 rounded-interno border border-linea p-4">
          <h3 className="text-base font-forte wrap-anywhere">
            Per {perLaSocieta.ragioneSociale} · firmi come rappresentante, {perLaSocieta.controllo}
          </h3>
          <ol className="flex flex-col gap-4">{primeDue}</ol>
        </div>
      ) : (
        <ol className="flex flex-col gap-4">{primeDue}</ol>
      )}
      <ol className="flex flex-col gap-4" start={3}>
        <ElementoDellInformativa n={3} persona={persona} casaId={casa.casaId} prefisso={id} oggi={oggi} principale={adesso === 2} risposta={risposta} occupato={occupato} />
        <ElementoDellAccesso n={4} persona={persona} oggi={oggi} principale={adesso === 3} />
      </ol>
    </section>
  );
}

// 4. Accesso (scelta H): spuntato se l'account c'è; altrimenti «Crea l'account», solo con un'adesione (PRODUCT.md §12,
// 21/12/2026). Il foglio si apre con l'indirizzo (?foglio=account), come il cambio di email e cellulare.
function ElementoDellAccesso({ n, persona, oggi, principale }: { n: number; persona: PersonaAlBanco; oggi: string; principale: boolean }) {
  const testo = persona.conAccount
    ? persona.accountCreatoIl === oggi
      ? "Account creato oggi, al banco: entra con un codice."
      : "L'account c'è già."
    : persona.puoAvereAccount
      ? "Con un documento d'identità e l'email o il cellulare: il codice arriva lì e te lo legge."
      : "Senza adesione niente account: nasce dopo la firma dell'adesione.";
  return (
    <li className="flex flex-col gap-4 border-t border-linea-leggera pt-4">
      <div className="flex items-start gap-3">
        <Numero n={n} fatta={persona.conAccount} />
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-forte">
            <span className="sr-only">{n}. </span>Accesso
          </span>
          <span className="text-secondario text-testo-secondario">{testo}</span>
        </span>
      </div>
      {!persona.conAccount && persona.puoAvereAccount && (
        <Link
          to={`/lavoro/persone/${persona.id}?foglio=account`}
          preventScrollReset
          data-apre="account"
          className={`${aCapo(principale ? principaleNelFoglio : secondarioNelFoglio)} flex w-full items-center justify-center laterale:w-auto laterale:self-start`}
        >
          Crea l&apos;account
        </Link>
      )}
    </li>
  );
}

// Come è arrivato un foglio a chi non passa in agenzia (sessione 7d): «al banco» solo se è vero. Il giorno è quello in cui è partito, o
// in cui è stato dato a mano.
const COM_E_ARRIVATO: Record<ComeArrivaLInformativa, (il: string, femminile: boolean) => string> = {
  "in-agenzia": (il, f) => `Consegnat${f ? "a" : "o"} ${il}, al banco`,
  raccomandata: (il, f) => `Mandat${f ? "a" : "o"} con raccomandata ${il}`,
  "a-mano": (il, f) => `Dat${f ? "a" : "o"} a mano ${il}, fuori dall'agenzia`,
  email: (il, f) => `Mandat${f ? "a" : "o"} per email ${il}`,
};
export const comEArrivato = (come: ComeArrivaLInformativa | null, quando: string, femminile = false) => COM_E_ARRIVATO[come ?? "in-agenzia"](`il ${giorno(quando)}`, femminile);

const IN_CHE_ALTRO_MODO: Record<Exclude<ComeArrivaLInformativa, "in-agenzia">, string> = { raccomandata: "Con raccomandata", "a-mano": "A mano, fuori dall'agenzia", email: "Per email" };
const ERRORI_DI_QUANDO: Record<NonNullable<ErroriDiComeArriva["giorno"]>, string> = {
  manca: "Scrivi che giorno.",
  "non-valida": "Scrivi il giorno, per esempio 21/01/2027.",
  "dopo-oggi": "Il giorno non può essere dopo oggi.",
  "prima-del-conto": "Quel giorno il conto era un altro: il foglio di allora non vale più. Ristampalo e segnalo quando parte.",
};

// «Comunicato in un altro modo» (sessione 7d; decisione dell'utente del 26/12/2026: chi abita può non venire mai): chiuso finché non
// serve, sotto «Consegnato in agenzia». Come, e che giorno; chi lo segna resta scritto da sé.
function InUnAltroModo({
  prefisso,
  intento,
  casaId,
  conto = "",
  modi,
  aiuto,
  nome,
  oggi,
  risposta,
  occupato,
}: {
  prefisso: string;
  intento: "dove-si-paga-consegna" | "informativa-consegna";
  casaId: string;
  conto?: string;
  modi: readonly Exclude<ComeArrivaLInformativa, "in-agenzia">[];
  aiuto: string;
  nome: string;
  oggi: string;
  risposta: Extract<RispostaDellIncarico, { errori: ErroriDiComeArriva; tipo: "dove-si-paga" | "informativa" }> | null;
  occupato: boolean;
}) {
  const modulo = useFuocoSullErrore(risposta);
  const errori = risposta?.errori ?? {};
  const quando = errori.giorno ? ERRORI_DI_QUANDO[errori.giorno] : null;
  return (
    <details open={risposta !== null} className="group">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-forte text-rame underline-offset-4 hover:underline">
        <Icona nome="avanti" className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        <span>
          Comunicat{intento === "informativa-consegna" ? "a" : "o"} in un altro modo<span className="sr-only">: {nome}</span>
        </span>
      </summary>
      <Form ref={modulo} method="post" preventScrollReset className="flex flex-col gap-4 pt-2 pb-1" aria-label={`${nome}, comunicato in un altro modo`}>
        <input type="hidden" name="intento" value={intento} />
        <input type="hidden" name="casa" value={casaId} />
        <input type="hidden" name="conto" value={conto} />
        <Scelte
          nome="arrivo"
          legenda="Come"
          scelte={modi.map((m) => [m, IN_CHE_ALTRO_MODO[m]] as const)}
          scelto={risposta?.campi.come ?? ""}
          errore={errori.come ? "Scegli come." : null}
          aiuto={aiuto}
          prefisso={prefisso}
        />
        <div className="flex flex-col gap-2">
          <label htmlFor={`${prefisso}-giorno`} className="text-base font-forte">
            Che giorno
          </label>
          <input
            id={`${prefisso}-giorno`}
            name="giorno"
            type="date"
            max={oggi}
            defaultValue={risposta?.campi.giorno ?? ""}
            autoComplete="off"
            aria-invalid={quando ? true : undefined}
            aria-describedby={quando ? `${prefisso}-giorno-errore` : undefined}
            className={`${campoDiTesto} max-w-60`}
          />
          {quando && (
            <p id={`${prefisso}-giorno-errore`} className="text-secondario font-forte text-ambra">
              {quando}
            </p>
          )}
        </div>
        <button type="submit" disabled={occupato} className={`${aCapo(secondarioNelFoglio)} laterale:w-auto laterale:self-start`}>
          Segna che è {intento === "informativa-consegna" ? "arrivata" : "arrivato"} così
        </button>
      </Form>
    </details>
  );
}
const FUORI_DALL_AGENZIA = COME_ARRIVA_IL_FOGLIO.filter((m) => m !== "in-agenzia");
const FUORI_DALL_AGENZIA_O_PER_EMAIL = COME_ARRIVA_L_INFORMATIVA.filter((m) => m !== "in-agenzia");

// Per la forma scelta dalla persona; senza, un testo senza genere (scelta Q).
const ADESIONE_DA_INQUILINO = { femminile: "Adesione da inquilina", maschile: "Adesione da inquilino", nessuna: "Adesione gratuita" };

// «Da chiudere con … per …» dell'inquilino (proposta 3): una carta per casa finché «Dove si paga» della versione in
// vigore dell'incarico non è consegnato, e il giorno della consegna fino a sera. La casa non aspetta l'inquilino: senza
// adesione resta attiva, e l'account non nasce.
export function DaChiudereDaInquilino({
  persona,
  casa,
  oggi,
  risposta,
  occupato,
  principale,
}: {
  persona: PersonaAlBanco;
  casa: CasaDellInquilinoAlBanco;
  oggi: string;
  risposta: RispostaDellIncarico | null;
  occupato: boolean;
  // Falso quando in cima c'è già un mese da incassare: un solo pulsante arancione per pagina.
  principale: boolean;
}) {
  const nomeIntero = `${persona.nome} ${persona.cognome}`;
  const id = `da-chiudere-inquilino-${casa.casaId}`;
  const nomeDellAdesione = `${ADESIONE_DA_INQUILINO[persona.forma ?? "nessuna"]}, se la vuole`;
  const cose = [
    { chiave: "dove-si-paga", nome: `«Dove si paga» per ${casa.casa}`, fatta: casa.consegnatoIl !== null },
    { chiave: "informativa", nome: "Informativa", fatta: persona.informativa !== null },
    { chiave: "adesione", nome: nomeDellAdesione, fatta: persona.adesioneDaInquilino !== null },
    { chiave: "accesso", nome: "Accesso", fatta: persona.conAccount },
  ];
  const fatte = cose.filter((c) => c.fatta).length;
  const adesso = cose.findIndex((c) => !c.fatta);
  const laMia = risposta?.casaId === casa.casaId ? risposta : null;
  const erroreDelDove = casa.daRistampare
    ? "Il conto è cambiato mentre consegnavi: il foglio che hai stampato non vale più. Stampa quello nuovo e consegna quello."
    : laMia?.tipo === "dove-si-paga" && laMia.esito !== "errori"
      ? laMia.esito === "incarico-non-firmato"
        ? "L'incarico è cambiato o non è più firmato da tutti: «Dove si paga» non si consegna. Ricarica la pagina."
        : `${nomeIntero} non ha più un affitto in questa casa: ricarica la pagina.`
      : null;
  const erroreDellAdesione = laMia?.tipo === "adesione-inquilino" ? `${nomeIntero} non ha più un affitto in questa casa: ricarica la pagina.` : null;
  const moduloDelDove = useFuocoSullErrore(erroreDelDove && (laMia ?? erroreDelDove));
  const moduloDellAdesione = useFuocoSullErrore(erroreDellAdesione ? laMia : null);
  const adesione = persona.adesioneDaInquilino;
  return (
    <section aria-labelledby={`${id}-titolo`} className="flex flex-col gap-4 rounded-carta bg-carta p-6 shadow-carta">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-titolo`} className="text-sezione wrap-anywhere">
          Da chiudere con {nomeIntero} per {casa.casa}
        </h2>
        <p className="text-secondario text-testo-secondario">
          {fatte} di {cose.length} fatte · in affitto
        </p>
      </div>
      {adesso >= 0 ? (
        <p className="rounded-interno bg-accento-fondo px-4 py-3 text-base font-forte wrap-anywhere">
          Adesso: {adesso + 1}. {cose[adesso]?.nome}
        </p>
      ) : (
        <p className="rounded-interno bg-tenue px-4 py-3 text-base wrap-anywhere">Qui è tutto fatto.</p>
      )}
      <ol className="flex flex-col gap-4">
        <li className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <Numero n={1} fatta={casa.consegnatoIl !== null} />
            <span className="flex min-w-0 flex-col">
              <span className="text-base font-forte wrap-anywhere">
                <span className="sr-only">1. </span>«Dove si paga»
              </span>
              <span className="text-secondario text-testo-secondario wrap-anywhere">
                {casa.consegnatoIl !== null
                  ? `${comEArrivato(casa.come, casa.consegnatoIl)}: ${casa.dovePaga ?? ""}.`
                  : casa.manca === null
                    ? `${casa.cambiatoIl ? `Da ridare: il foglio che ha è di prima, il conto di adesso è del ${giorno(casa.cambiatoIl)}. ` : ""}Dall'incarico firmato: ${casa.dovePaga ?? ""}${casa.finale ? `, che finisce con ${casa.finale}` : ""}. ${
                        casa.ibanManca ? "L'IBAN non è ancora in Connetto: sul foglio si scrive a mano." : "Si stampa e si consegna."
                      }`
                    : `Si stampa quando l'incarico è firmato da tutti: ${casa.manca}.`}
              </span>
            </span>
          </div>
          {casa.consegnatoIl === null && casa.manca === null && (
            <>
            <Form ref={moduloDelDove} method="post" preventScrollReset className="flex flex-col gap-3" aria-label={`«Dove si paga» per ${casa.casa}`}>
              <input type="hidden" name="intento" value="dove-si-paga-consegna" />
              <input type="hidden" name="casa" value={casa.casaId} />
              <input type="hidden" name="conto" value={casa.conto ?? ""} />
              <input type="hidden" name="arrivo" value="in-agenzia" />
              {erroreDelDove && <Riquadro id={`${id}-dove-esito`} testo={erroreDelDove} />}
              <div className={filaDelFoglio}>
                <a
                  href={`/lavoro/persone/${persona.id}/dove-si-paga?casa=${casa.casaId}`}
                  target="_blank"
                  rel="noopener"
                  className={`${aCapo(secondarioNelFoglio)} flex items-center justify-center`}
                >
                  Stampa «Dove si paga»
                </a>
                <button type="submit" disabled={occupato} className={aCapo(principale && adesso === 0 ? principaleNelFoglio : secondarioNelFoglio)}>
                  Consegnato in agenzia
                </button>
              </div>
            </Form>
              <InUnAltroModo
                prefisso={`${id}-dove`}
                intento="dove-si-paga-consegna"
                casaId={casa.casaId}
                conto={casa.conto ?? ""}
                modi={FUORI_DALL_AGENZIA}
                aiuto={casa.conto || casa.ibanManca ? "Mai per email o SMS: chi vuole farsi mandare i bonifici altrui scrive proprio così." : "Per la raccomandata conta il giorno in cui parte."}
                nome={`«Dove si paga» per ${casa.casa}`}
                oggi={oggi}
                risposta={laMia?.tipo === "dove-si-paga" && laMia.esito === "errori" ? laMia : null}
                occupato={occupato}
              />
            </>
          )}
        </li>
        <ElementoDellInformativa n={2} persona={persona} casaId={casa.casaId} prefisso={id} oggi={oggi} principale={principale && adesso === 1} risposta={risposta} occupato={occupato} />
        <li className="flex flex-col gap-4 border-t border-linea-leggera pt-4">
          <div className="flex items-start gap-3">
            <Numero n={3} fatta={adesione !== null} />
            <span className="flex min-w-0 flex-col">
              <span className="text-base font-forte">
                <span className="sr-only">3. </span>
                {nomeDellAdesione}
              </span>
              <span className="text-secondario text-testo-secondario">
                {adesione === null
                  ? "Gratuita: si stampa il foglio e si fa firmare. Senza adesione la casa resta attiva, ma l'account non nasce."
                  : adesione === oggi
                    ? `Firmata il ${giorno(adesione)}, al banco`
                    : `Attiva dal ${giornoConIlPrimo(adesione)}: vale anche per questa casa.`}
              </span>
            </span>
          </div>
          {adesione === null && (
            <Form ref={moduloDellAdesione} method="post" preventScrollReset className="flex flex-col gap-3" aria-label={`Firma dell'adesione di ${nomeIntero}`}>
              <input type="hidden" name="intento" value="adesione-inquilino-firma" />
              <input type="hidden" name="casa" value={casa.casaId} />
              {erroreDellAdesione && <Riquadro id={`${id}-adesione-esito`} testo={erroreDellAdesione} />}
              <div className={filaDelFoglio}>
                <a
                  href={`/lavoro/persone/${persona.id}/adesione?ruolo=inquilino`}
                  target="_blank"
                  rel="noopener"
                  className={`${aCapo(secondarioNelFoglio)} flex items-center justify-center`}
                >
                  Stampa l&apos;adesione
                </a>
                <button type="submit" disabled={occupato} className={aCapo(principale && adesso === 2 ? principaleNelFoglio : secondarioNelFoglio)}>
                  Firmata da {nomeIntero}
                </button>
              </div>
            </Form>
          )}
        </li>
        <ElementoDellAccesso n={4} persona={persona} oggi={oggi} principale={principale && adesso === 3} />
      </ol>
    </section>
  );
}

// Quanto manca di un affitto, e da qui si registra: una carta con il mese più vecchio che manca e i pulsanti.
function CartaDelCanone({ id, titolo, affitto: { mese, altri }, quando, nota, oggi, children }: { id: string; titolo: string; affitto: Pick<DaIncassare, "mese" | "altri">; quando?: string | null; nota?: ReactNode; oggi: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-wrap items-center gap-4 rounded-carta bg-carta p-6 shadow-carta">
      <DisegnoDellaCasa className="size-16" />
      <div className="flex min-w-0 flex-[1_1_13rem] flex-col gap-1">
        <h2 id={id} className="text-base text-testo-secondario wrap-anywhere">
          {titolo}
        </h2>
        {mese ? (
          <>
            <p className="text-titolo tabular-nums">{euro(mese.manca)}</p>
            <p className="text-base">
              <span className="font-forte">{nomeDeiMesi([mese.mese])}</span>, {entroQuando(mese, oggi)}
              {altri > 0 && ` · e ${altri === 1 ? "un altro mese" : `altri ${String(altri)} mesi`} da pagare`}
            </p>
          </>
        ) : (
          // Di chi deve ancora entrare non c'è niente di pagato da dire: basta quando comincia.
          !quando && (
            <p className="flex items-center gap-2 text-base font-forte text-verde">
              <Icona nome="spunta" spessa className="size-4" />
              Nessun mese da pagare
            </p>
          )
        )}
        {quando && <p className="text-base text-testo-secondario">{quando}</p>}
        {nota}
      </div>
      <div className="flex w-full flex-col gap-3 laterale:w-auto laterale:flex-none">{children}</div>
    </section>
  );
}
const azione = (principale: boolean) => `${aCapo(principale ? principaleNelFoglio : secondarioNelFoglio)} flex items-center justify-center laterale:w-auto laterale:flex-none`;

// La casa e, se chi paga lo fa per una società, quale: il titolo della carta, e il nome del pulsante per chi non la vede.
export const conLaSocieta = (a: Indirizzo & { societa: string | null }) => `${indirizzoBreve(a)}${a.societa ? ` · per ${a.societa}` : ""}`;

// «Registra l'incasso» in cima, l'azione più probabile per chi è in affitto (sessione 5b): una carta per casa, con il mese
// più vecchio che manca. Pagato tutto, resta il mese che viene, in anticipo. «principale» è la prima con un mese da pagare.
// Dalla 7b, sotto, il bonifico di chi di solito paga in agenzia: «bonifico» è il suo affitto.
export function RegistraLIncasso({ personaId, casa: c, bonifico, oggi, principale }: { personaId: string; casa: DaIncassare; bonifico?: AffittoDaPagare; oggi: string; principale: boolean }) {
  const casa = conLaSocieta(c);
  return (
    <CartaDelCanone id={`incasso-${c.casaId}`} titolo={casa} affitto={c} oggi={oggi}>
      <Link to={`/lavoro/persone/${personaId}/incasso?casa=${c.casaId}`} className={azione(principale)}>
        {c.mese ? "Registra l'incasso" : "Incassa in anticipo"}
        <span className="sr-only"> per {casa}</span>
      </Link>
      {bonifico && (
        <Link to={paginaDelBonifico({ personaId, casaId: c.casaId, locazioneId: bonifico.locazioneId, societaId: bonifico.societaId })} className={azione(false)}>
          Registra il bonifico
          <span className="sr-only"> per {casa}</span>
        </Link>
      )}
    </CartaDelCanone>
  );
}

// «Registra il bonifico» (sessione 7b): una carta per affitto che paga sul conto di ƎE, e per chi è già uscito o deve ancora
// entrare. In cima ad «Al banco» il titolo è la casa; nella scheda della casa è chi abita, con un pulsante per ciascuno.
export function RegistraIlBonifico({ inquilini, titolo, oggi, principale, daCasa = false }: { inquilini: readonly AffittoDaPagare[]; titolo: string; oggi: string; principale: boolean; daCasa?: boolean }) {
  const [primo] = inquilini;
  if (!primo) return null;
  const quando = primo.al && primo.al < oggi ? `Affitto finito ${ilGiorno(primo.al)}` : primo.dal > oggi ? `L'affitto comincia ${ilGiorno(primo.dal)}` : null;
  return (
    <CartaDelCanone id={`bonifico-${primo.locazioneId}-${primo.societaId ?? ""}`} titolo={titolo} affitto={primo} quando={quando} oggi={oggi}>
      {inquilini.map((a, n) =>
        a.personaId ? (
          <Link key={a.societaId ?? a.personaId} to={paginaDelBonifico({ personaId: a.personaId, casaId: a.casaId, locazioneId: a.locazioneId, societaId: a.societaId, daCasa })} className={azione(principale && n === 0)}>
            {inquilini.length > 1 ? `Registra il bonifico di ${a.chi}` : "Registra il bonifico"}
            {!daCasa && <span className="sr-only"> per {conLaSocieta(a)}</span>}
          </Link>
        ) : (
          <p key={a.societaId} className="max-w-xs rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere">
            {a.chi} non ha un rappresentante oggi:{" "}
            <Link to={`/lavoro/societa/${a.societaId ?? ""}`} className="font-forte underline underline-offset-4">
              aggiungilo nella sua pagina
            </Link>
            .
          </p>
        ),
      )}
    </CartaDelCanone>
  );
}

// «Soldi arrivati a Marta Ferri» (sessione 7f): nella scheda della casa, una carta per affitto il cui canone va sul conto di chi possiede.
// Quanto manca, e l'ultimo arrivo scritto, anche da chi l'ha ricevuto.
export function SoldiArrivati({ casaId, affitto: a, oggi, principale }: { casaId: string; affitto: AffittoDaRicevere; oggi: string; principale: boolean }) {
  const quando = a.al && a.al < oggi ? `Affitto finito ${ilGiorno(a.al)}` : a.dal > oggi ? `L'affitto comincia ${ilGiorno(a.dal)}` : null;
  const ultimo = a.ultimo && soldiPerEE(a.ultimo, { aChi: a.aChi, oggi });
  return (
    <CartaDelCanone
      id={`arrivo-${a.locazioneId}-${a.aChiId}`}
      titolo={a.inquilini.length > 0 ? `In affitto: ${inElenco(a.inquilini)}` : "In affitto, senza inquilini in Connetto"}
      affitto={a}
      quando={quando}
      oggi={oggi}
      nota={
        <>
          <p className="text-base wrap-anywhere">{a.adesso ? "Si paga" : "Si pagava"} sul conto di {a.aChi}</p>
          {a.ultimo && ultimo && (
            <p className="text-secondario text-testo-secondario wrap-anywhere">
              Ultimi soldi scritti: <span className="whitespace-nowrap tabular-nums">{euro(a.ultimo.importo)}</span> {ultimo.cosa}. {ultimo.dettaglio}.
            </p>
          )}
        </>
      }
    >
      {(a.mese !== null || (a.adesso && (a.al === null || a.al >= oggi))) && (
        <Link to={paginaDellArrivo({ casaId, locazioneId: a.locazioneId, aChiId: a.aChiId })} className={azione(principale)}>
          Soldi arrivati a {a.aChi}
        </Link>
      )}
    </CartaDelCanone>
  );
}

// «Registra la consegna» (sessione 6b): una carta per casa con qualcosa da consegnare, in cima ad «Al banco» di chi riceve e
// nella scheda della casa. Quanto si consegna, tolto il compenso; senza la regola, quanto si è incassato e che cosa manca.
// «cambia»: dove si apre il foglio per cambiare come vuole i soldi (sessione 6e); nella scheda della casa c'è già la sua riga.
export function RegistraLaConsegna({ casa: c, titolo, principale, cambia }: { casa: DaConsegnareInElenco; titolo: string; principale: boolean; cambia?: string }) {
  const id = `consegna-${c.casaId}`;
  return (
    <section aria-labelledby={id} className="flex flex-wrap items-center gap-4 rounded-carta bg-carta p-6 shadow-carta">
      <DisegnoDellaCasa className="size-16" />
      <div className="flex min-w-0 flex-[1_1_13rem] flex-col gap-1">
        <h2 id={id} className="text-base text-testo-secondario wrap-anywhere">
          {titolo}
        </h2>
        <p className="text-titolo tabular-nums">{euro(c.netto ?? c.incassato)}</p>
        <p className="text-base">
          <span className="font-forte">{c.mancaLaRegola ? "Incassato, da consegnare" : "Da consegnare"}{c.conBonifico && " con bonifico"}</span>: {c.mesi.length > 2 ? `${String(c.mesi.length)} mesi` : nomeDeiMesi(c.mesi).toLowerCase()}, a ƎE {dalGiorno(c.dal)}
        </p>
        {cambia && (
          <p className="flex flex-wrap items-center gap-x-3 text-base">
            <span className="text-testo-secondario">Preferisce riceverli {IN_CHE_MODO[c.preferenza ?? "agenzia"]}</span>
            <CambiaLaPreferenza a={cambia} casa={indirizzoBreve(c)} />
          </p>
        )}
        {c.mancaLaRegola && <p className="text-base font-forte text-ambra">Manca la regola del compenso</p>}
      </div>
      <Link
        to={paginaDellaConsegna(c.casaId)}
        className={`${aCapo(principale ? principaleNelFoglio : secondarioNelFoglio)} flex items-center justify-center laterale:w-auto laterale:flex-none`}
      >
        Registra la consegna
        <span className="sr-only"> per {indirizzoBreve(c)}</span>
      </Link>
    </section>
  );
}

// 2. Adesione (scelte B e F): il foglio da stampare, separato dall'incarico, e «Firmata da …», che segna Sara dopo la
// firma. Per una società l'adesione è della società, firmata dal rappresentante di oggi.
function ElementoDellAdesione({
  persona,
  nomeIntero,
  casa,
  mio,
  adesione,
  principale,
  risposta,
  occupato,
  prefisso,
}: {
  persona: { id: string };
  nomeIntero: string;
  casa: CasaAlBanco;
  mio: Firmatario;
  adesione: { fatta: boolean; testo: string };
  principale: boolean;
  risposta: Extract<RispostaDellIncarico, { tipo: "adesione" }> | null;
  occupato: boolean;
  prefisso: string;
}) {
  const societa = mio.tipo === "societa" ? mio : null;
  const modulo = useFuocoSullErrore(risposta);
  const errori: Record<Extract<RispostaDellIncarico, { tipo: "adesione" }>["esito"], string> = {
    "non-proprietario": "L'adesione da proprietario la firma solo un proprietario di oggi.",
    "non-rappresenta": `${nomeIntero} non rappresenta ${societa?.ragioneSociale ?? "la società"} oggi: firma solo chi la rappresenta.`,
    "casa-attiva": "La casa è già attiva: l'adesione non si firma da qui.",
  };
  return (
    <li className="flex flex-col gap-4 border-t border-linea-leggera pt-4">
      <div className="flex items-start gap-3">
        <Numero n={2} fatta={adesione.fatta} />
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-forte wrap-anywhere">
            <span className="sr-only">2. </span>Adesione di {nomeDelFirmatario(mio)}
          </span>
          <span className="text-secondario text-testo-secondario">{adesione.testo}</span>
        </span>
      </div>
      {!adesione.fatta && (
        <Form ref={modulo} method="post" preventScrollReset className="flex flex-col gap-3" aria-label={`Firma dell'adesione di ${nomeDelFirmatario(mio)}`}>
          <input type="hidden" name="intento" value="adesione-firma" />
          <input type="hidden" name="casa" value={casa.casaId} />
          <input type="hidden" name="societa" value={societa?.societaId ?? ""} />
          {risposta && <Riquadro id={`${prefisso}-adesione-esito`} testo={errori[risposta.esito]} />}
          <div className={filaDelFoglio}>
            <a
              href={`/lavoro/persone/${persona.id}/adesione${societa ? `?per=${societa.societaId}` : ""}`}
              target="_blank"
              rel="noopener"
              className={`${aCapo(secondarioNelFoglio)} flex items-center justify-center`}
            >
              Stampa l&apos;adesione
            </a>
            <button type="submit" disabled={occupato} className={aCapo(principale ? principaleNelFoglio : secondarioNelFoglio)}>
              {societa ? `Firmata da ${nomeIntero} per ${societa.ragioneSociale}` : `Firmata da ${nomeIntero}`}
            </button>
          </div>
        </Form>
      )}
    </li>
  );
}

// 3. Informativa (scelta G): una volta per persona, per tutte le sue case; testo in attesa del parere privacy.
function ElementoDellInformativa({
  n,
  persona: { nome, cognome, informativa, informativaCome },
  casaId,
  prefisso,
  oggi,
  principale,
  risposta,
  occupato,
}: {
  n: number;
  persona: PersonaAlBanco;
  casaId: string;
  prefisso: string;
  oggi: string;
  principale: boolean;
  risposta: RispostaDellIncarico | null;
  occupato: boolean;
}) {
  return (
    <li className="flex flex-col gap-4 border-t border-linea-leggera pt-4">
      <div className="flex items-start gap-3">
        <Numero n={n} fatta={informativa !== null} />
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-forte">
            <span className="sr-only">{n}. </span>Informativa
          </span>
          <span className="text-secondario text-testo-secondario">
            {informativa === null
              ? "Si consegna l'informativa di ƎE: vale per tutte le sue case."
              : informativa === oggi
                ? comEArrivato(informativaCome, informativa, true)
                : `${informativaCome === "in-agenzia" ? `Consegnata il ${giorno(informativa)}` : comEArrivato(informativaCome, informativa, true)}: vale anche per questa casa.`}
          </span>
        </span>
      </div>
      {informativa === null && (
        <>
          <Form method="post" preventScrollReset>
            <input type="hidden" name="intento" value="informativa-consegna" />
            <input type="hidden" name="casa" value={casaId} />
            <input type="hidden" name="arrivo" value="in-agenzia" />
            <button type="submit" disabled={occupato} className={`${aCapo(principale ? principaleNelFoglio : secondarioNelFoglio)} w-full laterale:w-auto`}>
              Informativa consegnata
            </button>
          </Form>
          <InUnAltroModo
            prefisso={`${prefisso}-informativa`}
            intento="informativa-consegna"
            casaId={casaId}
            modi={FUORI_DALL_AGENZIA_O_PER_EMAIL}
            aiuto="L'informativa può andare anche per email: non ha dati da copiare."
            nome={`informativa di ${nome} ${cognome}`}
            oggi={oggi}
            risposta={risposta?.casaId === casaId && risposta.tipo === "informativa" ? risposta : null}
            occupato={occupato}
          />
        </>
      )}
    </li>
  );
}

// 1. Incarico di gestione: i dati finché nessuno ha firmato, poi in sola lettura; chi firma; «Stampa l'incarico» e
// «Firmato da …».
function ElementoDellIncarico({
  persona,
  nomeIntero,
  casa,
  mio,
  risposta,
  occupato,
  prefisso,
}: {
  persona: { id: string };
  nomeIntero: string;
  casa: CasaAlBanco;
  mio: Firmatario;
  risposta: RispostaDellIncarico | null;
  occupato: boolean;
  prefisso: string;
}) {
  const { stato } = casa;
  const fatta = Boolean(mio.firma);
  const altri = stato.firmatari.filter((f) => f !== mio);
  return (
    <li className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <Numero n={1} fatta={fatta} />
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-forte">
            <span className="sr-only">1. </span>Incarico di gestione
          </span>
          <span className="text-secondario text-testo-secondario">
            {mio.firma
              ? firmaInParole(mio.firma, mio.firma.firmataDa !== nomeIntero)
              : stato.bloccato
                ? "I dati sono firmati: non si cambiano più."
                : "Si scrivono i dati con la proprietà, si stampa il foglio e si fa firmare."}
          </span>
        </span>
      </div>

      {stato.bloccato ? (
        <dl className="flex flex-col rounded-interno bg-tenue px-4">
          {datiInParole(stato.dati, stato.firmatari).map((r) => (
            <div key={r.etichetta} className="flex flex-wrap justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2 last:border-b-0">
              <dt className="text-secondario text-testo-secondario">{r.etichetta}</dt>
              <dd className="text-base wrap-anywhere">{r.valore}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <DatiDellIncarico casa={casa} risposta={risposta?.tipo === "salva" ? risposta : null} occupato={occupato} prefisso={prefisso} />
      )}

      <div className="flex flex-col gap-1">
        <h4 className="text-base font-forte">Firmano</h4>
        <ul className="flex flex-col">
          {stato.firmatari.map((f) => (
            <li key={idDelFirmatario(f)} className="flex flex-col border-b border-linea-leggera py-2 last:border-b-0">
              <span className="text-base wrap-anywhere">
                {f.tipo === "persona"
                  ? f.nome
                  : f.firma || f.rappresentante
                    ? `${f.ragioneSociale}, rappresentata da ${f.firma?.firmataDa ?? f.rappresentante?.nome ?? ""}`
                    : `${f.ragioneSociale} · senza un rappresentante oggi`}
              </span>
              <span className={`text-secondario ${f.firma ? "text-verde" : "text-testo-secondario"}`}>
                {f.firma ? firmaInParole(f.firma, f.tipo === "persona" && f.firma.firmataDa !== f.nome) : "manca la firma"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {!fatta && (
        <FirmaDellIncarico
          persona={persona}
          nomeIntero={nomeIntero}
          casa={casa}
          mio={mio}
          altri={altri}
          risposta={risposta?.tipo === "firma" ? risposta : null}
          occupato={occupato}
          prefisso={prefisso}
        />
      )}
    </li>
  );
}

const siONo = (v: boolean | null) => (v === null ? "" : v ? "si" : "no");

// I dati dell'incarico e, fuori dall'incarico, come la proprietà preferisce ricevere il canone (scelta A). Si salvano
// anche incompleti; «Stampa l'incarico», più sotto, resta spento finché ne manca uno.
function DatiDellIncarico({
  casa,
  risposta,
  occupato,
  prefisso,
}: {
  casa: CasaAlBanco;
  risposta: Extract<RispostaDellIncarico, { tipo: "salva" }> | null;
  occupato: boolean;
  prefisso: string;
}) {
  const { stato } = casa;
  const modulo = useFuocoSullErrore(risposta);
  const d = stato.dati;
  const prima: ModuloDellIncarico =
    risposta?.esito === "errori"
      ? risposta.campi
      : {
          termine: d.termineGiorni === null ? "" : String(d.termineGiorni),
          parziali: siONo(d.parziali),
          compenso: siONo(d.compensoTrattenuto),
          come: d.regola.come ?? "",
          valore: valoreScritto(d.regola.come, d.regola.valore),
          iva: d.regola.iva ?? "",
          dove: d.dovePaga ?? "",
          indicata: d.indicata ? `${d.indicata.tipo}:${d.indicata.id}` : "",
          numero: siONo(d.numeroVisibile),
          // Con ƎE si ritira in agenzia: si parte da lì (PRODUCT.md §12, 23/12/2026).
          preferenza: stato.preferenza ?? "agenzia",
        };
  const errori = risposta?.esito === "errori" ? risposta.errori : {};
  const erroreDi = (campo: keyof typeof ERRORI_DEI_DATI) => (errori[campo] ? ERRORI_DEI_DATI[campo] : null);
  // Con il bonifico al proprietario il denaro non passa da ƎE: il modulo cambia mentre si sceglie.
  const [dove, setDove] = useState(prima.dove);
  const daEE = passaDaEE({ dovePaga: (dove || null) as DovePaga | null });
  // Come si calcola il compenso si chiede solo se si trattiene (sessione 6a).
  const [compenso, setCompenso] = useState(prima.compenso);
  const erroreDelTermine = erroreDi("termine");
  return (
    <Form ref={modulo} method="post" preventScrollReset className="flex flex-col gap-4" aria-label={`Dati dell'incarico per ${casa.casa}`}>
      <input type="hidden" name="intento" value="incarico-salva" />
      <input type="hidden" name="casa" value={casa.casaId} />
      {Object.keys(errori).length > 0 && (
        <Riquadro id={`${prefisso}-errori`} testo={Object.keys(errori).length === 1 ? "C'è un dato da correggere: è segnato qui sotto." : "Ci sono dati da correggere: sono segnati qui sotto."} />
      )}
      {risposta?.esito === "bloccato" && (
        <Riquadro id={`${prefisso}-bloccato`} testo="Nel frattempo qualcuno ha firmato: i dati non si cambiano più." />
      )}
      {risposta?.esito === "casa-attiva" && <Riquadro id={`${prefisso}-attiva`} testo="La casa è già attiva: l'incarico non si cambia da qui." />}
      <Scelte
        nome="dove"
        legenda="Dove paga l'inquilino"
        scelte={[
          ["agenzia", "In agenzia, solo contanti"],
          ["bonifico-ee", "Con bonifico sul conto di ƎE"],
          ["bonifico-proprietario", "Con bonifico sul conto della proprietà"],
        ]}
        scelto={prima.dove}
        errore={erroreDi("dove")}
        prefisso={prefisso}
        onScegli={setDove}
      />
      {daEE && (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${prefisso}-termine`} className="text-base font-forte">
            Consegna del canone, entro quanti giorni dall&apos;incasso
          </label>
          <input
            id={`${prefisso}-termine`}
            name="termine"
            inputMode="numeric"
            defaultValue={prima.termine}
            autoComplete="off"
            aria-invalid={erroreDelTermine ? true : undefined}
            aria-describedby={[`${prefisso}-termine-aiuto`, erroreDelTermine ? `${prefisso}-termine-errore` : ""].filter(Boolean).join(" ")}
            className={`${campoDiTesto} max-w-40`}
          />
          <p id={`${prefisso}-termine-aiuto`} className="text-secondario text-testo-secondario">
            Da 1 a 60 giorni.
          </p>
          {erroreDelTermine && (
            <p id={`${prefisso}-termine-errore`} className="text-secondario font-forte text-ambra">
              {erroreDelTermine}
            </p>
          )}
        </div>
      )}
      <Scelte
        nome="parziali"
        legenda="Pagamenti parziali"
        scelte={[
          ["si", "Si accettano"],
          ["no", "Non si accettano"],
        ]}
        scelto={prima.parziali}
        errore={erroreDi("parziali")}
        prefisso={prefisso}
      />
      {daEE && (
        <Scelte
          nome="compenso"
          legenda="Compenso di ƎE"
          scelte={[
            ["si", "Trattenuto dal canone"],
            ["no", "Non trattenuto dal canone"],
          ]}
          scelto={prima.compenso}
          errore={erroreDi("compenso")}
          prefisso={prefisso}
          onScegli={setCompenso}
        />
      )}
      {daEE && compenso === "si" && (
        <div className="border-l-2 border-linea pl-4">
          <CampiDellaRegola prima={prima} errori={errori} mese={casa.mese} prefisso={prefisso} />
        </div>
      )}
      <Scelte
        nome="indicata"
        legenda="A chi si consegna il canone"
        scelte={stato.firmatari.map((f) => [`${f.tipo}:${idDelFirmatario(f)}`, nomeDelFirmatario(f)] as const)}
        scelto={prima.indicata}
        errore={erroreDi("indicata")}
        prefisso={prefisso}
      />
      {!daEE && (
        <Scelte
          nome="numero"
          legenda="L'inquilino vede il numero della proprietà"
          scelte={[
            ["si", "Sì"],
            ["no", "No"],
          ]}
          scelto={prima.numero}
          errore={erroreDi("numero")}
          prefisso={prefisso}
        />
      )}
      {daEE && (
        <Scelte
          nome="preferenza"
          legenda="Come preferisce ricevere il canone"
          scelte={[
            ["agenzia", "In agenzia"],
            ["bonifico", "Con bonifico"],
          ]}
          scelto={prima.preferenza}
          errore={erroreDi("preferenza")}
          aiuto="Non è nell'incarico: si cambia anche dopo."
          prefisso={prefisso}
        />
      )}
      <button
        type="submit"
        disabled={occupato}
        className="min-h-12 rounded-interno bg-pulsante-secondario px-5 py-3 text-base font-forte text-testo laterale:self-start"
      >
        Salva i dati
      </button>
    </Form>
  );
}

// «Firmato da …» (scelte C e M), con la delega scritta di altri proprietari e il foglio firmato a casa e riportato.
// «Stampa l'incarico» apre il foglio in un'altra scheda, con le deleghe spuntate qui.
function FirmaDellIncarico({
  persona,
  nomeIntero,
  casa,
  mio,
  altri,
  risposta,
  occupato,
  prefisso,
}: {
  persona: { id: string };
  nomeIntero: string;
  casa: CasaAlBanco;
  mio: Firmatario;
  altri: Firmatario[];
  risposta: Extract<RispostaDellIncarico, { tipo: "firma" }> | null;
  occupato: boolean;
  prefisso: string;
}) {
  const { stato } = casa;
  const modulo = useFuocoSullErrore(risposta);
  const campi = risposta?.campi;
  const [riportato, setRiportato] = useState(campi?.fonte === "riportato");
  // Le deleghe sono solo fra persone: chi firma per una società non porta deleghe.
  const delegabili = mio.tipo === "persona" ? altri.filter((f): f is Extract<Firmatario, { tipo: "persona" }> => f.tipo === "persona" && !f.firma) : [];
  const [deleghe, setDeleghe] = useState<Record<string, { spuntata: boolean; del: string }>>(() =>
    Object.fromEntries(
      delegabili.map((f) => {
        const scritta = campi?.deleghe.find((d) => d.personaId === f.personaId);
        return [f.personaId, { spuntata: Boolean(scritta), del: scritta?.del ?? "" }];
      }),
    ),
  );
  const errori = risposta?.esito === "errori" ? risposta.errori : {};
  const perche = percheSpento(stato.mancano);
  // Un solo motivo sotto i due pulsanti spenti: se se ne tocca uno, si rilegge.
  const [annuncio, setAnnuncio] = useState(0);
  const idDelPerche = `${prefisso}-perche`;
  const stampa = new URLSearchParams({ da: persona.id });
  for (const [personaId, d] of Object.entries(deleghe))
    if (d.spuntata) {
      stampa.append("delega", personaId);
      stampa.set(`delega_del_${personaId}`, d.del);
    }
  const firmato = mio.tipo === "societa" ? `Firmato da ${nomeIntero} per ${mio.ragioneSociale}` : `Firmato da ${nomeIntero}`;
  const esito: Record<Exclude<NonNullable<typeof risposta>["esito"], "errori">, string> = {
    "dati-mancanti": "Mancano dati dell'incarico: salvali, stampa il foglio e fallo firmare.",
    "dati-cambiati": "I dati sono cambiati dopo che hai aperto la pagina: stampa di nuovo il foglio e fallo firmare.",
    "non-proprietario": "Firmano solo i proprietari di oggi: controlla chi firma e le deleghe.",
    "non-rappresenta": `${nomeIntero} non rappresenta ${mio.tipo === "societa" ? mio.ragioneSociale : "la società"} il giorno della firma: firma solo chi la rappresenta quel giorno.`,
    "casa-attiva": "La casa è già attiva: l'incarico non si firma da qui.",
  };
  const erroreDelGiorno = errori.giorno ? ERRORI_DEL_GIORNO[errori.giorno] : null;
  const erroreDellaDelega = errori.delega ? ERRORI_DELLA_DELEGA[errori.delega] : null;

  return (
    <Form ref={modulo} method="post" preventScrollReset className="flex flex-col gap-4 border-t border-linea-leggera pt-4" aria-label={`Firma dell'incarico per ${casa.casa}`}>
      <input type="hidden" name="intento" value="incarico-firma" />
      <input type="hidden" name="casa" value={casa.casaId} />
      <input type="hidden" name="societa" value={mio.tipo === "societa" ? mio.societaId : ""} />
      <input type="hidden" name="salvato" value={stato.salvatoIl ?? ""} />
      {risposta && risposta.esito !== "errori" && <Riquadro id={`${prefisso}-firma-esito`} testo={esito[risposta.esito]} />}

      {delegabili.map((f) => {
        const d = deleghe[f.personaId] ?? { spuntata: false, del: "" };
        const cambia = (nuova: Partial<typeof d>) => {
          setDeleghe((tutte) => ({ ...tutte, [f.personaId]: { ...d, ...nuova } }));
        };
        const controllata = campi?.deleghe.find((x) => x.personaId === f.personaId)?.controllata ?? false;
        return (
          <div key={f.personaId} className="flex flex-col gap-3">
            <label className={scelta}>
              <input
                type="checkbox"
                name="delega"
                value={f.personaId}
                checked={d.spuntata}
                onChange={(e) => {
                  cambia({ spuntata: e.target.checked });
                }}
                className={pallino}
              />
              <span className="wrap-anywhere">Firma anche per {f.nome}, con una delega scritta</span>
            </label>
            {d.spuntata && (
              <div className="flex flex-col gap-3 pl-8">
                <div className="flex flex-col gap-2">
                  <label htmlFor={`${prefisso}-delega-${f.personaId}`} className="text-base font-forte">
                    Delega del
                  </label>
                  <input
                    id={`${prefisso}-delega-${f.personaId}`}
                    name={`delega_del_${f.personaId}`}
                    type="date"
                    value={d.del}
                    onChange={(e) => {
                      cambia({ del: e.target.value });
                    }}
                    autoComplete="off"
                    aria-invalid={erroreDellaDelega ? true : undefined}
                    aria-describedby={erroreDellaDelega ? `${prefisso}-delega-errore` : undefined}
                    className={`${campoDiTesto} max-w-60`}
                  />
                </div>
                <label className={scelta}>
                  <input type="checkbox" name={`delega_controllata_${f.personaId}`} value="si" defaultChecked={controllata} className={pallino} />
                  Delega controllata
                </label>
              </div>
            )}
          </div>
        );
      })}
      {erroreDellaDelega && (
        <p id={`${prefisso}-delega-errore`} className="text-secondario font-forte text-ambra">
          {erroreDellaDelega}
        </p>
      )}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-base font-forte">Dove ha firmato</legend>
        <label className={scelta}>
          <input
            type="radio"
            name="fonte"
            value="banco"
            checked={!riportato}
            onChange={() => {
              setRiportato(false);
            }}
            className={pallino}
          />
          Oggi, qui al banco
        </label>
        <label className={scelta}>
          <input
            type="radio"
            name="fonte"
            value="riportato"
            checked={riportato}
            onChange={() => {
              setRiportato(true);
            }}
            className={pallino}
          />
          Su un foglio firmato a casa e riportato
        </label>
      </fieldset>
      {riportato && (
        <div className="flex flex-col gap-3 pl-8">
          <div className="flex flex-col gap-2">
            <label htmlFor={`${prefisso}-giorno`} className="text-base font-forte">
              Giorno scritto sul foglio
            </label>
            <input
              id={`${prefisso}-giorno`}
              name="giorno"
              type="date"
              defaultValue={campi?.giorno ?? ""}
              autoComplete="off"
              aria-invalid={erroreDelGiorno ? true : undefined}
              aria-describedby={erroreDelGiorno ? `${prefisso}-giorno-errore` : undefined}
              className={`${campoDiTesto} max-w-60`}
            />
            {erroreDelGiorno && (
              <p id={`${prefisso}-giorno-errore`} className="text-secondario font-forte text-ambra">
                {erroreDelGiorno}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${prefisso}-portato`} className="text-base font-forte">
              Portato da
            </label>
            <input
              id={`${prefisso}-portato`}
              name="portato"
              defaultValue={campi?.portato ?? ""}
              autoComplete="off"
              maxLength={120}
              aria-describedby={`${prefisso}-portato-aiuto`}
              className={campoDiTesto}
            />
            <p id={`${prefisso}-portato-aiuto`} className="text-secondario text-testo-secondario">
              Solo se non l&apos;ha portato chi l&apos;ha firmato.
            </p>
          </div>
        </div>
      )}

      <div className={filaDelFoglio}>
        {perche ? (
          <button
            type="button"
            aria-disabled
            aria-describedby={idDelPerche}
            onClick={() => {
              setAnnuncio((n) => n + 1);
            }}
            className={aCapo(spentoNelFoglio)}
          >
            Stampa l&apos;incarico
          </button>
        ) : (
          <a
            href={`/lavoro/case/${casa.casaId}/incarico?${stampa.toString()}`}
            target="_blank"
            rel="noopener"
            className={`${aCapo(secondarioNelFoglio)} flex items-center justify-center`}
          >
            Stampa l&apos;incarico
          </a>
        )}
        <button
          type="submit"
          disabled={occupato}
          aria-disabled={perche ? true : undefined}
          aria-describedby={perche ? idDelPerche : undefined}
          onClick={(evento) => {
            if (!perche) return;
            evento.preventDefault();
            setAnnuncio((n) => n + 1);
          }}
          className={aCapo(perche ? spentoNelFoglio : principaleNelFoglio)}
        >
          {firmato}
        </button>
      </div>
      {perche && (
        <p id={idDelPerche} key={annuncio} role={annuncio > 0 ? "status" : undefined} className="text-secondario text-testo-secondario">
          {perche}
        </p>
      )}
    </Form>
  );
}
