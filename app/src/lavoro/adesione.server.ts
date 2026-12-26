import { sql, type SQL } from "drizzle-orm";
import { avvisa, emailVera, type Operatore } from "../accesso/banco.server.ts";
import { creaIlCollegamento } from "../accesso/primo-accesso.server.ts";
import type { Database } from "../db.server.ts";
import { filtroDellePersone, oggiARoma, VOCE_DELLA_SOCIETA } from "../guardiano/guardiano.server.ts";
import { attivaSeCompleta, bloccaLaCasa, bloccaLeCaseDellAdesione } from "./attivazione.server.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { COME_ARRIVA_L_INFORMATIVA, fonteDiComeArriva, IN_AGENZIA, leggiComeArriva, type ErroriDiComeArriva, type ModuloDiComeArriva } from "./conto.ts";

// Adesione e informativa al banco (pezzo 3, sessione 3b; PRODUCT.md §10.2, punto 3, §10.5 e §12, 21/12/2026; DESIGN.md,
// «Al banco»; scelte dell'agente B, F, G e I del ticket .scratch/in-agenzia-con-la-proprietaria/01-revisione-incarico-
// adesione.md; ARCHITECTURE.md, «Esiti della sessione 3b»). Ogni funzione riceve l'operatore già entrato dal guardiano e
// tocca solo persone, società e case della sua agenzia: la voce «adesione-e-documento» della persona (src/guardiano/
// tabella.ts) e la regola «stessaAgenzia», scritte nelle richieste. Una persona o una casa che non c'è e una che non è
// tua danno la stessa risposta: «non-trovata». Il database rifiuta comunque un'adesione fuori dalle regole (migrazione
// 0017). Prezzo e periodo dell'adesione sono da definire (PRODUCT.md §11): né il foglio né il database li hanno.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });
const VOCE = "adesione-e-documento";
const vincoloDi = (e: unknown): string | undefined => {
  const errore = e as { constraint?: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint;
};

// --- «Firmata da …» (scelte B e F): l'operatore la segna dopo la firma sul foglio dell'adesione stampato, nell'«Al
// banco» di chi ha firmato. Da proprietario: per sé, se è un proprietario di oggi della casa; o, per una società
// proprietaria, come suo rappresentante di oggi. Il giorno è oggi. Un'adesione per persona, o per società, e per ruolo:
// vale anche per le altre case, e tre «Firmata» insieme ne scrivono una (indici unici). Se con lei la casa ha tutto,
// si attiva nella stessa transazione (scelta E). Dopo, «Adesione attiva» a chi ha l'account (scelta I).
export type Avviso = "email" | "sms" | "senza-account" | "non-partito" | "accesso-fermo";
export type EsitoDellAdesione =
  | { esito: "firmata"; attivata: boolean; avviso: Avviso }
  | { esito: "gia-firmata" }
  | { esito: "non-trovata" }
  | { esito: "casa-attiva" }
  | { esito: "non-proprietario" }
  | { esito: "non-rappresenta" };

export async function firmaAdesione(
  db: Database,
  operatore: Operatore,
  casaId: string,
  modulo: { personaId: string; societaId: string },
  oggi = oggiARoma(),
): Promise<EsitoDellAdesione> {
  const perLaSocieta = modulo.societaId !== "";
  if (!UUID.test(casaId) || !UUID.test(modulo.personaId) || (perLaSocieta && !UUID.test(modulo.societaId))) return { esito: "non-trovata" };
  let firmata;
  try {
    firmata = await db.transaction(async (tx) => {
      // La casa bloccata fino alla fine, come per la firma dell'incarico (scelta E), con le altre case da attivare di chi
      // firma: l'adesione vale anche per loro.
      const chi = perLaSocieta ? { societaId: modulo.societaId } : { personaId: modulo.personaId };
      const altreCase = await bloccaLeCaseDellAdesione(tx, operatore, casaId.toLowerCase(), chi, oggi);
      const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
      if (!casa) return { esito: "non-trovata" } as const;
      if (casa === "attiva") {
        // Una casa attiva non prende adesioni da qui; un secondo «Firmata» dopo quello che l'ha attivata (un doppio
        // tocco) trova l'adesione già scritta.
        const { rows: fatte } = await tx.execute(sql`
          select 1 from adesione where ruolo = 'proprietario' and agenzia_id = ${operatore.agenziaId}
            and ${perLaSocieta ? sql`societa_id = ${modulo.societaId}` : sql`persona_id = ${modulo.personaId}`}
            and giorno = ${oggi}::date and firmata_da_persona_id = ${modulo.personaId}`);
        return fatte.length > 0 ? ({ esito: "gia-firmata" } as const) : ({ esito: "casa-attiva" } as const);
      }
      const { rows: persone } = await tx.execute<{ id: string }>(sql`
        select persona.id from persona where persona.id = ${modulo.personaId} and ${filtroDellePersone(comeChi(operatore), VOCE)}`);
      if (persone.length === 0) return { esito: "non-trovata" } as const;
      let rappresentanteId: string | null = null;
      let ragioneSociale: string | null = null;
      if (perLaSocieta) {
        const { rows } = await tx.execute<{ id: string; ragioneSociale: string }>(sql`
          select r.id, s.ragione_sociale as "ragioneSociale" from rappresentante r
          join societa s on s.id = r.societa_id
          join proprieta x on x.societa_id = r.societa_id and x.casa_id = ${casaId} and (x.al is null or x.al >= ${oggi}::date)
          where r.societa_id = ${modulo.societaId} and r.persona_id = ${modulo.personaId} and r.agenzia_id = ${operatore.agenziaId}
            and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)`);
        if (!rows[0]) return { esito: "non-rappresenta" } as const;
        rappresentanteId = rows[0].id;
        ragioneSociale = rows[0].ragioneSociale;
      } else {
        const { rows } = await tx.execute(sql`
          select 1 from proprieta
          where casa_id = ${casaId} and persona_id = ${modulo.personaId} and (al is null or al >= ${oggi}::date)`);
        if (rows.length === 0) return { esito: "non-proprietario" } as const;
      }
      const { rows: scritte } = await tx.execute<{ id: string }>(sql`
        insert into adesione (persona_id, societa_id, agenzia_id, ruolo, giorno, firmata_da_persona_id, rappresentante_id, da_lavoro_id)
        values (${perLaSocieta ? null : modulo.personaId}, ${perLaSocieta ? modulo.societaId : null}, ${operatore.agenziaId},
          'proprietario', ${oggi}, ${modulo.personaId}, ${rappresentanteId}, ${operatore.accountDiLavoroId})
        on conflict do nothing
        returning id`);
      const adesione = scritte[0];
      if (!adesione) return { esito: "gia-firmata" } as const;
      // Il fatto è della persona (voce «adesione-e-documento») o della società (voce dei suoi dati).
      await tx.execute(sql`
        insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id, societa_id, adesione_id)
        values (${perLaSocieta ? VOCE_DELLA_SOCIETA : VOCE}, 'adesione-firmata', 'banco', ${operatore.accountDiLavoroId},
          ${perLaSocieta ? null : modulo.personaId}, ${perLaSocieta ? modulo.societaId : null}, ${adesione.id})`);
      const attivata = await attivaSeCompleta(tx, operatore, casaId, oggi);
      // Le altre case a cui mancava solo questa adesione: da sole non si attiverebbero più.
      for (const altra of altreCase) await attivaSeCompleta(tx, operatore, altra, oggi);
      const { rows: luoghi } = await tx.execute<Indirizzo & { agenzia: string }>(sql`
        select c.via, c.civico, c.interno, c.comune, a.nome as agenzia from casa c join agenzia a on a.id = c.agenzia_id where c.id = ${casaId}`);
      const luogo = luoghi[0];
      return { esito: "firmata", attivata, casa: luogo ? indirizzoBreve(luogo) : "", agenzia: luogo?.agenzia ?? "ƎE", ragioneSociale } as const;
    });
  } catch (e) {
    // Un cambio di rappresentante arrivato nello stesso istante: il database l'ha visto per primo.
    if (vincoloDi(e) === "adesione_del_rappresentante_di_quel_giorno") return { esito: "non-rappresenta" };
    throw e;
  }
  if (firmata.esito !== "firmata") return firmata;
  const avviso = await avvisaDellAdesione(db, modulo.personaId, { ...firmata, mese: meseDi(oggi) });
  return { esito: "firmata", attivata: firmata.attivata, avviso };
}

// «Adesione attiva» (PRODUCT.md §10.5; scelta I): il fatto, il mese e la casa, senza importi, a chi ha firmato, se ha
// l'account con un recapito verificato; altrimenti parte con l'account (sessione 3c). Testo provvisorio dell'agente, da
// rivedere con gli altri testi dei messaggi (docs/PIANO.md, pezzo 13). Per una società va al suo rappresentante.
const formatoDelMese = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long", year: "numeric" });
export const meseDi = (giorno: string) => formatoDelMese.format(new Date(`${giorno}T12:00:00Z`));

// «passo» è l'indirizzo del collegamento «manca un passo» (sessione 4b), per chi non è ancora mai entrato.
export type AdesioneAttiva = { casa: string; agenzia: string; mese: string; ragioneSociale: string | null };
export function avvisoDellAdesione(a: AdesioneAttiva, passo: string | null) {
  const di = a.ragioneSociale ? `l'adesione di ${a.ragioneSociale}` : "la tua adesione";
  const fatto = `da ${a.mese} ${di} a ${a.agenzia} è attiva, per ${a.casa}.`;
  const seNonTu = `Se non l'hai firmata tu, chiama ${a.agenzia}.`;
  return {
    oggetto: "Adesione attiva",
    email: `${fatto.charAt(0).toUpperCase()}${fatto.slice(1)}\n${passo ? `Manca un passo per entrare in Connetto, entro 30 giorni: ${passo}\n` : ""}${seNonTu}`,
    sms: `Connetto: ${fatto} ${seNonTu}${passo ? ` Manca un passo: ${passo}` : ""}`,
  };
}

export async function avvisaDellAdesione(db: Database, personaId: string, adesione: AdesioneAttiva): Promise<Avviso> {
  const { rows } = await db.execute<{ email: string | null; cellulare: string | null; fermo: boolean }>(sql`
    select case when email_verificata then email end as email, case when cellulare_verificato then cellulare end as cellulare,
      fermato_il is not null as fermo
    from account where persona_id = ${personaId} and tipo = 'cliente'`);
  const account = rows[0];
  // Con l'accesso fermato (per esempio un telefono rubato) l'indirizzo della casa non parte verso quel recapito (fine
  // del pezzo 3, revisione di sicurezza): la conferma lo dice all'operatore.
  if (account?.fermo) return "accesso-fermo";
  const email = account?.email ? emailVera(account.email) : null;
  const cellulare = account?.cellulare ?? null;
  if (!email && !cellulare) return "senza-account";
  const testo = avvisoDellAdesione(adesione, await creaIlCollegamento(db, personaId));
  const partito = await avvisa(db, { email, cellulare }, "adesione-attiva", testo);
  if (!partito) return "non-partito";
  return email ? "email" : "sms";
}

// Un'adesione della persona, in qualunque ruolo, o della società che rappresenta oggi: senza, l'account non nasce
// (PRODUCT.md §10.2 e §12, 21/12/2026; sessione 3c). Le adesioni non si cancellano (migrazione 0017).
export const conAdesioneInSql = (persona: SQL, oggi: string) => sql`(
  exists (select 1 from adesione ad where ad.persona_id = ${persona})
  or exists (select 1 from rappresentante r join adesione ad on ad.societa_id = r.societa_id
    where r.persona_id = ${persona} and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)))`;

// --- «Informativa consegnata» (scelta G): una volta per persona, con il giorno; la seconda volta non scrive niente. A chi non viene in
// agenzia arriva in un altro modo, anche per email (sessione 7d): resta scritto quale.
export async function consegnaInformativa(
  db: Database,
  operatore: Operatore,
  personaId: string,
  oggi = oggiARoma(),
  modulo: ModuloDiComeArriva = IN_AGENZIA,
): Promise<{ esito: "consegnata" | "gia-consegnata" | "non-trovata" } | { esito: "errori"; errori: ErroriDiComeArriva }> {
  if (!UUID.test(personaId)) return { esito: "non-trovata" };
  const letto = leggiComeArriva(COME_ARRIVA_L_INFORMATIVA, modulo, oggi);
  return db.transaction(async (tx) => {
    const { rows } = await tx.execute(sql`
      select 1 from persona where persona.id = ${personaId} and ${filtroDellePersone(comeChi(operatore), VOCE)}`);
    if (rows.length === 0) return { esito: "non-trovata" } as const;
    if ("errori" in letto) return { esito: "errori", errori: letto.errori } as const;
    const scritta = await tx.execute(sql`
      with nuova as (
        insert into informativa (persona_id, agenzia_id, come, giorno, da_lavoro_id)
        values (${personaId}, ${operatore.agenziaId}, ${letto.come}, ${letto.giorno}, ${operatore.accountDiLavoroId})
        on conflict do nothing
        returning persona_id)
      insert into fatto (voce, tipo, fonte, da_lavoro_id, persona_id)
      select ${VOCE}, 'informativa-consegnata', ${fonteDiComeArriva(letto.come)}, ${operatore.accountDiLavoroId}, persona_id from nuova`);
    return (scritta.rowCount ?? 0) > 0 ? ({ esito: "consegnata" } as const) : ({ esito: "gia-consegnata" } as const);
  });
}

// --- Il foglio dell'adesione da stampare (scelta B): separato dall'incarico, intestato alla persona o alla società
// (con la partita IVA e «rappresentata da …»), con le case che possiede oggi, prezzo e periodo «da definire» e la riga
// della firma. Lo stampa chi è proprietario oggi, o il rappresentante di oggi di una società proprietaria.
export type FoglioDellAdesione =
  | {
      esito: "foglio";
      agenzia: string;
      intestata: string;
      firmaDi: string;
      ruolo: "proprietario";
      forma: "femminile" | "maschile" | null;
      case: string[];
      firmataIl: string | null;
    }
  | { esito: "non-proprietario" }
  | { esito: "non-rappresenta" }
  | { esito: "non-trovata" };

export async function foglioDellAdesione(
  db: Database,
  operatore: Operatore,
  personaId: string,
  societaId: string,
  oggi = oggiARoma(),
): Promise<FoglioDellAdesione> {
  const perLaSocieta = societaId !== "";
  if (!UUID.test(personaId) || (perLaSocieta && !UUID.test(societaId))) return { esito: "non-trovata" };
  const [riga] = (
    await db.execute<{
      nome: string;
      forma: "femminile" | "maschile" | null;
      agenzia: string;
      societa: { ragioneSociale: string; partitaIva: string; rappresenta: boolean } | null;
      case: (Indirizzo & { id: string })[];
      firmataIl: string | null;
    }>(sql`
      select persona.nome || ' ' || persona.cognome as nome, persona.forma, a.nome as agenzia, s.j as societa,
        (select coalesce(json_agg(json_build_object('id', c.id, 'via', c.via, 'civico', c.civico, 'interno', c.interno,
            'comune', c.comune) order by c.creata_il, c.id), '[]')
         from proprieta x join casa c on c.id = x.casa_id
         where (x.al is null or x.al >= ${oggi}::date)
           and ${perLaSocieta ? sql`x.societa_id = ${societaId} and s.j is not null` : sql`x.persona_id = persona.id`}) as case,
        (select ad.giorno::text from adesione ad where ad.ruolo = 'proprietario'
           and ${perLaSocieta ? sql`ad.societa_id = ${societaId}` : sql`ad.persona_id = persona.id`}) as "firmataIl"
      from persona
        join agenzia a on a.id = persona.agenzia_id
        left join lateral (
          select json_build_object('ragioneSociale', so.ragione_sociale, 'partitaIva', so.partita_iva,
              'rappresenta', exists (select 1 from rappresentante r where r.societa_id = so.id and r.persona_id = persona.id
                and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date))) as j
          from societa so where so.id = ${perLaSocieta ? societaId : null}::uuid and so.agenzia_id = persona.agenzia_id) s on true
      where persona.id = ${personaId} and ${filtroDellePersone(comeChi(operatore), VOCE)}`)
  ).rows;
  if (!riga || (perLaSocieta && !riga.societa)) return { esito: "non-trovata" };
  if (riga.societa && !riga.societa.rappresenta) return { esito: "non-rappresenta" };
  if (riga.case.length === 0) return { esito: "non-proprietario" };
  return {
    esito: "foglio",
    agenzia: riga.agenzia,
    intestata: riga.societa ? `${riga.societa.ragioneSociale}, P. IVA ${riga.societa.partitaIva}, rappresentata da ${riga.nome}` : riga.nome,
    firmaDi: riga.nome,
    ruolo: "proprietario",
    forma: riga.societa ? null : riga.forma,
    case: riga.case.map(indirizzoBreve),
    firmataIl: riga.firmataIl,
  };
}
