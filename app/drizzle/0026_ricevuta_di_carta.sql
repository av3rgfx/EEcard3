-- La ricevuta di carta e il mese «da prima di Connetto» (pezzo 5, sessione 5e; ARCHITECTURE.md, «Esiti della sessione 5e»;
-- proposte 4 e 5 del ticket .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md): il numero e il giorno del
-- foglio, un foglio una volta sola, e i mesi aperti da prima dell'attivazione. Solo aggiunte: le ricevute già fatte restano
-- com'erano. Le parti generate vengono da src/db/schema.ts; le regole in fondo sono scritte a mano.
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "incasso" DROP CONSTRAINT "incasso_fonte";--> statement-breakpoint
ALTER TABLE "ricevuta" ALTER COLUMN "numero" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "canone_del_mese" ADD COLUMN "aggiunto_il" date;--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "canone_del_mese_id" uuid;--> statement-breakpoint
ALTER TABLE "ricevuta" ADD COLUMN "carta" integer;--> statement-breakpoint
ALTER TABLE "ricevuta" ADD COLUMN "blocchetto" text;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_canone_del_mese_id_canone_del_mese_id_fk" FOREIGN KEY ("canone_del_mese_id") REFERENCES "public"."canone_del_mese"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_canone_del_mese_id_indice" ON "fatto" USING btree ("canone_del_mese_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ricevuta_di_carta_unica" ON "ricevuta" USING btree ("agenzia_id","anno","carta","blocchetto") NULLS NOT DISTINCT WHERE "ricevuta"."carta" is not null;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata')
        and ("fatto"."versione_del_canone_id" is null) = ("fatto"."tipo" <> 'canone-corretto')
        and ("fatto"."incasso_id" is null) = ("fatto"."tipo" <> 'incasso-registrato')
        and ("fatto"."canone_del_mese_id" is null) = ("fatto"."tipo" <> 'mese-aggiunto') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata', 'account-creato', 'uscita-da-tutti')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" in ('casa-creata', 'casa-attivata') and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('proprietario-aggiunto', 'incarico-firmato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('inquilino-aggiunto', 'dove-si-paga-consegnato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'canone' and "fatto"."tipo" in ('canone-corretto', 'incasso-registrato', 'mese-aggiunto') and "fatto"."locazione_id" is not null
            and "fatto"."casa_id" is null and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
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
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_fonte" CHECK ("incasso"."fonte" in ('banco', 'piano-carta'));--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_carta" CHECK ("ricevuta"."carta" >= 1);--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_blocchetto" CHECK ("ricevuta"."blocchetto" is null or ("ricevuta"."blocchetto" ~ '^[0-9A-Z]{1,10}$' and "ricevuta"."carta" is not null));--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_un_numero_solo" CHECK (("ricevuta"."numero" is null) <> ("ricevuta"."carta" is null));
--> statement-breakpoint
-- Come nella 0024, e in più il pagamento con una ricevuta di carta: il giorno è quello scritto sul foglio, e può essere prima
-- dell'attivazione o delle firme, che si guardano nel giorno in cui si registra. Chi paga era in affitto già quel giorno; il
-- giorno non è nel futuro. I contanti contano nel giorno del foglio.
CREATE OR REPLACE FUNCTION incasso_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  registrato date := CASE NEW.fonte WHEN 'piano-carta' THEN (NEW.registrato_il AT TIME ZONE 'Europe/Rome')::date ELSE NEW.giorno END;
BEGIN
  IF NEW.giorno > registrato THEN
    RAISE EXCEPTION 'Il giorno del foglio di carta non è nel futuro'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_giorno_del_foglio';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM locazione l JOIN casa c ON c.id = l.casa_id JOIN inquilino x ON x.locazione_id = l.id
    WHERE l.id = NEW.locazione_id AND c.attiva_dal <= registrato AND l.dal <= NEW.giorno
      AND (x.persona_id = NEW.persona_id OR x.societa_id = NEW.societa_id)
      AND x.dal <= NEW.giorno AND (x.al IS NULL OR x.al >= NEW.giorno)
      AND (SELECT i.dove_paga FROM incarico i WHERE i.casa_id = c.id ORDER BY i.versione DESC LIMIT 1) = 'agenzia'
      AND incarico_firmato_da_tutti(c.id, registrato)) THEN
    RAISE EXCEPTION 'In agenzia paga un inquilino di quel giorno, dove lo dice l''incarico firmato'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_valido';
  END IF;
  PERFORM 1 FROM persona WHERE id = NEW.persona_id FOR NO KEY UPDATE;
  PERFORM 1 FROM societa WHERE id = NEW.societa_id FOR NO KEY UPDATE;
  IF NEW.mezzo = 'contanti' AND contanti_del_giorno(NEW.persona_id, NEW.societa_id, NEW.giorno) + NEW.importo >= 500000 THEN
    RAISE EXCEPTION 'Da 5.000 euro in su, sommati nella giornata, niente contanti'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_contanti_del_giorno';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
-- Come nella 0024, e in più: una ricevuta di carta non prende il numero di Connetto e non tocca la serie. Ne ha uno solo
-- (ricevuta_un_numero_solo): al banco il numero del foglio non si può scrivere, su carta non può mancare.
CREATE OR REPLACE FUNCTION ricevuta_numerata() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  la_fonte text;
BEGIN
  SELECT i.agenzia_id, extract(year FROM i.giorno), i.fonte INTO NEW.agenzia_id, NEW.anno, la_fonte FROM incasso i WHERE i.id = NEW.incasso_id;
  IF la_fonte = 'piano-carta' THEN
    NEW.numero := NULL;
    RETURN NEW;
  END IF;
  INSERT INTO serie_delle_ricevute AS s (agenzia_id, anno, ultimo) VALUES (NEW.agenzia_id, NEW.anno, 1)
    ON CONFLICT (agenzia_id, anno) DO UPDATE SET ultimo = s.ultimo + 1
    RETURNING s.ultimo INTO NEW.numero;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
-- Come nella 0025, e in più: la ricevuta di carta ha solo la copia in PDF, perché il foglio firmato c'è già. Vale anche per un
-- file aggiunto più tardi.
CREATE OR REPLACE FUNCTION incasso_completo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME
    WHEN 'incasso' THEN to_jsonb(NEW) ->> 'id'
    WHEN 'file_della_ricevuta' THEN (SELECT r.incasso_id::text FROM ricevuta r WHERE r.id = (to_jsonb(NEW) ->> 'ricevuta_id')::uuid)
    ELSE to_jsonb(NEW) ->> 'incasso_id' END;
BEGIN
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
-- Un mese «da prima di Connetto»: solo uno di quelli che il lavoro notturno non apre (src/notte/canoni.server.ts), perché
-- scadeva entro il giorno in cui la casa è diventata attiva, con l'affitto già cominciato e non ancora finito.
CREATE FUNCTION mese_da_prima_valido() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM locazione l JOIN casa c ON c.id = l.casa_id
    WHERE l.id = NEW.locazione_id AND NEW.scadenza <= c.attiva_dal AND c.attiva_dal <= NEW.aggiunto_il
      AND NEW.scadenza >= l.dal AND (l.al IS NULL OR NEW.scadenza <= l.al)) THEN
    RAISE EXCEPTION 'Questo mese lo apre Connetto, o è fuori dall''affitto'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_da_prima_valido';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER mese_da_prima_valido BEFORE INSERT ON canone_del_mese
  FOR EACH ROW WHEN (NEW.aggiunto_il IS NOT NULL) EXECUTE FUNCTION mese_da_prima_valido();
--> statement-breakpoint
-- Come nella 0024, e in più: un mese aggiunto da prima di Connetto ha la cifra scritta a mano, che può essere solo ciò che
-- mancava. Correggere il canone del contratto non lo tocca.
CREATE OR REPLACE FUNCTION mese_si_corregge(di uuid, cifra_nuova integer) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT k.aggiunto_il IS NULL AND (c.pagato = 0 OR (c.pagato < c.dovuto AND cifra_nuova >= c.pagato))
  FROM canone_del_mese k CROSS JOIN LATERAL conto_del_mese(k.id) c WHERE k.id = di
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER incasso_completo AFTER INSERT ON file_della_ricevuta
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION incasso_completo();
