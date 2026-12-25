ALTER TABLE "incasso" ADD COLUMN "altri_soldi" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_altri_soldi" CHECK ("incasso"."mezzo" = 'bonifico' or not "incasso"."altri_soldi");--> statement-breakpoint
-- Il bonifico sul conto di ƎE (sessione 7b; ARCHITECTURE.md, «Esiti della sessione 7b»). Questa migrazione aggiunge soltanto: gli
-- incassi, le ricevute e i numeri di prima restano com'erano.
-- Come nella 0033, e in più il mezzo «bonifico», registrato al banco dall'estratto conto. Per i contanti e per il foglio di carta non
-- cambia niente. Per il bonifico: l'attivazione e le firme si guardano il giorno in cui si registra; l'incarico in vigore dice «in
-- agenzia» o «sul conto di ƎE»; chi paga è un inquilino di quell'affitto, anche già finito o non ancora cominciato, perché i soldi
-- dell'ultimo mese possono arrivare dopo l'uscita e quelli del primo prima dell'ingresso. Il giorno d'arrivo non è mai nel futuro.
CREATE OR REPLACE FUNCTION incasso_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  segnato date := (NEW.registrato_il AT TIME ZONE 'Europe/Rome')::date;
  con_bonifico boolean := NEW.mezzo = 'bonifico';
  registrato date := CASE WHEN con_bonifico OR NEW.fonte = 'piano-carta' THEN segnato ELSE NEW.giorno END;
BEGIN
  IF NEW.giorno > segnato THEN
    RAISE EXCEPTION 'Il giorno in cui sono arrivati i soldi non è nel futuro'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_giorno_del_foglio';
  END IF;
  IF NOT (NEW.mezzo = 'contanti' OR (con_bonifico AND NEW.fonte = 'banco')) THEN
    RAISE EXCEPTION 'In contanti, oppure con un bonifico letto sull''estratto conto'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_mezzo';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM locazione l JOIN casa c ON c.id = l.casa_id JOIN inquilino x ON x.locazione_id = l.id
    WHERE l.id = NEW.locazione_id AND c.attiva_dal <= registrato
      AND (x.persona_id = NEW.persona_id OR x.societa_id = NEW.societa_id)
      AND (con_bonifico OR (l.dal <= NEW.giorno AND x.dal <= NEW.giorno AND (x.al IS NULL OR x.al >= NEW.giorno)))
      AND (SELECT i.dove_paga = 'agenzia' OR (con_bonifico AND i.dove_paga = 'bonifico-ee') FROM incarico i WHERE i.casa_id = c.id ORDER BY i.versione DESC LIMIT 1)
      AND incarico_firmato_da_tutti(c.id, registrato)) THEN
    RAISE EXCEPTION 'A ƎE paga un inquilino di quell''affitto, dove lo dice l''incarico firmato'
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
-- Come nella 0029, e in più: la ricevuta di un bonifico ha il numero dell'anno in cui si registra, a Roma, e non di quello in cui i
-- soldi sono arrivati, perché la serie di un anno finito non si riapra a gennaio. I contanti e il foglio di carta tengono il loro.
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
    SELECT i.agenzia_id, extract(year FROM CASE i.mezzo WHEN 'bonifico' THEN (i.registrato_il AT TIME ZONE 'Europe/Rome')::date ELSE i.giorno END), i.fonte
      INTO NEW.agenzia_id, NEW.anno, la_fonte FROM incasso i WHERE i.id = NEW.incasso_id;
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
