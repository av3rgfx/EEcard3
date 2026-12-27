import { data } from "react-router";
import { type ClienteDentro, nonTrovata, oggiARoma } from "../guardiano/guardiano.server.ts";
import type { LeCaseDelCliente } from "../guardiano/case-del-cliente.server.ts";
import { registraLArrivo } from "../lavoro/arrivo.server.ts";
import { rispondiGiaConfermato } from "../lavoro/contabile-di-chi-abita.server.ts";
import { cambiaLaPreferenza } from "../lavoro/preferenza.server.ts";
import { siStaRegistrando } from "../lavoro/una-volta-sola.server.ts";
import { rigaDellErrore } from "../registro.server.ts";
import { percheNo } from "./arrivo.ts";
import { daConfermare } from "./casa.ts";
import { confermaIlRicevuto } from "./ricevuto.server.ts";

// Ciò che chi riceve i soldi fa dalla sua casa (pezzo 6, sessione 6e): «Ricevuto» e «Cambia»; dalla 7e anche il «Ricevuto» senza una
// consegna, dove il canone va sul suo conto. Vale per le due pagine che
// mostrano la casa, routes/casa.tsx e routes/casa-da-vicino.tsx. Chi può lo decidono le due funzioni, dal database: a tutti gli
// altri si risponde come se la consegna, o la casa, non ci fosse.
export async function azioneDellaCasa(request: Request, { chi, accesso }: Pick<ClienteDentro, "chi" | "accesso">) {
  const campi = await request.formData();
  const campo = (nome: string) => {
    const valore = campi.get(nome);
    return typeof valore === "string" ? valore : "";
  };
  const elenco = (nome: string) => campo(nome).split(",").filter(Boolean);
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
    // «Ricevuto» e «È arrivato di meno» dove il canone va sul suo conto (pezzo 7, sessione 7e). «per»: la società, se è sua. Se si può, e
    // se è ancora ciò che ha letto, lo decide registraLArrivo; qui il perché diventa parole, e le cifre la pagina le rilegge.
    case "arrivato": {
      const [affitto, mesi, modulo] = [campo("affitto"), elenco("mese"), campo("modulo")];
      const importo = campi.has("importo") ? campo("importo") : undefined;
      const adesso = new Date();
      const esito = await registraLArrivo(
        accesso.db,
        { personaId: chi.personaId },
        { locazioneId: affitto, aChiId: campo("per") || chi.personaId, modulo },
        { mesi, ...(importo !== undefined && { importo }), visti: elenco("visti"), incarico: campo("incarico"), contabili: elenco("contabili") },
        adesso,
      );
      if (esito.esito === "non-trovata") return nonTrovata();
      if (esito.esito === "registrato") return data({ esito: esito.esito, affitto, modulo });
      const oggi = oggiARoma(adesso);
      const perche = percheNo(esito, { mesi: mesi.map((m) => m.slice(0, 10)), oggi, io: `${chi.nome} ${chi.cognome}` });
      return data({ esito: esito.esito, affitto, modulo, perche, chiesti: esito.esito === "altri-soldi" ? esito.scritti.map((s) => s.id) : [] }, { status: 409 });
    }
    // «È quello che ho già confermato» (sessione 7h): chiude la contabile e non aggiunge soldi. Il suo numero fa da modulo.
    case "gia-confermato": {
      const [affitto, modulo] = [campo("affitto"), campo("contabile")];
      const { esito } = await rispondiGiaConfermato(accesso.db, chi.personaId, { contabileId: modulo, per: campo("per"), visti: elenco("visti") });
      if (esito === "non-trovata") return nonTrovata();
      if (esito === "registrato") return data({ esito, affitto, modulo });
      return data({ esito, affitto, modulo, perche: "Non si è chiuso niente: mentre la pagina era aperta è cambiata la contabile, o ciò che è già confermato. Guarda com'è adesso.", chiesti: [] }, { status: 409 });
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
  if (request.method === "HEAD" && case_.some((c) => [...daConfermare(c, oggi), ...c.aperti.map((a) => a.id), ...c.contabili.flatMap((b) => b.siApre?.id ?? [])].some(siStaRegistrando))) throw new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
}
