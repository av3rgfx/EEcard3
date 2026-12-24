import { account, casa, firmaDellIncarico, incarico, inquilino, locazione, persona, proprieta, rappresentante, societa } from "../src/db/schema.ts";
import type { Database } from "../src/db.server.ts";
import { canoniDelMese } from "../src/notte/canoni.server.ts";
import { firmePrimaDellaRegola, ID_AGENZIA, idDi, OGGI } from "./via-dei-tigli.ts";

// Le società delle prove del guardiano (pezzo 2-bis, sessione 2-bis c; docs/storie-di-prova.md, storia 2 del pezzo
// 2-bis, e le prove automatiche normali): da caricare dopo Via dei Tigli 14, nella stessa agenzia, con il giorno delle
// prove (OGGI, 15/12/2026). Solo dati inventati: le partite IVA hanno il codice d'ufficio «500», che non esiste.
//
// - Via dei Glicini 8, Bologna, attiva dal 1/6/2020, della **Glicini Immobiliare S.r.l.** dal 1/2/2026: la locazione in
//   corso dal 1/4/2026 con Davide Russo, 800 € senza oneri entro il giorno 5, con bonifico sul conto di ƎE (sessione 4c,
//   scelta dell'agente M del pezzo 4); una locazione finita il 31/12/2025 con la società **Studio Verdi S.a.s.** inquilina.
// - La Glicini: Giulia Neri la rappresentava dal 1/3/2026 al 10/12/2026 (visura camerale); Andrea Conti la rappresenta
//   dall'11/12/2026 (visura camerale). Andrea possiede anche, per conto suo, Via dei Glicini 10 (scelta L: più ruoli).
// - Lo Studio Verdi, ex inquilino: Franco Gallo lo rappresentava fino al 31/5/2025, Elena Fabbri lo rappresenta dal
//   1/6/2025 («altro» documento, il verbale dell'assemblea dei soci).
// - Teresa Bassi: una persona dell'agenzia, con il suo accesso, senza rapporti con case o società.
export const ID_GLICINI = "00000000-0000-4000-8000-000000000501";
export const ID_STUDIO_VERDI = "00000000-0000-4000-8000-000000000502";
export const ID_GLICINI_8 = "00000000-0000-4000-8000-000000000511";
export const ID_GLICINI_10 = "00000000-0000-4000-8000-000000000512";
export const ID_LOCAZIONE_GLICINI = "00000000-0000-4000-8000-000000000521";
export const ID_LOCAZIONE_GLICINI_FINITA = "00000000-0000-4000-8000-000000000522";
const ID_INCARICO_GLICINI = "00000000-0000-4000-8000-000000000541";
const ID_RAPPRESENTANZA_DI_GIULIA = "00000000-0000-4000-8000-000000000542";
export const PIVA_GLICINI = "01234565008";
export const PIVA_STUDIO_VERDI = "07654325005";

export type ChiDellaSocieta = "rappresentante di oggi" | "ex rappresentante" | "rappresentante della società ex inquilina" | "ex rappresentante della società ex inquilina" | "inquilino della società" | "senza rapporti";
export const PERSONE_DELLE_SOCIETA: readonly { tipo: ChiDellaSocieta; id: string; nome: string; cognome: string; email: string }[] = [
  { tipo: "rappresentante di oggi", id: "00000000-0000-4000-8000-000000000531", nome: "Andrea", cognome: "Conti", email: "andrea.conti@esempio.it" },
  { tipo: "ex rappresentante", id: "00000000-0000-4000-8000-000000000532", nome: "Giulia", cognome: "Neri", email: "giulia.neri@esempio.it" },
  {
    tipo: "rappresentante della società ex inquilina",
    id: "00000000-0000-4000-8000-000000000533",
    nome: "Elena",
    cognome: "Fabbri",
    email: "elena.fabbri@esempio.it",
  },
  {
    tipo: "ex rappresentante della società ex inquilina",
    id: "00000000-0000-4000-8000-000000000534",
    nome: "Franco",
    cognome: "Gallo",
    email: "franco.gallo@esempio.it",
  },
  { tipo: "inquilino della società", id: "00000000-0000-4000-8000-000000000535", nome: "Davide", cognome: "Russo", email: "davide.russo@esempio.it" },
  { tipo: "senza rapporti", id: "00000000-0000-4000-8000-000000000536", nome: "Teresa", cognome: "Bassi", email: "teresa.bassi@esempio.it" },
];
export const idDella = (tipo: ChiDellaSocieta) => {
  const trovata = PERSONE_DELLE_SOCIETA.find((p) => p.tipo === tipo);
  if (!trovata) throw new Error(`manca ${tipo}`);
  return trovata.id;
};

export async function caricaLeSocieta(db: Database) {
  const agenziaId = ID_AGENZIA;
  await db.transaction(async (tx) => {
    await tx.insert(societa).values([
      { id: ID_GLICINI, agenziaId, ragioneSociale: "Glicini Immobiliare S.r.l.", partitaIva: PIVA_GLICINI, via: "Via Riva di Reno", civico: "40", comune: "Bologna" },
      { id: ID_STUDIO_VERDI, agenziaId, ragioneSociale: "Studio Verdi S.a.s.", partitaIva: PIVA_STUDIO_VERDI, via: "Via Irnerio", civico: "5", comune: "Bologna" },
    ]);
    await tx.insert(casa).values([
      { id: ID_GLICINI_8, agenziaId, via: "Via dei Glicini", civico: "8", comune: "Bologna", attivaDal: "2020-06-01" },
      { id: ID_GLICINI_10, agenziaId, via: "Via dei Glicini", civico: "10", comune: "Bologna", attivaDal: "2026-03-01" },
    ]);
    await tx.insert(persona).values(PERSONE_DELLE_SOCIETA.map((p) => ({ id: p.id, agenziaId, nome: p.nome, cognome: p.cognome })));
    await tx.insert(account).values(
      PERSONE_DELLE_SOCIETA.map((p) => ({ tipo: "cliente" as const, personaId: p.id, email: p.email, emailVerificata: true })),
    );
    await tx.insert(proprieta).values([
      { casaId: ID_GLICINI_8, societaId: ID_GLICINI, agenziaId, dal: "2026-02-01", regimeFiscale: "societa" as const },
      { casaId: ID_GLICINI_10, personaId: idDella("rappresentante di oggi"), agenziaId, dal: "2026-02-01" },
    ]);
    await tx.insert(locazione).values([
      { id: ID_LOCAZIONE_GLICINI_FINITA, casaId: ID_GLICINI_8, agenziaId, dal: "2021-01-01", al: "2025-12-31" },
      { id: ID_LOCAZIONE_GLICINI, casaId: ID_GLICINI_8, agenziaId, dal: "2026-04-01", canone: 80_000, oneri: 0, giornoDiScadenza: 5 },
    ]);
    await tx.insert(inquilino).values([
      { locazioneId: ID_LOCAZIONE_GLICINI_FINITA, societaId: ID_STUDIO_VERDI, agenziaId, dal: "2021-01-01", al: "2025-12-31" },
      { locazioneId: ID_LOCAZIONE_GLICINI, personaId: idDella("inquilino della società"), agenziaId, dal: "2026-04-01" },
    ]);
    await tx.insert(rappresentante).values([
      { id: ID_RAPPRESENTANZA_DI_GIULIA, societaId: ID_GLICINI, personaId: idDella("ex rappresentante"), agenziaId, dal: "2026-03-01", al: "2026-12-10", documento: "visura-camerale" as const, documentoDel: "2026-03-01" },
      { societaId: ID_GLICINI, personaId: idDella("rappresentante di oggi"), agenziaId, dal: "2026-12-11", documento: "visura-camerale" as const, documentoDel: "2026-12-14" },
      {
        societaId: ID_STUDIO_VERDI,
        personaId: idDella("ex rappresentante della società ex inquilina"),
        agenziaId,
        dal: "2020-01-01",
        al: "2025-05-31",
        documento: "visura-camerale" as const,
        documentoDel: "2020-01-10",
      },
      {
        societaId: ID_STUDIO_VERDI,
        personaId: idDella("rappresentante della società ex inquilina"),
        agenziaId,
        dal: "2025-06-01",
        documento: "altro" as const,
        documentoNota: "Verbale dell'assemblea dei soci",
        documentoDel: "2025-06-03",
      },
    ]);
    // Firmato da Giulia Neri quando rappresentava la Glicini, prima che l'incarico avesse la regola del compenso (sessione
    // 6a): è la casa su cui si prova la scelta K del pezzo 6, «aggiungi la regola a una casa già attiva».
    await tx.insert(incarico).values({
      id: ID_INCARICO_GLICINI,
      casaId: ID_GLICINI_8,
      agenziaId,
      versione: 1,
      termineGiorni: 10,
      parziali: false,
      compensoTrattenuto: true,
      dovePaga: "bonifico-ee",
      indicataSocietaId: ID_GLICINI,
      salvatoIl: new Date("2026-03-01T09:30:00Z"),
      salvatoDaLavoroId: idDi("operatore"),
    });
    await firmePrimaDellaRegola(tx, async () => {
      await tx.insert(firmaDellIncarico).values({
        incaricoId: ID_INCARICO_GLICINI,
        agenziaId,
        perSocietaId: ID_GLICINI,
        firmataDaPersonaId: idDella("ex rappresentante"),
        rappresentanteId: ID_RAPPRESENTANZA_DI_GIULIA,
        giorno: "2026-03-01",
        fonte: "banco",
        daLavoroId: idDi("operatore"),
      });
    });
    // I canoni da aprile a dicembre 2026, dal compito vero del lavoro notturno, come per Via dei Tigli 14.
    await canoniDelMese.fai(tx, OGGI);
  });
}
