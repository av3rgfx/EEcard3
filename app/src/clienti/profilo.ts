import { eSegnaposto, mostraRecapito } from "../accesso/recapiti.ts";
import type { ProfiloDelCliente } from "../guardiano/guardiano.server.ts";
import { ilGiorno } from "../guardiano/parole.ts";
import type { Forma } from "./tessera.ts";

// Il profilo com'è detto nella pagina (DESIGN.md, «Accesso, tessera e situazioni comuni», «Profilo»; testi della sessione
// 4d). Niente database: che cosa vede chi è entrato lo decide il guardiano (funzione «clienteConIlProfilo»).

export type AdesioneInPagina = { codice: string; firma: string; vale: string; prezzo: string };
export type ProfiloInPagina = {
  adesioni: AdesioneInPagina[];
  recapiti: { email: string | null; cellulare: string | null };
  // Con l'articolo, come «firmataIl».
  informativa: string | null;
  forma: string;
};

const FORME = { femminile: "Al femminile", maschile: "Al maschile", nessuna: "Senza maschile né femminile" } as const;

// Per quali case vale: quelle che vede oggi con quell'adesione. Se oggi non ne vede nessuna (la casa non è ancora attiva,
// o l'affitto è finito) l'adesione c'è lo stesso, e non si conta niente.
function perQualiCase({ tessera, ruolo, case: quante }: ProfiloDelCliente["adesioni"][number]) {
  const [una, tante] = tessera.societa ? ["la sua casa", "le sue"] : ["la tua casa", "le tue"];
  const inAffitto = ruolo === "inquilino" ? " in affitto" : "";
  if (quante === 1) return `Vale per ${una}${inAffitto}`;
  return `Vale per ${tante} ${quante === 0 ? `case${inAffitto || " gestite da ƎE"}` : `${String(quante)} case${inAffitto}`} · una tessera sola`;
}

export function profiloInPagina(p: ProfiloDelCliente, forma: Forma): ProfiloInPagina {
  return {
    adesioni: p.adesioni.map((a) => ({
      codice: a.tessera.codice,
      firma: a.tessera.societa
        ? `Adesione di ${a.tessera.nome}, firmata ${a.firmataDaTe ? `da te ${a.tessera.firmataIl}` : `${a.tessera.firmataIl} da chi la rappresentava quel giorno`}.`
        : `La tua adesione, firmata ${a.tessera.firmataIl}.`,
      vale: perQualiCase(a),
      // Prezzo e periodo di chi possiede non sono decisi (PRODUCT.md §11); per chi è in affitto l'adesione è gratuita.
      prezzo: a.ruolo === "inquilino" ? "Prezzo: gratuita." : "Prezzo e periodo: da definire.",
    })),
    recapiti: {
      email: p.email === null || eSegnaposto(p.email) ? null : p.email,
      cellulare: p.cellulare && mostraRecapito({ tipo: "cellulare", cellulare: p.cellulare }),
    },
    informativa: p.informativa && ilGiorno(p.informativa),
    forma: FORME[forma ?? "nessuna"],
  };
}
