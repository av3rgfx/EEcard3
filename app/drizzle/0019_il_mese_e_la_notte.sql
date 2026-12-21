CREATE TABLE "canone_del_mese" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"locazione_id" uuid NOT NULL,
	"mese" date NOT NULL,
	"scadenza" date NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "canone_del_mese_primo_giorno" CHECK (extract(day from "canone_del_mese"."mese") = 1),
	CONSTRAINT "canone_del_mese_scadenza_nel_mese" CHECK ("canone_del_mese"."scadenza" >= "canone_del_mese"."mese" and "canone_del_mese"."scadenza" < "canone_del_mese"."mese" + interval '1 month')
);
--> statement-breakpoint
CREATE TABLE "esito_del_compito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"giro_id" uuid NOT NULL,
	"compito" text NOT NULL,
	"esito" text NOT NULL,
	"quante" integer DEFAULT 0 NOT NULL,
	"lasciate" integer DEFAULT 0 NOT NULL,
	"il" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "esito_del_compito_esito" CHECK ("esito_del_compito"."esito" in ('fatto', 'niente-da-fare', 'errore'))
);
--> statement-breakpoint
CREATE TABLE "giro_della_notte" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"giorno" date NOT NULL,
	"iniziato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"finito_il" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "numero_del_mese" (
	"mese" date PRIMARY KEY NOT NULL,
	"hanno_visto" integer NOT NULL,
	"proprietari" integer NOT NULL,
	"contato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "numero_del_mese_primo_giorno" CHECK (extract(day from "numero_del_mese"."mese") = 1),
	CONSTRAINT "numero_del_mese_conteggi" CHECK ("numero_del_mese"."hanno_visto" between 0 and "numero_del_mese"."proprietari")
);
--> statement-breakpoint
CREATE TABLE "riga_del_canone" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canone_del_mese_id" uuid NOT NULL,
	"voce" text NOT NULL,
	"importo" integer NOT NULL,
	CONSTRAINT "riga_del_canone_voce" CHECK ("riga_del_canone"."voce" in ('canone', 'oneri')),
	CONSTRAINT "riga_del_canone_importo" CHECK ("riga_del_canone"."importo" > 0)
);
--> statement-breakpoint
CREATE TABLE "stato_visto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"persona_id" uuid,
	"societa_id" uuid,
	"casa_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"mese" date NOT NULL,
	"giorno" date NOT NULL,
	CONSTRAINT "stato_visto_da_una_persona_o_da_una_societa" CHECK (("stato_visto"."persona_id" is null) <> ("stato_visto"."societa_id" is null)),
	CONSTRAINT "stato_visto_giorno_del_mese" CHECK (extract(day from "stato_visto"."mese") = 1 and "stato_visto"."giorno" >= "stato_visto"."mese" and "stato_visto"."giorno" < "stato_visto"."mese" + interval '1 month')
);
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "giorno_di_scadenza" integer;--> statement-breakpoint
ALTER TABLE "canone_del_mese" ADD CONSTRAINT "canone_del_mese_locazione_id_locazione_id_fk" FOREIGN KEY ("locazione_id") REFERENCES "public"."locazione"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "esito_del_compito" ADD CONSTRAINT "esito_del_compito_giro_id_giro_della_notte_id_fk" FOREIGN KEY ("giro_id") REFERENCES "public"."giro_della_notte"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riga_del_canone" ADD CONSTRAINT "riga_del_canone_canone_del_mese_id_canone_del_mese_id_fk" FOREIGN KEY ("canone_del_mese_id") REFERENCES "public"."canone_del_mese"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stato_visto" ADD CONSTRAINT "stato_visto_casa_della_stessa_agenzia" FOREIGN KEY ("casa_id","agenzia_id") REFERENCES "public"."casa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stato_visto" ADD CONSTRAINT "stato_visto_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stato_visto" ADD CONSTRAINT "stato_visto_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "canone_del_mese_uno_per_locazione_e_mese" ON "canone_del_mese" USING btree ("locazione_id","mese");--> statement-breakpoint
CREATE INDEX "canone_del_mese_mese_indice" ON "canone_del_mese" USING btree ("mese");--> statement-breakpoint
CREATE UNIQUE INDEX "esito_del_compito_uno_per_giro" ON "esito_del_compito" USING btree ("giro_id","compito");--> statement-breakpoint
CREATE INDEX "giro_della_notte_finito_il_indice" ON "giro_della_notte" USING btree ("finito_il");--> statement-breakpoint
CREATE UNIQUE INDEX "riga_del_canone_una_per_voce" ON "riga_del_canone" USING btree ("canone_del_mese_id","voce");--> statement-breakpoint
CREATE UNIQUE INDEX "stato_visto_una_volta_dalla_persona" ON "stato_visto" USING btree ("mese","casa_id","persona_id") WHERE "stato_visto"."persona_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "stato_visto_una_volta_dalla_societa" ON "stato_visto" USING btree ("mese","casa_id","societa_id") WHERE "stato_visto"."societa_id" is not null;--> statement-breakpoint
CREATE INDEX "stato_visto_casa_id_indice" ON "stato_visto" USING btree ("casa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "stato_visto_persona_id_indice" ON "stato_visto" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "stato_visto_societa_id_indice" ON "stato_visto" USING btree ("societa_id","agenzia_id");--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_giorno_di_scadenza" CHECK ("locazione"."giorno_di_scadenza" between 1 and 31);--> statement-breakpoint
-- Da qui in poi scritto a mano (ARCHITECTURE.md, «Esiti della sessione 4a»).
-- Il canone del mese, le sue righe e il numero delle misure non cambiano e non si cancellano (PRODUCT.md §7): un canone
-- cambiato avrà la sua versione (pezzo 11); il numero del mese non si potrebbe rifare, le righe non ci sono più.
CREATE TRIGGER canone_del_mese_conservata BEFORE UPDATE OR DELETE ON canone_del_mese
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER riga_del_canone_conservata BEFORE UPDATE OR DELETE ON riga_del_canone
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER numero_del_mese_conservata BEFORE UPDATE OR DELETE ON numero_del_mese
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- I dati della locazione senza i quali il canone del mese non si apre, e quindi la casa non si attiva (decisioni
-- dell'utente del 21/12/2026: il giorno entro cui si paga, poi anche decorrenza, canone e oneri). La leggono da
-- qui l'attivazione e il lavoro notturno (src/notte/canoni.server.ts), così una casa che si attiva ha il mese della
-- locazione in corso quel giorno; la scheda della casa rifà lo stesso controllo in «mancanti» (src/lavoro/case.server.ts):
-- se la regola cambia, si cambiano insieme. I nomi sono quelli dei campi del foglio della locazione
-- (src/lavoro/incarico.ts, DATI_DEL_CANONE). Oneri a zero sono un dato: non ce ne sono.
CREATE FUNCTION mancano_per_il_mese(l locazione) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT array_remove(ARRAY[
    CASE WHEN l.dal IS NULL THEN 'decorrenza' END,
    CASE WHEN l.canone IS NULL THEN 'canone' END,
    CASE WHEN l.oneri IS NULL THEN 'oneri' END,
    CASE WHEN l.giorno_di_scadenza IS NULL THEN 'giornoDiScadenza' END], NULL)
$$;
--> statement-breakpoint
-- Gli stessi dati per una casa, dalla locazione in corso quel giorno: quella che non è finita, prima quella senza
-- decorrenza, poi la più vecchia (la stessa della scheda della casa, src/lavoro/case.server.ts). Senza una locazione in
-- corso mancano tutti. La leggono l'attivazione, la coda e «Da chiudere».
CREATE FUNCTION mancano_per_il_mese_della_casa(la_casa uuid, giorno date) RETURNS text[] LANGUAGE sql STABLE AS $$
  SELECT coalesce(
    (SELECT mancano_per_il_mese(l) FROM locazione l
     WHERE l.casa_id = la_casa AND (l.al IS NULL OR l.al >= giorno)
     ORDER BY l.dal NULLS FIRST LIMIT 1),
    mancano_per_il_mese(NULL::locazione))
$$;
--> statement-breakpoint
-- La casa è pronta come nella 0017 (incarico in vigore firmato da tutti i proprietari, adesione di almeno uno) e, dalla
-- sessione 4a, con i dati del canone qui sopra. Le case già attive non cambiano; le locazioni già inserite senza un dato
-- restano «da inserire»: nessun dato inventato.
CREATE OR REPLACE FUNCTION casa_pronta(la_casa uuid, giorno date) RETURNS boolean LANGUAGE sql STABLE AS $$
  WITH ultima AS (
    SELECT i FROM incarico i WHERE i.casa_id = la_casa ORDER BY i.versione DESC LIMIT 1
  ), proprietari AS (
    SELECT p.persona_id, p.societa_id FROM proprieta p WHERE p.casa_id = la_casa AND (p.al IS NULL OR p.al >= giorno)
  )
  SELECT EXISTS (SELECT 1 FROM ultima u WHERE incarico_completo(u.i))
    AND EXISTS (SELECT 1 FROM proprietari)
    AND NOT EXISTS (
      SELECT 1 FROM proprietari p WHERE NOT EXISTS (
        SELECT 1 FROM firma_dell_incarico f JOIN ultima u ON f.incarico_id = (u.i).id
        WHERE f.per_persona_id = p.persona_id OR f.per_societa_id = p.societa_id))
    AND EXISTS (
      SELECT 1 FROM proprietari p JOIN adesione a ON a.ruolo = 'proprietario'
        AND (a.persona_id = p.persona_id OR a.societa_id = p.societa_id))
    AND mancano_per_il_mese_della_casa(la_casa, giorno) = '{}'
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION casa_attivata_con_firme_e_adesione() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.attiva_dal IS NULL AND NEW.attiva_dal IS NOT NULL AND NOT casa_pronta(NEW.id, NEW.attiva_dal) THEN
    RAISE EXCEPTION 'Una casa si attiva con l''incarico firmato da tutti i proprietari, l''adesione di almeno uno e i dati del canone (decorrenza, canone, oneri, giorno entro cui si paga)'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'casa_attivata_con_firme_e_adesione';
  END IF;
  RETURN NEW;
END;
$$;
