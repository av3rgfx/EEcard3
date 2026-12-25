import { randomUUID } from "node:crypto";
import type pg from "pg";
import { FILE_FINTI } from "../prova/file-finti";
import { ID_AGENZIA } from "../prova/via-dei-tigli";
import type { RegolaDelCompenso } from "../src/lavoro/compenso";

// Le case su cui si incassa e si consegna nelle prove dei pezzi 5 e 6 (incasso, ricevuta, consegna): attive, con l'incarico
// firmato, un inquilino di oggi e il canone. Solo dati inventati.
const ID_SARA = "00000000-0000-4000-8000-000000000307";
const ID_MARTA = "00000000-0000-4000-8000-000000000301";
const FEBBRAIO = "2027-02-01";
// La casa numero n con la sua locazione, il suo inquilino, il suo incarico e la sua società.
export const idCon = (che: string, n: number) => `00000000-0000-4000-8000-0000${che}${String(n).padStart(4, "0")}`;
export const casaN = (n: number) => idCon("aaaa", n);
export const locazioneN = (n: number) => idCon("bbbb", n);
export const personaN = (n: number) => idCon("cccc", n);
export const incaricoN = (n: number) => idCon("dddd", n);
export const societaN = (n: number) => idCon("eeee", n);
export const GLICINI = idCon("eeee", 9999);

export type Casa = {
  canone?: number;
  oneri?: number;
  dal?: string;
  attivaDal?: string;
  parziali?: boolean;
  dovePaga?: "agenzia" | "bonifico-ee";
  firmata?: boolean;
  // Firmato prima che l'incarico avesse la regola del compenso (sessione 6a, scelta K).
  senzaRegola?: boolean;
  // Se non è il 5% di canone e spese, IVA compresa.
  regola?: RegolaDelCompenso;
  // Il compenso non si trattiene dal canone: niente regola.
  nonTrattenuto?: boolean;
  // Di chi è l'affitto: l'inquilino numero n, o la società numero n.
  inquilino?: number;
  societa?: boolean;
  // La casa è della società GLICINI, rappresentata dalla proprietaria.
  dellaSocieta?: boolean;
  cap?: string;
  agenzia?: string;
  proprietario?: string;
  daLavoro?: string;
};
export async function creaCasa(pool: pg.Pool, n: number, c: Casa = {}) {
  const righe = (testo: string, valori: unknown[]) => pool.query(testo, valori);
  const agenzia = c.agenzia ?? ID_AGENZIA;
  const proprietario = c.proprietario ?? ID_MARTA;
  const da = c.daLavoro ?? ID_SARA;
  const dal = c.dal ?? FEBBRAIO;
  const { come, valore, iva } = c.regola ?? { come: "percentuale-canone-e-spese", valore: 500, iva: "compresa" };
  await righe(
    `insert into casa (id, agenzia_id, via, civico, interno, comune, attiva_dal, cap) values ($1, $2, 'Via del Pratello', $3, '2', 'Bologna', $4, $5)`,
    [casaN(n), agenzia, String(n), c.attivaDal ?? "2027-01-25", c.cap ?? null],
  );
  if (c.dellaSocieta) {
    await righe(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values ($1, $2, 'Glicini Immobiliare S.r.l.', '01234565008', 'Via Riva di Reno', '40', 'Bologna')`,
      [GLICINI, agenzia],
    );
    await righe(
      `insert into rappresentante (id, societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $1, $2, $3, '2019-01-01', 'visura-camerale', '2019-01-01')`,
      [GLICINI, proprietario, agenzia],
    );
  }
  // Di chi è: la persona o la società, mai tutte e due.
  const di = [c.dellaSocieta ? null : proprietario, c.dellaSocieta ? GLICINI : null];
  await righe("insert into proprieta (casa_id, persona_id, societa_id, agenzia_id, dal, regime_fiscale) values ($1, $2, $3, $4, '2020-01-01', $5)", [casaN(n), ...di, agenzia, c.dellaSocieta ? "societa" : null]);
  await righe(
    `insert into incarico (id, casa_id, agenzia_id, versione, termine_giorni, parziali, compenso_trattenuto, compenso_come, compenso_valore, compenso_iva, dove_paga, indicata_persona_id, indicata_societa_id, salvato_il, salvato_da_lavoro_id)
     values ($1, $2, $3, 1, 10, $4, $12, $9, $10, $11, $5, $6, $7, '2020-01-01T09:00:00Z', $8)`,
    [incaricoN(n), casaN(n), agenzia, c.parziali ?? false, c.dovePaga ?? "agenzia", ...di, da, ...(c.senzaRegola || c.nonTrattenuto ? [null, null, null] : [come, valore, iva]), !c.nonTrattenuto],
  );
  if (c.firmata ?? true) {
    if (c.senzaRegola) await pool.query("alter table firma_dell_incarico disable trigger firma_valida");
    await righe(
      `insert into firma_dell_incarico (incarico_id, agenzia_id, per_persona_id, per_societa_id, rappresentante_id, firmata_da_persona_id, giorno, fonte, da_lavoro_id)
       values ($1, $2, $3, $4, $4, $5, '2020-01-02', 'banco', $6)`,
      [incaricoN(n), agenzia, ...di, proprietario, da],
    );
    if (c.senzaRegola) await pool.query("alter table firma_dell_incarico enable trigger firma_valida");
  }
  await righe("insert into locazione (id, casa_id, agenzia_id, dal, canone, oneri, giorno_di_scadenza) values ($1, $2, $3, $4, $5, $6, 5)", [
    locazioneN(n),
    casaN(n),
    agenzia,
    dal,
    c.canone ?? 85000,
    c.oneri ?? 6000,
  ]);
  const chi = c.inquilino ?? n;
  await righe("insert into persona (id, agenzia_id, nome, cognome) values ($1, $2, 'Chiara', 'Monti') on conflict do nothing", [personaN(chi), agenzia]);
  if (c.societa) {
    await righe(
      `insert into societa (id, agenzia_id, ragione_sociale, partita_iva, via, civico, comune) values ($1, $2, 'Studio Verdi S.a.s.', '07654325013', 'Via Irnerio', '5', 'Bologna')`,
      [societaN(chi), agenzia],
    );
    await righe(
      `insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_del) values ($1, $2, $3, '2021-01-01', 'visura-camerale', '2021-01-01')`,
      [societaN(chi), personaN(chi), agenzia],
    );
    await righe("insert into inquilino (locazione_id, societa_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(n), societaN(chi), agenzia, dal]);
  } else {
    await righe("insert into inquilino (locazione_id, persona_id, agenzia_id, dal) values ($1, $2, $3, $4)", [locazioneN(n), personaN(chi), agenzia, dal]);
  }
}

// Un incasso già registrato, scritto nel database con le sue parti, la sua ricevuta e due file finti: per le prove che
// partono da lì (la consegna). Ne dà il numero.
export async function incassaIn(pool: pg.Pool, n: number, i: { giorno?: string; parti?: [mese: string, importo: number][]; chi?: number; daLavoro?: string } = {}) {
  const id = randomUUID();
  const parti = i.parti ?? [[FEBBRAIO, 91000]];
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(
      `insert into incasso (id, locazione_id, agenzia_id, persona_id, giorno, importo, mezzo, fonte, da_lavoro_id)
       select $1, l.id, l.agenzia_id, $3, $4, $5, 'contanti', 'banco', $6 from locazione l where l.id = $2`,
      [id, locazioneN(n), personaN(i.chi ?? n), i.giorno ?? "2027-02-03", parti.reduce((somma, [, importo]) => somma + importo, 0), i.daLavoro ?? ID_SARA],
    );
    for (const [mese, importo] of parti) {
      await c.query("insert into parte_dell_incasso (incasso_id, canone_del_mese_id, importo) select $1, id, $3 from canone_del_mese where mese = $2 and locazione_id = $4", [id, mese, importo, locazioneN(n)]);
    }
    await c.query("insert into ricevuta (incasso_id) values ($1)", [id]);
    await c.query(FILE_FINTI);
    await c.query("commit");
    return id;
  } catch (errore) {
    await c.query("rollback");
    throw errore;
  } finally {
    c.release();
  }
}
