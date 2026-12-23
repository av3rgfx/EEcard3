-- La ricevuta (pezzo 5, sessione 5c; ARCHITECTURE.md, «Esiti della sessione 5c»; scelte dell'agente H e I del ticket
-- .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md): il foglio da stampare e il PDF da scaricare, i dati di ƎE
-- in testa al foglio e il CAP facoltativo della casa. Solo aggiunte. Le parti generate vengono da src/db/schema.ts; le
-- regole in fondo sono scritte a mano.
CREATE TABLE "file_della_ricevuta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ricevuta_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"contenuto" "bytea" NOT NULL,
	"impronta" text GENERATED ALWAYS AS (encode(sha256(contenuto), 'hex')) STORED NOT NULL,
	CONSTRAINT "file_della_ricevuta_tipo" CHECK ("file_della_ricevuta"."tipo" in ('foglio', 'pdf'))
);
--> statement-breakpoint
ALTER TABLE "agenzia" ADD COLUMN "ragione_sociale" text;--> statement-breakpoint
ALTER TABLE "agenzia" ADD COLUMN "partita_iva" text;--> statement-breakpoint
ALTER TABLE "agenzia" ADD COLUMN "sede" text;--> statement-breakpoint
ALTER TABLE "casa" ADD COLUMN "cap" text;--> statement-breakpoint
ALTER TABLE "file_della_ricevuta" ADD CONSTRAINT "file_della_ricevuta_ricevuta_id_ricevuta_id_fk" FOREIGN KEY ("ricevuta_id") REFERENCES "public"."ricevuta"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "file_della_ricevuta_uno_per_tipo" ON "file_della_ricevuta" USING btree ("ricevuta_id","tipo");--> statement-breakpoint
ALTER TABLE "agenzia" ADD CONSTRAINT "agenzia_partita_iva_valida" CHECK ("agenzia"."partita_iva" is null or partita_iva_valida("agenzia"."partita_iva"));--> statement-breakpoint
ALTER TABLE "casa" ADD CONSTRAINT "casa_cap" CHECK ("casa"."cap" ~ '^[0-9]{5}$');
--> statement-breakpoint
-- Un PDF è già compresso: PostgreSQL non prova a comprimerlo di nuovo.
ALTER TABLE file_della_ricevuta ALTER COLUMN contenuto SET STORAGE EXTERNAL;
--> statement-breakpoint
-- I file di una ricevuta non cambiano e non si cancellano (riga_conservata, migrazione 0017).
CREATE TRIGGER file_della_ricevuta_conservata BEFORE UPDATE OR DELETE ON file_della_ricevuta
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- Come nella 0024, e in più la ricevuta ha i suoi due file: senza, l'incasso non si conferma e il numero torna indietro.
CREATE OR REPLACE FUNCTION incasso_completo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME WHEN 'incasso' THEN to_jsonb(NEW) ->> 'id' ELSE to_jsonb(NEW) ->> 'incasso_id' END;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM incasso i JOIN ricevuta r ON r.incasso_id = i.id
    WHERE i.id = quale AND i.importo = (SELECT sum(p.importo) FROM parte_dell_incasso p WHERE p.incasso_id = i.id)
      AND (SELECT count(*) FROM file_della_ricevuta f WHERE f.ricevuta_id = r.id) = 2) THEN
    RAISE EXCEPTION 'Le parti di un incasso fanno il suo totale, e la sua ricevuta c''è, con il foglio e il PDF'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_completo';
  END IF;
  RETURN NULL;
END;
$$;
