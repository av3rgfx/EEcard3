import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { filtroDellePersone, filtroDelleSocieta, oggiARoma } from "../guardiano/guardiano.server.ts";
import { attivaSeCompleta, bloccaLaCasa, leggiLaCasa } from "./attivazione.server.ts";
import { inElenco, type DaConsegnareInElenco, type RigaInElenco } from "./consegna.ts";
import { affittiDaRicevereInJson, type AffittoDaRicevere } from "./arrivo.server.ts";
import { CONTABILI_DA_DIRE, mesiCheAspettano, type ContabileLetta } from "../guardiano/contabili-di-chi-abita.server.ts";
import type { ContabileInScheda } from "./contabile-di-chi-abita.ts";
import { affittiDaPagareInJson, type AffittoDaPagare } from "./incasso.server.ts";
import { consegneDellaCasaInJson, daConsegnareDellaCasaInJson, type ConsegnaDellaCasa } from "./consegna.server.ts";
import type { FonteDellaPreferenza } from "./preferenza.server.ts";
import type { DatiDelCanone, MeseAperto } from "./correzione.ts";
import { chiEDove, indirizzoBreve, type Indirizzo, type RapportoConLaCasa, type Rappresentanza } from "./chi-e-dove.ts";
import { leggiData, leggiDurata, leggiImporto } from "./importi.ts";
import type { Firmatario, Preferenza, StatoDellIncarico } from "./incarico.ts";
import { firmatariInJson, incaricoInJson, statoDellIncarico, type RigaDellIncarico } from "./incarico.server.ts";
import type { PersonaDellaCasa, SocietaDellaCasa } from "./parti.ts";
import { doveSiPagaInJson, type FoglioDiChiAbita } from "./inquilino.server.ts";
import { cheNonSiStampa } from "./ricevuta.ts";
import { senzaInvisibili } from "./testo.ts";
import { nomePulito, parteDellAgenzia, rappresentanzeInJson, rapportiInJson } from "./persone.server.ts";

// La casa nuova e le sue persone (DESIGN.md, «Spazio dell'operatore», «Attivazione», «come nasce una casa», decisione
// dell'utente del 19/12/2026; scelte dell'agente D, F, G, L nel ticket
// .scratch/attivazione-in-ufficio/01-revisione-attivazione.md). Ogni funzione riceve l'operatore già entrato dal
// guardiano e tocca solo case e persone della sua agenzia: per l'operatore è la regola del guardiano («stessaAgenzia»),
// scritta dentro le richieste; il database rifiuta comunque un rapporto fra due agenzie (chiavi esterne con l'agenzia,
// migrazione 0011). Una cosa che non c'è e una che non è tua danno la stessa risposta: «non-trovata».

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const riga = (testo: string, quanto: number) => senzaInvisibili(testo).normalize("NFC").trim().replace(/\s+/g, " ").slice(0, quanto);

// --- Nuova casa: il primo passo chiede solo l'indirizzo. La stessa casa, scritta in un altro modo, è «già in Connetto»:
// lo decide il database con la chiave dell'indirizzo (indice casa_indirizzo_unico), anche con due richieste insieme.
// Il CAP è facoltativo (sessione 5c): lo scrive la ricevuta.
export type IndirizzoScritto = { via: string; civico: string; interno: string; comune: string; cap?: string };
export type EsitoNuovaCasa =
  | { esito: "creata"; id: string }
  | { esito: "gia-in-connetto"; id: string; indirizzo: string }
  | { esito: "manca"; campo: "via" | "civico" | "comune" | "cap" }
  // L'indirizzo va su ogni ricevuta, e dopo non si cambia ancora da nessuna pagina (sessione 6c).
  | { esito: "non-si-stampa"; campo: "via" | "civico" | "interno" | "comune"; cosa: string };

export async function creaCasa(db: Database, operatore: Operatore, scritto: IndirizzoScritto): Promise<EsitoNuovaCasa> {
  const via = riga(scritto.via, 100);
  const civico = riga(scritto.civico, 12);
  // «int. 3», «interno 3» e «3» sono lo stesso interno: si salva «3», e la scheda scrive «int. 3».
  const interno = riga(scritto.interno, 20).replace(/^(interno|int)\b\.?\s*/i, "") || null;
  const comune = riga(scritto.comune, 60);
  if (!via) return { esito: "manca", campo: "via" };
  if (!civico) return { esito: "manca", campo: "civico" };
  if (!comune) return { esito: "manca", campo: "comune" };
  const cap = riga(scritto.cap ?? "", 10) || null;
  if (cap && !/^[0-9]{5}$/.test(cap)) return { esito: "manca", campo: "cap" };
  for (const [campo, testo] of [["via", via], ["civico", civico], ["interno", interno ?? ""], ["comune", comune]] as const) {
    const cosa = cheNonSiStampa(testo);
    if (cosa) return { esito: "non-si-stampa", campo, cosa };
  }
  // La casa e il suo fatto nel quaderno in un'istruzione sola: la stessa casa scritta due volte non scrive niente.
  const [creata] = (
    await db.execute<{ id: string }>(sql`
      with nuova as (
        insert into casa (agenzia_id, via, civico, interno, comune, cap)
        values (${operatore.agenziaId}, ${via}, ${civico}, ${interno}::text, ${comune}, ${cap}::text)
        on conflict (agenzia_id, chiave_dell_indirizzo) do nothing
        returning id),
      scritto as (
        insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id)
        select 'incarico-di-gestione', 'casa-creata', 'banco', ${operatore.accountDiLavoroId}, id from nuova)
      select id from nuova`)
  ).rows;
  if (creata) return { esito: "creata", id: creata.id };
  const [ce] = (
    await db.execute<Indirizzo & { id: string }>(sql`
      select id, via, civico, interno, comune from casa
      where agenzia_id = ${operatore.agenziaId}
        and chiave_dell_indirizzo = chiave_dell_indirizzo(${via}::text, ${civico}::text, ${interno}::text, ${comune}::text)`)
  ).rows;
  if (!ce) throw new Error("La casa doppia non si trova più");
  return { esito: "gia-in-connetto", id: ce.id, indirizzo: indirizzoBreve(ce) };
}

// --- Persone della casa. Si sceglie prima fra le persone dell'agenzia («Scegli»); una persona nuova ha solo nome e
// cognome (scelta D: email e cellulare al banco, con l'account). La proprietà comincia il giorno in cui si aggiunge;
// l'inquilino entra nella locazione in corso (scelta L) con l'ingresso «da inserire», che si scrive con la locazione.
// Dal pezzo 2-bis la parte aggiunta è una persona o una società (ARCHITECTURE.md, «Esiti della sessione 2-bis a»).
export type Ruolo = "proprietario" | "inquilino";
export type Parte = { personaId: string } | { societaId: string };
export type EsitoAggiunta = { esito: "aggiunta" } | { esito: "gia-c-e" } | { esito: "non-trovata" } | { esito: "casa-attiva" };
type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Esecutore = Pick<Database, "execute"> | Pick<Transazione, "execute">;

// La locazione in corso della casa (scelta L): quella ancora senza decorrenza, se c'è, altrimenti la prima non ancora
// finita, anche con la decorrenza nei prossimi giorni. La stessa per la scheda e per il foglio che la salva.
export const IN_CORSO = (casaId: string, operatore: Operatore, oggi: string) => sql`
  select * from locazione
  where casa_id = ${casaId} and agenzia_id = ${operatore.agenziaId} and (al is null or al >= ${oggi}::date)
  order by dal nulls first
  limit 1`;

// La locazione in corso, che nasce senza decorrenza se non ce n'è nessuna (una sola per casa: indice
// locazione_una_senza_decorrenza).
async function locazioneInCorso(db: Esecutore, operatore: Operatore, casaId: string, oggi: string) {
  const trova = async () => (await db.execute<{ id: string }>(sql`select l.id from (${IN_CORSO(casaId, operatore, oggi)}) l`)).rows[0];
  const trovata = await trova();
  if (trovata) return trovata;
  await db.execute(sql`
    insert into locazione (casa_id, agenzia_id) values (${casaId}, ${operatore.agenziaId})
    on conflict (casa_id) where dal is null do nothing`);
  return (await trova()) ?? null;
}

// Il rapporto nuovo e il suo fatto nel quaderno (sessione 2c), nella stessa istruzione: un rapporto che c'è già non
// scrive niente. Il proprietario nella voce «incarico-di-gestione» (la casa), l'inquilino nella voce «contratto» (la
// locazione). Una società proprietaria ha il regime «società», fisso (proposta 5 del pezzo 2-bis).
export async function collega(db: Esecutore, operatore: Operatore, casaId: string, ruolo: Ruolo, parte: Parte, oggi: string) {
  const personaId = "personaId" in parte ? parte.personaId : null;
  const societaId = "societaId" in parte ? parte.societaId : null;
  const colonna = personaId ? sql.raw("persona_id") : sql.raw("societa_id");
  if (ruolo === "proprietario") {
    const fatta = await db.execute(sql`
      with nuova as (
        insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale)
        values (${casaId}, ${personaId}::uuid, ${societaId}::uuid, ${operatore.agenziaId}, ${oggi}::date,
          ${societaId ? "societa" : null}::text)
        on conflict (casa_id, ${colonna}) where al is null do nothing
        returning casa_id, persona_id, societa_id)
      insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id, persona_id, societa_id)
      select 'incarico-di-gestione', 'proprietario-aggiunto', 'banco', ${operatore.accountDiLavoroId}, casa_id, persona_id, societa_id
      from nuova`);
    return (fatta.rowCount ?? 0) > 0;
  }
  const locazione = await locazioneInCorso(db, operatore, casaId, oggi);
  if (!locazione) throw new Error("La locazione in corso non si trova");
  const fatta = await db.execute(sql`
    with nuovo as (
      insert into inquilino (locazione_id, persona_id, societa_id, agenzia_id)
      values (${locazione.id}, ${personaId}::uuid, ${societaId}::uuid, ${operatore.agenziaId})
      on conflict (locazione_id, ${colonna}) do nothing
      returning locazione_id, persona_id, societa_id)
    insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, persona_id, societa_id)
    select 'contratto', 'inquilino-aggiunto', 'banco', ${operatore.accountDiLavoroId}, locazione_id, persona_id, societa_id from nuovo`);
  return (fatta.rowCount ?? 0) > 0;
}

const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });

// La casa dell'agenzia, e se è già attiva: si legge con bloccaLaCasa (attivazione.server.ts) all'inizio della transazione
// che la cambia, mai prima (scelta E del pezzo 3, sessione 3b). Persone e locazione di una casa attiva non si cambiano
// ancora dalla scheda (della locazione si riempie solo ciò che manca, sessione 4d: completaLaLocazione, più sotto): senza
// versioni né fatti nel quaderno un cambio cancellerebbe il dato di prima (PRODUCT.md §7), e
// un proprietario aggiunto per sbaglio vedrebbe subito la casa (revisione OCR della 2b; ARCHITECTURE.md, «Esiti della
// sessione 2b»); un proprietario aggiunto mentre l'ultima firma la attiva aspetta, e la trova attiva.

export async function aggiungiAllaCasa(
  db: Database,
  operatore: Operatore,
  casaId: string,
  scelta: { ruolo: Ruolo } & Parte,
  oggi = oggiARoma(),
): Promise<EsitoAggiunta> {
  const parte: Parte = "personaId" in scelta ? { personaId: scelta.personaId } : { societaId: scelta.societaId };
  const id = "personaId" in parte ? parte.personaId : parte.societaId;
  if (!UUID.test(id)) return { esito: "non-trovata" };
  return db.transaction(async (tx) => {
    const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
    if (!casa) return { esito: "non-trovata" } as const;
    if (casa === "attiva") return { esito: "casa-attiva" } as const;
    const chi = comeChi(operatore);
    const { rows } = await tx.execute(
      "personaId" in parte
        ? sql`select 1 from persona where persona.id = ${id} and ${filtroDellePersone(chi, "accesso")}`
        : sql`select 1 from societa where societa.id = ${id} and ${filtroDelleSocieta(chi)}`,
    );
    if (rows.length === 0) return { esito: "non-trovata" } as const;
    return (await collega(tx, operatore, casaId, scelta.ruolo, parte, oggi)) ? ({ esito: "aggiunta" } as const) : ({ esito: "gia-c-e" } as const);
  });
}

export type Omonimo = { id: string; nome: string; cognome: string; riga: string };
const OMONIMI_MOSTRATI = 5;
export type EsitoPersonaNuova =
  | { esito: "aggiunta"; personaId: string }
  | { esito: "stessa-persona"; uguali: Omonimo[]; altre: boolean }
  | { esito: "nome-mancante" }
  | { esito: "cognome-mancante" }
  | { esito: "non-trovata" }
  | { esito: "casa-attiva" };

// Nome e cognome come li confronta «È la stessa persona?»: senza maiuscole, accenti, segni e spazi in più.
const confrontabile = (campo: SQL) => sql`btrim(regexp_replace(testo_di_ricerca(${campo}), '[^a-z0-9]+', ' ', 'g'))`;

// Le persone dell'agenzia con nome e cognome uguali, per «È la stessa persona?»; null se non ce n'è.
export async function omonimiDi(
  tx: Esecutore,
  operatore: Operatore,
  nome: string,
  cognome: string,
  oggi: string,
): Promise<Extract<EsitoPersonaNuova, { esito: "stessa-persona" }> | null> {
  const uguali = (
    await tx.execute<{ id: string; nome: string; cognome: string; rapporti: RapportoConLaCasa[]; rappresentanze: Rappresentanza[] }>(sql`
      select persona.id, persona.nome, persona.cognome, ${rapportiInJson} as rapporti, ${rappresentanzeInJson} as rappresentanze
      from persona
      where ${filtroDellePersone(comeChi(operatore), "accesso")}
        and persona.id in (
          select r.persona_id from parola_di_ricerca r
          where r.persona_id is not null and r.parola = any(array(select parole_di_ricerca(${cognome}))))
        and ${confrontabile(sql`persona.nome`)} = ${confrontabile(sql`${nome}::text`)}
        and ${confrontabile(sql`persona.cognome`)} = ${confrontabile(sql`${cognome}::text`)}
      order by persona.creata_il, persona.id
      limit ${OMONIMI_MOSTRATI + 1}`)
  ).rows;
  if (uguali.length === 0) return null;
  return {
    esito: "stessa-persona",
    uguali: uguali
      .slice(0, OMONIMI_MOSTRATI)
      .map((u) => ({ id: u.id, nome: u.nome, cognome: u.cognome, riga: chiEDove(u.rapporti, oggi, u.rappresentanze) })),
    // Uno in più per sapere se ce ne sono altri: il foglio lo dice, e la persona giusta si cerca (dati limite).
    altre: uguali.length > OMONIMI_MOSTRATI,
  };
}

// Una persona nuova dell'agenzia, dentro la transazione di chi la usa (la casa o il rappresentante di una società):
// con nome e cognome uguali a una persona che c'è già, prima «È la stessa persona?». «id» lo sceglie il modulo quando
// si apre: il secondo invio dello stesso modulo trova la persona già creata e non la raddoppia. Un identificativo di
// un'altra persona, o di un'altra agenzia, non si tocca. «altra»: l'operatore ha risposto «No, è un'altra persona».
export async function personaNuova(
  tx: Esecutore,
  operatore: Operatore,
  modulo: { id: string; nome: string; cognome: string; altra: boolean },
  oggi: string,
): Promise<{ esito: "pronta" } | Extract<EsitoPersonaNuova, { esito: "stessa-persona" | "non-trovata" }>> {
  const { nome, cognome } = modulo;
  if (!UUID.test(modulo.id)) return { esito: "non-trovata" };
  const giaCreata = async () => {
    const { rows } = await tx.execute<{ stessa: boolean }>(sql`
      select persona.agenzia_id = ${operatore.agenziaId} and persona.nome = ${nome} and persona.cognome = ${cognome} as stessa
      from persona where persona.id = ${modulo.id}`);
    return rows[0] ? (rows[0].stessa ? "sua" : "altra") : "nessuna";
  };
  const ce = await giaCreata();
  if (ce === "altra") return { esito: "non-trovata" };
  if (ce === "sua") return { esito: "pronta" };
  if (!modulo.altra) {
    const uguali = await omonimiDi(tx, operatore, nome, cognome, oggi);
    if (uguali) return uguali;
  }
  // Un identificativo già di una società o di una casa non fa nascere una persona (revisione di sicurezza della 2-bis d).
  await tx.execute(sql`
    insert into persona (id, agenzia_id, nome, cognome)
    select ${modulo.id}, ${operatore.agenziaId}, ${nome}, ${cognome}
    where not exists (select 1 from societa where id = ${modulo.id}) and not exists (select 1 from casa where id = ${modulo.id})
    on conflict (id) do nothing`);
  return (await giaCreata()) === "sua" ? { esito: "pronta" } : { esito: "non-trovata" };
}

// «id» lo sceglie il modulo quando si apre: il secondo invio dello stesso modulo trova la persona già creata e non la
// raddoppia. «altra»: l'operatore ha risposto «No, è un'altra persona».
export async function aggiungiPersonaNuova(
  db: Database,
  operatore: Operatore,
  casaId: string,
  modulo: { ruolo: Ruolo; id: string; nome: string; cognome: string; altra: boolean },
  oggi = oggiARoma(),
): Promise<EsitoPersonaNuova> {
  const nome = nomePulito(modulo.nome);
  const cognome = nomePulito(modulo.cognome);
  if (!nome) return { esito: "nome-mancante" };
  if (!cognome) return { esito: "cognome-mancante" };
  if (!UUID.test(modulo.id)) return { esito: "non-trovata" };
  return db.transaction(async (tx) => {
    const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
    if (!casa) return { esito: "non-trovata" } as const;
    if (casa === "attiva") return { esito: "casa-attiva" } as const;
    const creata = await personaNuova(tx, operatore, { ...modulo, nome, cognome }, oggi);
    if (creata.esito !== "pronta") return creata;
    await collega(tx, operatore, casaId, modulo.ruolo, { personaId: modulo.id }, oggi);
    return { esito: "aggiunta", personaId: modulo.id } as const;
  });
}

// --- La scheda della casa: indirizzo, se è attiva, proprietari con il regime, la locazione in corso con i suoi
// inquilini e i dati «da inserire». Una richiesta sola.
// Una persona o una società, con i suoi dati: la società ha il regime «società», fisso, e nessuna scelta (proposta 5).
export type Regime = "cedolare" | "ordinario";
export type TipoDiContratto = "4+4" | "3+2" | "transitorio" | "studenti";
export type ProprietarioDellaCasa =
  | (PersonaDellaCasa & { regime: Regime | null; dal: string })
  | (SocietaDellaCasa & { regime: "societa"; dal: string });
export type InquilinoDellaCasa = (PersonaDellaCasa | SocietaDellaCasa) & { dal: string | null; al: string | null };
export { idDellaParte, nomeDellaParte, type ParteDellaCasa } from "./parti.ts";
export type LocazioneDellaCasa = {
  id: string;
  dal: string | null;
  al: string | null;
  tipo: TipoDiContratto | null;
  stipula: string | null;
  durataMesi: number | null;
  // Quelli che valgono oggi: di partenza, o dell'ultima correzione (sessione 5a), con il numero della versione.
  canone: number | null;
  oneri: number | null;
  giornoDiScadenza: number | null;
  versione: number;
  registro: "annuale" | "intera-durata" | null;
  registrazione: string | null;
  istat: number | null;
  deposito: number | null;
  depositoPresso: "proprietario" | "agenzia" | null;
  assicurazione: number | null;
  assicurazioneMese: number | null;
};
// Una correzione del canone nello storico della casa: chi, quando, perché, e i dati prima e dopo.
export type CorrezioneDelCanone = { versione: number; giorno: string; il: string; chi: string; motivo: string; prima: DatiDelCanone; dopo: DatiDelCanone };
export type Mancante =
  | "tipo"
  | "stipula"
  | "decorrenza"
  | "durata"
  | "canone"
  | "oneri"
  | "giornoDiScadenza"
  | "regime"
  | "ingresso"
  | "registro"
  | "registrazione"
  | "istat"
  | "deposito"
  | "depositoPresso"
  | "assicurazioneMese";
// Un cambio di come si consegna il canone (sessione 6e): chi l'ha scelto o segnato, e da dove.
export type CambioDellaPreferenza = { giorno: string; il: string; chi: string; fonte: FonteDellaPreferenza | "piattaforma"; dopo: Preferenza };
export type SchedaDellaCasa = Indirizzo & {
  preferenze: CambioDellaPreferenza[];
  // Le ultime consegne del canone, dalla più recente: una in più di quante la scheda ne mostra (fine del pezzo 6).
  consegne: ConsegnaDellaCasa[];
  id: string;
  indirizzo: string;
  attiva: boolean;
  proprietari: ProprietarioDellaCasa[];
  locazione: LocazioneDellaCasa | null;
  inquilini: InquilinoDellaCasa[];
  mancanti: Mancante[];
  // L'incarico in vigore, con chi deve firmare (sessione 3a).
  incarico: StatoDellIncarico;
  // Le correzioni del canone della locazione in corso, dalla prima (sessione 5a).
  correzioni: CorrezioneDelCanone[];
  attivaDal: string | null;
  // Chi abita qui, e se ha in mano «Dove si paga» con il conto di adesso (sessione 7d).
  doveSiPaga: FoglioDiChiAbita[];
  // I mesi aggiunti da prima di Connetto, dal primo aggiunto (sessione 5e).
  aggiunti: MeseAggiunto[];
  // Che cosa c'è da consegnare a chi possiede, e a chi (sessione 6b). Null se non c'è niente.
  daConsegnare: DaConsegnareInElenco | null;
  // Gli affitti di cui si può registrare un bonifico arrivato a ƎE, una riga per inquilino (sessione 7b).
  perIlBonifico: AffittoDaPagare[];
  // Dove il canone va sul conto di chi possiede: quanto manca, e a chi (sessione 7f).
  perLArrivo: AffittoDaRicevere[];
  // Le contabili di chi abita (sessione 7h), dall'ultima: si aprono, e non sono mai la base di una conferma scritta da qui.
  contabili: ContabileInScheda[];
  // Solo per i fogli «Correggi il canone» e «Aggiungi un mese da prima di Connetto»: i mesi aperti come sono adesso.
  // «daPrima»: aggiunto, e la correzione del canone non lo tocca.
  perCorreggere: { mesi: (MeseAperto & { daPrima: boolean })[] } | null;
};
export type MeseAggiunto = { mese: string; importo: number; giorno: string; il: string; chi: string };

// I dati di §10.2 che mancano, nell'ordine della scheda: sono anche quelli che si completano a casa attiva (sessione 4d).
// L'assicurazione è «eventuale» e non manca mai, anche se a casa attiva si può ancora aggiungere; il suo mese sì, quando
// c'è l'importo.
export function mancanti(scheda: Pick<SchedaDellaCasa, "proprietari" | "locazione" | "inquilini">): Mancante[] {
  const l = scheda.locazione;
  const vuoti: [Mancante, boolean][] = [
    ["tipo", !l?.tipo],
    ["stipula", !l?.stipula],
    ["decorrenza", !l?.dal],
    ["durata", l?.durataMesi == null],
    ["canone", l?.canone == null],
    ["oneri", l?.oneri == null],
    ["giornoDiScadenza", l?.giornoDiScadenza == null],
    ["regime", scheda.proprietari.some((p) => p.regime === null)],
    ["ingresso", scheda.inquilini.some((i) => i.dal === null)],
    ["registro", !l?.registro],
    ["registrazione", !l?.registrazione],
    ["istat", l?.istat == null],
    ["deposito", l?.deposito == null],
    ["depositoPresso", (l?.deposito ?? 0) > 0 && !l?.depositoPresso],
    ["assicurazioneMese", l?.assicurazione != null && l.assicurazioneMese == null],
  ];
  return vuoti.filter(([, manca]) => manca).map(([campo]) => campo);
}

// La persona o la società di un rapporto «x», solo dell'agenzia (parteDellAgenzia), come la legge la scheda.
const parte = sql`(case when parte.persona_id is not null
  then jsonb_build_object('tipo', 'persona', 'personaId', parte.persona_id, 'nome', parte.nome, 'cognome', parte.cognome)
  else jsonb_build_object('tipo', 'societa', 'societaId', parte.societa_id, 'ragioneSociale', parte.ragione_sociale) end)`;

// I dati di una versione del canone, dalla riga «x», come li legge la scheda.
const datiDelCanone = sql`'canone', x.canone, 'oneri', x.oneri, 'giornoDiScadenza', x.giorno_di_scadenza`;

export async function schedaDellaCasa(
  db: Database,
  operatore: Operatore,
  casaId: string,
  oggi = oggiARoma(),
  { conIMesi = false } = {},
): Promise<SchedaDellaCasa | null> {
  if (!UUID.test(casaId)) return null;
  const [casa] = (
    await db.execute<
      Indirizzo & {
        id: string;
        attiva: boolean;
        proprietari: ProprietarioDellaCasa[];
        locazione: LocazioneDellaCasa | null;
        inquilini: InquilinoDellaCasa[];
        preferenza: Preferenza | null;
        incarico: RigaDellIncarico | null;
        firmatari: Firmatario[];
        correzioni: Omit<CorrezioneDelCanone, "prima">[];
        attivaDal: string | null;
        doveSiPaga: FoglioDiChiAbita[];
        aggiunti: MeseAggiunto[];
        preferenze: CambioDellaPreferenza[];
        consegne: ConsegnaDellaCasa[];
        daConsegnare: RigaInElenco[];
        perIlBonifico: AffittoDaPagare[];
        perLArrivo: AffittoDaRicevere[];
        contabili: ContabileLetta[];
        perCorreggere: SchedaDellaCasa["perCorreggere"];
      }
    >(sql`
      with l as (${IN_CORSO(casaId, operatore, oggi)})
      select c.id, c.via, c.civico, c.interno, c.comune,
        coalesce(c.attiva_dal <= ${oggi}::date, false) as attiva,
        (select coalesce(json_agg(${parte} || json_build_object('regime', x.regime_fiscale, 'dal', x.dal)::jsonb
            order by x.creato_il, x.id), '[]')
          from proprieta x cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
          where x.casa_id = c.id and (x.al is null or x.al >= ${oggi}::date)) as proprietari,
        (select json_build_object('id', l.id, 'dal', l.dal, 'al', l.al, 'tipo', l.tipo_di_contratto, 'stipula', l.stipula,
            'durataMesi', l.durata_mesi, 'versione', 1, 'canone', l.canone, 'oneri', l.oneri, 'giornoDiScadenza', l.giorno_di_scadenza,
            'registro', l.registro, 'registrazione', l.registrazione, 'istat', l.istat, 'deposito', l.deposito, 'depositoPresso', l.deposito_presso,
            'assicurazione', l.assicurazione, 'assicurazioneMese', l.assicurazione_mese) from l) as locazione,
        (select coalesce(json_agg(${parte} || json_build_object('dal', x.dal, 'al', x.al)::jsonb order by x.creato_il, x.id), '[]')
          from inquilino x cross join lateral ${parteDellAgenzia("x", operatore.agenziaId)} parte
          where x.locazione_id = (select id from l)) as inquilini,
        (select coalesce(json_agg(json_build_object('versione', x.versione, 'giorno', x.giorno, 'il', x.creata_il, 'chi', d.nome || ' ' || d.cognome,
            'motivo', x.motivo, 'dopo', json_build_object(${datiDelCanone})) order by x.versione), '[]')
          from versione_del_canone x join account_di_lavoro d on d.id = x.da_lavoro_id where x.locazione_id = (select id from l)) as correzioni,
        c.attiva_dal::text as "attivaDal", ${doveSiPagaInJson(sql`c.id`, sql`(select id from l)`, oggi)} as "doveSiPaga",
        (select coalesce(json_agg(json_build_object('mese', k.mese, 'importo', t.dovuto, 'giorno', k.aggiunto_il, 'il', f.il, 'chi', d.nome || ' ' || d.cognome) order by f.il), '[]')
          from canone_del_mese k cross join lateral conto_del_mese(k.id) t
            join fatto f on f.canone_del_mese_id = k.id join account_di_lavoro d on d.id = f.da_lavoro_id
          where k.locazione_id = (select id from l) and k.aggiunto_il is not null) as aggiunti,
        (select coalesce(json_agg(json_build_object('giorno', (f.il at time zone 'Europe/Rome')::date, 'il', f.il, 'chi', coalesce(d.nome || ' ' || d.cognome, p.nome || ' ' || p.cognome),
            'fonte', f.fonte, 'dopo', f.dopo) order by f.il, f.id), '[]')
          from fatto f left join account_di_lavoro d on d.id = f.da_lavoro_id left join persona p on p.id = f.persona_id
          where f.casa_id = c.id and f.tipo = 'preferenza-cambiata') as preferenze,
        ${consegneDellaCasaInJson(sql`c.id`)} as consegne,
        ${daConsegnareDellaCasaInJson(sql`c.id`, operatore.agenziaId)} as "daConsegnare",
        ${affittiDaPagareInJson({ casa: sql`c.id` }, operatore.agenziaId, oggi)} as "perIlBonifico",
        ${affittiDaRicevereInJson(sql`c.id`, oggi)} as "perLArrivo", ${CONTABILI_DA_DIRE(sql`b.locazione_id = any(array(select z.id from locazione z where z.casa_id = c.id))`, oggi)} as contabili,
        ${
          conIMesi
            ? sql`json_build_object('mesi', (
                select coalesce(json_agg(json_build_object('daPrima', k.aggiunto_il is not null, 'mese', k.mese, 'scadenza', m.scadenza, 'canone', m.canone, 'oneri', m.oneri, 'pagato', t.pagato) order by k.mese), '[]')
                from canone_del_mese k cross join lateral (select * from versioni_del_mese(k.id) order by posto desc limit 1) m
                  cross join lateral conto_del_mese(k.id) t
                where k.locazione_id = (select id from l)))`
            : sql`null::json`
        } as "perCorreggere",
        c.consegna_preferita as preferenza, ${incaricoInJson(sql`c.id`)} as incarico, ${firmatariInJson(sql`c.id`, oggi)} as firmatari
      from casa c
      where c.id = ${casaId} and c.agenzia_id = ${operatore.agenziaId}`)
  ).rows;
  if (!casa) return null;
  const { preferenza, incarico, firmatari, ...resto } = casa;
  // Una correzione si scrive solo con i tre dati di partenza già presenti, che da lì non cambiano più. Vale l'ultima, come
  // per la funzione canone_in_vigore.
  const l = casa.locazione;
  const diPartenza = { canone: l?.canone, oneri: l?.oneri, giornoDiScadenza: l?.giornoDiScadenza } as DatiDelCanone;
  const correzioni = casa.correzioni.map((c, n) => ({ ...c, prima: casa.correzioni[n - 1]?.dopo ?? diPartenza }));
  const ultima = correzioni.at(-1);
  return {
    ...resto,
    locazione: l && ultima ? { ...l, ...ultima.dopo, versione: ultima.versione } : l,
    correzioni,
    daConsegnare: casa.daConsegnare.map(inElenco)[0] ?? null,
    contabili: casa.contabili.toReversed().map((c) => ({ id: c.id, di: c.di, a: c.a, inviata: c.inviata, mesi: c.mesi, risposto: c.risposto, stato: statoDellaContabile(c) })),
    indirizzo: indirizzoBreve(casa),
    mancanti: mancanti(casa),
    incarico: statoDellIncarico(incarico, firmatari, preferenza),
  };
}

const statoDellaContabile = (c: ContabileLetta): ContabileInScheda["stato"] => {
  if (c.sostituita) return "sostituita";
  if (c.risposta) return c.risposta;
  if (c.aperti.length === 0) return "pagata";
  return mesiCheAspettano(c).length > 0 ? "da-confermare" : "ferma";
};

// --- La locazione in corso (scelta L), scritta come capita (scelta F) e con le date controllate dal database (scelta
// G). Un errore in un campo non salva niente: il modulo dice quali campi correggere.
export type ErroreDelCampo =
  | "non-valido"
  | "non-valida"
  | "prima-della-decorrenza"
  | "senza-importo"
  | "si-sovrappone"
  | "inquilini-fuori";
export type EsitoLocazione =
  // «attivata»: i dati del canone erano l'ultima cosa che mancava, e la casa è attiva da oggi (sessione 4a).
  | { esito: "salvata"; attivata: boolean }
  // A casa già attiva (sessione 4d): se qualcosa di vuoto si è riempito, e se qualcosa era già scritto ed è rimasto.
  | { esito: "completata"; scritto: boolean; giaScritto: boolean }
  | { esito: "errori"; errori: Record<string, ErroreDelCampo> }
  | { esito: "non-trovata" }
  // Una casa attiva senza una locazione in corso: una locazione nuova non nasce da qui.
  | { esito: "casa-attiva" };

const TIPI: readonly string[] = ["4+4", "3+2", "transitorio", "studenti"];
const vincoloDi = (e: unknown): string | undefined => {
  const errore = e as { constraint?: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint;
};

// Il modulo della locazione, letto campo per campo: un valore, vuoto («null») o un errore.
type DatiDellaLocazione = {
  decorrenza: string | null;
  tipo: string | null;
  stipula: string | null;
  durata: number | null;
  canone: number | null;
  oneri: number | null;
  giornoDiScadenza: number | null;
  registro: string | null;
  registrazione: string | null;
  istat: number | null;
  deposito: number | null;
  depositoPresso: string | null;
  assicurazione: number | null;
  assicurazioneMese: number | null;
};
type ModuloLetto = {
  dati: DatiDellaLocazione;
  // Per persona, e per persona o società.
  regimi: [string, Regime | null][];
  ingressi: [string, string | null][];
  errori: Record<string, ErroreDelCampo>;
};

function leggiIlModulo(campi: Record<string, string>): ModuloLetto {
  const errori: Record<string, ErroreDelCampo> = {};
  const campo = (nome: string) => (campi[nome] ?? "").slice(0, 200);
  const importo = (nome: string) => {
    const letto = leggiImporto(campo(nome));
    if ("errore" in letto) errori[nome] = "non-valido";
    return "centesimi" in letto ? letto.centesimi : null;
  };
  const giorno = (nome: string) => {
    const letto = leggiData(campo(nome));
    if ("errore" in letto) errori[nome] = "non-valida";
    return "giorno" in letto ? letto.giorno : null;
  };
  const fra = <T extends string>(nome: string, valori: readonly T[]): T | null => {
    const scritto = campo(nome);
    if (scritto === "") return null;
    if (!valori.includes(scritto as T)) errori[nome] = "non-valido";
    return valori.includes(scritto as T) ? (scritto as T) : null;
  };
  const intero = (nome: string, da: number, a: number, scritto = campo(nome).trim()) => {
    if (scritto === "") return null;
    if (/^\d{1,3}$/.test(scritto) && Number(scritto) >= da && Number(scritto) <= a) return Number(scritto);
    errori[nome] = "non-valido";
    return null;
  };
  const durata = leggiDurata(campo("durata"));
  if ("errore" in durata) errori.durata = "non-valida";
  const canone = importo("canone");
  if (canone === 0) errori.canone = "non-valido";
  const assicurazione = importo("assicurazione");
  if (assicurazione === 0) errori.assicurazione = "non-valido";
  const dati: DatiDellaLocazione = {
    decorrenza: giorno("decorrenza"),
    tipo: fra("tipo", TIPI),
    stipula: giorno("stipula"),
    durata: "mesi" in durata ? durata.mesi : null,
    canone,
    oneri: importo("oneri"),
    // «Si paga entro il giorno … del mese», dal contratto (sessione 4a): da 1 a 31, o vuoto, «da inserire».
    giornoDiScadenza: intero("giornoDiScadenza", 1, 31),
    registro: fra("registro", ["annuale", "intera-durata"] as const),
    registrazione: riga(campo("registrazione"), 120) || null,
    istat: intero("istat", 0, 100, campo("istat").replace(/[%\s]/g, "")),
    deposito: importo("deposito"),
    depositoPresso: fra("depositoPresso", ["proprietario", "agenzia"] as const),
    assicurazione,
    assicurazioneMese: intero("assicurazioneMese", 1, 12),
  };
  const regimi: ModuloLetto["regimi"] = [];
  const ingressi: ModuloLetto["ingressi"] = [];
  for (const nome of Object.keys(campi)) {
    const regime = /^regime-(.+)$/.exec(nome)?.[1];
    if (regime && UUID.test(regime)) regimi.push([regime, fra(nome, ["cedolare", "ordinario"] as const)]);
    const ingresso = /^ingresso-(.+)$/.exec(nome)?.[1];
    if (ingresso && UUID.test(ingresso)) ingressi.push([ingresso, giorno(nome)]);
  }
  return { dati, regimi, ingressi, errori };
}

// I controlli fra un campo e l'altro, sui dati come saranno: l'ingresso prima della decorrenza con la frase chiara nel
// modulo (scelta G; il database lo rifiuta comunque), e «presso» e il mese solo con il loro importo.
function controllaInsieme(
  { decorrenza, deposito, depositoPresso, assicurazione, assicurazioneMese }: DatiDellaLocazione,
  ingressi: ModuloLetto["ingressi"],
  errori: Record<string, ErroreDelCampo>,
) {
  if (depositoPresso && !deposito) errori.depositoPresso = "senza-importo";
  if (assicurazioneMese !== null && !assicurazione) errori.assicurazioneMese = "senza-importo";
  for (const [parteId, dal] of ingressi) {
    if (dal && decorrenza && dal < decorrenza) errori[`ingresso-${parteId}`] = "prima-della-decorrenza";
  }
}

const locazioneSalvata = (tx: Esecutore, operatore: Operatore, locazioneId: string) =>
  tx.execute(sql`
    insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id)
    values ('contratto', 'locazione-salvata', 'banco', ${operatore.accountDiLavoroId}, ${locazioneId})`);

// La locazione di una casa attiva (sessione 4d; PRODUCT.md §12, 21/12/2026): si riempie solo ciò che è vuoto (mancanti, qui
// sopra, e l'eventuale rimborso dell'assicurazione); ciò che è già scritto resta, chiunque l'abbia scritto. La riga della casa, bloccata,
// mette in fila due operatori insieme; le istruzioni riempiono solo dove è vuoto, anche senza contare su questo. Gli
// errori valgono solo per i campi che si possono scrivere: gli altri nel modulo non ci sono.
async function completaLaLocazione(
  db: Database,
  operatore: Operatore,
  casaId: string,
  { dati, regimi, ingressi, errori: lette }: ModuloLetto,
  oggi: string,
): Promise<EsitoLocazione> {
  return db.transaction(async (tx) => {
    if (!(await bloccaLaCasa(tx, operatore, casaId, oggi))) return { esito: "non-trovata" } as const;
    const [ora] = (
      await tx.execute<DatiDellaLocazione & { id: string; regimi: Record<string, string | null>; ingressi: Record<string, string | null> }>(sql`
        select l.id, l.dal::text as decorrenza, l.tipo_di_contratto as tipo, l.stipula::text as stipula, l.durata_mesi as durata,
          l.canone, l.oneri, l.giorno_di_scadenza as "giornoDiScadenza", l.registro, l.registrazione, l.istat, l.deposito,
          l.deposito_presso as "depositoPresso", l.assicurazione, l.assicurazione_mese as "assicurazioneMese",
          (select coalesce(json_object_agg(p.persona_id, p.regime_fiscale), '{}') from proprieta p
            where p.casa_id = l.casa_id and p.persona_id is not null and (p.al is null or p.al >= ${oggi}::date)) as regimi,
          (select coalesce(json_object_agg(coalesce(i.persona_id, i.societa_id), i.dal), '{}') from inquilino i where i.locazione_id = l.id) as ingressi
        from (${IN_CORSO(casaId, operatore, oggi)}) l`)
    ).rows;
    if (!ora) return { esito: "casa-attiva" } as const;

    const libero = (nome: keyof DatiDellaLocazione) => ora[nome] === null;
    const fatto = { scritto: false, giaScritto: false };
    const tiene = <T>(puo: boolean, adesso: T, nuovo: T): T => {
      if (nuovo === null || nuovo === adesso) return adesso;
      fatto[puo ? "scritto" : "giaScritto"] = true;
      return puo ? nuovo : adesso;
    };
    const campi = Object.keys(dati) as (keyof DatiDellaLocazione)[];
    const dopo = Object.fromEntries(campi.map((nome) => [nome, tiene<unknown>(libero(nome), ora[nome], dati[nome])])) as DatiDellaLocazione;
    // Solo chi è già fra i proprietari o gli inquilini di questa casa.
    const nuovi = <T>(scritti: [string, T][], adesso: Record<string, string | null>) =>
      scritti.filter(([id, valore]) => id in adesso && tiene<unknown>(adesso[id] === null, adesso[id], valore) !== adesso[id]);
    const regimiNuovi = nuovi(regimi, ora.regimi);
    const ingressiNuovi = nuovi(ingressi, ora.ingressi);

    const errori = Object.fromEntries(
      Object.entries(lette).filter(([nome]) => {
        const [, tipo, id] = /^(regime|ingresso)-(.+)$/.exec(nome) ?? [];
        return id ? (tipo === "regime" ? ora.regimi : ora.ingressi)[id] === null : libero(nome as keyof DatiDellaLocazione);
      }),
    );
    controllaInsieme(dopo, ingressiNuovi, errori);
    if (Object.keys(errori).length > 0) return { esito: "errori", errori } as const;
    if (!fatto.scritto) return { esito: "completata", ...fatto } as const;

    await tx.execute(sql`
      update locazione set dal = coalesce(dal, ${dopo.decorrenza}::date), tipo_di_contratto = coalesce(tipo_di_contratto, ${dopo.tipo}),
        stipula = coalesce(stipula, ${dopo.stipula}::date), durata_mesi = coalesce(durata_mesi, ${dopo.durata}), canone = coalesce(canone, ${dopo.canone}),
        oneri = coalesce(oneri, ${dopo.oneri}), giorno_di_scadenza = coalesce(giorno_di_scadenza, ${dopo.giornoDiScadenza}),
        registro = coalesce(registro, ${dopo.registro}), registrazione = coalesce(registrazione, ${dopo.registrazione}), istat = coalesce(istat, ${dopo.istat}),
        deposito = coalesce(deposito, ${dopo.deposito}), deposito_presso = coalesce(deposito_presso, ${dopo.depositoPresso}),
        assicurazione = coalesce(assicurazione, ${dopo.assicurazione}), assicurazione_mese = coalesce(assicurazione_mese, ${dopo.assicurazioneMese})
      where id = ${ora.id} and agenzia_id = ${operatore.agenziaId}`);
    for (const [personaId, regime] of regimiNuovi) {
      await tx.execute(sql`
        update proprieta set regime_fiscale = ${regime}
        where casa_id = ${casaId} and persona_id = ${personaId} and agenzia_id = ${operatore.agenziaId}
          and (al is null or al >= ${oggi}::date) and regime_fiscale is null`);
    }
    for (const [parteId, dal] of ingressiNuovi) {
      await tx.execute(sql`
        update inquilino set dal = ${dal}::date
        where locazione_id = ${ora.id} and (persona_id = ${parteId} or societa_id = ${parteId}) and agenzia_id = ${operatore.agenziaId} and dal is null`);
    }
    await locazioneSalvata(tx, operatore, ora.id);
    return { esito: "completata", ...fatto } as const;
  });
}

export async function salvaLocazione(
  db: Database,
  operatore: Operatore,
  casaId: string,
  campi: Record<string, string>,
  oggi = oggiARoma(),
): Promise<EsitoLocazione> {
  // Una prima risposta veloce, senza blocco; la casa si rilegge bloccata dentro la transazione che la cambia.
  const casa = await leggiLaCasa(db, operatore, casaId, oggi);
  if (!casa) return { esito: "non-trovata" };
  const modulo = leggiIlModulo(campi);
  try {
    if (casa === "attiva") return await completaLaLocazione(db, operatore, casaId, modulo, oggi);
    const { dati: d, regimi, ingressi } = modulo;
    const errori = { ...modulo.errori };
    controllaInsieme(d, ingressi, errori);
    if (Object.keys(errori).length > 0) return { esito: "errori", errori };

    const salvata = await db.transaction(async (tx) => {
      const adesso = await bloccaLaCasa(tx, operatore, casaId, oggi);
      if (adesso !== "da-attivare") return adesso;
      const locazione = await locazioneInCorso(tx, operatore, casaId, oggi);
      if (!locazione) throw new Error("La locazione in corso non si trova");
      // Ogni istruzione cambia solo ciò che è diverso: il fatto «locazione salvata» nel quaderno si scrive se qualcosa
      // è cambiato davvero (sessione 2c), come per «Modifica» della persona.
      let cambiate = 0;
      const conta = (fatta: { rowCount: number | null }) => {
        cambiate += fatta.rowCount ?? 0;
      };
      conta(
        await tx.execute(sql`
          update locazione set dal = ${d.decorrenza}::date, tipo_di_contratto = ${d.tipo}, stipula = ${d.stipula}::date,
            durata_mesi = ${d.durata}, canone = ${d.canone}, oneri = ${d.oneri}, giorno_di_scadenza = ${d.giornoDiScadenza},
            registro = ${d.registro}, registrazione = ${d.registrazione}, istat = ${d.istat}, deposito = ${d.deposito},
            deposito_presso = ${d.depositoPresso}, assicurazione = ${d.assicurazione}, assicurazione_mese = ${d.assicurazioneMese}
          where id = ${locazione.id} and agenzia_id = ${operatore.agenziaId}
            and (dal, tipo_di_contratto, stipula, durata_mesi, canone, oneri, giorno_di_scadenza, registro, registrazione, istat, deposito,
                 deposito_presso, assicurazione, assicurazione_mese)
              is distinct from (${d.decorrenza}::date, ${d.tipo}::text, ${d.stipula}::date, ${d.durata}::integer, ${d.canone}::integer,
                 ${d.oneri}::integer, ${d.giornoDiScadenza}::integer, ${d.registro}::text, ${d.registrazione}::text, ${d.istat}::integer, ${d.deposito}::integer,
                 ${d.depositoPresso}::text, ${d.assicurazione}::integer, ${d.assicurazioneMese}::integer)`),
      );
      // Solo le persone: per una società il regime è «società» e non si sceglie (un «cedolare» inviato a mano non
      // trova la riga, e il database lo rifiuterebbe comunque: proprieta_regime_fiscale).
      for (const [personaId, regime] of regimi) {
        conta(
          await tx.execute(sql`
            update proprieta set regime_fiscale = ${regime}
            where casa_id = ${casaId} and persona_id = ${personaId} and agenzia_id = ${operatore.agenziaId}
              and (al is null or al >= ${oggi}::date) and regime_fiscale is distinct from ${regime}::text`),
        );
      }
      // L'ingresso di una persona o di una società inquilina.
      for (const [parteId, dal] of ingressi) {
        conta(
          await tx.execute(sql`
            update inquilino set dal = ${dal}::date
            where locazione_id = ${locazione.id} and (persona_id = ${parteId} or societa_id = ${parteId})
              and agenzia_id = ${operatore.agenziaId}
              and dal is distinct from ${dal}::date`),
        );
      }
      if (cambiate > 0) {
        await locazioneSalvata(tx, operatore, locazione.id);
      }
      return { attivata: await attivaSeCompleta(tx, operatore, casaId, oggi) };
    });
    if (!salvata) return { esito: "non-trovata" };
    // Attivata nel frattempo, dall'ultima firma: quello che si è scritto riempie solo ciò che manca ancora.
    if (salvata === "attiva") return await completaLaLocazione(db, operatore, casaId, modulo, oggi);
    return { esito: "salvata", attivata: salvata.attivata };
  } catch (e) {
    const vincolo = vincoloDi(e);
    if (vincolo === "locazioni_della_casa_separate") return { esito: "errori", errori: { decorrenza: "si-sovrappone" } };
    if (vincolo === "inquilino_dentro_la_locazione") return { esito: "errori", errori: { decorrenza: "inquilini-fuori" } };
    throw e;
  }
}
