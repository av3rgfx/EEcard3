import { statoVisto } from "../db/schema.ts";
import type { Database } from "../db.server.ts";
import type { CasaDelCliente, LeCaseDelCliente } from "../guardiano/case-del-cliente.server.ts";

// La riga delle misure (scelta dell'agente K del pezzo 4; PRODUCT.md §13, ARCHITECTURE.md, «Misure del pilota»): chi
// possiede la casa, persona o società, ha visto lo stato del canone questo mese. Alla prima apertura del mese di una
// pagina che lo mostra, da parte sua o del suo rappresentante di oggi; mai per inquilini e operatori. Dopo la prima volta
// non si chiede niente al database: lo dice già la lettura delle case. Due aperture insieme danno una riga sola, per gli
// indici unici del database. Non cambia quello che la pagina mostra.
export async function segnaLoStatoVisto(db: Database, personaId: string, viste: LeCaseDelCliente, mostrate: readonly CasaDelCliente[], oggi: string) {
  const nuove = mostrate.flatMap((c) =>
    c.ruolo === "proprietario" && c.affitto?.mese && !c.visto
      ? [
          {
            casaId: c.casaId,
            agenziaId: viste.agenzia.id,
            mese: c.affitto.mese.mese,
            giorno: oggi,
            ...(c.perLa ? { societaId: c.perLa.id } : { personaId }),
          },
        ]
      : [],
  );
  if (nuove.length > 0) await db.insert(statoVisto).values(nuove).onConflictDoNothing();
}
