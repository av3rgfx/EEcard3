-- Sessione 2c del pezzo 2 (ARCHITECTURE.md, «Esiti della sessione 2c»): il quaderno dei fatti tiene anche la casa in
-- preparazione (scheda creata, proprietario e inquilino aggiunti, locazione salvata) e si legge per operatore e ora,
-- per «registrato oggi» della coda. Generata da drizzle-kit.
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
DROP INDEX "fatto_da_lavoro_id_indice";--> statement-breakpoint
ALTER TABLE "fatto" ALTER COLUMN "persona_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "casa_id" uuid;--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "locazione_id" uuid;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_casa_id_casa_id_fk" FOREIGN KEY ("casa_id") REFERENCES "public"."casa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_locazione_id_locazione_id_fk" FOREIGN KEY ("locazione_id") REFERENCES "public"."locazione"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_casa_id_il_indice" ON "fatto" USING btree ("casa_id","il");--> statement-breakpoint
CREATE INDEX "fatto_locazione_id_il_indice" ON "fatto" USING btree ("locazione_id","il");--> statement-breakpoint
CREATE INDEX "fatto_da_lavoro_id_il_indice" ON "fatto" USING btree ("da_lavoro_id","il");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_casa_senza_dettagli" CHECK ("fatto"."voce" = 'accesso' or ("fatto"."motivo" is null and "fatto"."nota" is null and "fatto"."canale" is null
        and "fatto"."prima" is null and "fatto"."dopo" is null and "fatto"."passkey_cancellate" is null));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."tipo" in ('casa-creata', 'proprietario-aggiunto')
            and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null and ("fatto"."tipo" = 'casa-creata') = ("fatto"."persona_id" is null))
        or ("fatto"."voce" = 'contratto' and "fatto"."tipo" in ('inquilino-aggiunto', 'locazione-salvata')
            and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null and ("fatto"."tipo" = 'locazione-salvata') = ("fatto"."persona_id" is null)));