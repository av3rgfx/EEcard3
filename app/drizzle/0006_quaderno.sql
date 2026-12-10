CREATE TABLE "fatto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"il" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"voce" text NOT NULL,
	"tipo" text NOT NULL,
	"fonte" text NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"persona_id" uuid NOT NULL,
	"motivo" text,
	"nota" text,
	"canale" text,
	"prima" text,
	"dopo" text,
	"passkey_cancellate" integer,
	CONSTRAINT "fatto_voce_e_tipo" CHECK ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato')),
	CONSTRAINT "fatto_fonte" CHECK ("fatto"."fonte" in ('piattaforma', 'banco', 'telefono', 'email', 'piano-carta')),
	CONSTRAINT "fatto_accesso_completo" CHECK ("fatto"."voce" <> 'accesso'
        or ("fatto"."tipo" = 'fermato' and "fatto"."motivo" is not null and "fatto"."motivo" <> 'fermo-da-solo'
            and ("fatto"."motivo" <> 'altro' or "fatto"."nota" is not null) and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'riaperto' and "fatto"."motivo" is not null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'recapito-cambiato' and "fatto"."canale" is not null and "fatto"."dopo" is not null and "fatto"."motivo" is null))
);
--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_persona_id_il_indice" ON "fatto" USING btree ("persona_id","il");--> statement-breakpoint
CREATE INDEX "fatto_da_lavoro_id_indice" ON "fatto" USING btree ("da_lavoro_id");