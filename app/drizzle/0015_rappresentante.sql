CREATE TABLE "rappresentante" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"societa_id" uuid NOT NULL,
	"persona_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"dal" date NOT NULL,
	"al" date,
	"documento" text NOT NULL,
	"documento_nota" text,
	"documento_del" date NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rappresentante_al_dopo_dal" CHECK ("rappresentante"."al" is null or "rappresentante"."al" >= "rappresentante"."dal"),
	CONSTRAINT "rappresentante_documento" CHECK (("rappresentante"."documento" = 'visura-camerale' and "rappresentante"."documento_nota" is null)
        or ("rappresentante"."documento" = 'altro' and "rappresentante"."documento_nota" is not null and length(btrim("rappresentante"."documento_nota")) > 0))
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_della_societa_completo";--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "rappresentante_id" uuid;--> statement-breakpoint
ALTER TABLE "rappresentante" ADD CONSTRAINT "rappresentante_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rappresentante" ADD CONSTRAINT "rappresentante_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rappresentante_societa_id_indice" ON "rappresentante" USING btree ("societa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "rappresentante_persona_id_indice" ON "rappresentante" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rappresentante_uno_in_corso" ON "rappresentante" USING btree ("societa_id") WHERE "rappresentante"."al" is null;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_rappresentante_id_indice" ON "fatto" USING btree ("rappresentante_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" = 'casa-creata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" = 'proprietario-aggiunto' and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" = 'inquilino-aggiunto' and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'dati-della-societa'
            and "fatto"."tipo" in ('societa-creata', 'ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata')
            and "fatto"."societa_id" is not null and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null
            and "fatto"."rappresentante_id" is null)
        or ("fatto"."voce" = 'dati-della-societa' and "fatto"."tipo" in ('rappresentante-dal', 'rappresentante-fino-al')
            and "fatto"."societa_id" is not null and "fatto"."rappresentante_id" is not null
            and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null)));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_societa_completo" CHECK ("fatto"."voce" <> 'dati-della-societa'
        or ("fatto"."tipo" in ('societa-creata', 'rappresentante-dal', 'rappresentante-fino-al') and "fatto"."prima" is null and "fatto"."dopo" is null)
        or ("fatto"."tipo" in ('ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata')
            and "fatto"."prima" is not null and "fatto"."dopo" is not null and "fatto"."prima" <> "fatto"."dopo"));--> statement-breakpoint
-- Scritto a mano (sessione 2-bis c; ARCHITECTURE.md, «Esiti della sessione 2-bis c»). Un rappresentante alla volta
-- (decisione dell'utente del 20/12/2026, proposta 2 del pezzo 2-bis): i periodi della stessa società non si
-- sovrappongono, nemmeno di un giorno. Le scritture sui rappresentanti di una società passano una alla volta: il
-- controllo blocca la società prima di guardare gli altri periodi, e due cambi insieme non passano tutti e due.
CREATE FUNCTION rappresentanti_uno_alla_volta() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  adesso record;
BEGIN
  SELECT * INTO adesso FROM rappresentante WHERE id = NEW.id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  PERFORM 1 FROM societa WHERE id = adesso.societa_id FOR NO KEY UPDATE;
  IF EXISTS (
    SELECT 1 FROM rappresentante r
    WHERE r.societa_id = adesso.societa_id AND r.id <> adesso.id
      AND daterange(r.dal, r.al, '[]') && daterange(adesso.dal, adesso.al, '[]')
  ) THEN
    RAISE EXCEPTION 'Due rappresentanti della stessa società nello stesso giorno'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'rappresentanti_uno_alla_volta';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER rappresentanti_uno_alla_volta AFTER INSERT OR UPDATE OF societa_id, dal, al ON rappresentante
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION rappresentanti_uno_alla_volta();
--> statement-breakpoint
-- Lo storico dei rappresentanti resta com'era (PRODUCT.md §7, versioni conservate): una riga non si cancella, e cambia
-- una volta sola, quando si chiude: la fine, da vuota a un giorno. Chi, da quando e su quale documento non cambiano mai.
CREATE FUNCTION rappresentanza_conservata() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Un rappresentante della società non si cancella'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'rappresentanza_conservata';
  END IF;
  IF OLD.al IS NOT NULL OR NEW.al IS NULL
    OR (NEW.id, NEW.societa_id, NEW.persona_id, NEW.agenzia_id, NEW.dal, NEW.documento, NEW.documento_nota, NEW.documento_del, NEW.creato_il)
      IS DISTINCT FROM (OLD.id, OLD.societa_id, OLD.persona_id, OLD.agenzia_id, OLD.dal, OLD.documento, OLD.documento_nota, OLD.documento_del, OLD.creato_il)
  THEN
    RAISE EXCEPTION 'Di un rappresentante si scrive solo la fine, una volta'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'rappresentanza_conservata';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER rappresentanza_conservata BEFORE UPDATE OR DELETE ON rappresentante
  FOR EACH ROW EXECUTE FUNCTION rappresentanza_conservata();
