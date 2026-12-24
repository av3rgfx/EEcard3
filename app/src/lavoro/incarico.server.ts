import { sql, type SQL } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { attivaSeCompleta, bloccaLaCasa } from "./attivazione.server.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { leggiLaRegola, REGOLA_VUOTA, regolaCompleta, type ImportiDelMese, type RegolaDalModulo, type RegolaScritta } from "./compenso.ts";
import { leggiData } from "./importi.ts";
import {
  cosaManca,
  DATI_VUOTI,
  senzaRegola,
  type DatiDellIncarico,
  type DatoDelCanone,
  type DatoDellIncarico,
  type DovePaga,
  type Firmatario,
  type Preferenza,
  type StatoDellIncarico,
} from "./incarico.ts";
import { senzaControlli } from "./persone.server.ts";

// L'incarico di gestione al banco (sessione 3a; PRODUCT.md §10.2 e §12, 21/12/2026; DESIGN.md, «Al banco»; scelte
// dell'agente A–D, J, K e M del ticket .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-adesione.md;
// ARCHITECTURE.md, «Esiti della sessione 3a»). Ogni funzione riceve l'operatore già entrato dal guardiano e tocca solo le
// case della sua agenzia (la regola «stessaAgenzia», scritta nelle richieste); il database rifiuta comunque una firma fra
// due agenzie, una firma fuori dalle regole e un dato cambiato dopo la prima firma (migrazione 0016). Una casa che non
// c'è e una che non è tua danno la stessa risposta: «non-trovata». Una casa già attiva non si cambia da qui: un incarico
// nuovo su una casa attiva arriva con il pezzo 17-bis.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOVE: readonly string[] = ["agenzia", "bonifico-ee", "bonifico-proprietario"];
type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];

// --- Le richieste in JSON, scritte una volta per la scheda della casa, la pagina della persona e il foglio: ciascuna
// pagina resta con le sue richieste (prova/tetti-velocita.json), perché l'incarico arriva dentro quella che c'è già.
// «casa» è l'espressione della casa nella richiesta che le usa.

// La versione in vigore, con l'impronta dei dati («salvatoIl», nello stesso formato in cui torna con il modulo).
export const incaricoInJson = (casa: SQL) => sql`(
  select json_build_object('id', i.id, 'versione', i.versione, 'salvatoIl', i.salvato_il,
    'termineGiorni', i.termine_giorni, 'parziali', i.parziali, 'compensoTrattenuto', i.compenso_trattenuto,
    'regola', json_build_object('come', i.compenso_come, 'valore', i.compenso_valore, 'iva', i.compenso_iva), 'dovePaga', i.dove_paga, 'indicataPersonaId', i.indicata_persona_id, 'indicataSocietaId', i.indicata_societa_id,
    'numeroVisibile', i.numero_visibile)
  from incarico i where i.casa_id = ${casa} order by i.versione desc limit 1)`;

// Chi deve firmare la versione in vigore: i proprietari di oggi, nell'ordine in cui sono stati aggiunti; per una
// società il suo rappresentante di oggi. Accanto, la firma registrata, se c'è, e l'adesione da proprietario (sessione
// 3b), letta per chiave: una per persona o società.
export const firmatariInJson = (casa: SQL, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object(
      'tipo', case when x.persona_id is not null then 'persona' else 'societa' end,
      'personaId', x.persona_id, 'nome', pp.nome || ' ' || pp.cognome, 'forma', pp.forma,
      'societaId', x.societa_id, 'ragioneSociale', ss.ragione_sociale, 'partitaIva', ss.partita_iva,
      'sede', ss.via || ' ' || ss.civico || ', ' || ss.comune,
      'rappresentante', rep.j, 'firma', fi.j, 'adesione', ad.j) order by x.creato_il, x.id), '[]')
  from proprieta x
    left join persona pp on pp.id = x.persona_id
    -- Per chiave, una riga per proprietario: con poche società PostgreSQL leggerebbe la tabella intera (velocità, 3a).
    left join lateral (select s.ragione_sociale, s.partita_iva, s.via, s.civico, s.comune from societa s
      where s.id = x.societa_id limit 1) ss on true
    left join lateral (
      select json_build_object('personaId', r.persona_id, 'nome', rp.nome || ' ' || rp.cognome, 'documento', r.documento,
          'documentoNota', r.documento_nota, 'documentoDel', r.documento_del) as j
      from rappresentante r join persona rp on rp.id = r.persona_id
      where x.societa_id is not null and r.societa_id = x.societa_id
        and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)
      limit 1) rep on true
    left join lateral (
      select json_build_object('firmataDa', fp.nome || ' ' || fp.cognome, 'giorno', f.giorno, 'fonte', f.fonte,
          'portatoDa', f.portato_da, 'delegaDel', f.delega_del) as j
      from firma_dell_incarico f join persona fp on fp.id = f.firmata_da_persona_id
      where f.incarico_id = (select i.id from incarico i where i.casa_id = x.casa_id order by i.versione desc limit 1)
        and (f.per_persona_id = x.persona_id or f.per_societa_id = x.societa_id)) fi on true
    left join lateral (
      select json_build_object('giorno', a.giorno, 'firmataDa', ap.nome || ' ' || ap.cognome) as j
      from adesione a join persona ap on ap.id = a.firmata_da_persona_id
      where a.ruolo = 'proprietario' and (a.persona_id = x.persona_id or a.societa_id = x.societa_id)
      limit 1) ad on true
  where x.casa_id = ${casa} and (x.al is null or x.al >= ${oggi}::date))`;

// I dati del canone che mancano alla casa, DatoDelCanone[] (migrazione 0019: la stessa funzione dell'attivazione).
export const datiDelCanoneMancanti = (casa: SQL, oggi: string) => sql`mancano_per_il_mese_della_casa(${casa}, ${oggi}::date)`;

export type RigaDellIncarico = {
  id: string;
  versione: number;
  salvatoIl: string;
  termineGiorni: number | null;
  parziali: boolean | null;
  compensoTrattenuto: boolean | null;
  regola: RegolaScritta;
  dovePaga: DovePaga | null;
  indicataPersonaId: string | null;
  indicataSocietaId: string | null;
  numeroVisibile: boolean | null;
};

// Lo stato dell'incarico da quello che le richieste sopra leggono.
export function statoDellIncarico(riga: RigaDellIncarico | null, firmatari: Firmatario[], preferenza: Preferenza | null): StatoDellIncarico {
  const indicata = riga?.indicataPersonaId
    ? ({ tipo: "persona", id: riga.indicataPersonaId } as const)
    : riga?.indicataSocietaId
      ? ({ tipo: "societa", id: riga.indicataSocietaId } as const)
      : null;
  const dati: DatiDellIncarico = riga
    ? {
        termineGiorni: riga.termineGiorni,
        parziali: riga.parziali,
        compensoTrattenuto: riga.compensoTrattenuto,
        regola: riga.regola,
        dovePaga: riga.dovePaga,
        indicata,
        numeroVisibile: riga.numeroVisibile,
      }
    : DATI_VUOTI;
  const bloccato = firmatari.some((f) => f.firma !== null);
  return {
    versione: riga?.versione ?? null,
    salvatoIl: riga?.salvatoIl ?? null,
    dati,
    preferenza,
    // Un incarico firmato prima della regola del compenso vale com'è (funzione incarico_completo, migrazione 0027).
    mancano: cosaManca(dati).filter((m) => !(bloccato && m === "regola")),
    firmatari,
    bloccato,
  };
}

// L'incarico in vigore di una casa dell'agenzia, con chi firma.
export async function incaricoDellaCasa(
  db: Database | Transazione,
  operatore: Operatore,
  casaId: string,
  oggi = oggiARoma(),
): Promise<(StatoDellIncarico & Indirizzo & { casaId: string; indirizzo: string; attiva: boolean; attivaDal: string | null; agenzia: string }) | null> {
  if (!UUID.test(casaId)) return null;
  const [c] = (
    await db.execute<
      Indirizzo & {
        id: string;
        attiva: boolean;
        attivaDal: string | null;
        agenzia: string;
        preferenza: Preferenza | null;
        incarico: RigaDellIncarico | null;
        firmatari: Firmatario[];
      }
    >(sql`
      select c.id, c.via, c.civico, c.interno, c.comune, coalesce(c.attiva_dal <= ${oggi}::date, false) as attiva, c.attiva_dal::text as "attivaDal",
        (select a.nome from agenzia a where a.id = c.agenzia_id) as agenzia,
        c.consegna_preferita as preferenza, ${incaricoInJson(sql`c.id`)} as incarico, ${firmatariInJson(sql`c.id`, oggi)} as firmatari
      from casa c where c.id = ${casaId} and c.agenzia_id = ${operatore.agenziaId}`)
  ).rows;
  if (!c) return null;
  return {
    ...statoDellIncarico(c.incarico, c.firmatari, c.preferenza),
    casaId: c.id,
    via: c.via,
    civico: c.civico,
    interno: c.interno,
    comune: c.comune,
    indirizzo: indirizzoBreve(c),
    attiva: c.attiva,
    attivaDal: c.attivaDal,
    agenzia: c.agenzia,
  };
}

// --- I dati dell'incarico (scelta A). Si salvano anche incompleti: «Stampa l'incarico» resta spento finché ne manca
// uno. Un valore fuori dalle scelte non salva niente e il modulo dice quale.
export type ModuloDellIncarico = Record<"termine" | "parziali" | "compenso" | keyof RegolaDalModulo | "dove" | "indicata" | "numero" | "preferenza", string>;
export type ErroriDellIncarico = Partial<Record<keyof ModuloDellIncarico, "non-valido">>;
export type EsitoDelSalvataggio =
  | { esito: "salvato" }
  | { esito: "errori"; errori: ErroriDellIncarico }
  | { esito: "bloccato" }
  | { esito: "casa-attiva" }
  | { esito: "non-trovata" };

const siONo = (scritto: string): boolean | null | "errore" => (scritto === "" ? null : scritto === "si" ? true : scritto === "no" ? false : "errore");
const vincoloDi = (e: unknown): string | undefined => {
  const errore = e as { constraint?: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint;
};

export async function salvaIncarico(
  db: Database,
  operatore: Operatore,
  casaId: string,
  modulo: ModuloDellIncarico,
  oggi = oggiARoma(),
): Promise<EsitoDelSalvataggio> {
  if (!UUID.test(casaId)) return { esito: "non-trovata" };
  const errori: ErroriDellIncarico = {};
  const termineScritto = modulo.termine.trim();
  const termine = termineScritto === "" ? null : /^\d{1,2}$/.test(termineScritto) ? Number(termineScritto) : NaN;
  if (termine !== null && !(termine >= 1 && termine <= 60)) errori.termine = "non-valido";
  const leggi = (campo: "parziali" | "compenso" | "numero") => {
    const valore = siONo(modulo[campo]);
    if (valore === "errore") errori[campo] = "non-valido";
    return valore === "errore" ? null : valore;
  };
  const parziali = leggi("parziali");
  const compenso = leggi("compenso");
  const numero = leggi("numero");
  const dove = modulo.dove === "" ? null : DOVE.includes(modulo.dove) ? (modulo.dove as DovePaga) : null;
  if (modulo.dove !== "" && dove === null) errori.dove = "non-valido";
  const preferenza = modulo.preferenza === "" ? null : modulo.preferenza === "agenzia" || modulo.preferenza === "bonifico" ? modulo.preferenza : null;
  if (modulo.preferenza !== "" && preferenza === null) errori.preferenza = "non-valido";
  const [tipoIndicata, idIndicata = ""] = modulo.indicata.split(":");
  const indicata = modulo.indicata === "" ? null : (tipoIndicata === "persona" || tipoIndicata === "societa") && UUID.test(idIndicata) ? { tipo: tipoIndicata, id: idIndicata } : null;
  if (modulo.indicata !== "" && indicata === null) errori.indicata = "non-valido";
  // Con il bonifico al proprietario il denaro non passa da ƎE: termine, compenso e preferenza della consegna non
  // valgono; con gli altri modi non vale il numero visibile. Il modulo li mostra tutti: qui si tengono quelli che valgono.
  const alProprietario = dove === "bonifico-proprietario";
  // La regola del compenso (sessione 6a) si legge solo se si trattiene: altrimenti ciò che resta scritto non vale.
  const { regola, errori: erroriDellaRegola } = !alProprietario && compenso === true ? leggiLaRegola(modulo) : { regola: REGOLA_VUOTA, errori: {} };
  Object.assign(errori, erroriDellaRegola);

  try {
    return await db.transaction(async (tx) => {
      // La casa bloccata, prima dell'incarico (ordine dei blocchi di attivazione.server.ts).
      const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
      if (!casa) return { esito: "non-trovata" } as const;
      if (casa === "attiva") return { esito: "casa-attiva" } as const;
      // La persona indicata è uno dei proprietari di oggi.
      if (indicata) {
        const { rows: proprietario } = await tx.execute(sql`
          select 1 from proprieta where casa_id = ${casaId} and (al is null or al >= ${oggi}::date)
            and ${indicata.tipo === "persona" ? sql`persona_id` : sql`societa_id`} = ${indicata.id}`);
        if (proprietario.length === 0) errori.indicata = "non-valido";
      }
      if (Object.keys(errori).length > 0) return { esito: "errori", errori } as const;
      // La versione in vigore, bloccata: una firma nello stesso istante aspetta questo salvataggio, e poi trova i dati
      // nuovi (con «salvato il» nuovo: il foglio di prima non vale più).
      await tx.execute(sql`
        insert into incarico (casa_id, agenzia_id, versione, salvato_da_lavoro_id)
        select ${casaId}, ${operatore.agenziaId}, 1, ${operatore.accountDiLavoroId}
        where not exists (select 1 from incarico where casa_id = ${casaId})
        on conflict (casa_id, versione) do nothing`);
      const { rows: versioni } = await tx.execute<{ id: string; firmato: boolean }>(sql`
        select i.id, exists (select 1 from firma_dell_incarico f where f.incarico_id = i.id) as firmato
        from incarico i where i.casa_id = ${casaId} order by i.versione desc limit 1 for update`);
      const versione = versioni[0];
      if (!versione) return { esito: "non-trovata" } as const;
      if (versione.firmato) return { esito: "bloccato" } as const;
      await tx.execute(sql`
        update incarico set
          termine_giorni = ${alProprietario ? null : termine}, parziali = ${parziali},
          compenso_trattenuto = ${alProprietario ? null : compenso},
          compenso_come = ${regola.come}, compenso_valore = ${regola.valore}, compenso_iva = ${regola.iva}, dove_paga = ${dove},
          indicata_persona_id = ${indicata?.tipo === "persona" ? indicata.id : null},
          indicata_societa_id = ${indicata?.tipo === "societa" ? indicata.id : null},
          numero_visibile = ${alProprietario ? numero : null}, salvato_da_lavoro_id = ${operatore.accountDiLavoroId}
        where id = ${versione.id}`);
      await tx.execute(sql`update casa set consegna_preferita = ${alProprietario ? null : preferenza} where id = ${casaId}`);
      return { esito: "salvato" } as const;
    });
  } catch (e) {
    if (vincoloDi(e) === "incarico_bloccato_dalla_prima_firma") return { esito: "bloccato" };
    throw e;
  }
}

// --- «Firmato» (scelte C e M): l'operatore lo segna dopo la firma sul foglio stampato, nell'«Al banco» di chi ha
// firmato. Per sé, e per ogni proprietario di cui porta la delega scritta (controllata, con la data, mai dopo la firma);
// o, per una società, come suo rappresentante il giorno della firma. Il giorno è oggi, al banco, o quello scritto sul
// foglio firmato a casa e riportato (mai dopo oggi, mai prima dei dati che firma). Il foglio porta l'impronta dei dati
// che aveva («salvatoIl»): se i dati sono cambiati dopo la stampa, la firma non vale. Due «Firmato» insieme danno una
// firma sola (indici unici del database); ogni firma nuova entra nel quaderno.
export type ModuloDellaFirma = {
  personaId: string;
  // La società per cui firma come rappresentante; vuota se firma per sé.
  societaId: string;
  deleghe: { personaId: string; del: string; controllata: boolean }[];
  riportato: boolean;
  giorno: string;
  portatoDa: string;
  salvatoIl: string;
};
export type ErroriDellaFirma = Partial<{
  giorno: "manca" | "non-valida" | "dopo-oggi" | "prima-dei-dati";
  delega: "manca" | "non-valida" | "dopo-la-firma" | "non-controllata";
}>;
export type EsitoDellaFirma =
  | { esito: "firmato"; nuove: number; attivata: boolean }
  | { esito: "gia-firmato" }
  | { esito: "errori"; errori: ErroriDellaFirma }
  | { esito: "dati-mancanti" }
  | { esito: "dati-cambiati" }
  | { esito: "non-proprietario" }
  | { esito: "non-rappresenta" }
  | { esito: "casa-attiva" }
  | { esito: "non-trovata" };

export const LUNGHEZZA_DI_PORTATO_DA = 120;
const DELEGHE_MASSIME = 10;

export async function firmaIncarico(
  db: Database,
  operatore: Operatore,
  casaId: string,
  modulo: ModuloDellaFirma,
  oggi = oggiARoma(),
): Promise<EsitoDellaFirma> {
  const perLaSocieta = modulo.societaId !== "";
  if (
    !UUID.test(casaId) ||
    !UUID.test(modulo.personaId) ||
    (perLaSocieta && !UUID.test(modulo.societaId)) ||
    modulo.deleghe.length > DELEGHE_MASSIME ||
    modulo.deleghe.some((d) => !UUID.test(d.personaId) || d.personaId === modulo.personaId)
  )
    return { esito: "non-trovata" };
  const deleghe = perLaSocieta ? [] : modulo.deleghe;
  try {
    return await db.transaction(async (tx) => {
      // La casa bloccata fino alla fine (scelta E, sessione 3b): un proprietario aggiunto nello stesso istante aspetta
      // questa firma, o passa prima e questa firma lo trova fra chi deve ancora firmare.
      const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
      if (!casa) return { esito: "non-trovata" } as const;
      if (casa === "attiva") {
        // Un secondo «Firmato» dopo quello che oggi ha attivato la casa (un doppio tocco) trova la firma già fatta.
        const { rows: fatte } = await tx.execute(sql`
          select 1 from firma_dell_incarico f
          where exists (select 1 from casa c where c.id = ${casaId} and c.attiva_dal = ${oggi}::date)
            and f.incarico_id = (select i.id from incarico i where i.casa_id = ${casaId} order by i.versione desc limit 1)
            and ${perLaSocieta ? sql`f.per_societa_id = ${modulo.societaId}` : sql`f.per_persona_id = ${modulo.personaId}`}`);
        return fatte.length > 0 ? ({ esito: "gia-firmato" } as const) : ({ esito: "casa-attiva" } as const);
      }
      // La versione in vigore, bloccata come fa il database: un salvataggio dei dati nello stesso istante viene prima o dopo.
      const { rows: versioni } = await tx.execute<{ id: string; completo: boolean; impronta: string; dal: string }>(sql`
        select i.id, incarico_completo(i) as completo, to_json(i.salvato_il) #>> '{}' as impronta,
          (i.salvato_il at time zone 'Europe/Rome')::date::text as dal
        from incarico i where i.casa_id = ${casaId} order by i.versione desc limit 1 for share`);
      const versione = versioni[0];
      if (!versione?.completo) return { esito: "dati-mancanti" } as const;
      if (versione.impronta !== modulo.salvatoIl) return { esito: "dati-cambiati" } as const;

      const errori: ErroriDellaFirma = {};
      let giorno = oggi;
      if (modulo.riportato) {
        const letto = leggiData(modulo.giorno);
        if ("vuoto" in letto) errori.giorno = "manca";
        else if ("errore" in letto) errori.giorno = "non-valida";
        else if (letto.giorno > oggi) errori.giorno = "dopo-oggi";
        else if (letto.giorno < versione.dal) errori.giorno = "prima-dei-dati";
        else giorno = letto.giorno;
      }
      const delegheLette = deleghe.map((d) => ({ ...d, letta: leggiData(d.del) }));
      for (const d of delegheLette) {
        if (errori.delega) break;
        if ("vuoto" in d.letta) errori.delega = "manca";
        else if ("errore" in d.letta) errori.delega = "non-valida";
        else if (d.letta.giorno > giorno) errori.delega = "dopo-la-firma";
        else if (!d.controllata) errori.delega = "non-controllata";
      }

      // Chi firma: un proprietario di oggi, con le deleghe di altri proprietari di oggi; o il rappresentante della
      // società proprietaria il giorno della firma.
      let rappresentanteId: string | null = null;
      if (perLaSocieta) {
        const { rows: rappresentanze } = await tx.execute<{ id: string }>(sql`
          select r.id from rappresentante r
          join proprieta x on x.societa_id = r.societa_id and x.casa_id = ${casaId} and (x.al is null or x.al >= ${giorno}::date)
          where r.societa_id = ${modulo.societaId} and r.persona_id = ${modulo.personaId} and r.agenzia_id = ${operatore.agenziaId}
            and r.dal <= ${giorno}::date and (r.al is null or r.al >= ${giorno}::date)`);
        rappresentanteId = rappresentanze[0]?.id ?? null;
        if (!rappresentanteId) return { esito: "non-rappresenta" } as const;
      } else {
        const persone = [modulo.personaId, ...deleghe.map((d) => d.personaId)];
        const { rows: proprietari } = await tx.execute<{ id: string }>(sql`
          select distinct persona_id as id from proprieta
          where casa_id = ${casaId} and (al is null or al >= ${oggi}::date) and persona_id = any(${`{${persone.join(",")}}`}::uuid[])`);
        if (proprietari.length !== new Set(persone).size) return { esito: "non-proprietario" } as const;
      }
      if (Object.keys(errori).length > 0) return { esito: "errori", errori } as const;

      const fonte = modulo.riportato ? "foglio-riportato" : "banco";
      const portatoDa = modulo.riportato ? senzaControlli(modulo.portatoDa).normalize("NFC").trim().replace(/\s+/g, " ").slice(0, LUNGHEZZA_DI_PORTATO_DA) : "";
      const righe = [
        perLaSocieta
          ? { perPersona: null, perSocieta: modulo.societaId, delega: null }
          : { perPersona: modulo.personaId, perSocieta: null, delega: null },
        ...delegheLette.map((d) => ({ perPersona: d.personaId, perSocieta: null, delega: "giorno" in d.letta ? d.letta.giorno : null })),
      ];
      let nuove = 0;
      for (const r of righe) {
        const { rows: scritte } = await tx.execute<{ id: string }>(sql`
          insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, per_societa_id, firmata_da_persona_id,
            rappresentante_id, delega_del, giorno, fonte, portato_da, da_lavoro_id)
          values (${versione.id}, ${operatore.agenziaId}, ${r.perPersona}, ${r.perSocieta}, ${modulo.personaId},
            ${r.perSocieta ? rappresentanteId : null}, ${r.delega}, ${giorno}, ${fonte}, ${portatoDa || null}, ${operatore.accountDiLavoroId})
          on conflict do nothing
          returning id`);
        const firma = scritte[0];
        if (!firma) continue;
        nuove += 1;
        await tx.execute(sql`
          insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id, persona_id, societa_id, firma_id)
          values ('incarico-di-gestione', 'incarico-firmato', 'banco', ${operatore.accountDiLavoroId}, ${casaId},
            ${r.perPersona}, ${r.perSocieta}, ${firma.id})`);
      }
      if (nuove === 0) return { esito: "gia-firmato" } as const;
      // Con l'ultima firma che mancava la casa si attiva qui, nella stessa transazione (scelta E, sessione 3b).
      return { esito: "firmato", nuove, attivata: await attivaSeCompleta(tx, operatore, casaId, oggi) } as const;
    });
  } catch (e) {
    // Un cambio di rappresentante o dei dati arrivato nello stesso istante: il database l'ha visto per primo.
    if (vincoloDi(e) === "firma_del_rappresentante_di_quel_giorno") return { esito: "non-rappresenta" };
    if (vincoloDi(e) === "firma_valida") return { esito: "dati-mancanti" };
    throw e;
  }
}

// --- Il foglio da stampare (scelta B): una pagina A4 con ƎE in testa, la casa, le parti, i dati, la versione e una riga
// di firma per ogni firmatario. Per una società la partita IVA e «rappresentata da …»; per chi firma con una delega
// scritta, «Paolo Gentile, per delega a Marta Ferri del 18/01/2027»: dalla firma registrata o, prima della firma, dalla
// delega scritta nell'«Al banco» di chi la porta («da» e «deleghe»). Con un dato mancante il foglio non si stampa.
// Per una casa attiva firmata prima della regola del compenso, la regola scritta nella scheda («regola») dà il foglio
// aggiornato: la versione che verrà, da firmare da tutti (sessione 6a, scelta K). Stampare non salva niente.
export type RigaDiFirma = { nome: string; firmata: string | null };
export type Foglio =
  | {
      esito: "foglio";
      agenzia: string;
      stato: StatoDellIncarico;
      indirizzo: string;
      versione: number;
      // La versione firmata che questo foglio sostituisce, quando lo firmano tutti.
      alPostoDi: number | null;
      righe: RigaDiFirma[];
    }
  | { esito: "dati-mancanti"; mancano: DatoDellIncarico[] }
  | { esito: "non-trovata" };

// Accanto alla riga di firma: la persona, o la società con chi la rappresenta.
const chiFirma = (f: Firmatario, rappresentante: string | undefined) =>
  f.tipo === "persona" ? f.nome : `${f.ragioneSociale}, P. IVA ${f.partitaIva}, rappresentata da ${rappresentante ?? "…"}`;
const ggmmaaaa = (giorno: string) => giorno.split("-").reverse().join("/");

export async function foglioDellIncarico(
  db: Database,
  operatore: Operatore,
  casaId: string,
  chiesto: { da?: string; deleghe?: { personaId: string; del: string }[]; regola?: RegolaDalModulo },
  oggi = oggiARoma(),
): Promise<Foglio> {
  const stato = await incaricoDellaCasa(db, operatore, casaId, oggi);
  if (!stato) return { esito: "non-trovata" };
  if (stato.versione === null || stato.mancano.length > 0) return { esito: "dati-mancanti", mancano: stato.versione === null ? cosaManca(DATI_VUOTI) : stato.mancano };
  if (chiesto.regola && stato.attiva && stato.bloccato && senzaRegola(stato.dati)) {
    const { regola, errori } = leggiLaRegola(chiesto.regola);
    if (regolaCompleta(regola) === null || Object.keys(errori).length > 0) return { esito: "dati-mancanti", mancano: ["regola"] };
    const nuovo: StatoDellIncarico = { ...stato, dati: { ...stato.dati, regola }, salvatoIl: new Date().toISOString() };
    const righe = stato.firmatari.map((f) => ({ nome: chiFirma(f, f.tipo === "societa" ? f.rappresentante?.nome : undefined), firmata: null }));
    return { esito: "foglio", agenzia: stato.agenzia, stato: nuovo, indirizzo: stato.indirizzo, versione: stato.versione + 1, alPostoDi: stato.versione, righe };
  }
  // Chi porta le deleghe è un proprietario di questa casa, e le deleghe sono di altri proprietari.
  const da = stato.firmatari.find((f) => f.tipo === "persona" && f.personaId === chiesto.da);
  const righe = stato.firmatari.map((f): RigaDiFirma => {
    if (f.tipo === "societa") return { nome: chiFirma(f, f.firma?.firmataDa ?? f.rappresentante?.nome), firmata: f.firma?.giorno ?? null };
    if (f.firma?.delegaDel) return { nome: `${f.nome}, per delega a ${f.firma.firmataDa} del ${ggmmaaaa(f.firma.delegaDel)}`, firmata: f.firma.giorno };
    const delega = da && da !== f && !f.firma ? chiesto.deleghe?.find((d) => d.personaId === f.personaId) : undefined;
    const del = delega ? leggiData(delega.del) : null;
    if (da?.tipo === "persona" && del && "giorno" in del) return { nome: `${f.nome}, per delega a ${da.nome} del ${ggmmaaaa(del.giorno)}`, firmata: null };
    return { nome: f.nome, firmata: f.firma?.giorno ?? null };
  });
  return { esito: "foglio", agenzia: stato.agenzia, stato, indirizzo: stato.indirizzo, versione: stato.versione, alPostoDi: null, righe };
}

// --- «Da chiudere con …» nella pagina della persona (scelta J; DESIGN.md, «Al banco», 21/12/2026): le case non ancora
// attive, o attivate oggi (la visita continua con informativa e accesso, sessione 3b), che la persona deve firmare,
// come proprietaria o come rappresentante di oggi di una società proprietaria; per la società, il documento su cui è
// controllata la rappresentanza. Si parte dai rapporti della persona, letti per
// chiave, non da tutte le case.
export type PerLaSocieta = {
  societaId: string;
  ragioneSociale: string;
  documento: "visura-camerale" | "altro";
  documentoNota: string | null;
  documentoDel: string;
};
// «attiva»: la casa si è attivata oggi; la visita continua con informativa e accesso (sessione 3b).
export type CasaDaChiudere = Indirizzo & {
  casaId: string;
  indirizzo: string;
  attiva: boolean;
  // I dati del canone che mancano nella locazione in corso: senza, la casa non si attiva (sessione 4a).
  datiMancanti: DatoDelCanone[];
  // Canone e spese della stessa locazione, per il conto del compenso (sessione 6a); null se ne manca uno.
  mese: ImportiDelMese | null;
  perLaSocieta: PerLaSocieta | null;
  stato: StatoDellIncarico;
};
type RigaDaChiudere = Indirizzo & {
  casaId: string;
  attiva: boolean;
  datiMancanti: DatoDelCanone[];
  mese: ImportiDelMese | null;
  preferenza: Preferenza | null;
  perLaSocieta: PerLaSocieta | null;
  incarico: RigaDellIncarico | null;
  firmatari: Firmatario[];
};

export const daChiudereInJson = (persona: SQL, agenziaId: string, oggi: string) => sql`(
  select coalesce(json_agg(json_build_object('casaId', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno,
      'comune', c.comune, 'attiva', c.attiva_dal is not distinct from ${oggi}::date,
      'datiMancanti', ${datiDelCanoneMancanti(sql`c.id`, oggi)},
      'mese', (select case when l.canone is not null and l.oneri is not null then json_build_object('canone', l.canone, 'oneri', l.oneri) end
        from locazione l where l.casa_id = c.id and (l.al is null or l.al >= ${oggi}::date) order by l.dal nulls first limit 1),
      'preferenza', c.consegna_preferita, 'perLaSocieta', d.societa,
      'incarico', ${incaricoInJson(sql`c.id`)}, 'firmatari', ${firmatariInJson(sql`c.id`, oggi)})
    order by c.creata_il, c.id, d.societa_id nulls first), '[]')
  from (
    select x.casa_id, null::uuid as societa_id, null::json as societa
    from proprieta x
    where x.persona_id = ${persona} and x.agenzia_id = ${agenziaId} and (x.al is null or x.al >= ${oggi}::date)
    union all
    select x.casa_id, x.societa_id, json_build_object('societaId', r.societa_id, 'ragioneSociale',
        (select s.ragione_sociale from societa s where s.id = r.societa_id),
        'documento', r.documento, 'documentoNota', r.documento_nota, 'documentoDel', r.documento_del)
    from rappresentante r
      join proprieta x on x.societa_id = r.societa_id and x.agenzia_id = r.agenzia_id and (x.al is null or x.al >= ${oggi}::date)
    where r.persona_id = ${persona} and r.agenzia_id = ${agenziaId}
      and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)
  ) d
  join casa c on c.id = d.casa_id and (c.attiva_dal is null or c.attiva_dal >= ${oggi}::date))`;

export function caseDaChiudere(righe: RigaDaChiudere[]): CasaDaChiudere[] {
  return righe.map((r) => ({
    casaId: r.casaId,
    via: r.via,
    civico: r.civico,
    interno: r.interno,
    comune: r.comune,
    indirizzo: indirizzoBreve(r),
    attiva: r.attiva,
    datiMancanti: r.datiMancanti,
    mese: r.mese,
    perLaSocieta: r.perLaSocieta,
    stato: statoDellIncarico(r.incarico, r.firmatari, r.preferenza),
  }));
}
export type { RigaDaChiudere };
