import { sql, type SQL } from "drizzle-orm";
import { emailVera } from "../accesso/banco.server.ts";
import { invia, type Messaggio } from "../messaggi.server.ts";
import type { Avviso } from "./avvisi-del-canone.ts";

// Come partono «canone pagato» e «canone consegnato» (pezzo 6, sessione 6d; PRODUCT.md §10.5; ARCHITECTURE.md, «Esiti della
// sessione 6d»): dopo la conferma della transazione, una volta sola (registratoAdesso, una-volta-sola.server.ts). Un messaggio
// che non parte non annulla niente: l'incasso o la consegna sono già registrati.

// Il recapito di una persona: l'email verificata o, senza, il cellulare verificato. Null se non ha l'account, o se ƎE le ha
// fermato l'accesso: verso un telefono rubato non parte l'indirizzo di una casa (come «Adesione attiva», adesione.server.ts).
export type Recapito = { personaId: string; email: string | null; cellulare: string | null };
export const recapitoInJson = (persona: SQL) => sql`(
  select json_build_object('personaId', t.persona_id, 'email', case when t.email_verificata then t.email end, 'cellulare', case when t.cellulare_verificato then t.cellulare end)
  from account t where t.persona_id = ${persona} and t.tipo = 'cliente' and t.fermato_il is null)`;

// Chi rappresenta oggi una società. Un nome suo per la tabella: con «r», che nelle altre richieste è anche la proprietà, «r.societa_id» di chi
// chiama diventava quella di qui, e la risposta era chi rappresenta una società qualunque (sessione 7h).
export const chiRappresenta = (societa: SQL, oggi: string) => sql`(
  select di_oggi.persona_id from rappresentante di_oggi where di_oggi.societa_id = ${societa} and di_oggi.dal <= ${oggi}::date and (di_oggi.al is null or di_oggi.al >= ${oggi}::date) limit 1)`;

// Gli SMS non passano dal tetto dei 20 al giorno, che è dell'accesso (ARCHITECTURE.md, «Accesso»): i messaggi essenziali non si
// fermano. Nel registro va solo il tipo dell'errore, mai a chi.
export async function avvisaChiPuo(tipo: Extract<Messaggio["tipo"], "canone-pagato" | "canone-consegnato" | "contabile-da-confermare">, chi: () => Promise<{ a: Recapito | null; avviso: Avviso }[]>) {
  const senzaFermare = async (fai: () => Promise<unknown>) => {
    try {
      await fai();
    } catch (errore) {
      console.error(`Avviso ${tipo} non partito: ${errore instanceof Error ? errore.name : "errore"}`);
    }
  };
  await senzaFermare(async () => {
    for (const { a, avviso } of await chi()) {
      const email = a?.email ? emailVera(a.email) : null;
      if (email) await senzaFermare(() => invia({ canale: "email", a: email, tipo, oggetto: avviso.oggetto, testo: avviso.email }));
      else if (a?.cellulare) await senzaFermare(() => invia({ canale: "sms", a: a.cellulare ?? "", tipo, testo: avviso.sms }));
    }
  });
}
