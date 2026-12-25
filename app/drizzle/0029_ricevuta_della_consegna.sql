-- La ricevuta della consegna (pezzo 6, sessione 6c; ARCHITECTURE.md, «Esiti della sessione 6c»; scheda 3 e «Prove da scrivere
-- prima del codice» del ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md): un numero in una serie sua, un
-- foglio e un PDF per ogni consegna, nati con lei. Solo aggiunte: le consegne già registrate restano com'erano, senza
-- ricevuta. Le parti generate vengono da src/db/schema.ts; le regole in fondo sono scritte a mano.
DROP INDEX "ricevuta_numero_unico";--> statement-breakpoint
DROP INDEX "serie_delle_ricevute_una_per_anno";--> statement-breakpoint
ALTER TABLE "ricevuta" ALTER COLUMN "incasso_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ricevuta" ADD COLUMN "consegna_id" uuid;--> statement-breakpoint
ALTER TABLE "serie_delle_ricevute" ADD COLUMN "di" text DEFAULT 'canone' NOT NULL;--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_consegna_id_consegna_id_fk" FOREIGN KEY ("consegna_id") REFERENCES "public"."consegna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ricevuta_una_per_consegna" ON "ricevuta" USING btree ("consegna_id");--> statement-breakpoint
CREATE INDEX "ricevuta_agenzia_id_indice" ON "ricevuta" USING btree ("agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ricevuta_della_consegna_numero_unico" ON "ricevuta" USING btree ("agenzia_id","anno","numero") WHERE "ricevuta"."consegna_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "ricevuta_numero_unico" ON "ricevuta" USING btree ("agenzia_id","anno","numero") WHERE "ricevuta"."incasso_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "serie_delle_ricevute_una_per_anno" ON "serie_delle_ricevute" USING btree ("agenzia_id","di","anno");--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_di_un_incasso_o_di_una_consegna" CHECK (("ricevuta"."incasso_id" is null) <> ("ricevuta"."consegna_id" is null));--> statement-breakpoint
ALTER TABLE "serie_delle_ricevute" ADD CONSTRAINT "serie_delle_ricevute_di" CHECK ("serie_delle_ricevute"."di" in ('canone', 'consegna'));
--> statement-breakpoint
-- Come nella 0026, e in più: la ricevuta di una consegna prende agenzia e anno dalla consegna, e il numero dalla serie delle
-- consegne. Le due serie hanno ognuna la sua riga: chi incassa non aspetta chi consegna.
CREATE OR REPLACE FUNCTION ricevuta_numerata() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  la_fonte text;
  quale_serie text := CASE WHEN NEW.incasso_id IS NULL THEN 'consegna' ELSE 'canone' END;
BEGIN
  -- Di niente: la rifiuta il vincolo ricevuta_di_un_incasso_o_di_una_consegna, come una di tutti e due.
  IF NEW.incasso_id IS NULL AND NEW.consegna_id IS NULL THEN
    RETURN NEW;
  END IF;
  -- Prima del numero: con «on conflict do nothing» la riga doppia non nasce, ma il suo numero sarebbe perso.
  IF (NEW.incasso_id IS NULL OR NEW.consegna_id IS NULL) AND EXISTS (SELECT 1 FROM ricevuta r WHERE r.incasso_id = NEW.incasso_id OR r.consegna_id = NEW.consegna_id) THEN
    RAISE EXCEPTION 'Una ricevuta sola'
      USING ERRCODE = 'unique_violation', CONSTRAINT = CASE quale_serie WHEN 'canone' THEN 'ricevuta_una_per_incasso' ELSE 'ricevuta_una_per_consegna' END;
  END IF;
  IF quale_serie = 'canone' THEN
    SELECT i.agenzia_id, extract(year FROM i.giorno), i.fonte INTO NEW.agenzia_id, NEW.anno, la_fonte FROM incasso i WHERE i.id = NEW.incasso_id;
  ELSE
    SELECT c.agenzia_id, extract(year FROM c.giorno) INTO NEW.agenzia_id, NEW.anno FROM consegna c WHERE c.id = NEW.consegna_id;
  END IF;
  IF la_fonte = 'piano-carta' THEN
    NEW.numero := NULL;
    RETURN NEW;
  END IF;
  INSERT INTO serie_delle_ricevute AS s (agenzia_id, di, anno, ultimo) VALUES (NEW.agenzia_id, quale_serie, NEW.anno, 1)
    ON CONFLICT (agenzia_id, di, anno) DO UPDATE SET ultimo = s.ultimo + 1
    RETURNING s.ultimo INTO NEW.numero;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
-- Come nella 0026: i file della ricevuta di una consegna li guarda consegna_completa.
CREATE OR REPLACE FUNCTION incasso_completo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME
    WHEN 'incasso' THEN to_jsonb(NEW) ->> 'id'
    WHEN 'file_della_ricevuta' THEN (SELECT r.incasso_id::text FROM ricevuta r WHERE r.id = (to_jsonb(NEW) ->> 'ricevuta_id')::uuid)
    ELSE to_jsonb(NEW) ->> 'incasso_id' END;
BEGIN
  IF TG_TABLE_NAME = 'file_della_ricevuta' AND quale IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM incasso i JOIN ricevuta r ON r.incasso_id = i.id
    WHERE i.id = quale AND i.importo = (SELECT sum(p.importo) FROM parte_dell_incasso p WHERE p.incasso_id = i.id)
      AND (SELECT array_agg(f.tipo ORDER BY f.tipo) FROM file_della_ricevuta f WHERE f.ricevuta_id = r.id)
        = CASE i.fonte WHEN 'piano-carta' THEN ARRAY['pdf'] ELSE ARRAY['foglio', 'pdf'] END) THEN
    RAISE EXCEPTION 'Le parti di un incasso fanno il suo totale, e la sua ricevuta c''è, con i suoi file'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_completo';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
-- Come nella 0028, e in più: la consegna ha la sua ricevuta, con il foglio e il PDF. Vale anche per una ricevuta o un file
-- aggiunti più tardi.
CREATE OR REPLACE FUNCTION consegna_completa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME
    WHEN 'consegna' THEN to_jsonb(NEW) ->> 'id'
    WHEN 'file_della_ricevuta' THEN (SELECT r.consegna_id::text FROM ricevuta r WHERE r.id = (to_jsonb(NEW) ->> 'ricevuta_id')::uuid)
    ELSE to_jsonb(NEW) ->> 'consegna_id' END;
BEGIN
  IF TG_TABLE_NAME IN ('ricevuta', 'file_della_ricevuta') AND quale IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM consegna c JOIN incarico i ON i.id = c.incarico_id JOIN ricevuta r ON r.consegna_id = c.id CROSS JOIN LATERAL (
      SELECT sum(p.incassato - p.compenso) AS netto, sum(p.compenso) AS compenso, sum(p.calcolato) AS calcolato
      FROM parte_della_consegna p WHERE p.consegna_id = c.id) p
    WHERE c.id = quale AND c.importo = p.netto AND (c.fattura IS NOT NULL) = (p.compenso > 0)
      AND (i.compenso_trattenuto OR p.compenso + p.calcolato = 0)
      AND (SELECT array_agg(f.tipo ORDER BY f.tipo) FROM file_della_ricevuta f WHERE f.ricevuta_id = r.id) = ARRAY['foglio', 'pdf']
  ) OR EXISTS (
    SELECT 1 FROM (
      SELECT p.canone_del_mese_id AS mese, sum(p.importo) AS quanto FROM incasso x JOIN parte_dell_incasso p ON p.incasso_id = x.id
      WHERE x.consegna_id = quale GROUP BY p.canone_del_mese_id) a
      FULL JOIN (SELECT p.canone_del_mese_id AS mese, p.incassato AS quanto FROM parte_della_consegna p WHERE p.consegna_id = quale) b USING (mese)
    WHERE a.quanto IS DISTINCT FROM b.quanto) THEN
    RAISE EXCEPTION 'Una consegna fa, mese per mese, gli incassi consegnati meno il compenso, con la sua fattura, e la sua ricevuta c''è, con i suoi file'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'consegna_completa';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER consegna_completa AFTER INSERT ON ricevuta
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION consegna_completa();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER consegna_completa AFTER INSERT ON file_della_ricevuta
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION consegna_completa();
