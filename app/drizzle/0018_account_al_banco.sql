CREATE TABLE "creazione_di_account" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"persona_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"canale" text NOT NULL,
	"nuovo" text NOT NULL,
	"impronta" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"tentativi" integer DEFAULT 0 NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creazione_di_account_canale" CHECK ("creazione_di_account"."canale" in ('email', 'cellulare'))
);
--> statement-breakpoint
CREATE TABLE "dove_si_paga" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inquilino_id" uuid NOT NULL,
	"incarico_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"giorno" date NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_accesso_completo";--> statement-breakpoint
ALTER TABLE "agenzia" ADD COLUMN "indirizzo" text;--> statement-breakpoint
ALTER TABLE "creazione_di_account" ADD CONSTRAINT "creazione_di_account_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "creazione_di_account" ADD CONSTRAINT "creazione_di_account_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dove_si_paga" ADD CONSTRAINT "dove_si_paga_inquilino_id_inquilino_id_fk" FOREIGN KEY ("inquilino_id") REFERENCES "public"."inquilino"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dove_si_paga" ADD CONSTRAINT "dove_si_paga_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dove_si_paga" ADD CONSTRAINT "dove_si_paga_incarico_della_stessa_agenzia" FOREIGN KEY ("incarico_id","agenzia_id") REFERENCES "public"."incarico"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "creazione_di_account_una_per_persona" ON "creazione_di_account" USING btree ("persona_id");--> statement-breakpoint
CREATE INDEX "creazione_di_account_persona_id_indice" ON "creazione_di_account" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "creazione_di_account_da_lavoro_id_indice" ON "creazione_di_account" USING btree ("da_lavoro_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dove_si_paga_uno_per_inquilino_e_versione" ON "dove_si_paga" USING btree ("inquilino_id","incarico_id");--> statement-breakpoint
CREATE INDEX "dove_si_paga_incarico_id_indice" ON "dove_si_paga" USING btree ("incarico_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "dove_si_paga_da_lavoro_id_indice" ON "dove_si_paga" USING btree ("da_lavoro_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata', 'account-creato')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" in ('casa-creata', 'casa-attivata') and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('proprietario-aggiunto', 'incarico-firmato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('inquilino-aggiunto', 'dove-si-paga-consegnato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'dati-della-societa'
            and "fatto"."tipo" in ('societa-creata', 'ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata')
            and "fatto"."societa_id" is not null and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null
            and "fatto"."rappresentante_id" is null)
        or ("fatto"."voce" = 'dati-della-societa' and "fatto"."tipo" in ('rappresentante-dal', 'rappresentante-fino-al')
            and "fatto"."societa_id" is not null and "fatto"."rappresentante_id" is not null
            and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null)
        or ("fatto"."voce" = 'dati-della-societa' and "fatto"."tipo" = 'adesione-firmata'
            and "fatto"."societa_id" is not null and "fatto"."rappresentante_id" is null
            and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null)
        or ("fatto"."voce" = 'adesione-e-documento' and "fatto"."tipo" in ('adesione-firmata', 'informativa-consegnata')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_accesso_completo" CHECK ("fatto"."voce" <> 'accesso'
        or ("fatto"."tipo" = 'fermato' and "fatto"."motivo" is not null and "fatto"."motivo" <> 'fermo-da-solo'
            and ("fatto"."motivo" <> 'altro' or "fatto"."nota" is not null) and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'riaperto' and "fatto"."motivo" is not null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'recapito-cambiato' and "fatto"."canale" is not null and "fatto"."dopo" is not null and "fatto"."motivo" is null)
        or ("fatto"."tipo" = 'nome-cambiato' and "fatto"."prima" is not null and "fatto"."dopo" is not null and "fatto"."motivo" is null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'forma-cambiata' and "fatto"."prima" is distinct from "fatto"."dopo" and "fatto"."motivo" is null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'account-creato' and "fatto"."canale" is not null and "fatto"."dopo" is not null and "fatto"."prima" is null and "fatto"."motivo" is null));--> statement-breakpoint
-- Scritto a mano (sessione 3c; ARCHITECTURE.md, «Esiti della sessione 3c»). La versione in vigore dell'incarico di una
-- casa è completa e firmata da ogni proprietario di quel giorno (lui, un altro proprietario con la delega o, per una
-- società, il suo rappresentante): la stessa lettura delle firme di casa_pronta (migrazione 0017), senza l'adesione.
CREATE FUNCTION incarico_firmato_da_tutti(la_casa uuid, giorno date) RETURNS boolean LANGUAGE sql STABLE AS $$
  WITH ultima AS (
    SELECT i FROM incarico i WHERE i.casa_id = la_casa ORDER BY i.versione DESC LIMIT 1
  ), proprietari AS (
    SELECT p.persona_id, p.societa_id FROM proprieta p WHERE p.casa_id = la_casa AND (p.al IS NULL OR p.al >= giorno)
  )
  SELECT EXISTS (SELECT 1 FROM ultima u WHERE incarico_completo(u.i))
    AND EXISTS (SELECT 1 FROM proprietari)
    AND NOT EXISTS (
      SELECT 1 FROM proprietari p WHERE NOT EXISTS (
        SELECT 1 FROM firma_dell_incarico f JOIN ultima u ON f.incarico_id = (u.i).id
        WHERE f.per_persona_id = p.persona_id OR f.per_societa_id = p.societa_id))
$$;
--> statement-breakpoint
-- «Dove si paga» si consegna solo a un inquilino di oggi o dei giorni dopo, della stessa agenzia, con la versione in
-- vigore dell'incarico della sua casa, firmata da tutti i proprietari (proposta 3 e scelta B del pezzo 3). La casa si
-- blocca in lettura (FOR SHARE): un proprietario aggiunto nello stesso istante, che la blocca per scrivere (sessione
-- 3b), o aspetta la consegna o passa prima, e allora la sua firma manca.
CREATE FUNCTION dove_si_paga_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  la_casa uuid;
BEGIN
  SELECT l.casa_id INTO la_casa
  FROM inquilino x JOIN locazione l ON l.id = x.locazione_id
  WHERE x.id = NEW.inquilino_id AND x.agenzia_id = NEW.agenzia_id AND (x.al IS NULL OR x.al >= NEW.giorno);
  IF la_casa IS NOT NULL THEN
    PERFORM 1 FROM casa WHERE id = la_casa FOR SHARE;
  END IF;
  IF la_casa IS NULL
    OR NEW.incarico_id IS DISTINCT FROM (SELECT i.id FROM incarico i WHERE i.casa_id = la_casa ORDER BY i.versione DESC LIMIT 1)
    OR NOT incarico_firmato_da_tutti(la_casa, NEW.giorno) THEN
    RAISE EXCEPTION '«Dove si paga» viene dall''incarico in vigore, firmato da tutti i proprietari'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'dove_si_paga_valido';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER dove_si_paga_valido BEFORE INSERT ON dove_si_paga
  FOR EACH ROW EXECUTE FUNCTION dove_si_paga_valido();
--> statement-breakpoint
CREATE TRIGGER dove_si_paga_conservata BEFORE UPDATE OR DELETE ON dove_si_paga
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
