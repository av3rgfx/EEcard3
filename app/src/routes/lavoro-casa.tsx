import { Children, type ReactNode, useEffect, useRef, useState } from "react";
import {
  data,
  Form,
  Link,
  redirect,
  type ShouldRevalidateFunctionArgs,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigate,
  useNavigation,
} from "react-router";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import {
  AnnullaNelFoglio,
  CampiDaCorreggere,
  campoDiTesto,
  Conferma,
  filaDelFoglio,
  Foglio,
  principaleNelFoglio,
  Riquadro,
  secondarioNelFoglio,
} from "../componenti.tsx";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import { giorno, giornoConIlPrimo, ilGiorno } from "../guardiano/parole.ts";
import {
  aggiungiAllaCasa,
  aggiungiPersonaNuova,
  salvaLocazione,
  schedaDellaCasa,
  type ErroreDelCampo,
  type Mancante,
  type Omonimo,
  type Ruolo,
  type MeseAggiunto,
  type SchedaDellaCasa,
} from "../lavoro/case.server.ts";
import { comEArrivato, RegistraIlBonifico, RegistraLaConsegna, SoldiArrivati } from "../lavoro/al-banco.tsx";
import { DisegnoDellaCasa } from "../lavoro/disegno-della-casa.tsx";
import {
  cambiDellaCorrezione,
  cheCosaCambia,
  confermaDellaCorrezione,
  fraseNelMese,
  giaCorretto,
  leggiIlMeseDaPrima,
  leggiLaCorrezione,
  LUNGHEZZA_DEL_MOTIVO,
  mesiDaPrima,
  nomeDeiMesi,
  perIMesi,
  stessiDati,
  type DatiDelCanone,
  type ErroriDellaCorrezione,
  type ErroriDelMese,
  type LocazioneAttiva,
  type MeseAperto,
} from "../lavoro/correzione.ts";
import { regolaCompleta, regolaInParole } from "../lavoro/compenso.ts";
import { chiHaRitirato, CONSEGNE_NELLO_STORICO, paginaDellaConsegna, statoDelBonifico } from "../lavoro/consegna.ts";
import { aggiungiLaRegola } from "../lavoro/compenso.server.ts";
import { nomiDeiMesi } from "../lavoro/arrivo.ts";
import { fileDellaContabilePerEE, statoPerEE } from "../lavoro/contabile-di-chi-abita.ts";
import { FoglioDelCompenso, type RispostaDelCompenso } from "../lavoro/foglio-del-compenso.tsx";
import { CambiaLaPreferenza, confermaDellaPreferenza, DA_DOVE, FoglioDellaPreferenza, IN_CHE_MODO, type RispostaDellaPreferenza } from "../lavoro/foglio-della-preferenza.tsx";
import { cambiaLaPreferenza, FONTI_DELLA_PREFERENZA } from "../lavoro/preferenza.server.ts";
import { correggiIlCanone } from "../lavoro/correzione.server.ts";
import { aggiungiIlMese } from "../lavoro/mese-da-prima.server.ts";
import { Icona } from "../icone.tsx";
import { euro, importoScritto, unita } from "../lavoro/importi.ts";
import {
  A_CHI_SI_CONSEGNA,
  adesioneDellaProprieta,
  COMPENSO,
  cosaMancaAllIncarico,
  DATI_DEL_CANONE,
  datiDelCanoneInParole,
  datiInParole,
  type DatoDelCanone,
  idDelFirmatario,
  inElenco,
  nomeDelFirmatario,
  passaDaEE,
  regolaValeDal,
  senzaRegola,
  siCopianoDalContratto,
} from "../lavoro/incarico.ts";
import { cerca, LUNGHEZZA_DEL_NOME, segnaAperta, type PersonaInElenco, type SocietaInElenco } from "../lavoro/persone.server.ts";
import { ALTRE_SOCIETA, conteggioDeiGruppi, daCercare } from "../lavoro/ricerca.ts";
import { idDellaParte, LUNGHEZZA_DELLA_RAGIONE_SOCIALE, nomeDellaParte, type ParteDellaCasa } from "../lavoro/parti.ts";
import { aggiungiSocietaNuova, type CampoDellaSocieta, type ErroriDellaSocieta, type SocietaGiaInConnetto } from "../lavoro/societa.server.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-casa";

// La scheda della casa per l'operatore (DESIGN.md, «Spazio dell'operatore», «Attivazione», con «come nasce una casa»
// del 19/12/2026): in cima il riquadro con il disegno generico (scelta I) e, finché non è attiva, «I clienti la vedono
// dall'attivazione.» (PRODUCT.md §10.7); «Per attivarla mancano 3 cose» (dalla sessione 4a anche i dati del canone, che si
// scrivono nella locazione), con «manca la firma di …» e un «Apri «Al banco» di …» per ogni proprietario che
// deve firmare l'incarico, per una società quello del suo rappresentante (sessione 3a, DESIGN.md, «Al banco»,
// 21/12/2026); persone e rapporti; la locazione in corso in quattro gruppi,
// con i mancanti in arancio «da inserire». I fogli «Aggiungi un proprietario», «Aggiungi un inquilino» e la locazione
// si aprono con l'indirizzo (?foglio=…). La ricerca delle persone nel foglio è un invio, mai nell'indirizzo, come la
// barra in cima (ARCHITECTURE.md, «Registri»). Aprire la scheda la mette fra gli «Aperti di recente». Le regole sono in
// src/lavoro/case.server.ts: qui solo la forma.
// Dalla sessione 4d la locazione di una casa attiva si completa: «Completa la locazione» apre lo stesso foglio con i soli
// campi ancora «da inserire».
// Dalla sessione 5a canone, oneri e giorno copiati male si correggono a casa attiva: «Correggi il canone», con che cosa
// cambia prima di salvare, e lo «Storico» con com'era prima. Le regole sono in src/lavoro/correzione.server.ts.
// Dalla sessione 5e, nello stesso gruppo, «Aggiungi un mese da prima di Connetto»: un mese ancora aperto di quando la casa
// non c'era. Le regole sono in src/lavoro/mese-da-prima.server.ts.
// Dalla sessione 6a, in «Dall'incarico», «Aggiungi la regola del compenso» a una casa attiva che non ce l'ha: le regole
// sono in src/lavoro/compenso.server.ts, il foglio in src/lavoro/foglio-del-compenso.tsx.
// Dal pezzo 2-bis (DESIGN.md, «La casa di una società»; sessione 2-bis a) fra i proprietari e gli inquilini ci sono anche
// le società, con il collegamento alla loro pagina; una società proprietaria ha «Regime: Società (senza cedolare)», fisso.
// Nei fogli delle persone, sotto «Aggiungi una persona nuova», «Aggiungi una società nuova»: con una partita IVA che c'è
// già, «… è già in Connetto» e si usa quella. Le regole della società sono in src/lavoro/societa.server.ts.

const FOGLI = ["proprietario", "inquilino", "locazione", "canone", "mese", "compenso", "preferenza"] as const;
type NomeDelFoglio = (typeof FOGLI)[number];
// Il foglio della locazione aperto sul primo dato del canone che manca: «Completa la locazione», anche da «Al banco».
const alCampo = (dato: DatoDelCanone) => `locazione&campo=${dato}`;
const eRuolo = (valore: string): valore is Ruolo => valore === "proprietario" || valore === "inquilino";
const NIENTE_CACHE = { "Cache-Control": "no-store" };
// Senza questa funzione React Router non manda le intestazioni del loader e dell'azione (revisione della 2b).
export const headers = () => NIENTE_CACHE;
// Un modulo della scheda ha meno di 20 campi più due per persona: più di così non è un modulo di questa pagina.
const CAMPI_MASSIMI = 100;

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  // Senza i dati (la pagina «non trovata») il titolo resta generico.
  const indirizzo = (caricato as typeof caricato | undefined)?.scheda.indirizzo;
  return [{ title: indirizzo ? `${indirizzo} · Connetto` : "Casa · Connetto" }];
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const oggi = oggiARoma();
  const q = new URL(request.url).searchParams;
  const chiesto = q.get("foglio") ?? "";
  const scheda = await schedaDellaCasa(accesso.db, chi, params.casa, oggi, { conIMesi: chiesto === "canone" });
  if (!scheda) nonTrovata();
  await segnaAperta(accesso.db, chi, scheda.id, "casa");
  // Le persone di una casa attiva non si cambiano ancora da qui (ARCHITECTURE.md, «Esiti della sessione 2b»); della sua
  // locazione si scrive solo quello che manca (sessione 4d) e si corregge il canone (sessione 5a).
  const siApre =
    chiesto === "canone"
      ? canoneDaCorreggere(scheda) !== null
      : chiesto === "mese"
        ? daAggiungere(scheda).length > 0
      : chiesto === "compenso"
        ? regolaDaAggiungere(scheda)
      : chiesto === "preferenza"
        ? chiRiceve(scheda) !== null
      : !scheda.attiva || (chiesto === "locazione" && (daCompletare(scheda) || senzaAssicurazione(scheda)));
  const foglio = siApre && (FOGLI as readonly string[]).includes(chiesto) ? (chiesto as NomeDelFoglio) : null;

  let conferma: string | null = null;
  const fatto = q.get("fatto");
  const aggiunta = q.get("persona") ?? q.get("societa");
  const parte = [...scheda.proprietari, ...scheda.inquilini].find((p) => idDellaParte(p) === aggiunta);
  if (fatto === "creata") conferma = "Scheda della casa creata. Ora aggiungi proprietari, inquilini e locazione.";
  if (fatto === "proprietario" && parte) conferma = `${nomeDellaParte(parte)} è fra i proprietari.`;
  if (fatto === "inquilino" && parte) conferma = `${nomeDellaParte(parte)} è fra gli inquilini.`;
  if (fatto === "locazione") conferma = "Locazione salvata.";
  // I dati salvati erano gli ultimi che mancavano, e l'hanno attivata (4a).
  if (fatto === "attivata" && scheda.attiva) conferma = "Locazione salvata. La casa è attiva: i clienti la vedono da oggi.";
  // A casa attiva, un dato che intanto qualcuno aveva già scritto (4d).
  if (fatto === "locazione-in-parte") conferma = "Locazione salvata. Quello che era già scritto è rimasto com'era.";
  if (fatto === "locazione-gia-scritta") conferma = "Non è cambiato niente: quello che è già scritto, a casa attiva, non si cambia da qui.";
  const ultima = scheda.correzioni.at(-1);
  if (fatto === "canone" && ultima) conferma = confermaDellaCorrezione(ultima.prima, ultima.dopo);
  const aggiunto = scheda.aggiunti.find((m) => m.mese === q.get("mese"));
  if (fatto === "mese" && aggiunto) conferma = `${nomeDeiMesi([aggiunto.mese])} aggiunto: ${euro(aggiunto.importo)} da pagare. Si incassa come gli altri mesi.`;
  // Il mese che si voleva aggiungere c'era già: aggiunto da un altro computer, o con lo stesso modulo mandato due volte.
  if (fatto === "mese-gia") {
    conferma = aggiunto
      ? `${nomeDeiMesi([aggiunto.mese])} c'è già: ${euro(aggiunto.importo)}, aggiunto da ${aggiunto.chi} ${ilGiorno(aggiunto.giorno)}. Non è cambiato niente.`
      : "Quel mese c'è già. Non è cambiato niente.";
  }

  const regola = regolaCompleta(scheda.incarico.dati.regola);
  const valeDal = regolaValeDal(scheda.incarico);
  if (fatto === "compenso" && regola && valeDal)
    conferma = `Regola del compenso aggiunta: ${regolaInParole(regola)}. Vale dal ${giornoConIlPrimo(valeDal)}, per i canoni non ancora consegnati.`;
  // Un doppio invio, o un altro operatore arrivato prima: si dice quella che c'è.
  if (fatto === "compenso-gia" && regola) conferma = `La regola del compenso c'è già: ${regolaInParole(regola)}. Non è cambiato niente.`;

  conferma ??= confermaDellaPreferenza(fatto, scheda.incarico.preferenza);

  return data(
    {
      operatore,
      oggi,
      scheda,
      foglio,
      campo: foglio === "locazione" ? (DATI_DEL_CANONE.find((d) => d === q.get("campo")) ?? null) : null,
      conferma,
      // Un altro ha corretto il canone mentre questa pagina era aperta: il foglio si riapre con i dati nuovi, e lo dice.
      cambiata: foglio === "canone" && q.has("cambiata") && ultima ? giaCorretto(ultima.chi, ultima.giorno, ultima.dopo) : null,
      // Lo stesso per l'incarico, mentre si aggiungeva la regola del compenso (sessione 6a).
      incaricoCambiato: foglio === "compenso" && q.has("cambiata"),
      // L'identificativo della persona nuova nasce con il foglio: il secondo invio dello stesso modulo non la raddoppia.
      nuovoId: foglio === "proprietario" || foglio === "inquilino" ? crypto.randomUUID() : null,
      // Lo stesso per la società nuova, con un identificativo suo: persone, società e case non ne condividono mai uno.
      nuovaSocietaId: foglio === "proprietario" || foglio === "inquilino" ? crypto.randomUUID() : null,
      limiteDelNome: LUNGHEZZA_DEL_NOME,
    },
    { headers: NIENTE_CACHE },
  );
}

type ModuloDellaSocieta = { id: string } & Record<CampoDellaSocieta, string>;
const CAMPI_DELLA_SOCIETA: readonly CampoDellaSocieta[] = ["ragioneSociale", "partitaIva", "via", "civico", "comune"];

type Risposta =
  | { tipo: "ricerca"; scritto: string; persone: PersonaInElenco[]; altre: boolean; societa: SocietaInElenco[]; altreSocieta: boolean }
  | { tipo: "gia-c-e"; ruolo: Ruolo }
  | { tipo: "nome"; ruolo: Ruolo; manca: "nome" | "cognome"; modulo: { id: string; nome: string; cognome: string } }
  | { tipo: "stessa-persona"; ruolo: Ruolo; uguali: Omonimo[]; altre: boolean; modulo: { id: string; nome: string; cognome: string } }
  | { tipo: "societa"; ruolo: Ruolo; errori: ErroriDellaSocieta; gia: SocietaGiaInConnetto | null; modulo: ModuloDellaSocieta }
  | { tipo: "locazione"; errori: Record<string, ErroreDelCampo>; campi: Record<string, string> }
  | { tipo: "canone"; errori: ErroriDellaCorrezione; campi: Record<string, string> }
  | { tipo: "mese"; errori: ErroriDelMese; campi: Record<string, string> }
  | RispostaDelCompenso
  | RispostaDellaPreferenza;

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const modulo = await request.formData();
  if ([...modulo.keys()].length > CAMPI_MASSIMI) throw new Response(null, { status: 413 });
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  const qui = `/lavoro/case/${encodeURIComponent(params.casa)}`;
  const risposta = (r: Risposta, status = 200) => data(r, { status, headers: NIENTE_CACHE });
  const ruolo = campo("ruolo");

  switch (campo("intento")) {
    case "cerca": {
      const scritto = campo("q").slice(0, 100);
      const trovati = await cerca(accesso.db, chi, scritto);
      return risposta({
        tipo: "ricerca",
        scritto,
        persone: trovati.persone,
        altre: trovati.altrePersone,
        societa: trovati.societa,
        altreSocieta: trovati.altreSocieta,
      });
    }
    case "scegli": {
      if (!eRuolo(ruolo)) throw new Response(null, { status: 400 });
      // Una persona o una società trovata («Scegli»), o una società già in Connetto («Usa questa»): le regole di
      // aggiungiAllaCasa (stessa agenzia, casa attiva, regime «società» fisso) valgono per tutte.
      const personaId = campo("persona");
      const societaId = campo("societa");
      const scelta = personaId ? { ruolo, personaId } : { ruolo, societaId };
      const esito = await aggiungiAllaCasa(accesso.db, chi, params.casa, scelta);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "casa-attiva") return redirect(qui);
      if (esito.esito === "gia-c-e") return risposta({ tipo: "gia-c-e", ruolo }, 409);
      return redirect(personaId ? `${qui}?fatto=${ruolo}&persona=${personaId}` : `${qui}?fatto=${ruolo}&societa=${societaId}`);
    }
    case "nuova": {
      if (!eRuolo(ruolo)) throw new Response(null, { status: 400 });
      const scritto = { id: campo("id"), nome: campo("nome"), cognome: campo("cognome") };
      const esito = await aggiungiPersonaNuova(accesso.db, chi, params.casa, { ruolo, ...scritto, altra: campo("altra") === "1" });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "casa-attiva") return redirect(qui);
      if (esito.esito === "nome-mancante" || esito.esito === "cognome-mancante")
        return risposta({ tipo: "nome", ruolo, manca: esito.esito === "nome-mancante" ? "nome" : "cognome", modulo: scritto }, 400);
      if (esito.esito === "stessa-persona") return risposta({ tipo: "stessa-persona", ruolo, uguali: esito.uguali, altre: esito.altre, modulo: scritto });
      return redirect(`${qui}?fatto=${ruolo}&persona=${esito.personaId}`);
    }
    case "societa": {
      if (!eRuolo(ruolo)) throw new Response(null, { status: 400 });
      const scritto: ModuloDellaSocieta = {
        id: campo("id"),
        ...(Object.fromEntries(CAMPI_DELLA_SOCIETA.map((c) => [c, campo(c).slice(0, 200)])) as Record<CampoDellaSocieta, string>),
      };
      const esito = await aggiungiSocietaNuova(accesso.db, chi, params.casa, { ruolo, ...scritto });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "casa-attiva") return redirect(qui);
      if (esito.esito === "errori") return risposta({ tipo: "societa", ruolo, errori: esito.errori, gia: null, modulo: scritto }, 400);
      if (esito.esito === "gia-in-connetto") return risposta({ tipo: "societa", ruolo, errori: {}, gia: esito.societa, modulo: scritto }, 409);
      return redirect(`${qui}?fatto=${ruolo}&societa=${esito.societaId}`);
    }
    case "locazione": {
      const campi: Record<string, string> = {};
      for (const [nome, valore] of modulo) if (typeof valore === "string" && nome !== "intento") campi[nome] = valore.slice(0, 200);
      const esito = await salvaLocazione(accesso.db, chi, params.casa, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "casa-attiva") return redirect(qui);
      if (esito.esito === "errori") return risposta({ tipo: "locazione", errori: esito.errori, campi }, 400);
      if (esito.esito === "salvata") return redirect(`${qui}?fatto=${esito.attivata ? "attivata" : "locazione"}`);
      if (!esito.giaScritto) return redirect(esito.scritto ? `${qui}?fatto=locazione` : qui);
      return redirect(`${qui}?fatto=${esito.scritto ? "locazione-in-parte" : "locazione-gia-scritta"}`);
    }
    case "canone": {
      const campi = Object.fromEntries(["canone", "oneri", "giornoDiScadenza", "motivo", "versione"].map((nome) => [nome, campo(nome).slice(0, LUNGHEZZA_DEL_MOTIVO)]));
      const esito = await correggiIlCanone(accesso.db, chi, params.casa, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "non-si-corregge") return redirect(qui);
      if (esito.esito === "errori") return risposta({ tipo: "canone", errori: esito.errori, campi }, 400);
      return redirect(esito.esito === "corretta" ? `${qui}?fatto=canone` : `${qui}?foglio=canone&cambiata=1`);
    }
    case "mese": {
      const campi = Object.fromEntries(["mese", "canone", "oneri"].map((nome) => [nome, campo(nome).slice(0, 30)]));
      const esito = await aggiungiIlMese(accesso.db, chi, params.casa, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "non-si-aggiunge") return redirect(qui);
      if (esito.esito === "errori") return risposta({ tipo: "mese", errori: esito.errori, campi }, 400);
      return redirect(`${qui}?fatto=${esito.esito === "aggiunto" ? "mese" : "mese-gia"}&mese=${encodeURIComponent(campi.mese ?? "")}`);
    }
    case "compenso": {
      const regola = { come: campo("come").slice(0, 40), valore: campo("valore").slice(0, 30), iva: campo("iva").slice(0, 40) };
      const firme = [...modulo.keys()].filter((nome) => nome.startsWith("firma_")).map((nome) => ({ id: nome.slice("firma_".length), giorno: campo(nome).slice(0, 30) }));
      const esito = await aggiungiLaRegola(accesso.db, chi, params.casa, { ...regola, versione: campo("versione"), firme });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "non-serve") return redirect(qui);
      if (esito.esito === "errori") return risposta({ tipo: "compenso", errori: esito.errori, campi: { ...regola, firme } }, 400);
      if (esito.esito === "cambiata") return redirect(`${qui}?foglio=compenso&cambiata=1`);
      return redirect(`${qui}?fatto=${esito.esito === "aggiunta" ? "compenso" : "compenso-gia"}`);
    }
    case "preferenza": {
      const [scelta, fonte] = [campo("preferenza"), FONTI_DELLA_PREFERENZA.find((f) => f === campo("fonte"))];
      if (scelta !== "agenzia" && scelta !== "bonifico") throw new Response(null, { status: 400 });
      if (!fonte) return risposta({ tipo: "preferenza", scelta }, 400);
      const { esito } = await cambiaLaPreferenza(accesso.db, params.casa, scelta, { operatore: chi, fonte });
      if (esito === "non-trovata") nonTrovata();
      return redirect(`${qui}?fatto=${esito === "cambiata" ? "preferenza" : "preferenza-uguale"}`);
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

// La ricerca nel foglio e la barra in cima non cambiano la pagina: ricaricarla la segnerebbe di nuovo fra i recenti e
// cambierebbe l'identificativo della persona nuova.
export function shouldRevalidate({ formAction, formData, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (formAction === "/lavoro/cerca" || formData?.get("intento") === "cerca") return false;
  return defaultShouldRevalidate;
}

// --- Le parole della scheda.
const TIPI = { "4+4": "4+4 (canone libero)", "3+2": "3+2 (canone concordato)", transitorio: "Transitorio", studenti: "Per studenti" } as const;
const REGIMI = { cedolare: "Cedolare secca", ordinario: "Ordinario" } as const;
// Per una società proprietaria, scritto da Connetto e senza scelta (proposta 5 del pezzo 2-bis).
const REGIME_DELLA_SOCIETA = "Società (senza cedolare)";
const regimeDi = (p: SchedaDellaCasa["proprietari"][number]) => (p.tipo === "societa" ? REGIME_DELLA_SOCIETA : p.regime ? REGIMI[p.regime] : null);
const paginaDi = (p: ParteDellaCasa) => (p.tipo === "persona" ? `/lavoro/persone/${p.personaId}` : `/lavoro/societa/${p.societaId}`);
const REGISTRI = { annuale: "Annuale", "intera-durata": "Per l'intera durata" } as const;
const PRESSO = { proprietario: "Il proprietario", agenzia: "L'agenzia" } as const;
const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const durata = (mesi: number) =>
  mesi % 12 === 0 ? `${String(mesi / 12)} ${mesi === 12 ? "anno" : "anni"}` : `${String(mesi)} ${mesi === 1 ? "mese" : "mesi"}`;
// Una casa attiva con una locazione in corso a cui manca ancora qualcosa: si completa da qui (sessione 4d).
const daCompletare = (scheda: SchedaDellaCasa) => scheda.attiva && scheda.locazione !== null && scheda.mancanti.length > 0;
// Con tutto il resto già scritto, l'eventuale rimborso dell'assicurazione si può ancora aggiungere (sessione 4e): lo stesso
// foglio, con il suo nome.
const senzaAssicurazione = (scheda: SchedaDellaCasa) => scheda.attiva && scheda.locazione !== null && scheda.locazione.assicurazione === null;
// Canone, oneri e giorno che si possono correggere: a casa attiva, quando ci sono tutti e tre (sessione 5a).
function canoneDaCorreggere(scheda: SchedaDellaCasa): DatiDelCanone | null {
  const { canone, oneri, giornoDiScadenza } = scheda.locazione ?? {};
  return scheda.attiva && canone != null && oneri != null && giornoDiScadenza != null ? { canone, oneri, giornoDiScadenza } : null;
}
// I mesi di prima di Connetto che si possono ancora aggiungere, dal più recente (sessione 5e).
function daAggiungere(scheda: SchedaDellaCasa) {
  const canone = canoneDaCorreggere(scheda);
  const { dal, al = null } = scheda.locazione ?? {};
  if (!canone || !dal || !scheda.attivaDal) return [];
  return mesiDaPrima({ dal, al, attivaDal: scheda.attivaDal }, canone.giornoDiScadenza, scheda.aggiunti.map((m) => m.mese));
}
// Una casa attiva il cui incarico, firmato prima della sessione 6a, trattiene il compenso senza dire quanto (scelta K del
// pezzo 6): la regola si aggiunge da qui, con il foglio firmato di nuovo.
const regolaDaAggiungere = (scheda: SchedaDellaCasa) => scheda.attiva && scheda.incarico.bloccato && senzaRegola(scheda.incarico.dati);
function nomeDelFoglio(scheda: SchedaDellaCasa) {
  if (!scheda.attiva) return "Locazione in corso";
  return daCompletare(scheda) ? "Completa la locazione" : "Aggiungi il rimborso dell'assicurazione";
}
function comeSiCambia(scheda: SchedaDellaCasa) {
  const ilResto = canoneDaCorreggere(scheda)
    ? "Canone, oneri e giorno si correggono; il resto per ora non si cambia da qui."
    : "Il resto per ora non si cambia da qui.";
  if (daCompletare(scheda)) {
    return `Casa attiva: si scrive quello che è ancora da inserire${senzaAssicurazione(scheda) ? " e, se c'è, il rimborso dell'assicurazione" : ""}. ${ilResto}`;
  }
  const assicurazione = senzaAssicurazione(scheda) ? " Si aggiunge il rimborso dell'assicurazione, se il contratto lo prevede." : "";
  return `Casa attiva.${assicurazione} ${ilResto}`;
}

// A chi ƎE consegna il canone di una casa attiva; null se non passa da ƎE: allora non c'è niente da scegliere (sessione 6e).
function chiRiceve({ attiva, incarico: { dati, firmatari } }: SchedaDellaCasa) {
  const riceve = attiva && passaDaEE(dati) ? firmatari.find((f) => f.tipo === dati.indicata?.tipo && idDelFirmatario(f) === dati.indicata.id) : undefined;
  return riceve ? nomeDelFirmatario(riceve) : null;
}

// Le correzioni del canone, i mesi aggiunti, i cambi di come si consegna e, dalla fine del pezzo 6, le ultime consegne con la
// loro pagina: chi risponde al telefono le ritrova da qui. Dalla più recente, anche nello stesso giorno.
type VoceDelloStorico = { chiave: string; giorno: string; il: string; chi: string; titolo: string; righe: string[]; nota: string; a?: { href: string; testo: string } };
function vociDelloStorico(scheda: SchedaDellaCasa, oggi: string): VoceDelloStorico[] {
  const correzioni = scheda.correzioni.map((c) => ({
    chiave: String(c.versione),
    giorno: c.giorno,
    il: c.il,
    chi: c.chi,
    titolo: "Canone corretto",
    righe: cambiDellaCorrezione(c.prima, c.dopo),
    nota: `Motivo: ${c.motivo}`,
  }));
  const aggiunti = scheda.aggiunti.map((m: MeseAggiunto) => ({
    chiave: m.mese,
    giorno: m.giorno,
    il: m.il,
    chi: m.chi,
    titolo: "Mese aggiunto",
    righe: [`${nomeDeiMesi([m.mese])}: ${euro(m.importo)}`],
    nota: "Da prima di Connetto.",
  }));
  // Come si consegna il canone, dalla sessione 6e.
  const preferenze = scheda.preferenze.map((p, n) => ({ chiave: `preferenza-${String(n)}`, giorno: p.giorno, il: p.il, chi: p.chi, titolo: "Come si consegna il canone", righe: [`Da qui in poi ${IN_CHE_MODO[p.dopo]}`], nota: DA_DOVE[p.fonte] }));
  const consegne = scheda.consegne
    .slice(0, CONSEGNE_NELLO_STORICO)
    .toReversed()
    .map((c) => ({
      chiave: c.id,
      giorno: c.giorno,
      il: c.il,
      chi: c.da,
      titolo: "Canone consegnato",
      righe: [`${nomeDeiMesi(c.mesi)}: ${euro(c.importo)}`],
      nota: [chiHaRitirato(c), ...(c.mezzo === "bonifico" ? [statoDelBonifico(c, oggi)] : [])].join(" "),
      a: { href: paginaDellaConsegna(scheda.id, c.id), testo: `Apri la consegna${c.numero ? ` n.\u00a0${c.numero}` : ""}` },
    }));
  return [...preferenze, ...consegne, ...aggiunti, ...correzioni].toReversed().sort((a, b) => b.giorno.localeCompare(a.giorno) || Date.parse(b.il) - Date.parse(a.il));
}

// Le contabili di chi abita (sessione 7h): Sara le apre per aiutare chi chiama. Per scrivere «Soldi arrivati a…» servono comunque le parole di
// chi riceve, o l'estratto conto (PRODUCT.md §12, 26/12/2026).
function ContabiliDellaCasa({ contabili, oggi, className }: { contabili: SchedaDellaCasa["contabili"]; oggi: string; className: string }) {
  return (
    <section aria-labelledby="contabili" className={className}>
      <h2 id="contabili" className="text-sezione">
        Contabili di chi abita
      </h2>
      <p className="text-secondario text-testo-secondario">Una contabile dice che il bonifico è partito, non che è arrivato: da sola non basta per scrivere i soldi arrivati.</p>
      <ul>
        {contabili.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-3 last:border-b-0">
            <span className="flex min-w-0 flex-[1_1_16rem] flex-col gap-1">
              <span className="text-base wrap-anywhere">
                <span className="font-forte">{c.di}</span>, per {perIMesi(nomiDeiMesi(c.mesi, oggi))}, a {c.a}
              </span>
              <span className="text-secondario text-testo-secondario wrap-anywhere">
                Inviata {ilGiorno(c.inviata)}. {statoPerEE(c, ilGiorno)}.
              </span>
            </span>
            <a href={fileDellaContabilePerEE(c.id)} target="_blank" rel="noopener" className={ASPETTO.secondario}>
              Vedi la contabile<span className="sr-only"> di {c.di}, inviata {ilGiorno(c.inviata)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// «Dove si paga» di chi abita qui (sessione 7d): se il conto è cambiato torna da consegnare, e resta scritto qui finché non è fatto,
// anche se nessuno passa in agenzia. Da fare sta in cima, fatto sta con i dati da leggere.
function DoveSiPagaDellaCasa({ scheda, className }: { scheda: SchedaDellaCasa; className: string }) {
  const { dati, firmatari } = scheda.incarico;
  const manca = scheda.doveSiPaga.some((x) => x.consegnatoIl === null);
  const indicata = dati.dovePaga === "bonifico-proprietario" ? firmatari.find((f) => f.tipo === dati.indicata?.tipo && idDelFirmatario(f) === dati.indicata.id) : undefined;
  const senzaIban = dati.dovePaga !== "agenzia" && scheda.doveSiPaga.every((x) => x.conto === null);
  return (
    <section aria-labelledby="dove-si-paga" className={`flex min-w-0 flex-col gap-3 ${className}`}>
      <h2 id="dove-si-paga" className="text-sezione">
        {manca ? "«Dove si paga» da consegnare" : "«Dove si paga»"}
      </h2>
      <ul className="flex flex-col">
        {scheda.doveSiPaga.map((x) => (
          <li key={x.personaId} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-linea-leggera py-3">
            <span className="flex min-w-0 flex-[1_1_15rem] flex-col">
              <span className="text-base font-forte wrap-anywhere">{x.nome}</span>
              <span className={`text-base wrap-anywhere ${x.consegnatoIl === null ? "text-ambra" : "text-testo-secondario"}`}>
                {x.consegnatoIl !== null
                  ? comEArrivato(x.come, x.consegnatoIl)
                  : x.cambiatoIl
                    ? `Da ridare: il foglio che ha è di prima, il conto di adesso è del ${giorno(x.cambiatoIl)}`
                    : "Non l'ha ancora ricevuto"}
              </span>
            </span>
            {x.consegnatoIl === null && (
              <Link to={`/lavoro/persone/${x.personaId}`} className={ASPETTO.secondario}>
                Apri «Al banco» di {x.nome}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {senzaIban && (
        <p className="text-base text-testo-secondario wrap-anywhere">
          {indicata ? (
            <>
              L&apos;IBAN di{" "}
              <Link to={indicata.tipo === "persona" ? `/lavoro/persone/${indicata.personaId}` : `/lavoro/societa/${indicata.societaId}`} className="font-forte text-rame underline underline-offset-4">
                {nomeDelFirmatario(indicata)}
              </Link>{" "}
              non è ancora in Connetto: si scrive nella sua pagina, in agenzia. Fino ad allora sul foglio si scrive a mano.
            </>
          ) : (
            "L'IBAN di ƎE non è ancora in Connetto: lo scrive chi gestisce Connetto. Fino ad allora sul foglio si scrive a mano."
          )}
        </p>
      )}
    </section>
  );
}

function DaInserire() {
  return <span className="font-forte text-ambra">da inserire</span>;
}

function Dato({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2 last:border-b-0">
      <dt className="min-w-0 text-secondario text-testo-secondario wrap-anywhere">{etichetta}</dt>
      <dd className="min-w-0 text-right text-base wrap-anywhere">{children}</dd>
    </div>
  );
}

function Gruppo({ titolo, azione, children }: { titolo: string; azione?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h3 className="border-b border-linea pb-2 text-occhiello uppercase tracking-wide text-testo-secondario">{titolo}</h3>
      <dl className="flex flex-col">{children}</dl>
      {azione}
    </div>
  );
}

// Una delle cose che servono per attivare la casa: fatta o no (icona e parole), e accanto il suo passo.
function Passo({ titolo, fatto = false, testo, children }: { titolo: string; fatto?: boolean; testo: string; children?: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-linea-leggera py-4 last:border-b-0">
      <span className="flex min-w-0 flex-[1_1_15rem] gap-3">
        <span className={`grid size-7 shrink-0 place-items-center rounded-full ${fatto ? "bg-verde-fondo text-verde" : "bg-ambra-fondo text-ambra"}`}>
          <Icona nome={fatto ? "spunta" : "orologio"} spessa className="size-4" />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-base font-forte">{titolo}</span>
          <span className="text-secondario text-testo-secondario wrap-anywhere">{testo}</span>
        </span>
      </span>
      {children}
    </li>
  );
}

const pillola = "flex min-h-12 items-center justify-center rounded-full px-5 py-2 text-center text-base font-forte wrap-anywhere";
const ASPETTO = {
  principale: `${pillola} bg-principale text-su-principale`,
  secondario: `${pillola} bg-pulsante-secondario text-testo`,
  // Un'aggiunta possibile, non il passo da fare: più leggera, in fondo al suo elenco.
  leggero: "-ml-1 inline-flex min-h-11 items-center gap-2 self-start rounded-full px-1 text-base font-forte text-rame underline-offset-4 hover:underline",
} as const;

export default function Casa() {
  const pagina = useLoaderData<typeof loader>();
  const risposta = useActionData<typeof action>();
  const navigate = useNavigate();
  const occupato = useNavigation().state === "submitting";
  const { scheda } = pagina;
  const qui = `/lavoro/case/${scheda.id}`;
  const l = scheda.locazione;
  const daCorreggere = canoneDaCorreggere(scheda);
  const mesiAggiungibili = daAggiungere(scheda);
  const valeDal = regolaValeDal(scheda.incarico);
  // Chi firma l'incarico: i proprietari di oggi (per una società il suo rappresentante di oggi), e chi deve ancora firmare.
  const firmatari = scheda.incarico.firmatari;
  const daFirmare = firmatari.filter((f) => !f.firma);
  const incaricoFirmato = firmatari.length > 0 && daFirmare.length === 0;
  // L'adesione di un proprietario basta per attivare la casa (PRODUCT.md §10.2, punto 3; sessione 3b).
  const adesione = adesioneDellaProprieta(firmatari);
  // Il foglio si consegna solo con l'incarico firmato da tutti; per una società in affitto arriva con il pezzo 17-bis.
  const doveSiPaga = scheda.doveSiPaga.length === 0 || cosaMancaAllIncarico(scheda.incarico) !== null ? null : scheda.doveSiPaga.some((x) => x.consegnatoIl === null) ? "da-consegnare" : "consegnato";
  // I dati del canone, dal contratto: insieme sono una cosa sola (decisioni dell'utente del 21/12/2026; sessione 4a).
  const datiMancanti = DATI_DEL_CANONE.filter((d) => scheda.mancanti.includes(d));
  const [primoDato] = datiMancanti;
  const mancano = (incaricoFirmato ? 0 : 1) + (adesione ? 0 : 1) + (primoDato ? 1 : 0);
  // Con le firme e l'adesione già fatte, la casa si attiva salvando la locazione; poi si scrive solo quello che manca.
  const siAttivaSalvando = !scheda.attiva && incaricoFirmato && adesione !== null;

  // Il foglio si chiude con «Annulla» o con Esc; il fuoco torna sul pulsante che l'ha aperto.
  const daRiprendere = useRef<string | null>(null);
  const chiudi = () => {
    daRiprendere.current = pagina.campo ? "dati" : pagina.foglio;
    void navigate(qui, { replace: true, preventScrollReset: true });
  };
  useEffect(() => {
    if (pagina.foglio || !daRiprendere.current) return;
    const pulsante = (apre: string) => document.querySelector<HTMLElement>(`[data-apre="${apre}"]`);
    // «Completa la locazione» non c'è più se intanto i dati sono stati scritti (collegamento vecchio): resta «Modifica».
    (pulsante(daRiprendere.current) ?? pulsante("locazione"))?.focus();
    daRiprendere.current = null;
  }, [pagina.foglio]);

  const apri = (foglio: NomeDelFoglio, testo: string, aspetto: keyof typeof ASPETTO, dato?: DatoDelCanone) => (
    <Link to={`${qui}?foglio=${dato ? alCampo(dato) : foglio}`} preventScrollReset data-apre={dato ? "dati" : foglio} className={ASPETTO[aspetto]}>
      {aspetto === "leggero" && <Icona nome={foglio === "canone" ? "matita" : "piu"} spessa className="size-4" />}
      {testo}
    </Link>
  );

  // Un «Apri «Al banco» di …» per ciascuno che deve ancora firmare (DESIGN.md, «Al banco», 21/12/2026); per una società
  // quello del suo rappresentante di oggi. Con l'incarico firmato da tutti, quello del primo, per l'adesione. Sta nella riga
  // della cosa che risolve.
  const riceve = chiRiceve(scheda);
  const alBanco = (
    <div className="flex min-w-0 flex-[1_1_15rem] flex-col gap-2 laterale:max-w-sm laterale:flex-[0_1_auto]">
      {(incaricoFirmato ? firmatari.slice(0, 1) : daFirmare).map((f, n) => {
        const classi = ASPETTO[n === 0 ? "principale" : "secondario"];
        if (f.tipo === "persona")
          return (
            <Link key={f.personaId} to={`/lavoro/persone/${f.personaId}`} className={classi}>
              Apri «Al banco» di {f.nome}
            </Link>
          );
        if (f.rappresentante)
          return (
            <Link key={f.societaId} to={`/lavoro/persone/${f.rappresentante.personaId}`} className={classi}>
              Apri «Al banco» di {f.rappresentante.nome} · per {f.ragioneSociale}
            </Link>
          );
        return (
          <p key={f.societaId} className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-ambra wrap-anywhere">
            {f.ragioneSociale} non ha un rappresentante oggi:{" "}
            <Link to={`/lavoro/societa/${f.societaId}`} className="font-forte underline underline-offset-4">
              aggiungilo nella sua pagina
            </Link>
            .
          </p>
        );
      })}
    </div>
  );
  const riquadroDaLeggere = "flex min-w-0 flex-col rounded-carta border border-linea bg-carta p-5 laterale:p-6";

  return (
    <Telaio operatore={pagina.operatore} scheda="case">
      {/* Un solo riquadro in cima: a sinistra quale casa è e in che stato, a destra cosa manca e il passo da fare. */}
      <div className={`grid gap-x-3 rounded-riquadro bg-carta p-3 shadow-carta ${scheda.attiva ? "" : "due-colonne:grid-cols-[19rem_minmax(0,1fr)]"}`}>
        {/* Con il testo grande il testo va sotto il disegno: accanto, «dall'attivazione» non ci starebbe (fine del pezzo 2). */}
        <section
          aria-labelledby="indirizzo"
          className={`flex flex-wrap items-center gap-x-5 gap-y-3 rounded-interno bg-accento-fondo p-4 ${
            scheda.attiva ? "" : "due-colonne:flex-col due-colonne:flex-nowrap due-colonne:items-start due-colonne:justify-between due-colonne:p-5"
          }`}
        >
          <DisegnoDellaCasa className={`-m-2 size-24 shrink-0 ${scheda.attiva ? "" : "due-colonne:m-0 due-colonne:-mt-3 due-colonne:size-40 due-colonne:self-center"}`} />
          <div className={`flex min-w-0 flex-[1_1_11rem] flex-col gap-1 wrap-anywhere ${scheda.attiva ? "" : "due-colonne:flex-none"}`}>
            <h1 id="indirizzo" className="text-titolo wrap-anywhere">
              {scheda.via} {scheda.civico}
              {scheda.interno ? `, int. ${scheda.interno}` : ""}
            </h1>
            <p className="text-base text-testo-secondario">{scheda.comune}</p>
            <p className="mt-1 flex gap-2 text-base">
              <Icona nome={scheda.attiva ? "spunta" : "orologio"} spessa className={`mt-1 size-4 ${scheda.attiva ? "text-verde" : "text-ambra"}`} />
              {scheda.attiva ? (
                <span className="font-forte text-verde">Attiva</span>
              ) : (
                <span className="min-w-0">
                  <span className="font-forte text-ambra">Non ancora attiva.</span> I clienti la vedono dall&apos;attivazione.
                </span>
              )}
            </p>
          </div>
        </section>

        {!scheda.attiva && (
          <section aria-labelledby="per-attivarla" className="flex min-w-0 flex-col px-2 pt-5 pb-2 laterale:px-5 laterale:pb-3 due-colonne:pt-4">
            <h2 id="per-attivarla" className="text-sezione">
              {mancano === 1 ? "Per attivarla manca 1 cosa" : `Per attivarla mancano ${String(mancano)} cose`}
            </h2>
            <ul className="flex flex-col">
              {!incaricoFirmato && (
                <Passo
                  titolo="Incarico di gestione"
                  testo={
                    firmatari.length === 0
                      ? "Si firma al banco con la proprietà."
                      : scheda.incarico.bloccato
                        ? `Manca la firma di ${inElenco(daFirmare.map(nomeDelFirmatario))}.`
                        : `Si firma al banco: da firmare da ${inElenco(firmatari.map(nomeDelFirmatario))}.`
                  }
                >
                  {firmatari.length > 0 && alBanco}
                </Passo>
              )}
              <Passo
                titolo="Adesione della proprietà"
                fatto={adesione !== null}
                testo={
                  adesione?.adesione
                    ? `C'è già: quella di ${nomeDelFirmatario(adesione)}, attiva dal ${giornoConIlPrimo(adesione.adesione.giorno)}.`
                    : "Si firma al banco, su un foglio separato dall'incarico."
                }
              >
                {incaricoFirmato && !adesione && alBanco}
              </Passo>
              {primoDato && (
                <Passo titolo="Dati del canone" testo={`${datiDelCanoneInParole(datiMancanti).replace(/^m/, "M")}: ${siCopianoDalContratto(datiMancanti)}.`}>
                  {/* Se mancano solo loro, sono il passo da fare: «Al banco» non ha altro da chiudere. */}
                  {apri("locazione", "Completa la locazione", mancano === 1 ? "principale" : "secondario", primoDato)}
                </Passo>
              )}
            </ul>
            {firmatari.length === 0 && (
              <p className="py-2 text-base text-testo-secondario">«Al banco» si apre dalla proprietà: aggiungi prima un proprietario.</p>
            )}
            {/* Dove si paga a chi possiede i soldi arrivati si scrivono anche senza inquilini (sessione 7f). */}
            {scheda.inquilini.length === 0 && scheda.incarico.dati.dovePaga !== "bonifico-proprietario" && (
              <p className="flex items-start gap-2 border-t border-linea-leggera py-3 text-base text-ambra">
                <Icona nome="orologio" spessa className="mt-1 size-4" />
                <span>Nessun inquilino ancora: senza, non si registrano gli incassi. Aggiungilo prima: a casa attiva, per ora, non si può.</span>
              </p>
            )}
            <p className="mt-auto border-t border-linea-leggera pt-3 text-secondario text-testo-secondario">Il resto si completa anche dopo l&apos;attivazione.</p>
          </section>
        )}
      </div>

      {pagina.conferma && <Conferma testo={pagina.conferma} />}
      {scheda.daConsegnare && <RegistraLaConsegna casa={scheda.daConsegnare} titolo={`A ${scheda.daConsegnare.chi ?? ""}`} principale={!scheda.daConsegnare.mancaLaRegola} />}
      {[...Map.groupBy(scheda.perIlBonifico, (a) => a.locazioneId).values()].map((inquilini, n) => (
        <RegistraIlBonifico
          key={inquilini[0]?.locazioneId}
          inquilini={inquilini}
          titolo={`In affitto: ${inElenco(inquilini.map((a) => a.chi))}`}
          oggi={pagina.oggi}
          principale={n === 0 && inquilini[0]?.dovePaga === "bonifico-ee" && inquilini[0].mese !== null && !scheda.daConsegnare}
          daCasa
        />
      ))}
      {scheda.perLArrivo.map((a, n) => (
        <SoldiArrivati key={`${a.locazioneId}-${a.aChiId}`} casaId={scheda.id} affitto={a} oggi={pagina.oggi} principale={n === 0 && a.adesso && a.mese !== null && !scheda.daConsegnare} />
      ))}

      {scheda.contabili.length > 0 && <ContabiliDellaCasa contabili={scheda.contabili} oggi={pagina.oggi} className={`${riquadroDaLeggere} gap-3`} />}

      {doveSiPaga === "da-consegnare" && <DoveSiPagaDellaCasa scheda={scheda} className="rounded-carta bg-carta p-6 shadow-carta" />}

      {/* Schede da leggere: un contorno, senza l'ombra di ciò che si tocca. */}
      <div className="grid gap-6 due-colonne:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <section aria-labelledby="persone-della-casa" className={`${riquadroDaLeggere} gap-5`}>
          <h2 id="persone-della-casa" className="text-sezione">
            Persone
          </h2>
          <div className="flex flex-col gap-1">
            <h3 className="border-b border-linea pb-2 text-occhiello uppercase tracking-wide text-testo-secondario">Proprietari</h3>
            {scheda.proprietari.length === 0 ? (
              <p className="py-2 text-base text-testo-secondario">Nessun proprietario ancora.</p>
            ) : (
              <ul className="flex flex-col">
                {scheda.proprietari.map((p) => (
                  <li key={idDellaParte(p)} className="flex flex-wrap items-center justify-between gap-x-4 border-b border-linea-leggera py-1 last:border-b-0">
                    <Link to={paginaDi(p)} className="flex min-h-11 items-center text-base font-forte text-rame underline underline-offset-4 wrap-anywhere">
                      {nomeDellaParte(p)}
                    </Link>
                    <span className="text-secondario">
                      <span className="text-testo-secondario">Regime: </span>
                      {regimeDi(p) ?? <DaInserire />}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!scheda.attiva && apri("proprietario", "Aggiungi un proprietario", "leggero")}
          </div>
          <div className="flex flex-col gap-1">
            <h3 className="border-b border-linea pb-2 text-occhiello uppercase tracking-wide text-testo-secondario">Inquilini</h3>
            {scheda.inquilini.length === 0 ? (
              <p className="py-2 text-base text-testo-secondario">Nessun inquilino ancora.</p>
            ) : (
              <ul className="flex flex-col">
                {scheda.inquilini.map((p) => (
                  <li key={idDellaParte(p)} className="flex flex-wrap items-center justify-between gap-x-4 border-b border-linea-leggera py-1 last:border-b-0">
                    <Link to={paginaDi(p)} className="flex min-h-11 items-center text-base font-forte text-rame underline underline-offset-4 wrap-anywhere">
                      {nomeDellaParte(p)}
                    </Link>
                    <span className="text-secondario">
                      <span className="text-testo-secondario">Ingresso: </span>
                      {p.dal ? giorno(p.dal) : <DaInserire />}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!scheda.attiva && apri("inquilino", "Aggiungi un inquilino", "leggero")}
          </div>
          {scheda.attiva && (
            <p className="text-secondario text-testo-secondario">Casa attiva: per ora le persone non si cambiano da qui.</p>
          )}
        </section>

        <section aria-labelledby="locazione" className={`${riquadroDaLeggere} gap-5`}>
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-3">
            <h2 id="locazione" className="text-sezione">
              Locazione
            </h2>
            {!scheda.attiva && apri("locazione", "Modifica", "secondario")}
            {(daCompletare(scheda) || senzaAssicurazione(scheda)) && apri("locazione", nomeDelFoglio(scheda), "secondario")}
          </div>
          {scheda.attiva && (
            <p className="text-secondario text-testo-secondario">
              {comeSiCambia(scheda)}
            </p>
          )}
          <div className="grid items-start gap-x-10 gap-y-6 stanza:grid-cols-2">
            <Gruppo titolo="Contratto">
              <Dato etichetta="Tipo">{l?.tipo ? TIPI[l.tipo] : <DaInserire />}</Dato>
              <Dato etichetta="Stipula">{l?.stipula ? giorno(l.stipula) : <DaInserire />}</Dato>
              <Dato etichetta="Decorrenza">{l?.dal ? giorno(l.dal) : <DaInserire />}</Dato>
              <Dato etichetta="Durata">{l?.durataMesi ? durata(l.durataMesi) : <DaInserire />}</Dato>
            </Gruppo>
            <Gruppo titolo="Canone del mese" azione={
                daCorreggere && (
                  <>
                    {apri("canone", "Correggi il canone", "leggero")}
                    {mesiAggiungibili.length > 0 && apri("mese", "Aggiungi un mese da prima di Connetto", "leggero")}
                  </>
                )
              }
            >
              <Dato etichetta="Canone">{l?.canone != null ? euro(l.canone) : <DaInserire />}</Dato>
              <Dato etichetta="Oneri accessori in acconto">{l?.oneri != null ? euro(l.oneri) : <DaInserire />}</Dato>
              <Dato etichetta="Si paga entro il giorno">{l?.giornoDiScadenza != null ? `${String(l.giornoDiScadenza)} del mese` : <DaInserire />}</Dato>
              <Dato etichetta="Rimborso dell'assicurazione">
                {l?.assicurazione == null ? (
                  "nessuno"
                ) : (
                  <>
                    {euro(l.assicurazione)}, {l.assicurazioneMese ? `a ${MESI[l.assicurazioneMese - 1] ?? ""}` : <>mese <DaInserire /></>}
                  </>
                )}
              </Dato>
            </Gruppo>
            <Gruppo titolo="Fisco e registro">
              {scheda.proprietari.map((p) => (
                <Dato key={idDellaParte(p)} etichetta={`Regime di ${nomeDellaParte(p)}`}>
                  {regimeDi(p) ?? <DaInserire />}
                </Dato>
              ))}
              <Dato etichetta="Registro">{l?.registro ? REGISTRI[l.registro] : <DaInserire />}</Dato>
              <Dato etichetta="Estremi della registrazione">{l?.registrazione ?? <DaInserire />}</Dato>
              <Dato etichetta="Clausola ISTAT">{l?.istat == null ? <DaInserire /> : l.istat === 0 ? "Nessuna" : `${String(l.istat)}%`}</Dato>
            </Gruppo>
            <Gruppo titolo="Deposito">
              <Dato etichetta="Importo">{l?.deposito == null ? <DaInserire /> : l.deposito === 0 ? "Nessun deposito" : euro(l.deposito)}</Dato>
              {(l?.deposito ?? 0) > 0 && <Dato etichetta="Presso">{l?.depositoPresso ? PRESSO[l.depositoPresso] : <DaInserire />}</Dato>}
            </Gruppo>
          </div>
        </section>

        {/* Dalla prima firma i dati dell'incarico non cambiano più: la scheda li mostra (fine del pezzo 3, Sara simulata). */}
        <div role="group" aria-labelledby="dall-incarico" className={`${riquadroDaLeggere} gap-3 due-colonne:col-span-2`}>
          <p id="dall-incarico" className="text-sezione">
            Dall&apos;incarico
          </p>
          {scheda.incarico.bloccato ? (
            <>
              <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(11rem,100%),1fr))] gap-x-6">
                {/* Come si calcola il compenso, o da quando vale, sta accanto alla riga che completa. */}
                {datiInParole(scheda.incarico.dati, scheda.incarico.firmatari).flatMap((r): { etichetta: string; valore: ReactNode }[] => {
                  if (r.etichetta === A_CHI_SI_CONSEGNA && riceve)
                    return [r, { etichetta: "Come preferisce riceverlo", valore: <>{IN_CHE_MODO[scheda.incarico.preferenza ?? "agenzia"]} · <CambiaLaPreferenza a={`${qui}?foglio=preferenza`} casa={scheda.indirizzo} /></> }];
                  if (r.etichetta !== COMPENSO) return [r];
                  if (regolaDaAggiungere(scheda)) return [r, { etichetta: "Come si calcola il compenso", valore: <DaInserire /> }];
                  return valeDal ? [r, { etichetta: "Il compenso vale", valore: `dal ${giornoConIlPrimo(valeDal)}, per i canoni non ancora consegnati` }] : [r];
                }).map((r) => (
                  <div key={r.etichetta} className="flex flex-col border-t border-linea-leggera py-2">
                    <dt className="text-secondario text-testo-secondario">{r.etichetta}</dt>
                    <dd className="text-base wrap-anywhere">{r.valore}</dd>
                  </div>
                ))}
              </dl>
              {regolaDaAggiungere(scheda) && (
                <>
                  <p className="text-secondario text-testo-secondario">Senza la regola del compenso, chi possiede non legge quanto riceverà e la consegna non si registra.</p>
                  {apri("compenso", "Aggiungi la regola del compenso", "leggero")}
                </>
              )}
            </>
          ) : (
            <p className="text-secondario text-testo-secondario">
              Data, termine di consegna del canone, pagamenti parziali, compenso, dove paga l&apos;inquilino e a chi si consegna il canone si
              scrivono alla firma dell&apos;incarico, al banco.
            </p>
          )}
        </div>

        {doveSiPaga === "consegnato" && <DoveSiPagaDellaCasa scheda={scheda} className={`${riquadroDaLeggere} due-colonne:col-span-2`} />}

        {/* Com'era prima, chi l'ha corretto e perché: le versioni restano (PRODUCT.md §7). Dalla 5e anche i mesi aggiunti. La
            voce più recente in cima. */}
        {scheda.correzioni.length + scheda.aggiunti.length + scheda.preferenze.length + scheda.consegne.length > 0 && (
          <section aria-labelledby="storico" className={`${riquadroDaLeggere} gap-3 due-colonne:col-span-2`}>
            <h2 id="storico" className="text-sezione">
              Storico
            </h2>
            <ul className="flex flex-col">
              {vociDelloStorico(scheda, pagina.oggi).map((v) => (
                <li key={v.chiave} className="grid gap-x-6 gap-y-1 border-t border-linea-leggera py-3 laterale:grid-cols-[13rem_minmax(0,1fr)]">
                  <p className="flex flex-col">
                    <span className="text-base font-forte">{v.titolo}</span>
                    <span className="text-secondario text-testo-secondario wrap-anywhere">
                      {giorno(v.giorno)}, {v.chi}
                    </span>
                  </p>
                  <div className="flex min-w-0 flex-col gap-1">
                    <ul className="flex flex-col text-base tabular-nums">
                      {v.righe.map((riga) => (
                        <li key={riga}>{unita(riga)}</li>
                      ))}
                    </ul>
                    <p className="text-secondario text-testo-secondario wrap-anywhere">{v.nota}</p>
                    {v.a && (
                      <Link to={v.a.href} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4">
                        {v.a.testo}
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {scheda.consegne.length > CONSEGNE_NELLO_STORICO && (
              <p className="text-secondario text-testo-secondario">Delle consegne del canone qui ci sono le ultime {CONSEGNE_NELLO_STORICO}.</p>
            )}
          </section>
        )}
      </div>

      {(pagina.foglio === "proprietario" || pagina.foglio === "inquilino") && (
        <FoglioPersona
          key={pagina.foglio}
          ruolo={pagina.foglio}
          qui={qui}
          nuovoId={pagina.nuovoId ?? ""}
          nuovaSocietaId={pagina.nuovaSocietaId ?? ""}
          limiteDelNome={pagina.limiteDelNome}
          risposta={risposta && "ruolo" in risposta && risposta.ruolo === pagina.foglio ? risposta : risposta?.tipo === "ricerca" ? risposta : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "locazione" && (
        <FoglioLocazione
          scheda={scheda}
          qui={qui}
          campoDaScrivere={pagina.campo}
          siAttivaSalvando={siAttivaSalvando}
          risposta={risposta?.tipo === "locazione" ? risposta : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "canone" && l && daCorreggere && (
        <FoglioCanone
          // Con una versione nuova il foglio riparte dai dati nuovi.
          key={l.versione}
          adesso={daCorreggere}
          versione={l.versione}
          // Un mese da prima di Connetto ha la cifra scritta a mano: la correzione non lo tocca.
          mesi={scheda.perCorreggere?.mesi.filter((m) => !m.daPrima) ?? []}
          daPrima={scheda.aggiunti.length > 0}
          affitto={{ dal: l.dal ?? pagina.oggi, al: l.al, attivaDal: scheda.attivaDal ?? pagina.oggi }}
          oggi={pagina.oggi}
          qui={qui}
          cambiata={pagina.cambiata}
          risposta={risposta?.tipo === "canone" ? risposta : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "compenso" && (
        <FoglioDelCompenso
          stato={scheda.incarico}
          mese={l?.canone != null && l.oneri != null ? { canone: l.canone, oneri: l.oneri } : null}
          qui={qui}
          cambiata={pagina.incaricoCambiato}
          risposta={risposta?.tipo === "compenso" ? risposta : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "preferenza" && riceve && (
        <FoglioDellaPreferenza
          casaId={scheda.id}
          chi={riceve}
          preferenza={scheda.incarico.preferenza}
          chiediLaFonte
          risposta={risposta?.tipo === "preferenza" ? risposta : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "mese" && daCorreggere && (
        <FoglioMese
          mesi={mesiAggiungibili}
          canone={daCorreggere}
          qui={qui}
          risposta={risposta?.tipo === "mese" ? risposta : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
    </Telaio>
  );
}

// --- «Aggiungi un proprietario» / «Aggiungi un inquilino»: prima la ricerca fra le persone e, dalla 2-bis b, le società
// dell'agenzia, con la riga «chi è e dove» (per la società la partita IVA e le case) e «Scegli»; sotto «Non c'è? Aggiungi
// una persona nuova», con nome e cognome (scelta D), e «Aggiungi una società nuova». Con nome e cognome di una persona
// che c'è già, la domanda «È la stessa persona?».
function FoglioPersona({
  ruolo,
  qui,
  nuovoId,
  nuovaSocietaId,
  limiteDelNome,
  risposta,
  chiudi,
  occupato,
}: {
  ruolo: Ruolo;
  qui: string;
  nuovoId: string;
  nuovaSocietaId: string;
  limiteDelNome: number;
  risposta: Risposta | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  const ricerca = useFetcher<Risposta>();
  const [scritto, setScritto] = useState(risposta?.tipo === "ricerca" ? risposta.scritto : "");
  const azione = `${qui}?foglio=${ruolo}`;
  const titolo = ruolo === "proprietario" ? "Aggiungi un proprietario" : "Aggiungi un inquilino";
  const { submit } = ricerca;
  const testo = scritto.trim();
  useEffect(() => {
    if (!daCercare(testo)) return;
    const attesa = setTimeout(() => void submit({ intento: "cerca", q: testo }, { method: "post", action: azione }), 150);
    return () => {
      clearTimeout(attesa);
    };
  }, [testo, submit, azione]);
  // Senza JavaScript la ricerca è un invio della pagina, e la risposta arriva con la pagina.
  // Con il campo svuotato i risultati di prima spariscono, come nella barra in cima.
  const ultima = ricerca.data?.tipo === "ricerca" ? ricerca.data : risposta?.tipo === "ricerca" ? risposta : null;
  const trovati = daCercare(testo) ? ultima : null;
  const nessunaTrovata = trovati !== null && trovati.persone.length + trovati.societa.length === 0;
  // «1 persona trovata», «Più di 10 persone trovate», «1 persona e 1 società trovate» (dati limite, fine del pezzo 2).
  const unaSola = trovati !== null && trovati.persone.length + trovati.societa.length === 1 && !trovati.altre && !trovati.altreSocieta;
  const quanteTrovate = trovati
    ? `${conteggioDeiGruppi([
        { n: trovati.persone.length, altre: trovati.altre, una: "persona", tante: "persone" },
        { n: trovati.societa.length, altre: trovati.altreSocieta, una: "società", tante: "società" },
      ])} ${unaSola ? "trovata" : "trovate"}`
    : "";
  const stessa = risposta?.tipo === "stessa-persona" ? risposta : null;
  const nome = risposta?.tipo === "nome" ? risposta : null;
  const modulo = stessa?.modulo ?? nome?.modulo ?? { id: nuovoId, nome: "", cognome: "" };
  const domanda = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (stessa) domanda.current?.focus();
  }, [stessa]);
  const quanti = String(stessa?.uguali.length ?? 0);
  const domandaPerTante = stessa?.altre
    ? `In Connetto ci sono già più di ${quanti} persone con questo nome. Qui le prime ${quanti}: è una di loro?`
    : `In Connetto ci sono già ${quanti} persone con questo nome. È una di loro?`;

  return (
    <Foglio id="foglio-persona" titolo={titolo} chiudi={chiudi}>
      {stessa ? (
        <div className="flex flex-col gap-4">
          <p ref={domanda} tabIndex={-1} role="alert" className="text-base outline-offset-2">
            {stessa.uguali.length === 1 && stessa.uguali[0] ? (
              <>
                In Connetto c&apos;è già{" "}
                <span className="font-forte">
                  {stessa.uguali[0].nome} {stessa.uguali[0].cognome}
                </span>{" "}
                · {stessa.uguali[0].riga}. È la stessa persona?
              </>
            ) : (
              domandaPerTante
            )}
          </p>
          <ul className="flex flex-col gap-3">
            {stessa.uguali.map((u) => (
              <li key={u.id}>
                <Form method="post" action={azione} className="flex flex-col gap-2">
                  <input type="hidden" name="intento" value="scegli" />
                  <input type="hidden" name="ruolo" value={ruolo} />
                  <input type="hidden" name="persona" value={u.id} />
                  {stessa.uguali.length > 1 && (
                    <p id={`uguale-${u.id}`} className="text-base">
                      <span className="font-forte">
                        {u.nome} {u.cognome}
                      </span>{" "}
                      <span className="text-testo-secondario">· {u.riga}</span>
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={occupato}
                    aria-describedby={stessa.uguali.length > 1 ? `uguale-${u.id}` : undefined}
                    className={principaleNelFoglio}
                  >
                    {stessa.uguali.length > 1 ? `Sì, usa ${u.nome} ${u.cognome}` : "Sì, usa questa"}
                  </button>
                </Form>
              </li>
            ))}
          </ul>
          {stessa.altre && <p className="text-base">Se non è fra queste, annulla e cercala scrivendo anche l&apos;indirizzo.</p>}
          <Form method="post" action={azione} className={filaDelFoglio}>
            <input type="hidden" name="intento" value="nuova" />
            <input type="hidden" name="ruolo" value={ruolo} />
            <input type="hidden" name="id" value={stessa.modulo.id} />
            <input type="hidden" name="nome" value={stessa.modulo.nome} />
            <input type="hidden" name="cognome" value={stessa.modulo.cognome} />
            <input type="hidden" name="altra" value="1" />
            <button type="submit" disabled={occupato} className={secondarioNelFoglio}>
              No, è un&apos;altra persona
            </button>
          </Form>
          <div className={filaDelFoglio}>
            <AnnullaNelFoglio />
          </div>
        </div>
      ) : (
        <>
          <Form
            method="post"
            action={azione}
            role="search"
            className="flex flex-col gap-2"
            onSubmit={(evento) => {
              evento.preventDefault();
              if (daCercare(testo)) void submit({ intento: "cerca", q: testo }, { method: "post", action: azione });
            }}
          >
            <input type="hidden" name="intento" value="cerca" />
            <label htmlFor="cerca-persona" className="text-base font-forte">
              Cerca fra le persone e le società dell&apos;agenzia
            </label>
            <div className="flex gap-2">
              <input
                id="cerca-persona"
                name="q"
                type="search"
                autoComplete="off"
                spellCheck={false}
                maxLength={100}
                placeholder="Nome, ragione sociale, indirizzo o partita IVA"
                defaultValue={risposta?.tipo === "ricerca" ? risposta.scritto : ""}
                onChange={(evento) => {
                  setScritto(evento.target.value);
                }}
                className={campoDiTesto}
              />
              <button type="submit" className="min-h-12 shrink-0 rounded-full bg-pulsante-secondario px-5 text-base font-forte">
                Cerca
              </button>
            </div>
          </Form>
          <div role="status" className="sr-only">
            {trovati && (nessunaTrovata ? `Nessuna persona o società per «${trovati.scritto}».` : quanteTrovate)}
          </div>
          {trovati && nessunaTrovata && <p className="text-base text-testo-secondario">Nessuna persona o società per «{trovati.scritto}».</p>}
          {trovati && trovati.persone.length > 0 && (
            <ul aria-label="Persone trovate" className="flex flex-col">
              {trovati.persone.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2 last:border-b-0">
                  <span className="min-w-0 flex-1 text-base wrap-anywhere">
                    <span className="font-forte">
                      {p.nome} {p.cognome}
                    </span>{" "}
                    <span id={`riga-${p.id}`} className="text-secondario text-testo-secondario">
                      · {p.riga}
                    </span>
                  </span>
                  <Form method="post" action={azione}>
                    <input type="hidden" name="intento" value="scegli" />
                    <input type="hidden" name="ruolo" value={ruolo} />
                    <input type="hidden" name="persona" value={p.id} />
                    {/* Con due persone dallo stesso nome il pulsante dice anche «chi è e dove» (revisione della 2b). */}
                    <button
                      type="submit"
                      disabled={occupato}
                      aria-label={`Scegli ${p.nome} ${p.cognome}`}
                      aria-describedby={`riga-${p.id}`}
                      className="min-h-11 rounded-full bg-pulsante-secondario px-5 text-base font-forte"
                    >
                      Scegli
                    </button>
                  </Form>
                </li>
              ))}
            </ul>
          )}
          {trovati?.altre && (
            <p className="text-secondario text-testo-secondario">Ce ne sono altre: scrivi anche il nome o l&apos;indirizzo per trovare meno persone.</p>
          )}
          {trovati && trovati.societa.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-occhiello uppercase tracking-wide text-testo-secondario">
                Società
              </p>
              <ul aria-label="Società trovate" className="flex flex-col">
                {trovati.societa.map((x) => (
                  <li key={x.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2 last:border-b-0">
                    <span className="min-w-0 flex-1 text-base wrap-anywhere">
                      <span className="font-forte">{x.ragioneSociale}</span>{" "}
                      <span id={`riga-${x.id}`} className="text-secondario text-testo-secondario">
                        · {x.riga}
                      </span>
                    </span>
                    <Form method="post" action={azione}>
                      <input type="hidden" name="intento" value="scegli" />
                      <input type="hidden" name="ruolo" value={ruolo} />
                      <input type="hidden" name="societa" value={x.id} />
                      <button
                        type="submit"
                        disabled={occupato}
                        aria-label={`Scegli ${x.ragioneSociale}`}
                        aria-describedby={`riga-${x.id}`}
                        className="min-h-11 rounded-full bg-pulsante-secondario px-5 text-base font-forte"
                      >
                        Scegli
                      </button>
                    </Form>
                  </li>
                ))}
              </ul>
              {trovati.altreSocieta && <p className="text-secondario text-testo-secondario">{ALTRE_SOCIETA}</p>}
            </div>
          )}
          {risposta?.tipo === "gia-c-e" && (
            <Riquadro id="gia-c-e" testo={ruolo === "proprietario" ? "È già fra i proprietari di questa casa." : "È già fra gli inquilini di questa casa."} />
          )}

          <details open={nome !== null} className="group flex flex-col gap-3 border-t border-linea pt-4">
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-forte text-rame">
              <Icona nome="avanti" className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
              Non c&apos;è? Aggiungi una persona nuova
            </summary>
            <Form method="post" action={azione} className="mt-3 flex flex-col gap-4">
              <input type="hidden" name="intento" value="nuova" />
              <input type="hidden" name="ruolo" value={ruolo} />
              <input type="hidden" name="id" value={modulo.id} />
              <div className="flex flex-col gap-2">
                <label htmlFor="nuova-nome" className="text-base font-forte">
                  Nome
                </label>
                <input
                  id="nuova-nome"
                  name="nome"
                  defaultValue={modulo.nome}
                  autoComplete="off"
                  maxLength={limiteDelNome}
                  aria-invalid={nome?.manca === "nome" || undefined}
                  aria-describedby={nome?.manca === "nome" ? "nuova-errore" : undefined}
                  className={campoDiTesto}
                />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="nuova-cognome" className="text-base font-forte">
                  Cognome
                </label>
                <input
                  id="nuova-cognome"
                  name="cognome"
                  defaultValue={modulo.cognome}
                  autoComplete="off"
                  maxLength={limiteDelNome}
                  aria-invalid={nome?.manca === "cognome" || undefined}
                  aria-describedby={nome?.manca === "cognome" ? "nuova-errore" : undefined}
                  className={campoDiTesto}
                />
              </div>
              <p className="text-secondario text-testo-secondario">Email e cellulare si scrivono al banco, con l&apos;account.</p>
              {nome && <Riquadro id="nuova-errore" testo={nome.manca === "nome" ? "Scrivi il nome per aggiungere." : "Scrivi il cognome per aggiungere."} />}
              <div className={filaDelFoglio}>
                <button type="submit" disabled={occupato} className={principaleNelFoglio}>
                  Aggiungi
                </button>
                <AnnullaNelFoglio />
              </div>
            </Form>
          </details>

          <NuovaSocieta
            ruolo={ruolo}
            azione={azione}
            nuovaSocietaId={nuovaSocietaId}
            risposta={risposta?.tipo === "societa" ? risposta : null}
            occupato={occupato}
          />
        </>
      )}
    </Foglio>
  );
}

// --- «Aggiungi una società nuova» (proposta 1 e scelte A e B del pezzo 2-bis): ragione sociale, partita IVA e sede.
// Con una partita IVA che c'è già nell'agenzia, «… è già in Connetto» e «Usa questa».
const PAROLE_DELLA_SOCIETA: Record<CampoDellaSocieta, Partial<Record<"manca" | "cifre" | "controllo", string>>> = {
  ragioneSociale: { manca: "Scrivi la ragione sociale." },
  partitaIva: {
    manca: "Scrivi la partita IVA.",
    cifre: "La partita IVA ha 11 cifre: controlla di averle scritte tutte.",
    controllo: "Controlla la partita IVA: una cifra non torna.",
  },
  via: { manca: "Scrivi la via della sede." },
  civico: { manca: "Scrivi il civico della sede." },
  comune: { manca: "Scrivi il comune della sede." },
};

function NuovaSocieta({
  ruolo,
  azione,
  nuovaSocietaId,
  risposta,
  occupato,
}: {
  ruolo: Ruolo;
  azione: string;
  nuovaSocietaId: string;
  risposta: Extract<Risposta, { tipo: "societa" }> | null;
  occupato: boolean;
}) {
  const modulo = risposta?.modulo ?? { id: nuovaSocietaId, ragioneSociale: "", partitaIva: "", via: "", civico: "", comune: "" };
  const errori = risposta?.errori ?? {};
  const gia = risposta?.gia ?? null;
  const giaDetto = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (gia) giaDetto.current?.focus();
  }, [gia]);
  const campo = (nome: CampoDellaSocieta, etichetta: string, opzioni: { lunghezza: number; aiuto?: string }) => {
    const errore = errori[nome];
    const descritto = [opzioni.aiuto ? `societa-${nome}-aiuto` : "", errore ? `societa-${nome}-errore` : ""].filter(Boolean).join(" ") || undefined;
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={`societa-${nome}`} className="text-base font-forte">
          {etichetta}
        </label>
        <input
          id={`societa-${nome}`}
          name={nome}
          defaultValue={modulo[nome]}
          autoComplete="off"
          spellCheck={nome === "partitaIva" ? false : undefined}
          maxLength={opzioni.lunghezza}
          aria-invalid={errore ? true : undefined}
          aria-describedby={descritto}
          className={campoDiTesto}
        />
        {opzioni.aiuto && (
          <p id={`societa-${nome}-aiuto`} className="text-secondario text-testo-secondario">
            {opzioni.aiuto}
          </p>
        )}
        {errore && (
          <p id={`societa-${nome}-errore`} className="text-secondario font-forte text-ambra">
            {PAROLE_DELLA_SOCIETA[nome][errore]}
          </p>
        )}
      </div>
    );
  };
  return (
    <details open={risposta !== null} className="group flex flex-col gap-3 border-t border-linea pt-4">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-forte text-rame">
        <Icona nome="avanti" className="size-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" />
        Aggiungi una società nuova
      </summary>
      {gia ? (
        <div className="mt-3 flex flex-col gap-4">
          <p ref={giaDetto} id="societa-gia" tabIndex={-1} role="alert" className="rounded-interno bg-ambra-fondo px-4 py-3 text-base text-testo outline-offset-2 wrap-anywhere">
            <span className="font-forte">{gia.ragioneSociale}</span> è già in Connetto, con la partita IVA {gia.partitaIva}.
          </p>
          <Form method="post" action={azione} className={filaDelFoglio}>
            <input type="hidden" name="intento" value="scegli" />
            <input type="hidden" name="ruolo" value={ruolo} />
            <input type="hidden" name="societa" value={gia.id} />
            <button type="submit" disabled={occupato} aria-describedby="societa-gia" className={principaleNelFoglio}>
              Usa questa
            </button>
            <AnnullaNelFoglio />
          </Form>
        </div>
      ) : (
        <Form method="post" action={azione} className="mt-3 flex flex-col gap-4">
          <input type="hidden" name="intento" value="societa" />
          <input type="hidden" name="ruolo" value={ruolo} />
          <input type="hidden" name="id" value={modulo.id} />
          <CampiDaCorreggere quanti={Object.keys(errori).length} risposta={risposta} />
          {campo("ragioneSociale", "Ragione sociale", { lunghezza: LUNGHEZZA_DELLA_RAGIONE_SOCIALE })}
          {campo("partitaIva", "Partita IVA", { lunghezza: 20, aiuto: "11 cifre, con o senza «IT»." })}
          <fieldset className="flex flex-col gap-4">
            <legend className="mb-1 text-occhiello uppercase tracking-wide text-testo-secondario">Sede</legend>
            {campo("via", "Via", { lunghezza: 100 })}
            {campo("civico", "Civico", { lunghezza: 12 })}
            {campo("comune", "Comune", { lunghezza: 60 })}
          </fieldset>
          <div className={filaDelFoglio}>
            <button type="submit" disabled={occupato} className={principaleNelFoglio}>
              Aggiungi la società
            </button>
            <AnnullaNelFoglio />
          </div>
        </Form>
      )}
    </details>
  );
}

// --- La locazione in corso (scelta L), con importi e date scritti come capita (scelta F) e le date controllate (scelta
// G): ogni campo vuoto resta «da inserire»; un errore dice quale campo correggere e non salva niente.
const PAROLE_DELL_ERRORE: Record<ErroreDelCampo, string> = {
  "non-valido": "Scrivi l'importo in euro, per esempio 850 o 850,00.",
  "non-valida": "Scrivi la data come 01/02/2027, oppure sceglila dal calendario.",
  "prima-della-decorrenza": "L'ingresso è prima della decorrenza: controlla le due date.",
  "senza-importo": "Scrivi prima l'importo.",
  "si-sovrappone": "Questa decorrenza si sovrappone a un'altra locazione della casa: controlla le date.",
  "inquilini-fuori": "Un inquilino entra prima di questa decorrenza: controlla le date d'ingresso.",
};
const ERRORI_DEI_CAMPI: Partial<Record<string, Partial<Record<ErroreDelCampo, string>>>> = {
  durata: { "non-valida": "Scrivi la durata in anni o in mesi, per esempio 4 anni o 18 mesi." },
  tipo: { "non-valido": "Scegli uno dei tipi di contratto." },
  registro: { "non-valido": "Scegli annuale o per l'intera durata." },
  istat: { "non-valido": "Scegli una delle misure della clausola." },
  depositoPresso: { "non-valido": "Scegli presso chi si trova.", "senza-importo": "Scrivi prima l'importo del deposito." },
  giornoDiScadenza: { "non-valido": "Scrivi un giorno del mese, da 1 a 31." },
  assicurazioneMese: { "non-valido": "Scegli il mese.", "senza-importo": "Scrivi prima l'importo dell'assicurazione." },
};
const paroleDellErrore = (campo: string, errore: ErroreDelCampo) => {
  if (campo.startsWith("regime-")) return "Scegli cedolare secca o ordinario.";
  return ERRORI_DEI_CAMPI[campo]?.[errore] ?? PAROLE_DELL_ERRORE[errore];
};

function FoglioLocazione({
  scheda,
  qui,
  campoDaScrivere,
  siAttivaSalvando,
  risposta,
  chiudi,
  occupato,
}: {
  scheda: SchedaDellaCasa;
  qui: string;
  campoDaScrivere: DatoDelCanone | null;
  siAttivaSalvando: boolean;
  risposta: Extract<Risposta, { tipo: "locazione" }> | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  const l = scheda.locazione;
  // «Completa la locazione» apre questo stesso foglio, che è lungo, già sul primo dato che manca (sessione 4a).
  useEffect(() => {
    if (campoDaScrivere) document.getElementById(campoDaScrivere)?.focus();
  }, [campoDaScrivere]);
  const errori = risposta?.errori ?? {};
  const quanti = Object.keys(errori).length;
  // A casa attiva ci sono solo i campi ancora da inserire (sessione 4d); prima, tutti. «Presso» con il deposito da scrivere.
  const manca = (dato: Mancante) => !scheda.attiva || scheda.mancanti.includes(dato) || (dato === "depositoPresso" && scheda.mancanti.includes("deposito"));
  const conRegime = scheda.proprietari.filter((p) => !scheda.attiva || p.regime === null);
  const conIngresso = scheda.inquilini.filter((p) => !scheda.attiva || p.dal === null);
  // Dopo un errore il modulo tiene quello che si era scritto.
  const prima: Record<string, string> = risposta?.campi ?? {
    tipo: l?.tipo ?? "",
    stipula: l?.stipula ?? "",
    decorrenza: l?.dal ?? "",
    durata: l?.durataMesi ? durata(l.durataMesi) : "",
    canone: importoScritto(l?.canone ?? null),
    oneri: importoScritto(l?.oneri ?? null),
    giornoDiScadenza: l?.giornoDiScadenza == null ? "" : String(l.giornoDiScadenza),
    registro: l?.registro ?? "",
    registrazione: l?.registrazione ?? "",
    istat: l?.istat == null ? "" : String(l.istat),
    deposito: importoScritto(l?.deposito ?? null),
    depositoPresso: l?.depositoPresso ?? "",
    assicurazione: importoScritto(l?.assicurazione ?? null),
    assicurazioneMese: l?.assicurazioneMese == null ? "" : String(l.assicurazioneMese),
    ...Object.fromEntries(scheda.proprietari.flatMap((p) => (p.tipo === "persona" ? [[`regime-${p.personaId}`, p.regime ?? ""]] : []))),
    ...Object.fromEntries(scheda.inquilini.map((p) => [`ingresso-${idDellaParte(p)}`, p.dal ?? ""])),
  };
  const campo = (nome: string, etichetta: string, tipo: "data" | "importo" | "giorno" | "testo", aiuto?: string) => {
    const errore = errori[nome];
    const descritto = [aiuto ? `${nome}-aiuto` : "", errore ? `${nome}-errore` : ""].filter(Boolean).join(" ") || undefined;
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={nome} className="text-base font-forte wrap-anywhere">
          {etichetta}
        </label>
        <div className="flex items-center gap-2">
          <input
            id={nome}
            name={nome}
            type={tipo === "data" ? "date" : "text"}
            inputMode={tipo === "importo" ? "decimal" : tipo === "giorno" ? "numeric" : undefined}
            defaultValue={prima[nome] ?? ""}
            autoComplete="off"
            maxLength={tipo === "testo" ? 120 : 30}
            aria-invalid={errore ? true : undefined}
            aria-describedby={descritto}
            className={campoDiTesto}
          />
          {tipo === "importo" && <span className="text-base text-testo-secondario">€</span>}
          {tipo === "giorno" && <span className="shrink-0 text-base text-testo-secondario">del mese</span>}
        </div>
        {aiuto && (
          <p id={`${nome}-aiuto`} className="text-secondario text-testo-secondario">
            {aiuto}
          </p>
        )}
        {errore && (
          <p id={`${nome}-errore`} className="text-secondario font-forte text-ambra wrap-anywhere">
            {paroleDellErrore(nome, errore)}
          </p>
        )}
      </div>
    );
  };
  const scelta = (nome: string, etichetta: string, voci: [string, string][]) => {
    const errore = errori[nome];
    return (
      <div className="flex flex-col gap-2">
        <label htmlFor={nome} className="text-base font-forte wrap-anywhere">
          {etichetta}
        </label>
        <select
          id={nome}
          name={nome}
          defaultValue={prima[nome] ?? ""}
          aria-invalid={errore ? true : undefined}
          aria-describedby={errore ? `${nome}-errore` : undefined}
          className={campoDiTesto}
        >
          <option value="">Da inserire</option>
          {voci.map(([valore, testo]) => (
            <option key={valore} value={valore}>
              {testo}
            </option>
          ))}
        </select>
        {errore && (
          <p id={`${nome}-errore`} className="text-secondario font-forte text-ambra wrap-anywhere">
            {paroleDellErrore(nome, errore)}
          </p>
        )}
      </div>
    );
  };

  return (
    <Foglio id="foglio-locazione" titolo={nomeDelFoglio(scheda)} chiudi={chiudi}>
      <p className="text-base text-testo-secondario">
        {scheda.attiva && !daCompletare(scheda) && "Copia l'importo e il mese dal contratto."}
        {daCompletare(scheda) && "Qui c'è solo quello che manca. Quello che non sai ancora lascialo vuoto: resta «da inserire»."}
        {!scheda.attiva &&
          "Quello che non sai ancora lascialo vuoto: resta «da inserire». Per attivare la casa servono decorrenza, canone, oneri accessori e giorno entro cui si paga."}
      </p>
      {siAttivaSalvando && (
        <p className="text-base font-forte">
          Appena ci sono, la casa si attiva: da lì si aggiunge quello che manca e si correggono solo canone, oneri e giorno.
        </p>
      )}
      <CampiDaCorreggere quanti={quanti} risposta={risposta} />
      {/* Senza noValidate: una data scritta a metà nel calendario arriva vuota, e cancellerebbe quella salvata. */}
      <Form method="post" action={`${qui}?foglio=${campoDaScrivere ? alCampo(campoDaScrivere) : "locazione"}`} className="flex flex-col gap-6">
        <input type="hidden" name="intento" value="locazione" />
        <Campi titolo="Contratto">
          {manca("tipo") && scelta("tipo", "Tipo di contratto", Object.entries(TIPI))}
          {manca("stipula") && campo("stipula", "Stipula", "data")}
          {manca("decorrenza") && campo("decorrenza", "Decorrenza", "data")}
          {manca("durata") && campo("durata", "Durata", "testo", "In anni o in mesi: «4 anni», «18 mesi».")}
        </Campi>
        <Campi titolo="Canone del mese">
          {manca("canone") && campo("canone", "Canone", "importo")}
          {manca("oneri") && campo("oneri", "Oneri accessori in acconto", "importo", "0 se non ci sono.")}
          {manca("giornoDiScadenza") &&
            campo("giornoDiScadenza", "Si paga entro il giorno", "giorno", "Dal contratto, per esempio 5; per «entro fine mese» scrivi 31.")}
          {(!scheda.attiva || senzaAssicurazione(scheda)) && campo("assicurazione", "Rimborso dell'assicurazione (se c'è)", "importo", "L'importo intero, da pagare nel mese scelto qui sotto.")}
          {(manca("assicurazioneMese") || senzaAssicurazione(scheda)) &&
            scelta(
              "assicurazioneMese",
              "Mese del rimborso dell'assicurazione",
              MESI.map((m, n): [string, string] => [String(n + 1), m.charAt(0).toUpperCase() + m.slice(1)]),
            )}
        </Campi>
        <Campi titolo="Ingresso degli inquilini">
          {conIngresso.map((p) => (
            <div key={idDellaParte(p)}>
              {campo(
                `ingresso-${idDellaParte(p)}`,
                `Ingresso di ${nomeDellaParte(p)}`,
                "data",
                scheda.attiva ? "Da questo giorno vede la casa in Connetto, se ha già l'account." : undefined,
              )}
            </div>
          ))}
        </Campi>
        <Campi titolo="Fisco e registro">
          {conRegime.map((p) =>
            p.tipo === "persona" ? (
              <div key={p.personaId}>{scelta(`regime-${p.personaId}`, `Regime fiscale di ${p.nome} ${p.cognome}`, Object.entries(REGIMI))}</div>
            ) : (
              // Per una società il regime non si sceglie: nessun campo da inviare.
              <div key={p.societaId} className="flex flex-col gap-1">
                <p className="text-base font-forte">Regime fiscale di {p.ragioneSociale}</p>
                <p className="text-base">{REGIME_DELLA_SOCIETA}</p>
                <p className="text-secondario text-testo-secondario">Per una società non si sceglie: la cedolare secca è solo delle persone.</p>
              </div>
            ),
          )}
          {manca("registro") && scelta("registro", "Registro", Object.entries(REGISTRI))}
          {manca("registrazione") && campo("registrazione", "Estremi della registrazione", "testo")}
          {manca("istat") &&
            scelta("istat", "Clausola ISTAT", [
              ["0", "Nessuna"],
              ["75", "75%"],
              ["100", "100%"],
            ])}
        </Campi>
        <Campi titolo="Deposito">
          {manca("deposito") && campo("deposito", "Importo del deposito", "importo", "0 se non c'è.")}
          {manca("depositoPresso") && scelta("depositoPresso", "Presso", Object.entries(PRESSO))}
        </Campi>
        {/* Accanto a «Salva»: in cima a un foglio lungo non si vedeva più (Sara simulata, sessione 4e). */}
        {scheda.attiva && (
          <p className="text-base font-forte">
            Ricontrolla prima di salvare: a casa attiva quello che scrivi, per ora, non si cambia più da qui.
            {DATI_DEL_CANONE.some((d) => d !== "decorrenza" && manca(d)) && " Solo canone, oneri e giorno si correggono."}
          </p>
        )}
        <div className={filaDelFoglio}>
          <button type="submit" disabled={occupato} className={principaleNelFoglio}>
            Salva
          </button>
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}

// Un gruppo di campi del foglio; senza campi non c'è nemmeno il titolo.
function Campi({ titolo, children }: { titolo: string; children: ReactNode }) {
  if (Children.toArray(children).length === 0) return null;
  return (
    <fieldset className="flex flex-col gap-4 border-t border-linea pt-4 first-of-type:border-t-0 first-of-type:pt-0">
      <legend className="mb-1 text-occhiello uppercase tracking-wide text-testo-secondario">{titolo}</legend>
      {children}
    </fieldset>
  );
}

// --- «Correggi il canone» (sessione 5a; DESIGN.md, «Dal pezzo 5»): i tre dati già scritti, il motivo e, accanto al
// pulsante, che cosa cambia mese per mese mentre si scrive. Il calcolo è lo stesso del server (src/lavoro/correzione.ts).
const ERRORI_DEL_CANONE = {
  canone: "Scrivi il canone in euro, per esempio 880 o 880,00.",
  oneri: "Scrivi gli oneri in euro, per esempio 60 o 60,00. Se non ci sono, scrivi 0.",
  giornoDiScadenza: "Scrivi un giorno del mese, da 1 a 31.",
  motivo: "Scrivi perché lo correggi, per esempio «copiato male dal contratto».",
} as const;

// La tastiera del telefono: con la virgola per gli importi, solo cifre per il giorno.
const TASTIERA = { canone: "decimal", oneri: "decimal", giornoDiScadenza: "numeric", motivo: undefined } as const;

function FoglioCanone({
  adesso,
  versione,
  mesi,
  daPrima,
  affitto,
  oggi,
  qui,
  cambiata,
  risposta,
  chiudi,
  occupato,
}: {
  adesso: DatiDelCanone;
  versione: number;
  mesi: readonly MeseAperto[];
  daPrima: boolean;
  affitto: LocazioneAttiva;
  oggi: string;
  qui: string;
  cambiata: string | null;
  risposta: Extract<Risposta, { tipo: "canone" }> | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  const errori = risposta?.errori ?? {};
  const [scritto, setScritto] = useState<Record<string, string>>(
    risposta?.campi ?? {
      canone: importoScritto(adesso.canone),
      oneri: importoScritto(adesso.oneri),
      giornoDiScadenza: String(adesso.giornoDiScadenza),
      motivo: "",
    },
  );
  const { dati: nuovo } = leggiLaCorrezione(scritto);
  const uguale = nuovo !== null && stessiDati(nuovo, adesso);
  // Ciò che i clienti leggeranno nel mese di oggi, l'unico che vedono.
  const leggono = nuovo && fraseNelMese(mesi, nuovo, oggi);
  const campo = (nome: keyof typeof ERRORI_DEL_CANONE, etichetta: string, dopo: string | null, aiuto?: string) => {
    const errore = errori[nome];
    return (
      <div className="flex min-w-0 flex-col gap-2">
        <label htmlFor={`correzione-${nome}`} className="text-base font-forte wrap-anywhere">
          {etichetta}
        </label>
        <div className="flex items-center gap-2">
          <input
            id={`correzione-${nome}`}
            name={nome}
            inputMode={TASTIERA[nome]}
            value={scritto[nome] ?? ""}
            onChange={(evento) => {
              const { value } = evento.target;
              setScritto((prima) => ({ ...prima, [nome]: value }));
            }}
            autoComplete="off"
            maxLength={nome === "motivo" ? LUNGHEZZA_DEL_MOTIVO : 30}
            aria-invalid={errore ? true : undefined}
            aria-describedby={[aiuto && `correzione-${nome}-aiuto`, errore && `correzione-${nome}-errore`].filter(Boolean).join(" ") || undefined}
            className={campoDiTesto}
          />
          {dopo && <span className="shrink-0 text-base text-testo-secondario">{dopo}</span>}
        </div>
        {aiuto && (
          <p id={`correzione-${nome}-aiuto`} className="text-secondario text-testo-secondario">
            {aiuto}
          </p>
        )}
        {errore && (
          <p id={`correzione-${nome}-errore`} className="text-secondario font-forte text-ambra wrap-anywhere">
            {ERRORI_DEL_CANONE[nome]}
          </p>
        )}
      </div>
    );
  };
  return (
    <Foglio id="foglio-canone" titolo="Correggi il canone" chiudi={chiudi}>
      <p className="text-base text-testo-secondario">
        Solo per un dato copiato male dal contratto. Un aumento (ISTAT o nuovo accordo) non si scrive da qui.
      </p>
      {cambiata && <Avviso testo={cambiata} />}
      <Form method="post" action={qui} className="flex flex-col gap-5">
        <input type="hidden" name="intento" value="canone" />
        <input type="hidden" name="versione" value={versione} />
        {errori.niente ? (
          // Appena un dato cambia non è più vero, e sparisce.
          uguale && <Avviso testo="Non hai cambiato niente: canone, oneri e giorno sono quelli di prima." risposta={risposta} />
        ) : (
          <CampiDaCorreggere quanti={Object.keys(errori).length} risposta={risposta} />
        )}
        {/* Al computer a due a due: con uno o due mesi aperti «Che cosa cambia» e il pulsante si vedono senza scorrere. */}
        <div className="grid gap-x-4 gap-y-5 laterale:grid-cols-2">
          {campo("canone", "Canone", "€")}
          {campo("oneri", "Oneri accessori in acconto", "€", "0 se non ci sono.")}
          {campo("giornoDiScadenza", "Si paga entro il giorno", "del mese")}
        </div>
        {campo("motivo", "Motivo", null, "Resta nello storico della casa: i clienti non lo leggono.")}
        <section aria-labelledby="che-cosa-cambia-titolo" className="flex flex-col gap-2 rounded-interno border border-linea bg-tenue p-4">
          <h3 id="che-cosa-cambia-titolo" className="text-base font-forte">
            Che cosa cambia
          </h3>
          <div id="che-cosa-cambia" className="flex flex-col gap-2 text-base">
            {!nuovo && <p>Scrivi canone, oneri e giorno: qui vedi che cosa cambia.</p>}
            {uguale && <p>Ancora niente: canone, oneri e giorno sono quelli di prima.</p>}
            {nuovo && !uguale && (
              <ul className="flex flex-col">
                {cheCosaCambia({ ...affitto, mesi, nuovo, oggi }).map((r) => (
                  <li key={r.quando} className="flex flex-wrap justify-between gap-x-4 border-t border-linea-leggera py-2 first:border-t-0">
                    <span className="font-forte">{r.quando}: </span>
                    <span className="flex min-w-0 flex-col tabular-nums laterale:text-right">
                      <span>{r.importo}</span> {r.entro && <span className="text-secondario text-testo-secondario">{r.entro}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {daPrima && nuovo && !uguale && (
              <p className="border-t border-linea-leggera pt-2 text-secondario text-testo-secondario">Quello che è stato aggiunto da prima di Connetto resta com&apos;è.</p>
            )}
            {leggono && <p className="border-t border-linea-leggera pt-2 text-secondario text-testo-secondario">I clienti leggono: «{leggono}»</p>}
          </div>
        </section>
        <div className={filaDelFoglio}>
          <button type="submit" disabled={occupato} aria-describedby="che-cosa-cambia" className={principaleNelFoglio}>
            Salva la correzione
          </button>
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}

// --- «Aggiungi un mese da prima di Connetto» (sessione 5e; PRODUCT.md §10.3): quale mese e quanto manca. Le cifre partono da
// quelle di oggi, e si cambiano se una parte è già arrivata; il pulsante dice il mese e la somma.
const ERRORI_DEL_MESE = {
  canone: { "non-valido": "Scrivi quanto canone manca, per esempio 880 o 880,00.", zero: "Se non manca niente, il mese non si aggiunge." },
  oneri: { "non-valido": "Scrivi quanti oneri mancano, per esempio 60 o 60,00. Se non ne mancano, scrivi 0." },
} as const;

function FoglioMese({
  mesi,
  canone,
  qui,
  risposta,
  chiudi,
  occupato,
}: {
  mesi: ReturnType<typeof daAggiungere>;
  canone: DatiDelCanone;
  qui: string;
  risposta: Extract<Risposta, { tipo: "mese" }> | null;
  chiudi: () => void;
  occupato: boolean;
}) {
  const [scritto, setScritto] = useState<Record<string, string>>(
    risposta?.campi ?? { mese: mesi[0]?.mese ?? "", canone: importoScritto(canone.canone), oneri: importoScritto(canone.oneri) },
  );
  const errori: Record<string, string | undefined> = {
    canone: risposta?.errori.canone && ERRORI_DEL_MESE.canone[risposta.errori.canone],
    oneri: risposta?.errori.oneri && ERRORI_DEL_MESE.oneri[risposta.errori.oneri],
  };
  const { importi } = leggiIlMeseDaPrima(scritto);
  const segui = (nome: string) => (evento: { target: { value: string } }) => {
    const { value } = evento.target;
    setScritto((prima) => ({ ...prima, [nome]: value }));
  };
  const importo = (nome: "canone" | "oneri", etichetta: string) => (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={`mese-${nome}`} className="text-base font-forte wrap-anywhere">
        {etichetta}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={`mese-${nome}`}
          name={nome}
          inputMode="decimal"
          value={scritto[nome] ?? ""}
          onChange={segui(nome)}
          autoComplete="off"
          maxLength={30}
          aria-invalid={errori[nome] ? true : undefined}
          aria-describedby={errori[nome] ? `mese-${nome}-errore mese-cifre` : "mese-cifre"}
          className={campoDiTesto}
        />
        <span aria-hidden="true" className="shrink-0 text-base text-testo-secondario">
          €
        </span>
      </div>
      {errori[nome] && (
        <p id={`mese-${nome}-errore`} className="text-secondario font-forte text-ambra wrap-anywhere">
          {errori[nome]}
        </p>
      )}
    </div>
  );
  return (
    <Foglio id="foglio-mese" titolo="Aggiungi un mese da prima di Connetto" chiudi={chiudi}>
      <p className="text-base text-testo-secondario">
        Solo un mese ancora da pagare. Uno già pagato prima non si aggiunge: la sua ricevuta resta quella di carta.
      </p>
      <Form method="post" action={qui} className="flex flex-col gap-5">
        <input type="hidden" name="intento" value="mese" />
        <CampiDaCorreggere quanti={Object.keys(risposta?.errori ?? {}).length} risposta={risposta} />
        <div className="flex min-w-0 flex-col gap-2">
          <label htmlFor="mese-mese" className="text-base font-forte">
            Mese
          </label>
          <select id="mese-mese" name="mese" value={scritto.mese} onChange={segui("mese")} className={campoDiTesto}>
            {mesi.map((m) => (
              <option key={m.mese} value={m.mese}>
                {nomeDeiMesi([m.mese])}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-2">
          <div className="grid gap-x-4 gap-y-5 laterale:grid-cols-2">
            {importo("canone", "Canone che manca")}
            {importo("oneri", "Oneri che mancano")}
          </div>
          <p id="mese-cifre" className="text-secondario text-testo-secondario">
            Se una parte è già arrivata, scrivi solo quello che manca.
          </p>
        </div>
        {/* Dopo, la cifra non si cambia: qui si ricontrolla. */}
        <p role="status" id="mese-in-tutto" className="rounded-interno bg-tenue px-4 py-3 text-base wrap-anywhere">
          {importi && scritto.mese ? (
            <>
              <span className="font-forte">
                {nomeDeiMesi([scritto.mese])}: {euro(importi.canone + importi.oneri)} da pagare.
              </span>{" "}
              Ricontrolla: dopo, la cifra non si cambia da qui.
            </>
          ) : (
            "Scrivi quanto manca: qui vedi la somma."
          )}
        </p>
        <div className={filaDelFoglio}>
          <button type="submit" disabled={occupato} aria-describedby="mese-in-tutto" className={principaleNelFoglio}>
            Aggiungi il mese
          </button>
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}

// I due avvisi in cima al foglio: chi arriva secondo, e chi salva senza aver cambiato niente. Il fuoco va lì.
function Avviso({ testo, risposta }: { testo: string; risposta?: unknown }) {
  const avviso = useRef<HTMLDivElement>(null);
  useEffect(() => {
    avviso.current?.querySelector<HTMLElement>("[data-fuoco-errore]")?.focus();
  }, [testo, risposta]);
  return (
    <div ref={avviso}>
      <Riquadro id="canone-cambiato" testo={testo} />
    </div>
  );
}
