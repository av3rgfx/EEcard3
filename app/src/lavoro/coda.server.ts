import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import { oraDi } from "../accesso/testi.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma, VOCE_DELLA_SOCIETA, vociDelLavoro } from "../guardiano/guardiano.server.ts";
import { ilGiorno } from "../guardiano/parole.ts";
import { indirizzoBreve, type Indirizzo } from "./chi-e-dove.ts";
import { inElenco, paginaDellaConsegna, type RigaInElenco } from "./consegna.ts";
import { A_CHI_E_ANDATA, primeDaConsegnareInJson, tutteDaConsegnare } from "./consegna.server.ts";
import { euro } from "./importi.ts";
import type { IncassoInElenco } from "./incassi.tsx";
import { numeroDellaRicevuta, paginaDellaRicevuta, type NumeroDellaRicevuta } from "./incasso.ts";
import type { MezzoDellIncasso } from "./ricevuta.ts";
import { cosaMancaPerAttivare, type DatoDelCanone, type Firmatario } from "./incarico.ts";
import { datiDelCanoneMancanti, firmatariInJson } from "./incarico.server.ts";
import { parteDellAgenzia } from "./persone.server.ts";

// La coda dello spazio di lavoro (DESIGN.md, «Spazio dell'operatore», «Lavoro in coda»; scelta dell'agente H del pezzo 2):
// i numeri in cima, le voci nell'ordine fisso e accanto il registrato di oggi. Una richiesta sola, che tocca
// solo case, persone e fatti dell'agenzia dell'operatore (la regola del guardiano «stessaAgenzia», scritta dentro).
// - «voci in coda»: tutte le voci, anche oltre quelle mostrate. Dal pezzo 2 ci sono solo le «Attivazioni da completare»:
//   le case non ancora attive, dalla più vecchia, con il primo proprietario aggiunto e cosa manca (incarico, firme,
//   adesione della proprietà, dati del canone: cosaMancaPerAttivare). Una casa esce dalla coda quando si attiva.
//   Dalla sessione 6b anche le «Consegne da fare» (scelta H del pezzo 6): una voce per casa con qualcosa da consegnare,
//   dall'incasso più vecchio, con chi riceve e quanto. Una casa esce quando i suoi incassi sono tutti consegnati.
// - «registrato oggi»: i fatti di oggi (ora di Roma) che gli operatori dell'agenzia hanno scritto nel quaderno, solo
//   nelle voci che la tabella dà all'operatore (decisione dell'utente del 20/12/2026). Dal pezzo 5 ci entrano da sé
//   incassi e consegne. Dalla sessione 2-bis a anche i fatti dei dati delle società, nella voce che fino alla 2-bis c
//   legge solo l'operatore (VOCE_DELLA_SOCIETA), e la società come proprietaria o inquilina aggiunta (scelte G e H).
// - «incassi di oggi» (sessione 5d): quelli con la data di oggi, quanti e il totale, ciascuno con la sua ricevuta. Vengono
//   dagli stessi fatti di oggi, senza un'altra lettura del quaderno; l'elenco del registrato di oggi dice solo il resto.
//   Sono i contanti arrivati oggi: una ricevuta di carta con un altro giorno, segnata oggi, sta nel registrato di oggi e non
//   in questo totale (sessione 5e; ARCHITECTURE.md, «Esiti della sessione 5e»).
// - «bonifici registrati oggi» (sessione 7b): in un elenco a parte, con il giorno in cui sono arrivati. Nella cassa non ci sono.
export type AttivazioneDaCompletare = { id: string; indirizzo: string; chi: string | null; manca: string };
export type ConsegnaDaFare = { casaId: string; indirizzo: string; chi: string | null; dal: string; netto: number | null; conBonifico: boolean; mancaLaRegola: boolean };
export type Registrato = { id: string; ora: string; cosa: string; dove: string; chi: string; a: string };
export type Coda = {
  incassiDiOggi: { quanti: number; totale: string; elenco: IncassoInElenco[]; altri: number };
  bonificiDiOggi: { quanti: number; elenco: IncassoInElenco[]; altri: number };
  vociInCoda: number;
  registratoOggi: number;
  consegne: { quante: number; elenco: ConsegnaDaFare[] };
  attivazioni: { quante: number; elenco: AttivazioneDaCompletare[] };
  registrati: Registrato[];
  altriRegistrati: number;
};

// Quante righe per gruppo, dieci (sessione 6d; prima venti): ogni riga in più costa, e con venti una macchina lenta arrivava
// al limite. I numeri e «Altri N» contano sempre tutto (ARCHITECTURE.md, «Esiti della sessione 6d»).
const ATTIVAZIONI = 10;
const CONSEGNE = 10;
const REGISTRATI = 10;
const INCASSI = 10;
const BONIFICI = 5;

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
  fonte: string;
  // Solo di un incasso. Chi paga («paga») è vuoto per una società, che ha solo il nome.
  incasso_id: string | null;
  paga: string | null;
  chi_paga: string | null;
  importo: number | null;
  giorno: string | null;
  // Solo di una consegna: quanto e a chi è andata in mano.
  consegna_id: string | null;
  consegnato: number | null;
  ritira: string | null;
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
    // Un incasso al banco (sessione 5b): quelli di oggi hanno il loro elenco. Una ricevuta di carta con un altro giorno resta
    // qui, e apre la sua pagina (sessione 5e). Dice di chi, quanto e di quale giorno: senza, chi chiude la cassa si chiede
    // se quei soldi sono di oggi (sessione 5f).
    case "incasso-registrato": {
      if (r.fonte !== "piano-carta") return diCasa("Incasso registrato");
      const quale = r.chi_paga && r.importo !== null && r.giorno ? `: ${r.chi_paga}, ${euro(r.importo)} ricevuti ${ilGiorno(r.giorno)}` : "";
      const riga = diCasa(`Ricevuta di carta registrata${quale}`);
      return r.casa_id && r.incasso_id && r.paga ? { ...riga, a: paginaDellaRicevuta({ personaId: r.paga, casaId: r.casa_id, modulo: r.incasso_id }) } : riga;
    }
    // Lo scrive ƎE quando chi li ha avuti lo dice a voce o per email (sessione 7a).
    case "arrivo-registrato":
      return diCasa("Soldi arrivati a chi possiede");
    // Una consegna a chi possiede (sessione 6b): quanto e chi ha ritirato, e si apre la consegna.
    case "consegna-registrata": {
      const riga = diCasa(`Consegna registrata${r.consegnato !== null && r.ritira ? `: ${euro(r.consegnato)} a ${r.ritira}` : ""}`);
      return r.casa_id && r.consegna_id ? { ...riga, a: paginaDellaConsegna(r.casa_id, r.consegna_id) } : riga;
    }
    // Come chi riceve vuole i soldi (sessione 6e): le scelte sono due, quella nuova è l'altra.
    case "preferenza-cambiata":
      return diCasa(`Come si consegna il canone: da qui in poi ${r.prima === "agenzia" ? "con bonifico" : "in agenzia"}`);
    case "mese-aggiunto":
      return diCasa("Mese da prima di Connetto aggiunto");
    // L'incarico firmato al banco (sessione 3a): una riga per ogni firma, anche quella per delega o per la società.
    case "incarico-firmato":
      return diCasa("Incarico firmato");
    // Adesione, informativa e attivazione al banco (sessione 3b): l'adesione della persona o della società.
    case "adesione-firmata":
      return r.societa_id ? diSocieta("Adesione firmata") : diPersona("Adesione firmata");
    case "informativa-consegnata":
      return diPersona(`Informativa ${r.fonte === "banco" ? "consegnata" : r.fonte === "a-mano" ? "data a mano" : `mandata ${r.fonte === "email" ? "per email" : "con raccomandata"}`}`);
    // Il conto per i bonifici (sessione 7d): si dice di chi, mai l'IBAN.
    case "conto-scritto":
    case "conto-cambiato": {
      const cosa = r.tipo === "conto-scritto" ? "Conto per i bonifici scritto" : "Conto per i bonifici cambiato";
      return r.societa_id ? diSocieta(cosa) : diPersona(cosa);
    }
    case "casa-attivata":
      return diCasa("Casa attivata");
    // L'account e l'inquilino al banco (sessione 3c).
    case "account-creato":
      return diPersona("Account creato");
    case "dove-si-paga-consegnato":
      return diCasa(`«Dove si paga» ${r.fonte === "banco" ? "consegnato" : r.fonte === "a-mano" ? "dato a mano" : "mandato con raccomandata"}`);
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
      quante_consegne: number;
      consegne: RigaInElenco[];
      quante_attivazioni: number;
      attivazioni: (Indirizzo & { id: string; chi: string | null; firmatari: Firmatario[]; dati_mancanti: DatoDelCanone[] })[];
      registrato: number;
      registrati: RigaDelFatto[];
      incassi: { quanti: number; totale: number; bonifici: number };
      elenco: (Indirizzo & NumeroDellaRicevuta & { id: string; importo: number; chi: string; persona_id: string | null; casa_id: string; il: string; giorno: string; mezzo: MezzoDellIncasso })[];
    }>(
      // La locazione e la casa di ogni riga, una per volta: con «join» bastavano statistiche appena diverse perché PostgreSQL le
      // leggesse tutte (fine del pezzo 6).
      sql`
      with di_oggi as (
        select f.id, f.il, f.tipo, f.fonte, f.canale, f.prima, f.incasso_id, f.consegna_id, d.nome || ' ' || d.cognome as chi,
          parte.persona_id, parte.nome, parte.cognome, parte.societa_id, parte.ragione_sociale,
          c.id as casa_id, c.via, c.civico, c.interno, c.comune
        from account_di_lavoro d
        join fatto f on f.da_lavoro_id = d.id
          and f.il >= (${oggi}::date::timestamp at time zone 'Europe/Rome')
          and f.il < ((${oggi}::date + 1)::timestamp at time zone 'Europe/Rome')
        left join lateral (select * from locazione where id = f.locazione_id limit 1) l on true
        left join lateral ${parteDellAgenzia("f", agenzia)} parte on true
        left join lateral (select * from casa where id = coalesce(f.casa_id, l.casa_id) and agenzia_id = ${agenzia} limit 1) c on true
        where d.agenzia_id = ${agenzia} and f.voce = any(${voci}::text[])
          and ((f.persona_id is null and f.societa_id is null) or parte.chi is not null)
          and (coalesce(f.casa_id, l.casa_id) is null or c.id is not null)
      ), incassi as (
        select i.id, i.importo, i.persona_id, i.societa_id, i.giorno, i.mezzo, o.il, o.casa_id, o.via, o.civico, o.interno, o.comune,
          row_number() over (partition by i.mezzo order by o.il desc, i.id desc) as posto
        from di_oggi o join incasso i on i.id = o.incasso_id and (i.giorno = ${oggi}::date or i.mezzo = 'bonifico')
      ), da_consegnare as materialized (${tutteDaConsegnare(agenzia)})
      select
        (select count(*)::int from da_consegnare) as quante_consegne,
        ${primeDaConsegnareInJson(sql`da_consegnare`, CONSEGNE, agenzia)} as consegne,
        (select count(*)::int from casa where agenzia_id = ${agenzia} and attiva_dal is null) as quante_attivazioni,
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
          select o.*, x.persona_id as paga, coalesce(p.nome || ' ' || p.cognome, s.ragione_sociale) as chi_paga, x.importo, x.giorno,
            u.importo as consegnato, ${A_CHI_E_ANDATA} as ritira
          from di_oggi o left join incasso x on x.id = o.incasso_id left join consegna u on u.id = o.consegna_id
          left join persona p on p.id = x.persona_id left join societa s on s.id = x.societa_id
          where not exists (select from incassi i where i.id = o.incasso_id)
          order by o.il desc, o.id desc limit ${REGISTRATI}) r) as registrati,
        (select json_build_object('quanti', count(*) filter (where mezzo <> 'bonifico'), 'totale', coalesce(sum(importo) filter (where mezzo <> 'bonifico'), 0),
          'bonifici', count(*) filter (where mezzo = 'bonifico')) from incassi) as incassi,
        -- La pagina di una ricevuta si apre dalla persona: per una società, da chi la rappresenta oggi.
        (select coalesce(json_agg(x order by x.il desc, x.id desc), '[]') from (
          select i.id, i.importo, i.il, i.giorno, i.mezzo, i.casa_id, i.via, i.civico, i.interno, i.comune, r.numero, r.anno, r.carta, r.blocchetto, parte.chi,
            coalesce(i.persona_id, (select rp.persona_id from rappresentante rp where rp.societa_id = i.societa_id
              and rp.dal <= ${oggi}::date and (rp.al is null or rp.al >= ${oggi}::date) order by rp.dal limit 1)) as persona_id
          from incassi i join ricevuta r on r.incasso_id = i.id cross join lateral (
            select p.nome || ' ' || p.cognome as chi from persona p where p.id = i.persona_id
            union all select s.ragione_sociale from societa s where s.id = i.societa_id) parte
          where i.posto <= case i.mezzo when 'bonifico' then ${BONIFICI}::int else ${INCASSI}::int end) x) as elenco`)
  ).rows;
  if (!riga) throw new Error("La coda non si legge");
  const registrati = riga.registrati.map((r) => ({ id: r.id, ora: oraDi(new Date(r.il)), chi: r.chi, ...cosaDice(r) }));
  const inElencoDi = (quali: typeof riga.elenco) => quali.map((i) => ({
    id: i.id,
    importo: euro(i.importo),
    ricevuta: numeroDellaRicevuta(i),
    cosa: i.chi,
    dove: indirizzoBreve(i),
    quando: `${i.mezzo === "bonifico" ? `arrivato ${ilGiorno(i.giorno)}, registrato ` : ""}alle ${oraDi(new Date(i.il))}`,
    a: i.persona_id ? paginaDellaRicevuta({ personaId: i.persona_id, casaId: i.casa_id, modulo: i.id }) : `/lavoro/case/${i.casa_id}`,
  }));
  const { quanti, totale, bonifici } = riga.incassi;
  const contanti = inElencoDi(riga.elenco.filter((i) => i.mezzo !== "bonifico"));
  const conBonifico = inElencoDi(riga.elenco.filter((i) => i.mezzo === "bonifico"));
  return {
    incassiDiOggi: { quanti, totale: euro(totale), elenco: contanti, altri: quanti - contanti.length },
    bonificiDiOggi: { quanti: bonifici, elenco: conBonifico, altri: bonifici - conBonifico.length },
    vociInCoda: riga.quante_consegne + riga.quante_attivazioni,
    registratoOggi: riga.registrato,
    consegne: {
      quante: riga.quante_consegne,
      elenco: riga.consegne.map(inElenco).map((c) => ({ casaId: c.casaId, indirizzo: indirizzoBreve(c), chi: c.chi, dal: c.dal, netto: c.netto, conBonifico: c.conBonifico, mancaLaRegola: c.mancaLaRegola })),
    },
    attivazioni: {
      quante: riga.quante_attivazioni,
      elenco: riga.attivazioni.map((a) => ({ id: a.id, indirizzo: indirizzoBreve(a), chi: a.chi, manca: cosaMancaPerAttivare(a.firmatari, a.dati_mancanti) })),
    },
    registrati,
    altriRegistrati: riga.registrato - quanti - bonifici - registrati.length,
  };
}
