import { sql } from "drizzle-orm";
import type { Database } from "../db.server.ts";
import { oggiARoma } from "../guardiano/guardiano.server.ts";
import { UUID } from "../lavoro/case.server.ts";
import { conLaSuaRicevuta, deiClienti, preparaIFile, ricevutaDellaConsegna, type SenzaRicevuta } from "../lavoro/ricevuta.server.ts";
import type { DatiDellaConsegna } from "../lavoro/ricevuta-della-consegna.ts";
import { unaVoltaSola } from "../lavoro/una-volta-sola.server.ts";

// «Ricevuto» (pezzo 6, sessione 6e; PRODUCT.md §10.3; scelta A del ticket
// .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md; ARCHITECTURE.md, «Esiti della sessione 6e»): un bonifico lo
// conferma chi l'ha ricevuto, una volta sola. Il numero naturale è quello della consegna. Nella stessa transazione nasce il PDF
// che dice «confermata», con i dati salvati quando la consegna è stata registrata: se non si fa, il «Ricevuto» non parte.
export type EsitoDelRicevuto = { esito: "registrato" } | { esito: "non-trovata" } | SenzaRicevuta;

// Di una consegna «u»: è un bonifico ed è andato a lei, o alla società che rappresenta oggi, che possiede ancora la casa. Lo
// controlla anche il database (conferma_valida, migrazione 0030). A tutti gli altri si risponde come se non ci fosse.
const VALIDO = (r: "r" | "p", oggi: string) => sql`${sql.raw(r)}.dal <= ${oggi}::date and (${sql.raw(r)}.al is null or ${sql.raw(r)}.al >= ${oggi}::date)`;
const leiLHaRicevuto = (personaId: string, oggi: string) => sql`u.mezzo = 'bonifico'
  and (u.persona_id = ${personaId} or exists (select from rappresentante r where r.societa_id = u.societa_id and r.persona_id = ${personaId} and ${VALIDO("r", oggi)}))
  and exists (select from proprieta p where p.casa_id = u.casa_id and (p.persona_id = u.persona_id or p.societa_id = u.societa_id) and ${VALIDO("p", oggi)})`;

export async function confermaIlRicevuto(db: Database, personaId: string, consegnaId: string, adesso = new Date()): Promise<EsitoDelRicevuto> {
  if (!UUID.test(consegnaId) || !UUID.test(personaId)) return { esito: "non-trovata" };
  const oggi = oggiARoma(adesso);
  const suo = leiLHaRicevuto(personaId, oggi);
  // Prima di mettersi in fila: chi non c'entra ha subito la sua risposta e non prende il posto di nessuno. Con la casa bloccata
  // si controlla di nuovo.
  if ((await db.execute(sql`select 1 from consegna u where u.id = ${consegnaId} and ${suo}`)).rows.length === 0) return { esito: "non-trovata" };
  const confermata = () =>
    unaVoltaSola<EsitoDelRicevuto>(db, {
      // La casa e poi la società, come chi registra la consegna: i proprietari e chi rappresenta la società non cambiano a metà.
      // Chi ha aspettato rilegge se può ancora.
      async blocca(tx) {
        const laCasa = await tx.execute(sql`select 1 from casa c join consegna u on u.casa_id = c.id where u.id = ${consegnaId} and ${suo} for no key update of c`);
        if (laCasa.rows.length === 0) return false;
        await tx.execute(sql`select 1 from societa where id = (select societa_id from consegna where id = ${consegnaId}) for no key update`);
        return true;
      },
      giaArrivato: async (esecutore) =>
        (await esecutore.execute(sql`select 1 from conferma_della_consegna k join consegna u on u.id = k.consegna_id where u.id = ${consegnaId} and ${suo}`)).rows.length > 0,
      async registra(tx) {
        const [u] = (
          await tx.execute<{ ricevuta: string; numero: number; anno: number; dati: DatiDellaConsegna; registrataIl: string; rappresentante: string | null; da: string }>(sql`
            select w.id as ricevuta, w.numero, w.anno, w.dati, to_json(u.registrata_il) as "registrataIl", n.nome || ' ' || n.cognome as da,
              (select r.id from rappresentante r where r.societa_id = u.societa_id and r.persona_id = n.id and ${VALIDO("r", oggi)}) as rappresentante
            from consegna u join ricevuta w on w.consegna_id = u.id join persona n on n.id = ${personaId} where u.id = ${consegnaId} and ${suo}`)
        ).rows;
        if (!u) return { esito: "non-trovata" };
        const il = sql`${adesso.toISOString()}::timestamptz`;
        await tx.execute(sql`insert into conferma_della_consegna (consegna_id, persona_id, rappresentante_id, confermata_il) values (${consegnaId}, ${personaId}, ${u.rappresentante}, ${il})`);
        const numero = { numero: u.numero, anno: u.anno };
        const file = await preparaIFile(ricevutaDellaConsegna({ ...u.dati, numero, registrataIl: u.registrataIl, conferma: { da: u.da, giorno: oggi } }), adesso);
        await tx.execute(sql`
          with salvati as (insert into file_della_ricevuta (ricevuta_id, tipo, contenuto) values ${sql.join(file.map((f) => sql`(${u.ricevuta}, ${f.tipo}, ${f.contenuto})`), sql`, `)})
          insert into fatto (voce, tipo, fonte, persona_id, casa_id, consegna_id, il)
          select 'consegna', 'consegna-ricevuta', 'piattaforma', ${personaId}, casa_id, id, ${il} from consegna where id = ${consegnaId}`);
        return { esito: "registrato" };
      },
    });
  return conLaSuaRicevuta(consegnaId, confermata, deiClienti);
}
