-- Il quaderno dei fatti (ARCHITECTURE.md, «Dati e permessi», «Versioni e quaderno»; esiti della sessione 1.5). Scritta a
-- mano: drizzle-kit non descrive i trigger né sposta i dati.

-- 1. I fatti dell'accesso della 1.4d entrano nel quaderno, con lo stesso identificativo e la stessa ora: tutti fatti al
-- banco, nella persona dell'account. La tabella di prima si toglie con la migrazione dopo (0008): un fatto sta in un
-- posto solo. Nessun dato vero è mai stato pubblicato: la prima accensione è nella 1.6.
INSERT INTO fatto (id, il, voce, tipo, fonte, da_lavoro_id, persona_id, motivo, nota, canale, prima, dopo, passkey_cancellate)
SELECT f.id, f.il, 'accesso', f.tipo, 'banco', f.da_lavoro_id, a.persona_id, f.motivo, f.nota, f.canale, f.prima, f.dopo,
       f.passkey_cancellate
FROM fatto_di_accesso f
JOIN account a ON a.id = f.account_id;
--> statement-breakpoint

-- 2. Il quaderno si aggiunge e non si cambia né si cancella: lo rifiuta il database. Si cancelleranno davvero solo i dati
-- con la conservazione scaduta, dal lavoro notturno, con una regola sua quando arriverà (pezzo 4).
CREATE FUNCTION quaderno_fisso() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'il quaderno dei fatti non si cambia né si cancella' USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER quaderno_fisso BEFORE UPDATE OR DELETE ON fatto
  FOR EACH STATEMENT EXECUTE FUNCTION quaderno_fisso();
--> statement-breakpoint

-- 3. La protezione della tabella di prima, che se ne va con la 0008.
DROP TRIGGER fatti_di_accesso_fissi ON fatto_di_accesso;
--> statement-breakpoint
DROP FUNCTION fatti_di_accesso_fissi();
