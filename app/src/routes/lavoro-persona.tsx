import { useEffect, useRef, useState } from "react";
import {
  data,
  Form,
  isRouteErrorResponse,
  Link,
  redirect,
  type ShouldRevalidateFunctionArgs,
  useActionData,
  useLoaderData,
  useNavigate,
  useNavigation,
} from "react-router";
import { creaLAccount, mandaCodiceDellAccount, type EsitoDelCodiceDellAccount, type EsitoDellAccount } from "../accesso/account-al-banco.server.ts";
import type { Canale, EsitoCodiceDelCambio, EsitoConfermaDelCambio } from "../accesso/banco.server.ts";
import { confermaCambio, fermaLAccesso, mandaCodiceDelCambio, riapriLAccesso, schedaDiAccesso } from "../accesso/banco.server.ts";
import { LUNGHEZZA_DELLA_NOTA, MOTIVI, type Motivo } from "../accesso/motivi.ts";
import { copriRecapito, mostraRecapito, primaENuovo } from "../accesso/recapiti.ts";
import { stessaOrigine } from "../accesso/sessione.server.ts";
import { avvisoDelFermoDaEE, giornoEMese, oraDi, quandoDaOggi } from "../accesso/testi.server.ts";
import {
  AnnullaNelFoglio,
  campoDiTesto,
  Conferma,
  filaDelFoglio,
  Foglio,
  principaleNelFoglio,
  PulsanteConPerche,
  Riquadro,
  secondarioNelFoglio,
  useFuocoSullErrore,
} from "../componenti.tsx";
import { cosaVedeLaPersona, frasiDiCosaVede } from "../guardiano/cosa-vede.ts";
import { lavoro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import {
  comEArrivato,
  DaChiudere,
  DaChiudereDaInquilino,
  conLaSocieta,
  RegistraLaConsegna,
  RegistraIlBonifico,
  RegistraLIncasso,
  type CampiDellaFirma,
  type CasaAlBanco,
  type CasaDellInquilinoAlBanco,
  type PersonaAlBanco,
  type RispostaDellIncarico,
} from "../lavoro/al-banco.tsx";
import { data as giorno, indirizzoBreve, inOrdine, rapportoSenzaIndirizzo } from "../lavoro/chi-e-dove.ts";
import { confermaDellaPreferenza, FoglioDellaPreferenza } from "../lavoro/foglio-della-preferenza.tsx";
import { cambiaLaPreferenza } from "../lavoro/preferenza.server.ts";
import { consegnaInformativa, firmaAdesione, type Avviso } from "../lavoro/adesione.server.ts";
import { ConfermaDelConto, ContoPerIBonifici, FoglioDelConto, type EsitoDelContoInPagina, type RispostaDelConto } from "../lavoro/conto-per-i-bonifici.tsx";
import { chiDeveRiavereIlFoglio, scriviIlConto } from "../lavoro/conto.server.ts";
import { chiNonHaFirmato, cosaMancaAllIncarico, cosaMancaPerAttivare, DOVE_PAGA_IN_PAROLE, inElenco } from "../lavoro/incarico.ts";
import { firmaIncarico, salvaIncarico } from "../lavoro/incarico.server.ts";
import { consegnaDoveSiPaga, firmaAdesioneDaInquilino } from "../lavoro/inquilino.server.ts";
import { Icona } from "../icone.tsx";
import { nomeDeiMesi } from "../lavoro/correzione.ts";
import { euro } from "../lavoro/importi.ts";
import { Incassi, type IncassoInElenco } from "../lavoro/incassi.tsx";
import { numeroDellaRicevuta, paginaDellaRicevuta } from "../lavoro/incasso.ts";
import { LUNGHEZZA_DEL_NOME, modificaLaPersona, segnaAperta, type EsitoModifica } from "../lavoro/persone.server.ts";
import { Telaio } from "../lavoro/telaio.tsx";
import type { Route } from "./+types/lavoro-persona";

// La pagina della persona per l'operatore (DESIGN.md, «Spazio dell'operatore», «Al banco», e «Richieste del
// collaboratore di ƎE», «Schermate»), nel telaio dello spazio di lavoro: sotto il nome la riga «chi è e dove», le case
// della persona, ciascuna con la sua scheda, la carta «Accesso» con l'ultimo accesso (o «Nessun account ancora»), «Cosa vede …
// in Connetto» e «Modifiche». I fogli «Modifica», «Ferma l'accesso», «Riapri l'accesso» e il cambio di email e
// cellulare si aprono con l'indirizzo (?foglio=…), così «Indietro» e il ricaricamento li ritrovano. Aprire la pagina la
// mette fra gli «Aperti di recente» di chi la apre. Le regole sono in src/accesso/banco.server.ts e in
// src/lavoro/persone.server.ts: qui solo la forma.

// «ad Andrea», «a Chiara» (fine del pezzo 3, Sara simulata): la «d» solo davanti alla stessa vocale.
const preposizioneA = (nome: string) => (/^a/i.test(nome) ? "ad" : "a");

export function meta({ loaderData: caricato }: Route.MetaArgs) {
  return [
    {
      title: caricato ? `${caricato.nome} ${caricato.cognome} · Connetto` : "Persona · Connetto",
    },
  ];
}

// Come è arrivata l'informativa, se non in agenzia (sessione 7d).
const COME_E_ARRIVATA: Record<string, string> = { raccomandata: "mandata con raccomandata", "a-mano": "data a mano", email: "mandata per email" };
const FOGLI = ["modifica", "ferma", "riapri", "cambia", "account", "preferenza", "conto"] as const;
type NomeDelFoglio = (typeof FOGLI)[number];
const eCanale = (valore: string | null): valore is Canale => valore === "email" || valore === "cellulare";

function cosaDice(fatto: {
  tipo: string;
  il: Date;
  da: string;
  motivo: Motivo | "fermo-da-solo" | null;
  nota: string | null;
  canale: Canale | null;
  prima: string | null;
  dopo: string | null;
  passkeyCancellate: number | null;
  fonte: string;
}) {
  const quando = quandoDaOggi(fatto.il);
  switch (fatto.tipo) {
    case "fermato":
      return `Accesso fermato da ${fatto.da}, ${quando}. Motivo: ${fatto.motivo && fatto.motivo !== "fermo-da-solo" ? MOTIVI[fatto.motivo] : ""}${fatto.nota ? `, «${fatto.nota}»` : ""}.`;
    case "riaperto": {
      const cosa = fatto.motivo === "fermo-da-solo" ? "Entrata con il codice riaperta" : "Accesso riaperto";
      const passkey = fatto.passkeyCancellate
        ? ` ${String(fatto.passkeyCancellate)} ${fatto.passkeyCancellate === 1 ? "passkey cancellata" : "passkey cancellate"}.`
        : "";
      return `${cosa} da ${fatto.da}, ${quando}.${passkey}`;
    }
    case "nome-cambiato":
      return `Nome: prima ${fatto.prima ?? ""}, cambiato da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
    case "forma-cambiata":
      return fatto.dopo
        ? `Forma per ruolo e saluti: ${fatto.dopo}, scelta da ${fatto.da} il ${giornoEMese(fatto.il)}.`
        : `Forma per ruolo e saluti tolta da ${fatto.da} il ${giornoEMese(fatto.il)}: i testi restano senza genere.`;
    case "adesione-firmata":
      return `Adesione firmata al banco, segnata da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
    case "informativa-consegnata":
      return fatto.fonte === "banco"
        ? `Informativa consegnata al banco da ${fatto.da} il ${giornoEMese(fatto.il)}.`
        : `Informativa ${COME_E_ARRIVATA[fatto.fonte] ?? "comunicata"}, segnata da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
    // Mai l'IBAN: il conto, con le ultime cifre di quelli di prima, sta nella sua carta (sessione 7d).
    case "conto-scritto":
      return `Conto per i bonifici scritto da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
    case "conto-cambiato":
      return `Conto per i bonifici cambiato da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
    case "account-creato":
      return `Account creato al banco da ${fatto.da} il ${giornoEMese(fatto.il)}, con ${fatto.canale === "email" ? "l'email verificata" : "il cellulare verificato"}.`;
    case "uscita-da-tutti":
      return `Connetto chiuso su tutti i dispositivi, dal profilo di ${fatto.da}, ${quando}.`;
    default: {
      const nome = fatto.canale === "email" ? "Email" : "Cellulare";
      const cambiato = fatto.canale === "email" ? "cambiata" : "cambiato";
      if (!fatto.prima)
        return `${nome}: ${fatto.canale === "email" ? "aggiunta" : "aggiunto"} da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
      return `${nome}: prima ${copriRecapito(fatto.prima)}, ${cambiato} da ${fatto.da} il ${giornoEMese(fatto.il)}.`;
    }
  }
}

// Le risposte non restano nella cache del browser del banco (revisione della 2b: senza questa funzione React Router
// non manda le intestazioni del loader).
export const headers = () => ({ "Cache-Control": "no-store" });

export async function loader({ request, params }: Route.LoaderArgs) {
  const { chi, accesso, operatore } = await lavoro(request);
  const q = new URL(request.url).searchParams;
  const oggi = oggiARoma();
  const scheda = await schedaDiAccesso(accesso.db, chi, params.persona, { oggi });
  if (!scheda) nonTrovata();
  await segnaAperta(accesso.db, chi, scheda.personaId);
  const { stato } = scheda;
  // Con la forma per ruolo e saluti scelta, i testi la usano; senza, restano senza genere (scelta dell'agente E).
  const uscita =
    scheda.forma === "femminile"
      ? `${scheda.nome} è uscita da tutti i dispositivi`
      : scheda.forma === "maschile"
        ? `${scheda.nome} è uscito da tutti i dispositivi`
        : `Connetto si è chiuso su tutti i dispositivi di ${scheda.nome}`;
  const controlla = scheda.forma === "femminile" ? "lei" : scheda.forma === "maschile" ? "lui" : `davvero ${scheda.nome}`;

  // Quale foglio è aperto, solo se ha senso nello stato di adesso.
  const chiesto = q.get("foglio");
  let foglio: NomeDelFoglio | null = (FOGLI as readonly string[]).includes(chiesto ?? "") ? (chiesto as NomeDelFoglio) : null;
  if (foglio === "ferma" && stato.tipo !== "attivo") foglio = null;
  if (foglio === "riapri" && stato.tipo === "attivo") foglio = null;
  const canale = q.get("canale");
  if (foglio === "cambia" && !eCanale(canale)) foglio = null;
  // Senza account non c'è un accesso da fermare o da cambiare: l'account nasce al banco, con «Crea l'account», solo con
  // un'adesione (sessione 3c).
  if (!scheda.conAccount && foglio !== "modifica" && foglio !== "account" && foglio !== "preferenza" && foglio !== "conto") foglio = null;
  if (foglio === "account" && (scheda.conAccount || !scheda.puoAvereAccount)) foglio = null;
  // «Cambia» come riceve i soldi (sessione 6e): solo di una casa con qualcosa da consegnarle.
  const daCambiare = foglio === "preferenza" ? (scheda.perConsegnare.find((c) => c.casaId === q.get("casa")) ?? null) : null;
  if (foglio === "preferenza" && !daCambiare) foglio = null;
  // Il conto si scrive solo di chi riceve i soldi di una casa (sessione 7d).
  if (foglio === "conto" && !scheda.conto) foglio = null;
  const inCorso = eCanale(canale) ? scheda.cambi.find((c) => c.canale === canale) : undefined;

  // La conferma al suo posto, dopo un'azione.
  let conferma: string | null = null;
  const fatto = q.get("fatto");
  if (fatto === "riaperto" && stato.tipo === "attivo")
    conferma = `Accesso riaperto. ${scheda.nome} può entrare di nuovo con il codice.`;
  if (fatto === "modificata") conferma = "Modifiche salvate.";
  const cambiata = scheda.perConsegnare.find((c) => c.casaId === q.get("casa"));
  if (cambiata) conferma = confermaDellaPreferenza(fatto, cambiata.preferenza, ` di ${indirizzoBreve(cambiata)}`);
  if (fatto === "cambiato" && eCanale(canale)) {
    const ultimo = scheda.modifiche.find((m) => m.tipo === "recapito-cambiato" && m.canale === canale);
    const riaperto = q.get("riaperto") === "1" && stato.tipo === "attivo";
    const parola = canale === "email" ? (ultimo?.prima ? "Email cambiata" : "Email aggiunta") : "Numero cambiato";
    const vecchio = canale === "email" ? "Alla vecchia email" : "Al vecchio numero";
    const avviso = !ultimo?.prima
      ? ""
      : q.get("avviso") === "1"
        ? ` ${vecchio} è partito un avviso.`
        : ` ${vecchio} l'avviso non è partito: diglielo tu.`;
    conferma = `${parola}${riaperto ? " e accesso riaperto" : ""}. ${uscita}.${avviso}`;
  }

  // «Da chiudere con … per …»: le case da attivare che la persona firma, per sé o per una società che rappresenta oggi.
  const daChiudere = scheda.alBanco.map(
    (c): CasaAlBanco => ({
      casaId: c.casaId,
      casa: `${c.via} ${c.civico}${c.interno ? `, int. ${c.interno}` : ""}`,
      attiva: c.attiva,
      datiMancanti: c.datiMancanti,
      mese: c.mese,
      perLaSocieta: c.perLaSocieta
        ? {
            societaId: c.perLaSocieta.societaId,
            ragioneSociale: c.perLaSocieta.ragioneSociale,
            controllo: `controllato su ${c.perLaSocieta.documento === "visura-camerale" ? "visura camerale" : (c.perLaSocieta.documentoNota ?? "altro documento")} del ${giorno(c.perLaSocieta.documentoDel)}`,
          }
        : null,
      stato: c.stato,
    }),
  );
  const casaDelFatto = daChiudere.find((c) => c.casaId === q.get("casa"));
  if (fatto === "incarico-salvato" && casaDelFatto) conferma = `Dati dell'incarico per ${casaDelFatto.casa} salvati.`;
  // La casa attivata con questa firma o con questa adesione: «Via del Pratello 12, int. 2 è attiva» in cima (scelta E).
  const attiva = casaDelFatto?.attiva ? ` ${casaDelFatto.casa} è attiva: i clienti la vedono da oggi.` : "";
  if ((fatto === "firmato" || fatto === "gia-firmato") && casaDelFatto) {
    const mancano = chiNonHaFirmato(casaDelFatto.stato);
    const chi = casaDelFatto.perLaSocieta ? `${scheda.nome} ${scheda.cognome} per ${casaDelFatto.perLaSocieta.ragioneSociale}` : `${scheda.nome} ${scheda.cognome}`;
    // «… per Glicini Immobiliare S.r.l.» finisce già con il punto.
    conferma = `${fatto === "gia-firmato" ? "Era già segnato: firmato" : "Firmato"} da ${chi}${chi.endsWith(".") ? "" : "."}${
      attiva ||
      (mancano.length > 0
        ? ` Per l'incarico manca la firma di ${inElenco(mancano)}.`
        : ` L'incarico è firmato da tutti. Per attivare la casa ${cosaMancaPerAttivare(casaDelFatto.stato.firmatari, casaDelFatto.datiMancanti)}.`)
    }`;
  }
  // «Adesione attiva» (scelta I): partita al recapito verificato, oppure con l'account (sessione 3c).
  const avvisiDellAdesione: Record<Avviso, string> = {
    email: " È partita l'email «Adesione attiva».",
    sms: " È partito l'SMS «Adesione attiva».",
    "non-partito": " Il messaggio «Adesione attiva» non è partito: diglielo tu.",
    "senza-account": " Il messaggio «Adesione attiva» partirà con l'account.",
    "accesso-fermo": " Il messaggio «Adesione attiva» non parte: l'accesso è fermo.",
  };
  const avvisoDellAdesione = (chiave: string | null) =>
    chiave && Object.hasOwn(avvisiDellAdesione, chiave) ? avvisiDellAdesione[chiave as Avviso] : "";
  if ((fatto === "adesione-firmata" || fatto === "adesione-gia-firmata") && casaDelFatto) {
    const di = casaDelFatto.perLaSocieta?.ragioneSociale ?? `${scheda.nome} ${scheda.cognome}`;
    const segnata = fatto === "adesione-gia-firmata" ? `Era già segnata: adesione di ${di} firmata.` : `Adesione di ${di} firmata.`;
    const resto = attiva || ` Per attivare la casa ${cosaMancaPerAttivare(casaDelFatto.stato.firmatari, casaDelFatto.datiMancanti)}.`;
    // L'adesione vale per tutte le sue case, e attiva anche le altre a cui mancava solo lei.
    const altre = [...new Set(daChiudere.filter((c) => c.attiva && c.casa !== casaDelFatto.casa).map((c) => c.casa))];
    const anche = altre.length === 0 ? "" : ` ${attiva ? "Anche " : ""}${inElenco(altre)} ${altre.length === 1 ? "è attiva" : "sono attive"} da oggi.`;
    conferma = `${segnata}${resto}${anche}${avvisoDellAdesione(q.get("avviso"))}`;
  }
  // L'inquilino al banco (sessione 3c): «Dove si paga» e l'adesione gratuita.
  const perLInquilino = scheda.perLInquilino.map(
    (c): CasaDellInquilinoAlBanco => ({
      casaId: c.casaId,
      casa: `${c.via} ${c.civico}${c.interno ? `, int. ${c.interno}` : ""}`,
      dovePaga: c.stato.dati.dovePaga ? DOVE_PAGA_IN_PAROLE[c.stato.dati.dovePaga] : null,
      manca: cosaMancaAllIncarico(c.stato),
      consegnatoIl: c.consegnatoIl,
      come: c.come,
      conto: c.conto,
      finale: c.finale,
      cambiatoIl: c.cambiatoIl,
      ibanManca: c.stato.dati.dovePaga !== "agenzia" && c.conto === null,
      daRistampare: fatto === "dove-si-paga-da-ristampare" && c.casaId === q.get("casa") && c.consegnatoIl === null,
    }),
  );
  const affittoDelFatto = perLInquilino.find((c) => c.casaId === q.get("casa"));
  if (fatto === "dove-si-paga-consegnato" && affittoDelFatto)
    conferma =
      affittoDelFatto.come === "in-agenzia" || !affittoDelFatto.consegnatoIl
        ? `«Dove si paga» per ${affittoDelFatto.casa} consegnato a ${scheda.nome} ${scheda.cognome}.`
        : `«Dove si paga» per ${affittoDelFatto.casa}, ${scheda.nome} ${scheda.cognome}: ${comEArrivato(affittoDelFatto.come, affittoDelFatto.consegnatoIl).replace(/^./, (l) => l.toLowerCase())}.`;
  if (fatto === "dove-si-paga-gia-consegnato" && affittoDelFatto)
    conferma = `Era già segnato: «Dove si paga» per ${affittoDelFatto.casa} consegnato a ${scheda.nome} ${scheda.cognome}.`;
  if (fatto === "adesione-inquilino-firmata")
    conferma = `Adesione di ${scheda.nome} ${scheda.cognome} firmata: è gratuita e vale per le sue case in affitto.${avvisoDellAdesione(q.get("avviso"))}`;
  if (fatto === "adesione-inquilino-gia-firmata") conferma = `Era già segnata: adesione di ${scheda.nome} ${scheda.cognome} firmata.`;
  // «Crea l'account» (scelta H): dove arriva il codice per entrare e, per chi aveva firmato prima, «Adesione attiva» (scelta I).
  if (fatto === "account-creato" && scheda.conAccount) {
    const dove = scheda.email
      ? ` all'email ${scheda.email}`
      : scheda.cellulare
        ? ` al ${mostraRecapito({ tipo: "cellulare", cellulare: scheda.cellulare })}`
        : "";
    conferma = `Account creato: ${scheda.nome} entra con un codice${dove}.${avvisoDellAdesione(q.get("avviso"))}`;
  }
  if (fatto === "informativa-consegnata" && scheda.informativa)
    conferma =
      scheda.informativaCome === "in-agenzia"
        ? `${scheda.nome} ${scheda.cognome} ha ricevuto l'informativa.`
        : `Informativa di ${scheda.nome} ${scheda.cognome}: ${comEArrivato(scheda.informativaCome, scheda.informativa, true).replace(/^./, (l) => l.toLowerCase())}.`;
  if (fatto === "informativa-gia-consegnata") conferma = `Era già segnato: ${scheda.nome} ${scheda.cognome} ha ricevuto l'informativa.`;

  // Il conto appena scritto, e a chi ridare «Dove si paga» (sessione 7d).
  const adesso = scheda.conto?.adesso;
  const esitoDelConto: EsitoDelContoInPagina | null =
    adesso && (fatto === "conto-scritto" || fatto === "conto-cambiato" || fatto === "conto-uguale")
      ? { fatto: fatto === "conto-scritto" ? "scritto" : fatto === "conto-cambiato" ? "cambiato" : "uguale", case: fatto === "conto-uguale" ? [] : await chiDeveRiavereIlFoglio(accesso.db, adesso.id, oggi) }
      : null;

  const avviso = avvisoDelFermoDaEE(new Date());
  const cosaVede = frasiDiCosaVede(cosaVedeLaPersona(scheda.rapporti, oggi, scheda.perLeSocieta), scheda.nome);
  return {
    operatore,
    id: scheda.personaId,
    nome: scheda.nome,
    cognome: scheda.cognome,
    forma: scheda.forma,
    informativa: scheda.informativa,
    persona: {
      id: scheda.personaId,
      nome: scheda.nome,
      cognome: scheda.cognome,
      conAccount: scheda.conAccount,
      forma: scheda.forma,
      informativa: scheda.informativa,
      informativaCome: scheda.informativaCome,
      puoAvereAccount: scheda.puoAvereAccount,
      accountCreatoIl: scheda.accountCreatoIl,
      adesioneDaInquilino: scheda.adesioneDaInquilino,
    } satisfies PersonaAlBanco,
    perLInquilino,
    conto: scheda.conto,
    contiDelleSocieta: scheda.contiDelleSocieta,
    esitoDelConto,
    contoCambiatoIntanto: q.has("cambiato"),
    perIncassare: scheda.perIncassare,
    perIlBonifico: scheda.perIlBonifico,
    perConsegnare: scheda.perConsegnare,
    daCambiare,
    // La casa solo se serve a distinguerli: con una sola è già scritta in cima.
    ultimiPagamenti: scheda.ultimiPagamenti.map((p, _n, tutti): IncassoInElenco => ({
      id: p.modulo,
      a: paginaDellaRicevuta({ personaId: scheda.personaId, casaId: p.casaId, modulo: p.modulo }),
      importo: euro(p.importo),
      cosa: nomeDeiMesi(p.mesi),
      dove: tutti.some((x) => x.casaId !== p.casaId || x.societa) ? conLaSocieta(p) : null,
      quando: `${p.mezzo === "bonifico" ? "bonifico arrivato " : ""}il ${giorno(p.giorno)}`,
      ricevuta: numeroDellaRicevuta(p),
    })),
    puoAvereAccount: scheda.puoAvereAccount,
    // Il codice di «Crea l'account» in attesa, come i cambi: chi torna sulla pagina riprende da lì.
    creazione: scheda.creazione ? { partito: oraDi(scheda.creazione.partitoIl), scade: oraDi(scheda.creazione.scadeIl) } : null,
    passoDellAccount: scheda.creazione && q.get("passo") !== "1" ? { verso: scheda.creazione.verso } : null,
    oggi,
    riga: scheda.riga,
    conAccount: scheda.conAccount,
    controlla,
    limiteDelNome: LUNGHEZZA_DEL_NOME,
    daChiudere,
    case: inOrdine(scheda.rapporti, oggi).map((r) => ({
      chiave: `${r.tipo}-${r.casaId}-${r.dal ?? ""}`,
      casaId: r.casaId,
      indirizzo: indirizzoBreve(r),
      rapporto: rapportoSenzaIndirizzo(r, oggi),
    })),
    cosaVede,
    ultimoAccesso: scheda.ultimoAccesso ? quandoDaOggi(scheda.ultimoAccesso) : null,
    email: scheda.email,
    cellulare: scheda.cellulare ? mostraRecapito({ tipo: "cellulare", cellulare: scheda.cellulare }) : null,
    passkey: scheda.passkey,
    // I codici del cambio in attesa, con l'ora in cui sono partiti e fino a quando valgono (suggerimento dei clienti
    // simulati, 19/12/2026): chi torna sulla pagina sa che un codice è già partito e riprende da lì.
    cambi: scheda.cambi.map((c) => ({
      canale: c.canale,
      partito: oraDi(c.partitoIl),
      scade: oraDi(c.scadeIl),
      riapre: c.riapre,
    })),
    stato:
      stato.tipo === "fermato"
        ? {
            tipo: stato.tipo,
            quando: quandoDaOggi(stato.il),
            da: stato.da,
            motivo: stato.motivo,
            perche: `${MOTIVI[stato.motivo]}${stato.nota ? `, «${stato.nota}»` : ""}`,
          }
        : stato.tipo === "fermo-da-solo"
          ? { tipo: stato.tipo, quando: quandoDaOggi(stato.il) }
          : { tipo: stato.tipo },
    modifiche: scheda.modifiche.map((m) => cosaDice(m)),
    // L'anteprima dell'avviso a chi viene fermato: all'email se c'è, altrimenti per SMS.
    anteprima: scheda.email
      ? { verso: `all'email ${scheda.email}`, testo: avviso.email }
      : scheda.cellulare
        ? {
            verso: `per SMS al ${mostraRecapito({ tipo: "cellulare", cellulare: scheda.cellulare })}`,
            testo: avviso.sms,
          }
        : null,
    foglio,
    canale: eCanale(canale) ? canale : null,
    passoDelCambio: inCorso && q.get("passo") !== "1" ? { verso: inCorso.verso } : null,
    riapre: q.get("riapre") === "1" || Boolean(inCorso?.riapre),
    conferma,
    fermatoOra: fatto === "fermato" && stato.tipo === "fermato",
  };
}

type Errore =
  | { foglio: "modifica"; esito: Exclude<EsitoModifica["esito"], "modificata" | "non-trovata"> }
  | { foglio: "ferma"; esito: "motivo-mancante" | "nota-mancante" }
  | { foglio: "riapri"; esito: "serve-la-scelta" }
  | {
      foglio: "cambia";
      esito: Exclude<EsitoCodiceDelCambio | EsitoConfermaDelCambio, { esito: "partito" | "cambiato" | "non-trovata" }>["esito"];
      restano?: number;
    }
  | {
      foglio: "account";
      esito: Exclude<EsitoDelCodiceDellAccount | EsitoDellAccount, { esito: "partito" | "creato" | "non-trovata" | "con-account" }>["esito"];
      passo: "recapito" | "codice";
      restano?: number;
    };

export async function action({ request, params }: Route.ActionArgs) {
  if (!stessaOrigine(request)) throw new Response(null, { status: 403 });
  const { chi, accesso } = await lavoro(request);
  const modulo = await request.formData();
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  const qui = `/lavoro/persone/${encodeURIComponent(params.persona)}`;
  type Risposta = { errore: Errore | null; incarico: RispostaDellIncarico | null; conto: RispostaDelConto | null };
  const niente: Risposta = { errore: null, incarico: null, conto: null };
  const errore = (e: Errore) => data<Risposta>({ ...niente, errore: e }, { status: 400 });
  const diIncarico = (r: RispostaDellIncarico) => data<Risposta>({ ...niente, incarico: r }, { status: 400 });
  const casaId = campo("casa");

  switch (campo("intento")) {
    case "modifica": {
      const esito = await modificaLaPersona(accesso.db, chi, params.persona, {
        nome: campo("nome"),
        cognome: campo("cognome"),
        forma: campo("forma"),
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito !== "modificata") return errore({ foglio: "modifica", esito: esito.esito });
      return redirect(`${qui}?fatto=modificata`);
    }
    case "ferma": {
      const esito = await fermaLAccesso(accesso, chi, params.persona, {
        motivo: campo("motivo"),
        nota: campo("nota"),
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "motivo-mancante" || esito.esito === "nota-mancante")
        return errore({ foglio: "ferma", esito: esito.esito });
      return redirect(`${qui}?fatto=fermato`);
    }
    case "riapri": {
      const esito = await riapriLAccesso(accesso, chi, params.persona, {
        ritrovato: campo("ritrovato") === "1",
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "serve-la-scelta") return errore({ foglio: "riapri", esito: esito.esito });
      return redirect(esito.esito === "riaperto" ? `${qui}?fatto=riaperto` : qui);
    }
    case "manda-codice": {
      const canale = campo("canale");
      if (!eCanale(canale)) throw new Response(null, { status: 400 });
      const riapre = campo("riapre") === "1";
      const esito = await mandaCodiceDelCambio(accesso, chi, params.persona, {
        canale,
        scritto: campo("recapito"),
        documento: campo("documento") === "si",
        riapre,
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito !== "partito") return errore({ foglio: "cambia", esito: esito.esito });
      return redirect(`${qui}?foglio=cambia&canale=${canale}${riapre ? "&riapre=1" : ""}`);
    }
    case "conferma-codice": {
      const canale = campo("canale");
      if (!eCanale(canale)) throw new Response(null, { status: 400 });
      const esito = await confermaCambio(accesso, chi, params.persona, {
        canale,
        codice: campo("codice"),
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "sbagliato")
        return errore({
          foglio: "cambia",
          esito: esito.esito,
          restano: esito.restano,
        });
      if (esito.esito !== "cambiato") return errore({ foglio: "cambia", esito: esito.esito });
      return redirect(
        `${qui}?fatto=cambiato&canale=${canale}&avviso=${esito.avvisoPartito ? "1" : "0"}${esito.riaperto ? "&riaperto=1" : ""}`,
      );
    }
    case "incarico-salva": {
      const campi = {
        termine: campo("termine"),
        parziali: campo("parziali"),
        compenso: campo("compenso"),
        come: campo("come"),
        valore: campo("valore").slice(0, 30),
        iva: campo("iva"),
        dove: campo("dove"),
        indicata: campo("indicata"),
        numero: campo("numero"),
        preferenza: campo("preferenza"),
      };
      const esito = await salvaIncarico(accesso.db, chi, casaId, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "errori") return diIncarico({ casaId, tipo: "salva", esito: "errori", errori: esito.errori, campi });
      if (esito.esito !== "salvato") return diIncarico({ casaId, tipo: "salva", esito: esito.esito });
      return redirect(`${qui}?fatto=incarico-salvato&casa=${encodeURIComponent(casaId)}`);
    }
    // Il conto su cui riceve i soldi, con questa persona davanti (sessione 7d). Il guardiano dell'azione è in conto.server.ts.
    case "conto": {
      const campi = { intestatario: campo("intestatario"), iban: campo("iban"), verificatoCon: campo("verificatoCon"), documento: campo("documento") === "si", davanti: campo("davanti"), prima: campo("prima") };
      const esito = await scriviIlConto(accesso.db, chi, { personaId: params.persona }, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "cambiato-intanto") return redirect(`${qui}?foglio=conto&cambiato=1`);
      if (esito.esito === "errori") return data<Risposta>({ ...niente, conto: { esito: "errori", errori: esito.errori, campi } }, { status: 400 });
      if (esito.esito === "non-indicata" || esito.esito === "senza-rappresentante") return data<Risposta>({ ...niente, conto: { esito: esito.esito, errori: {}, campi } }, { status: 409 });
      return redirect(`${qui}?fatto=conto-${esito.esito}`);
    }
    // Come riceve i soldi, detto di persona (sessione 6e).
    case "preferenza": {
      const scelta = campo("preferenza");
      if (scelta !== "agenzia" && scelta !== "bonifico") throw new Response(null, { status: 400 });
      const { esito } = await cambiaLaPreferenza(accesso.db, casaId, scelta, { operatore: chi, fonte: "banco" });
      if (esito === "non-trovata") nonTrovata();
      return redirect(`${qui}?fatto=${esito === "cambiata" ? "preferenza" : "preferenza-uguale"}&casa=${encodeURIComponent(casaId)}`);
    }
    case "incarico-firma": {
      const deleghe = modulo
        .getAll("delega")
        .filter((v): v is string => typeof v === "string")
        .map((personaId) => ({ personaId, del: campo(`delega_del_${personaId}`), controllata: campo(`delega_controllata_${personaId}`) === "si" }));
      const campi: CampiDellaFirma = { fonte: campo("fonte"), giorno: campo("giorno"), portato: campo("portato"), deleghe };
      const esito = await firmaIncarico(accesso.db, chi, casaId, {
        personaId: params.persona,
        societaId: campo("societa"),
        deleghe,
        riportato: campi.fonte === "riportato",
        giorno: campi.giorno,
        portatoDa: campi.portato,
        salvatoIl: campo("salvato"),
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "errori") return diIncarico({ casaId, tipo: "firma", esito: "errori", errori: esito.errori, campi });
      if (esito.esito === "firmato" || esito.esito === "gia-firmato")
        return redirect(`${qui}?fatto=${esito.esito}&casa=${encodeURIComponent(casaId)}`);
      return diIncarico({ casaId, tipo: "firma", esito: esito.esito, campi });
    }
    case "adesione-firma": {
      const esito = await firmaAdesione(accesso.db, chi, casaId, { personaId: params.persona, societaId: campo("societa") });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "firmata")
        return redirect(`${qui}?fatto=adesione-firmata&casa=${encodeURIComponent(casaId)}&avviso=${esito.avviso}`);
      if (esito.esito === "gia-firmata") return redirect(`${qui}?fatto=adesione-gia-firmata&casa=${encodeURIComponent(casaId)}`);
      return diIncarico({ casaId, tipo: "adesione", esito: esito.esito });
    }
    case "informativa-consegna": {
      const campi = { come: campo("arrivo"), giorno: campo("giorno") };
      const esito = await consegnaInformativa(accesso.db, chi, params.persona, undefined, campi);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "errori") return diIncarico({ casaId, tipo: "informativa", esito: "errori", errori: esito.errori, campi });
      return redirect(`${qui}?fatto=${esito.esito === "consegnata" ? "informativa-consegnata" : "informativa-gia-consegnata"}`);
    }
    // «Crea l'account» (sessione 3c, scelta H): il codice al recapito nuovo, poi il codice letto dalla persona.
    case "account-codice": {
      const esito = await mandaCodiceDellAccount(accesso.db, chi, params.persona, {
        scritto: campo("recapito"),
        documento: campo("documento") === "si",
      });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "con-account") return redirect(qui);
      if (esito.esito !== "partito") return errore({ foglio: "account", esito: esito.esito, passo: "recapito" });
      return redirect(`${qui}?foglio=account`);
    }
    case "account-crea": {
      const esito = await creaLAccount(accesso.db, chi, params.persona, { codice: campo("codice") });
      if (esito.esito === "non-trovata") nonTrovata();
      // Un secondo tocco dopo quello che l'ha creato: l'account c'è.
      if (esito.esito === "con-account") return redirect(qui);
      if (esito.esito === "creato") return redirect(`${qui}?fatto=account-creato&avviso=${esito.avviso ?? "nessuno"}`);
      if (esito.esito === "sbagliato") return errore({ foglio: "account", esito: esito.esito, passo: "codice", restano: esito.restano });
      return errore({ foglio: "account", esito: esito.esito, passo: "codice" });
    }
    // L'inquilino al banco (sessione 3c, proposta 3).
    case "dove-si-paga-consegna": {
      const campi = { come: campo("arrivo"), giorno: campo("giorno") };
      const esito = await consegnaDoveSiPaga(accesso.db, chi, params.persona, casaId, undefined, { ...campi, conto: campo("conto") });
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "errori") return diIncarico({ casaId, tipo: "dove-si-paga", esito: "errori", errori: esito.errori, campi });
      // Il foglio stampato ha il conto di prima: la carta si ricarica con quello di adesso.
      if (esito.esito === "conto-cambiato") return redirect(`${qui}?fatto=dove-si-paga-da-ristampare&casa=${encodeURIComponent(casaId)}`);
      if (esito.esito === "consegnato" || esito.esito === "gia-consegnato")
        return redirect(`${qui}?fatto=${esito.esito === "consegnato" ? "dove-si-paga-consegnato" : "dove-si-paga-gia-consegnato"}&casa=${encodeURIComponent(casaId)}`);
      return diIncarico({ casaId, tipo: "dove-si-paga", esito: esito.esito });
    }
    case "adesione-inquilino-firma": {
      const esito = await firmaAdesioneDaInquilino(accesso.db, chi, casaId, params.persona);
      if (esito.esito === "non-trovata") nonTrovata();
      if (esito.esito === "firmata") return redirect(`${qui}?fatto=adesione-inquilino-firmata&avviso=${esito.avviso}`);
      if (esito.esito === "gia-firmata") return redirect(`${qui}?fatto=adesione-inquilino-gia-firmata`);
      return diIncarico({ casaId, tipo: "adesione-inquilino", esito: esito.esito });
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

function testoDellErrore(errore: Errore, canale: Canale | null, nome: string): string {
  const numero = canale !== "email";
  // «Crea l'account»: un recapito solo, email o cellulare, e un account che nasce solo con un'adesione.
  if (errore.foglio === "account") {
    if (errore.esito === "non-valido")
      return errore.passo === "codice"
        ? "Scrivi le 6 cifre del codice."
        : "Scrivi un'email o un numero di cellulare, per esempio nome@esempio.it o 333 555 1234.";
    if (errore.esito === "gia-usato") return "È già di un altro account in Connetto: serve un'altra email o un altro numero.";
  }
  switch (errore.esito) {
    case "nome-mancante":
      return "Scrivi il nome per salvare.";
    case "cognome-mancante":
      return "Scrivi il cognome per salvare.";
    case "forma-non-valida":
      return "Scegli una delle tre forme per salvare.";
    case "motivo-mancante":
      return "Scegli un motivo per continuare.";
    case "nota-mancante":
      return "Scrivi il motivo nella riga di «altro» per continuare.";
    case "serve-la-scelta":
      return "Scegli se cambiare prima il numero o se l'ha ritrovato.";
    case "documento-mancante":
      return "Spunta il documento d'identità per continuare.";
    case "non-valido":
      return numero
        ? "Scrivi un numero di cellulare, per esempio 333 555 1234."
        : "Scrivi un'email, per esempio nome@esempio.it.";
    case "uguale":
      return numero ? `È già il numero di ${nome}.` : `È già l'email di ${nome}.`;
    case "gia-usato":
      return numero
        ? "Questo numero è già di un altro account in Connetto."
        : "Questa email è già di un altro account in Connetto.";
    case "sms-finiti":
      return "Oggi gli SMS di Connetto sono finiti: il codice non può partire. Riprova domani.";
    case "non-partito":
      return "Il codice non è partito. Riprova tra poco.";
    case "sbagliato":
      return errore.restano === 1
        ? "Il codice non corrisponde. Resta 1 tentativo."
        : `Il codice non corrisponde. Restano ${String(errore.restano ?? 0)} tentativi.`;
    case "esaurito":
      return "Questo codice non vale più dopo 3 tentativi: mandane uno nuovo.";
    case "scaduto":
      return "Questo codice è scaduto: vale 10 minuti. Mandane uno nuovo.";
    case "senza-adesione":
      return `Senza adesione l'account non nasce: prima ${nome} firma l'adesione.`;
    case "nessun-codice":
    case "nessun-cambio":
      return "Non c'è un codice in corso: mandane uno nuovo.";
  }
}

function Lucchetto() {
  return <Icona nome="lucchetto" className="size-4 text-testo-secondario" />;
}

// «Svuota» degli aperti di recente non cambia questa pagina: ricaricarla la segnerebbe di nuovo fra i recenti.
export function shouldRevalidate({ formAction, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return formAction === "/lavoro/cerca" ? false : defaultShouldRevalidate;
}

export default function Persona() {
  const pagina = useLoaderData<typeof loader>();
  const risposta = useActionData<typeof action>();
  const errore = risposta?.errore ?? null;
  const navigate = useNavigate();
  const navigazione = useNavigation();
  const occupato = navigazione.state === "submitting";
  const qui = `/lavoro/persone/${pagina.id}`;
  const nomeIntero = `${pagina.nome} ${pagina.cognome}`;
  const { stato } = pagina;
  // Un solo pulsante arancione: il primo mese da incassare, se c'è; se no la prima consegna.
  const daIncassare = pagina.perIncassare.find((c) => c.mese);
  // Il bonifico di chi di solito paga in agenzia sta nella carta del suo incasso; gli altri affitti hanno la loro.
  // Di una casa il primo, come in «perIncassare».
  const inAgenzia = new Map(pagina.perIlBonifico.filter((a) => a.dovePaga === "agenzia" && a.dal <= pagina.oggi && (a.al === null || a.al >= pagina.oggi)).toReversed().map((a) => [a.casaId, a]));
  const conLaSuaCarta = pagina.perIlBonifico.filter((a) => inAgenzia.get(a.casaId) !== a);
  const daRegistrare = daIncassare ? undefined : conLaSuaCarta.find((a) => a.mese);
  const daConsegnare = daIncassare ?? daRegistrare ? undefined : pagina.perConsegnare[0];

  // Il foglio si chiude con «Annulla» o con Esc: la pagina torna senza, e il fuoco torna sul collegamento che l'ha
  // aperto (chi usa la tastiera riparte da lì, non dall'inizio della pagina). Il cambio aperto da «Riaprire» riporta
  // a «Riapri l'accesso».
  const daRiprendere = useRef<string | null>(null);
  // Chi ha aperto il foglio con un clic, quando non si ricava dal foglio: «Continua il cambio» (revisione della 2c).
  const apertoDa = useRef<string | null>(null);
  const chiudi = () => {
    const solito = pagina.foglio === "cambia" ? (pagina.riapre ? "riapri" : `cambia-${pagina.canale ?? ""}`) : pagina.foglio;
    const daQui = apertoDa.current;
    daRiprendere.current = daQui && document.querySelector(`[data-apre="${daQui}"]`) ? daQui : solito;
    apertoDa.current = null;
    void navigate(qui, { replace: true, preventScrollReset: true });
  };
  useEffect(() => {
    // Chiuso in qualunque modo (anche con «Indietro» del browser), chi l'aveva aperto non vale più (revisione OCR della 2d).
    if (!pagina.foglio) apertoDa.current = null;
    if (pagina.foglio || !daRiprendere.current) return;
    document.querySelector<HTMLElement>(`[data-apre="${daRiprendere.current}"]`)?.focus();
    daRiprendere.current = null;
  }, [pagina.foglio]);

  // Dopo «Ferma l'accesso» il fuoco va sull'avviso ambra in cima.
  const avvisoFermato = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pagina.fermatoOra) avvisoFermato.current?.focus();
  }, [pagina.fermatoOra]);

  return (
    <Telaio operatore={pagina.operatore} scheda="persone">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-titolo wrap-anywhere">{nomeIntero}</h1>
          <p data-testid="chi-e-dove" className="text-base text-testo-secondario wrap-anywhere">
            {pagina.riga}
          </p>
        </div>
        <Link
          to={`${qui}?foglio=modifica`}
          preventScrollReset
          data-apre="modifica"
          className="flex min-h-11 items-center rounded-interno bg-pulsante-secondario px-5 text-base font-forte text-testo"
        >
          Modifica
        </Link>
      </div>

      {stato.tipo === "fermato" && (
        <div
          ref={avvisoFermato}
          tabIndex={-1}
          role="status"
          className="flex flex-col gap-1 rounded-interno bg-ambra-fondo px-4 py-3 text-ambra outline-offset-2"
        >
          <p className="text-base font-forte">Accesso fermato</p>
          <p className="text-secondario">
            {stato.quando[0]?.toUpperCase()}
            {stato.quando.slice(1)}, da {stato.da}. Motivo: {stato.perche}.
          </p>
        </div>
      )}
      {pagina.conferma && <Conferma testo={pagina.conferma} />}
      {pagina.esitoDelConto && <ConfermaDelConto esito={pagina.esitoDelConto} />}

      {pagina.perIncassare.map((c) => (
        <RegistraLIncasso key={`incasso-${c.casaId}`} personaId={pagina.id} casa={c} bonifico={inAgenzia.get(c.casaId)} oggi={pagina.oggi} principale={c === daIncassare} />
      ))}
      {conLaSuaCarta.map((a) => (
        <RegistraIlBonifico key={`bonifico-${a.locazioneId}-${a.societaId ?? ""}`} inquilini={[a]} titolo={conLaSocieta(a)} oggi={pagina.oggi} principale={a === daRegistrare} />
      ))}
      {pagina.perConsegnare.map((c) => (
        <RegistraLaConsegna
          key={`consegna-${c.casaId}`}
          casa={c}
          titolo={conLaSocieta(c)}
          principale={c === daConsegnare}
          cambia={`${qui}?foglio=preferenza&casa=${c.casaId}`}
        />
      ))}
      {pagina.daChiudere.map((c) => (
        <DaChiudere
          key={`${c.casaId}-${c.perLaSocieta?.societaId ?? ""}`}
          persona={pagina.persona}
          casa={c}
          oggi={pagina.oggi}
          risposta={risposta?.incarico ?? null}
          occupato={occupato}
        />
      ))}
      {pagina.perLInquilino.map((c) => (
        <DaChiudereDaInquilino
          key={`inquilino-${c.casaId}`}
          persona={pagina.persona}
          casa={c}
          oggi={pagina.oggi}
          risposta={risposta?.incarico ?? null}
          occupato={occupato}
          principale={!daIncassare && !daRegistrare && !daConsegnare}
        />
      ))}

      <div className="grid items-start gap-6 due-colonne:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-6">
          {pagina.ultimiPagamenti.length > 0 && (
            <section aria-labelledby="ultimi-pagamenti" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
              <h2 id="ultimi-pagamenti" className="text-sezione">
                Ultimi pagamenti
              </h2>
              <Incassi incassi={pagina.ultimiPagamenti} />
            </section>
          )}
          {pagina.conto && <ContoPerIBonifici qui={qui} conto={pagina.conto} manca={null} />}
          {pagina.contiDelleSocieta.map((s) => (
            <section key={s.societaId} aria-label={`Conto per i bonifici di ${s.ragioneSociale}`} className="flex flex-col gap-1 rounded-carta bg-carta p-6 shadow-carta">
              <p className="text-base wrap-anywhere">
                {s.manca ? "Il conto per i bonifici della società non c'è ancora: si scrive nella sua pagina." : "Il conto per i bonifici della società si cambia nella sua pagina."}
              </p>
              <Link to={`/lavoro/societa/${s.societaId}`} className="flex min-h-11 items-center self-start text-base font-forte text-rame underline underline-offset-4 wrap-anywhere">
                {s.ragioneSociale}
              </Link>
            </section>
          ))}
          {pagina.conAccount ? (
          <section aria-labelledby="carta-accesso" className="flex flex-col gap-4 rounded-carta bg-carta p-6 shadow-carta">
            <h2 id="carta-accesso" className="text-sezione">
              Accesso
            </h2>
            <dl className="flex flex-col">
              <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2">
                <dt className="text-secondario text-testo-secondario">Stato</dt>
                <dd className="text-right">
                  {stato.tipo === "attivo" && <span className="text-base font-forte">Attivo</span>}
                  {stato.tipo === "fermato" && <span className="text-base font-forte text-ambra">Fermato</span>}
                  {stato.tipo === "fermo-da-solo" && (
                    <>
                      <span className="block text-base font-forte text-ambra">Fermo da solo</span>
                      <span className="block text-secondario text-testo-secondario">
                        10 codici sbagliati di fila · {stato.quando}
                      </span>
                    </>
                  )}
                </dd>
              </div>
              <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2">
                <dt className="text-secondario text-testo-secondario">Ultimo accesso</dt>
                <dd className="text-right text-base">{pagina.ultimoAccesso ?? "nessuno ancora"}</dd>
              </div>
              {(["email", "cellulare"] as const).map((canale) => {
                const valore = canale === "email" ? pagina.email : pagina.cellulare;
                return (
                  <div
                    key={canale}
                    className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-linea-leggera py-2 last:border-b-0"
                  >
                    <dt className="text-secondario text-testo-secondario">{canale === "email" ? "Email" : "Cellulare"}</dt>
                    {/* Con il testo grande la riga va a capo: il recapito sotto il nome della voce e «Cambia» sotto il
                        recapito, invece di stringere il numero in una colonna (controlli di fine pezzo, 13/12/2026). */}
                    <dd className="flex min-w-0 grow basis-[20ch] flex-wrap items-center justify-end gap-x-3">
                      <span className="flex min-w-0 items-center gap-3">
                        <Lucchetto />
                        <span className="min-w-0 text-base wrap-anywhere">
                          {valore ?? (canale === "email" ? "nessuna" : "nessuno")}
                        </span>
                      </span>
                      <Link
                        to={`${qui}?foglio=cambia&canale=${canale}`}
                        preventScrollReset
                        aria-label={canale === "email" ? "Cambia l'email" : "Cambia il cellulare"}
                        data-apre={`cambia-${canale}`}
                        className="flex min-h-11 shrink-0 items-center px-1 text-base font-forte text-rame underline underline-offset-4"
                      >
                        Cambia
                      </Link>
                    </dd>
                  </div>
                );
              })}
            </dl>
            {pagina.cambi.map((c) => (
              <div key={c.canale} className="flex flex-col items-start rounded-interno bg-tenue px-4 pt-3 pb-1">
                <p className="text-base">
                  Un codice per {c.canale === "email" ? "l'email nuova" : "il numero nuovo"} è partito alle {c.partito} e
                  vale fino alle {c.scade}.
                </p>
                <Link
                  to={`${qui}?foglio=cambia&canale=${c.canale}${c.riapre ? "&riapre=1" : ""}`}
                  preventScrollReset
                  data-apre={`continua-${c.canale}`}
                  onClick={() => {
                    apertoDa.current = `continua-${c.canale}`;
                  }}
                  className="flex min-h-11 items-center text-base font-forte text-rame underline underline-offset-4"
                >
                  Continua il cambio
                </Link>
              </div>
            ))}
            <p className="text-secondario text-testo-secondario">
              Email e cellulare si cambiano solo al banco, con un documento d'identità.
            </p>
            {stato.tipo === "attivo" ? (
              <Link
                to={`${qui}?foglio=ferma`}
                preventScrollReset
                data-apre="ferma"
                className="min-h-12 rounded-interno bg-pulsante-secondario px-5 py-3 text-center text-base font-forte text-testo"
              >
                Ferma l'accesso
              </Link>
            ) : (
              <Link
                to={`${qui}?foglio=riapri`}
                preventScrollReset
                data-apre="riapri"
                className="min-h-12 rounded-interno bg-principale px-5 py-3 text-center text-base font-forte text-su-principale"
              >
                Riapri l'accesso
              </Link>
            )}
          </section>
          ) : (
            <section aria-labelledby="carta-accesso" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
              <h2 id="carta-accesso" className="text-sezione">
                Accesso
              </h2>
              <p className="text-base">Nessun account ancora.</p>
              {pagina.creazione && (
                <div className="flex flex-col items-start rounded-interno bg-tenue px-4 pt-3 pb-1">
                  <p className="text-base">
                    Un codice per l&apos;account è partito alle {pagina.creazione.partito} e vale fino alle {pagina.creazione.scade}.
                  </p>
                  <Link
                    to={`${qui}?foglio=account`}
                    preventScrollReset
                    data-apre="continua-account"
                    onClick={() => {
                      apertoDa.current = "continua-account";
                    }}
                    className="flex min-h-11 items-center text-base font-forte text-rame underline underline-offset-4"
                  >
                    Continua
                  </Link>
                </div>
              )}
              {!pagina.puoAvereAccount ? (
                <p className="text-secondario text-testo-secondario">
                  L&apos;account nasce al banco, con un&apos;adesione firmata, un documento d&apos;identità e l&apos;email o il cellulare verificati.
                </p>
              ) : pagina.daChiudere.length > 0 || pagina.perLInquilino.length > 0 ? (
                <p className="text-secondario text-testo-secondario">Si crea qui sopra, in «Da chiudere».</p>
              ) : (
                <Link
                  to={`${qui}?foglio=account`}
                  preventScrollReset
                  data-apre="account"
                  className="min-h-12 rounded-interno bg-principale px-5 py-3 text-center text-base font-forte text-su-principale"
                >
                  Crea l&apos;account
                </Link>
              )}
            </section>
          )}

          <section aria-labelledby="modifiche" className="flex flex-col gap-3">
            <h2 id="modifiche" className="text-sezione">
              Modifiche
            </h2>
            {pagina.modifiche.length === 0 ? (
              <p className="text-base text-testo-secondario">Nessuna modifica all'accesso.</p>
            ) : (
              <ul className="flex flex-col rounded-carta bg-carta px-4 shadow-carta">
                {pagina.modifiche.map((riga, n) => (
                  <li key={n} className="border-b border-linea-leggera py-3 text-base last:border-b-0">
                    {riga}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="case-della-persona" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
            <h2 id="case-della-persona" className="text-sezione">
              Case
            </h2>
            {pagina.case.length === 0 ? (
              <p className="text-base text-testo-secondario">Nessuna casa ancora.</p>
            ) : (
              <ul className="flex flex-col">
                {pagina.case.map((c) => (
                  <li key={c.chiave} className="border-b border-linea-leggera last:border-b-0">
                    <Link to={`/lavoro/case/${c.casaId}`} className="flex min-h-11 items-center gap-3 py-3">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-base font-forte wrap-anywhere text-rame underline underline-offset-4">{c.indirizzo}</span>
                        <span className="text-secondario text-testo-secondario">{c.rapporto}</span>
                      </span>
                      <Icona nome="avanti" className="size-4 text-testo-secondario" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="cosa-vede" className="flex flex-col gap-3 rounded-carta bg-carta p-6 shadow-carta">
            <h2 id="cosa-vede" className="text-sezione">
              Cosa vede {pagina.nome} in Connetto
            </h2>
            <ul className="flex flex-col wrap-anywhere">
              {pagina.cosaVede.case.map((c) => (
                <li key={`${c.casaId}-${c.titolo}`} className="flex flex-col gap-1 border-b border-linea-leggera py-3">
                  <span className="text-base font-forte wrap-anywhere">{c.titolo}</span>
                  {c.vede && <span className="text-base">{c.vede}</span>}
                  {c.nonVede && <span className="text-secondario text-testo-secondario">{c.nonVede}</span>}
                </li>
              ))}
              {pagina.cosaVede.societa.map((s) => (
                <li key={s.societaId} className="flex flex-col gap-1 border-b border-linea-leggera py-3">
                  <Link to={`/lavoro/societa/${s.societaId}`} className="flex min-h-11 items-center self-start text-base font-forte wrap-anywhere text-rame underline underline-offset-4">
                    {s.titolo}
                  </Link>
                  <span className="text-base">{s.vede}</span>
                </li>
              ))}
              {pagina.cosaVede.suoi && (
                <li className="flex flex-col gap-1 py-3">
                  <span className="text-base font-forte">Di sé</span>
                  <span className="text-base">{pagina.cosaVede.suoi}</span>
                </li>
              )}
            </ul>
            <p className="text-secondario text-testo-secondario">Viene dalla stessa tabella che decide cosa può aprire.</p>
          </section>
        </div>
      </div>

      {pagina.foglio === "modifica" && (
        <FoglioModifica pagina={pagina} errore={errore?.foglio === "modifica" ? errore : null} chiudi={chiudi} occupato={occupato} />
      )}
      {pagina.foglio === "ferma" && (
        <FoglioFerma pagina={pagina} errore={errore?.foglio === "ferma" ? errore : null} chiudi={chiudi} occupato={occupato} />
      )}
      {pagina.foglio === "riapri" && (
        <FoglioRiapri pagina={pagina} errore={errore?.foglio === "riapri" ? errore : null} chiudi={chiudi} occupato={occupato} />
      )}
      {pagina.foglio === "account" && (
        <FoglioAccount
          key={pagina.passoDellAccount ? "codice" : "recapito"}
          pagina={pagina}
          errore={errore?.foglio === "account" ? errore : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.daCambiare && (
        <FoglioDellaPreferenza
          casaId={pagina.daCambiare.casaId}
          chi={pagina.daCambiare.chi ?? nomeIntero}
          preferenza={pagina.daCambiare.preferenza}
          chiediLaFonte={false}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "conto" && pagina.conto && (
        <FoglioDelConto
          key={pagina.conto.adesso?.id ?? "nuovo"}
          chi={nomeIntero}
          di={null}
          davanti={pagina.id}
          adesso={pagina.conto.adesso}
          cambiatoIntanto={pagina.contoCambiatoIntanto}
          risposta={risposta?.conto ?? null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
      {pagina.foglio === "cambia" && pagina.canale && (
        <FoglioCambia
          key={`${pagina.canale}-${pagina.passoDelCambio ? "codice" : "recapito"}`}
          pagina={pagina}
          canale={pagina.canale}
          errore={errore?.foglio === "cambia" ? errore : null}
          chiudi={chiudi}
          occupato={occupato}
        />
      )}
    </Telaio>
  );
}

type Pagina = ReturnType<typeof useLoaderData<typeof loader>>;
type ProprietaDelFoglio<E> = {
  pagina: Pagina;
  errore: E | null;
  chiudi: () => void;
  occupato: boolean;
};

const FORME = [
  { valore: "femminile", testo: "Femminile", esempio: "«è entrata», «Benvenuta»" },
  { valore: "maschile", testo: "Maschile", esempio: "«è entrato», «Benvenuto»" },
  { valore: "", testo: "Non l'ha ancora detta", esempio: "testi senza genere" },
] as const;

function FoglioModifica({ pagina, errore, chiudi, occupato }: ProprietaDelFoglio<Extract<Errore, { foglio: "modifica" }>>) {
  const testoErrore = errore ? testoDellErrore(errore, null, pagina.nome) : null;
  const campo = (manca: boolean) => ({
    "aria-invalid": manca ? true : undefined,
    "aria-describedby": manca ? "errore-modifica" : undefined,
  });
  return (
    <Foglio id="modifica" titolo={`Modifica ${pagina.nome} ${pagina.cognome}`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intento" value="modifica" />
        <label className="flex flex-col gap-2">
          <span className="text-base font-forte">Nome</span>
          <input
            name="nome"
            type="text"
            defaultValue={pagina.nome}
            maxLength={pagina.limiteDelNome}
            autoComplete="off"
            required
            {...campo(errore?.esito === "nome-mancante")}
            className={campoDiTesto}
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="text-base font-forte">Cognome</span>
          <input
            name="cognome"
            type="text"
            defaultValue={pagina.cognome}
            maxLength={pagina.limiteDelNome}
            autoComplete="off"
            required
            {...campo(errore?.esito === "cognome-mancante")}
            className={campoDiTesto}
          />
        </label>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1 text-base font-forte">Forma per ruolo e saluti</legend>
          <p className="mb-2 text-secondario text-testo-secondario">
            La sceglie {pagina.nome}: Connetto la usa per scrivere il ruolo e i saluti.
          </p>
          {FORME.map((f) => (
            <label key={f.valore} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="forma"
                value={f.valore}
                defaultChecked={(pagina.forma ?? "") === f.valore}
                className="size-5 accent-principale"
              />
              <span className="text-base">
                {f.testo} <span className="text-testo-secondario">· {f.esempio}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <p className="flex items-center gap-3 text-secondario text-testo-secondario">
          <Lucchetto />
          Email e cellulare si cambiano nella carta «Accesso», con un documento d'identità.
        </p>
        {testoErrore && <Riquadro id="errore-modifica" testo={testoErrore} />}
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

function FoglioFerma({ pagina, errore, chiudi, occupato }: ProprietaDelFoglio<Extract<Errore, { foglio: "ferma" }>>) {
  const [motivo, setMotivo] = useState<Motivo | null>(null);
  const [nota, setNota] = useState("");
  const perche = !motivo
    ? "Scegli un motivo per continuare."
    : motivo === "altro" && !nota.trim()
      ? "Scrivi il motivo nella riga di «altro» per continuare."
      : null;
  return (
    <Foglio id="ferma" titolo={`Fermare l'accesso di ${pagina.nome} ${pagina.cognome}?`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intento" value="ferma" />
        <p className="text-secondario text-testo-secondario">{pagina.riga}</p>
        <p className="text-base">
          {pagina.nome} non potrà più entrare, nemmeno con un codice, ed esce subito da tutti i dispositivi.
          {pagina.passkey > 0 && " Le sue passkey smettono di funzionare e alla riapertura si cancellano."}
        </p>
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 text-base font-forte">
            Motivo <span className="font-testo text-testo-secondario">· lo vede solo ƎE</span>
          </legend>
          {(Object.entries(MOTIVI) as [Motivo, string][]).map(([valore, etichetta]) => (
            <label key={valore} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="motivo"
                value={valore}
                checked={motivo === valore}
                onChange={() => {
                  setMotivo(valore);
                }}
                className="size-5 accent-principale"
              />
              <span className="text-base">{etichetta}</span>
            </label>
          ))}
          {motivo === "altro" && (
            <label className="mt-2 flex flex-col gap-2">
              <span className="text-secondario text-testo-secondario">Il motivo, in una riga</span>
              <input
                name="nota"
                type="text"
                value={nota}
                onChange={(evento) => {
                  setNota(evento.target.value);
                }}
                maxLength={LUNGHEZZA_DELLA_NOTA}
                className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo"
              />
            </label>
          )}
        </fieldset>
        {pagina.anteprima && (
          <div className="flex flex-col gap-2 rounded-interno bg-tenue px-4 py-3">
            <p className="text-secondario font-forte text-testo-secondario">L'avviso che parte {pagina.anteprima.verso}</p>
            <p className="whitespace-pre-line text-secondario wrap-anywhere">{pagina.anteprima.testo}</p>
          </div>
        )}
        {errore && <Riquadro id="errore-ferma" testo={testoDellErrore(errore, null, pagina.nome)} />}
        <div className={filaDelFoglio}>
          <PulsanteConPerche id="perche-ferma" testo="Ferma l'accesso" perche={perche} occupato={occupato} />
          <AnnullaNelFoglio />
        </div>
      </Form>
    </Foglio>
  );
}

function FoglioRiapri({ pagina, errore, chiudi, occupato }: ProprietaDelFoglio<Extract<Errore, { foglio: "riapri" }>>) {
  const { stato } = pagina;
  const rubato = stato.tipo === "fermato" && stato.motivo === "perso-o-rubato";
  const daCambiare: Canale = pagina.cellulare ? "cellulare" : "email";
  return (
    <Foglio id="riapri" titolo={`Riaprire l'accesso di ${pagina.nome} ${pagina.cognome}?`} chiudi={chiudi}>
      <Form method="post" className="flex flex-col gap-4">
        <input type="hidden" name="intento" value="riapri" />
        <p className="text-secondario text-testo-secondario">{pagina.riga}</p>
        <p className="text-base">
          {pagina.nome} può entrare di nuovo con il codice.
          {stato.tipo === "fermato" && pagina.passkey > 0 && " Le sue passkey si cancellano: se la vuole, la rifà dal profilo."}
        </p>
        {stato.tipo === "fermo-da-solo" && (
          <p className="text-base">
            Prima di riaprire, controlla che sia {pagina.controlla}: in agenzia con un documento, o richiamando il numero che ha
            in Connetto.
          </p>
        )}
        {rubato && (
          <p className="rounded-interno bg-ambra-fondo px-4 py-3 text-secondario text-ambra">
            {daCambiare === "cellulare"
              ? "Il motivo era: telefono perso o rubato. Se non l'ha ritrovato, cambia prima il numero: il codice arriverebbe ancora a quel telefono."
              : "Il motivo era: email persa o rubata. Se non l'ha ritrovata, cambia prima l'email: il codice arriverebbe ancora lì."}
          </p>
        )}
        {errore && <Riquadro id="errore-riapri" testo={testoDellErrore(errore, null, pagina.nome)} />}
        {rubato ? (
          <div className={filaDelFoglio}>
            <Link
              to={`/lavoro/persone/${pagina.id}?foglio=cambia&canale=${daCambiare}&riapre=1`}
              replace
              preventScrollReset
              className={`${principaleNelFoglio} flex items-center justify-center`}
            >
              {daCambiare === "cellulare" ? "Cambia il numero" : "Cambia l'email"}
            </Link>
            <button type="submit" name="ritrovato" value="1" disabled={occupato} className={secondarioNelFoglio}>
              {daCambiare === "cellulare" ? "L'ha ritrovato: riapri" : "L'ha ritrovata: riapri"}
            </button>
            <AnnullaNelFoglio />
          </div>
        ) : (
          <div className={filaDelFoglio}>
            <button type="submit" disabled={occupato} className={principaleNelFoglio}>
              Riapri l'accesso
            </button>
            <AnnullaNelFoglio />
          </div>
        )}
      </Form>
    </Foglio>
  );
}

function FoglioCambia({
  pagina,
  canale,
  errore,
  chiudi,
  occupato,
}: ProprietaDelFoglio<Extract<Errore, { foglio: "cambia" }>> & {
  canale: Canale;
}) {
  const [documento, setDocumento] = useState(false);
  const [scritto, setScritto] = useState("");
  const numero = canale === "cellulare";
  const nomeIntero = `${pagina.nome} ${pagina.cognome}`;
  const passo = pagina.passoDelCambio;
  const testoErrore = errore ? testoDellErrore(errore, canale, pagina.nome) : null;
  const modulo = useFuocoSullErrore(errore);
  return (
    <Foglio id="cambia" titolo={numero ? `Cambia il numero di ${nomeIntero}` : `Cambia l'email di ${nomeIntero}`} chiudi={chiudi}>
      {!passo ? (
        <Form ref={modulo} method="post" className="flex flex-col gap-4">
          <input type="hidden" name="intento" value="manda-codice" />
          <input type="hidden" name="canale" value={canale} />
          {pagina.riapre && <input type="hidden" name="riapre" value="1" />}
          <p className="text-base">
            Il codice parte {numero ? "al numero nuovo" : "all'email nuova"}: {pagina.nome} te lo legge e tu lo scrivi qui.
            {pagina.riapre && " Con il cambio, l'accesso si riapre."}
          </p>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="documento"
              value="si"
              checked={documento}
              onChange={(evento) => {
                setDocumento(evento.target.checked);
              }}
              className="size-5 accent-principale"
            />
            <span className="text-base">Ho controllato il documento d'identità di {nomeIntero}</span>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-base font-forte">{numero ? "Numero nuovo" : "Email nuova"}</span>
            <input
              name="recapito"
              type={numero ? "tel" : "email"}
              inputMode={numero ? "tel" : "email"}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              onChange={(evento) => {
                setScritto(evento.target.value);
              }}
              aria-invalid={testoErrore ? true : undefined}
              aria-describedby={testoErrore ? "prima-e-nuovo errore-cambia" : "prima-e-nuovo"}
              className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo aria-invalid:border-ambra"
            />
          </label>
          {/* Il recapito di prima, coperto, accanto a quello che si scrive (suggerimento dei clienti simulati, 19/12/2026). */}
          <p id="prima-e-nuovo" className="text-base tabular-nums wrap-anywhere">
            {primaENuovo(canale, numero ? pagina.cellulare : pagina.email, scritto)}
          </p>
          {testoErrore && <Riquadro id="errore-cambia" testo={testoErrore} />}
          <div className={filaDelFoglio}>
            <PulsanteConPerche
              id="perche-cambia"
              testo="Manda il codice"
              perche={documento ? null : "Spunta il documento d'identità per continuare."}
              occupato={occupato}
            />
            <AnnullaNelFoglio />
          </div>
        </Form>
      ) : (
        <Form ref={modulo} method="post" className="flex flex-col gap-4">
          <input type="hidden" name="intento" value="conferma-codice" />
          <input type="hidden" name="canale" value={canale} />
          <p className="text-base">
            Il codice è partito verso <strong className="font-forte break-all">{passo.verso}</strong>. Chiedi {preposizioneA(pagina.nome)} {pagina.nome} di
            leggertelo: vale 10 minuti.
          </p>
          <label className="flex flex-col gap-2">
            <span className="text-base font-forte">Codice di 6 cifre</span>
            <input
              name="codice"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              required
              aria-invalid={testoErrore ? true : undefined}
              aria-describedby={testoErrore ? "errore-cambia" : undefined}
              className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base tracking-[0.3em] text-testo tabular-nums aria-invalid:border-ambra"
            />
          </label>
          {testoErrore && <Riquadro id="errore-cambia" testo={testoErrore} />}
          <div className={filaDelFoglio}>
            <button type="submit" disabled={occupato} className={principaleNelFoglio}>
              {numero ? "Conferma il numero" : "Conferma l'email"}
            </button>
            <AnnullaNelFoglio />
          </div>
          <Link
            to={`/lavoro/persone/${pagina.id}?foglio=cambia&canale=${canale}&passo=1${pagina.riapre ? "&riapre=1" : ""}`}
            replace
            preventScrollReset
            className="flex min-h-11 items-center self-start px-1 text-base font-forte text-rame underline underline-offset-4"
          >
            {numero ? "Cambia il numero scritto o manda un codice nuovo" : "Cambia l'email scritta o manda un codice nuovo"}
          </Link>
        </Form>
      )}
    </Foglio>
  );
}

// «Crea l'account» al banco (sessione 3c, scelta H): come il cambio di email e cellulare, il documento d'identità, un
// recapito solo (email o cellulare) e il codice che la persona legge all'operatore. L'account nasce solo con il codice
// giusto; poi la persona entra con un codice dalla pagina d'accesso.
function FoglioAccount({ pagina, errore, chiudi, occupato }: ProprietaDelFoglio<Extract<Errore, { foglio: "account" }>>) {
  const [documento, setDocumento] = useState(false);
  const nomeIntero = `${pagina.nome} ${pagina.cognome}`;
  const passo = pagina.passoDellAccount;
  const testoErrore = errore ? testoDellErrore(errore, null, pagina.nome) : null;
  const modulo = useFuocoSullErrore(errore);
  return (
    <Foglio id="account" titolo={`Crea l'account di ${nomeIntero}`} chiudi={chiudi}>
      {!passo ? (
        <Form ref={modulo} method="post" className="flex flex-col gap-4">
          <input type="hidden" name="intento" value="account-codice" />
          <p className="text-base">
            Il codice parte all&apos;email o al cellulare che scrivi: {pagina.nome} te lo legge e tu lo scrivi qui. L&apos;account nasce
            solo con il codice giusto.
          </p>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="documento"
              value="si"
              checked={documento}
              onChange={(evento) => {
                setDocumento(evento.target.checked);
              }}
              className="size-5 accent-principale"
            />
            <span className="text-base">Ho controllato il documento d&apos;identità di {nomeIntero}</span>
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-base font-forte">Email o cellulare</span>
            <input
              name="recapito"
              type="text"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              required
              aria-invalid={testoErrore ? true : undefined}
              aria-describedby={testoErrore ? "errore-account" : undefined}
              className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base text-testo aria-invalid:border-ambra"
            />
          </label>
          {testoErrore && <Riquadro id="errore-account" testo={testoErrore} />}
          <div className={filaDelFoglio}>
            <PulsanteConPerche
              id="perche-account"
              testo="Manda il codice"
              perche={documento ? null : "Spunta il documento d'identità per continuare."}
              occupato={occupato}
            />
            <AnnullaNelFoglio />
          </div>
        </Form>
      ) : (
        <Form ref={modulo} method="post" className="flex flex-col gap-4">
          <input type="hidden" name="intento" value="account-crea" />
          <p className="text-base">
            Il codice è partito verso <strong className="font-forte break-all">{passo.verso}</strong>. Chiedi {preposizioneA(pagina.nome)} {pagina.nome} di
            leggertelo: vale 10 minuti.
          </p>
          <label className="flex flex-col gap-2">
            <span className="text-base font-forte">Codice di 6 cifre</span>
            <input
              name="codice"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={12}
              required
              aria-invalid={testoErrore ? true : undefined}
              aria-describedby={testoErrore ? "errore-account" : undefined}
              className="min-h-12 w-full rounded-interno border border-contorno bg-carta px-4 py-3 text-base tracking-[0.3em] text-testo tabular-nums aria-invalid:border-ambra"
            />
          </label>
          {testoErrore && <Riquadro id="errore-account" testo={testoErrore} />}
          <div className={filaDelFoglio}>
            <button type="submit" disabled={occupato} className={principaleNelFoglio}>
              Crea l&apos;account
            </button>
            <AnnullaNelFoglio />
          </div>
          <Link
            to={`/lavoro/persone/${pagina.id}?foglio=account&passo=1`}
            replace
            preventScrollReset
            className="flex min-h-11 items-center self-start px-1 text-base font-forte text-rame underline underline-offset-4"
          >
            Cambia il recapito scritto o manda un codice nuovo
          </Link>
        </Form>
      )}
    </Foglio>
  );
}

// Una persona che non c'è, o non è dei clienti dell'agenzia di chi guarda: la stessa pagina, senza dire quale dei due.
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const nonTrovata = isRouteErrorResponse(error) && error.status === 404;
  return (
    <main className="mx-auto flex min-h-svh w-full max-w-xl flex-col gap-6 px-6 py-10">
      <p className="text-occhiello uppercase tracking-wide text-rame">ƎE · spazio di lavoro</p>
      <h1 className="text-titolo">{nonTrovata ? "Persona non trovata" : "Qualcosa non ha funzionato"}</h1>
      <p className="text-base text-testo-secondario">
        {nonTrovata ? "Cercala di nuovo da «Oggi»." : "Riprova tra poco; se non va ancora, avvisa chi gestisce Connetto."}
      </p>
      <Link to="/lavoro" className="min-h-11 self-start py-2 text-base font-forte text-rame underline underline-offset-4">
        Oggi
      </Link>
    </main>
  );
}
