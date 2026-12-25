import { sql } from "drizzle-orm";
import type { Operatore } from "../accesso/banco.server.ts";
import type { Database } from "../db.server.ts";
import { filtroDellePersone, filtroDelleSocieta, oggiARoma, VOCE_DELLA_SOCIETA } from "../guardiano/guardiano.server.ts";
import { omonimiDi, personaNuova, UUID, type Esecutore, type EsitoPersonaNuova } from "./case.server.ts";
import { chiEDove, type RapportoConLaCasa, type Rappresentanza } from "./chi-e-dove.ts";
import { leggiData } from "./importi.ts";
import { nomePulito, rappresentanzeInJson, rapportiInJson } from "./persone.server.ts";
import { senzaInvisibili } from "./testo.ts";

// Il rappresentante di una società e il suo cambio (pezzo 2-bis, sessione 2-bis c; PRODUCT.md §10.2, DESIGN.md, «La casa
// di una società», proposta 2, decisioni dell'utente del 20/12/2026; scelte dell'agente C, D, E, F, G e K del ticket
// .scratch/casa-di-una-societa/01-revisione-societa.md).
//
// - Uno alla volta: «Cambia rappresentante» chiude il precedente il giorno prima del nuovo, nella stessa transazione,
//   dalla data del documento; mai dopo oggi (la data di oggi è quella di Roma). Il database tiene «uno alla volta» e le
//   rappresentanze chiuse (migrazione 0015); il limite «mai dopo oggi» lo tiene il modulo, perché oggi cambia.
// - Il documento controllato è obbligatorio: «Visura camerale» o «Altro documento» con una riga, e la sua data.
// - Il rappresentante è una persona dell'agenzia: scelta con la ricerca, o nuova con nome e cognome e «È la stessa
//   persona?»; la persona nuova nasce solo quando il cambio si salva.
// - Ogni cambio entra nel quaderno (voce «dati della società»), con chi e quando. Nessun messaggio (PRODUCT.md §10.5).
// Una società o una persona di un'altra agenzia, o che non c'è, danno «non-trovata», come la pagina.

export type Documento = "visura-camerale" | "altro";
export type ModuloDelRappresentante = {
  chi: { personaId: string } | { nuova: { id: string; nome: string; cognome: string; altra: boolean } } | null;
  dal: string;
  documento: string;
  nota: string;
  documentoDel: string;
};
export type ErroreDellaData = "manca" | "non-valida" | "dopo-oggi" | "non-dopo-il-precedente" | "prima-di-una-firma";
export type ErroriDelRappresentante = Partial<{
  chi: "manca" | "gia-lei";
  nome: "manca";
  cognome: "manca";
  dal: ErroreDellaData;
  documento: "manca";
  nota: "manca";
  documentoDel: Exclude<ErroreDellaData, "non-dopo-il-precedente" | "prima-di-una-firma">;
}>;
// Chi c'era prima, per dire da quando la nuova data deve venire dopo.
export type Precedente = { nome: string; dal: string };
// L'ultima firma dell'incarico fatta per la società da chi esce (sessione 3a, scelta M del pezzo 3): la sua
// rappresentanza non si chiude prima di quel giorno (trigger rappresentanti_uno_alla_volta, migrazione 0016).
// La firma per la società dopo il giorno scritto: dell'incarico (sessione 3a) o dell'adesione (sessione 3b).
export type FirmaPerLaSocieta = { nome: string; giorno: string; cosa: "incarico" | "adesione" };
export type EsitoDelRappresentante =
  | { esito: "salvato" }
  | { esito: "errori"; errori: ErroriDelRappresentante; precedente?: Precedente; firma?: FirmaPerLaSocieta }
  | Extract<EsitoPersonaNuova, { esito: "stessa-persona" }>
  | { esito: "non-trovata" };
export type EsitoDellaChiusura =
  | { esito: "salvato" }
  | { esito: "errori"; errori: Pick<ErroriDelRappresentante, "dal">; precedente?: Precedente; firma?: FirmaPerLaSocieta }
  | { esito: "nessuno" }
  | { esito: "non-trovata" };

export const LUNGHEZZA_DELLA_NOTA = 120;
const comeChi = (operatore: Operatore) => ({ tipo: "lavoro" as const, agenziaId: operatore.agenziaId });

// «2027-01-15» → «2027-01-14».
const giornoPrima = (giorno: string) => {
  const d = new Date(`${giorno}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

// Una data scritta come capita, mai dopo oggi.
function dataFinoAOggi(scritta: string, oggi: string): { giorno: string } | { errore: "manca" | "non-valida" | "dopo-oggi" } {
  const letta = leggiData(scritta.slice(0, 40));
  if ("vuoto" in letta) return { errore: "manca" };
  if ("errore" in letta) return { errore: "non-valida" };
  return letta.giorno > oggi ? { errore: "dopo-oggi" } : letta;
}

// La società dell'agenzia, chiusa per il cambio: due cambi insieme passano uno alla volta, e il secondo vede il primo. Con
// le rappresentanze che contano per la nuova data: quella in corso e la fine più recente di quelle chiuse.
async function laSocieta(tx: Esecutore, operatore: Operatore, societaId: string) {
  const { rows } = await tx.execute<{ id: string }>(sql`
    select societa.id from societa where societa.id = ${societaId} and ${filtroDelleSocieta(comeChi(operatore))}
    for no key update`);
  if (!rows[0]) return null;
  const ultime = (
    await tx.execute<{ id: string; personaId: string; nome: string; dal: string; al: string | null }>(sql`
      select r.id, r.persona_id as "personaId", p.nome || ' ' || p.cognome as nome, r.dal::text as dal, r.al::text as al
      from rappresentante r join persona p on p.id = r.persona_id
      where r.societa_id = ${societaId}
      order by r.dal desc limit 1`)
  ).rows;
  return { ultima: ultime[0] ?? null };
}

export async function cambiaRappresentante(
  db: Database,
  operatore: Operatore,
  societaId: string,
  modulo: ModuloDelRappresentante,
  oggi = oggiARoma(),
): Promise<EsitoDelRappresentante> {
  if (!UUID.test(societaId)) return { esito: "non-trovata" };
  const errori: ErroriDelRappresentante = {};
  const chi = modulo.chi;
  const nuova =
    chi && "nuova" in chi ? { ...chi.nuova, nome: nomePulito(chi.nuova.nome), cognome: nomePulito(chi.nuova.cognome) } : null;
  if (!chi) errori.chi = "manca";
  if (nuova && !nuova.nome) errori.nome = "manca";
  if (nuova && !nuova.cognome) errori.cognome = "manca";
  if (chi && "personaId" in chi && !UUID.test(chi.personaId)) return { esito: "non-trovata" };
  if (nuova && !UUID.test(nuova.id)) return { esito: "non-trovata" };
  const dal = dataFinoAOggi(modulo.dal, oggi);
  if ("errore" in dal) errori.dal = dal.errore;
  const documento: Documento | null =
    modulo.documento === "visura-camerale" || modulo.documento === "altro" ? modulo.documento : null;
  if (!documento) errori.documento = "manca";
  const nota = senzaInvisibili(modulo.nota).trim().replace(/\s+/g, " ").slice(0, LUNGHEZZA_DELLA_NOTA);
  if (documento === "altro" && !nota) errori.nota = "manca";
  const del = dataFinoAOggi(modulo.documentoDel, oggi);
  if ("errore" in del) errori.documentoDel = del.errore;
  if (Object.keys(errori).length > 0 || !chi || "errore" in dal || "errore" in del || !documento) {
    // Prima di dire gli errori del modulo, una società che non c'è resta «non trovata».
    const { rows } = await db.execute(sql`select 1 from societa where societa.id = ${societaId} and ${filtroDelleSocieta(comeChi(operatore))}`);
    return rows.length === 0 ? { esito: "non-trovata" } : { esito: "errori", errori };
  }

  return db.transaction(async (tx) => {
    const societa = await laSocieta(tx, operatore, societaId);
    if (!societa) return { esito: "non-trovata" } as const;
    const { ultima } = societa;
    const personaId = "personaId" in chi ? chi.personaId : (nuova?.id ?? "");
    if ("personaId" in chi) {
      const { rows } = await tx.execute(sql`select 1 from persona where persona.id = ${personaId} and ${filtroDellePersone(comeChi(operatore), "accesso")}`);
      if (rows.length === 0) return { esito: "non-trovata" } as const;
    }
    const inCorso = ultima && ultima.al === null ? ultima : null;
    if (inCorso && inCorso.personaId === personaId) {
      // Lo stesso modulo inviato di nuovo: c'è già, e non cambia niente.
      if (inCorso.dal === dal.giorno) return { esito: "salvato" } as const;
      return { esito: "errori", errori: { chi: "gia-lei" } } as const;
    }
    // Il nuovo comincia dopo l'inizio di quello in corso (che si chiude il giorno prima) e dopo la fine di quello chiuso.
    if (ultima && (inCorso ? dal.giorno <= ultima.dal : ultima.al !== null && dal.giorno <= ultima.al)) {
      return { esito: "errori", errori: { dal: "non-dopo-il-precedente" }, precedente: { nome: ultima.nome, dal: ultima.dal } } as const;
    }
    // Chi esce ha firmato per la società dopo il giorno prima del cambio: niente da salvare, e prima che nasca la persona
    // nuova (revisione OCR della 3a).
    const firma = inCorso ? await firmaDopo(tx, inCorso.id, giornoPrima(dal.giorno)) : null;
    if (firma) return { esito: "errori", errori: { dal: "prima-di-una-firma" }, firma } as const;
    if (nuova) {
      const creata = await personaNuova(tx, operatore, nuova, oggi);
      if (creata.esito !== "pronta") return creata;
    }
    if (inCorso) await chiudi(tx, operatore, societaId, inCorso.id, giornoPrima(dal.giorno));
    const { rows } = await tx.execute<{ id: string }>(sql`
      insert into rappresentante (societa_id, persona_id, agenzia_id, dal, documento, documento_nota, documento_del)
      values (${societaId}, ${personaId}, ${operatore.agenziaId}, ${dal.giorno}, ${documento},
        ${documento === "altro" ? nota : null}, ${del.giorno})
      returning id`);
    await tx.execute(sql`
      insert into fatto (voce, tipo, fonte, da_lavoro_id, societa_id, rappresentante_id)
      values (${VOCE_DELLA_SOCIETA}, 'rappresentante-dal', 'banco', ${operatore.accountDiLavoroId}, ${societaId}, ${rows[0]?.id ?? null})`);
    return { esito: "salvato" } as const;
  });
}

// La firma più recente fatta con questa rappresentanza dopo il giorno in cui si vorrebbe chiuderla, dell'incarico o
// dell'adesione (sessione 3b). La società è già bloccata (laSocieta): una firma nello stesso istante o è già qui, o
// aspetta il cambio e poi trova il rappresentante nuovo.
async function firmaDopo(tx: Esecutore, rappresentanteId: string, al: string): Promise<FirmaPerLaSocieta | null> {
  const { rows } = await tx.execute<FirmaPerLaSocieta>(sql`
    select p.nome || ' ' || p.cognome as nome, x.giorno::text as giorno, x.cosa
    from (
      select f.firmata_da_persona_id as chi, f.giorno, 'incarico' as cosa from firma_dell_incarico f
      where f.rappresentante_id = ${rappresentanteId} and f.giorno > ${al}::date
      union all
      select a.firmata_da_persona_id, a.giorno, 'adesione' from adesione a
      where a.rappresentante_id = ${rappresentanteId} and a.giorno > ${al}::date
    ) x join persona p on p.id = x.chi
    order by x.giorno desc, x.cosa desc limit 1`);
  return rows[0] ?? null;
}

async function chiudi(tx: Esecutore, operatore: Operatore, societaId: string, id: string, al: string) {
  await tx.execute(sql`update rappresentante set al = ${al} where id = ${id} and al is null`);
  await tx.execute(sql`
    insert into fatto (voce, tipo, fonte, da_lavoro_id, societa_id, rappresentante_id)
    values (${VOCE_DELLA_SOCIETA}, 'rappresentante-fino-al', 'banco', ${operatore.accountDiLavoroId}, ${societaId}, ${id})`);
}

// «Non la rappresenta più», per quando il nuovo non si sa ancora: dal giorno scritto (mai dopo oggi) non la
// rappresenta più, cioè la rappresentanza si chiude il giorno prima. Senza documento: si chiude, non si apre niente.
export async function nonLaRappresentaPiu(
  db: Database,
  operatore: Operatore,
  societaId: string,
  modulo: { dal: string },
  oggi = oggiARoma(),
): Promise<EsitoDellaChiusura> {
  if (!UUID.test(societaId)) return { esito: "non-trovata" };
  const dal = dataFinoAOggi(modulo.dal, oggi);
  return db.transaction(async (tx) => {
    const societa = await laSocieta(tx, operatore, societaId);
    if (!societa) return { esito: "non-trovata" } as const;
    const inCorso = societa.ultima?.al === null ? societa.ultima : null;
    if (!inCorso) return { esito: "nessuno" } as const;
    if ("errore" in dal) return { esito: "errori", errori: { dal: dal.errore } } as const;
    if (dal.giorno <= inCorso.dal)
      return { esito: "errori", errori: { dal: "non-dopo-il-precedente" }, precedente: { nome: inCorso.nome, dal: inCorso.dal } } as const;
    const firma = await firmaDopo(tx, inCorso.id, giornoPrima(dal.giorno));
    if (firma) return { esito: "errori", errori: { dal: "prima-di-una-firma" }, firma } as const;
    await chiudi(tx, operatore, societaId, inCorso.id, giornoPrima(dal.giorno));
    return { esito: "salvato" } as const;
  });
}

// --- Il primo passo del foglio: chi sarà il rappresentante. Una persona trovata con la ricerca («Scegli»), con la sua
// riga «chi è e dove»; o una persona nuova con nome e cognome, con «È la stessa persona?» se ce n'è già una con lo stesso
// nome. La persona nuova non nasce qui: nasce quando il cambio si salva (cambiaRappresentante).
export type Scelto =
  | { tipo: "persona"; personaId: string; nome: string; riga: string }
  | { tipo: "nuova"; id: string; nome: string; cognome: string; altra: boolean };

export async function personaScelta(db: Database, operatore: Operatore, personaId: string, oggi = oggiARoma()): Promise<Scelto | null> {
  if (!UUID.test(personaId)) return null;
  const [p] = (
    await db.execute<{ id: string; nome: string; cognome: string; rapporti: RapportoConLaCasa[]; rappresentanze: Rappresentanza[] }>(sql`
      select persona.id, persona.nome, persona.cognome, ${rapportiInJson} as rapporti, ${rappresentanzeInJson} as rappresentanze
      from persona where persona.id = ${personaId} and ${filtroDellePersone(comeChi(operatore), "accesso")}`)
  ).rows;
  return p ? { tipo: "persona", personaId: p.id, nome: `${p.nome} ${p.cognome}`, riga: chiEDove(p.rapporti, oggi, p.rappresentanze) } : null;
}

export async function personaNuovaScelta(
  db: Database,
  operatore: Operatore,
  scritta: { id: string; nome: string; cognome: string; altra: boolean },
  oggi = oggiARoma(),
): Promise<
  | { esito: "scelta"; scelto: Scelto }
  | { esito: "errori"; errori: Pick<ErroriDelRappresentante, "nome" | "cognome"> }
  | Extract<EsitoPersonaNuova, { esito: "stessa-persona" }>
  | { esito: "non-trovata" }
> {
  const nome = nomePulito(scritta.nome);
  const cognome = nomePulito(scritta.cognome);
  const errori: Pick<ErroriDelRappresentante, "nome" | "cognome"> = {};
  if (!nome) errori.nome = "manca";
  if (!cognome) errori.cognome = "manca";
  if (!nome || !cognome) return { esito: "errori", errori };
  if (!UUID.test(scritta.id)) return { esito: "non-trovata" };
  if (!scritta.altra) {
    const uguali = await omonimiDi(db, operatore, nome, cognome, oggi);
    if (uguali) return uguali;
  }
  return { esito: "scelta", scelto: { tipo: "nuova", id: scritta.id, nome, cognome, altra: scritta.altra } };
}
