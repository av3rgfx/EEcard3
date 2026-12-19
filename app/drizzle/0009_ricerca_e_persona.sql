CREATE TABLE "parola_di_ricerca" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parola" text NOT NULL,
	"persona_id" uuid,
	"casa_id" uuid,
	CONSTRAINT "parola_di_ricerca_di_chi" CHECK (("parola_di_ricerca"."persona_id" is null) <> ("parola_di_ricerca"."casa_id" is null))
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_accesso_completo";--> statement-breakpoint
DROP INDEX "account_email_inizio_indice";--> statement-breakpoint
DROP INDEX "persona_nome_cognome_indice";--> statement-breakpoint
DROP INDEX "persona_cognome_nome_indice";--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "ultimo_accesso" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "account_di_lavoro" ADD COLUMN "aperti_di_recente" uuid[];--> statement-breakpoint
ALTER TABLE "persona" ADD COLUMN "forma" text;--> statement-breakpoint
ALTER TABLE "parola_di_ricerca" ADD CONSTRAINT "parola_di_ricerca_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parola_di_ricerca" ADD CONSTRAINT "parola_di_ricerca_casa_id_casa_id_fk" FOREIGN KEY ("casa_id") REFERENCES "public"."casa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "parola_di_ricerca_persona_indice" ON "parola_di_ricerca" USING btree ("parola" text_pattern_ops,"persona_id") WHERE "parola_di_ricerca"."persona_id" is not null;--> statement-breakpoint
CREATE INDEX "parola_di_ricerca_casa_indice" ON "parola_di_ricerca" USING btree ("parola" text_pattern_ops,"casa_id") WHERE "parola_di_ricerca"."casa_id" is not null;--> statement-breakpoint
CREATE INDEX "parola_di_ricerca_persona_id_indice" ON "parola_di_ricerca" USING btree ("persona_id");--> statement-breakpoint
CREATE INDEX "parola_di_ricerca_casa_id_indice" ON "parola_di_ricerca" USING btree ("casa_id");--> statement-breakpoint
ALTER TABLE "account_di_lavoro" ADD CONSTRAINT "account_di_lavoro_aperti_di_recente" CHECK (cardinality("account_di_lavoro"."aperti_di_recente") <= 8);--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata'));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_accesso_completo" CHECK ("fatto"."voce" <> 'accesso'
        or ("fatto"."tipo" = 'fermato' and "fatto"."motivo" is not null and "fatto"."motivo" <> 'fermo-da-solo'
            and ("fatto"."motivo" <> 'altro' or "fatto"."nota" is not null) and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'riaperto' and "fatto"."motivo" is not null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'recapito-cambiato' and "fatto"."canale" is not null and "fatto"."dopo" is not null and "fatto"."motivo" is null)
        or ("fatto"."tipo" = 'nome-cambiato' and "fatto"."prima" is not null and "fatto"."dopo" is not null and "fatto"."motivo" is null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'forma-cambiata' and "fatto"."prima" is distinct from "fatto"."dopo" and "fatto"."motivo" is null and "fatto"."canale" is null));--> statement-breakpoint
ALTER TABLE "persona" ADD CONSTRAINT "persona_forma" CHECK ("persona"."forma" in ('femminile', 'maschile'));