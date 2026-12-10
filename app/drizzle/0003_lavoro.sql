CREATE TABLE "invito" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"impronta" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"usato_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passkey" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"nome" text,
	"chiave_pubblica" text NOT NULL,
	"id_credenziale" text NOT NULL,
	"contatore" bigint NOT NULL,
	"tipo_dispositivo" text NOT NULL,
	"salvata_altrove" boolean NOT NULL,
	"trasporti" text,
	"aaguid" text,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sessione" ADD COLUMN "ultimo_uso" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "invito" ADD CONSTRAINT "invito_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invito_account_id_indice" ON "invito" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invito_impronta_unica" ON "invito" USING btree ("impronta");--> statement-breakpoint
CREATE INDEX "passkey_account_id_indice" ON "passkey" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "passkey_id_credenziale_unico" ON "passkey" USING btree ("id_credenziale");