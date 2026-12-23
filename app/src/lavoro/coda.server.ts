import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import { oraDi } from "../accesso/testi.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma, VOCE_DELLA_SOCIETA, vociDelLavoro } from "../guardiano/guardiano.server.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { cosaMancaPerAttivare, type DatoDelCanone, type Firmatario } from "./incarico.ts";
import { datiDelCanoneMancanti, firmatariInJson } from "./incarico.server.ts";
import { parteDellAgenzia } from "./persone.server.ts";

// La coda dello spazio di lavoro (DESIGN.md, «Spazio dell'operatore», «Lavoro in coda»; scelta dell'agente H del pezzo 2):
// i numeri in cima, le voci nell'ordine fisso e accanto il registrato di oggi. Una richiesta sola, che tocca
// solo case, persone e fatti dell'agenzia dell'operatore (la regola del guardiano «stessaAgenzia», scritta dentro).
// - «voci in coda»: tutte le voci, anche oltre quelle mostrate. Dal pezzo 2 ci sono solo le «Attivazioni da completare»:
//   le case non ancora attive, dalla più vecchia, con il primo proprietario aggiunto e cosa manca (incarico, firme,
//   adesione della proprietà, dati del canone: cosaMancaPerAttivare). Una casa esce dalla coda quando si attiva.
// - «registrato oggi»: i fatti di oggi (ora di Roma) che gli operatori dell'agenzia hanno scritto nel quaderno, solo
//   nelle voci che la tabella dà all'operatore (decisione dell'utente del 20/12/2026). Dal pezzo 5 ci entrano da sé
//   incassi e consegne. Dalla sessione 2-bis a anche i fatti dei dati delle società, nella voce che fino alla 2-bis c
//   legge solo l'operatore (VOCE_DELLA_SOCIETA), e la società come proprietaria o inquilina aggiunta (scelte G e H).
export type AttivazioneDaCompletare = { id: string; indirizzo: string; chi: string | null; manca: string };
export type Registrato = { id: string; ora: string; cosa: string; dove: string; chi: string; a: string };
export type Coda = {
  vociInCoda: number;
  registratoOggi: number;
  attivazioni: AttivazioneDaCompletare[];
  registrati: Registrato[];
  altriRegistrati: number;
};

const ATTIVAZIONI = 20;
const REGISTRATI = 20;

type RigaDelFatto = {
  id: string;
  il: string;
  tipo: string;
  canale: "email" | "cellulare" | null;
  prima: string | null;
  chi: string;
  persona_id: string | null;
  nome: string | null;
  cognome: string | null;
  societa_id: string | null;
  ragione_sociale: string | null;
  casa_id: string | null;
  via: string | null;
  civico: string | null;
  interno: string | null;
  comune: string | null;
};

// Le parole di una riga del registrato di oggi (testi dell'agente, DESIGN.md, «Testi e forme dell'agente nella sessione 2c»).
function cosaDice(r: RigaDelFatto): Pick<Registrato, "cosa" | "dove" | "a"> {
  const persona = `${r.nome ?? ""} ${r.cognome ?? ""}`.trim();
  // La persona o la società aggiunta a una casa (testi senza genere, scelta J del pezzo 2-bis).
  const parte = r.ragione_sociale ?? persona;
  const casa = r.casa_id && r.via !== null && r.civico !== null && r.comune !== null
    ? { dove: indirizzoBreve({ via: r.via, civico: r.civico, interno: r.interno, comune: r.comune } satisfies Indirizzo), a: `/lavoro/case/${r.casa_id}` }
    : null;
  const diPersona = (cosa: string) => ({ cosa, dove: persona, a: `/lavoro/persone/${r.persona_id ?? ""}` });
  const diCasa = (cosa: string) => ({ cosa, dove: casa?.dove ?? "", a: casa?.a ?? "/lavoro/case" });
  const diSocieta = (cosa: string) => ({ cosa, dove: r.ragione_sociale ?? "", a: `/lavoro/societa/${r.societa_id ?? ""}` });
  switch (r.tipo) {
    case "casa-creata":
      return diCasa("Scheda della casa creata");
    case "proprietario-aggiunto":
      return diCasa(`${parte} fra i proprietari`);
    case "inquilino-aggiunto":
      return diCasa(`${parte} fra gli inquilini`);
    case "societa-creata":
      return diSocieta("Società creata");
    case "ragione-sociale-cambiata":
      return diSocieta("Ragione sociale cambiata");
    case "partita-iva-cambiata":
      return diSocieta("Partita IVA cambiata");
    case "sede-cambiata":
      return diSocieta("Sede cambiata");
    // Il rappresentante (sessione 2-bis c): il cambio scrive tutti e due, chi entra e chi esce.
    case "rappresentante-dal":
      return diSocieta("Rappresentante aggiunto");
    case "rappresentante-fino-al":
      return diSocieta("Rappresentante tolto");
    case "locazione-salvata":
      return diCasa("Locazione salvata");
    // Canone, oneri o giorno copiati male, corretti a casa attiva (sessione 5a).
    case "canone-corretto":
      return diCasa("Canone corretto");
    // Un incasso al banco (sessione 5b): importo e numero stanno nella sua pagina.
    case "incasso-registrato":
      return diCasa("Incasso registrato");
    // L'incarico firmato al banco (sessione 3a): una riga per ogni firma, anche quella per delega o per la società.
    case "incarico-firmato":
      return diCasa("Incarico firmato");
    // Adesione, informativa e attivazione al banco (sessione 3b): l'adesione della persona o della società.
    case "adesione-firmata":
      return r.societa_id ? diSocieta("Adesione firmata") : diPersona("Adesione firmata");
    case "informativa-consegnata":
      return diPersona("Informativa consegnata");
    case "casa-attivata":
      return diCasa("Casa attivata");
    // L'account e l'inquilino al banco (sessione 3c).
    case "account-creato":
      return diPersona("Account creato");
    case "dove-si-paga-consegnato":
      return diCasa("«Dove si paga» consegnato");
    case "fermato":
      return diPersona("Accesso fermato");
    case "riaperto":
      return diPersona("Accesso riaperto");
    case "recapito-cambiato":
      if (r.canale === "email") return diPersona(r.prima ? "Email cambiata" : "Email aggiunta");
      return diPersona(r.prima ? "Numero cambiato" : "Numero aggiunto");
    case "nome-cambiato":
      return diPersona("Nome cambiato");
    default:
      return diPersona("Forma per ruolo e saluti cambiata");
  }
}

export async function laCoda(db: Database, operatore: Operatore, oggi = oggiARoma()): Promise<Coda> {
  const agenzia = operatore.agenziaId;
  const voci = `{${[...vociDelLavoro(), VOCE_DELLA_SOCIETA].join(",")}}`;
  const [riga] = (
    await db.execute<{
      voci: number;
      attivazioni: (Indirizzo & { id: string; chi: string | null; firmatari: Firmatario[]; dati_mancanti: DatoDelCanone[] })[];
      registrato: number;
      registrati: RigaDelFatto[];
    }>(sql`
      with di_oggi as (
        select f.id, f.il, f.tipo, f.canale, f.prima, d.nome || ' ' || d.cognome as chi,
          parte.persona_id, parte.nome, parte.cognome, parte.societa_id, parte.ragione_sociale,
          c.id as casa_id, c.via, c.civico, c.interno, c.comune
        from account_di_lavoro d
        join fatto f on f.da_lavoro_id = d.id
          and f.il >= (${oggi}::date::timestamp at time zone 'Europe/Rome')
          and f.il < ((${oggi}::date + 1)::timestamp at time zone 'Europe/Rome')
        left join locazione l on l.id = f.locazione_id
        left join lateral ${parteDellAgenzia("f", agenzia)} parte on true
        left join casa c on c.id = coalesce(f.casa_id, l.casa_id) and c.agenzia_id = ${agenzia}
        where d.agenzia_id = ${agenzia} and f.voce = any(${voci}::text[])
          and ((f.persona_id is null and f.societa_id is null) or parte.chi is not null)
          and (coalesce(f.casa_id, l.casa_id) is null or c.id is not null)
      )
      select
        (select count(*)::int from casa where agenzia_id = ${agenzia} and attiva_dal is null) as voci,
        (select coalesce(json_agg(a order by a.creata_il, a.id), '[]') from (
          select c.id, c.via, c.civico, c.interno, c.comune, c.creata_il,
            (select parte.chi from proprieta x cross join lateral ${parteDellAgenzia("x", agenzia)} parte
             where x.casa_id = c.id and x.al is null order by x.creato_il, x.id limit 1) as chi,
            ${firmatariInJson(sql`c.id`, oggi)} as firmatari, ${datiDelCanoneMancanti(sql`c.id`, oggi)} as dati_mancanti
          from casa c
          where c.agenzia_id = ${agenzia} and c.attiva_dal is null
          order by c.creata_il, c.id
          limit ${ATTIVAZIONI}) a) as attivazioni,
        (select count(*)::int from di_oggi) as registrato,
        (select coalesce(json_agg(r order by r.il desc, r.id desc), '[]') from (
          select * from di_oggi order by il desc, id desc limit ${REGISTRATI}) r) as registrati`)
  ).rows;
  if (!riga) throw new Error("La coda non si legge");
  const registrati = riga.registrati.map((r) => ({ id: r.id, ora: oraDi(new Date(r.il)), chi: r.chi, ...cosaDice(r) }));
  return {
    vociInCoda: riga.voci,
    registratoOggi: riga.registrato,
    attivazioni: riga.attivazioni.map((a) => ({ id: a.id, indirizzo: indirizzoBreve(a), chi: a.chi, manca: cosaMancaPerAttivare(a.firmatari, a.dati_mancanti) })),
    registrati,
    altriRegistrati: riga.registrato - registrati.length,
  };
}
