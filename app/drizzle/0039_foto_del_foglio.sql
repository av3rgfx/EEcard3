-- Le foto di un foglio (pezzo 7, sessione 7j; ARCHITECTURE.md, «Esiti della sessione 7j»): dove aspettano di diventare un PDF, e l'impronta
-- delle contabili che resta quella del file com'è arrivato (scelta J). Le contabili già salvate non cambiano: «DROP EXPRESSION» toglie il
-- calcolo e lascia ogni impronta com'è. Le parti generate vengono da src/db/schema.ts; le regole in fondo sono scritte a mano.
CREATE TABLE "pagina_fotografata" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"casa_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"persona_id" uuid,
	"da_lavoro_id" uuid,
	"inviata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"contenuto" "bytea" NOT NULL,
	"impronta" text NOT NULL,
	CONSTRAINT "pagina_fotografata_di_uno_solo" CHECK (("pagina_fotografata"."persona_id" is null) <> ("pagina_fotografata"."da_lavoro_id" is null)),
	CONSTRAINT "pagina_fotografata_peso" CHECK (octet_length("pagina_fotografata"."contenuto") between 1 and 20971520)
);
--> statement-breakpoint
ALTER TABLE "contabile_della_consegna" ALTER COLUMN "impronta" DROP EXPRESSION;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ALTER COLUMN "impronta" DROP EXPRESSION;--> statement-breakpoint
ALTER TABLE "pagina_fotografata" ADD CONSTRAINT "pagina_fotografata_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagina_fotografata" ADD CONSTRAINT "pagina_fotografata_casa_della_stessa_agenzia" FOREIGN KEY ("casa_id","agenzia_id") REFERENCES "public"."casa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagina_fotografata" ADD CONSTRAINT "pagina_fotografata_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pagina_fotografata_casa_id_indice" ON "pagina_fotografata" USING btree ("casa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "pagina_fotografata_persona_id_indice" ON "pagina_fotografata" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "pagina_fotografata_da_lavoro_id_indice" ON "pagina_fotografata" USING btree ("da_lavoro_id");
--> statement-breakpoint
-- Una foto riscritta è già compressa: PostgreSQL la tiene com'è.
ALTER TABLE pagina_fotografata ALTER COLUMN contenuto SET STORAGE EXTERNAL;
--> statement-breakpoint
-- Una foto non cambia: né la foto, né di chi è. Si può cancellare: la toglie il lavoro notturno.
CREATE TRIGGER pagina_fotografata_conservata BEFORE UPDATE ON pagina_fotografata
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- L'impronta di una contabile la scrive chi la salva. Se manca, è quella del file salvato: per un PDF, che non si riscrive, è la stessa. La
-- scrive così anche l'app di prima, che durante l'aggiornamento gira ancora con questo database.
CREATE FUNCTION impronta_del_file() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.impronta := encode(sha256(NEW.contenuto), 'hex');
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER impronta_del_file BEFORE INSERT ON contabile_della_consegna
  FOR EACH ROW WHEN (NEW.impronta IS NULL) EXECUTE FUNCTION impronta_del_file();
--> statement-breakpoint
CREATE TRIGGER impronta_del_file BEFORE INSERT ON contabile_di_chi_abita
  FOR EACH ROW WHEN (NEW.impronta IS NULL) EXECUTE FUNCTION impronta_del_file();
--> statement-breakpoint
-- Sempre, come il calcolo di prima: anche quando i dati si scrivono con le altre regole spente (una copia rimessa, i dati di prova).
ALTER TABLE contabile_della_consegna ENABLE ALWAYS TRIGGER impronta_del_file;
--> statement-breakpoint
ALTER TABLE contabile_di_chi_abita ENABLE ALWAYS TRIGGER impronta_del_file;
--> statement-breakpoint
-- Come nella 0030, e in più l'impronta: prima la calcolava il database e nessuno poteva cambiarla. Quella di chi abita non cambia già in niente (0038).
DROP TRIGGER contabile_della_consegna_conservata ON contabile_della_consegna;
--> statement-breakpoint
CREATE TRIGGER contabile_della_consegna_conservata BEFORE UPDATE OF id, casa_id, agenzia_id, da_lavoro_id, caricata_il, contenuto, impronta ON contabile_della_consegna
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
