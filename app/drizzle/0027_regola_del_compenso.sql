ALTER TABLE "incarico" ADD COLUMN "compenso_come" text;--> statement-breakpoint
ALTER TABLE "incarico" ADD COLUMN "compenso_valore" integer;--> statement-breakpoint
ALTER TABLE "incarico" ADD COLUMN "compenso_iva" text;--> statement-breakpoint
ALTER TABLE "incarico" ADD CONSTRAINT "incarico_compenso_come" CHECK ("incarico"."compenso_come" in ('percentuale-canone', 'percentuale-canone-e-spese', 'fisso'));--> statement-breakpoint
ALTER TABLE "incarico" ADD CONSTRAINT "incarico_compenso_iva" CHECK ("incarico"."compenso_iva" in ('compresa', 'da-aggiungere'));--> statement-breakpoint
ALTER TABLE "incarico" ADD CONSTRAINT "incarico_regola_del_compenso" CHECK (("incarico"."compenso_trattenuto" is true or ("incarico"."compenso_come" is null and "incarico"."compenso_valore" is null and "incarico"."compenso_iva" is null))
        and ("incarico"."compenso_valore" is null
          or ("incarico"."compenso_come" is not null and "incarico"."compenso_valore" > 0 and ("incarico"."compenso_come" = 'fisso' or "incarico"."compenso_valore" <= 10000))));--> statement-breakpoint
-- Scritto a mano (pezzo 6, sessione 6a; ARCHITECTURE.md, «Esiti della sessione 6a»). Da oggi un incarico con il compenso
-- trattenuto è completo solo con la sua regola (come si calcola, quanto, con l'IVA o senza). Un incarico che ha già una
-- firma resta completo com'era: è stato firmato prima della regola, e la casa la riceve con una versione nuova (scelta K
-- del pezzo 6). La prima firma non trova firme, quindi la regola la vuole sempre. STABLE e non più IMMUTABLE: legge le firme.
CREATE OR REPLACE FUNCTION incarico_completo(i incarico) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT i.dove_paga IS NOT NULL AND i.parziali IS NOT NULL
    AND (i.indicata_persona_id IS NOT NULL OR i.indicata_societa_id IS NOT NULL)
    AND CASE WHEN i.dove_paga = 'bonifico-proprietario' THEN i.numero_visibile IS NOT NULL
      ELSE i.termine_giorni IS NOT NULL AND i.compenso_trattenuto IS NOT NULL
        AND (NOT i.compenso_trattenuto
          OR (i.compenso_come IS NOT NULL AND i.compenso_valore IS NOT NULL AND i.compenso_iva IS NOT NULL)
          OR EXISTS (SELECT 1 FROM firma_dell_incarico f WHERE f.incarico_id = i.id)) END
$$;
--> statement-breakpoint
-- Come nella 0016, con una differenza: una versione dopo la prima si scrive quando il foglio torna firmato, quindi le sue
-- firme possono essere di qualche giorno prima dei dati salvati, ma mai di prima che la casa fosse attiva.
CREATE OR REPLACE FUNCTION firma_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  i incarico;
BEGIN
  SELECT * INTO i FROM incarico WHERE id = NEW.incarico_id FOR SHARE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM incarico x WHERE x.casa_id = i.casa_id AND x.versione > i.versione) THEN
    RAISE EXCEPTION 'Si firma solo la versione in vigore dell''incarico'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'firma_valida';
  END IF;
  IF NOT incarico_completo(i) OR NEW.giorno < coalesce(
    CASE WHEN i.versione > 1 THEN (SELECT c.attiva_dal FROM casa c WHERE c.id = i.casa_id) END,
    (i.salvato_il AT TIME ZONE 'Europe/Rome')::date) THEN
    RAISE EXCEPTION 'Si firma un incarico con tutti i dati, dal giorno in cui sono stati scritti o, per una versione nuova, da quando la casa è attiva'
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
-- La versione più alta è quella in vigore, ovunque: una versione dopo la prima entra solo già firmata da tutti i
-- proprietari, nella stessa transazione. Un foglio a metà non toglie alla casa l'incarico che ha.
CREATE FUNCTION versione_nuova_firmata_da_tutti() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF incarico_firmato_da_tutti(NEW.casa_id, (SELECT max(f.giorno) FROM firma_dell_incarico f WHERE f.incarico_id = NEW.id)) IS NOT TRUE THEN
    RAISE EXCEPTION 'Una versione nuova dell''incarico entra firmata da tutti i proprietari'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'versione_nuova_firmata_da_tutti';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER versione_nuova_firmata_da_tutti AFTER INSERT ON incarico
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.versione > 1) EXECUTE FUNCTION versione_nuova_firmata_da_tutti();
