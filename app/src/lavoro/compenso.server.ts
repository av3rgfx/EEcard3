import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { bloccaLaCasa } from "./attivazione.server.ts";
import { leggiLaRegola, regolaCompleta, type RegolaDalModulo } from "./compenso.ts";
import { incaricoDellaCasa } from "./incarico.server.ts";
import { idDelFirmatario, senzaRegola, type Firmatario } from "./incarico.ts";
import { leggiData } from "./importi.ts";

// La regola del compenso su una casa già attiva (pezzo 6, sessione 6a, scelta K del ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md; ARCHITECTURE.md, «Esiti della sessione 6a»). L'incarico
// firmato prima che la regola ci fosse resta com'è: la regola entra con una versione nuova, uguale in tutto il resto,
// quando il foglio aggiornato torna firmato da tutti i proprietari. Regola, versione, firme e fatti stanno in una
// transazione sola, con la casa bloccata; il database rifiuta comunque una versione nuova senza tutte le firme (migrazione
// 0027). Gli altri cambi di un incarico su una casa attiva, e la delega scritta, arrivano con il pezzo 17-bis.

// Il giorno scritto accanto a ogni firma, per persona o società proprietaria («id»).
export type ModuloDellaRegola = RegolaDalModulo & { versione: string; firme: { id: string; giorno: string }[] };
export type ErroreDellaFirma = "manca" | "non-valida" | "dopo-oggi" | "prima-dell-attivazione" | "senza-rappresentante";
export type ErroriDelFoglio = Partial<Record<keyof RegolaDalModulo, "manca" | "non-valido"> & { firme: Record<string, ErroreDellaFirma> }>;
export type EsitoDellaRegola =
  | { esito: "aggiunta" }
  | { esito: "errori"; errori: ErroriDelFoglio }
  // La regola c'è già: un doppio invio, o un altro operatore.
  | { esito: "gia-scritta" }
  // L'incarico è cambiato mentre il foglio era aperto: si rilegge, e non si salva.
  | { esito: "cambiata" }
  // La casa non è ancora attiva (si passa da «Al banco»), o il compenso non si trattiene.
  | { esito: "non-serve" }
  | { esito: "non-trovata" };

const vincoloDi = (e: unknown): string | undefined => {
  const errore = e as { constraint?: string; cause?: { constraint?: string } } | null;
  return errore?.constraint ?? errore?.cause?.constraint;
};

export async function aggiungiLaRegola(
  db: Database,
  operatore: Operatore,
  casaId: string,
  modulo: ModuloDellaRegola,
  oggi = oggiARoma(),
): Promise<EsitoDellaRegola> {
  const { regola, errori: nonValidi } = leggiLaRegola(modulo);
  try {
    return await db.transaction(async (tx) => {
      const casa = await bloccaLaCasa(tx, operatore, casaId, oggi);
      if (!casa) return { esito: "non-trovata" } as const;
      const stato = await incaricoDellaCasa(tx, operatore, casaId, oggi);
      if (casa !== "attiva" || !stato?.attivaDal || !stato.bloccato || stato.dati.compensoTrattenuto !== true) return { esito: "non-serve" } as const;
      if (!senzaRegola(stato.dati)) return { esito: "gia-scritta" } as const;
      if (modulo.versione !== String(stato.versione)) return { esito: "cambiata" } as const;

      const errori: ErroriDelFoglio = { ...nonValidi };
      // Il numero si chiede solo quando si sa se è una percentuale o una cifra: prima il suo campo non c'è.
      for (const campo of regola.come === null ? (["come", "iva"] as const) : (["valore", "iva"] as const)) if (regola[campo] === null) errori[campo] ??= "manca";
      const firme: { di: Firmatario; giorno: string; da: string; rappresentanteId: string | null }[] = [];
      const nonFirmate: Record<string, ErroreDellaFirma> = {};
      for (const di of stato.firmatari) {
        const id = idDelFirmatario(di);
        const letto = leggiData(modulo.firme.find((f) => f.id === id)?.giorno ?? "");
        if ("vuoto" in letto) nonFirmate[id] = "manca";
        else if ("errore" in letto) nonFirmate[id] = "non-valida";
        else if (letto.giorno > oggi) nonFirmate[id] = "dopo-oggi";
        else if (letto.giorno < stato.attivaDal) nonFirmate[id] = "prima-dell-attivazione";
        else if (di.tipo === "persona") firme.push({ di, giorno: letto.giorno, da: di.personaId, rappresentanteId: null });
        else {
          // Per una società firma chi la rappresentava il giorno scritto sul foglio.
          const { rows } = await tx.execute<{ id: string; persona: string }>(sql`
            select id, persona_id as persona from rappresentante
            where societa_id = ${id} and agenzia_id = ${operatore.agenziaId} and dal <= ${letto.giorno}::date and (al is null or al >= ${letto.giorno}::date)`);
          const [r] = rows;
          if (r) firme.push({ di, giorno: letto.giorno, da: r.persona, rappresentanteId: r.id });
          else nonFirmate[id] = "senza-rappresentante";
        }
      }
      if (Object.keys(nonFirmate).length > 0) errori.firme = nonFirmate;
      const intera = regolaCompleta(regola);
      if (Object.keys(errori).length > 0 || !intera) return { esito: "errori", errori } as const;

      const { rows: nuove } = await tx.execute<{ id: string }>(sql`
        insert into incarico (casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva,
          dove_paga, indicata_persona_id, indicata_societa_id, numero_visibile, salvato_da_lavoro_id)
        select casa_id, agenzia_id, versione + 1, termine_giorni, parziali, compenso_trattenuto, ${intera.come}, ${intera.valore}::integer, ${intera.iva},
          dove_paga, indicata_persona_id, indicata_societa_id, numero_visibile, ${operatore.accountDiLavoroId}
        from incarico where casa_id = ${casaId} and agenzia_id = ${operatore.agenziaId} and versione = ${stato.versione}
        returning id`);
      const incaricoId = nuove[0]?.id;
      if (!incaricoId) return { esito: "cambiata" } as const;
      // Sempre nello stesso ordine: ogni firma tiene ferma la persona o la società per cui è, e due case degli stessi proprietari
      // salvate insieme si aspetterebbero a vicenda.
      for (const f of firme.toSorted((a, b) => idDelFirmatario(a.di).localeCompare(idDelFirmatario(b.di)))) {
        const persona = f.di.tipo === "persona" ? f.di.personaId : null;
        const societa = f.di.tipo === "societa" ? f.di.societaId : null;
        // Un foglio con la data di oggi è firmato qui; uno di prima è tornato già firmato.
        await tx.execute(sql`
          with firma as (
            insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, per_societa_id, firmata_da_persona_id, rappresentante_id, giorno, fonte, da_lavoro_id)
            values (${incaricoId}, ${operatore.agenziaId}, ${persona}, ${societa}, ${f.da}, ${f.rappresentanteId}, ${f.giorno},
              ${f.giorno === oggi ? "banco" : "foglio-riportato"}, ${operatore.accountDiLavoroId})
            returning id)
          insert into fatto (voce, tipo, fonte, da_lavoro_id, casa_id, persona_id, societa_id, firma_id)
          select 'incarico-di-gestione', 'incarico-firmato', 'banco', ${operatore.accountDiLavoroId}, ${casaId}, ${persona}, ${societa}, id from firma`);
      }
      return { esito: "aggiunta" } as const;
    });
  } catch (e) {
    // Un rappresentante cambiato nello stesso istante: il database l'ha visto per primo, e il foglio si rilegge.
    if (["firma_valida", "firma_del_rappresentante_di_quel_giorno", "versione_nuova_firmata_da_tutti"].includes(vincoloDi(e) ?? "")) return { esito: "cambiata" };
    throw e;
  }
}
