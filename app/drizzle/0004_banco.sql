CREATE TABLE "cambio_di_recapito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"canale" text NOT NULL,
	"nuovo" text NOT NULL,
	"impronta" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"tentativi" integer DEFAULT 0 NOT NULL,
	"riapre" boolean DEFAULT false NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fatto_di_accesso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"tipo" text NOT NULL,
	"motivo" text,
	"nota" text,
	"canale" text,
	"prima" text,
	"dopo" text,
	"passkey_cancellate" integer,
	"da_lavoro_id" uuid NOT NULL,
	"il" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "fatto_di_accesso_completo" CHECK (("fatto_di_accesso"."tipo" = 'fermato' and "fatto_di_accesso"."motivo" is not null and "fatto_di_accesso"."motivo" <> 'fermo-da-solo'
            and ("fatto_di_accesso"."motivo" <> 'altro' or "fatto_di_accesso"."nota" is not null) and "fatto_di_accesso"."canale" is null)
        or ("fatto_di_accesso"."tipo" = 'riaperto' and "fatto_di_accesso"."motivo" is not null and "fatto_di_accesso"."canale" is null)
        or ("fatto_di_accesso"."tipo" = 'recapito-cambiato' and "fatto_di_accesso"."canale" is not null and "fatto_di_accesso"."dopo" is not null and "fatto_di_accesso"."motivo" is null))
);
--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "fermato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "cambio_di_recapito" ADD CONSTRAINT "cambio_di_recapito_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cambio_di_recapito" ADD CONSTRAINT "cambio_di_recapito_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fatto_di_accesso" ADD CONSTRAINT "fatto_di_accesso_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fatto_di_accesso" ADD CONSTRAINT "fatto_di_accesso_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cambio_di_recapito_account_canale_unico" ON "cambio_di_recapito" USING btree ("account_id","canale");--> statement-breakpoint
CREATE INDEX "cambio_di_recapito_da_lavoro_id_indice" ON "cambio_di_recapito" USING btree ("da_lavoro_id");--> statement-breakpoint
CREATE INDEX "fatto_di_accesso_account_id_il_indice" ON "fatto_di_accesso" USING btree ("account_id","il");--> statement-breakpoint
CREATE INDEX "fatto_di_accesso_da_lavoro_id_indice" ON "fatto_di_accesso" USING btree ("da_lavoro_id");--> statement-breakpoint
CREATE INDEX "account_email_inizio_indice" ON "account" USING btree ("email" text_pattern_ops);--> statement-breakpoint
CREATE INDEX "persona_nome_cognome_indice" ON "persona" USING btree (lower("nome" || ' ' || "cognome") text_pattern_ops);--> statement-breakpoint
CREATE INDEX "persona_cognome_nome_indice" ON "persona" USING btree (lower("cognome" || ' ' || "nome") text_pattern_ops);