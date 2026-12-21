CREATE TABLE "adesione" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"persona_id" uuid,
	"societa_id" uuid,
	"agenzia_id" uuid NOT NULL,
	"ruolo" text NOT NULL,
	"giorno" date NOT NULL,
	"firmata_da_persona_id" uuid NOT NULL,
	"rappresentante_id" uuid,
	"da_lavoro_id" uuid NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "adesione_di_una_persona_o_di_una_societa" CHECK (("adesione"."persona_id" is null) <> ("adesione"."societa_id" is null)),
	CONSTRAINT "adesione_ruolo" CHECK ("adesione"."ruolo" in ('proprietario', 'inquilino')),
	CONSTRAINT "adesione_chi_firma" CHECK (("adesione"."persona_id" = "adesione"."firmata_da_persona_id" and "adesione"."rappresentante_id" is null)
        or ("adesione"."societa_id" is not null and "adesione"."rappresentante_id" is not null))
);
--> statement-breakpoint
CREATE TABLE "informativa" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"persona_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"giorno" date NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_della_societa_completo";--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "adesione_id" uuid;--> statement-breakpoint
ALTER TABLE "adesione" ADD CONSTRAINT "adesione_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adesione" ADD CONSTRAINT "adesione_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adesione" ADD CONSTRAINT "adesione_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adesione" ADD CONSTRAINT "adesione_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "adesione" ADD CONSTRAINT "adesione_firmata_da_persona_della_stessa_agenzia" FOREIGN KEY ("firmata_da_persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "informativa" ADD CONSTRAINT "informativa_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "informativa" ADD CONSTRAINT "informativa_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "adesione_persona_id_indice" ON "adesione" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "adesione_societa_id_indice" ON "adesione" USING btree ("societa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "adesione_firmata_da_persona_id_indice" ON "adesione" USING btree ("firmata_da_persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "adesione_rappresentante_id_indice" ON "adesione" USING btree ("rappresentante_id");--> statement-breakpoint
CREATE INDEX "adesione_da_lavoro_id_indice" ON "adesione" USING btree ("da_lavoro_id");--> statement-breakpoint
CREATE UNIQUE INDEX "adesione_una_per_persona_e_ruolo" ON "adesione" USING btree ("persona_id","ruolo");--> statement-breakpoint
CREATE UNIQUE INDEX "adesione_una_per_societa_e_ruolo" ON "adesione" USING btree ("societa_id","ruolo");--> statement-breakpoint
CREATE UNIQUE INDEX "informativa_una_per_persona" ON "informativa" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "informativa_da_lavoro_id_indice" ON "informativa" USING btree ("da_lavoro_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_adesione_id_adesione_id_fk" FOREIGN KEY ("adesione_id") REFERENCES "public"."adesione"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_adesione_id_indice" ON "fatto" USING btree ("adesione_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" in ('casa-creata', 'casa-attivata') and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('proprietario-aggiunto', 'incarico-firmato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" = 'inquilino-aggiunto' and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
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
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_societa_completo" CHECK ("fatto"."voce" <> 'dati-della-societa'
        or ("fatto"."tipo" in ('societa-creata', 'rappresentante-dal', 'rappresentante-fino-al', 'adesione-firmata') and "fatto"."prima" is null and "fatto"."dopo" is null)
        or ("fatto"."tipo" in ('ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata')
            and "fatto"."prima" is not null and "fatto"."dopo" is not null and "fatto"."prima" <> "fatto"."dopo"));--> statement-breakpoint
-- Scritto a mano (sessione 3b; ARCHITECTURE.md, «Esiti della sessione 3b»). Un'adesione vale solo se (scelte dell'agente
-- B e F del pezzo 3; PRODUCT.md §10.2, punto 3):
-- - chi aderisce ha quel ruolo in una casa dell'agenzia: proprietario con una proprietà, inquilino in una locazione, in
--   corso il giorno della firma o dopo;
-- - per una società, chi firma la rappresenta il giorno della firma, con quella riga della rappresentanza. La società si
--   blocca come per la firma dell'incarico (FOR NO KEY UPDATE, trigger rappresentanti_uno_alla_volta): un cambio di
--   rappresentante nello stesso istante o aspetta questa adesione e poi la controlla, o passa prima e l'adesione trova
--   il rappresentante nuovo.
CREATE FUNCTION adesione_valida() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.ruolo = 'proprietario' AND NOT EXISTS (
    SELECT 1 FROM proprieta p WHERE (p.persona_id = NEW.persona_id OR p.societa_id = NEW.societa_id)
      AND (p.al IS NULL OR p.al >= NEW.giorno)
  )) OR (NEW.ruolo = 'inquilino' AND NOT EXISTS (
    SELECT 1 FROM inquilino x WHERE (x.persona_id = NEW.persona_id OR x.societa_id = NEW.societa_id)
      AND (x.al IS NULL OR x.al >= NEW.giorno)
  )) THEN
    RAISE EXCEPTION 'Aderisce con un ruolo solo chi lo ha in una casa dell''agenzia'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'adesione_valida';
  END IF;
  IF NEW.societa_id IS NOT NULL THEN
    PERFORM 1 FROM societa WHERE id = NEW.societa_id FOR NO KEY UPDATE;
    IF NOT EXISTS (
      SELECT 1 FROM rappresentante r
      WHERE r.id = NEW.rappresentante_id AND r.societa_id = NEW.societa_id AND r.persona_id = NEW.firmata_da_persona_id
        AND r.dal <= NEW.giorno AND (r.al IS NULL OR r.al >= NEW.giorno)
    ) THEN
      RAISE EXCEPTION 'Per una società aderisce solo chi la rappresenta il giorno della firma'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'adesione_del_rappresentante_di_quel_giorno';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER adesione_valida BEFORE INSERT ON adesione
  FOR EACH ROW EXECUTE FUNCTION adesione_valida();
--> statement-breakpoint
-- Adesioni e informative registrate non cambiano e non si cancellano (PRODUCT.md §7, versioni conservate).
CREATE FUNCTION riga_conservata() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Una riga di % non cambia e non si cancella', TG_TABLE_NAME
    USING ERRCODE = 'check_violation', CONSTRAINT = TG_TABLE_NAME || '_conservata';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER adesione_conservata BEFORE UPDATE OR DELETE ON adesione
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER informativa_conservata BEFORE UPDATE OR DELETE ON informativa
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- Il cambio di rappresentante non lascia una firma, dell'incarico o dell'adesione, fuori dalla rappresentanza con cui è
-- stata fatta (scelta M; sessione 3b per l'adesione). Stesso blocco della società di prima.
CREATE OR REPLACE FUNCTION rappresentanti_uno_alla_volta() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF EXISTS (
    SELECT 1 FROM firma_dell_incarico f
    WHERE f.rappresentante_id = adesso.id AND NOT (daterange(adesso.dal, adesso.al, '[]') @> f.giorno)
  ) OR EXISTS (
    SELECT 1 FROM adesione a
    WHERE a.rappresentante_id = adesso.id AND NOT (daterange(adesso.dal, adesso.al, '[]') @> a.giorno)
  ) THEN
    RAISE EXCEPTION 'Il rappresentante ha firmato per la società dopo questa data'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'firme_dentro_la_rappresentanza';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- La casa è pronta per attivarsi il giorno «giorno» (PRODUCT.md §10.2, punto 3; scelta E): la versione in vigore
-- dell'incarico è completa, ogni proprietario di quel giorno l'ha firmata (lui, un altro proprietario con la delega o,
-- per una società, il suo rappresentante) e almeno uno ha l'adesione da proprietario. Una casa senza proprietari non è
-- pronta. La usano Connetto, per attivare la casa con l'ultima firma, e il trigger qui sotto.
CREATE FUNCTION casa_pronta(la_casa uuid, giorno date) RETURNS boolean LANGUAGE sql STABLE AS $$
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
    AND EXISTS (
      SELECT 1 FROM proprietari p JOIN adesione a ON a.ruolo = 'proprietario'
        AND (a.persona_id = p.persona_id OR a.societa_id = p.societa_id))
$$;
--> statement-breakpoint
-- Una casa si attiva solo se è pronta quel giorno: nemmeno un'istruzione scritta a mano attiva una casa con un
-- proprietario che non ha firmato o senza adesione. Connetto la attiva con la casa bloccata, nella transazione
-- dell'ultima firma o dell'adesione che mancava, e le aggiunte di persone la bloccano anche loro (ARCHITECTURE.md,
-- «Esiti della sessione 3b»). Le case nate già attive nei dati di prova non passano da qui.
CREATE FUNCTION casa_attivata_con_firme_e_adesione() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.attiva_dal IS NULL AND NEW.attiva_dal IS NOT NULL AND NOT casa_pronta(NEW.id, NEW.attiva_dal) THEN
    RAISE EXCEPTION 'Una casa si attiva con l''incarico firmato da tutti i proprietari e l''adesione di almeno uno'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'casa_attivata_con_firme_e_adesione';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER casa_attivata_con_firme_e_adesione BEFORE UPDATE OF attiva_dal ON casa
  FOR EACH ROW EXECUTE FUNCTION casa_attivata_con_firme_e_adesione();
