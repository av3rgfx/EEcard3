import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { creaAutenticatore } from "../prova/autenticatore";
import { pagineDa, type Pagina } from "../prova/guardiano-pagine";
import { contoInventato, ibanInventato } from "../prova/iban-inventati";
import {
  caricaLeSocieta,
  ID_GLICINI,
  ID_GLICINI_10,
  ID_GLICINI_8,
  ID_LOCAZIONE_GLICINI,
  ID_LOCAZIONE_GLICINI_FINITA,
  ID_STUDIO_VERDI,
  PERSONE_DELLE_SOCIETA,
  type ChiDellaSocieta,
} from "../prova/societa-di-prova";
import { caricaViaDeiTigli, ID_AGENZIA, ID_LOCAZIONE_FINITA, ID_LOCAZIONE_IN_CORSO, ID_SAN_VITALE, ID_TIGLI, PERSONE, type Tipo } from "../prova/via-dei-tigli";
import { creaAccesso, type Accesso } from "../src/accesso/auth.server";
import { chiediCodice, entra } from "../src/accesso/entrata.server";
import { apriInvito, creaInvito, creaPasskeyConInvito } from "../src/accesso/lavoro.server";
import { applicaMigrazioni } from "../src/db.server";
import { laCoda } from "../src/lavoro/coda.server";
import { ilRiepilogo, type DaConsegnare } from "../src/lavoro/consegna";
import { messaggiFinti } from "../src/messaggi.server";
import { unaFoto } from "../prova/foto-finte";
import { UNA_FOTO } from "../prova/pdf-finti";
import { databaseVuoto } from "./aiuto";

// La seconda rete del guardiano (ARCHITECTURE.md, «Dati e permessi», «Guardiano»): ogni pagina aperta come ognuna
// delle 7 persone di Via dei Tigli 14, come nessuno e come l'operatrice di un'altra agenzia, con i dati inventati.
// Le risposte attese sono scritte a mano. Una pagina nuova senza la sua riga fa diventare rosso il controllo.
// Il giorno è quello delle storie di prova: solo l'orologio di JavaScript, il database tiene il suo.

const ORIGINE = "http://localhost:5173";
const ID_ALTRA_AGENZIA = "00000000-0000-4000-8000-000000000002";
const ID_PAOLA = "00000000-0000-4000-8000-000000000309";
const ID_CHE_NON_ESISTE = "00000000-0000-4000-8000-00000000ffff";
// Il numero di un modulo d'incasso mai registrato (sessione 5b).
const ID_MODULO = "00000000-0000-4000-8000-00000000eeee";
// Due ricevute (sessione 5c): di Luca per Via dei Tigli 14, che paga oggi, e di Marco, che ci abitava prima. L'incasso, la
// ricevuta e il modulo con cui sono nati hanno lo stesso identificativo.
const RICEVUTA_DI_LUCA = "00000000-0000-4000-8000-00000000ee01";
const RICEVUTA_DI_MARCO = "00000000-0000-4000-8000-00000000ee02";
// Altre tre per i clienti (sessione 5d), con i mesi: di Luca per ottobre 2025, quando Anna c'era già; di Luca per agosto e
// settembre 2025, a cavallo dell'ingresso di Anna; di Studio Verdi, che ha affittato Via dei Glicini 8 fino a fine 2025.
const RICEVUTA_CON_ANNA = "00000000-0000-4000-8000-00000000ee03";
const RICEVUTA_A_CAVALLO = "00000000-0000-4000-8000-00000000ee04";
const RICEVUTA_DI_STUDIO_VERDI = "00000000-0000-4000-8000-00000000ee05";
// La copia di una ricevuta di carta (sessione 5e): di Luca per luglio 2025, prima di Anna; ha solo il PDF.
const RICEVUTA_DI_CARTA = "00000000-0000-4000-8000-00000000ee06";
// Una consegna a Marta per Via dei Tigli 14 (sessione 6b): l'incasso di giugno 2025.
const ID_CONSEGNA = "00000000-0000-4000-8000-00000000ec01";
// La sua ricevuta (sessione 6c), con un numero suo: fino alla 6d la legge solo chi lavora nell'agenzia.
const RICEVUTA_DELLA_CONSEGNA = "00000000-0000-4000-8000-00000000ec02";
// Una consegna con bonifico (sessione 6e): l'incasso di ottobre 2025, inviata a Marta, con la sua ricevuta e la contabile.
const ID_BONIFICO = "00000000-0000-4000-8000-00000000ec03";
const RICEVUTA_DEL_BONIFICO = "00000000-0000-4000-8000-00000000ec04";
const ID_CONTABILE = "00000000-0000-4000-8000-00000000ec05";
// Le contabili di chi abita (sessione 7h): di Luca a Marta per dicembre 2026, e quella che ha sostituito; di Marco, che ci abitava, per dicembre
// 2023, già pagato; di Davide alla Glicini; di Studio Verdi alla Glicini per dicembre 2025, già pagato.
const CONTABILE_DI_LUCA = "00000000-0000-4000-8000-00000000cb01";
const CONTABILE_DI_PRIMA = "00000000-0000-4000-8000-00000000cb02";
const CONTABILE_DI_MARCO = "00000000-0000-4000-8000-00000000cb03";
const CONTABILE_DI_DAVIDE = "00000000-0000-4000-8000-00000000cb04";
const CONTABILE_DI_STUDIO_VERDI = "00000000-0000-4000-8000-00000000cb05";
const SEGNO_DELLA_CONTABILE = "SEGNODENTROLACONTABILE";
// Una persona creata in ufficio, senza account (sessione 2b): la sua pagina si apre per l'operatore.
const ID_SENZA_ACCOUNT = "00000000-0000-4000-8000-0000000003a1";
// Una casa non ancora attiva (PRODUCT.md §10.7, 19/12/2026), con rapporti già in corso: Marta e Giorgio proprietari,
// Luca inquilino dal 1° dicembre. Se fosse attiva la vedrebbero; non lo è, quindi la vede solo ƎE (fine del pezzo 2).
const ID_DA_ATTIVARE = "00000000-0000-4000-8000-0000000001d7";
const ID_LOCAZIONE_DA_ATTIVARE = "00000000-0000-4000-8000-0000000002d7";
// Le società di prova/societa-di-prova.ts (pezzo 2-bis): la Glicini, proprietaria di Via dei Glicini 8 e qui anche della
// casa da attivare, insieme a Marta e Giorgio; Studio Verdi, ex inquilina di Via dei Glicini 8; e una dell'altra agenzia.
// I dati della società li vedono il suo rappresentante di oggi, nelle pagine dei clienti, e l'operatore della sua
// agenzia (PRODUCT.md §10.7, sessione 2-bis c). Partite IVA inventate (codici d'ufficio che non esistono).
const ID_SOCIETA = ID_GLICINI;
const ID_SOCIETA_LONTANA = "00000000-0000-4000-8000-0000000004f1";

type Esito = "pagina" | "entra" | "entra al lavoro" | "non entrato" | "non trovata" | "altrove";
const P = "pagina" as const;
const E = "entra" as const;
const EL = "entra al lavoro" as const;
// Un'immagine che la pagina chiede da sola: senza rinvio all'entrata (sessione 6c).
const NE = "non entrato" as const;
const NT = "non trovata" as const;
const A = "altrove" as const;

const CHI = [
  "nessuno",
  "proprietario",
  "coproprietario",
  "inquilino",
  "coinquilino",
  "ex inquilino",
  "proprietario di un'altra casa",
  "operatore",
  "operatrice di un'altra agenzia",
  // Le persone delle società (sessione 2-bis c): Andrea, Giulia, Elena e Teresa.
  "rappresentante di oggi",
  "ex rappresentante",
  "rappresentante della società ex inquilina",
  "senza rapporti",
] as const;
type Chi = (typeof CHI)[number];
// Le colonne che i moduli del pezzo 3 non nominano una per una (fine del pezzo 3): ogni altro cliente, anche delle
// società, prova a mandare lo stesso modulo e trova la pagina d'entrata del lavoro.
const ALTRI_CLIENTI: readonly Chi[] = [
  "coproprietario",
  "coinquilino",
  "ex inquilino",
  "proprietario di un'altra casa",
  "ex rappresentante",
  "rappresentante della società ex inquilina",
  "senza rapporti",
];
const DI_LAVORO: readonly Chi[] = ["operatore", "operatrice di un'altra agenzia"];
const DELLE_SOCIETA = (chi: Chi): chi is Chi & ChiDellaSocieta => PERSONE_DELLE_SOCIETA.some((p) => p.tipo === chi);
const emailDi = (chi: Chi) => (DELLE_SOCIETA(chi) ? PERSONE_DELLE_SOCIETA.find((p) => p.tipo === chi)?.email : persona(chi as Tipo).email) ?? "";
const ID_GIULIA = PERSONE_DELLE_SOCIETA.find((p) => p.tipo === "ex rappresentante")?.id ?? "";
const ID_ANDREA = PERSONE_DELLE_SOCIETA.find((p) => p.tipo === "rappresentante di oggi")?.id ?? "";

const persona = (tipo: Tipo) => {
  const trovata = PERSONE.find((p) => p.tipo === tipo);
  if (!trovata) throw new Error(`manca ${tipo}`);
  return trovata;
};
const MARTA = persona("proprietario").id;
// Luca, inquilino di Via dei Tigli 14 («Dove si paga» già consegnato) e della casa da attivare (incarico non firmato).
const LUCA = persona("inquilino").id;
const DAVIDE = "00000000-0000-4000-8000-000000000535";
// In Via San Vitale 31 il canone va sul conto di Giorgio, che la possiede, e in Connetto non c'è chi ci abita (sessione 7f).
const ID_LOCAZIONE_SAN_VITALE = "00000000-0000-4000-8000-0000000002d8";
const A_GIORGIO = { casa: ID_SAN_VITALE, locazione: ID_LOCAZIONE_SAN_VITALE, a: persona("proprietario di un'altra casa").id };
const L_ARRIVO = ({ casa = ID_TIGLI, locazione = ID_LOCAZIONE_IN_CORSO, a = MARTA, modulo = ID_MODULO }: { casa?: string; locazione?: string; a?: string; modulo?: string }) =>
  `/lavoro/case/${casa}/arrivo?locazione=${locazione}&a=${a}${modulo && `&modulo=${modulo}`}`;

const IL_RICEVUTO_A_MANO = [`?ricevuto=${ID_LOCAZIONE_IN_CORSO}/2026-12-01`, `?meno=${ID_LOCAZIONE_IN_CORSO}/2026-12-01&importo=100`];
// La pagina di una ricevuta e il suo file si aprono alle stesse persone, nello stesso ordine delle righe qui sotto.
const RICEVUTE_DEI_CLIENTI = (file: string) =>
  (
    [
      // Giugno 2025: Anna, entrata dopo Luca nello stesso affitto, non la legge.
      [RICEVUTA_DI_LUCA, [E, P, P, P, NT, NT, NT, E, E, NT, NT, NT, NT]],
      // La copia di una ricevuta di carta segue le stesse regole (sessione 5e).
      [RICEVUTA_DI_CARTA, [E, P, P, P, NT, NT, NT, E, E, NT, NT, NT, NT]],
      // Dicembre 2023: Marco, che ci abitava, sì; Luca e Anna, entrati dopo di lui, no.
      [RICEVUTA_DI_MARCO, [E, P, P, NT, NT, P, NT, E, E, NT, NT, NT, NT]],
      [RICEVUTA_CON_ANNA, [E, P, P, P, P, NT, NT, E, E, NT, NT, NT, NT]],
      // Il PDF dice anche agosto, prima di Anna: resta a chi ha pagato e a chi possiede.
      [RICEVUTA_A_CAVALLO, [E, P, P, P, NT, NT, NT, E, E, NT, NT, NT, NT]],
      // Una società ex inquilina: Elena, che la rappresenta oggi, e Andrea per la società che possiede la casa; Giulia, che
      // non la rappresenta più, no.
      [RICEVUTA_DI_STUDIO_VERDI, [E, NT, NT, NT, NT, NT, NT, E, E, P, NT, P, NT]],
      // La ricevuta della consegna (sessione 6d): chi possiede la casa oggi, mai chi la abita, nemmeno se ha pagato lui.
      [RICEVUTA_DELLA_CONSEGNA, [E, P, P, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
      [RICEVUTA_DEL_BONIFICO, [E, P, P, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
      // Il codice della consegna non è quello della sua ricevuta: non apre niente, nemmeno a Marta.
      [ID_CONSEGNA, [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
      [ID_CHE_NON_ESISTE, [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
      ["1%20or%201=1", [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
      ["%00", [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
      // Il codice di una casa o di una locazione non apre niente, nemmeno a chi la vede.
      [ID_TIGLI, [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
    ] as [string, Esito[]][]
  ).map(([id, esiti]): [string, Esito[]] => [`/ricevute/${id}${file}`, esiti]);

// La contabile del bonifico (sessione 6e): solo Marta, che ha ricevuto quei soldi (dal 26/12/2026; prima anche Paolo, che possiede la
// casa con lei), e solo di una consegna con bonifico. Luca, che ha pagato quel mese, no. Il codice della contabile o della consegna non apre niente.
const CONTABILI_DEI_CLIENTI = [
  [RICEVUTA_DEL_BONIFICO, [E, P, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]] as [string, Esito[]],
  ...[RICEVUTA_DELLA_CONSEGNA, RICEVUTA_CON_ANNA, RICEVUTA_DI_LUCA, ID_BONIFICO, ID_CONTABILE, ID_TIGLI, ID_CHE_NON_ESISTE, "1%20or%201=1", "%00"].map((id): [string, Esito[]] => [
    id,
    [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT],
  ]),
].map(([id, esiti]): [string, Esito[]] => [`/ricevute/${id}/contabile.pdf`, esiti]);

// Il file di una contabile di chi abita (sessione 7h; decisione dell'utente del 26/12/2026): chi l'ha caricata, chi riceveva quei soldi e ƎE.
// Paolo, che possiede la casa con Marta, e Anna, che la abita con Luca, no; e nemmeno chi non rappresenta più la società.
const NESSUN_CLIENTE: Esito[] = [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT];
const DI_CHI_ABITA: [string, Esito[]][] = [
  [CONTABILE_DI_LUCA, [E, P, NT, P, NT, NT, NT, E, E, NT, NT, NT, NT]],
  // Quella di prima resta solo a chi l'ha caricata.
  [CONTABILE_DI_PRIMA, [E, NT, NT, P, NT, NT, NT, E, E, NT, NT, NT, NT]],
  // Chi abitava lì ritrova la sua; a Marta, con il mese pagato e Marco uscito, non serve più.
  [CONTABILE_DI_MARCO, [E, NT, NT, NT, NT, P, NT, E, E, NT, NT, NT, NT]],
  [CONTABILE_DI_DAVIDE, [E, NT, NT, NT, NT, NT, NT, E, E, P, NT, NT, NT]],
  [CONTABILE_DI_STUDIO_VERDI, [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, P, NT]],
  // Un altro codice non apre niente: nemmeno quello della contabile di ƎE.
  ...[ID_CONTABILE, RICEVUTA_DI_LUCA, ID_TIGLI, ID_CHE_NON_ESISTE, "1%20or%201=1", "%00"].map((id): [string, Esito[]] => [id, NESSUN_CLIENTE]),
];
const PER_CHI_ABITA: Esito[] = [E, NT, NT, P, P, NT, NT, E, E, NT, NT, NT, NT];

// Pagina dell'elenco → indirizzi da aprire → esiti per nessuno, Marta, Paolo, Luca, Anna, Marco, Giorgio, Sara, Paola,
// Andrea (rappresentante di oggi della Glicini), Giulia (che la rappresentava fino al 10/12/2026), Elena (rappresentante
// di Studio Verdi, ex inquilina di Via dei Glicini 8) e Teresa (dell'agenzia, senza rapporti).
const ATTESI: Record<string, [string, Esito[]][]> = {
  // L'indirizzo base non ha una pagina sua: i clienti vanno alla casa, chi lavora a «Oggi» (DESIGN.md, 18/12/2026).
  "/": [["/", [E, A, A, A, A, A, A, A, A, A, A, A, A]]],
  "/entra": [["/entra", [P, A, A, A, A, A, A, P, P, A, A, A, A]]],
  // Paolo non ha ancora visto il benvenuto: la casa lo porta lì, una volta; gli altri l'hanno visto o non hanno ancora una
  // tessera, e vanno alla casa (sessione 4b).
  "/casa": [["/casa", [E, P, A, P, P, P, P, E, E, P, P, P, P]]],
  "/benvenuto": [["/benvenuto", [E, A, P, A, A, A, A, E, E, A, A, A, A]]],
  // Le schede del telaio dei clienti (sessione 4b): ognuno la sua tessera, che dicono «la tessera di ognuno» qui sotto.
  "/ricevute": [["/ricevute", [E, P, P, P, P, P, P, E, E, P, P, P, P]]],
  // Una ricevuta e il suo PDF per i clienti (sessione 5d; PRODUCT.md §10.7, riga «Canone»; scelta J del pezzo 5): chi
  // possiede la casa oggi e chi la rappresenta oggi; chi ci abita, dal mese in cui è entrato; chi ci abitava, i suoi mesi,
  // per 5 anni. Chi lavora in agenzia non entra dalle pagine dei clienti: ha le sue.
  "/ricevute/:ricevuta": RICEVUTE_DEI_CLIENTI(""),
  "/ricevute/:ricevuta/ricevuta.pdf": RICEVUTE_DEI_CLIENTI("/ricevuta.pdf"),
  "/ricevute/:ricevuta/contabile.pdf": CONTABILI_DEI_CLIENTI,
  "/tessera": [["/tessera", [E, P, P, P, P, P, P, E, E, P, P, P, P]]],
  "/documenti": [["/documenti", [E, P, P, P, P, P, P, E, E, P, P, P, P]]],
  "/profilo": [
    ["/profilo", [E, P, P, P, P, P, P, E, E, P, P, P, P]],
    // La conferma di «Esci da tutti i dispositivi» (sessione 4d).
    ["/profilo?esci=tutti", [E, P, P, P, P, P, P, E, E, P, P, P, P]],
  ],
  // Il collegamento «manca un passo» (sessione 4b): si apre a tutti e non legge niente; cosa fa con il codice lo prova
  // tests/manca-un-passo.test.ts.
  "/passo": [["/passo", [P, P, P, P, P, P, P, P, P, P, P, P, P]]],
  // Una casa da vicino (sessione 4c): chi la possiede, chi ci abita oggi e chi rappresenta oggi la società che la possiede.
  // Chi ci abitava (Marco, ed Elena per Studio Verdi) la ritrova solo in «/casa», senza poterci entrare.
  "/casa/:casa": [
    [`/casa/${ID_TIGLI}`, [E, P, P, P, P, NT, NT, E, E, NT, NT, NT, NT]],
    [`/casa/${ID_SAN_VITALE}`, [E, NT, NT, NT, NT, NT, P, E, E, NT, NT, NT, NT]],
    [`/casa/${ID_CHE_NON_ESISTE}`, [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
    ["/casa/1%20or%201=1", [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
    [`/casa/${ID_DA_ATTIVARE}`, [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
    // Il codice di una locazione non apre niente, nemmeno a chi ci abita.
    [`/casa/${ID_LOCAZIONE_IN_CORSO}`, [E, NT, NT, NT, NT, NT, NT, E, E, NT, NT, NT, NT]],
    // La casa della Glicini: Andrea la vede per la società; Giulia, che non la rappresenta più, e Teresa no.
    [`/casa/${ID_GLICINI_8}`, [E, NT, NT, NT, NT, NT, NT, E, E, P, NT, NT, NT]],
    // Via dei Glicini 10, di Andrea per conto suo.
    [`/casa/${ID_GLICINI_10}`, [E, NT, NT, NT, NT, NT, NT, E, E, P, NT, NT, NT]],
    // Chiedere di vederla in un altro modo non apre niente a chi non la vede.
    [`/casa/${ID_TIGLI}?come=proprietario`, [E, P, P, P, P, NT, NT, E, E, NT, NT, NT, NT]],
    // «Ricevuto» e «È arrivato di meno» sul suo conto, senza JavaScript (sessione 7e): la stessa pagina, con la stessa risposta.
    ...IL_RICEVUTO_A_MANO.map((q): [string, Esito[]] => [`/casa/${ID_TIGLI}${q}`, [E, P, P, P, P, NT, NT, E, E, NT, NT, NT, NT]]),
  ],
  // Mandare la contabile (sessione 7h): solo chi abita la casa oggi, e il file si manda con un invio, che è più sotto. Chi la possiede, chi ci
  // abitava prima e chi lavora in agenzia trovano la risposta di una casa che non c'è.
  "/casa/:casa/contabile": [
    [`/casa/${ID_TIGLI}/contabile?modulo=${ID_MODULO}`, PER_CHI_ABITA],
    [`/casa/${ID_TIGLI}/contabile`, PER_CHI_ABITA.map((esito) => (esito === P ? A : esito))],
    [`/casa/${ID_TIGLI}/contabile?modulo=${ID_MODULO}&sostituisce=${CONTABILE_DI_LUCA}`, PER_CHI_ABITA],
    [`/casa/${ID_TIGLI}/contabile?modulo=${CONTABILE_DI_LUCA}`, PER_CHI_ABITA],
    [`/casa/${ID_TIGLI}/contabile?modulo=1%20or%201=1&sostituisce=%00`, PER_CHI_ABITA],
    ...[ID_SAN_VITALE, ID_GLICINI_8, ID_DA_ATTIVARE, ID_LOCAZIONE_IN_CORSO, ID_CHE_NON_ESISTE, "1%20or%201=1"].map((casa): [string, Esito[]] => [`/casa/${casa}/contabile?modulo=${ID_MODULO}`, NESSUN_CLIENTE]),
  ],
  "/casa/:casa/contabile/file": [[`/casa/${ID_TIGLI}/contabile/file?modulo=${ID_MODULO}&a=${MARTA}&mesi=2026-12-01`, NESSUN_CLIENTE]],
  // Una foto del foglio si manda con un invio, che è più sotto (sessione 7j): aperta come una pagina non c'è per nessuno.
  "/casa/:casa/contabile/foto": [[`/casa/${ID_TIGLI}/contabile/foto`, NESSUN_CLIENTE]],
  "/contabili/:contabile/contabile.pdf": DI_CHI_ABITA.map(([id, esiti]) => [`/contabili/${id}/contabile.pdf`, esiti]),
  "/lavoro/contabili/:contabile/contabile.pdf": DI_CHI_ABITA.map(([id, esiti]) => [
    `/lavoro/contabili/${id}/contabile.pdf`,
    [EL, EL, EL, EL, EL, EL, EL, esiti.includes(P) ? P : NT, NT, EL, EL, EL, EL],
  ]),
  // «Cosa vedi» dei clienti non c'è più (sessione 4c, scelta F): porta alla casa, che decide che cosa mostrare.
  "/cosa-vedi/:casa?": [
    ["/cosa-vedi", [E, A, A, A, A, A, A, E, E, A, A, A, A]],
    [`/cosa-vedi/${ID_TIGLI}`, [E, A, A, A, A, A, A, E, E, A, A, A, A]],
  ],
  "/lavoro": [["/lavoro", [EL, EL, EL, EL, EL, EL, EL, P, P, EL, EL, EL, EL]]],
  "/lavoro/entra": [["/lavoro/entra", [P, P, P, P, P, P, P, A, A, P, P, P, P]]],
  "/lavoro/passkey": [["/lavoro/passkey", [EL, EL, EL, EL, EL, EL, EL, P, P, EL, EL, EL, EL]]],
  "/lavoro/cosa-vedi": [["/lavoro/cosa-vedi", [EL, EL, EL, EL, EL, EL, EL, P, P, EL, EL, EL, EL]]],
  // Le pagine dello spazio di lavoro del pezzo 2: nessun cliente ne apre una (sessione 2a).
  "/lavoro/coda": [["/lavoro/coda", [EL, EL, EL, EL, EL, EL, EL, P, P, EL, EL, EL, EL]]],
  "/lavoro/case": [["/lavoro/case", [EL, EL, EL, EL, EL, EL, EL, P, P, EL, EL, EL, EL]]],
  "/lavoro/case/:casa": [
    [`/lavoro/case/${ID_TIGLI}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // Una casa attiva con dati da completare (sessione 4d).
    [`/lavoro/case/${ID_TIGLI}?foglio=locazione`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // «Correggi il canone» a casa attiva (sessione 5a), anche tornando dal foglio di chi è arrivato secondo.
    [`/lavoro/case/${ID_TIGLI}?foglio=canone`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_TIGLI}?foglio=canone&cambiata=1`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // «Aggiungi un mese da prima di Connetto» (sessione 5e; la riga dalla 5f).
    [`/lavoro/case/${ID_TIGLI}?foglio=mese`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // «Aggiungi la regola del compenso» a una casa attiva firmata senza (sessione 6a).
    // «Cambia» come si consegna il canone (sessione 6e; le righe dalla 6f).
    [`/lavoro/case/${ID_TIGLI}?foglio=preferenza`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_GLICINI_8}?foglio=compenso`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_GLICINI_8}?foglio=compenso&cambiata=1`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_SAN_VITALE}?foglio=locazione`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_DA_ATTIVARE}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_DA_ATTIVARE}?foglio=locazione`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_CHE_NON_ESISTE}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    ["/lavoro/case/1%20or%201=1", [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // «Registra la consegna» e la consegna registrata (sessione 6b): solo l'operatore della sua agenzia. Il numero di una
  // consegna vale solo con la sua casa; una casa senza incarico non ha a chi consegnare.
  "/lavoro/case/:casa/consegna": [
    [`/lavoro/case/${ID_TIGLI}/consegna?modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_TIGLI}/consegna?modulo=${ID_CONSEGNA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_TIGLI}/consegna?modulo=${ID_BONIFICO}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_GLICINI_8}/consegna?modulo=${ID_CONSEGNA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_TIGLI}/consegna`, [EL, EL, EL, EL, EL, EL, EL, A, A, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_TIGLI}/consegna?modulo=1%20or%201=1`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_CHE_NON_ESISTE}/consegna?modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/case/1%20or%201=1/consegna?modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // «Soldi arrivati a Marta Ferri» (sessione 7f): li scrive solo l'operatore della sua agenzia. Nemmeno Marta apre questa pagina: conferma
  // dalla sua. Di chi non ha mai ricevuto il canone di quella casa, o di un altro affitto, non c'è.
  "/lavoro/case/:casa/arrivo": [
    [L_ARRIVO(A_GIORGIO), [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [L_ARRIVO({ ...A_GIORGIO, modulo: "" }), [EL, EL, EL, EL, EL, EL, EL, A, A, EL, EL, EL, EL]],
    [L_ARRIVO({ ...A_GIORGIO, a: MARTA }), [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    // In queste due si paga in agenzia; più sotto, dove si paga a chi le possiede, si aprono e non ci si legge nessun IBAN.
    [L_ARRIVO({}), [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [L_ARRIVO({ casa: ID_GLICINI_8, locazione: ID_LOCAZIONE_GLICINI, a: ID_GLICINI }), [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [L_ARRIVO({ casa: ID_GLICINI_8 }), [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [L_ARRIVO({ locazione: ID_LOCAZIONE_GLICINI }), [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    ...[{ casa: ID_CHE_NON_ESISTE }, { locazione: ID_CHE_NON_ESISTE }, { a: ID_CHE_NON_ESISTE }, { casa: "1%20or%201=1" }, { locazione: "1%20or%201=1" }, { a: "1%20or%201=1" }, { modulo: "1%20or%201=1" }, { a: "" }].map(
      (di): [string, Esito[]] => [L_ARRIVO({ ...A_GIORGIO, ...di }), [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    ),
  ],
  // Il foglio della consegna prima di registrare (sessione 6c) si chiede con un invio, che è più sotto: aperto come una pagina
  // non c'è per nessuno.
  "/lavoro/case/:casa/consegna/anteprima": [
    [`/lavoro/case/${ID_TIGLI}/consegna/anteprima`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // La contabile si carica con un invio, che è più sotto (sessione 6e): aperto come una pagina non c'è per nessuno.
  "/lavoro/case/:casa/consegna/contabile": [
    [`/lavoro/case/${ID_TIGLI}/consegna/contabile`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  "/lavoro/case/:casa/consegna/contabile/foto": [
    [`/lavoro/case/${ID_TIGLI}/consegna/contabile/foto`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // Il foglio dell'incarico da stampare (sessione 3a): solo l'operatore della sua agenzia; senza i dati, la pagina dice
  // che non si stampa ancora.
  "/lavoro/case/:casa/incarico": [
    [`/lavoro/case/${ID_TIGLI}/incarico`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_DA_ATTIVARE}/incarico?da=${MARTA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // Il foglio aggiornato con la regola del compenso, da far firmare (sessione 6a): anche con una regola che non si legge.
    [`/lavoro/case/${ID_GLICINI_8}/incarico?come=fisso&valore=50&iva=compresa`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_GLICINI_8}/incarico?come=%00&valore=1%20or%201=1&iva=x`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/case/${ID_CHE_NON_ESISTE}/incarico`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    ["/lavoro/case/1%20or%201=1/incarico", [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  "/lavoro/cerca": [
    ["/lavoro/cerca", [EL, EL, EL, EL, EL, EL, EL, P, P, EL, EL, EL, EL]],
  ],
  "/lavoro/persone": [["/lavoro/persone", [EL, EL, EL, EL, EL, EL, EL, P, P, EL, EL, EL, EL]]],
  "/lavoro/persone/:persona": [
    [`/lavoro/persone/${MARTA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_SENZA_ACCOUNT}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_CHE_NON_ESISTE}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    // Giulia, con «rappresentava Glicini Immobiliare S.r.l. fino al 10/12/2026»: nemmeno lei apre la sua pagina di lavoro.
    [`/lavoro/persone/${ID_GIULIA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // Sessione 3c: Luca, con la carta dell'inquilino per la casa da attivare; «Crea l'account» per chi non ce l'ha (senza
    // adesione il foglio non si apre, la pagina sì).
    [`/lavoro/persone/${LUCA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_SENZA_ACCOUNT}?foglio=account`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}?foglio=preferenza&casa=${ID_TIGLI}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // Il conto su cui riceve i soldi (sessione 7d), anche tornando dal foglio di chi è arrivato secondo e dopo averlo scritto.
    [`/lavoro/persone/${MARTA}?foglio=conto`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}?foglio=conto&cambiato=1`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}?fatto=conto-cambiato`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_ANDREA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${DAVIDE}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}?foglio=account`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
  ],
  // Il foglio dell'adesione da stampare (sessione 3b): solo l'operatore della sua agenzia. Per chi non possiede una casa
  // oggi, o non rappresenta oggi la società, la pagina dice che non si stampa.
  "/lavoro/persone/:persona/adesione": [
    [`/lavoro/persone/${MARTA}/adesione`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_ANDREA}/adesione?per=${ID_SOCIETA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_GIULIA}/adesione?per=${ID_SOCIETA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_SENZA_ACCOUNT}/adesione`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_CHE_NON_ESISTE}/adesione`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    ["/lavoro/persone/1%20or%201=1/adesione", [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}/adesione?per=1%20or%201=1`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}/adesione?per=${ID_SOCIETA_LONTANA}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    // Sessione 3c: l'adesione gratuita da inquilino; per chi non è in affitto la pagina dice che non si stampa.
    [`/lavoro/persone/${LUCA}/adesione?ruolo=inquilino`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}/adesione?ruolo=inquilino`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_CHE_NON_ESISTE}/adesione?ruolo=inquilino`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // «Dove si paga» da stampare (sessione 3c): solo l'operatore della sua agenzia, per chi è in affitto nella casa. Senza
  // l'incarico firmato da tutti, o per chi non è in affitto lì, la pagina dice che non si stampa.
  "/lavoro/persone/:persona/dove-si-paga": [
    [`/lavoro/persone/${LUCA}/dove-si-paga?casa=${ID_TIGLI}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${DAVIDE}/dove-si-paga?casa=${ID_GLICINI_8}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/dove-si-paga?casa=${ID_DA_ATTIVARE}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}/dove-si-paga?casa=${ID_TIGLI}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/dove-si-paga?casa=${ID_CHE_NON_ESISTE}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/dove-si-paga?casa=1%20or%201=1`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/dove-si-paga`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_CHE_NON_ESISTE}/dove-si-paga?casa=${ID_TIGLI}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // «Registra l'incasso» (sessione 5b): solo l'operatore della sua agenzia, per chi è in affitto in quella casa. Senza il
  // numero del modulo la pagina ne prepara uno e rimanda a sé stessa.
  "/lavoro/persone/:persona/incasso": [
    [`/lavoro/persone/${LUCA}/incasso?casa=${ID_TIGLI}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // La pagina della ricevuta, cioè dell'incasso già registrato con quel modulo (sessione 5c).
    [`/lavoro/persone/${LUCA}/incasso?casa=${ID_TIGLI}&modulo=${RICEVUTA_DI_LUCA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${persona("ex inquilino").id}/incasso?casa=${ID_TIGLI}&modulo=${RICEVUTA_DI_MARCO}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/incasso?casa=${ID_TIGLI}&modulo=${RICEVUTA_DI_CARTA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // Il modulo di Marco non è di Giorgio, che ha un'altra casa.
    [`/lavoro/persone/${persona("proprietario di un'altra casa").id}/incasso?casa=${ID_TIGLI}&modulo=${RICEVUTA_DI_MARCO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/incasso?casa=${ID_DA_ATTIVARE}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/incasso?casa=${ID_TIGLI}`, [EL, EL, EL, EL, EL, EL, EL, A, A, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}/incasso?casa=${ID_TIGLI}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/incasso?casa=${ID_CHE_NON_ESISTE}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/incasso?casa=${ID_TIGLI}&modulo=1%20or%201=1`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_CHE_NON_ESISTE}/incasso?casa=${ID_TIGLI}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  "/lavoro/societa/:societa": [
    [`/lavoro/societa/${ID_SOCIETA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/societa/${ID_SOCIETA}?foglio=modifica`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // «Cambia rappresentante» e «Non la rappresenta più»: solo l'operatore; il rappresentante di oggi nemmeno.
    [`/lavoro/societa/${ID_SOCIETA}?foglio=rappresentante`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/societa/${ID_SOCIETA}?foglio=fine-rappresentanza`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // Il conto della società (sessione 7d): in queste pagine lo scrive l'operatore, con davanti chi la rappresenta oggi.
    [`/lavoro/societa/${ID_SOCIETA}?foglio=conto`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/societa/${ID_SOCIETA}?fatto=conto-cambiato`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/societa/${ID_STUDIO_VERDI}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/societa/${ID_SOCIETA_LONTANA}`, [EL, EL, EL, EL, EL, EL, EL, NT, P, EL, EL, EL, EL]],
    [`/lavoro/societa/${ID_CHE_NON_ESISTE}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // La ricevuta e i suoi file (sessione 5c): solo l'operatore della sua agenzia. Nessun cliente, né chi paga né chi possiede
  // la casa: la loro strada è «/ricevute/…» (sessione 5d). L'operatrice di un'altra agenzia trova la stessa risposta di una che non c'è.
  "/lavoro/ricevute/:ricevuta/:file": [
    ...[RICEVUTA_DI_LUCA, RICEVUTA_DI_MARCO, RICEVUTA_DELLA_CONSEGNA].flatMap((ricevuta) =>
      ["foglio.pdf", "ricevuta.pdf", "anteprima.png"].map((file): [string, Esito[]] => [
        `/lavoro/ricevute/${ricevuta}/${file}`,
        [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL],
      ]),
    ),
    // Con un bonifico c'è anche la contabile (sessione 6e). Prima del «Ricevuto» non c'è una versione di prima.
    ...["foglio.pdf", "ricevuta.pdf", "anteprima.png", "contabile.pdf"].map((file): [string, Esito[]] => [
      `/lavoro/ricevute/${RICEVUTA_DEL_BONIFICO}/${file}`,
      [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL],
    ]),
    ...[`${RICEVUTA_DEL_BONIFICO}/ricevuta-inviata.pdf`, `${RICEVUTA_DELLA_CONSEGNA}/contabile.pdf`, `${RICEVUTA_DI_LUCA}/contabile.pdf`, `${ID_CONTABILE}/contabile.pdf`, "1%20or%201=1/contabile.pdf"].map(
      (file): [string, Esito[]] => [`/lavoro/ricevute/${file}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    ),
    // Di una ricevuta di carta c'è la copia, non un foglio da firmare (sessione 5e).
    [`/lavoro/ricevute/${RICEVUTA_DI_CARTA}/foglio.pdf`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/ricevute/${RICEVUTA_DI_CARTA}/ricevuta.pdf`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/ricevute/${RICEVUTA_DI_CARTA}/anteprima.png`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/ricevute/${RICEVUTA_DI_LUCA}/altro.pdf`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/ricevute/${RICEVUTA_DI_LUCA}/constructor`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/ricevute/${ID_CHE_NON_ESISTE}/foglio.pdf`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    ["/lavoro/ricevute/1%20or%201=1/foglio.pdf", [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  // Il foglio prima di registrare (sessione 5c): dei mesi e dell'importo dell'indirizzo, ricontrollati.
  // «Registra il bonifico» (sessione 7b): come l'incasso, e anche per chi ci abitava prima. Davide paga sul conto di ƎE.
  "/lavoro/persone/:persona/bonifico": [
    [`/lavoro/persone/${LUCA}/bonifico?casa=${ID_TIGLI}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${DAVIDE}/bonifico?casa=${ID_GLICINI_8}&modulo=${ID_MODULO}&da=casa`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${persona("ex inquilino").id}/bonifico?casa=${ID_TIGLI}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    // Il numero di un pagamento già registrato apre la sua conferma, solo dalla persona che ha pagato.
    [`/lavoro/persone/${LUCA}/bonifico?casa=${ID_TIGLI}&modulo=${RICEVUTA_DI_LUCA}`, [EL, EL, EL, EL, EL, EL, EL, P, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/bonifico?casa=${ID_TIGLI}`, [EL, EL, EL, EL, EL, EL, EL, A, A, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/bonifico?casa=${ID_TIGLI}&locazione=${ID_CHE_NON_ESISTE}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/bonifico?casa=${ID_TIGLI}&locazione=1%20or%201=1&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${MARTA}/bonifico?casa=${ID_TIGLI}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/bonifico?casa=${ID_CHE_NON_ESISTE}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${LUCA}/bonifico?casa=${ID_TIGLI}&modulo=1%20or%201=1`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
    [`/lavoro/persone/${ID_CHE_NON_ESISTE}/bonifico?casa=${ID_TIGLI}&modulo=${ID_MODULO}`, [EL, EL, EL, EL, EL, EL, EL, NT, NT, EL, EL, EL, EL]],
  ],
  "/lavoro/persone/:persona/incasso/anteprima": [
    [`/lavoro/persone/${LUCA}/incasso/anteprima?casa=${ID_TIGLI}&mesi=2026-12-01%2F127500&importo=1.275,00`, [NE, NE, NE, NE, NE, NE, NE, P, NT, NE, NE, NE, NE]],
    [`/lavoro/persone/${LUCA}/incasso/anteprima?casa=${ID_TIGLI}&mesi=2026-12-01%2F127500&importo=1.275,00&di-carta=si&giorno=2026-12-14&numero=12&blocchetto=`, [NE, NE, NE, NE, NE, NE, NE, P, NT, NE, NE, NE, NE]],
    // Un giorno dopo oggi, o senza il numero: così non si registra.
    [`/lavoro/persone/${LUCA}/incasso/anteprima?casa=${ID_TIGLI}&mesi=2026-12-01%2F127500&importo=1.275,00&di-carta=si&giorno=2026-12-16&numero=12`, [NE, NE, NE, NE, NE, NE, NE, NT, NT, NE, NE, NE, NE]],
    [`/lavoro/persone/${LUCA}/incasso/anteprima?casa=${ID_TIGLI}&mesi=2026-12-01%2F127500&importo=1.275,00&di-carta=si&giorno=2026-12-14&numero=`, [NE, NE, NE, NE, NE, NE, NE, NT, NT, NE, NE, NE, NE]],
    [`/lavoro/persone/${LUCA}/incasso/anteprima?casa=${ID_TIGLI}&mesi=2026-12-01%2F127500&importo=1`, [NE, NE, NE, NE, NE, NE, NE, NT, NT, NE, NE, NE, NE]],
    [`/lavoro/persone/${LUCA}/incasso/anteprima?casa=${ID_TIGLI}`, [NE, NE, NE, NE, NE, NE, NE, NT, NT, NE, NE, NE, NE]],
    [`/lavoro/persone/${MARTA}/incasso/anteprima?casa=${ID_TIGLI}&mesi=2026-12-01%2F127500&importo=1.275,00`, [NE, NE, NE, NE, NE, NE, NE, NT, NT, NE, NE, NE, NE]],
    [`/lavoro/persone/1%20or%201=1/incasso/anteprima?casa=${ID_TIGLI}`, [NE, NE, NE, NE, NE, NE, NE, NT, NT, NE, NE, NE, NE]],
  ],
  // Un indirizzo dello spazio di lavoro che non c'è: per tutti «non trovata» (sessione 2c). Quale delle due pagine si
  // vede, dei clienti o dello spazio di lavoro, lo prova «un indirizzo /lavoro/… che non c'è» qui sotto.
  "/lavoro/*": [
    ["/lavoro/non-esiste", [NT, NT, NT, NT, NT, NT, NT, NT, NT, NT, NT, NT, NT]],
    [`/lavoro/case/${ID_TIGLI}/altro`, [NT, NT, NT, NT, NT, NT, NT, NT, NT, NT, NT, NT, NT]],
  ],
  // Sì o no a chiunque, senza chiedere chi è (sessione 4a): cosa dice lo prova «la pagina «salute»» qui sotto.
  "/salute": [["/salute", [P, P, P, P, P, P, P, P, P, P, P, P, P]]],
  "/prova/codici": [["/prova/codici", [P, P, P, P, P, P, P, P, P, P, P, P, P]]],
};

// Un foglio bianco: il PDF più piccolo che si apre.
const PDF_PICCOLO = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n",
);

type Modulo = {
  loader?: (argomenti: { request: Request; params: Record<string, string>; context: unknown }) => unknown;
  action?: (argomenti: { request: Request; params: Record<string, string>; context: unknown }) => unknown;
  headers?: unknown;
};

let prova: Awaited<ReturnType<typeof databaseVuoto>>;
let accesso: Accesso;
let pagine: Pagina[];
const moduli = new Map<string, Modulo>();
const cookie = new Map<Chi, string>();

const richiesta = (dove: string, chi: Chi, modulo?: Record<string, string>) =>
  new Request(`${ORIGINE}${dove}`, {
    method: modulo ? "POST" : "GET",
    headers: { cookie: cookie.get(chi) ?? "", origin: ORIGINE, "user-agent": "Prova" },
    body: modulo ? new URLSearchParams(modulo) : undefined,
  });

// I parametri dell'indirizzo, come li dà React Router: «/cosa-vedi/:casa» con «/cosa-vedi/123» dà { casa: "123" }.
function parametri(percorso: string, indirizzo: string) {
  const sagoma = percorso.split("/");
  const parti = new URL(indirizzo, ORIGINE).pathname.split("/");
  return Object.fromEntries(
    sagoma.flatMap((pezzo, n) => (pezzo.startsWith(":") ? [[pezzo.slice(1), decodeURIComponent(parti[n] ?? "")]] : [])),
  );
}

async function esitoDi(chiama: () => unknown): Promise<{ esito: Esito; dati: unknown }> {
  try {
    return { esito: "pagina", dati: await chiama() };
  } catch (lanciato) {
    if (!(lanciato instanceof Response)) throw lanciato;
    if (lanciato.status === 404) return { esito: "non trovata", dati: null };
    if (lanciato.status === 401) return { esito: "non entrato", dati: null };
    const verso = lanciato.headers.get("location") ?? "";
    if (lanciato.status >= 300 && lanciato.status < 400) {
      if (verso.startsWith("/lavoro/entra")) return { esito: "entra al lavoro", dati: verso };
      if (verso.startsWith("/entra")) return { esito: "entra", dati: verso };
      return { esito: "altrove", dati: verso };
    }
    throw new Error(`risposta ${String(lanciato.status)} non attesa`, { cause: lanciato });
  }
}

async function cookieDelCliente(email: string) {
  const domanda = new Request(`${ORIGINE}/entra`, { method: "POST", headers: { origin: ORIGINE, "user-agent": "Prova" } });
  expect((await chiediCodice(accesso, domanda, email)).esito).toBe("inviato");
  const codice = /\b(\d{6})\b/.exec(messaggiFinti().findLast((m) => m.a === email && m.tipo === "codice")?.testo ?? "")?.[1];
  const esito = await entra(accesso, domanda, email, codice ?? "");
  if (esito.esito !== "entrato") throw new Error(`${email}: ${esito.esito}`);
  return esito.intestazioni.getSetCookie().map((c) => c.split(";")[0] ?? "").filter((c) => !c.endsWith("=")).join("; ");
}

async function cookieDiLavoro(email: string) {
  const invito = await creaInvito(prova.db, email);
  if (invito.esito !== "creato") throw new Error(`invito: ${invito.esito}`);
  const barattolo = new Map<string, string>();
  const ricevi = (intestazioni: Headers) => {
    for (const riga of intestazioni.getSetCookie()) {
      const [nome = "", ...valore] = (riga.split(";")[0] ?? "").split("=");
      barattolo.set(nome, valore.join("="));
    }
  };
  const domanda = () =>
    new Request(`${ORIGINE}/lavoro/entra`, {
      method: "POST",
      headers: { origin: ORIGINE, cookie: [...barattolo].map(([n, v]) => `${n}=${v}`).join("; ") },
    });
  const aperto = await apriInvito(accesso, domanda(), invito.codice);
  if (aperto.esito !== "valido") throw new Error(`invito: ${aperto.esito}`);
  ricevi(aperto.intestazioni);
  const creata = await creaPasskeyConInvito(accesso, domanda(), creaAutenticatore().crea(aperto.opzioni, ORIGINE));
  if (creata.esito !== "creata") throw new Error(`passkey: ${creata.esito}`);
  ricevi(creata.intestazioni);
  return [...barattolo].filter(([nome]) => nome.includes("session_token")).map(([n, v]) => `${n}=${v}`).join("; ");
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T09:00:00Z"));
  prova = await databaseVuoto();
  await applicaMigrazioni(prova.db);
  await caricaViaDeiTigli(prova.db);
  await caricaLeSocieta(prova.db);
  await prova.pool.query("insert into agenzia (id, nome) values ($1, 'Altra agenzia')", [ID_ALTRA_AGENZIA]);
  await prova.pool.query("insert into account_di_lavoro (id, agenzia_id, nome, cognome) values ($1, $2, 'Paola', 'Neri')", [
    ID_PAOLA,
    ID_ALTRA_AGENZIA,
  ]);
  await prova.pool.query(
    "insert into account (tipo, account_di_lavoro_id, email, email_verificata) values ('lavoro', $1, 'paola.neri@altra-esempio.it', true)",
    [ID_PAOLA],
  );
  // Le pagine usano il collegamento unico del server (src/servizi.server.ts): qui, verso il database di questa prova.
  await prova.pool.query("insert into persona (id, agenzia_id, nome, cognome) select $1, agenzia_id, 'Chiara', 'Monti' from casa where id = $2", [
    ID_SENZA_ACCOUNT,
    ID_TIGLI,
  ]);
  await prova.pool.query(
    `insert into casa (id, agenzia_id, via, civico, comune) values ($1, $2, 'Via del Pratello', '12', 'Bologna');
     insert into proprieta (casa_id, persona_id, agenzia_id, dal) values ($1, $3, $2, '2026-12-01'), ($1, $4, $2, '2026-12-01');
     insert into locazione (id, casa_id, agenzia_id, dal) values ($5, $1, $2, '2026-12-01');
     insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($5, $6, $2, '2026-12-01');`.replace(/\$(\d)/g, (_, n: string) =>
      ["", ID_DA_ATTIVARE, ID_AGENZIA, MARTA, persona("proprietario di un'altra casa").id, ID_LOCAZIONE_DA_ATTIVARE, persona("inquilino").id]
        .map((id) => `'${id}'`)[Number(n)] ?? ""),
  );
  await prova.pool.query(
    `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
       values ($3, $4, 'Lontana S.p.A.', '07431105019', 'Via Lontana', '1', 'Modena');
     insert into proprieta (casa_id, societa_id, agenzia_id, dal, regime_fiscale) values ($5, $1, $2, '2026-12-01', 'societa');`.replace(
      /\$(\d)/g,
      (_, n: string) => ["", ID_SOCIETA, ID_AGENZIA, ID_SOCIETA_LONTANA, ID_ALTRA_AGENZIA, ID_DA_ATTIVARE].map((id) => `'${id}'`)[Number(n)] ?? "",
    ),
  );
  await prova.pool.query(`insert into incarico (id, casa_id, agenzia_id, versione, parziali, numero_visibile, dove_paga, indicata_persona_id, salvato_il, salvato_da_lavoro_id)
       values ('${ID_LOCAZIONE_SAN_VITALE}', '${ID_SAN_VITALE}', '${ID_AGENZIA}', 1, false, false, 'bonifico-proprietario', '${A_GIORGIO.a}', '2020-06-15T09:00:00Z', '${persona("operatore").id}');
     insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
       values ('${ID_LOCAZIONE_SAN_VITALE}', '${ID_AGENZIA}', '${A_GIORGIO.a}', '${A_GIORGIO.a}', '2020-06-15', 'banco', '${persona("operatore").id}');
     insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ('${ID_LOCAZIONE_SAN_VITALE}', '${ID_SAN_VITALE}', '${ID_AGENZIA}', '2026-11-01', 70000, 0, 5)`);
  // Le ricevute nascono a mano, senza le regole del database: qui conta chi le apre. Il PDF è vero, e piccolo. I mesi sono
  // quelli già aperti dal lavoro notturno; quelli delle locazioni finite, senza canone in Connetto, nascono qui.
  const luca = persona("inquilino").id;
  for (const [n, [id, chi, locazione, mesi]] of (
    [
      [RICEVUTA_DI_LUCA, luca, ID_LOCAZIONE_IN_CORSO, ["2025-06-01"]],
      [RICEVUTA_DI_MARCO, persona("ex inquilino").id, ID_LOCAZIONE_FINITA, ["2023-12-01"]],
      [RICEVUTA_CON_ANNA, luca, ID_LOCAZIONE_IN_CORSO, ["2025-10-01"]],
      [RICEVUTA_A_CAVALLO, luca, ID_LOCAZIONE_IN_CORSO, ["2025-08-01", "2025-09-01"]],
      [RICEVUTA_DI_STUDIO_VERDI, null, ID_LOCAZIONE_GLICINI_FINITA, ["2025-12-01"]],
      [RICEVUTA_DI_CARTA, luca, ID_LOCAZIONE_IN_CORSO, ["2025-07-01"]],
    ] as [string, string | null, string, string[]][]
  ).entries()) {
    const chiPaga = chi ? `'${chi}', null` : `null, '${ID_STUDIO_VERDI}'`;
    const diCarta = id === RICEVUTA_DI_CARTA;
    const queiMesi = `array[${mesi.map((m) => `'${m}'`).join()}]::date[]`;
    await prova.pool.query(`begin; set local session_replication_role = replica;
      insert into canone_del_mese (locazione_id, mese, scadenza) select '${locazione}', m, m + 4 from unnest(${queiMesi}) m on conflict (locazione_id, mese) do nothing;
      insert into riga_del_canone (canone_del_mese_id, voce, importo) select k.id, 'canone', 90000 from canone_del_mese k
        where k.locazione_id = '${locazione}' and k.mese = any(${queiMesi}) and not exists (select from riga_del_canone r where r.canone_del_mese_id = k.id);
      insert into incasso (id, locazione_id, agenzia_id, persona_id, societa_id, giorno, importo, mezzo, fonte, da_lavoro_id)
        values ('${id}', '${locazione}', '${ID_AGENZIA}', ${chiPaga}, '${mesi[0] ?? ""}', ${String(90_000 * mesi.length)}, 'contanti', '${diCarta ? "piano-carta" : "banco"}', '${persona("operatore").id}');
      insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select '${id}', k.id, 90000 from canone_del_mese k
        where k.locazione_id = '${locazione}' and k.mese = any(${queiMesi});
      insert into ricevuta (id, incasso_id, agenzia_id, anno, ${diCarta ? "carta" : "numero"}) values ('${id}', '${id}', '${ID_AGENZIA}', 2020, ${String(n + 1)});
      insert into file_della_ricevuta (ricevuta_id, tipo, contenuto)
        select '${id}', tipo, decode('${PDF_PICCOLO.toString("hex")}', 'hex') from (values ${diCarta ? "" : "('foglio'), "}('pdf')) t(tipo);
      commit`);
  }
  await prova.pool.query(`begin; set local session_replication_role = replica;
    insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, da_lavoro_id)
      select '${ID_CONSEGNA}', casa_id, agenzia_id, id, '${MARTA}', '2025-06-10', 90000, 'contanti', '${persona("operatore").id}' from incarico where casa_id = '${ID_TIGLI}' order by versione desc limit 1;
    insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso)
      select '${ID_CONSEGNA}', canone_del_mese_id, importo, 0, 0 from parte_dell_incasso where incasso_id = '${RICEVUTA_DI_LUCA}';
    update incasso set consegna_id = '${ID_CONSEGNA}' where id = '${RICEVUTA_DI_LUCA}';
    insert into ricevuta (id, consegna_id, agenzia_id, anno, numero) values ('${RICEVUTA_DELLA_CONSEGNA}', '${ID_CONSEGNA}', '${ID_AGENZIA}', 2020, 1);
    insert into file_della_ricevuta (ricevuta_id, tipo, contenuto)
      select '${RICEVUTA_DELLA_CONSEGNA}', tipo, decode('${PDF_PICCOLO.toString("hex")}', 'hex') from (values ('foglio'), ('pdf')) t(tipo); commit`);
  // Il giorno in cui è scritto è quello della storia, non quello vero del database: a 20 giorni di distanza «sono altri soldi?» non uscirebbe più.
  await prova.pool.query(`begin; set local session_replication_role = replica;
    insert into consegna (id, casa_id, agenzia_id, incarico_id, persona_id, giorno, importo, mezzo, da_lavoro_id, registrata_il)
      select '${ID_BONIFICO}', casa_id, agenzia_id, incarico_id, persona_id, '2025-10-10', 90000, 'bonifico', da_lavoro_id, '2026-12-15T09:00:00Z' from consegna where id = '${ID_CONSEGNA}';
    insert into parte_della_consegna (consegna_id, canone_del_mese_id, incassato, calcolato, compenso)
      select '${ID_BONIFICO}', canone_del_mese_id, importo, 0, 0 from parte_dell_incasso where incasso_id = '${RICEVUTA_CON_ANNA}';
    update incasso set consegna_id = '${ID_BONIFICO}' where id = '${RICEVUTA_CON_ANNA}';
    insert into contabile_della_consegna (id, casa_id, agenzia_id, da_lavoro_id, contenuto, consegna_id)
      values ('${ID_CONTABILE}', '${ID_TIGLI}', '${ID_AGENZIA}', '${persona("operatore").id}', decode('${PDF_PICCOLO.toString("hex")}', 'hex'), '${ID_BONIFICO}');
    insert into ricevuta (id, consegna_id, agenzia_id, anno, numero, dati) values ('${RICEVUTA_DEL_BONIFICO}', '${ID_BONIFICO}', '${ID_AGENZIA}', 2020, 2, '{}');
    insert into file_della_ricevuta (ricevuta_id, tipo, contenuto)
      select '${RICEVUTA_DEL_BONIFICO}', tipo, decode('${PDF_PICCOLO.toString("hex")}', 'hex') from (values ('foglio'), ('pdf')) t(tipo); commit`);
  const laContabile = (id: string, locazione: string, mese: string, di: string, a: string, sostituisce = "null") =>
    `insert into contabile_di_chi_abita (id, locazione_id, agenzia_id, persona_id, societa_id, caricata_da, rappresentante_id, a_persona_id, a_societa_id, sostituisce_id, contenuto, inviata_il)
       values ('${id}', '${locazione}', '${ID_AGENZIA}', ${di}, ${a}, ${sostituisce}, convert_to('%PDF-1.4 ${SEGNO_DELLA_CONTABILE}', 'UTF8'), '${mese}'::date + interval '9 hours');
     insert into mese_della_contabile (contabile_id, mese) values ('${id}', '${mese}');`;
  const diUno = (id: string) => `'${id}', null, '${id}', null`;
  const perStudioVerdi = (campo: string) => `(select ${campo} from rappresentante where societa_id = '${ID_STUDIO_VERDI}' and persona_id = '${PERSONE_DELLE_SOCIETA.find((p) => p.tipo === "rappresentante della società ex inquilina")?.id ?? ""}' limit 1)`;
  await prova.pool.query(`begin; set local session_replication_role = replica;
    ${laContabile(CONTABILE_DI_PRIMA, ID_LOCAZIONE_IN_CORSO, "2026-12-01", diUno(LUCA), `'${MARTA}', null`)}
    ${laContabile(CONTABILE_DI_LUCA, ID_LOCAZIONE_IN_CORSO, "2026-12-01", diUno(LUCA), `'${MARTA}', null`, `'${CONTABILE_DI_PRIMA}'`)}
    ${laContabile(CONTABILE_DI_MARCO, ID_LOCAZIONE_FINITA, "2023-12-01", diUno(persona("ex inquilino").id), `'${MARTA}', null`)}
    ${laContabile(CONTABILE_DI_DAVIDE, ID_LOCAZIONE_GLICINI, "2026-12-01", diUno(DAVIDE), `null, '${ID_GLICINI}'`)}
    ${laContabile(CONTABILE_DI_STUDIO_VERDI, ID_LOCAZIONE_GLICINI_FINITA, "2025-12-01", `null, '${ID_STUDIO_VERDI}', ${perStudioVerdi("persona_id")}, ${perStudioVerdi("id")}`, `null, '${ID_GLICINI}'`)}
    commit`);
  process.env.DATABASE_URL = prova.url;
  process.env.CONNETTO_PROVA = "1";
  accesso = creaAccesso(prova.db);
  pagine = pagineDa((await import("../src/routes")).default);
  for (const { file } of pagine) moduli.set(file, (await import(`../src/${file}`)) as Modulo);

  for (const tipo of CHI) {
    if (tipo === "nessuno") continue;
    if (tipo === "operatrice di un'altra agenzia") cookie.set(tipo, await cookieDiLavoro("paola.neri@altra-esempio.it"));
    else if (tipo === "operatore") cookie.set(tipo, await cookieDiLavoro(persona(tipo).email));
    else cookie.set(tipo, await cookieDelCliente(emailDi(tipo)));
  }
}, 60_000);

afterAll(async () => {
  vi.useRealTimers();
  await prova.chiudi();
});

describe("ogni pagina aperta come ognuna delle 7 persone", () => {
  test("ogni pagina dell'elenco ha le sue righe qui", () => {
    expect(pagine.map((p) => p.percorso).sort()).toEqual(Object.keys(ATTESI).sort());
  });

  test("ogni riga ha la risposta per ogni colonna: una che manca non passa per «pagina»", () => {
    const corte = Object.values(ATTESI).flat().filter(([, esiti]) => esiti.length !== CHI.length);
    expect(corte.map(([indirizzo]) => indirizzo)).toEqual([]);
  });

  const righe = Object.entries(ATTESI).flatMap(([percorso, indirizzi]) =>
    indirizzi.map(([indirizzo, esiti]) => [percorso, indirizzo, esiti] as const),
  );
  test.each(righe)("%s: %s", async (percorso, indirizzo, esiti) => {
    const pagina = pagine.find((p) => p.percorso === percorso);
    const modulo = pagina && moduli.get(pagina.file);
    // Una pagina che non legge niente si apre a tutti: solo quella del collegamento «manca un passo» (sessione 4b).
    if (modulo && !modulo.loader && percorso === "/passo") return;
    if (!modulo?.loader) throw new Error(`${percorso} non ha dati da aprire`);
    const loader = modulo.loader;
    const visti: Record<string, Esito> = {};
    const voluti: Record<string, Esito> = {};
    for (const [n, chi] of CHI.entries()) {
      voluti[chi] = esiti[n] ?? P;
      visti[chi] = (
        await esitoDi(() => loader({ request: richiesta(indirizzo, chi), params: parametri(percorso, indirizzo), context: {} }))
      ).esito;
    }
    expect(visti).toEqual(voluti);
  });

  // Revisione della 2b: React Router manda le intestazioni del loader solo se la pagina ha la funzione «headers». Senza,
  // la scheda della casa con nomi e canone restava nella cache del browser del banco, anche dopo «Esci».
  test("le pagine di lavoro con nomi e dati delle persone non restano nella cache del browser", () => {
    for (const percorso of [
      "/lavoro/cerca",
      "/lavoro/case",
      "/lavoro/case/:casa",
      "/lavoro/case/:casa/incarico",
      "/lavoro/case/:casa/consegna",
      "/lavoro/case/:casa/arrivo",
      "/lavoro/persone/:persona",
      "/lavoro/persone/:persona/adesione",
      "/lavoro/persone/:persona/dove-si-paga",
      "/lavoro/persone/:persona/incasso",
      "/lavoro/persone/:persona/bonifico",
      "/lavoro/societa/:societa",
    ]) {
      const { headers } = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "") ?? {};
      const date = typeof headers === "function" ? new Headers((headers as () => HeadersInit)()) : new Headers();
      expect(date.get("cache-control"), percorso).toBe("no-store");
    }
  });

  // Sessione 5d (DESIGN.md, 27/10/2026): il numero accanto a «Coda» sta in ogni pagina di lavoro, e conta le voci in coda
  // dell'agenzia di chi guarda: per Sara una casa da attivare e due con qualcosa da consegnare (sessione 6b), per Paola niente.
  test("ogni pagina di lavoro con la barra dice quante voci ci sono in coda, solo della propria agenzia", async () => {
    const conLaBarra = pagine.filter((p) => /<Telaio\b/.test(readFileSync(join(import.meta.dirname, "../src", p.file), "utf8")));
    expect(conLaBarra.length).toBeGreaterThanOrEqual(10);
    for (const { percorso, file } of conLaBarra) {
      for (const [n, chi] of (["operatore", "operatrice di un'altra agenzia"] as const).entries()) {
        const riga = ATTESI[percorso]?.find(([, esiti]) => esiti[CHI.indexOf(chi)] === P);
        if (!riga) continue;
        const { dati } = await esitoDi(() => moduli.get(file)?.loader?.({ request: richiesta(riga[0], chi), params: parametri(percorso, riga[0]), context: {} }));
        const { operatore } = { ...(dati as { data?: object }), ...(dati as { data?: object }).data } as { operatore?: unknown };
        const { vociInCoda = null } = dati as { vociInCoda?: number };
        if (percorso === "/lavoro/coda") expect(vociInCoda).toBe((operatore as { inCoda: number }).inCoda);
        expect(operatore, `${percorso} ${chi}`).toEqual([{ nome: "Sara", cognome: "Bianchi", inCoda: 3 }, { nome: "Paola", cognome: "Neri", inCoda: 0 }][n]);
      }
    }
  });

  // Sessione 5c: i file sono risposte intere, senza la pagina intorno.
  test("i file della ricevuta e l'anteprima non restano nella cache, dicono che cosa sono e si aprono con il loro nome", async () => {
    const apri = async (percorso: string, indirizzo: string) => {
      const loader = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "")?.loader;
      const { dati } = await esitoDi(() => loader?.({ request: richiesta(indirizzo, "operatore"), params: parametri(percorso, indirizzo), context: {} }));
      const risposta = dati as Response;
      const inizio = Buffer.from(await risposta.arrayBuffer()).subarray(0, 4).toString("latin1");
      return { inizio, ...Object.fromEntries(risposta.headers) };
    };
    const comune = { "cache-control": "no-store", "x-content-type-options": "nosniff" };
    const file = "/lavoro/ricevute/:ricevuta/:file";
    for (const [nome, salvato] of [["foglio.pdf", "Ricevuta-1-2020-da-firmare.pdf"], ["ricevuta.pdf", "Ricevuta-1-2020.pdf"]] as const) {
      expect(await apri(file, `/lavoro/ricevute/${RICEVUTA_DI_LUCA}/${nome}`)).toEqual({
        ...comune,
        inizio: "%PDF",
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${salvato}"`,
      });
    }
    expect(await apri(file, `/lavoro/ricevute/${RICEVUTA_DI_LUCA}/anteprima.png`)).toEqual({ ...comune, inizio: "\x89PNG", "content-type": "image/png" });
    // Lo stesso numero 1/2020 nell'altra serie (sessione 6c): il nome del file dice di quale ricevuta è.
    for (const [nome, salvato] of [["foglio.pdf", "Ricevuta-della-consegna-1-2020-da-firmare.pdf"], ["ricevuta.pdf", "Ricevuta-della-consegna-1-2020.pdf"]] as const)
      expect(await apri(file, `/lavoro/ricevute/${RICEVUTA_DELLA_CONSEGNA}/${nome}`)).toMatchObject({ inizio: "%PDF", "content-disposition": `inline; filename="${salvato}"` });
    const anteprima = "/lavoro/persone/:persona/incasso/anteprima";
    expect(await apri(anteprima, `/lavoro/persone/${LUCA}/incasso/anteprima?casa=${ID_TIGLI}&mesi=2026-12-01%2F127500&importo=1275`)).toEqual({
      ...comune,
      inizio: "\x89PNG",
      "content-type": "image/png",
    });
  });

  // Revisione di sicurezza della 2-bis d (bassa): la casa mostra al rappresentante partita IVA, sede e
  // chi ha rappresentato la società prima; su un telefono condiviso, dopo «Esci», «Indietro» non deve ridarle dalla cache.
  test("le pagine dei clienti con le case e i dati della società non restano nella cache del browser", () => {
    for (const percorso of ["/casa", "/casa/:casa", "/casa/:casa/contabile", "/benvenuto", "/tessera", "/ricevute", "/ricevute/:ricevuta", "/documenti", "/profilo", "/entra"]) {
      const { headers } = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "") ?? {};
      const date = typeof headers === "function" ? new Headers((headers as () => HeadersInit)()) : new Headers();
      expect(date.get("cache-control"), percorso).toBe("no-store");
    }
  });

  // Suggerimento dei clienti simulati (proposta 7, 19/12/2026; DESIGN.md, «Accesso»): un cliente che scrive un indirizzo
  // /lavoro/… che non c'è vede la «Pagina non trovata» dei clienti, senza l'intestazione dello spazio di lavoro.
  test("un indirizzo /lavoro/… che non c'è: la pagina dei clienti per chi non lavora in agenzia", async () => {
    const modulo = moduli.get(pagine.find((p) => p.percorso === "/lavoro/*")?.file ?? "");
    const visti: Record<string, unknown> = {};
    for (const chi of CHI) {
      try {
        await modulo?.loader?.({ request: richiesta("/lavoro/non-esiste", chi), params: {}, context: {} });
        visti[chi] = "nessun errore";
      } catch (lanciato) {
        visti[chi] = lanciato instanceof Response ? { stato: lanciato.status, ...((await lanciato.json()) as object) } : lanciato;
      }
    }
    const clienti = { stato: 404, spazio: "clienti" };
    const lavoro = { stato: 404, spazio: "lavoro" };
    expect(visti).toEqual(Object.fromEntries(CHI.map((chi) => [chi, DI_LAVORO.includes(chi) ? lavoro : clienti])));
  });

  test("ognuno trova in «/casa» solo le case con cui ha un rapporto", async () => {
    const modulo = moduli.get(pagine.find((p) => p.percorso === "/casa")?.file ?? "");
    const attese: [Chi, string[]][] = [
      ["proprietario", ["Via dei Tigli"]],
      ["coproprietario", ["Via dei Tigli"]],
      ["inquilino", ["Via dei Tigli"]],
      ["coinquilino", ["Via dei Tigli"]],
      ["ex inquilino", ["Via dei Tigli"]],
      ["proprietario di un'altra casa", ["Via San Vitale"]],
      ["rappresentante di oggi", ["Via dei Glicini 8", "Via dei Glicini 10"]],
      ["ex rappresentante", []],
      ["rappresentante della società ex inquilina", ["Via dei Glicini 8"]],
      ["senza rapporti", []],
    ];
    for (const [chi, vie] of attese) {
      const testo = JSON.stringify(await modulo?.loader?.({ request: richiesta("/casa", chi), params: {}, context: {} }));
      // Via del Pratello 12 non è ancora attiva: nessuno dei clienti la trova, anche se ha già un rapporto con lei.
      for (const via of ["Via dei Tigli", "Via San Vitale", "Via del Pratello", "Via dei Glicini 8", "Via dei Glicini 10"]) {
        if (vie.includes(via)) expect(testo, chi).toContain(via);
        else expect(testo, chi).not.toContain(via);
      }
    }
  });

  // Sessione 2-bis c (DESIGN.md, «La casa di una società»; PRODUCT.md §10.7): il rappresentante di oggi trova la casa
  // «per Glicini Immobiliare S.r.l.» e i dati della società; chi la rappresentava, gli altri clienti e chi abita la casa
  // non vedono né la partita IVA né chi la rappresenta.
  test("le persone delle società in «/casa»: la casa per la società, i dati solo al rappresentante di oggi", async () => {
    const elenco = moduli.get(pagine.find((p) => p.percorso === "/casa")?.file ?? "")?.loader;
    const vicino = moduli.get(pagine.find((p) => p.percorso === "/casa/:casa")?.file ?? "")?.loader;
    if (!elenco || !vicino) throw new Error("mancano le pagine della casa");
    const vedi = async (chi: Chi) => JSON.stringify(await elenco({ request: richiesta("/casa", chi), params: {}, context: {} }));
    const andrea = await vedi("rappresentante di oggi");
    expect(andrea).toContain("Per Glicini Immobiliare S.r.l. · la rappresenti tu");
    for (const dato of ["01234565008", "Via Riva di Reno 40, Bologna", "Giulia Neri"]) expect(andrea).toContain(dato);
    // Sotto «Partita IVA» il numero solo (prova con i clienti simulati della 2-bis d: «Partita IVA: P. IVA …» si ripeteva).
    expect(andrea).not.toContain("P. IVA");
    const elena = await vedi("rappresentante della società ex inquilina");
    expect(elena).toContain("07654325005");
    expect(elena).not.toContain("01234565008");
    // Giulia legge solo il nome della società che rappresentava e il giorno (proposta 2 del 21/12/2026).
    const giulia = await vedi("ex rappresentante");
    expect(giulia).toContain("Fino al 10 dicembre 2026 rappresentavi Glicini Immobiliare S.r.l.");
    for (const dato of ["01234565008", "Via dei Glicini", "Riva di Reno", "Andrea Conti", "Davide Russo", ID_GLICINI, ID_GLICINI_8]) expect(giulia, dato).not.toContain(dato);
    for (const chi of ["senza rapporti", "proprietario", "inquilino", "proprietario di un'altra casa"] as const) {
      const testo = await vedi(chi);
      for (const dato of ["01234565008", "07654325005", "Glicini Immobiliare", "Andrea Conti"]) expect(testo, `${chi}: ${dato}`).not.toContain(dato);
    }
    const perAndrea = (await vicino({ request: richiesta(`/casa/${ID_GLICINI_8}`, "rappresentante di oggi"), params: { casa: ID_GLICINI_8 }, context: {} })) as { casa: object };
    expect(perAndrea.casa).toMatchObject({ perLa: "Glicini Immobiliare S.r.l.", ruolo: "proprietario" });
  });

  test("l'operatrice di un'altra agenzia non trova le persone e le case di ƎE", async () => {
    const modulo = moduli.get(pagine.find((p) => p.percorso === "/lavoro/cerca")?.file ?? "");
    // La ricerca è un invio: il testo nel corpo, mai nell'indirizzo.
    const trovate = async (chi: Chi, scritto: string) => {
      const risposta = (await modulo?.action?.({ request: richiesta("/lavoro/cerca", chi, { q: scritto }), params: {}, context: {} })) as {
        data: { persone: { nome: string; cognome: string }[]; case: { indirizzo: string }[] };
      };
      return [...risposta.data.persone.map((p) => `${p.nome} ${p.cognome}`), ...risposta.data.case.map((c) => c.indirizzo)];
    };
    expect(await trovate("operatrice di un'altra agenzia", "Ferri")).toEqual([]);
    expect(await trovate("operatrice di un'altra agenzia", "tigli")).toEqual([]);
    expect(await trovate("operatore", "Ferri")).toEqual(["Marta Ferri"]);
  });
});

describe("la tessera di ognuno (sessione 4b)", () => {
  test("nelle schede dei clienti ognuno trova il codice della sua tessera, e mai quello di un altro", async () => {
    // Via dei Tigli 14: Marta, Paolo, Luca, Anna e Marco. La Glicini e Studio Verdi qui non hanno ancora un'adesione.
    const { rows } = await prova.pool.query<{ codice: string; persona: string }>(
      "select t.codice, a.persona_id as persona from tessera t join adesione a on a.id = t.adesione_id",
    );
    expect(rows).toHaveLength(5);
    for (const chi of CHI) {
      if (chi === "nessuno" || DI_LAVORO.includes(chi)) continue;
      const id = DELLE_SOCIETA(chi) ? PERSONE_DELLE_SOCIETA.find((p) => p.tipo === chi)?.id : persona(chi as Tipo).id;
      const suoi = rows.filter((r) => r.persona === id).map((r) => r.codice);
      for (const percorso of ["/casa", "/ricevute", "/tessera", "/documenti", "/profilo"]) {
        const loader = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "")?.loader;
        const { esito, dati } = await esitoDi(() => loader?.({ request: richiesta(percorso, chi), params: {}, context: {} }));
        expect(esito, `${percorso} ${chi}`).toBe("pagina");
        expect([...new Set(JSON.stringify(dati).match(/EE-\d{4}-\d{2}/g))], `${percorso} ${chi}`).toEqual(suoi);
      }
    }
  });
});

describe("la ricevuta quando un rapporto finisce, o l'accesso si ferma (sessione 5d)", () => {
  // La pagina, il file e l'elenco: tre strade, la stessa risposta.
  type Strade = Record<"/ricevute/:ricevuta" | "/ricevute/:ricevuta/ricevuta.pdf" | "elenco", string>;
  const apre = async (chi: Chi, ricevuta: string): Promise<Strade> => {
    const esiti = { "/ricevute/:ricevuta": "", "/ricevute/:ricevuta/ricevuta.pdf": "" };
    for (const [percorso, indirizzo] of [
      ["/ricevute/:ricevuta", `/ricevute/${ricevuta}`],
      ["/ricevute/:ricevuta/ricevuta.pdf", `/ricevute/${ricevuta}/ricevuta.pdf`],
    ] as const) {
      const loader = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "")?.loader;
      if (!loader) throw new Error(`manca ${percorso}`);
      esiti[percorso] = (await esitoDi(() => loader({ request: richiesta(indirizzo, chi), params: { ricevuta }, context: {} }))).esito;
    }
    const elenco = moduli.get(pagine.find((p) => p.percorso === "/ricevute")?.file ?? "")?.loader;
    const { esito, dati } = await esitoDi(() => elenco?.({ request: richiesta("/ricevute?mese=2025-06", chi), params: {}, context: {} }));
    return { ...esiti, elenco: esito === P ? (JSON.stringify(dati).includes(ricevuta) ? "c'è" : "non c'è") : esito };
  };
  const laContabile = (chi: Chi) =>
    esitoDi(() =>
      moduli
        .get(pagine.find((p) => p.percorso === "/ricevute/:ricevuta/contabile.pdf")?.file ?? "")
        ?.loader?.({ request: richiesta(`/ricevute/${RICEVUTA_DEL_BONIFICO}/contabile.pdf`, chi), params: { ricevuta: RICEVUTA_DEL_BONIFICO }, context: {} }),
    );
  const tutte = (esito: Esito, elenco: string): Strade => ({ "/ricevute/:ricevuta": esito, "/ricevute/:ricevuta/ricevuta.pdf": esito, elenco });

  test("chi ha venduto la casa non legge più le ricevute dal giorno dopo; l'altro proprietario sì", async () => {
    const vende = (al: string) => prova.pool.query("update proprieta set al = $1 where casa_id = $2 and persona_id = $3", [al, ID_TIGLI, MARTA]);
    try {
      for (const ricevuta of [RICEVUTA_DI_LUCA, RICEVUTA_DELLA_CONSEGNA]) {
        await vende("2026-12-15");
        expect(await apre("proprietario", ricevuta)).toEqual(tutte(P, "c'è"));
        await vende("2026-12-14");
        expect(await apre("proprietario", ricevuta)).toEqual(tutte(NT, "non c'è"));
        expect(await apre("coproprietario", ricevuta)).toEqual(tutte(P, "c'è"));
      }
    } finally {
      await prova.pool.query("update proprieta set al = null where casa_id = $1 and persona_id = $2", [ID_TIGLI, MARTA]);
    }
  });

  test("chi ha l'accesso fermo torna all'entrata, anche per il file della sua ricevuta", async () => {
    try {
      await prova.pool.query("update account set fermato_il = now() where persona_id = $1", [LUCA]);
      expect(await apre("inquilino", RICEVUTA_DI_LUCA)).toEqual(tutte(E, E));
    } finally {
      await prova.pool.query("update account set fermato_il = null where persona_id = $1", [LUCA]);
    }
    expect(await apre("inquilino", RICEVUTA_DI_LUCA)).toEqual(tutte(P, "c'è"));
    try {
      await prova.pool.query("update account set fermato_il = now() where persona_id = $1", [MARTA]);
      expect(await apre("proprietario", RICEVUTA_DELLA_CONSEGNA)).toEqual(tutte(E, E));
    } finally {
      await prova.pool.query("update account set fermato_il = null where persona_id = $1", [MARTA]);
    }
  });

  test("chi abita la casa non trova la ricevuta della consegna da nessuna parte, nemmeno chi ha pagato quel mese", async () => {
    for (const chi of ["inquilino", "coinquilino", "ex inquilino"] as const) {
      expect(await apre(chi, RICEVUTA_DELLA_CONSEGNA)).toEqual(tutte(NT, "non c'è"));
    }
  });

  test("Marco legge le sue ricevute fino a 5 anni dalla fine dell'affitto, non un giorno di più", async () => {
    const fino = (al: string) => prova.pool.query("update inquilino set al = $1 where locazione_id = $2", [al, ID_LOCAZIONE_FINITA]);
    try {
      await fino("2021-12-15");
      // Dicembre 2023 non è più un suo mese: la ricevuta resta sua perché l'ha pagata lui.
      expect((await apre("ex inquilino", RICEVUTA_DI_MARCO))["/ricevute/:ricevuta"]).toBe(P);
      await fino("2021-12-14");
      expect((await apre("ex inquilino", RICEVUTA_DI_MARCO))["/ricevute/:ricevuta"]).toBe(NT);
    } finally {
      await fino("2023-12-31");
    }
  });

  test("il file per i clienti è il PDF con il suo nome, mai nella cache; il foglio da firmare e l'anteprima non ci sono", async () => {
    const pagina = pagine.find((p) => p.percorso === "/ricevute/:ricevuta/ricevuta.pdf");
    const { dati } = await esitoDi(() =>
      moduli.get(pagina?.file ?? "")?.loader?.({ request: richiesta(`/ricevute/${RICEVUTA_DI_LUCA}/ricevuta.pdf`, "inquilino"), params: { ricevuta: RICEVUTA_DI_LUCA }, context: {} }),
    );
    const risposta = dati as Response;
    expect(Object.fromEntries(risposta.headers)).toEqual({
      "cache-control": "no-store",
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="Ricevuta-1-2020.pdf"',
      "x-content-type-options": "nosniff",
    });
    expect(Buffer.from(await risposta.arrayBuffer()).equals(PDF_PICCOLO)).toBe(true);
    expect(pagine.filter((p) => p.percorso.startsWith("/ricevute")).map((p) => p.percorso)).toEqual(["/ricevute", "/ricevute/:ricevuta", "/ricevute/:ricevuta/ricevuta.pdf", "/ricevute/:ricevuta/contabile.pdf"]);
  });

  // Sessione 6e: è un file che entra da fuori, quindi ha le sue difese (tests/contabile.test.ts), qui dalla strada vera.
  test("la contabile per i clienti: mai nella cache, con il suo nome, e non può funzionare come una pagina", async () => {
    const risposta = (await laContabile("proprietario")).dati as Response;
    expect(Object.fromEntries(risposta.headers)).toMatchObject({
      "cache-control": "no-store",
      "content-type": "application/pdf",
      "content-disposition": 'inline; filename="Contabile-della-consegna-2-2020.pdf"',
      "x-content-type-options": "nosniff",
      "content-security-policy": expect.stringContaining("script-src 'none'") as string,
    });
    expect(Buffer.from(await risposta.arrayBuffer()).equals(PDF_PICCOLO)).toBe(true);
  });

  test("chi ha comprato la casa dopo il bonifico legge la ricevuta, non la contabile con il conto di un altro; chi l'ha avuto e poi vende, niente", async () => {
    const possiede = (chi: "proprietario" | "coproprietario", dal: string, al: string | null) =>
      prova.pool.query("update proprieta set dal = $1, al = $2 where casa_id = $3 and persona_id = $4", [dal, al, ID_TIGLI, persona(chi).id]);
    const { rows } = await prova.pool.query<{ dal: string }>("select dal::text from proprieta where casa_id = $1 and persona_id = $2", [ID_TIGLI, MARTA]);
    try {
      // Il bonifico è del 10/10/2025, a Marta.
      for (const [chi, dal, al, ricevuta, contabile] of [
        ["coproprietario", "2025-10-11", null, P, NT],
        ["proprietario", "2020-01-01", "2026-12-15", P, P],
        ["proprietario", "2020-01-01", "2026-12-14", NT, NT],
      ] as const) {
        await possiede(chi, dal, al);
        expect([(await apre(chi, RICEVUTA_DEL_BONIFICO))["/ricevute/:ricevuta"], (await laContabile(chi)).esito], `${chi} ${dal}`).toEqual([ricevuta, contabile]);
      }
    } finally {
      for (const chi of ["proprietario", "coproprietario"] as const) await possiede(chi, rows[0]?.dal ?? "2020-01-01", null);
    }
  });
});

describe("il profilo di ognuno (sessione 4d)", () => {
  test("ognuno trova la sua email e il suo cellulare, e mai quelli di un altro, né un nome o un codice degli altri", async () => {
    const { rows } = await prova.pool.query<{ id: string; persona: string | null; cognome: string; email: string; cellulare: string | null }>(
      `select a.id, a.persona_id as persona, coalesce(p.cognome, l.cognome) as cognome, a.email, a.cellulare
       from account a left join persona p on p.id = a.persona_id left join account_di_lavoro l on l.id = a.account_di_lavoro_id`,
    );
    const loader = moduli.get(pagine.find((p) => p.percorso === "/profilo")?.file ?? "")?.loader;
    for (const chi of CHI) {
      if (chi === "nessuno" || DI_LAVORO.includes(chi)) continue;
      const { dati } = await esitoDi(() => loader?.({ request: richiesta("/profilo?esci=tutti", chi), params: {}, context: {} }));
      const testo = JSON.stringify(dati);
      const io = rows.find((r) => r.email === emailDi(chi));
      expect(testo, chi).toContain(emailDi(chi));
      for (const altro of rows.filter((r) => r.id !== io?.id)) {
        // Giulia e Paola, di un'altra agenzia, hanno lo stesso cognome.
        for (const suo of [altro.id, altro.persona, altro.cognome === io?.cognome ? null : altro.cognome, altro.email, altro.cellulare, altro.cellulare?.slice(-6)]) {
          if (suo) expect(testo, `${chi} legge ${suo}`).not.toContain(suo);
        }
      }
    }
  });

  test.each(["constructor", "toString", "__proto__", "boh", "2"])("l'entrata ignora uscita=%s", async (uscita) => {
    const loader = moduli.get(pagine.find((p) => p.percorso === "/entra")?.file ?? "")?.loader;
    const { dati } = await esitoDi(() => loader?.({ request: richiesta(`/entra?uscita=${uscita}`, "nessuno"), params: {}, context: {} }));
    expect((dati as { data: { uscita: unknown } }).data.uscita).toBeNull();
  });
});

describe("chi non può aprire una pagina non può nemmeno mandarle un modulo", () => {
  const fatti = async () => Number((await prova.pool.query<{ n: string }>("select count(*) as n from fatto")).rows[0]?.n);
  const fermi = async () =>
    Number((await prova.pool.query<{ n: string }>("select count(*) as n from account where fermato_il is not null")).rows[0]?.n);

  test.each([
    ["Giorgio, cliente di un'altra casa", "proprietario di un'altra casa" as const, "entra al lavoro" as const],
    ["Luca, inquilino di Marta", "inquilino" as const, "entra al lavoro" as const],
    ["nessuno", "nessuno" as const, "entra al lavoro" as const],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, "non trovata" as const],
  ])("%s non ferma l'accesso di Marta", async (_chi, chi, atteso) => {
    const pagina = pagine.find((p) => p.percorso === "/lavoro/persone/:persona");
    const action = moduli.get(pagina?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina della persona");
    const prima = { fatti: await fatti(), fermi: await fermi() };
    const modulo = { intento: "ferma", motivo: "altro", nota: "prova" };
    const { esito } = await esitoDi(() =>
      action({ request: richiesta(`/lavoro/persone/${MARTA}`, chi, modulo), params: { persona: MARTA }, context: {} }),
    );
    expect(esito).toBe(atteso);
    expect({ fatti: await fatti(), fermi: await fermi() }).toEqual(prima);
  });

  test.each([
    ["Giorgio, cliente di un'altra casa", "proprietario di un'altra casa" as const, "entra al lavoro" as const],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, "non trovata" as const],
  ])("%s non cambia il nome di Marta con «Modifica»", async (_chi, chi, atteso) => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina della persona");
    const prima = await fatti();
    const modulo = { intento: "modifica", nome: "Altra", cognome: "Persona", forma: "" };
    const { esito } = await esitoDi(() =>
      action({ request: richiesta(`/lavoro/persone/${MARTA}`, chi, modulo), params: { persona: MARTA }, context: {} }),
    );
    expect(esito).toBe(atteso);
    const nome = await prova.pool.query<{ nome: string }>("select nome || ' ' || cognome as nome from persona where id = $1", [MARTA]);
    expect([nome.rows[0]?.nome, await fatti()]).toEqual(["Marta Ferri", prima]);
  });

  // La scheda della casa (sessione 2b): chi non la apre non aggiunge persone e non cambia la locazione.
  const rapporti = async () =>
    Number(
      (
        await prova.pool.query<{ n: string }>(
          "select (select count(*) from proprieta) + (select count(*) from inquilino) + (select count(*) from persona) as n",
        )
      ).rows[0]?.n,
    );
  // Ogni dato della locazione, con gli ingressi e i regimi: anche quelli vuoti, che a casa attiva si completano (4d).
  const locazioni = async () =>
    (
      await prova.pool.query<{ r: string }>(
        `select (select string_agg(l::text, ',' order by id) from locazione l) || (select string_agg(i::text, ',' order by id) from inquilino i)
           || (select string_agg(p::text, ',' order by id) from proprieta p)
           || (select count(*) from canone_del_mese) || '/' || (select count(*) from versione_del_canone) || '/' || (select count(*) from mese_corretto) as r`,
      )
    ).rows[0]?.r;
  test.each<[string, Chi, Esito]>([
    ["Giorgio, cliente di un'altra casa", "proprietario di un'altra casa" as const, "entra al lavoro" as const],
    ["Marta, proprietaria della casa", "proprietario" as const, "entra al lavoro" as const],
    ["nessuno", "nessuno" as const, "entra al lavoro" as const],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, "non trovata" as const],
    ["Luca, che ci abita", "inquilino" as const, "entra al lavoro" as const],
    ["Andrea, che rappresenta la Glicini", "rappresentante di oggi" as const, "entra al lavoro" as const],
    ...ALTRI_CLIENTI.filter((c) => c !== "proprietario di un'altra casa").map((c): [string, Chi, Esito] => [c, c, EL]),
  ])("%s non aggiunge persone a Via dei Tigli 14 e non ne cambia, completa o corregge la locazione", async (_chi, chi, atteso) => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/case/:casa")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della scheda della casa");
    const prima = { rapporti: await rapporti(), locazioni: await locazioni(), fatti: await fatti() };
    const moduliInviati: Record<string, string>[] = [
      { intento: "scegli", ruolo: "proprietario", persona: ID_SENZA_ACCOUNT },
      { intento: "nuova", ruolo: "inquilino", id: crypto.randomUUID(), nome: "Altra", cognome: "Persona", altra: "1" },
      { intento: "locazione", canone: "1", decorrenza: "2020-01-01" },
      { intento: "locazione", registrazione: "MIA", istat: "100", [`regime-${MARTA}`]: "ordinario" },
      { intento: "canone", canone: "1", oneri: "0", giornoDiScadenza: "31", motivo: "mi va così", versione: "1" },
      { intento: "mese", mese: "2024-01-01", canone: "1", oneri: "0" },
    ];
    for (const modulo of moduliInviati) {
      const { esito } = await esitoDi(() =>
        action({ request: richiesta(`/lavoro/case/${ID_TIGLI}`, chi, modulo), params: { casa: ID_TIGLI }, context: {} }),
      );
      expect(esito, modulo.intento).toBe(atteso);
    }
    expect({ rapporti: await rapporti(), locazioni: await locazioni(), fatti: await fatti() }).toEqual(prima);
  });

  // Sessione 3a: i dati e le firme dell'incarico li scrive solo l'operatore della sua agenzia, dall'«Al banco» di chi
  // firma. Marta e Andrea, che lo firmano, non lo salvano e non segnano «Firmato» da soli; Paola, di un'altra agenzia,
  // nemmeno: nessun incarico, nessuna firma, nessun fatto.
  const incarichi = async () =>
    (
      await prova.pool.query<{ r: string }>(
        `select (select string_agg(concat_ws('|', casa_id, versione, termine_giorni, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id), ',' order by casa_id, versione) from incarico)
           || '/' || (select count(*) from firma_dell_incarico) || '/' || (select count(*) from fatto) as r`,
      )
    ).rows[0]?.r;
  test.each<[string, Chi, string, string, Esito]>([
    ["Marta, che firma per sé", "proprietario" as const, MARTA, "", "entra al lavoro" as const],
    ["Andrea, che firma per la Glicini", "rappresentante di oggi" as const, PERSONE_DELLE_SOCIETA[0]?.id ?? "", ID_SOCIETA, "entra al lavoro" as const],
    ["nessuno", "nessuno" as const, MARTA, "", "entra al lavoro" as const],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, MARTA, "", "non trovata" as const],
    ...ALTRI_CLIENTI.map((c): [string, Chi, string, string, Esito] => [c, c, MARTA, "", EL]),
  ])("%s non salva e non firma l'incarico di Via del Pratello 12", async (_chi, chi, chiFirma, societa, atteso) => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina della persona");
    // I dati completi, scritti dall'operatore: la firma non manca per un dato.
    await prova.pool.query(
      `insert into incarico (casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id,
         salvato_da_lavoro_id)
       select $1, $2, 1, 10, false, true, 'percentuale-canone-e-spese', 500, 'compresa', 'agenzia', $3, id from account_di_lavoro where agenzia_id = $2
       on conflict do nothing`,
      [ID_DA_ATTIVARE, ID_AGENZIA, MARTA],
    );
    const impronta = (
      await prova.pool.query<{ s: string }>("select to_json(salvato_il) #>> '{}' as s from incarico where casa_id = $1", [ID_DA_ATTIVARE])
    ).rows[0]?.s;
    const prima = await incarichi();
    const moduliInviati: Record<string, string>[] = [
      { intento: "incarico-salva", casa: ID_DA_ATTIVARE, termine: "30", parziali: "si", compenso: "no", come: "", valore: "", iva: "", dove: "bonifico-ee", indicata: `persona:${MARTA}`, numero: "", preferenza: "" },
      { intento: "incarico-firma", casa: ID_DA_ATTIVARE, societa, salvato: impronta ?? "", fonte: "banco", giorno: "", portato: "" },
    ];
    for (const modulo of moduliInviati) {
      const { esito } = await esitoDi(() =>
        action({ request: richiesta(`/lavoro/persone/${chiFirma}`, chi, modulo), params: { persona: chiFirma }, context: {} }),
      );
      expect(esito, modulo.intento).toBe(atteso);
    }
    expect(await incarichi()).toEqual(prima);
  });

  // Sessione 6a: la regola del compenso su una casa già attiva la scrive solo l'operatore della sua agenzia, con le firme.
  // Andrea, che rappresenta la proprietà e firma il foglio, non la scrive da solo: niente versione, firme o fatti.
  test.each<[string, Chi, Esito]>([
    ["Andrea, che rappresenta la Glicini", "rappresentante di oggi" as const, EL],
    ["Marta, cliente di un'altra casa", "proprietario" as const, EL],
    ["Luca, inquilino di un'altra casa", "inquilino" as const, EL],
    ["nessuno", "nessuno" as const, EL],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, NT],
    ...ALTRI_CLIENTI.map((c): [string, Chi, Esito] => [c, c, EL]),
  ])("%s non aggiunge la regola del compenso a Via dei Glicini 8", async (_chi, chi, atteso) => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/case/:casa")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della scheda della casa");
    const prima = await incarichi();
    const modulo = { intento: "compenso", come: "fisso", valore: "1", iva: "compresa", versione: "1", [`firma_${ID_SOCIETA}`]: "14/12/2026" };
    const { esito } = await esitoDi(() =>
      action({ request: richiesta(`/lavoro/case/${ID_GLICINI_8}`, chi, modulo), params: { casa: ID_GLICINI_8 }, context: {} }),
    );
    expect(esito).toBe(atteso);
    expect(await incarichi()).toEqual(prima);
  });

  // Sessione 6e: come chi riceve vuole i soldi. Dallo spazio di lavoro lo segna solo l'operatore della sua agenzia; dalla casa
  // dei clienti solo chi li riceve, e lo stesso «Ricevuto»: a tutti gli altri si risponde come se non ci fosse niente. Marta
  // qui non preme, per non confermare la consegna che le altre prove leggono: la sua strada è in il-ricevuto.test.ts.
  const preferenze = async () =>
    (
      await prova.pool.query<{ r: string }>(
        "select (select string_agg(concat_ws('|', id, consegna_preferita), ',' order by id) from casa) || '/' || (select count(*) from fatto) || '/' || (select count(*) from conferma_della_consegna) as r",
      )
    ).rows[0]?.r;
  const spedisci = (percorso: string, indirizzo: string, params: Record<string, string>, chi: Chi, modulo: Record<string, string>) => {
    const action = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "")?.action;
    if (!action) throw new Error(`manca l'invio di ${percorso}`);
    return esitoDi(() => action({ request: richiesta(indirizzo, chi, modulo), params, context: {} }));
  };
  test.each<[string, Chi, Esito]>([
    ["Marta", "proprietario" as const, EL],
    ["Luca, che ci abita", "inquilino" as const, EL],
    ["nessuno", "nessuno" as const, EL],
    ["Andrea, che rappresenta la Glicini", "rappresentante di oggi" as const, EL],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, NT],
    ...ALTRI_CLIENTI.map((c): [string, Chi, Esito] => [c, c, EL]),
  ])("%s non cambia dallo spazio di lavoro come si consegna il canone di Via dei Tigli 14", async (_chi, chi, atteso) => {
    const prima = await preferenze();
    const modulo = { intento: "preferenza", casa: ID_TIGLI, preferenza: "bonifico", fonte: "banco" };
    expect((await spedisci("/lavoro/case/:casa", `/lavoro/case/${ID_TIGLI}`, { casa: ID_TIGLI }, chi, modulo)).esito).toBe(atteso);
    expect((await spedisci("/lavoro/persone/:persona", `/lavoro/persone/${MARTA}`, { persona: MARTA }, chi, modulo)).esito).toBe(atteso);
    expect(await preferenze()).toEqual(prima);
  });
  test.each<[string, Chi, Esito]>([
    ["Luca, che ci abita e ha pagato", "inquilino" as const, NT],
    ["nessuno", "nessuno" as const, E],
    ["Andrea, che rappresenta la Glicini", "rappresentante di oggi" as const, NT],
    ["Sara, che l'ha registrata", "operatore" as const, E],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, E],
    ...ALTRI_CLIENTI.map((c): [string, Chi, Esito] => [c, c, NT]),
  ])("%s non preme «Ricevuto» sul bonifico di Marta e non cambia come lei riceve i soldi", async (_chi, chi, atteso) => {
    const prima = await preferenze();
    const moduliInviati: Record<string, string>[] = [
      { intento: "ricevuto", consegna: ID_BONIFICO },
      // Il «Ricevuto» sul conto (sessione 7e), anche con il nome di Marta o della società scritto a mano. Chi lo può premere, e
      // quando, è in marta-ha-ricevuto.test.ts.
      ...["", MARTA, ID_GLICINI].map((per) => ({ intento: "arrivato", affitto: ID_LOCAZIONE_IN_CORSO, mese: "2026-12-01/127500", modulo: crypto.randomUUID(), incarico: "1", visti: "", per })),
      { intento: "preferenza", casa: ID_TIGLI, preferenza: "bonifico" },
    ];
    for (const modulo of moduliInviati) {
      expect((await spedisci("/casa", "/casa", {}, chi, modulo)).esito, modulo.intento).toBe(atteso);
      expect((await spedisci("/casa/:casa", `/casa/${ID_TIGLI}`, { casa: ID_TIGLI }, chi, modulo)).esito, modulo.intento).toBe(atteso);
    }
    expect(await preferenze()).toEqual(prima);
  });

  // Sessione 3b: adesione e informativa le segna solo l'operatore della sua agenzia, dall'«Al banco» di chi firma. Marta
  // e Andrea non segnano «Firmata» né «Informativa consegnata» da soli; Paola, di un'altra agenzia, nemmeno: nessuna
  // adesione, nessuna informativa, nessun fatto, nessuna casa attivata.
  const adesioni = async () =>
    (
      await prova.pool.query<{ r: string }>(
        `select (select count(*) from adesione) || '/' || (select count(*) from informativa) || '/' || (select count(*) from fatto)
           || '/' || (select count(*) from casa where attiva_dal is not null) as r`,
      )
    ).rows[0]?.r;
  test.each<[string, Chi, string, string, Esito]>([
    ["Marta, che firma per sé", "proprietario" as const, MARTA, "", "entra al lavoro" as const],
    ["Andrea, che firma per la Glicini", "rappresentante di oggi" as const, ID_ANDREA, ID_SOCIETA, "entra al lavoro" as const],
    ["nessuno", "nessuno" as const, MARTA, "", "entra al lavoro" as const],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, ID_ANDREA, ID_SOCIETA, "non trovata" as const],
    ...ALTRI_CLIENTI.map((c): [string, Chi, string, string, Esito] => [c, c, MARTA, "", EL]),
  ])("%s non segna l'adesione e l'informativa", async (_chi, chi, chiFirma, societa, atteso) => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina della persona");
    const prima = await adesioni();
    const moduliInviati: Record<string, string>[] = [
      { intento: "adesione-firma", casa: ID_DA_ATTIVARE, societa },
      { intento: "informativa-consegna" },
    ];
    for (const modulo of moduliInviati) {
      const { esito } = await esitoDi(() =>
        action({ request: richiesta(`/lavoro/persone/${chiFirma}`, chi, modulo), params: { persona: chiFirma }, context: {} }),
      );
      expect(esito, modulo.intento).toBe(atteso);
    }
    expect(await adesioni()).toEqual(prima);
  });

  // La pagina «salute» (sessione 4a): per tutti la stessa risposta, solo sì o no, senza dire che cosa non va.
  test("la pagina «salute» dice solo sì o no: no (503) dopo 36 ore senza lavoro notturno, sì (200) dopo un giro", async () => {
    const loader = moduli.get(pagine.find((p) => p.percorso === "/salute")?.file ?? "")?.loader;
    if (!loader) throw new Error("manca la pagina «salute»");
    const risposte = async () => {
      const viste = [];
      for (const chi of CHI) {
        const { dati } = await esitoDi(() => loader({ request: richiesta("/salute", chi), params: {}, context: {} }));
        // Una risposta già scritta, senza la cornice dell'app: la pagina intera costava più della domanda al database.
        if (!(dati instanceof Response)) throw new Error("«salute» deve rispondere da sé");
        const nelCorpo = (await dati.text()).replace(/^.*<body>|<\/body>.*$/gs, "").replace(/<[^>]+>/g, "");
        viste.push(JSON.stringify([nelCorpo, dati.status, dati.headers.get("cache-control"), dati.headers.get("content-type")]));
      }
      return [...new Set(viste)];
    };
    const no = JSON.stringify(["No", 503, "no-store", "text/html; charset=utf-8"]);
    const si = JSON.stringify(["Sì", 200, "no-store", "text/html; charset=utf-8"]);
    await prova.pool.query("insert into giro_della_notte (giorno, finito_il) values ('2026-12-13', now() - interval '36 hours 1 minute')");
    expect(await risposte()).toEqual([no]);
    await prova.pool.query("insert into giro_della_notte (giorno, finito_il) values ('2026-12-15', now() - interval '7 hours')");
    expect(await risposte()).toEqual([si]);
  });

  // Revisione di sicurezza della 3b: «avviso» arriva dall'indirizzo. Un nome che non è un esito del messaggio, anche
  // «constructor» o «toString», non aggiunge niente alla conferma.
  test.each(["constructor", "toString", "__proto__", "boh"])("la conferma dell'adesione ignora avviso=%s", async (avviso) => {
    const loader = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.loader;
    if (!loader) throw new Error("manca la pagina della persona");
    const indirizzo = `/lavoro/persone/${MARTA}?fatto=adesione-firmata&casa=${ID_DA_ATTIVARE}&avviso=${avviso}`;
    const { dati } = await esitoDi(() => loader({ request: richiesta(indirizzo, "operatore"), params: { persona: MARTA }, context: {} }));
    const conferma = (dati as { conferma: string | null }).conferma;
    expect(conferma).toMatch(/^Adesione di Marta Ferri firmata\. Per attivare la casa .*\.$/);
    expect(conferma).not.toMatch(/function|native|\[object/);
  });

  // Sessione 4a: l'adesione attiva anche le altre case già pronte di chi firma, e la conferma le nomina.
  test("la conferma dell'adesione nomina le altre case attive da oggi", async () => {
    const loader = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.loader;
    if (!loader) throw new Error("manca la pagina della persona");
    const ALTRE = ["00000000-0000-4000-8000-0000000001e1", "00000000-0000-4000-8000-0000000001e2"];
    // Due case di Marta già attivate oggi, scritte a mano senza i controlli del database: qui conta solo la frase.
    const senzaControlli = (istruzioni: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${istruzioni}; commit`);
    const conferma = async () => {
      const indirizzo = `/lavoro/persone/${MARTA}?fatto=adesione-firmata&casa=${ID_DA_ATTIVARE}`;
      const { dati } = await esitoDi(() => loader({ request: richiesta(indirizzo, "operatore"), params: { persona: MARTA }, context: {} }));
      return (dati as { conferma: string | null }).conferma;
    };
    const aggiungi = (id: string, civico: string) =>
      senzaControlli(
        `insert into casa (id, agenzia_id, via, civico, comune, attiva_dal)
           values ('${id}', '${ID_AGENZIA}', 'Via Saragozza', '${civico}', 'Bologna', '2026-12-15');
         insert into proprieta (casa_id, persona_id, agenzia_id, dal, regime_fiscale) values ('${id}', '${MARTA}', '${ID_AGENZIA}', '2026-12-01', 'cedolare')`,
      );
    try {
      expect(await conferma()).not.toMatch(/da oggi/);
      await aggiungi(ALTRE[0] ?? "", "10");
      expect(await conferma()).toMatch(/^Adesione di Marta Ferri firmata\. Per attivare la casa .*\. Via Saragozza 10 è attiva da oggi\.$/);
      await aggiungi(ALTRE[1] ?? "", "20");
      expect(await conferma()).toMatch(/ Via Saragozza 10 e Via Saragozza 20 sono attive da oggi\.$/);
    } finally {
      const id = ALTRE.map((x) => `'${x}'`).join(", ");
      await senzaControlli(`delete from proprieta where casa_id in (${id}); delete from casa where id in (${id})`);
    }
  });

  // Sessione 3c: «Crea l'account», «Dove si paga» e l'adesione da inquilino li segna solo l'operatore della sua agenzia.
  // Luca e Marta non li fanno da soli, nessuno nemmeno; Paola, di un'altra agenzia, trova «non trovata»: nessun codice,
  // nessun account, nessuna consegna, nessuna adesione, nessun fatto.
  const alBanco = async () =>
    (
      await prova.pool.query<{ r: string }>(
        `select (select count(*) from account) || '/' || (select count(*) from creazione_di_account) || '/' || (select count(*) from dove_si_paga)
           || '/' || (select count(*) from adesione) || '/' || (select count(*) from fatto) as r`,
      )
    ).rows[0]?.r;
  test.each<[string, Chi, string, Esito]>([
    ["Luca, che è in affitto", "inquilino" as const, LUCA, "entra al lavoro" as const],
    ["Marta, per chi non ha l'account", "proprietario" as const, ID_SENZA_ACCOUNT, "entra al lavoro" as const],
    ["nessuno", "nessuno" as const, LUCA, "entra al lavoro" as const],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, LUCA, "non trovata" as const],
    ["l'operatrice di un'altra agenzia, per chi non ha l'account", "operatrice di un'altra agenzia" as const, ID_SENZA_ACCOUNT, "non trovata" as const],
    ...ALTRI_CLIENTI.map((c): [string, Chi, string, Esito] => [c, c, LUCA, EL]),
  ])("%s non crea account e non segna niente dell'inquilino", async (_chi, chi, perChi, atteso) => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina della persona");
    const prima = await alBanco();
    const messaggi = messaggiFinti().length;
    const moduliInviati: Record<string, string>[] = [
      { intento: "account-codice", recapito: "333 555 0100", documento: "si" },
      { intento: "account-crea", codice: "123456" },
      { intento: "dove-si-paga-consegna", casa: ID_DA_ATTIVARE },
      { intento: "adesione-inquilino-firma", casa: ID_DA_ATTIVARE },
    ];
    for (const modulo of moduliInviati) {
      const { esito } = await esitoDi(() =>
        action({ request: richiesta(`/lavoro/persone/${perChi}`, chi, modulo), params: { persona: perChi }, context: {} }),
      );
      expect(esito, modulo.intento).toBe(atteso);
    }
    expect(await alBanco()).toEqual(prima);
    expect(messaggiFinti()).toHaveLength(messaggi);
  });

  // Sessione 5b: l'incasso lo registra solo l'operatore della sua agenzia, dalle pagine di Connetto. Per ultima Sara, con lo
  // stesso modulo, due volte: un incasso solo, così si vede che il modulo delle altre prove era giusto. Dicembre apre anche i
  // mesi prima, dal febbraio 2024.
  // Dalla 7b lo stesso per il bonifico, dal suo indirizzo: è lo stesso incasso, con un altro mezzo.
  test.each(["incasso", "bonifico"])("nessun cliente, e nessuno di un'altra agenzia o da un altro sito, registra un %s; Sara sì, una volta sola", async (quale) => {
    const action = moduli.get(pagine.find((p) => p.percorso === `/lavoro/persone/:persona/${quale}`)?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina dell'incasso");
    const incassi = async () =>
      (
        await prova.pool.query<{ r: string }>(
          `select (select count(*) from incasso where giorno >= '2026-12-01') || '/' || (select count(*) from parte_dell_incasso p join incasso i on i.id = p.incasso_id where i.giorno >= '2026-12-01') || '/' || (select count(*) from ricevuta where anno >= 2026)
             || '/' || (select count(*) from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id where r.anno >= 2026)
             || '/' || (select count(*) from fatto where tipo = 'incasso-registrato') || '/' || (select count(*) from canone_del_mese where locazione_id = $1) as r`,
          [ID_LOCAZIONE_IN_CORSO],
        )
      ).rows[0]?.r;
    const [mese] = (
      await prova.pool.query<{ dovuto: number }>("select canone + oneri as dovuto from locazione where id = $1", [ID_LOCAZIONE_IN_CORSO])
    ).rows;
    const indirizzo = `/lavoro/persone/${LUCA}/${quale}?casa=${ID_TIGLI}&modulo=${ID_MODULO}`;
    const modulo = { mesi: `2026-12-01/${String(mese?.dovuto)}`, importo: String((mese?.dovuto ?? 0) / 100), arrivato: "2026-12-14" };
    const manda = (r: Request) => esitoDi(() => action({ request: r, params: { persona: LUCA }, context: {} }));
    const prima = await incassi();
    // Al banco e con una ricevuta di carta (sessione 5e): la risposta è la stessa.
    for (const chi of CHI.filter((c) => c !== "operatore")) {
      for (const m of [modulo, { ...modulo, "di-carta": "si", giorno: "2026-12-14", numero: "12", blocchetto: "" }]) {
        expect((await manda(richiesta(indirizzo, chi, m))).esito, chi).toBe(chi === "operatrice di un'altra agenzia" ? NT : EL);
      }
    }
    const daFuori = new Request(richiesta(indirizzo, "operatore", modulo), { headers: { cookie: cookie.get("operatore") ?? "", origin: "https://altrove.esempio" } });
    await expect(manda(daFuori)).rejects.toThrow("risposta 403");
    expect(await incassi()).toBe(prima);

    try {
      for (const volta of ["la prima", "la seconda"]) {
        const { esito, dati } = await manda(richiesta(indirizzo, "operatore", modulo));
        expect([esito, dati], volta).toEqual([P, expect.any(Response)]);
        // Lo stesso indirizzo, che adesso mostra la conferma e la ricevuta.
        expect((dati as Response).headers.get("location")).toBe(indirizzo);
        expect(await incassi()).toBe("1/1/1/2/1/35");
      }
    } finally {
      await prova.pool.query(`begin; set local session_replication_role = replica;
        delete from fatto where tipo = 'incasso-registrato'; delete from file_della_ricevuta where ricevuta_id in (select id from ricevuta where anno >= 2026);
        delete from ricevuta where anno >= 2026; delete from serie_delle_ricevute; delete from parte_dell_incasso where incasso_id in (select id from incasso where giorno >= '2026-12-01');
        delete from incasso where giorno >= '2026-12-01'; delete from riga_del_canone where canone_del_mese_id in (select id from canone_del_mese where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and mese >= '2026-12-01');
        delete from canone_del_mese where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and mese >= '2026-12-01'; commit`);
    }
  });

  // Sessione 7f: i soldi arrivati a Marta li scrive solo l'operatore della sua agenzia; nemmeno Marta, da qui. Per ultima Sara, due volte.
  test("nessun cliente, e nessuno di un'altra agenzia o da un altro sito, scrive i soldi arrivati a Marta da questa pagina; Sara sì, una volta sola", async () => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/case/:casa/arrivo")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina dei soldi arrivati");
    const aMano = (testo: string) => prova.pool.query(`begin; set local session_replication_role = replica; ${testo}; commit`);
    const arrivi = async () => (await prova.pool.query<{ r: string }>("select (select count(*) from arrivo) || '/' || (select count(*) from parte_dell_incasso where arrivo_id is not null) || '/' || (select count(*) from fatto where tipo = 'arrivo-registrato') as r")).rows[0]?.r;
    const incarico = (await prova.pool.query<{ prima: string; versione: string }>("select to_json(i)::text as prima, versione::text from incarico i where casa_id = $1 order by versione desc limit 1", [ID_TIGLI])).rows[0];
    const quanto = (await prova.pool.query<{ dovuto: number }>("select canone + oneri as dovuto from locazione where id = $1", [ID_LOCAZIONE_IN_CORSO])).rows[0]?.dovuto ?? 0;
    const campi = { mesi: `2026-12-01/${String(quanto)}`, quanto: "tutto", incarico: incarico?.versione ?? "", base: "estratto-conto", accreditato: "2026-12-14", "altri-soldi": ID_BONIFICO };
    // Il bonifico di ƎE a Marta qui è scritto nel giorno della storia: potrebbero essere quei soldi, e senza dire che sono altri non si registra.
    const senzaDirlo = { ...campi, "altri-soldi": "" };
    const manda = (r: Request) => esitoDi(() => action({ request: r, params: { casa: ID_TIGLI }, context: {} }));
    await aMano(`update incarico set dove_paga = 'bonifico-proprietario', compenso_trattenuto = null, compenso_come = null, compenso_valore = null, compenso_iva = null, termine_giorni = null, numero_visibile = false where casa_id = '${ID_TIGLI}'`);
    try {
      const prima = await arrivi();
      for (const chi of CHI.filter((c) => c !== "operatore")) expect((await manda(richiesta(L_ARRIVO({}), chi, campi))).esito, chi).toBe(chi === "operatrice di un'altra agenzia" ? NT : EL);
      const daFuori = new Request(richiesta(L_ARRIVO({}), "operatore", campi), { headers: { cookie: cookie.get("operatore") ?? "", origin: "https://altrove.esempio" } });
      await expect(manda(daFuori)).rejects.toThrow("risposta 403");
      expect(await arrivi()).toBe(prima);
      expect((await manda(richiesta(L_ARRIVO({}), "operatore", senzaDirlo))).dati).toMatchObject({ data: { esito: "altri-soldi" } });
      expect(await arrivi()).toBe(prima);
      for (const volta of ["la prima", "la seconda"]) {
        const { esito, dati } = await manda(richiesta(L_ARRIVO({}), "operatore", campi));
        expect([esito, dati instanceof Response ? dati.headers.get("location") : dati], volta).toEqual([P, L_ARRIVO({})]);
        expect(await arrivi()).toBe("1/1/1");
      }
    } finally {
      await aMano(`delete from fatto where tipo = 'arrivo-registrato'; delete from parte_dell_incasso where arrivo_id is not null; delete from risposta_alla_contabile; delete from arrivo;
        delete from riga_del_canone where canone_del_mese_id in (select id from canone_del_mese where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and mese >= '2026-12-01');
        delete from canone_del_mese where locazione_id = '${ID_LOCAZIONE_IN_CORSO}' and mese >= '2026-12-01';
        update incarico i set dove_paga = v.dove_paga, compenso_trattenuto = v.compenso_trattenuto, compenso_come = v.compenso_come, compenso_valore = v.compenso_valore, compenso_iva = v.compenso_iva, termine_giorni = v.termine_giorni, numero_visibile = v.numero_visibile
          from json_populate_record(null::incarico, '${(incarico?.prima ?? "").replaceAll("'", "''")}') v where i.id = v.id`);
    }
  });

  // Sessione 6b: la consegna la registra solo l'operatore della sua agenzia, dalle pagine di Connetto. Per ultima Sara, con lo
  // stesso modulo, due volte: una consegna sola.
  test("nessun cliente, e nessuno di un'altra agenzia o da un altro sito, registra una consegna; Sara sì, una volta sola", async () => {
    const { action, loader } = moduli.get(pagine.find((p) => p.percorso === "/lavoro/case/:casa/consegna")?.file ?? "") ?? {};
    const { action: anteprima } = moduli.get(pagine.find((p) => p.percorso === "/lavoro/case/:casa/consegna/anteprima")?.file ?? "") ?? {};
    if (!action || !loader || !anteprima) throw new Error("manca l'invio della pagina della consegna");
    const quante = async () =>
      (await prova.pool.query<{ r: string }>(`select (select count(*) from consegna) || '/' || (select count(*) from fatto where tipo = 'consegna-registrata') || '/' || (select count(*) from incasso where consegna_id is null)
        || '/' || (select count(*) from ricevuta where consegna_id is not null) || '/' || (select count(*) from file_della_ricevuta f join ricevuta r on r.id = f.ricevuta_id where r.consegna_id is not null) as r`)).rows[0]?.r;
    const indirizzo = `/lavoro/case/${ID_TIGLI}/consegna?modulo=${ID_MODULO}`;
    const params = { casa: ID_TIGLI };
    const { dati } = await esitoDi(() => loader({ request: richiesta(indirizzo, "operatore"), params, context: {} }));
    const { daConsegnare } = (dati as { data: { daConsegnare: DaConsegnare } }).data;
    const [incasso] = daConsegnare.incassi.filter((i) => i.id === RICEVUTA_A_CAVALLO).map((i) => i.id);
    const { visto } = ilRiepilogo(daConsegnare, { incassi: [incasso ?? ""], correzioni: {} });
    const modulo = { incassi: incasso ?? "", visto, fattura: "12/2025" };
    const manda = (r: Request) => esitoDi(() => action({ request: r, params, context: {} }));
    const prima = await quante();
    for (const chi of CHI.filter((c) => c !== "operatore"))
      expect((await manda(richiesta(indirizzo, chi, modulo))).esito, chi).toBe(chi === "operatrice di un'altra agenzia" ? NT : EL);
    const daFuori = new Request(richiesta(indirizzo, "operatore", modulo), { headers: { cookie: cookie.get("operatore") ?? "", origin: "https://altrove.esempio" } });
    await expect(manda(daFuori)).rejects.toThrow("risposta 403");
    // L'anteprima del foglio (sessione 6c) con gli stessi campi: la vede solo Sara, e non registra niente.
    const indirizzoDellAnteprima = `/lavoro/case/${ID_TIGLI}/consegna/anteprima`;
    const guarda = (chi: Chi, campi: Record<string, string>) => esitoDi(() => anteprima({ request: richiesta(indirizzoDellAnteprima, chi, campi), params, context: {} }));
    for (const chi of CHI.filter((c) => c !== "operatore")) expect((await guarda(chi, modulo)).esito, chi).toBe(chi === "operatrice di un'altra agenzia" ? NT : NE);
    const foglioDaFuori = new Request(richiesta(indirizzoDellAnteprima, "operatore", modulo), { headers: { cookie: cookie.get("operatore") ?? "", origin: "https://altrove.esempio" } });
    await expect(esitoDi(() => anteprima({ request: foglioDaFuori, params, context: {} }))).rejects.toThrow("risposta 403");
    const foglio = (await guarda("operatore", modulo)).dati as Response;
    expect(Object.fromEntries(foglio.headers)).toEqual({ "cache-control": "no-store", "x-content-type-options": "nosniff", "content-type": "image/png" });
    expect(Buffer.from(await foglio.arrayBuffer()).subarray(0, 4).toString("latin1")).toBe("\x89PNG");
    // Quello che non si registra non ha un foglio.
    expect((await guarda("operatore", { ...modulo, fattura: "" })).esito).toBe(NT);
    expect((await guarda("operatore", { ...modulo, visto: "1/1" })).esito).toBe(NT);
    expect(await quante()).toBe(prima);
    try {
      for (const volta of ["la prima", "la seconda"]) {
        const { esito, dati: risposta } = await manda(richiesta(indirizzo, "operatore", modulo));
        expect([esito, risposta], volta).toEqual([P, expect.any(Response)]);
        expect((risposta as Response).headers.get("location")).toBe(indirizzo);
        expect(await quante()).toBe("3/1/3/3/6");
      }
    } finally {
      await prova.pool.query(`begin; set local session_replication_role = replica;
        delete from fatto where tipo = 'consegna-registrata'; update incasso set consegna_id = null where consegna_id = '${ID_MODULO}';
        delete from file_della_ricevuta where ricevuta_id in (select id from ricevuta where consegna_id = '${ID_MODULO}'); delete from ricevuta where consegna_id = '${ID_MODULO}';
        delete from serie_delle_ricevute where di = 'consegna';
        delete from parte_della_consegna where consegna_id = '${ID_MODULO}'; delete from consegna where id = '${ID_MODULO}'; commit`);
    }
  });

  // Sessione 6e: il primo file che entra da fuori. Lo carica solo l'operatore della casa, dalle pagine di Connetto; il corpo è il
  // file, e un rifiuto dice che cosa serve.
  test("nessun cliente, e nessuno di un'altra agenzia o da un altro sito, carica una contabile; Sara sì, e una foto da sola, senza prepararla, no", async () => {
    const { action } = moduli.get(pagine.find((p) => p.percorso === "/lavoro/case/:casa/consegna/contabile")?.file ?? "") ?? {};
    if (!action) throw new Error("manca il caricamento della contabile");
    const quante = async () => (await prova.pool.query<{ n: number }>("select count(*)::int as n from contabile_della_consegna")).rows[0]?.n;
    const carica = (chi: Chi, file: Buffer, { origine = ORIGINE, casa = ID_TIGLI } = {}) =>
      esitoDi(() =>
        action({
          request: new Request(`${ORIGINE}/lavoro/case/${casa}/consegna/contabile`, { method: "POST", headers: { cookie: cookie.get(chi) ?? "", origin: origine }, body: new Uint8Array(file) }),
          params: { casa },
          context: {},
        }),
      );
    for (const chi of CHI.filter((c) => c !== "operatore")) expect((await carica(chi, PDF_PICCOLO)).esito, chi).toBe(chi === "operatrice di un'altra agenzia" ? NT : NE);
    await expect(carica("operatore", PDF_PICCOLO, { origine: "https://altrove.esempio" })).rejects.toThrow("risposta 403");
    expect((await carica("operatore", PDF_PICCOLO, { casa: ID_CHE_NON_ESISTE })).esito).toBe(NT);
    const no = (await carica("operatore", UNA_FOTO)).dati as Response;
    expect([no.status, no.headers.get("cache-control"), await no.json()]).toEqual([422, "no-store", { rifiuto: expect.stringContaining("Serve il PDF della banca") as string }]);
    expect(await quante()).toBe(1);
    const si = (await carica("operatore", PDF_PICCOLO)).dati as Response;
    expect([si.status, si.headers.get("cache-control"), await si.json()]).toEqual([200, "no-store", { id: expect.stringMatching(/^[0-9a-f-]{36}$/) as string, avviso: expect.stringContaining("Via dei Tigli 14") as string }]);
    expect(await quante()).toBe(2);
  });

  // Come per l'adesione: «avviso» arriva dall'indirizzo e non aggiunge niente se non è un esito del messaggio.
  test.each(["constructor", "toString", "__proto__", "boh"])("la conferma dell'account e dell'adesione da inquilino ignora avviso=%s", async (avviso) => {
    const loader = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.loader;
    if (!loader) throw new Error("manca la pagina della persona");
    for (const [persona, fatto, forma] of [
      [MARTA, "account-creato", /^Account creato: Marta entra con un codice all'email [^ ]+\.$/],
      [LUCA, "adesione-inquilino-firmata", /^Adesione di Luca [^ ]+ firmata: è gratuita e vale per le sue case in affitto\.$/],
    ] as const) {
      const indirizzo = `/lavoro/persone/${persona}?fatto=${fatto}&avviso=${avviso}`;
      const { dati } = await esitoDi(() => loader({ request: richiesta(indirizzo, "operatore"), params: { persona }, context: {} }));
      const conferma = (dati as { conferma: string | null }).conferma;
      expect(conferma).toMatch(forma);
      expect(conferma).not.toMatch(/function|native|\[object/);
    }
  });

  // Sessione 2-bis c: il cambio di rappresentante lo fa solo l'operatore della sua agenzia. Andrea, che la rappresenta,
  // Giulia, che la rappresentava, e Paola, di un'altra agenzia, non cambiano niente.
  const rappresentanze = async () =>
    (await prova.pool.query<{ r: string }>("select string_agg(persona_id::text || coalesce(al::text, '-'), ',' order by dal) as r from rappresentante")).rows[0]?.r;
  test.each([
    ["Andrea, rappresentante di oggi", "rappresentante di oggi" as const, "entra al lavoro" as const],
    ["Giulia, che la rappresentava", "ex rappresentante" as const, "entra al lavoro" as const],
    ["nessuno", "nessuno" as const, "entra al lavoro" as const],
    ["l'operatrice di un'altra agenzia", "operatrice di un'altra agenzia" as const, "non trovata" as const],
  ])("%s non cambia il rappresentante della Glicini e non la chiude", async (_chi, chi, atteso) => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/societa/:societa")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della pagina della società");
    const prima = { rappresentanze: await rappresentanze(), fatti: await fatti() };
    const moduliInviati: Record<string, string>[] = [
      { intento: "rappresentante", persona: ID_GIULIA, dal: "15/12/2026", documento: "visura-camerale", nota: "", documentoDel: "15/12/2026" },
      { intento: "fine-rappresentanza", dal: "15/12/2026" },
    ];
    for (const modulo of moduliInviati) {
      const { esito } = await esitoDi(() =>
        action({ request: richiesta(`/lavoro/societa/${ID_SOCIETA}`, chi, modulo), params: { societa: ID_SOCIETA }, context: {} }),
      );
      expect(esito, modulo.intento).toBe(atteso);
    }
    expect({ rappresentanze: await rappresentanze(), fatti: await fatti() }).toEqual(prima);
  });

  test("un cliente non cerca fra le persone e non svuota gli «Aperti di recente» di chi lavora", async () => {
    const action = moduli.get(pagine.find((p) => p.percorso === "/lavoro/cerca")?.file ?? "")?.action;
    if (!action) throw new Error("manca l'invio della ricerca");
    // Con un nome, e con il codice di una tessera vera (pezzo 4): nessuno che non lavori in agenzia, neanche il suo titolare.
    const { rows } = await prova.pool.query<{ codice: string }>("select codice from tessera order by codice limit 1");
    expect(rows).toHaveLength(1);
    for (const chi of CHI.filter((c) => !DI_LAVORO.includes(c))) {
      for (const q of ["Ferri", rows[0]?.codice ?? ""]) {
        const { esito, dati } = await esitoDi(() => action({ request: richiesta("/lavoro/cerca", chi, { q }), params: {}, context: {} }));
        expect([esito, dati], `${chi}, ${q}`).toEqual([EL, "/lavoro/entra?torna=%2Flavoro%2Fcerca"]);
      }
    }
    const richiestaSvuota = richiesta("/lavoro/cerca", "inquilino", { intento: "svuota" });
    expect((await esitoDi(() => action({ request: richiestaSvuota, params: {}, context: {} }))).esito).toBe(EL);
  });

  test("Sara non esce dallo spazio di lavoro con l'«Esci» dei clienti, né Luca con quello di lavoro", async () => {
    const profilo = moduli.get(pagine.find((p) => p.percorso === "/profilo")?.file ?? "")?.action;
    const benvenuto = moduli.get(pagine.find((p) => p.percorso === "/benvenuto")?.file ?? "")?.action;
    const oggi = moduli.get(pagine.find((p) => p.percorso === "/lavoro")?.file ?? "")?.action;
    const sessioni = async () => Number((await prova.pool.query<{ n: string }>("select count(*) as n from sessione")).rows[0]?.n);
    const prima = await sessioni();
    for (const intento of ["esci", "esci-da-tutti"]) {
      expect((await esitoDi(() => profilo?.({ request: richiesta("/profilo", "operatore", { intento }), params: {}, context: {} }))).esito).toBe(E);
      expect((await esitoDi(() => profilo?.({ request: richiesta("/profilo", "nessuno", { intento }), params: {}, context: {} }))).esito).toBe(E);
    }
    expect((await esitoDi(() => benvenuto?.({ request: richiesta("/benvenuto", "operatore", {}), params: {}, context: {} }))).esito).toBe(E);
    expect((await esitoDi(() => oggi?.({ request: richiesta("/lavoro", "inquilino", {}), params: {}, context: {} }))).esito).toBe(EL);
    expect(await sessioni()).toBe(prima);
  });
});

describe("una persona ferma non vede niente, nemmeno con una sessione rimasta aperta", () => {
  test("Luca fermato a mano nel database, con la sessione ancora lì: ogni pagina lo tratta come nessuno", async () => {
    // «Ferma l'accesso» chiude le sessioni nella stessa transazione: qui si salta apposta, per provare che il guardiano
    // guarda anche il fermo e non solo la sessione.
    await prova.pool.query("update account set fermato_il = now() where persona_id = $1", [persona("inquilino").id]);
    try {
      for (const [percorso, indirizzi] of Object.entries(ATTESI)) {
        const pagina = pagine.find((p) => p.percorso === percorso);
        const loader = pagina && moduli.get(pagina.file)?.loader;
        if (!loader) continue;
        for (const [indirizzo, esiti] of indirizzi) {
          const { esito } = await esitoDi(() =>
            loader({ request: richiesta(indirizzo, "inquilino"), params: parametri(percorso, indirizzo), context: {} }),
          );
          expect(esito, indirizzo).toBe(esiti[0]);
        }
      }
    } finally {
      await prova.pool.query("update account set fermato_il = null where persona_id = $1", [persona("inquilino").id]);
    }
  });
});

// Dopo il «Ricevuto» c'è un file in più, la ricevuta com'era prima (sessione 6e). In fondo al file perché le prove sopra leggono
// la consegna ancora da confermare; la conferma si scrive a mano, come quella consegna.
describe("la ricevuta di prima del «Ricevuto» (fine del pezzo 6)", () => {
  test("si apre solo a chi lavora nella sua agenzia, come gli altri file", async () => {
    await prova.pool.query(`begin; set local session_replication_role = replica;
      insert into conferma_della_consegna (consegna_id, persona_id) values ('${ID_BONIFICO}', '${MARTA}');
      insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) values ('${RICEVUTA_DEL_BONIFICO}', 'confermata', '%PDF-1.7 confermata'); commit`);
    const loader = moduli.get(pagine.find((p) => p.percorso === "/lavoro/ricevute/:ricevuta/:file")?.file ?? "")?.loader;
    for (const file of ["ricevuta-inviata.pdf", "ricevuta.pdf", "contabile.pdf"]) {
      const indirizzo = `/lavoro/ricevute/${RICEVUTA_DEL_BONIFICO}/${file}`;
      const visti = new Map<Chi, Esito>();
      for (const chi of CHI) {
        visti.set(chi, (await esitoDi(() => loader?.({ request: richiesta(indirizzo, chi), params: { ricevuta: RICEVUTA_DEL_BONIFICO, file }, context: {} }))).esito);
      }
      expect(Object.fromEntries(visti), file).toEqual(Object.fromEntries(CHI.map((chi) => [chi, chi === "operatore" ? P : DI_LAVORO.includes(chi) ? NT : EL])));
    }
  });
});

// Gli stessi tre IBAN inventati cercati in tutto quello che ogni pagina manda, dati nascosti compresi, aperta con l'indirizzo scritto a mano
// da ognuna delle 13 persone (sessione 7d; PRODUCT.md §10.7, «dentro luogo del pagamento», e §12, 26/12/2026). Fuori dalle pagine dette
// qui non ci devono essere: né nel quaderno, né in «Registrato oggi», nella ricerca, negli indirizzi, nei titoli o nei registri del server.
describe("chi legge l'IBAN, e da dove (sessione 7d)", () => {
  const DI_MARTA = ibanInventato("MARTA");
  const DELLA_GLICINI = ibanInventato("GLICINI");
  const DI_EE = ibanInventato("CONTODIEE");
  const NUOVO_DI_MARTA = ibanInventato("MARTADUE");
  const TUTTI = { Marta: DI_MARTA, Glicini: DELLA_GLICINI, "ƎE": DI_EE } as const;
  const SARA = persona("operatore").id;
  const senzaSpazi = (testo: string) => testo.replace(/[\s\u00a0]+/g, "").toUpperCase();
  const registri: string[] = [];

  // Con il bonifico al proprietario ƎE non trattiene il compenso e non ha un termine per consegnare.
  const doveSiPaga = (casa: string, dove: string) =>
    prova.pool.query(`begin; set local session_replication_role = replica; update incarico set dove_paga = '${dove}', compenso_come = null, compenso_valore = null, compenso_iva = null,
      ${dove === "bonifico-proprietario" ? "compenso_trattenuto = null, termine_giorni = null, numero_visibile = false" : "compenso_trattenuto = false, termine_giorni = 10, numero_visibile = null"} where casa_id = '${casa}'; commit`);

  // Tutto quello che una pagina manda a chi la apre: i dati, un file, dove rimanda, il titolo.
  async function mandato(modulo: Modulo & { meta?: (a: { loaderData: unknown }) => unknown }, percorso: string, indirizzo: string, chi: Chi) {
    const { dati } = await esitoDi(() => modulo.loader?.({ request: richiesta(indirizzo, chi), params: parametri(percorso, indirizzo), context: {} }));
    if (dati instanceof Response) return `${await dati.clone().text()} ${JSON.stringify([...dati.headers])}`;
    const loaderData = dati && typeof dati === "object" && "data" in dati && "init" in dati ? dati.data : dati;
    const titolo = JSON.stringify(loaderData && typeof loaderData === "object" ? (modulo.meta?.({ loaderData }) ?? null) : null);
    for (const iban of [...Object.values(TUTTI), NUOVO_DI_MARTA]) expect(senzaSpazi(titolo), `il titolo di ${indirizzo}`).not.toContain(iban);
    return JSON.stringify(dati ?? null);
  }
  async function ciSiLegge(quali: Record<string, string> = TUTTI) {
    const visti: Record<string, string[]> = {};
    for (const [percorso, indirizzi] of Object.entries(ATTESI)) {
      const modulo = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "");
      if (!modulo?.loader) continue;
      for (const [indirizzo] of indirizzi)
        for (const chi of CHI) {
          const tutto = senzaSpazi(await mandato(modulo, percorso, indirizzo, chi));
          for (const [di, iban] of Object.entries(quali)) if (tutto.includes(iban)) (visti[`${di}: ${chi}`] ??= []).push(indirizzo);
        }
    }
    return visti;
  }

  beforeAll(async () => {
    for (const come of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, come).mockImplementation((...cose) => void registri.push(cose.map(String).join(" ")));
    await contoInventato(prova.pool, ID_AGENZIA, { persona: MARTA }, { iban: DI_MARTA, intestatario: "Marta Ferri", giorno: "2026-12-10", da: SARA });
    await contoInventato(prova.pool, ID_AGENZIA, { societa: ID_GLICINI, davanti: ID_ANDREA }, { iban: DELLA_GLICINI, intestatario: "Glicini Immobiliare S.r.l.", giorno: "2026-12-14", da: SARA });
    await contoInventato(prova.pool, ID_AGENZIA, "ƎE", { iban: DI_EE, intestatario: "ƎE Gestioni", giorno: "2026-12-10", da: SARA });
  });
  afterAll(() => {
    vi.restoreAllMocks();
  });

  const LA_CASA = [`/casa`, `/casa/${ID_TIGLI}`, `/casa/${ID_TIGLI}?come=proprietario`, ...IL_RICEVUTO_A_MANO.map((q) => `/casa/${ID_TIGLI}${q}`)];
  // Sara lo legge dove le serve: nella pagina di chi riceve i soldi, e sul foglio da consegnare a chi paga lì.
  const LA_PAGINA_DI_MARTA = ["", "?foglio=preferenza&casa=" + ID_TIGLI, "?foglio=conto", "?foglio=conto&cambiato=1", "?fatto=conto-cambiato", "?foglio=account"].map((q) => `/lavoro/persone/${MARTA}${q}`);
  const LA_PAGINA_DELLA_GLICINI = ["", "?foglio=modifica", "?foglio=rappresentante", "?foglio=fine-rappresentanza", "?foglio=conto", "?fatto=conto-cambiato"].map((q) => `/lavoro/societa/${ID_GLICINI}${q}`);
  // «Registra la consegna», dove manda i soldi incassati: non nelle consegne già registrate.
  const LA_CONSEGNA = (casa: string, ...moduli: string[]) => moduli.map((m) => `/lavoro/case/${casa}/consegna?modulo=${m}`);
  const PER_MARTA = [...LA_PAGINA_DI_MARTA, ...LA_CONSEGNA(ID_TIGLI, ID_MODULO)];
  const PER_LA_GLICINI = [...LA_PAGINA_DELLA_GLICINI, ...LA_CONSEGNA(ID_GLICINI_8, ID_CONSEGNA)];
  const IL_FOGLIO_DI_LUCA = `/lavoro/persone/${LUCA}/dove-si-paga?casa=${ID_TIGLI}`;
  const IL_FOGLIO_DI_DAVIDE = `/lavoro/persone/${DAVIDE}/dove-si-paga?casa=${ID_GLICINI_8}`;

  test.each<[string, string, string, Record<string, string[]>]>([
    [
      "in Via dei Tigli si paga in agenzia, in Via dei Glicini a ƎE",
      "agenzia",
      "bonifico-ee",
      { "Marta: operatore": PER_MARTA, "Glicini: operatore": PER_LA_GLICINI, "ƎE: operatore": [IL_FOGLIO_DI_DAVIDE] },
    ],
    [
      "in Via dei Tigli si paga a Marta, in Via dei Glicini alla società",
      "bonifico-proprietario",
      "bonifico-proprietario",
      {
        "Marta: inquilino": LA_CASA,
        "Marta: coinquilino": LA_CASA,
        "Marta: operatore": [...PER_MARTA, IL_FOGLIO_DI_LUCA],
        "Glicini: operatore": [...PER_LA_GLICINI, IL_FOGLIO_DI_DAVIDE],
      },
    ],
    [
      "in Via dei Tigli si paga a ƎE",
      "bonifico-ee",
      "bonifico-ee",
      {
        "ƎE: inquilino": LA_CASA,
        "ƎE: coinquilino": LA_CASA,
        "Marta: operatore": PER_MARTA,
        "Glicini: operatore": PER_LA_GLICINI,
        "ƎE: operatore": [IL_FOGLIO_DI_LUCA, IL_FOGLIO_DI_DAVIDE],
      },
    ],
  ])(
    "%s: solo loro, solo lì",
    async (_caso, tigli, glicini, attesi) => {
      await doveSiPaga(ID_TIGLI, tigli);
      await doveSiPaga(ID_GLICINI_8, glicini);
      // Il suo conto Marta lo legge sempre nella sua casa, e Andrea quello della società che rappresenta oggi. Paolo mai. Andrea ha due case: «/casa»
      // è il loro elenco, senza i dati del conto.
      const voluti: Record<string, string[]> = { "Marta: proprietario": LA_CASA, "Glicini: rappresentante di oggi": [`/casa/${ID_GLICINI_8}`], ...attesi };
      const inOrdine = (r: Record<string, string[]>) => Object.fromEntries(Object.entries(r).map(([chi, dove]) => [chi, dove.toSorted()]));
      expect(inOrdine(await ciSiLegge())).toEqual(inOrdine(voluti));
    },
    60_000,
  );

  // La contabile dice i conti di chi paga e di chi riceve (sessione 7h): il file esce solo dalla sua strada, e il suo numero lo legge solo chi la
  // può aprire. Né Anna, né Paolo, né un'altra pagina di ƎE.
  test("la contabile di Luca: il file solo dalla sua strada, il numero solo a chi la può aprire", async () => {
    await doveSiPaga(ID_TIGLI, "bonifico-proprietario");
    const letti = await ciSiLegge({ file: SEGNO_DELLA_CONTABILE, nuova: CONTABILE_DI_LUCA.toUpperCase(), prima: CONTABILE_DI_PRIMA.toUpperCase() });
    // Chi scrive un numero nell'indirizzo lo ritrova dove la pagina lo rimanda: conta solo dove Connetto lo dice da sé.
    for (const [chi, dove] of Object.entries(letti)) if (!chi.startsWith("file")) letti[chi] = dove.filter((x) => !x.includes(CONTABILE_DI_LUCA) && !x.includes(CONTABILE_DI_PRIMA));
    const chiLegge = (quale: string) => Object.entries(letti).flatMap(([chi, dove]) => (chi.startsWith(quale) && dove.length > 0 ? [chi.slice(quale.length + 2)] : [])).sort();
    const file = (...quali: string[]) => quali.map((id) => `/contabili/${id}/contabile.pdf`);
    expect(letti["file: proprietario"]).toEqual(file(CONTABILE_DI_LUCA));
    expect(letti["file: inquilino"]).toEqual(file(CONTABILE_DI_LUCA, CONTABILE_DI_PRIMA));
    expect(letti["file: operatore"]).toEqual(file(CONTABILE_DI_LUCA, CONTABILE_DI_PRIMA, CONTABILE_DI_MARCO, CONTABILE_DI_DAVIDE, CONTABILE_DI_STUDIO_VERDI).map((x) => `/lavoro${x}`));
    expect(chiLegge("file")).toEqual(["ex inquilino", "inquilino", "operatore", "proprietario", "rappresentante della società ex inquilina", "rappresentante di oggi"]);
    expect(chiLegge("nuova")).toEqual(["inquilino", "operatore", "proprietario"]);
    expect(chiLegge("prima")).toEqual(["inquilino", "operatore"]);
    // A Sara i collegamenti li dà la scheda della casa, e basta: non la coda, non «Oggi», non «Soldi arrivati a…».
    expect(new Set(letti["nuova: operatore"]?.map((x) => x.split("?")[0]))).toEqual(new Set([`/lavoro/case/${ID_TIGLI}`]));
  }, 60_000);

  test("chi manda la contabile: solo chi abita la casa oggi, e solo dal suo sito; il file di un altro non si legge nemmeno", async () => {
    await doveSiPaga(ID_TIGLI, "bonifico-proprietario");
    const { action } = moduli.get(pagine.find((p) => p.percorso === "/casa/:casa/contabile/file")?.file ?? "") ?? {};
    if (!action) throw new Error("manca l'invio della contabile");
    const quante = async () => (await prova.pool.query<{ n: number }>("select count(*)::int as n from contabile_di_chi_abita")).rows[0]?.n;
    const prima = (await quante()) ?? 0;
    // Il mese più vecchio ancora aperto, come lo propone la pagina.
    const dentro = moduli.get(pagine.find((p) => p.percorso === "/casa/:casa/contabile")?.file ?? "")?.loader;
    const { dati } = await esitoDi(() => dentro?.({ request: richiesta(`/casa/${ID_TIGLI}/contabile?modulo=${ID_MODULO}`, "coinquilino"), params: { casa: ID_TIGLI }, context: {} }));
    const mesi = (dati as { data: { scelte: { aId: string; mesi: string[] }[] } }).data.scelte.find((x) => x.aId === MARTA)?.mesi[0] ?? "";
    expect(mesi).toMatch(/^\d{4}-\d\d-01$/);
    const manda = (chi: Chi, modulo: string, { origine = ORIGINE, casa = ID_TIGLI, sostituisce = "" } = {}) =>
      esitoDi(() =>
        action({
          request: new Request(`${ORIGINE}/casa/${casa}/contabile/file?modulo=${modulo}&a=${MARTA}&mesi=${mesi}${sostituisce && `&sostituisce=${sostituisce}`}`, { method: "POST", headers: { cookie: cookie.get(chi) ?? "", origin: origine }, body: new Uint8Array(PDF_PICCOLO) }),
          params: { casa },
          context: {},
        }),
      );
    const visti: Record<string, Esito> = {};
    for (const chi of CHI.filter((c) => c !== "inquilino" && c !== "coinquilino")) visti[chi] = (await manda(chi, ID_MODULO)).esito;
    expect(visti).toEqual(Object.fromEntries(CHI.flatMap((chi) => (chi === "inquilino" || chi === "coinquilino" ? [] : [[chi, chi === "nessuno" || DI_LAVORO.includes(chi) ? E : NT]]))));
    await expect(manda("inquilino", ID_MODULO, { origine: "https://altrove.esempio" })).rejects.toThrow("risposta 403");
    for (const casa of [ID_GLICINI_8, ID_DA_ATTIVARE, ID_CHE_NON_ESISTE]) expect((await manda("inquilino", ID_MODULO, { casa })).esito).toBe(NT);
    // Anna non cambia quella di Luca, e non sa se c'è.
    expect((await manda("coinquilino", ID_MODULO, { sostituisce: CONTABILE_DI_LUCA })).esito).toBe(NT);
    expect((await manda("coinquilino", ID_MODULO, { sostituisce: ID_CHE_NON_ESISTE })).esito).toBe(NT);
    expect(await quante()).toBe(prima);
    const si = (await manda("coinquilino", ID_MODULO)).dati as Response;
    expect([si.status, si.headers.get("cache-control"), await si.json()]).toEqual([200, "no-store", { esito: "registrato" }]);
    expect(await quante()).toBe(prima + 1);
  });

  // Sessione 7j: le foto di un foglio, prima che diventino una contabile. Hanno un numero, e chi lo scrive a mano nell'indirizzo non ottiene
  // niente: né chi abita con lui, né chi possiede la casa, né chi lavora in agenzia. Le stesse regole per quelle di Sara.
  test("le foto di un foglio: le manda chi può mandare quella contabile, e le unisce solo chi le ha mandate", async () => {
    await doveSiPaga(ID_TIGLI, "bonifico-proprietario");
    const foto = await unaFoto({ larga: 300, alta: 400 });
    const manda = (percorso: string, indirizzo: string, chi: Chi, corpo: Uint8Array | null, origine = ORIGINE) => {
      const { action } = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "") ?? {};
      if (!action) throw new Error(`manca ${percorso}`);
      const headers = { cookie: cookie.get(chi) ?? "", origin: origine, "content-length": String(corpo?.length ?? 0) };
      return esitoDi(() => action({ request: new Request(`${ORIGINE}${indirizzo}`, { method: "POST", headers, body: corpo && new Uint8Array(corpo) }), params: { casa: ID_TIGLI }, context: {} }));
    };
    const numeroDi = async ({ dati }: { dati: unknown }) => ((await (dati as Response).json()) as { id: string }).id;
    const quante = async () => (await prova.pool.query<{ n: number }>("select ((select count(*) from contabile_di_chi_abita) + (select count(*) from contabile_della_consegna))::int as n")).rows[0]?.n;
    const prima = await quante();
    const [DI_CHI_ABITA_QUI, DI_EE] = [["/casa/:casa/contabile/foto", `/casa/${ID_TIGLI}/contabile/foto`], ["/lavoro/case/:casa/consegna/contabile/foto", `/lavoro/case/${ID_TIGLI}/consegna/contabile/foto`]] as const;
    const daiClienti = (chi: Chi) => (chi === "nessuno" || DI_LAVORO.includes(chi) ? E : NT);
    const dalLavoro = (chi: Chi) => (chi === "operatrice di un'altra agenzia" ? NT : NE);
    for (const chi of CHI.filter((c) => c !== "inquilino" && c !== "coinquilino")) expect((await manda(...DI_CHI_ABITA_QUI, chi, foto)).esito, chi).toBe(daiClienti(chi));
    for (const chi of CHI.filter((c) => c !== "operatore")) expect((await manda(...DI_EE, chi, foto)).esito, chi).toBe(dalLavoro(chi));
    for (const [[percorso, indirizzo], chi] of [[DI_CHI_ABITA_QUI, "inquilino"], [DI_EE, "operatore"]] as const) await expect(manda(percorso, indirizzo, chi, foto, "https://altrove.esempio")).rejects.toThrow("risposta 403");
    const [diLuca, diSara] = [await numeroDi(await manda(...DI_CHI_ABITA_QUI, "inquilino", foto)), await numeroDi(await manda(...DI_EE, "operatore", foto))];

    // Il mese che la pagina propone a chi abita: per gli altri, che la pagina non ce l'hanno, quello di Luca.
    const { loader } = moduli.get(pagine.find((p) => p.percorso === "/casa/:casa/contabile")?.file ?? "") ?? {};
    const meseDi = async (chi: Chi) => {
      const { dati } = await esitoDi(() => loader?.({ request: richiesta(`/casa/${ID_TIGLI}/contabile?modulo=${crypto.randomUUID()}`, chi), params: { casa: ID_TIGLI }, context: {} }));
      return (dati as { data: { scelte: { aId: string; mesi: string[] }[] } }).data.scelte.find((x) => x.aId === MARTA)?.mesi[0] ?? "";
    };
    const mesi: Partial<Record<Chi, string>> = { inquilino: await meseDi("inquilino"), coinquilino: await meseDi("coinquilino") };
    const unisceComeChiAbita = (chi: Chi, id: string) => manda("/casa/:casa/contabile/file", `/casa/${ID_TIGLI}/contabile/file?modulo=${crypto.randomUUID()}&a=${MARTA}&mesi=${mesi[chi] ?? mesi.inquilino ?? ""}&foto=${id}`, chi, null);
    const unisceComeEE = (chi: Chi, id: string) => manda("/lavoro/case/:casa/consegna/contabile", `/lavoro/case/${ID_TIGLI}/consegna/contabile?foto=${id}`, chi, null);
    for (const chi of CHI) {
      for (const id of chi === "inquilino" ? [diSara] : [diLuca, diSara]) expect((await unisceComeChiAbita(chi, id)).esito, `${chi} come chi abita`).toBe(daiClienti(chi));
      for (const id of chi === "operatore" ? [diLuca] : [diLuca, diSara]) expect((await unisceComeEE(chi, id)).esito, `${chi} come ƎE`).toBe(chi === "operatore" ? NT : dalLavoro(chi));
    }
    expect(await quante()).toBe(prima);
    // E chi le ha mandate sì, con la stessa richiesta.
    expect(((await unisceComeChiAbita("inquilino", diLuca)).dati as Response).status).toBe(200);
    expect(((await unisceComeEE("operatore", diSara)).dati as Response).status).toBe(200);
    expect(await quante()).toBe((prima ?? 0) + 2);
  });

  test("nessun cliente, e nessuno di un'altra agenzia o da un altro sito, scrive o cambia un conto; Sara sì, e l'IBAN resta solo dove si legge", async () => {
    const conti = async () => (await prova.pool.query<{ n: string }>("select count(*) as n from conto_bancario")).rows[0]?.n;
    const prima = await conti();
    const idDi = async (iban: string) => (await prova.pool.query<{ id: string }>("select id from conto_bancario where iban = $1", [iban])).rows[0]?.id ?? "";
    const modulo = { intento: "conto", intestatario: "Marta Ferri", iban: NUOVO_DI_MARTA, verificatoCon: "app-della-banca", documento: "si", davanti: MARTA, prima: await idDi(DI_MARTA) };
    const dellaSocieta = { ...modulo, davanti: ID_ANDREA, prima: await idDi(DELLA_GLICINI) };
    const manda = async (percorso: string, indirizzo: string, chi: Chi, m: Record<string, string>, origine = ORIGINE) => {
      const domanda = richiesta(indirizzo, chi, m);
      domanda.headers.set("origin", origine);
      const azione = moduli.get(pagine.find((p) => p.percorso === percorso)?.file ?? "")?.action;
      try {
        return await azione?.({ request: domanda, params: parametri(percorso, indirizzo), context: {} });
      } catch (e) {
        if (e instanceof Response) return e;
        throw e;
      }
    };
    for (const chi of CHI.filter((c) => c !== "operatore"))
      for (const [percorso, indirizzo, m] of [
        ["/lavoro/persone/:persona", `/lavoro/persone/${MARTA}`, modulo],
        ["/lavoro/societa/:societa", `/lavoro/societa/${ID_GLICINI}`, dellaSocieta],
        ["/casa", "/casa", modulo],
        ["/casa/:casa", `/casa/${ID_TIGLI}`, modulo],
        ["/profilo", "/profilo", modulo],
      ] as const) {
        const risposta = await manda(percorso, indirizzo, chi, m);
        expect(risposta instanceof Response ? risposta.status : "nessuna risposta", `${chi}, ${indirizzo}`).toBeGreaterThanOrEqual(300);
      }
    expect((await manda("/lavoro/persone/:persona", `/lavoro/persone/${MARTA}`, "operatore", modulo, "https://altrove.example")) as Response).toMatchObject({ status: 403 });
    expect(await conti()).toBe(prima);

    // Sara sì: la risposta e l'indirizzo dove rimanda non dicono l'IBAN.
    const risposta = (await manda("/lavoro/persone/:persona", `/lavoro/persone/${MARTA}`, "operatore", modulo)) as Response;
    expect([risposta.status, risposta.headers.get("location")]).toEqual([302, `/lavoro/persone/${MARTA}?fatto=conto-cambiato`]);
    expect(await conti()).toBe(String(Number(prima) + 1));

    // Nel database sta solo nella sua tabella: né nel quaderno, né in un'altra.
    const { rows: tabelle } = await prova.pool.query<{ nome: string }>("select format('%I.%I', table_schema, table_name) as nome from information_schema.tables where table_schema not in ('pg_catalog', 'information_schema') and table_type = 'BASE TABLE'");
    const conLIban: string[] = [];
    for (const { nome } of tabelle)
      if ((await prova.pool.query(`select from ${nome} t where upper(regexp_replace(t::text, '\\s', '', 'g')) like any($1) limit 1`, [[...Object.values(TUTTI), NUOVO_DI_MARTA].map((i) => `%${i}%`)])).rowCount) conLIban.push(nome);
    expect(conLIban).toEqual(["public.conto_bancario"]);

    // La ricerca non lo conosce, scritto intero o a pezzi; in «Registrato oggi» c'è il cambio, senza le cifre.
    for (const q of [NUOVO_DI_MARTA, NUOVO_DI_MARTA.replace(/(.{4})/g, "$1 ").trim(), NUOVO_DI_MARTA.slice(-8)]) {
      const trovati = JSON.stringify(await manda("/lavoro/cerca", "/lavoro/cerca", "operatore", { q }));
      expect(trovati).not.toContain(MARTA);
    }
    // Il quaderno ha il giorno vero del database, non quello di questa prova.
    const { rows: giorni } = await prova.pool.query<{ oggi: string }>("select (now() at time zone 'Europe/Rome')::date::text as oggi");
    const registrato = JSON.stringify(await laCoda(prova.db, { accountId: "", accountDiLavoroId: SARA, agenziaId: ID_AGENZIA, nome: "Sara", cognome: "Bianchi" }, giorni[0]?.oggi));
    expect(registrato).toContain("Conto per i bonifici cambiato");
    expect(senzaSpazi(registrato)).not.toContain(NUOVO_DI_MARTA);
    expect(senzaSpazi(registri.join(" "))).not.toMatch(new RegExp([...Object.values(TUTTI), NUOVO_DI_MARTA].join("|")));
  }, 60_000);

  test("una cifra sbagliata: a Sara torna il suo foglio, e nemmeno quella resta scritta da qualche parte", async () => {
    const sbagliato = `${NUOVO_DI_MARTA.slice(0, -1)}${NUOVO_DI_MARTA.endsWith("9") ? "8" : "9"}`;
    const { rows } = await prova.pool.query<{ id: string; n: string }>("select conto_in_vigore($1, $2, null) as id, (select count(*) from conto_bancario) as n", [ID_AGENZIA, MARTA]);
    const azione = moduli.get(pagine.find((p) => p.percorso === "/lavoro/persone/:persona")?.file ?? "")?.action;
    const risposta = await azione?.({
      request: richiesta(`/lavoro/persone/${MARTA}`, "operatore", { intento: "conto", intestatario: "Marta Ferri", iban: sbagliato, verificatoCon: "app-della-banca", documento: "si", davanti: MARTA, prima: rows[0]?.id ?? "" }),
      params: { persona: MARTA },
      context: {},
    });
    expect(risposta).toMatchObject({ data: { conto: { esito: "errori", errori: { iban: { errore: "controllo" } } } }, init: { status: 400 } });
    expect((await prova.pool.query<{ n: string }>("select count(*) as n from conto_bancario")).rows[0]?.n).toBe(rows[0]?.n);
    expect(senzaSpazi(registri.join(" "))).not.toContain(sbagliato);
  });
});
