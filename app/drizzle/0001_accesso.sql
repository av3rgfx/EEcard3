CREATE TABLE "account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo" text NOT NULL,
	"persona_id" uuid,
	"account_di_lavoro_id" uuid,
	"email" text NOT NULL,
	"email_verificata" boolean DEFAULT false NOT NULL,
	"cellulare" text,
	"cellulare_verificato" boolean DEFAULT false NOT NULL,
	"nome" text DEFAULT '' NOT NULL,
	"immagine" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_email_minuscola" CHECK ("account"."email" = lower("account"."email")),
	CONSTRAINT "account_cellulare_internazionale" CHECK ("account"."cellulare" ~ '^\+[1-9][0-9]{7,14}$'),
	CONSTRAINT "account_di_chi" CHECK (("account"."tipo" = 'cliente' and "account"."persona_id" is not null and "account"."account_di_lavoro_id" is null)
        or ("account"."tipo" = 'lavoro' and "account"."account_di_lavoro_id" is not null and "account"."persona_id" is null))
);
--> statement-breakpoint
CREATE TABLE "credenziale" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"id_presso" text NOT NULL,
	"fornitore" text NOT NULL,
	"token_accesso" text,
	"token_rinnovo" text,
	"token_identita" text,
	"token_accesso_scade_il" timestamp with time zone,
	"token_rinnovo_scade_il" timestamp with time zone,
	"ambito" text,
	"password" text,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"token" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"indirizzo_ip" text,
	"programma" text,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessione_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "verifica" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identificativo" text NOT NULL,
	"valore" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_di_lavoro" DROP CONSTRAINT "account_di_lavoro_email_unique";--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_account_di_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("account_di_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credenziale" ADD CONSTRAINT "credenziale_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessione" ADD CONSTRAINT "sessione_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_email_unica" ON "account" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "account_cellulare_unico" ON "account" USING btree ("cellulare");--> statement-breakpoint
CREATE UNIQUE INDEX "account_persona_id_unico" ON "account" USING btree ("persona_id");--> statement-breakpoint
CREATE UNIQUE INDEX "account_account_di_lavoro_id_unico" ON "account" USING btree ("account_di_lavoro_id");--> statement-breakpoint
CREATE INDEX "credenziale_account_id_indice" ON "credenziale" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "sessione_account_id_indice" ON "sessione" USING btree ("account_id");--> statement-breakpoint
CREATE INDEX "verifica_identificativo_indice" ON "verifica" USING btree ("identificativo");--> statement-breakpoint
CREATE INDEX "verifica_scade_il_indice" ON "verifica" USING btree ("scade_il");--> statement-breakpoint
ALTER TABLE "account_di_lavoro" DROP COLUMN "email";--> statement-breakpoint
ALTER TABLE "persona" DROP COLUMN "email";--> statement-breakpoint
ALTER TABLE "persona" DROP COLUMN "cellulare";