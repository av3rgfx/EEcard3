-- Regole del banco che vivono nel database (ARCHITECTURE.md, «Verifica operativa», «Regole nel database»; esiti della
-- sessione 1.4d). Scritte a mano: drizzle-kit non descrive i trigger.

-- 1. Con l'accesso fermo non nasce nessuna sessione, da nessuna strada. La riga dell'account si legge con FOR SHARE:
-- se «Ferma l'accesso» la sta cambiando, la sessione aspetta e poi vede il blocco; se la sessione arriva prima,
-- «Ferma» aspetta e poi la cancella. Così «Ferma» e un'entrata nello stesso momento non lasciano una sessione aperta.
-- Il codice EEF01 è nostro: src/accesso/entrata.server.ts lo riconosce e risponde «accesso fermo», senza registrare la
-- query (che porterebbe il token della sessione).
CREATE FUNCTION sessione_solo_con_accesso_aperto() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM account WHERE id = NEW.account_id AND fermato_il IS NULL FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'accesso fermo: nessuna sessione nuova' USING ERRCODE = 'EEF01';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER sessione_solo_con_accesso_aperto BEFORE INSERT ON sessione
  FOR EACH ROW EXECUTE FUNCTION sessione_solo_con_accesso_aperto();
--> statement-breakpoint

-- 2. I fatti dell'accesso si aggiungono e non si cambiano né si cancellano.
CREATE FUNCTION fatti_di_accesso_fissi() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'i fatti dell''accesso non si cambiano né si cancellano' USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER fatti_di_accesso_fissi BEFORE UPDATE OR DELETE ON fatto_di_accesso
  FOR EACH STATEMENT EXECUTE FUNCTION fatti_di_accesso_fissi();
