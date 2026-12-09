CREATE TABLE "account_di_lavoro" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"cognome" text NOT NULL,
	"email" text NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "account_di_lavoro_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "agenzia" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "casa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"via" text NOT NULL,
	"civico" text NOT NULL,
	"interno" text,
	"comune" text NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inquilino" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"locazione_id" uuid NOT NULL,
	"persona_id" uuid NOT NULL,
	"dal" date NOT NULL,
	"al" date,
	CONSTRAINT "inquilino_al_dopo_dal" CHECK ("inquilino"."al" is null or "inquilino"."al" >= "inquilino"."dal")
);
--> statement-breakpoint
CREATE TABLE "locazione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"casa_id" uuid NOT NULL,
	"dal" date NOT NULL,
	"al" date,
	CONSTRAINT "locazione_al_dopo_dal" CHECK ("locazione"."al" is null or "locazione"."al" >= "locazione"."dal")
);
--> statement-breakpoint
CREATE TABLE "persona" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"cognome" text NOT NULL,
	"email" text,
	"cellulare" text,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "proprieta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"casa_id" uuid NOT NULL,
	"persona_id" uuid NOT NULL,
	"dal" date NOT NULL,
	"al" date,
	CONSTRAINT "proprieta_al_dopo_dal" CHECK ("proprieta"."al" is null or "proprieta"."al" >= "proprieta"."dal")
);
--> statement-breakpoint
ALTER TABLE "account_di_lavoro" ADD CONSTRAINT "account_di_lavoro_agenzia_id_agenzia_id_fk" FOREIGN KEY ("agenzia_id") REFERENCES "public"."agenzia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "casa" ADD CONSTRAINT "casa_agenzia_id_agenzia_id_fk" FOREIGN KEY ("agenzia_id") REFERENCES "public"."agenzia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inquilino" ADD CONSTRAINT "inquilino_locazione_id_locazione_id_fk" FOREIGN KEY ("locazione_id") REFERENCES "public"."locazione"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inquilino" ADD CONSTRAINT "inquilino_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_casa_id_casa_id_fk" FOREIGN KEY ("casa_id") REFERENCES "public"."casa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persona" ADD CONSTRAINT "persona_agenzia_id_agenzia_id_fk" FOREIGN KEY ("agenzia_id") REFERENCES "public"."agenzia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_casa_id_casa_id_fk" FOREIGN KEY ("casa_id") REFERENCES "public"."casa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_di_lavoro_agenzia_id_indice" ON "account_di_lavoro" USING btree ("agenzia_id");--> statement-breakpoint
CREATE INDEX "casa_agenzia_id_indice" ON "casa" USING btree ("agenzia_id");--> statement-breakpoint
CREATE INDEX "inquilino_locazione_id_indice" ON "inquilino" USING btree ("locazione_id");--> statement-breakpoint
CREATE INDEX "inquilino_persona_id_indice" ON "inquilino" USING btree ("persona_id");--> statement-breakpoint
CREATE INDEX "locazione_casa_id_indice" ON "locazione" USING btree ("casa_id");--> statement-breakpoint
CREATE INDEX "persona_agenzia_id_indice" ON "persona" USING btree ("agenzia_id");--> statement-breakpoint
CREATE INDEX "proprieta_casa_id_indice" ON "proprieta" USING btree ("casa_id");--> statement-breakpoint
CREATE INDEX "proprieta_persona_id_indice" ON "proprieta" USING btree ("persona_id");