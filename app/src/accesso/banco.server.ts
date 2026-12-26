import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import {
  account,
  cambioDiRecapito,
  fatto as quaderno,
  limiteDiAccesso,
  passkey,
  persona,
  sessione,
  verifica,
} from "../db/schema.ts";
import type { RapportoDellaPersona, RappresentanzaConLeCase } from "../guardiano/cosa-vede.ts";
import { filtroDellePersone, oggiARoma, vociDelQuaderno, type ChiLavoro } from "../guardiano/guardiano.server.ts";
import { chiEDove, type RapportoConLaCasa, type Rappresentanza } from "../lavoro/chi-e-dove.ts";
import { rappresentanzeConLeCaseInJson, rappresentanzeInJson, rapportiInJson, type Forma } from "../lavoro/persone.server.ts";
import { caseDaChiudere, daChiudereInJson, type CasaDaChiudere, type RigaDaChiudere } from "../lavoro/incarico.server.ts";
import type { ComeArrivaLInformativa } from "../lavoro/conto.ts";
import { conAdesioneInSql } from "../lavoro/adesione.server.ts";
import { contiDelleSocietaInSql, contoPerLaPagina, contoPerLaPaginaInSql, type ContoDellaSocieta, type ContoPerLaPagina } from "../lavoro/conto.server.ts";
import { affittiDaPagareInJson, daIncassareOggi, ultimiPagamentiInJson, type AffittoDaPagare, type DaIncassare, type UltimoPagamento } from "../lavoro/incasso.server.ts";
import { inElenco, type DaConsegnareInElenco, type RigaInElenco } from "../lavoro/consegna.ts";
import { bonificiDaConfermareInJson, daConsegnareAllaPersonaInJson, type BonificoDaConfermare } from "../lavoro/consegna.server.ts";
import { caseDellInquilino, perLInquilinoInJson, type CasaDellInquilino, type RigaDellInquilino } from "../lavoro/inquilino.server.ts";
import { invia } from "../messaggi.server.ts";
import type { Accesso } from "./auth.server.ts";
import { LUNGHEZZA_DELLA_NOTA, MOTIVI_DEL_FERMO, type Motivo } from "./motivi.ts";
import { IDENTIFICATIVO } from "./entrata.server.ts";
import { inviaAvvisoPerSms, prenotaUnSms, restituisciUnSms, seEraLUltimoSms } from "./limiti.server.ts";
import { copriRecapito, eSegnaposto, leggiRecapito, mostraRecapito } from "./recapiti.ts";
import { segreto } from "./segreto.server.ts";
import { avvisoDelCambio, avvisoDelFermoDaEE, testoDelCodiceDelCambio } from "./testi.server.ts";

// L'accesso di una persona cliente, al banco (ARCHITECTURE.md, «Accesso», «Cambi», e «Richieste del collaboratore di
// ƎE», «Ferma l'accesso»; DESIGN.md, «Richieste del collaboratore di ƎE», «Schermate»; storia 3 in
// docs/storie-di-prova.md): la scheda della persona, «Ferma l'accesso», «Riapri l'accesso» e il cambio di email e
// cellulare. Ogni funzione riceve l'operatore già entrato dal guardiano e trova la persona solo dove il guardiano lo
// lascia vedere: la voce «accesso» della persona (src/guardiano/tabella.ts), scritta come condizione dentro la stessa
// richiesta che la legge (filtroDellePersone). I fatti vanno nel quaderno (tabella «fatto»), dal banco.

export type Operatore = Omit<ChiLavoro, "tipo" | "passkey">;
const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });
const DAL_BANCO = { voce: "accesso", fonte: "banco" } as const;
export type Canale = "email" | "cellulare";
const eMotivo = (valore: string): valore is Motivo => (MOTIVI_DEL_FERMO as readonly string[]).includes(valore);

export const MINUTI_DEL_CODICE_DEL_CAMBIO = 10;
export const TENTATIVI_DEL_CAMBIO = 3;
// «Crea l'account» al banco (sessione 3c): gli stessi 3 tentativi del cambio.
export const TENTATIVI_DELL_ACCOUNT = 3;
const RISULTATI = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// La persona cliente con il suo account, se il guardiano la lascia vedere a chi chiede.
async function clienteDellAgenzia(db: Database, operatore: Operatore, personaId: string) {
  if (!UUID.test(personaId)) return null;
  const [trovato] = await db
    .select({
      accountId: account.id,
      nome: persona.nome,
      cognome: persona.cognome,
      email: account.email,
      cellulare: account.cellulare,
    })
    .from(persona)
    .innerJoin(account, and(eq(account.personaId, persona.id), eq(account.tipo, "cliente")))
    .where(and(eq(persona.id, personaId), filtroDellePersone(comeChi(operatore), "accesso")));
  return trovato ? { ...trovato, personaId } : null;
}
type ClienteAlBanco = NonNullable<Awaited<ReturnType<typeof clienteDellAgenzia>>>;

export const emailVera = (email: string) => (eSegnaposto(email) ? null : email);

// --- «Oggi». Le entrate ferme da sole (10 codici sbagliati di fila) delle persone che l'operatore vede, dalla più
// recente; non quelle di un accesso fermato da ƎE, che ha già il suo stato. Al massimo 10, con quante sono in tutto.
// Con la riga «chi è e dove», che distingue due persone con lo stesso nome (DESIGN.md, «Ricerca dell'operatore»).
export type FermoDaSolo = { personaId: string; nome: string; cognome: string; riga: string; il: Date; errori: number };

const entrateFermeInJson = (operatore: Operatore) => sql`(
  select coalesce(json_agg(f order by f.il desc, f."personaId"), '[]') from (
    select ${persona.id} as "personaId", ${persona.nome}, ${persona.cognome}, ${rapportiInJson} as rapporti, ${rappresentanzeInJson} as rappresentanze,
      ${limiteDiAccesso.fermoIl} as il, ${limiteDiAccesso.erroriDiFila} as errori, count(*) over ()::integer as quanti
    from ${limiteDiAccesso} join ${account} on ${account.id} = ${limiteDiAccesso.accountId} and ${account.tipo} = 'cliente' and ${account.fermatoIl} is null
      join ${persona} on ${persona.id} = ${account.personaId}
    where ${limiteDiAccesso.fermoIl} is not null and ${filtroDellePersone(comeChi(operatore), "accesso")}
    order by ${limiteDiAccesso.fermoIl} desc, ${persona.id} limit ${RISULTATI}) f)`;

// Tutto ciò che «Oggi» fa seguire, con una richiesta sola: le entrate ferme e, dalla fine del pezzo 6, i bonifici a cui manca
// il «Ricevuto» (consegna.server.ts).
export type DaSeguire = { fermi: FermoDaSolo[]; quanti: number; bonifici: Omit<BonificoDaConfermare, "quanti">[]; quantiBonifici: number };
export async function daSeguire(db: Database, operatore: Operatore, oggi = oggiARoma()): Promise<DaSeguire> {
  type Ferma = Omit<FermoDaSolo, "riga" | "il"> & { il: string; quanti: number; rapporti: RapportoConLaCasa[]; rappresentanze: Rappresentanza[] };
  const [riga] = (
    await db.execute<{ fermi: Ferma[]; bonifici: BonificoDaConfermare[] }>(
      sql`select ${entrateFermeInJson(operatore)} as fermi, ${bonificiDaConfermareInJson(operatore.agenziaId, oggi, RISULTATI)} as bonifici`,
    )
  ).rows;
  const { fermi = [], bonifici = [] } = riga ?? {};
  return {
    fermi: fermi.map(({ personaId, nome, cognome, rapporti, rappresentanze, il, errori }) => ({ personaId, nome, cognome, riga: chiEDove(rapporti, oggi, rappresentanze), il: new Date(il), errori })),
    quanti: fermi[0]?.quanti ?? 0,
    bonifici: bonifici.map(({ id, casaId, chi, importo, giorno, via, civico, interno, comune }) => ({ id, casaId, chi, importo, giorno, via, civico, interno, comune })),
    quantiBonifici: bonifici[0]?.quanti ?? 0,
  };
}

// --- La carta «Accesso» e «Modifiche» della pagina della persona.
export type Stato =
  | { tipo: "attivo" }
  | { tipo: "fermato"; il: Date; da: string; motivo: Motivo; nota: string | null }
  | { tipo: "fermo-da-solo"; il: Date };

export type Fatto = {
  // Dalla sessione 3b anche l'adesione firmata e l'informativa consegnata al banco (voce «adesione-e-documento»).
  // Dalla 3c anche l'account creato al banco.
  tipo:
    | "fermato"
    | "riaperto"
    | "recapito-cambiato"
    | "nome-cambiato"
    | "forma-cambiata"
    | "adesione-firmata"
    | "informativa-consegnata"
    | "account-creato"
    | "uscita-da-tutti"
    // Il conto per i bonifici, senza l'IBAN (sessione 7d).
    | "conto-scritto"
    | "conto-cambiato";
  // Dove o come è successo: «banco» solo se in agenzia (sessione 7d, per l'informativa).
  fonte: string;
  il: Date;
  // Chi l'ha fatto in agenzia, o la persona stessa («uscita-da-tutti», sessione 4d).
  da: string;
  motivo: Motivo | "fermo-da-solo" | null;
  nota: string | null;
  canale: Canale | null;
  prima: string | null;
  dopo: string | null;
  passkeyCancellate: number | null;
};

export type Scheda = {
  personaId: string;
  nome: string;
  cognome: string;
  // Una persona creata in ufficio non ha ancora l'account: nasce al banco, con email o cellulare verificati (scelta
  // dell'agente D del pezzo 2). La sua pagina si apre lo stesso, senza le azioni dell'accesso.
  conAccount: boolean;
  forma: Forma | null;
  // La riga «chi è e dove» sotto il nome e i rapporti con le case, per le case della persona e per «Cosa vede».
  riga: string;
  rapporti: RapportoDellaPersona[];
  // Le società che rappresenta o ha rappresentato, con le loro case (sessione 2-bis c).
  perLeSocieta: RappresentanzaConLeCase[];
  ultimoAccesso: Date | null;
  email: string | null;
  cellulare: string | null;
  stato: Stato;
  passkey: number;
  // I cambi di recapito in corso: il codice è partito e aspetta, fino a scadeIl.
  cambi: { canale: Canale; verso: string; riapre: boolean; partitoIl: Date; scadeIl: Date }[];
  modifiche: Fatto[];
  alBanco: CasaDaChiudere[];
  // Il giorno in cui ha ricevuto l'informativa al banco, una volta per persona (sessione 3b).
  informativa: string | null;
  // Come è arrivata: «al banco» si dice solo se è vero (sessione 7d).
  informativaCome: ComeArrivaLInformativa | null;
  // L'inquilino al banco (sessione 3c): le case di cui è inquilino con «Dove si paga» da consegnare, o consegnato oggi.
  perLInquilino: CasaDellInquilino[];
  perIncassare: DaIncassare[];
  // Un bonifico sul conto di ƎE si registra per ogni affitto, anche finito con dei mesi aperti o non ancora cominciato (sessione 7b).
  perIlBonifico: AffittoDaPagare[];
  // Che cosa c'è da consegnare a questa persona, o alla società che rappresenta oggi, casa per casa (sessione 6b).
  perConsegnare: DaConsegnareInElenco[];
  ultimiPagamenti: UltimoPagamento[];
  // Il conto su cui riceve i soldi (null se non li riceve), e quello delle società che rappresenta oggi (sessione 7d).
  conto: ContoPerLaPagina | null;
  contiDelleSocieta: ContoDellaSocieta[];
  // L'adesione da inquilino, una per persona (sessione 3c).
  adesioneDaInquilino: string | null;
  // L'account nasce solo con un'adesione: la sua o quella della società che rappresenta oggi (sessione 3c).
  puoAvereAccount: boolean;
  // Il giorno (a Roma) in cui l'account è nato al banco con «Crea l'account», dal suo fatto nel quaderno.
  accountCreatoIl: string | null;
  // «Crea l'account» in corso: il codice è partito e aspetta, fino a scadeIl.
  creazione: { verso: string; partitoIl: Date; scadeIl: Date } | null;
};

// Una richiesta sola per la persona, il suo account se c'è, le sue case e «Modifiche»: la pagina della persona ha anche da
// segnarla fra gli aperti di recente, e resta nel suo tetto (prova/tetti-velocita.json). I cambi in corso si leggono
// sempre, nella stessa richiesta: la carta «Accesso» dice quando il codice è partito (sessione 2c).
const modificheInJson = (voci: string[]) => sql`(
  select coalesce(json_agg(json_build_object('tipo', f.tipo, 'fonte', f.fonte, 'il', f.il,
    'da', coalesce(l.nome || ' ' || l.cognome, persona.nome || ' ' || persona.cognome),
    'motivo', f.motivo, 'nota', f.nota, 'canale', f.canale, 'prima', f.prima, 'dopo', f.dopo,
    'passkeyCancellate', f.passkey_cancellate) order by f.il desc, f.id desc), '[]')
  from fatto f left join account_di_lavoro l on l.id = f.da_lavoro_id
  -- Il quaderno della persona, solo per le voci che il guardiano lascia leggere a chi chiede.
  where f.persona_id = persona.id and f.voce = any(${`{${voci.join(",")}}`}::text[]))`;

export async function schedaDiAccesso(
  db: Database,
  operatore: Operatore,
  personaId: string,
  { oggi = oggiARoma() } = {},
): Promise<Scheda | null> {
  if (!UUID.test(personaId)) return null;
  const [chi] = await db
    .select({
      accountId: account.id,
      nome: persona.nome,
      cognome: persona.cognome,
      forma: persona.forma,
      email: account.email,
      cellulare: account.cellulare,
      ultimoAccesso: account.ultimoAccesso,
      fermatoIl: account.fermatoIl,
      fermoDaSolo: limiteDiAccesso.fermoIl,
      passkey: sql<number>`(select count(*)::int from ${passkey} where ${passkey.accountId} = ${account.id})`,
      rapporti: sql<RapportoDellaPersona[]>`${rapportiInJson}`,
      perLeSocieta: sql<RappresentanzaConLeCase[]>`${rappresentanzeConLeCaseInJson}`,
      // «Da chiudere con …» (sessione 3a): nella stessa richiesta, così la pagina resta nel suo tetto.
      alBanco: sql<RigaDaChiudere[]>`${daChiudereInJson(sql`${persona.id}`, operatore.agenziaId, oggi)}`,
      informativa: sql<string | null>`(select i.giorno::text from informativa i where i.persona_id = ${persona.id})`,
      informativaCome: sql<ComeArrivaLInformativa | null>`(select i.come from informativa i where i.persona_id = ${persona.id})`,
      // L'inquilino al banco e l'account (sessione 3c), sempre nella stessa richiesta.
      perLInquilino: sql<RigaDellInquilino[]>`${perLInquilinoInJson(sql`${persona.id}`, operatore.agenziaId, oggi)}`,
      // «Registra l'incasso» (sessione 5b) e «Registra il bonifico» (sessione 7b).
      affitti: sql<AffittoDaPagare[]>`${affittiDaPagareInJson({ persona: sql`${persona.id}` }, operatore.agenziaId, oggi)}`,
      // «Registra la consegna» (sessione 6b).
      perConsegnare: sql<RigaInElenco[]>`${daConsegnareAllaPersonaInJson(sql`${persona.id}`, operatore.agenziaId, oggi)}`,
      // Il conto su cui riceve i soldi, e quello delle società che rappresenta (sessione 7d).
      conto: sql<Parameters<typeof contoPerLaPagina>[0]>`${contoPerLaPaginaInSql(sql`${persona.agenziaId}`, sql`${persona.id}`, sql`null::uuid`, oggi)}`,
      contiDelleSocieta: sql<ContoDellaSocieta[]>`${contiDelleSocietaInSql(sql`${persona.id}`, operatore.agenziaId, oggi)}`,
      ultimiPagamenti: sql<UltimoPagamento[]>`${ultimiPagamentiInJson(sql`${persona.id}`, operatore.agenziaId, oggi)}`,
      adesioneDaInquilino: sql<string | null>`(select a.giorno::text from adesione a where a.persona_id = ${persona.id} and a.ruolo = 'inquilino')`,
      puoAvereAccount: sql<boolean>`${conAdesioneInSql(sql`${persona.id}`, oggi)}`,
      creazione: sql<{ canale: Canale; nuovo: string; partitoIl: string; scadeIl: string } | null>`(
        select json_build_object('canale', k.canale, 'nuovo', k.nuovo, 'partitoIl', k.creato_il, 'scadeIl', k.scade_il)
        from creazione_di_account k
        where k.persona_id = ${persona.id} and k.scade_il > now() and k.tentativi < ${TENTATIVI_DELL_ACCOUNT})`,
      accountCreatoIl: sql<string | null>`(select to_char(f.il at time zone 'Europe/Rome', 'YYYY-MM-DD') from fatto f
        where f.persona_id = ${persona.id} and f.voce = 'accesso' and f.tipo = 'account-creato' order by f.il limit 1)`,
      modifiche: sql<(Omit<Fatto, "il"> & { il: string })[]>`${modificheInJson(vociDelQuaderno(comeChi(operatore)))}`,
      cambi: sql<{ canale: Canale; nuovo: string; riapre: boolean; partitoIl: string; scadeIl: string }[]>`(
        select coalesce(json_agg(json_build_object('canale', c.canale, 'nuovo', c.nuovo, 'riapre', c.riapre,
          'partitoIl', c.creato_il, 'scadeIl', c.scade_il) order by c.canale), '[]')
        from ${cambioDiRecapito} c
        where c.account_id = ${account.id} and c.scade_il > now() and c.tentativi < ${TENTATIVI_DEL_CAMBIO})`,
    })
    .from(persona)
    .leftJoin(account, and(eq(account.personaId, persona.id), eq(account.tipo, "cliente")))
    .leftJoin(limiteDiAccesso, eq(limiteDiAccesso.accountId, account.id))
    .where(and(eq(persona.id, personaId), filtroDellePersone(comeChi(operatore), "accesso")))
    // Preparata una volta per collegamento (sessione 7e): PostgreSQL passava 9 ms su 10 a farne il piano, a ogni apertura. Il testo
    // deve restare sempre lo stesso: ciò che cambia con la persona, l'operatore o il giorno va nei valori, se no pg la rifiuta.
    .prepare("scheda_di_accesso")
    .execute();
  if (!chi) return null;
  const { accountId } = chi;
  const modifiche: Fatto[] = chi.modifiche.map((f) => ({ ...f, il: new Date(f.il) }));

  const cambi = chi.cambi.map((c) => ({
    canale: c.canale,
    verso: mostraRecapito(c.canale === "email" ? { tipo: "email", email: c.nuovo } : { tipo: "cellulare", cellulare: c.nuovo }),
    riapre: c.riapre,
    partitoIl: new Date(c.partitoIl),
    scadeIl: new Date(c.scadeIl),
  }));

  // Lo stato viene dall'account; il fatto più recente dice chi e perché. Un account fermo senza il suo fatto (solo se
  // cambiato a mano nel database) resta fermo, con «altro», e si può riaprire come riapriDentro.
  let stato: Stato = { tipo: "attivo" };
  const fermo = modifiche.find((f) => f.tipo === "fermato");
  if (chi.fermatoIl) {
    const motivo = fermo?.motivo && fermo.motivo !== "fermo-da-solo" ? fermo.motivo : "altro";
    stato = { tipo: "fermato", il: chi.fermatoIl, da: fermo?.da ?? "ƎE", motivo, nota: fermo?.nota ?? null };
  } else if (chi.fermoDaSolo) {
    stato = { tipo: "fermo-da-solo", il: chi.fermoDaSolo };
  }
  return {
    personaId,
    nome: chi.nome,
    cognome: chi.cognome,
    forma: chi.forma,
    conAccount: accountId !== null,
    riga: chiEDove(chi.rapporti, oggi, chi.perLeSocieta),
    rapporti: chi.rapporti,
    perLeSocieta: chi.perLeSocieta,
    alBanco: caseDaChiudere(chi.alBanco),
    informativa: chi.informativa,
    informativaCome: chi.informativaCome,
    perLInquilino: caseDellInquilino(chi.perLInquilino),
    perIncassare: daIncassareOggi(chi.affitti, oggi),
    perIlBonifico: chi.affitti.filter((a, n, tutti) => tutti.findIndex((b) => b.locazioneId === a.locazioneId && b.societaId === a.societaId) === n),
    perConsegnare: chi.perConsegnare.map(inElenco),
    ultimiPagamenti: chi.ultimiPagamenti,
    conto: contoPerLaPagina(chi.conto),
    contiDelleSocieta: chi.contiDelleSocieta,
    adesioneDaInquilino: chi.adesioneDaInquilino,
    puoAvereAccount: chi.puoAvereAccount,
    accountCreatoIl: chi.accountCreatoIl,
    creazione: chi.creazione
      ? {
          verso: mostraRecapito(
            chi.creazione.canale === "email" ? { tipo: "email", email: chi.creazione.nuovo } : { tipo: "cellulare", cellulare: chi.creazione.nuovo },
          ),
          partitoIl: new Date(chi.creazione.partitoIl),
          scadeIl: new Date(chi.creazione.scadeIl),
        }
      : null,
    ultimoAccesso: chi.ultimoAccesso,
    email: chi.email === null ? null : emailVera(chi.email),
    cellulare: chi.cellulare,
    stato,
    passkey: chi.passkey,
    cambi,
    modifiche,
  };
}

// Un avviso alla persona: all'email se c'è, altrimenti per SMS (dal tetto del giorno). Un avviso che non parte non
// annulla niente; nel registro solo il tipo dell'errore. Dice se è partito. Lo usa anche «Adesione attiva» (sessione 3b).
export async function avvisa(
  db: Database,
  a: { email: string | null; cellulare: string | null },
  tipo: "accesso-fermato" | "recapito-cambiato" | "adesione-attiva",
  testo: { oggetto: string; email: string; sms: string },
) {
  try {
    if (a.email) await invia({ canale: "email", a: a.email, tipo, oggetto: testo.oggetto, testo: testo.email });
    else if (a.cellulare) await inviaAvvisoPerSms(db, { canale: "sms", a: a.cellulare, tipo, testo: testo.sms });
    else return false;
    return true;
  } catch (errore) {
    console.error(`Avviso ${tipo} non partito: ${errore instanceof Error ? errore.name : "errore"}`);
    return false;
  }
}

// --- «Ferma l'accesso»: ogni modo di entrare si ferma, le sessioni si chiudono, la persona riceve l'avviso.
export type EsitoFerma =
  | { esito: "fermato" }
  | { esito: "gia-fermo" }
  | { esito: "motivo-mancante" }
  | { esito: "nota-mancante" }
  | { esito: "non-trovata" };

export async function fermaLAccesso(
  { db }: Accesso,
  operatore: Operatore,
  personaId: string,
  { motivo, nota }: { motivo: string; nota?: string },
): Promise<EsitoFerma> {
  const chi = await clienteDellAgenzia(db, operatore, personaId);
  if (!chi) return { esito: "non-trovata" };
  if (!eMotivo(motivo)) return { esito: "motivo-mancante" };
  const riga = motivo === "altro" ? (nota ?? "").trim().replace(/\s+/g, " ").slice(0, LUNGHEZZA_DELLA_NOTA) : null;
  if (motivo === "altro" && !riga) return { esito: "nota-mancante" };

  // Prima la riga dell'account (un solo «Ferma» passa), poi il fatto e la chiusura delle sessioni, tutto insieme.
  const il = await db.transaction(async (tx) => {
    const [fermato] = await tx
      .update(account)
      .set({ fermatoIl: sql`now()` })
      .where(and(eq(account.id, chi.accountId), isNull(account.fermatoIl)))
      .returning({ il: account.fermatoIl });
    if (!fermato?.il) return null;
    await tx.insert(quaderno).values({
      ...DAL_BANCO,
      personaId: chi.personaId,
      tipo: "fermato",
      motivo,
      nota: riga,
      daLavoroId: operatore.accountDiLavoroId,
      il: fermato.il,
    });
    await tx.delete(sessione).where(eq(sessione.accountId, chi.accountId));
    return fermato.il;
  });
  if (!il) return { esito: "gia-fermo" };
  await avvisa(db, { email: emailVera(chi.email), cellulare: chi.cellulare }, "accesso-fermato", avvisoDelFermoDaEE(il));
  return { esito: "fermato" };
}

// --- «Riapri l'accesso»: toglie il blocco di ƎE e quello dopo 10 codici sbagliati, azzera gli errori di fila.
// Dopo un blocco di ƎE le passkey della persona si cancellano sempre; dopo il blocco da solo restano (era fermo solo
// il codice). Con il telefono o l'email persi o rubati serve la scelta esplicita «L'ha ritrovato: riapri».
export type EsitoRiapri =
  | { esito: "riaperto"; passkey: number }
  | { esito: "non-fermo" }
  | { esito: "serve-la-scelta" }
  | { esito: "non-trovata" };

type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function riapriDentro(
  tx: Transazione,
  { accountId, personaId }: { accountId: string; personaId: string },
  operatore: Operatore,
  ritrovato: boolean,
): Promise<EsitoRiapri> {
  // La riga dell'account resta bloccata fino alla fine: due riaperture insieme si mettono in fila.
  const [stato] = await tx
    .select({ fermatoIl: account.fermatoIl, fermoDaSolo: limiteDiAccesso.fermoIl })
    .from(account)
    .leftJoin(limiteDiAccesso, eq(limiteDiAccesso.accountId, account.id))
    .where(eq(account.id, accountId))
    .for("update", { of: account });
  if (!stato?.fermatoIl && !stato?.fermoDaSolo) return { esito: "non-fermo" };

  let motivo: Motivo | "fermo-da-solo" = "fermo-da-solo";
  let cancellate: number | null = null;
  if (stato.fermatoIl) {
    const [ultimo] = await tx
      .select({ motivo: quaderno.motivo })
      .from(quaderno)
      .where(and(eq(quaderno.personaId, personaId), eq(quaderno.voce, "accesso"), eq(quaderno.tipo, "fermato")))
      .orderBy(desc(quaderno.il), desc(quaderno.id))
      .limit(1);
    motivo = ultimo?.motivo && ultimo.motivo !== "fermo-da-solo" ? ultimo.motivo : "altro";
    if (motivo === "perso-o-rubato" && !ritrovato) return { esito: "serve-la-scelta" };
    await tx.update(account).set({ fermatoIl: null }).where(eq(account.id, accountId));
    cancellate = (await tx.delete(passkey).where(eq(passkey.accountId, accountId)).returning({ id: passkey.id })).length;
  }
  // Riaprire toglie il blocco e azzera gli errori di fila (ARCHITECTURE.md, esiti della 1.4b) e i codici chiesti:
  // l'operatore ha appena controllato che sia la persona, che chiede un codice subito, senza aspettare quelli di chi
  // provava a indovinare.
  await tx
    .update(limiteDiAccesso)
    .set({ erroriDiFila: 0, pausaFinoAl: null, fermoIl: null, codiciChiesti: sql`'{}'` })
    .where(eq(limiteDiAccesso.accountId, accountId));
  await tx.insert(quaderno).values({
    ...DAL_BANCO,
    personaId,
    tipo: "riaperto",
    motivo,
    passkeyCancellate: cancellate,
    daLavoroId: operatore.accountDiLavoroId,
  });
  return { esito: "riaperto", passkey: cancellate ?? 0 };
}

export async function riapriLAccesso(
  { db }: Accesso,
  operatore: Operatore,
  personaId: string,
  { ritrovato = false }: { ritrovato?: boolean },
): Promise<EsitoRiapri> {
  const chi = await clienteDellAgenzia(db, operatore, personaId);
  if (!chi) return { esito: "non-trovata" };
  return db.transaction((tx) => riapriDentro(tx, chi, operatore, ritrovato));
}

// --- Cambio di email e cellulare al banco: il documento spuntato, un codice al recapito nuovo che la persona legge
// all'operatore, poi il cambio con il recapito di prima conservato nei fatti, l'uscita da tutti i dispositivi e
// l'avviso al vecchio recapito.
export type EsitoCodiceDelCambio =
  | { esito: "partito"; verso: string }
  | { esito: "documento-mancante" }
  | { esito: "non-valido" }
  | { esito: "uguale" }
  | { esito: "gia-usato" }
  | { esito: "sms-finiti" }
  | { esito: "non-partito" }
  | { esito: "non-trovata" };

export type EsitoConfermaDelCambio =
  | { esito: "cambiato"; avvisoPartito: boolean; riaperto: boolean }
  | { esito: "sbagliato"; restano: number }
  | { esito: "esaurito" }
  | { esito: "scaduto" }
  | { esito: "nessun-cambio" }
  | { esito: "gia-usato" }
  | { esito: "non-valido" }
  | { esito: "non-trovata" };

// L'impronta lega il codice alla persona, alla strada e al recapito nuovo: con un recapito diverso non vale.
const improntaDelCambio = (accountId: string, canale: Canale, nuovo: string, codice: string) =>
  createHmac("sha256", segreto()).update(`cambio:${accountId}:${canale}:${nuovo}:${codice}`).digest();

const attuale = (chi: Pick<ClienteAlBanco, "email" | "cellulare">, canale: Canale) =>
  canale === "email" ? emailVera(chi.email) : chi.cellulare;

export async function giaUsato(db: Database, canale: Canale, nuovo: string) {
  const [trovato] = await db
    .select({ id: account.id })
    .from(account)
    .where(canale === "email" ? eq(account.email, nuovo) : eq(account.cellulare, nuovo))
    .limit(1);
  return trovato !== undefined;
}

export async function mandaCodiceDelCambio(
  { db }: Accesso,
  operatore: Operatore,
  personaId: string,
  { canale, scritto, documento, riapre = false }: { canale: Canale; scritto: string; documento: boolean; riapre?: boolean },
): Promise<EsitoCodiceDelCambio> {
  const chi = await clienteDellAgenzia(db, operatore, personaId);
  if (!chi) return { esito: "non-trovata" };
  if (!documento) return { esito: "documento-mancante" };
  const letto = leggiRecapito(scritto);
  if (!letto || (letto.tipo === "email") !== (canale === "email")) return { esito: "non-valido" };
  const nuovo = letto.tipo === "email" ? letto.email : letto.cellulare;
  if (nuovo === attuale(chi, canale)) return { esito: "uguale" };
  if (await giaUsato(db, canale, nuovo)) return { esito: "gia-usato" };

  // Per SMS il codice passa dal tetto del giorno, prima di toccare un cambio già in corso.
  const numeroSms = canale === "cellulare" ? await prenotaUnSms(db) : null;
  if (canale === "cellulare" && numeroSms === null) return { esito: "sms-finiti" };

  const codice = String(randomInt(1_000_000)).padStart(6, "0");
  const impronta = improntaDelCambio(chi.accountId, canale, nuovo, codice).toString("base64url");
  const valori = {
    nuovo,
    impronta,
    scadeIl: sql`now() + make_interval(mins => ${MINUTI_DEL_CODICE_DEL_CAMBIO})`,
    tentativi: 0,
    riapre,
    daLavoroId: operatore.accountDiLavoroId,
    creatoIl: sql`now()`,
  };
  await db
    .insert(cambioDiRecapito)
    .values({ accountId: chi.accountId, canale, ...valori })
    .onConflictDoUpdate({ target: [cambioDiRecapito.accountId, cambioDiRecapito.canale], set: valori });

  const testo = testoDelCodiceDelCambio(codice);
  try {
    await (canale === "email"
      ? invia({ canale: "email", a: nuovo, tipo: "codice-cambio", oggetto: testo.oggetto, testo: testo.email })
      : invia({ canale: "sms", a: nuovo, tipo: "codice-cambio", testo: testo.sms }));
  } catch (errore) {
    if (numeroSms !== null) await restituisciUnSms(db);
    await db
      .delete(cambioDiRecapito)
      .where(and(eq(cambioDiRecapito.accountId, chi.accountId), eq(cambioDiRecapito.impronta, impronta)));
    console.error(`Codice del cambio non partito: ${errore instanceof Error ? errore.name : "errore"}`);
    return { esito: "non-partito" };
  }
  await seEraLUltimoSms(numeroSms);
  return { esito: "partito", verso: mostraRecapito(letto) };
}

const violaUnicita = (errore: unknown) => {
  const codice = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return codice(errore) === "23505" || codice((errore as { cause?: unknown } | null)?.cause) === "23505";
};

export async function confermaCambio(
  { db }: Accesso,
  operatore: Operatore,
  personaId: string,
  { canale, codice }: { canale: Canale; codice: string },
): Promise<EsitoConfermaDelCambio> {
  const chi = await clienteDellAgenzia(db, operatore, personaId);
  if (!chi) return { esito: "non-trovata" };
  const cifre = codice.replace(/\s/g, "");
  if (!/^\d{6}$/.test(cifre)) return { esito: "non-valido" };

  // Un tentativo in più, contato prima del confronto, con una sola istruzione: al massimo 3 per codice.
  const questo = and(eq(cambioDiRecapito.accountId, chi.accountId), eq(cambioDiRecapito.canale, canale));
  const [tentato] = await db
    .update(cambioDiRecapito)
    .set({ tentativi: sql`${cambioDiRecapito.tentativi} + 1` })
    .where(and(questo, gt(cambioDiRecapito.scadeIl, sql`now()`), lt(cambioDiRecapito.tentativi, TENTATIVI_DEL_CAMBIO)))
    .returning({
      id: cambioDiRecapito.id,
      impronta: cambioDiRecapito.impronta,
      nuovo: cambioDiRecapito.nuovo,
      riapre: cambioDiRecapito.riapre,
      tentativi: cambioDiRecapito.tentativi,
    });
  if (!tentato) {
    const [perche] = await db
      .select({ scaduto: sql<boolean>`${cambioDiRecapito.scadeIl} <= now()`, tentativi: cambioDiRecapito.tentativi })
      .from(cambioDiRecapito)
      .where(questo);
    if (!perche) return { esito: "nessun-cambio" };
    return perche.tentativi >= TENTATIVI_DEL_CAMBIO ? { esito: "esaurito" } : { esito: "scaduto" };
  }
  const atteso = Buffer.from(tentato.impronta, "base64url");
  const scritta = improntaDelCambio(chi.accountId, canale, tentato.nuovo, cifre);
  if (atteso.length !== scritta.length || !timingSafeEqual(atteso, scritta)) {
    const restano = TENTATIVI_DEL_CAMBIO - tentato.tentativi;
    return restano > 0 ? { esito: "sbagliato", restano } : { esito: "esaurito" };
  }

  let fatto: { prima: string | null; riaperto: boolean } | null;
  try {
    fatto = await db.transaction(async (tx) => {
      // Il cambio si prende una volta sola: con due conferme insieme, la seconda non lo trova più.
      const [preso] = await tx
        .delete(cambioDiRecapito)
        .where(and(eq(cambioDiRecapito.id, tentato.id), eq(cambioDiRecapito.impronta, tentato.impronta)))
        .returning({ id: cambioDiRecapito.id });
      if (!preso) return null;
      const [ora] = await tx
        .select({ email: account.email, cellulare: account.cellulare })
        .from(account)
        .where(eq(account.id, chi.accountId))
        .for("update");
      if (!ora) return null;
      const prima = attuale(ora, canale);
      await tx
        .update(account)
        .set(
          canale === "email"
            ? { email: tentato.nuovo, emailVerificata: true, aggiornatoIl: sql`now()` }
            : { cellulare: tentato.nuovo, cellulareVerificato: true, aggiornatoIl: sql`now()` },
        )
        .where(eq(account.id, chi.accountId));
      await tx.insert(quaderno).values({
        ...DAL_BANCO,
        personaId: chi.personaId,
        tipo: "recapito-cambiato",
        canale,
        prima,
        dopo: tentato.nuovo,
        daLavoroId: operatore.accountDiLavoroId,
      });
      // Un cambio chiude tutte le sessioni («Accesso», «Sessioni») e i codici in corso verso il vecchio recapito.
      await tx.delete(sessione).where(eq(sessione.accountId, chi.accountId));
      if (prima) {
        const vecchio = canale === "email" ? IDENTIFICATIVO.email(prima) : IDENTIFICATIVO.sms(prima);
        await tx.delete(verifica).where(inArray(verifica.identificativo, [vecchio]));
      }
      await tx
        .update(limiteDiAccesso)
        .set({ codiceScadeIl: null, tentativiSulCodice: 0, canale: null })
        .where(eq(limiteDiAccesso.accountId, chi.accountId));
      const riaperto = tentato.riapre ? (await riapriDentro(tx, chi, operatore, true)).esito === "riaperto" : false;
      return { prima, riaperto };
    });
  } catch (errore) {
    // Lo stesso recapito appena dato a un altro account, nello stesso momento: lo dice il database.
    if (violaUnicita(errore)) return { esito: "gia-usato" };
    throw errore;
  }
  if (!fatto) return { esito: "nessun-cambio" };

  const avvisoPartito = fatto.prima
    ? await avvisa(
        db,
        canale === "email" ? { email: fatto.prima, cellulare: null } : { email: null, cellulare: fatto.prima },
        "recapito-cambiato",
        avvisoDelCambio(canale, new Date(), copriRecapito(tentato.nuovo)),
      )
    : false;
  return { esito: "cambiato", avvisoPartito, riaperto: fatto.riaperto };
}
