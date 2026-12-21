CREATE TABLE "firma_dell_incarico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incarico_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"per_persona_id" uuid,
	"per_societa_id" uuid,
	"firmata_da_persona_id" uuid NOT NULL,
	"rappresentante_id" uuid,
	"delega_del" date,
	"giorno" date NOT NULL,
	"fonte" text NOT NULL,
	"portato_da" text,
	"da_lavoro_id" uuid NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "firma_per_una_persona_o_per_una_societa" CHECK (("firma_dell_incarico"."per_persona_id" is null) <> ("firma_dell_incarico"."per_societa_id" is null)),
	CONSTRAINT "firma_fonte" CHECK ("firma_dell_incarico"."fonte" in ('banco', 'foglio-riportato')),
	CONSTRAINT "firma_portato_da" CHECK ("firma_dell_incarico"."portato_da" is null or ("firma_dell_incarico"."fonte" = 'foglio-riportato' and length(btrim("firma_dell_incarico"."portato_da")) > 0)),
	CONSTRAINT "firma_per_chi" CHECK (("firma_dell_incarico"."per_persona_id" = "firma_dell_incarico"."firmata_da_persona_id" and "firma_dell_incarico"."delega_del" is null and "firma_dell_incarico"."rappresentante_id" is null)
        or ("firma_dell_incarico"."per_persona_id" <> "firma_dell_incarico"."firmata_da_persona_id" and "firma_dell_incarico"."delega_del" is not null and "firma_dell_incarico"."rappresentante_id" is null)
        or ("firma_dell_incarico"."per_societa_id" is not null and "firma_dell_incarico"."rappresentante_id" is not null and "firma_dell_incarico"."delega_del" is null)),
	CONSTRAINT "firma_delega_prima_della_firma" CHECK ("firma_dell_incarico"."delega_del" is null or "firma_dell_incarico"."delega_del" <= "firma_dell_incarico"."giorno")
);
--> statement-breakpoint
CREATE TABLE "incarico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"casa_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"versione" integer NOT NULL,
	"termine_giorni" integer,
	"parziali" boolean,
	"compenso_trattenuto" boolean,
	"dove_paga" text,
	"indicata_persona_id" uuid,
	"indicata_societa_id" uuid,
	"numero_visibile" boolean,
	"salvato_il" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"salvato_da_lavoro_id" uuid NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "incarico_id_agenzia_unica" UNIQUE("id","agenzia_id"),
	CONSTRAINT "incarico_versione" CHECK ("incarico"."versione" >= 1),
	CONSTRAINT "incarico_termine" CHECK ("incarico"."termine_giorni" between 1 and 60),
	CONSTRAINT "incarico_dove_paga" CHECK ("incarico"."dove_paga" in ('agenzia', 'bonifico-ee', 'bonifico-proprietario')),
	CONSTRAINT "incarico_una_persona_indicata" CHECK ("incarico"."indicata_persona_id" is null or "incarico"."indicata_societa_id" is null),
	CONSTRAINT "incarico_bonifico_al_proprietario" CHECK (("incarico"."dove_paga" = 'bonifico-proprietario' and "incarico"."termine_giorni" is null and "incarico"."compenso_trattenuto" is null)
        or ("incarico"."dove_paga" is distinct from 'bonifico-proprietario' and "incarico"."numero_visibile" is null))
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "casa" ADD COLUMN "consegna_preferita" text;--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "firma_id" uuid;--> statement-breakpoint
ALTER TABLE "firma_dell_incarico" ADD CONSTRAINT "firma_dell_incarico_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firma_dell_incarico" ADD CONSTRAINT "firma_dell_incarico_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firma_dell_incarico" ADD CONSTRAINT "firma_incarico_della_stessa_agenzia" FOREIGN KEY ("incarico_id","agenzia_id") REFERENCES "public"."incarico"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firma_dell_incarico" ADD CONSTRAINT "firma_per_persona_della_stessa_agenzia" FOREIGN KEY ("per_persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firma_dell_incarico" ADD CONSTRAINT "firma_per_societa_della_stessa_agenzia" FOREIGN KEY ("per_societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "firma_dell_incarico" ADD CONSTRAINT "firma_firmata_da_persona_della_stessa_agenzia" FOREIGN KEY ("firmata_da_persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incarico" ADD CONSTRAINT "incarico_salvato_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("salvato_da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incarico" ADD CONSTRAINT "incarico_casa_della_stessa_agenzia" FOREIGN KEY ("casa_id","agenzia_id") REFERENCES "public"."casa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incarico" ADD CONSTRAINT "incarico_indicata_persona_della_stessa_agenzia" FOREIGN KEY ("indicata_persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incarico" ADD CONSTRAINT "incarico_indicata_societa_della_stessa_agenzia" FOREIGN KEY ("indicata_societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "firma_dell_incarico_incarico_id_indice" ON "firma_dell_incarico" USING btree ("incarico_id","agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "firma_una_per_proprietario" ON "firma_dell_incarico" USING btree ("incarico_id","per_persona_id");--> statement-breakpoint
CREATE UNIQUE INDEX "firma_una_per_societa" ON "firma_dell_incarico" USING btree ("incarico_id","per_societa_id");--> statement-breakpoint
CREATE INDEX "firma_dell_incarico_per_persona_id_indice" ON "firma_dell_incarico" USING btree ("per_persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "firma_dell_incarico_per_societa_id_indice" ON "firma_dell_incarico" USING btree ("per_societa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "firma_dell_incarico_firmata_da_persona_id_indice" ON "firma_dell_incarico" USING btree ("firmata_da_persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "firma_dell_incarico_rappresentante_id_indice" ON "firma_dell_incarico" USING btree ("rappresentante_id");--> statement-breakpoint
CREATE INDEX "firma_dell_incarico_da_lavoro_id_indice" ON "firma_dell_incarico" USING btree ("da_lavoro_id");--> statement-breakpoint
CREATE INDEX "incarico_casa_id_indice" ON "incarico" USING btree ("casa_id","agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "incarico_versione_unica" ON "incarico" USING btree ("casa_id","versione");--> statement-breakpoint
CREATE INDEX "incarico_indicata_persona_id_indice" ON "incarico" USING btree ("indicata_persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "incarico_indicata_societa_id_indice" ON "incarico" USING btree ("indicata_societa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "incarico_salvato_da_lavoro_id_indice" ON "incarico" USING btree ("salvato_da_lavoro_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_firma_id_firma_dell_incarico_id_fk" FOREIGN KEY ("firma_id") REFERENCES "public"."firma_dell_incarico"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_firma_id_indice" ON "fatto" USING btree ("firma_id");--> statement-breakpoint
ALTER TABLE "casa" ADD CONSTRAINT "casa_consegna_preferita" CHECK ("casa"."consegna_preferita" in ('agenzia', 'bonifico'));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" = 'casa-creata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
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
            and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null)));--> statement-breakpoint
-- Scritto a mano (sessione 3a; ARCHITECTURE.md, «Esiti della sessione 3a»). I dati dell'incarico che «Stampa l'incarico»
-- e «Firmato» vogliono tutti (scelta dell'agente A del pezzo 3): dove paga l'inquilino, i pagamenti parziali, la persona
-- indicata e, se il denaro passa da ƎE, termine e compenso; con il bonifico al proprietario, il numero visibile o no.
CREATE FUNCTION incarico_completo(i incarico) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT i.dove_paga IS NOT NULL AND i.parziali IS NOT NULL
    AND (i.indicata_persona_id IS NOT NULL OR i.indicata_societa_id IS NOT NULL)
    AND CASE WHEN i.dove_paga = 'bonifico-proprietario' THEN i.numero_visibile IS NOT NULL
      ELSE i.termine_giorni IS NOT NULL AND i.compenso_trattenuto IS NOT NULL END
$$;
--> statement-breakpoint
-- Dalla prima firma i dati di una versione non cambiano più (scelta D): un cambio è una versione nuova. Prima della
-- firma si cambiano, e ogni cambio sposta «salvato il», così un foglio stampato prima non vale per i dati nuovi. Casa,
-- agenzia, versione e creazione non cambiano mai; una versione firmata non si cancella.
CREATE FUNCTION incarico_bloccato_dalla_prima_firma() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM firma_dell_incarico f WHERE f.incarico_id = OLD.id) THEN
    RAISE EXCEPTION 'I dati di un incarico firmato non cambiano: serve una versione nuova'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incarico_bloccato_dalla_prima_firma';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF (NEW.id, NEW.casa_id, NEW.agenzia_id, NEW.versione, NEW.creato_il)
    IS DISTINCT FROM (OLD.id, OLD.casa_id, OLD.agenzia_id, OLD.versione, OLD.creato_il) THEN
    RAISE EXCEPTION 'Casa e versione di un incarico non cambiano'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incarico_bloccato_dalla_prima_firma';
  END IF;
  NEW.salvato_il := clock_timestamp();
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER incarico_bloccato_dalla_prima_firma BEFORE UPDATE OR DELETE ON incarico
  FOR EACH ROW EXECUTE FUNCTION incarico_bloccato_dalla_prima_firma();
--> statement-breakpoint
-- Una firma registrata non cambia e non si cancella (PRODUCT.md §7, versioni conservate).
CREATE FUNCTION firma_conservata() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Una firma dell''incarico non cambia e non si cancella'
    USING ERRCODE = 'check_violation', CONSTRAINT = 'firma_conservata';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER firma_conservata BEFORE UPDATE OR DELETE ON firma_dell_incarico
  FOR EACH ROW EXECUTE FUNCTION firma_conservata();
--> statement-breakpoint
-- Una firma vale solo se (scelte dell'agente C, D e M del pezzo 3; PRODUCT.md §10.2, 21/12/2026):
-- - è sulla versione in vigore, con i dati completi, e non è più vecchia dei dati che firma;
-- - è per un proprietario in corso della casa, e la persona indicata lo è anche lei;
-- - con la delega, chi firma è anche lui un proprietario in corso;
-- - per una società, chi firma la rappresenta il giorno della firma, con quella riga della rappresentanza.
-- La versione si blocca (FOR SHARE), così un salvataggio dei dati nello stesso istante aspetta e poi trova la firma; la
-- società si blocca come nel cambio di rappresentante (FOR NO KEY UPDATE, trigger rappresentanti_uno_alla_volta): un
-- cambio nello stesso istante o aspetta questa firma e poi la controlla, o passa prima e la firma trova il rappresentante
-- nuovo. Ogni richiesta dentro la funzione legge i dati già confermati dopo l'attesa.
CREATE FUNCTION firma_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  i incarico;
BEGIN
  SELECT * INTO i FROM incarico WHERE id = NEW.incarico_id FOR SHARE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM incarico x WHERE x.casa_id = i.casa_id AND x.versione > i.versione) THEN
    RAISE EXCEPTION 'Si firma solo la versione in vigore dell''incarico'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'firma_valida';
  END IF;
  IF NOT incarico_completo(i) OR NEW.giorno < (i.salvato_il AT TIME ZONE 'Europe/Rome')::date THEN
    RAISE EXCEPTION 'Si firma un incarico con tutti i dati, dal giorno in cui sono stati scritti'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'firma_valida';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM proprieta p WHERE p.casa_id = i.casa_id AND (p.al IS NULL OR p.al >= NEW.giorno)
      AND (p.persona_id = NEW.per_persona_id OR p.societa_id = NEW.per_societa_id)
  ) OR NOT EXISTS (
    SELECT 1 FROM proprieta p WHERE p.casa_id = i.casa_id AND (p.al IS NULL OR p.al >= NEW.giorno)
      AND (p.persona_id = i.indicata_persona_id OR p.societa_id = i.indicata_societa_id)
  ) THEN
    RAISE EXCEPTION 'Firma e persona indicata sono di proprietari della casa'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'firma_valida';
  END IF;
  IF NEW.delega_del IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM proprieta p WHERE p.casa_id = i.casa_id AND (p.al IS NULL OR p.al >= NEW.giorno)
      AND p.persona_id = NEW.firmata_da_persona_id
  ) THEN
    RAISE EXCEPTION 'Con la delega firma un altro proprietario della casa'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'firma_valida';
  END IF;
  IF NEW.per_societa_id IS NOT NULL THEN
    PERFORM 1 FROM societa WHERE id = NEW.per_societa_id FOR NO KEY UPDATE;
    IF NOT EXISTS (
      SELECT 1 FROM rappresentante r
      WHERE r.id = NEW.rappresentante_id AND r.societa_id = NEW.per_societa_id AND r.persona_id = NEW.firmata_da_persona_id
        AND r.dal <= NEW.giorno AND (r.al IS NULL OR r.al >= NEW.giorno)
    ) THEN
      RAISE EXCEPTION 'Per una società firma solo chi la rappresenta il giorno della firma'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'firma_del_rappresentante_di_quel_giorno';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER firma_valida BEFORE INSERT ON firma_dell_incarico
  FOR EACH ROW EXECUTE FUNCTION firma_valida();
--> statement-breakpoint
-- Il cambio di rappresentante non lascia una firma fuori dalla rappresentanza con cui è stata fatta (scelta M): chiudere
-- Giulia Neri prima del giorno in cui ha firmato per la società è rifiutato. Stesso blocco della società di prima.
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
  ) THEN
    RAISE EXCEPTION 'Il rappresentante ha firmato per la società dopo questa data'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'firme_dentro_la_rappresentanza';
  END IF;
  RETURN NULL;
END;
$$;
