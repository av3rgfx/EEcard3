import { data } from "react-router";
import { type ClienteDentro, nonTrovata } from "../guardiano/guardiano.server.ts";
import type { LeCaseDelCliente } from "../guardiano/case-del-cliente.server.ts";
import { cambiaLaPreferenza } from "../lavoro/preferenza.server.ts";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import { daConfermare } from "./casa.ts";
import { confermaIlRicevuto } from "./ricevuto.server.ts";

// Ciò che chi riceve i soldi fa dalla sua casa (pezzo 6, sessione 6e): «Ricevuto» e «Cambia». Vale per le due pagine che
// mostrano la casa, routes/casa.tsx e routes/casa-da-vicino.tsx. Chi può lo decidono le due funzioni, dal database: a tutti gli
// altri si risponde come se la consegna, o la casa, non ci fosse.
export async function azioneDellaCasa(request: Request, { chi, accesso }: Pick<ClienteDentro, "chi" | "accesso">) {
  const modulo = await request.formData();
  const campo = (nome: string) => {
    const valore = modulo.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  switch (campo("intento")) {
    case "ricevuto": {
      // Con il numero della consegna: senza JavaScript la risposta arriva a tutta la pagina, che ne può mostrare più di una.
      const consegna = campo("consegna");
      const esito = await confermaIlRicevuto(accesso.db, chi.personaId, consegna);
      if (esito.esito === "non-trovata") return nonTrovata();
      if (esito.esito === "registrato") return data({ esito: esito.esito, consegna });
      // Il PDF che dice «confermata» non si è preparato: nel registro il tipo dell'errore, mai i dati della ricevuta.
      console.error(rigaDellErrore(esito.errore, request));
      // Con quei dati la ricevuta si era già stampata: di nuovo c'è solo il nome di chi conferma. Riprovare non serve.
      if (esito.nonSiStampa) return data({ esito: "nome-da-riscrivere" as const, consegna }, { status: 422 });
      return data({ esito: esito.esito, consegna }, { status: 503 });
    }
    case "preferenza": {
      const dopo = campo("preferenza");
      if (dopo !== "agenzia" && dopo !== "bonifico") throw new Response(null, { status: 400 });
      const { esito } = await cambiaLaPreferenza(accesso.db, campo("casa"), dopo, { personaId: chi.personaId });
      return esito === "non-trovata" ? nonTrovata() : data({ esito });
    }
    default:
      throw new Response(null, { status: 400 });
  }
}

// La pagina chiede com'è andata mentre un suo «Ricevuto» è ancora in corso: «richiedi fra poco» (useControllo).
export function richiediFraPoco(request: Request, case_: LeCaseDelCliente["case"], oggi: string) {
  if (request.method === "HEAD" && case_.some((c) => daConfermare(c, oggi).some(siStaRegistrando))) throw new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
}
