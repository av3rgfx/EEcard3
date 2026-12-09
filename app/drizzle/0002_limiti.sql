CREATE TABLE "limite_di_accesso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid,
	"impronta" text,
	"errori_di_fila" integer DEFAULT 0 NOT NULL,
	"pausa_fino_al" timestamp with time zone,
	"fermo_il" timestamp with time zone,
	"codice_scade_il" timestamp with time zone,
	"tentativi_sul_codice" integer DEFAULT 0 NOT NULL,
	"canale" text,
	"codici_chiesti" timestamp with time zone[] DEFAULT '{}' NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "limite_di_accesso_di_chi" CHECK (("limite_di_accesso"."account_id" is null) <> ("limite_di_accesso"."impronta" is null))
);
--> statement-breakpoint
CREATE TABLE "limite_richieste" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"chiave" text NOT NULL,
	"quante" integer NOT NULL,
	"ultima" bigint NOT NULL,
	CONSTRAINT "limite_richieste_chiave_unique" UNIQUE("chiave")
);
--> statement-breakpoint
CREATE TABLE "sms_del_giorno" (
	"giorno" date PRIMARY KEY NOT NULL,
	"quanti" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "limite_di_accesso" ADD CONSTRAINT "limite_di_accesso_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "limite_di_accesso_account_id_unico" ON "limite_di_accesso" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "limite_di_accesso_impronta_unica" ON "limite_di_accesso" USING btree ("impronta");--> statement-breakpoint
CREATE INDEX "limite_di_accesso_aggiornato_il_indice" ON "limite_di_accesso" USING btree ("aggiornato_il");