import type { Database } from "../db.server.ts";
import type { Esecutore } from "./case.server.ts";

// Il denaro si registra una volta sola (pezzo 5, sessione 5b; scelta B del ticket
// .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md; ARCHITECTURE.md, «Esiti della sessione 5b»). Le tre
// difese, da riusare per la consegna, «Ricevuto» e il bonifico:
// 1. il numero del modulo nasce quando la pagina si apre, sta nel suo indirizzo ed è la chiave primaria di ciò che si
//    registra: lo stesso modulo inviato di nuovo non registra niente e risponde «registrato», come la prima volta;
// 2. ciò che si paga si blocca prima di guardare: chi arriva secondo aspetta, poi «registra» rilegge quanto manca davvero;
// 3. il database rifiuta comunque il doppio (per l'incasso e l'arrivo parte_dell_incasso_valida, migrazioni 0024 e 0033): ogni tabella che usa
//    questo modulo ha il suo trigger.
// La parte della pagina, per quando cade la rete, è in una-volta-sola.tsx.
type Transazione = Parameters<Parameters<Database["transaction"]>[0]>[0];
const NON_TROVATA = { esito: "non-trovata" } as const;
const REGISTRATO = { esito: "registrato" } as const;
// Vero solo per la chiamata che ha registrato davvero: lo stesso modulo arrivato di nuovo riceve la stessa risposta, ma è
// proprio REGISTRATO. Serve a ciò che si fa una volta sola dopo la conferma, come i messaggi (sessione 6d).
export const registratoAdesso = (esito: { esito: string }) => esito.esito === REGISTRATO.esito && esito !== REGISTRATO;
const CHIAVE_DOPPIA = "23505";
const codiceDi = (e: unknown) => {
  const errore = e as { code?: string; cause?: { code?: string } } | null;
  return errore?.cause?.code ?? errore?.code;
};

// I moduli che questo server sta registrando adesso, anche quelli in fila. Finché uno è qui non si può dire «non è
// registrato»: la pagina che controlla aspetta (sessione 5f). L'app web è un processo solo (ARCHITECTURE.md, «Framework»).
const inCorso = new Map<string, number>();
export const siStaRegistrando = (modulo: string) => inCorso.has(modulo);
export async function mentreSiRegistra<T>(modulo: string, registra: () => Promise<T>): Promise<T> {
  inCorso.set(modulo, (inCorso.get(modulo) ?? 0) + 1);
  try {
    return await registra();
  } finally {
    const altri = (inCorso.get(modulo) ?? 1) - 1;
    if (altri > 0) inCorso.set(modulo, altri);
    else inCorso.delete(modulo);
  }
}

export async function unaVoltaSola<Esito>(
  db: Database,
  passi: {
    // Blocca ciò che si paga, fino alla fine. Falso se non c'è o non è di chi chiede.
    blocca: (tx: Transazione) => Promise<boolean>;
    // Se questo modulo, per questa stessa cosa, è già arrivato.
    giaArrivato: (db: Esecutore) => Promise<boolean>;
    // Rilegge, e registra o dice perché no. Un rifiuto si decide prima di scrivere.
    registra: (tx: Transazione) => Promise<Esito>;
    // Due moduli insieme per la stessa cosa scritta fuori da Connetto (il foglio di carta, sessione 5e): il database ne
    // accetta uno, e qui l'altro legge chi è arrivato prima.
    arrivatoPrima?: (db: Esecutore) => Promise<Esito | null>;
  },
): Promise<Esito | typeof REGISTRATO | typeof NON_TROVATA> {
  try {
    return await db.transaction(async (tx) => {
      if (!(await passi.blocca(tx))) return NON_TROVATA;
      if (await passi.giaArrivato(tx)) return REGISTRATO;
      return passi.registra(tx);
    });
  } catch (errore) {
    // Lo stesso numero usato per un'altra cosa: il database lo rifiuta, e qui non si trova.
    if (codiceDi(errore) !== CHIAVE_DOPPIA) throw errore;
    if (await passi.giaArrivato(db)) return REGISTRATO;
    return (await passi.arrivatoPrima?.(db)) ?? NON_TROVATA;
  }
}
