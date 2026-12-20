-- Pezzo 2-bis, sessione 2-bis a: la società proprietaria o inquilina di una casa (ARCHITECTURE.md, «Esiti della
-- sessione 2-bis a»). Generata da drizzle-kit e completata a mano: la funzione della partita IVA prima della tabella
-- che la usa nel suo controllo.

-- La partita IVA italiana: 11 cifre, l'ultima di controllo (regola dell'Agenzia delle Entrate: le cifre al posto
-- dispari si sommano, quelle al posto pari si raddoppiano togliendo 9 se superano 9, e la somma con la cifra di
-- controllo finisce per zero). Si scrive senza «IT» e senza spazi: li toglie Connetto prima di salvare. Il CASE
-- guarda le cifre prima di contarle, così un testo sbagliato è un controllo non superato e non un errore.
CREATE FUNCTION partita_iva_valida(piva text) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN piva ~ '^[0-9]{11}$' THEN (
    SELECT sum(CASE WHEN i % 2 = 1 THEN d WHEN d * 2 > 9 THEN d * 2 - 9 ELSE d * 2 END) % 10 = 0
    FROM (SELECT i, substr(piva, i, 1)::int AS d FROM generate_series(1, 11) AS i) AS cifre
  ) ELSE false END
$$;
--> statement-breakpoint
CREATE TABLE "societa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"ragione_sociale" text NOT NULL,
	"partita_iva" text NOT NULL,
	"via" text NOT NULL,
	"civico" text NOT NULL,
	"comune" text NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "societa_id_agenzia_unica" UNIQUE("id","agenzia_id"),
	CONSTRAINT "societa_partita_iva_valida" CHECK (partita_iva_valida("societa"."partita_iva"))
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_della_casa_senza_dettagli";--> statement-breakpoint
ALTER TABLE "proprieta" DROP CONSTRAINT "proprieta_regime_fiscale";--> statement-breakpoint
ALTER TABLE "inquilino" ALTER COLUMN "persona_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "proprieta" ALTER COLUMN "persona_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "societa_id" uuid;--> statement-breakpoint
ALTER TABLE "inquilino" ADD COLUMN "societa_id" uuid;--> statement-breakpoint
ALTER TABLE "proprieta" ADD COLUMN "societa_id" uuid;--> statement-breakpoint
ALTER TABLE "societa" ADD CONSTRAINT "societa_agenzia_id_agenzia_id_fk" FOREIGN KEY ("agenzia_id") REFERENCES "public"."agenzia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "societa_agenzia_id_indice" ON "societa" USING btree ("agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "societa_partita_iva_unica" ON "societa" USING btree ("agenzia_id","partita_iva");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_societa_id_societa_id_fk" FOREIGN KEY ("societa_id") REFERENCES "public"."societa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inquilino" ADD CONSTRAINT "inquilino_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_societa_id_il_indice" ON "fatto" USING btree ("societa_id","il");--> statement-breakpoint
CREATE INDEX "inquilino_societa_id_indice" ON "inquilino" USING btree ("societa_id","agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "inquilino_una_societa_per_locazione" ON "inquilino" USING btree ("locazione_id","societa_id");--> statement-breakpoint
CREATE INDEX "proprieta_societa_id_indice" ON "proprieta" USING btree ("societa_id","agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "proprieta_una_in_corso_della_societa" ON "proprieta" USING btree ("casa_id","societa_id") WHERE "proprieta"."al" is null;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_societa_completo" CHECK ("fatto"."voce" <> 'dati-della-societa'
        or ("fatto"."tipo" = 'societa-creata' and "fatto"."prima" is null and "fatto"."dopo" is null)
        or ("fatto"."tipo" <> 'societa-creata' and "fatto"."prima" is not null and "fatto"."dopo" is not null and "fatto"."prima" <> "fatto"."dopo"));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" = 'casa-creata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" = 'proprietario-aggiunto' and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" = 'inquilino-aggiunto' and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'dati-della-societa'
            and "fatto"."tipo" in ('societa-creata', 'ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata')
            and "fatto"."societa_id" is not null and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_casa_senza_dettagli" CHECK ("fatto"."voce" = 'accesso' or ("fatto"."motivo" is null and "fatto"."nota" is null and "fatto"."canale" is null
        and "fatto"."passkey_cancellate" is null and ("fatto"."voce" = 'dati-della-societa' or ("fatto"."prima" is null and "fatto"."dopo" is null))));--> statement-breakpoint
ALTER TABLE "inquilino" ADD CONSTRAINT "inquilino_di_una_persona_o_di_una_societa" CHECK (("inquilino"."persona_id" is null) <> ("inquilino"."societa_id" is null));--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_di_una_persona_o_di_una_societa" CHECK (("proprieta"."persona_id" is null) <> ("proprieta"."societa_id" is null));--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_regime_fiscale" CHECK (("proprieta"."persona_id" is not null and ("proprieta"."regime_fiscale" is null or "proprieta"."regime_fiscale" in ('cedolare', 'ordinario')))
        or ("proprieta"."societa_id" is not null and coalesce("proprieta"."regime_fiscale" = 'societa', false)));