// Email e SMS di Connetto. Durante la costruzione nessun messaggio vero (ARCHITECTURE.md, «Servizi esterni durante
// la costruzione»): con CONNETTO_MESSAGGI=finti arrivano al finto servizio qui sotto, che li tiene in memoria e li
// mostra nella pagina della prova dei codici (solo nella costruzione di prova). Senza, Connetto non sa ancora
// mandarli: SES e Skebby arrivano prima del pilota, e fino ad allora un invio è un errore, mai un messaggio perso.
export type Messaggio = {
  canale: "email" | "sms";
  a: string;
  tipo:
    | "codice"
    | "avviso-accesso"
    | "accesso-fermo"
    | "tetto-sms"
    | "invito-usato"
    | "passkey-aggiunta"
    | "passkey-tolta"
    | "accesso-fermato"
    | "codice-cambio"
    | "codice-account"
    | "recapito-cambiato"
    | "adesione-attiva"
    | "canone-pagato"
    | "canone-consegnato"
    | "contabile-da-confermare";
  oggetto?: string;
  testo: string;
};

export type MessaggioArrivato = Messaggio & { arrivatoIl: Date };

const QUANTI = 200;

// Su globalThis, così resta lo stesso anche quando il server di sviluppo ricarica i moduli.
const casella = ((globalThis as { __connettoMessaggiFinti?: MessaggioArrivato[] }).__connettoMessaggiFinti ??= []);

export async function invia(messaggio: Messaggio): Promise<void> {
  if (process.env.CONNETTO_MESSAGGI !== "finti") {
    throw new Error("Nessun servizio dei messaggi: nella prova serve CONNETTO_MESSAGGI=finti");
  }
  casella.push({ ...messaggio, arrivatoIl: new Date() });
  if (casella.length > QUANTI) casella.splice(0, casella.length - QUANTI);
  return Promise.resolve();
}

export function messaggiFinti(): readonly MessaggioArrivato[] {
  return casella;
}

export function svuotaMessaggiFinti() {
  casella.length = 0;
}
