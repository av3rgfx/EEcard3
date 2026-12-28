import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { filtroDellePersone, oggiARoma } from "../guardiano/guardiano.server.ts";
import { avvisaDellAdesione, meseDi, type Avviso } from "./adesione.server.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import {
  causaleDi,
  COME_ARRIVA_IL_FOGLIO,
  fonteDiComeArriva,
  IN_AGENZIA,
  leggiComeArriva,
  type ComeArrivaIlFoglio,
  type ErroriDiComeArriva,
  type ModuloDiComeArriva,
} from "./conto.ts";
import { nomeDeiMesi } from "./correzione.ts";
import { firmatariInJson, incaricoInJson, statoDellIncarico, type RigaDellIncarico } from "./incarico.server.ts";
import {
  cosaMancaAllIncarico,
  idDelFirmatario,
  nomeDelFirmatario,
  type DovePaga,
  type Firmatario,
  type Preferenza,
  type StatoDellIncarico,
} from "./incarico.ts";

// L'inquilino al banco (pezzo 3, sessione 3c; proposta 3 e scelte B, G e I del ticket
// .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md; PRODUCT.md §10.2, punto 2, e §12,
// 21/12/2026; DESIGN.md, «Al banco»; ARCHITECTURE.md, «Esiti della sessione 3c»). Nell'«Al banco» dell'inquilino:
// «Dove si paga» da stampare e consegnare, preso dalla versione in vigore dell'incarico firmata da tutti i proprietari;
// l'informativa (adesione.server.ts); l'adesione gratuita da inquilino, se la vuole; l'account (account-al-banco.server.ts).
// La casa non aspetta l'inquilino: si attiva senza di lui (D4). Ogni funzione tocca solo persone e case dell'agenzia di
// chi lavora: la voce «adesione-e-documento» della persona e la casa della stessa agenzia, scritte nelle richieste. Una
// persona o una casa che non c'è e una che non è tua danno la stessa risposta: «non-trovata».

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });
const VOCE = "adesione-e-documento";
const vincoloDi = (e: unknown): string | undefined => {
  const errore = e as { constraint?: string; cause?: { constraint?: string } } | null;
  return errore?.constraint ?? errore?.cause?.constraint;
};
type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];

// La consegna all'inquilino di «Dove si paga» della versione in vigore dell'incarico della casa: le sue righe (una o
// nessuna), da unire con «left join lateral», così la richiesta la cerca una volta sola. Vale anche quella di una versione
// di prima, se dice le stesse cose a chi abita: una regola del compenso aggiunta (sessione 6a) non lo riguarda. Il foglio vale per il
// conto che ha scritto sopra (sessione 7d): se il conto è cambiato, o l'IBAN prima non c'era, è di nuovo da consegnare. «fino»: fino
// a che giorno si dice che è fatta oggi, anche se è arrivata prima.
const consegnaInSql = (inquilino: SQL, casa: SQL, conto: SQL) => sql`(
  select dp.giorno, dp.come, greatest(dp.giorno, (dp.creata_il at time zone 'Europe/Rome')::date) as fino from dove_si_paga dp
  where dp.inquilino_id = ${inquilino} and dp.conto_id is not distinct from ${conto}
    and dp.incarico_id in (
      select i.id from incarico i join lateral (select * from incarico v where v.casa_id = ${casa} order by v.versione desc limit 1) ora on true
      where i.casa_id = ${casa} and i.dove_paga = ora.dove_paga
        and (i.indicata_persona_id, i.indicata_societa_id) is not distinct from (ora.indicata_persona_id, ora.indicata_societa_id))
  order by dp.giorno desc limit 1)`;

// Il conto su cui si paga in una casa, oggi: una riga o nessuna.
const contoInSql = (casa: SQL, oggi: string) => sql`(select k.* from conto_bancario k where k.id = conto_della_casa(${casa}, ${oggi}::date))`;
// Quando il foglio è da rifare: ne ha già avuto uno, con un altro conto o senza.
const giaAvutoInSql = (inquilino: SQL) => sql`exists (select from dove_si_paga dp where dp.inquilino_id = ${inquilino})`;

// Come e quando il foglio è arrivato a chi abita, o perché manca. «conto»: l'identificativo del conto scritto sul foglio di adesso,
// mai l'IBAN; vuoto se si paga in agenzia o se l'IBAN non c'è. «cambiatoIl»: da quando il conto è quello nuovo, se il foglio che ha
// in mano è di prima.
// «finale»: le ultime quattro cifre, per confrontare il foglio che si ha in mano con quello da consegnare.
export type FoglioConsegnato = { consegnatoIl: string | null; come: ComeArrivaIlFoglio | null; conto: string | null; finale: string | null; cambiatoIl: string | null };
const foglioInJson = (inquilino: SQL) => sql`'consegnatoIl', d.giorno, 'come', d.come, 'conto', k.id, 'finale', right(k.iban, 4),
  'cambiatoIl', case when d.giorno is null and ${giaAvutoInSql(inquilino)} then k.giorno end`;

// --- La carta «Da chiudere» dell'inquilino nella pagina della persona: le case di cui è inquilino oggi o dai giorni
// dopo, finché manca «Dove si paga» della versione in vigore o l'informativa, e poi fino a sera (come la casa attivata oggi). Si
// parte dai rapporti della persona, letti per chiave.
export type CasaDellInquilino = Indirizzo & FoglioConsegnato & { casaId: string; indirizzo: string; stato: StatoDellIncarico };
type RigaDellInquilino = Indirizzo & FoglioConsegnato & { casaId: string; preferenza: Preferenza | null; incarico: RigaDellIncarico | null; firmatari: Firmatario[] };

export const perLInquilinoInJson = (persona: SQL, agenziaId: string, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object('casaId', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno,
      'comune', c.comune, 'preferenza', c.consegna_preferita, 'incarico', ${incaricoInJson(sql`c.id`)},
      'firmatari', ${firmatariInJson(sql`c.id`, oggi)}, ${foglioInJson(sql`x.id`)}) order by c.creata_il, c.id), '[]')
  from inquilino x
    join locazione l on l.id = x.locazione_id
    join casa c on c.id = l.casa_id
    left join lateral ${contoInSql(sql`c.id`, oggi)} k on true
    left join lateral ${consegnaInSql(sql`x.id`, sql`c.id`, sql`k.id`)} d on true
    left join informativa i on i.persona_id = x.persona_id
  where x.persona_id = ${persona} and x.agenzia_id = ${agenziaId} and (x.al is null or x.al >= ${oggi}::date)
    and (d.giorno is null or i.giorno is null or greatest(d.fino, i.giorno, (i.creata_il at time zone 'Europe/Rome')::date) >= ${oggi}::date))`;

// --- «Dove si paga» nella scheda della casa (sessione 7d): chi abita qui e se ha in mano il foglio con il conto di adesso. Resta lì
// finché non è fatto, anche se il conto è cambiato mesi prima e nessuno è più passato in agenzia. Solo le persone: per una società in
// affitto il foglio arriva con il pezzo 17-bis.
export type FoglioDiChiAbita = FoglioConsegnato & { personaId: string; nome: string };
export const doveSiPagaInJson = (casa: SQL, locazione: SQL, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object('personaId', p.id, 'nome', p.nome || ' ' || p.cognome, ${foglioInJson(sql`x.id`)}) order by x.creato_il, x.id), '[]')
  from inquilino x join persona p on p.id = x.persona_id and p.agenzia_id = x.agenzia_id
    left join lateral ${contoInSql(casa, oggi)} k on true
    left join lateral ${consegnaInSql(sql`x.id`, casa, sql`k.id`)} d on true
  where x.locazione_id = ${locazione} and (x.al is null or x.al >= ${oggi}::date))`;

export function caseDellInquilino(righe: RigaDellInquilino[]): CasaDellInquilino[] {
  return righe.map((r) => ({
    casaId: r.casaId,
    via: r.via,
    civico: r.civico,
    interno: r.interno,
    comune: r.comune,
    indirizzo: indirizzoBreve(r),
    stato: statoDellIncarico(r.incarico, r.firmatari, r.preferenza),
    consegnatoIl: r.consegnatoIl,
    come: r.come,
    conto: r.conto,
    finale: r.finale,
    cambiatoIl: r.cambiatoIl,
  }));
}
export type { RigaDellInquilino };

// La persona inquilina di una casa dell'agenzia, con l'incarico e il conto in vigore: una richiesta sola.
type ContoSulFoglio = { id: string; intestatario: string; iban: string; giorno: string };
async function inquilinoDellaCasa(db: Database | Transazione, operatore: Operatore, personaId: string, casaId: string, oggi: string) {
  if (!UUID.test(personaId) || !UUID.test(casaId)) return null;
  const [riga] = (
    await db.execute<
      Indirizzo & {
        inquilino: string;
        agenzia: string;
        indirizzoDellAgenzia: string | null;
        telefonoDellAgenzia: string | null;
        preferenza: Preferenza | null;
        incarico: RigaDellIncarico | null;
        firmatari: Firmatario[];
        inquilinoId: string | null;
        locazioneId: string | null;
        consegnatoIl: string | null;
        conto: ContoSulFoglio | null;
      }
    >(sql`
      select persona.nome || ' ' || persona.cognome as inquilino, a.nome as agenzia, a.indirizzo as "indirizzoDellAgenzia", a.telefono as "telefonoDellAgenzia",
        c.via, c.civico, c.interno, c.comune, c.consegna_preferita as preferenza,
        ${incaricoInJson(sql`c.id`)} as incarico, ${firmatariInJson(sql`c.id`, oggi)} as firmatari,
        x.id as "inquilinoId", x.locazione_id as "locazioneId", d.giorno::text as "consegnatoIl",
        case when k.id is not null then json_build_object('id', k.id, 'intestatario', k.intestatario, 'iban', k.iban, 'giorno', k.giorno) end as conto
      from persona
        join casa c on c.id = ${casaId} and c.agenzia_id = ${operatore.agenziaId}
        join agenzia a on a.id = c.agenzia_id
        left join lateral (
          select x.id, x.locazione_id from inquilino x join locazione l on l.id = x.locazione_id
          where l.casa_id = c.id and x.persona_id = persona.id and x.agenzia_id = c.agenzia_id
            and (x.al is null or x.al >= ${oggi}::date)
          order by x.dal desc, x.id limit 1) x on true
        left join lateral ${contoInSql(sql`c.id`, oggi)} k on true
        left join lateral ${consegnaInSql(sql`x.id`, sql`c.id`, sql`k.id`)} d on true
      where persona.id = ${personaId} and ${filtroDellePersone(comeChi(operatore), VOCE)}`)
  ).rows;
  if (!riga) return null;
  return { ...riga, stato: statoDellIncarico(riga.incarico, riga.firmatari, riga.preferenza) };
}

// --- «Dove si paga» da stampare (scelta B e proposta 3): ƎE in testa con il suo indirizzo, la casa, la proprietà,
// l'inquilino e dove paga, dalla versione in vigore dell'incarico firmata da tutti, con il conto dei bonifici (sessione 7d). Finché il
// conto non è scritto in Connetto, sul foglio c'è una riga da riempire a mano.
export type FoglioDoveSiPaga =
  | {
      esito: "foglio";
      agenzia: string;
      indirizzoDellAgenzia: string | null;
      // Vuoto finché ƎE non lo dà.
      telefonoDellAgenzia: string | null;
      casa: string;
      proprieta: string[];
      inquilino: string;
      dovePaga: DovePaga;
      // Con il bonifico al proprietario, il proprietario indicato nell'incarico.
      aChi: string | null;
      conto: ContoSulFoglio | null;
      // Quella di questo mese: chi paga cambia il mese ogni volta.
      causale: string;
      versione: number;
      consegnatoIl: string | null;
    }
  | { esito: "incarico-non-firmato"; manca: string }
  | { esito: "non-inquilino" }
  | { esito: "non-trovata" };

export async function foglioDoveSiPaga(
  db: Database | Transazione,
  operatore: Operatore,
  personaId: string,
  casaId: string,
  oggi = oggiARoma(),
): Promise<FoglioDoveSiPaga> {
  const riga = await inquilinoDellaCasa(db, operatore, personaId, casaId, oggi);
  if (!riga) return { esito: "non-trovata" };
  if (!riga.inquilinoId) return { esito: "non-inquilino" };
  const { stato } = riga;
  const manca = cosaMancaAllIncarico(stato);
  if (manca !== null || stato.versione === null || stato.dati.dovePaga === null) return { esito: "incarico-non-firmato", manca: manca ?? "manca l'incarico di gestione" };
  const indicata = stato.dati.indicata;
  const aChi =
    stato.dati.dovePaga === "bonifico-proprietario" && indicata
      ? (stato.firmatari.find((f) => f.tipo === indicata.tipo && idDelFirmatario(f) === indicata.id) ?? null)
      : null;
  return {
    esito: "foglio",
    agenzia: riga.agenzia,
    indirizzoDellAgenzia: riga.indirizzoDellAgenzia,
    telefonoDellAgenzia: riga.telefonoDellAgenzia,
    casa: indirizzoBreve(riga),
    proprieta: stato.firmatari.map(nomeDelFirmatario),
    inquilino: riga.inquilino,
    dovePaga: stato.dati.dovePaga,
    aChi: aChi ? nomeDelFirmatario(aChi) : null,
    conto: riga.conto,
    causale: causaleDi(nomeDeiMesi([oggi]), riga),
    versione: stato.versione,
    consegnatoIl: riga.consegnatoIl,
  };
}

// --- «Consegnato in agenzia» (proposta 3) o «Comunicato in un altro modo» (sessione 7d; PRODUCT.md §12, 26/12/2026: chi abita può
// non venire mai): una volta per inquilino, versione dell'incarico e conto, con il giorno, come è arrivato e il fatto nel quaderno del
// contratto. «conto»: quello che l'operatore aveva davanti, scritto sul foglio che consegna; se nel frattempo è cambiato, quel foglio
// non vale più. Il database rifiuta una consegna senza l'incarico in vigore firmato da tutti, o con un altro conto (migrazioni 0018
// e 0035).
export type ModuloDellaConsegna = ModuloDiComeArriva & { conto: string };
export type EsitoDelFoglio =
  | { esito: "consegnato" | "gia-consegnato" | "conto-cambiato" | "incarico-non-firmato" | "non-inquilino" | "non-trovata" }
  | { esito: "errori"; errori: ErroriDiComeArriva };
export async function consegnaDoveSiPaga(
  db: Database,
  operatore: Operatore,
  personaId: string,
  casaId: string,
  oggi = oggiARoma(),
  modulo: ModuloDellaConsegna = { ...IN_AGENZIA, conto: "" },
): Promise<EsitoDelFoglio> {
  const letto = leggiComeArriva(COME_ARRIVA_IL_FOGLIO, modulo, oggi);
  try {
    return await db.transaction(async (tx) => {
      const riga = await inquilinoDellaCasa(tx, operatore, personaId, casaId, oggi);
      if (!riga) return { esito: "non-trovata" } as const;
      if (!riga.inquilinoId || !riga.locazioneId) return { esito: "non-inquilino" } as const;
      if (cosaMancaAllIncarico(riga.stato) !== null || !riga.incarico) return { esito: "incarico-non-firmato" } as const;
      if (riga.consegnatoIl !== null) return { esito: "gia-consegnato" } as const;
      if ((riga.conto?.id ?? "") !== modulo.conto) return { esito: "conto-cambiato" } as const;
      if ("errori" in letto) return { esito: "errori", errori: letto.errori } as const;
      if (riga.conto && letto.giorno < riga.conto.giorno) return { esito: "errori", errori: { giorno: "prima-del-conto" } } as const;
      const scritta = await tx.execute(sql`
        with nuova as (
          insert into dove_si_paga (inquilino_id, incarico_id, agenzia_id, conto_id, come, giorno, da_lavoro_id)
          values (${riga.inquilinoId}, ${riga.incarico.id}, ${operatore.agenziaId}, ${riga.conto?.id ?? null}, ${letto.come}, ${letto.giorno}, ${operatore.accountDiLavoroId})
          on conflict do nothing
          returning id)
        insert into fatto (voce, tipo, fonte, da_lavoro_id, locazione_id, persona_id)
        select 'contratto', 'dove-si-paga-consegnato', ${fonteDiComeArriva(letto.come)}, ${operatore.accountDiLavoroId}, ${riga.locazioneId}::uuid, ${personaId}::uuid
        from nuova`);
      return (scritta.rowCount ?? 0) > 0 ? ({ esito: "consegnato" } as const) : ({ esito: "gia-consegnato" } as const);
    });
  } catch (e) {
    // Nello stesso istante una versione nuova dell'incarico, un proprietario aggiunto o un conto nuovo: il database l'ha visto prima.
    if (vincoloDi(e) === "dove_si_paga_valido") return { esito: "incarico-non-firmato" };
    if (vincoloDi(e) === "dove_si_paga_conto") return { esito: "conto-cambiato" };
    throw e;
  }
}

// --- L'adesione gratuita da inquilino, se la vuole (proposta 3; PRODUCT.md §10.2, punto 2): una per persona e ruolo
// (indice unico della 3b), firmata sul foglio dell'adesione stampato e segnata dall'operatore, il giorno di oggi. La casa
// non cambia. Dopo, «Adesione attiva» a chi ha l'account; senza, parte con l'account (scelta I).
export async function firmaAdesioneDaInquilino(
  db: Database,
  operatore: Operatore,
  casaId: string,
  personaId: string,
  oggi = oggiARoma(),
): Promise<{ esito: "firmata"; avviso: Avviso } | { esito: "gia-firmata" } | { esito: "non-inquilino" } | { esito: "non-trovata" }> {
  const firmata = await db.transaction(async (tx) => {
    const riga = await inquilinoDellaCasa(tx, operatore, personaId, casaId, oggi);
    if (!riga) return { esito: "non-trovata" } as const;
    if (!riga.inquilinoId) return { esito: "non-inquilino" } as const;
    const { rows: scritte } = await tx.execute<{ id: string }>(sql`
      insert into adesione (persona_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, da_lavoro_id)
      values (${personaId}, ${operatore.agenziaId}, 'inquilino', ${oggi}, ${personaId}, ${operatore.accountDiLavoroId})
      on conflict do nothing
      returning id`);
    const adesione = scritte[0];
    if (!adesione) return { esito: "gia-firmata" } as const;
    await tx.execute(sql`
      insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, adesione_id)
      values (${VOCE}, 'adesione-firmata', 'banco', ${operatore.accountDiLavoroId}, ${personaId}, ${adesione.id})`);
    return { esito: "firmata", casa: indirizzoBreve(riga), agenzia: riga.agenzia } as const;
  });
  if (firmata.esito !== "firmata") return firmata;
  const adesione = { casa: firmata.casa, agenzia: firmata.agenzia, mese: meseDi(oggi), ragioneSociale: null };
  return { esito: "firmata", avviso: await avvisaDellAdesione(db, personaId, adesione) };
}

// --- Il foglio dell'adesione da inquilino da stampare (scelta B): come quello da proprietario, gratuita, con le case
// di cui è inquilino oggi o dai giorni dopo. Senza la forma scelta, un testo senza genere (scelta Q).
export type FoglioDellAdesioneDaInquilino =
  | { esito: "foglio"; agenzia: string; intestata: string; forma: "femminile" | "maschile" | null; case: string[]; firmataIl: string | null }
  | { esito: "non-inquilino" }
  | { esito: "non-trovata" };

export async function foglioDellAdesioneDaInquilino(
  db: Database,
  operatore: Operatore,
  personaId: string,
  oggi = oggiARoma(),
): Promise<FoglioDellAdesioneDaInquilino> {
  if (!UUID.test(personaId)) return { esito: "non-trovata" };
  const [riga] = (
    await db.execute<{ nome: string; forma: "femminile" | "maschile" | null; agenzia: string; case: Indirizzo[]; firmataIl: string | null }>(sql`
      select persona.nome || ' ' || persona.cognome as nome, persona.forma, a.nome as agenzia,
        (select coalesce(json_agg(json_build_object('via', c.via, 'civico', c.civico, 'interno', c.interno, 'comune', c.comune)
            order by c.creata_il, c.id), '[]')
         from inquilino x join locazione l on l.id = x.locazione_id join casa c on c.id = l.casa_id
         where x.persona_id = persona.id and x.agenzia_id = persona.agenzia_id and (x.al is null or x.al >= ${oggi}::date)) as case,
        (select ad.giorno::text from adesione ad where ad.ruolo = 'inquilino' and ad.persona_id = persona.id) as "firmataIl"
      from persona join agenzia a on a.id = persona.agenzia_id
      where persona.id = ${personaId} and ${filtroDellePersone(comeChi(operatore), VOCE)}`)
  ).rows;
  if (!riga) return { esito: "non-trovata" };
  if (riga.case.length === 0) return { esito: "non-inquilino" };
  return { esito: "foglio", agenzia: riga.agenzia, intestata: riga.nome, forma: riga.forma, case: riga.case.map(indirizzoBreve), firmataIl: riga.firmataIl };
}
