import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { filtroDelleSocieta, oggiARoma, VOCE_DELLA_SOCIETA } from "../guardiano/guardiano.server.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { collega, riga, UUID, type Esecutore, type Ruolo } from "./case.server.ts";
import { chiEDove, indirizzoBreve, inOrdine, rapportoSenzaIndirizzo, type RapportoConLaCasa } from "./chi-e-dove.ts";
import { contoPerLaPagina, contoPerLaPaginaInSql, type ContoPerLaPagina } from "./conto.server.ts";
import { LUNGHEZZA_DELLA_RAGIONE_SOCIALE } from "./parti.ts";
import { leggiPartitaIva, type ErroreDellaPartitaIva } from "./partita-iva.ts";
import { rapportiDellaSocieta } from "./persone.server.ts";

// La società proprietaria o inquilina di una casa (pezzo 2-bis, sessione 2-bis a; PRODUCT.md §10.2, DESIGN.md, «La casa
// di una società»; scelte dell'agente A, B, G, K e N del ticket .scratch/casa-di-una-societa/01-revisione-societa.md).
// Ogni funzione riceve l'operatore già entrato dal guardiano e tocca solo le società della sua agenzia
// (filtroDelleSocieta, scritto dentro le richieste); il database rifiuta comunque un rapporto fra due agenzie e la stessa
// partita IVA due volte nella stessa agenzia (migrazione 0013). Una società che non c'è e una che non è tua danno la
// stessa risposta: «non-trovata». Il rappresentante e il suo cambio sono in rappresentante.server.ts (2-bis c).

const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });

// --- I dati della società come li scrive l'operatore: ragione sociale, partita IVA e sede (scelta B). Un errore in un
// campo non salva niente: il foglio dice quali campi correggere.
export type DatiScritti = { ragioneSociale: string; partitaIva: string; via: string; civico: string; comune: string };
export type DatiDellaSocieta = DatiScritti;
export type CampoDellaSocieta = keyof DatiScritti;
export type ErroriDellaSocieta = Partial<Record<CampoDellaSocieta, ErroreDellaPartitaIva>>;

function leggiDati(scritti: DatiScritti): { dati: DatiDellaSocieta } | { errori: ErroriDellaSocieta } {
  const errori: ErroriDellaSocieta = {};
  const ragioneSociale = riga(scritti.ragioneSociale, LUNGHEZZA_DELLA_RAGIONE_SOCIALE);
  const via = riga(scritti.via, 100);
  const civico = riga(scritti.civico, 12);
  const comune = riga(scritti.comune, 60);
  if (!ragioneSociale) errori.ragioneSociale = "manca";
  const partitaIva = leggiPartitaIva(riga(scritti.partitaIva, 40));
  if ("errore" in partitaIva) errori.partitaIva = partitaIva.errore;
  if (!via) errori.via = "manca";
  if (!civico) errori.civico = "manca";
  if (!comune) errori.comune = "manca";
  if (Object.keys(errori).length > 0 || !("partitaIva" in partitaIva)) return { errori };
  return { dati: { ragioneSociale, partitaIva: partitaIva.partitaIva, via, civico, comune } };
}

export type SocietaGiaInConnetto = { id: string; ragioneSociale: string; partitaIva: string };

// La società dell'agenzia con questa partita IVA, se c'è.
async function conLaStessaPartitaIva(db: Esecutore, operatore: Operatore, partitaIva: string) {
  const { rows } = await db.execute<SocietaGiaInConnetto>(sql`
    select societa.id, societa.ragione_sociale as "ragioneSociale", societa.partita_iva as "partitaIva" from societa
    where societa.partita_iva = ${partitaIva} and ${filtroDelleSocieta(comeChi(operatore))}`);
  return rows[0] ?? null;
}

// --- «Aggiungi una società nuova» in «Aggiungi un proprietario» e «Aggiungi un inquilino». Con una partita IVA che c'è
// già nell'agenzia la società non si crea: «… è già in Connetto», e si usa quella (aggiungiAllaCasa). Lo decide il
// database (indice societa_partita_iva_unica), anche con due richieste insieme. «id» lo sceglie il modulo quando si apre:
// il secondo invio dello stesso modulo trova la società già creata e non la raddoppia.
export type EsitoSocietaNuova =
  | { esito: "aggiunta"; societaId: string }
  | { esito: "gia-in-connetto"; societa: SocietaGiaInConnetto }
  | { esito: "errori"; errori: ErroriDellaSocieta }
  | { esito: "non-trovata" }
  | { esito: "casa-attiva" };

export async function aggiungiSocietaNuova(
  db: Database,
  operatore: Operatore,
  casaId: string,
  modulo: { ruolo: Ruolo; id: string } & DatiScritti,
  oggi = oggiARoma(),
): Promise<EsitoSocietaNuova> {
  const letti = leggiDati(modulo);
  if ("errori" in letti) {
    // Con la partita IVA di una società che c'è già si usa quella: gli altri campi non servono (storia 1, passo 5).
    const scritta = leggiPartitaIva(riga(modulo.partitaIva, 40));
    const stessa = "partitaIva" in scritta ? await conLaStessaPartitaIva(db, operatore, scritta.partitaIva) : null;
    return stessa ? { esito: "gia-in-connetto", societa: stessa } : { esito: "errori", errori: letti.errori };
  }
  const { dati } = letti;
  if (!UUID.test(modulo.id)) return { esito: "non-trovata" };
  return db.transaction(async (tx) => {
    // La casa bloccata, letta dentro la transazione (scelta E del pezzo 3, sessione 3b).
    const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
    if (!casa) return { esito: "non-trovata" } as const;
    if (casa === "attiva") return { esito: "casa-attiva" } as const;
    // Lo stesso modulo inviato di nuovo: la società c'è già, dell'agenzia e con la stessa partita IVA. Un identificativo
    // di un'altra società, o di un'altra agenzia, non si tocca.
    const giaCreata = async () => {
      const { rows } = await tx.execute<{ sua: boolean }>(sql`
        select societa.agenzia_id = ${operatore.agenziaId} and societa.partita_iva = ${dati.partitaIva} as sua
        from societa where societa.id = ${modulo.id}`);
      return rows[0] ? (rows[0].sua ? "sua" : "altra") : "nessuna";
    };
    let ce = await giaCreata();
    if (ce === "altra") return { esito: "non-trovata" } as const;
    if (ce === "nessuna") {
      // La società e il suo fatto nel quaderno in un'istruzione sola: con la stessa partita IVA, o con un identificativo
      // già usato, anche da una persona o da una casa (revisione di sicurezza della 2-bis d), non si scrive niente.
      const creata = await tx.execute(sql`
        with nuova as (
          insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune)
          select ${modulo.id}, ${operatore.agenziaId}, ${dati.ragioneSociale}, ${dati.partitaIva}, ${dati.via}, ${dati.civico}, ${dati.comune}
          where not exists (select 1 from persona where id = ${modulo.id}) and not exists (select 1 from casa where id = ${modulo.id})
          on conflict do nothing
          returning id)
        insert into fatto (voce, tipo, fonte, da_lavoro_id, societa_id)
        select ${VOCE_DELLA_SOCIETA}, 'societa-creata', 'banco', ${operatore.accountDiLavoroId}, id from nuova`);
      if ((creata.rowCount ?? 0) === 0) {
        const stessa = await conLaStessaPartitaIva(tx, operatore, dati.partitaIva);
        if (stessa && stessa.id !== modulo.id) return { esito: "gia-in-connetto", societa: stessa } as const;
      }
      ce = await giaCreata();
      if (ce !== "sua") return { esito: "non-trovata" } as const;
    }
    await collega(tx, operatore, casaId, modulo.ruolo, { societaId: modulo.id }, oggi);
    return { esito: "aggiunta", societaId: modulo.id } as const;
  });
}

// --- La pagina della società (proposta 1): i dati, il rappresentante di oggi, le sue case e le modifiche con chi e
// quando. Una richiesta sola (il tetto della pagina, prova/tetti-velocita.json).
export type TipoDiModifica =
  | "societa-creata"
  | "ragione-sociale-cambiata"
  | "partita-iva-cambiata"
  | "sede-cambiata"
  | "rappresentante-dal"
  | "rappresentante-fino-al"
  | "adesione-firmata"
  // Il conto per i bonifici, senza l'IBAN (sessione 7d).
  | "conto-scritto"
  | "conto-cambiato";
// Per i fatti del rappresentante, la sua riga com'è oggi: chi, da quando, fino a quando («Giulia Neri, dal 1° marzo 2026
// al 14 gennaio 2027»). Una rappresentanza chiusa non cambia più (migrazione 0015).
export type RappresentanzaNelleModifiche = { nome: string; dal: string; al: string | null };
export type ModificaDellaSocieta = {
  tipo: TipoDiModifica;
  il: Date;
  da: string;
  prima: string | null;
  dopo: string | null;
  rappresentante: RappresentanzaNelleModifiche | null;
  // Per l'adesione firmata (sessione 3b): chi l'ha firmata per la società.
  firmataDa: string | null;
};
// L'adesione della società da proprietaria (sessione 3b; scelta F): il giorno e chi l'ha firmata. Resta quando il
// rappresentante cambia.
export type AdesioneDellaSocieta = { giorno: string; firmataDa: string };
export type CasaDellaSocieta = { chiave: string; casaId: string; indirizzo: string; rapporto: string };
// Il rappresentante di oggi, con il documento su cui ƎE l'ha controllato: «visura camerale» o la riga scritta.
export type RappresentanteDiOggi = { personaId: string; nome: string; dal: string; documento: string; documentoDel: string };
export type PaginaDellaSocieta = DatiDellaSocieta & {
  id: string;
  riga: string;
  rapporti: RapportoConLaCasa[];
  rappresentante: RappresentanteDiOggi | null;
  case: CasaDellaSocieta[];
  modifiche: ModificaDellaSocieta[];
  adesione: AdesioneDellaSocieta | null;
  // Il conto su cui riceve i soldi; null se non li riceve per nessuna casa (sessione 7d).
  conto: ContoPerLaPagina | null;
};

export const sedeDi = (s: Pick<DatiDellaSocieta, "via" | "civico" | "comune">) => indirizzoBreve({ ...s, interno: null });
const sedeConIlCivico = (s: Pick<DatiDellaSocieta, "via" | "civico" | "comune">) => `${s.via}, civico ${s.civico}, ${s.comune}`;

export async function paginaDellaSocieta(db: Database, operatore: Operatore, societaId: string, oggi = oggiARoma()): Promise<PaginaDellaSocieta | null> {
  if (!UUID.test(societaId)) return null;
  const [s] = (
    await db.execute<
      DatiDellaSocieta & {
        id: string;
        rapporti: RapportoConLaCasa[];
        rappresentante: (Omit<RappresentanteDiOggi, "documento"> & { documento: "visura-camerale" | "altro"; nota: string | null }) | null;
        modifiche: (Omit<ModificaDellaSocieta, "il"> & { il: string })[];
        adesione: AdesioneDellaSocieta | null;
        conto: Parameters<typeof contoPerLaPagina>[0];
      }
    >(sql`
      select societa.id, societa.ragione_sociale as "ragioneSociale", societa.partita_iva as "partitaIva",
        societa.via, societa.civico, societa.comune,
        ${rapportiDellaSocieta} as rapporti,
        (select json_build_object('personaId', p.id, 'nome', p.nome || ' ' || p.cognome, 'dal', r.dal, 'documento', r.documento,
            'nota', r.documento_nota, 'documentoDel', r.documento_del)
          from rappresentante r join persona p on p.id = r.persona_id
          where r.societa_id = societa.id and r.dal <= ${oggi}::date and (r.al is null or r.al >= ${oggi}::date)
          order by r.dal desc limit 1) as rappresentante,
        (select coalesce(json_agg(json_build_object('tipo', f.tipo, 'il', f.il, 'da', l.nome || ' ' || l.cognome,
            'prima', f.prima, 'dopo', f.dopo,
            'rappresentante', case when r.id is not null then json_build_object('nome', p.nome || ' ' || p.cognome, 'dal', r.dal, 'al', r.al) end,
            'firmataDa', ap.nome || ' ' || ap.cognome
          ) order by f.il desc, f.id desc), '[]')
          from fatto f join account_di_lavoro l on l.id = f.da_lavoro_id
            left join rappresentante r on r.id = f.rappresentante_id left join persona p on p.id = r.persona_id
            left join adesione a on a.id = f.adesione_id left join persona ap on ap.id = a.firmata_da_persona_id
          where f.societa_id = societa.id and f.voce = ${VOCE_DELLA_SOCIETA}) as modifiche,
        (select json_build_object('giorno', a.giorno, 'firmataDa', ap.nome || ' ' || ap.cognome)
          from adesione a join persona ap on ap.id = a.firmata_da_persona_id
          where a.societa_id = societa.id and a.ruolo = 'proprietario') as adesione,
        ${contoPerLaPaginaInSql(sql`societa.agenzia_id`, sql`null::uuid`, sql`societa.id`, oggi)} as conto
      from societa
      where societa.id = ${societaId} and ${filtroDelleSocieta(comeChi(operatore))}`)
  ).rows;
  if (!s) return null;
  const r = s.rappresentante;
  return {
    id: s.id,
    ragioneSociale: s.ragioneSociale,
    partitaIva: s.partitaIva,
    via: s.via,
    civico: s.civico,
    comune: s.comune,
    riga: chiEDove(s.rapporti, oggi),
    rapporti: s.rapporti,
    rappresentante: r
      ? {
          personaId: r.personaId,
          nome: r.nome,
          dal: r.dal,
          documento: r.documento === "visura-camerale" ? "visura camerale" : (r.nota ?? "altro documento"),
          documentoDel: r.documentoDel,
        }
      : null,
    case: inOrdine(s.rapporti, oggi).map((x) => ({
      chiave: `${x.tipo}-${x.casaId}-${x.dal ?? ""}`,
      casaId: x.casaId,
      indirizzo: indirizzoBreve(x),
      rapporto: rapportoSenzaIndirizzo(x, oggi),
    })),
    modifiche: s.modifiche.map((m) => ({ ...m, il: new Date(m.il) })),
    adesione: s.adesione,
    conto: contoPerLaPagina(s.conto),
  };
}

// --- «Modifica» (scelta B): ragione sociale, partita IVA e sede, come nome e cognome della persona. Ogni dato cambiato
// entra nel quaderno con com'era prima; un salvataggio senza cambi non scrive niente. Una partita IVA che ha già
// un'altra società dell'agenzia non si salva: «… è già in Connetto».
export type EsitoModificaDellaSocieta =
  | { esito: "modificata" }
  | { esito: "errori"; errori: ErroriDellaSocieta }
  | { esito: "gia-in-connetto"; societa: SocietaGiaInConnetto }
  | { esito: "non-trovata" };

const vincoloDi = (e: unknown): string | undefined => {
  const errore = e as { constraint?: string; cause?: { constraint?: string } };
  return errore.constraint ?? errore.cause?.constraint;
};

export async function modificaLaSocieta(
  db: Database,
  operatore: Operatore,
  societaId: string,
  scritti: DatiScritti,
): Promise<EsitoModificaDellaSocieta> {
  const letti = leggiDati(scritti);
  if ("errori" in letti) return { esito: "errori", errori: letti.errori };
  const { dati } = letti;
  if (!UUID.test(societaId)) return { esito: "non-trovata" };
  try {
    return await db.transaction(async (tx) => {
      const [prima] = (
        await tx.execute<DatiDellaSocieta>(sql`
          select societa.ragione_sociale as "ragioneSociale", societa.partita_iva as "partitaIva", societa.via, societa.civico, societa.comune
          from societa where societa.id = ${societaId} and ${filtroDelleSocieta(comeChi(operatore))}
          for update`)
      ).rows;
      if (!prima) return { esito: "non-trovata" } as const;
      const cambi: { tipo: "ragione-sociale-cambiata" | "partita-iva-cambiata" | "sede-cambiata"; prima: string; dopo: string }[] = [];
      if (prima.ragioneSociale !== dati.ragioneSociale)
        cambi.push({ tipo: "ragione-sociale-cambiata", prima: prima.ragioneSociale, dopo: dati.ragioneSociale });
      if (prima.partitaIva !== dati.partitaIva) {
        const stessa = await conLaStessaPartitaIva(tx, operatore, dati.partitaIva);
        if (stessa) return { esito: "gia-in-connetto", societa: stessa } as const;
        cambi.push({ tipo: "partita-iva-cambiata", prima: prima.partitaIva, dopo: dati.partitaIva });
      }
      // Campo per campo: una parola spostata fra via e civico lascia uguale il testo intero, ma il dato cambia. Il
      // quaderno vuole «prima» diverso da «dopo»: in quel caso si scrive anche dove finisce la via.
      if (prima.via !== dati.via || prima.civico !== dati.civico || prima.comune !== dati.comune) {
        const stessoTesto = sedeDi(prima) === sedeDi(dati);
        const scritta = (s: Pick<DatiDellaSocieta, "via" | "civico" | "comune">) => (stessoTesto ? sedeConIlCivico(s) : sedeDi(s));
        cambi.push({ tipo: "sede-cambiata", prima: scritta(prima), dopo: scritta(dati) });
      }
      if (cambi.length === 0) return { esito: "modificata" } as const;
      await tx.execute(sql`
        update societa set ragione_sociale = ${dati.ragioneSociale}, partita_iva = ${dati.partitaIva},
          via = ${dati.via}, civico = ${dati.civico}, comune = ${dati.comune}
        where id = ${societaId}`);
      for (const cambio of cambi) {
        await tx.execute(sql`
          insert into fatto (voce, tipo, fonte, da_lavoro_id, societa_id, prima, dopo)
          values (${VOCE_DELLA_SOCIETA}, ${cambio.tipo}, 'banco', ${operatore.accountDiLavoroId}, ${societaId}, ${cambio.prima}, ${cambio.dopo})`);
      }
      return { esito: "modificata" } as const;
    });
  } catch (e) {
    // Due richieste insieme con la stessa partita IVA: la seconda la trova nel database.
    if (vincoloDi(e) !== "societa_partita_iva_unica") throw e;
    const stessa = await conLaStessaPartitaIva(db, operatore, dati.partitaIva);
    if (!stessa) throw e;
    return { esito: "gia-in-connetto", societa: stessa };
  }
}
