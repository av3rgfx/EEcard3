-- Le parole della ricerca dell'operatore (scelta dell'agente A del pezzo 2; src/lavoro/persone.server.ts). Scritta a
-- mano: drizzle-kit non descrive le funzioni né i trigger.

-- 1. Come si spezza un testo in parole: minuscolo, senza i segni sulle lettere, solo lettere e cifre. Prima si tolgono
-- i segni che si staccano dalla lettera (à, č, ș, ğ…), poi si cambiano le lettere che non si scompongono (ł, ø, ı…):
-- al banco si scrive spesso senza («kovacevic» per «Kovačević»). La stessa funzione per i nomi e gli indirizzi salvati
-- e per il testo cercato, così le due parti non possono andare per conto loro.
CREATE FUNCTION testo_di_ricerca(testo text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT translate(
    regexp_replace(normalize(lower(coalesce(testo, '')), NFD), '[\u0300-\u036f]', '', 'g'),
    'łøđıßæœħŀ', 'lodisaohl'
  )
$$;
--> statement-breakpoint
CREATE FUNCTION parole_di_ricerca(testo text) RETURNS SETOF text LANGUAGE sql IMMUTABLE PARALLEL SAFE ROWS 4 AS $$
  SELECT DISTINCT parola
  FROM regexp_split_to_table(testo_di_ricerca(testo), '[^a-z0-9]+') AS parola
  WHERE parola <> ''
$$;
--> statement-breakpoint
-- Di una persona anche il nome e il cognome scritti uniti, per i cognomi con l'apostrofo o in più parti: «dangelo»
-- trova «D'Angelo», «deluca» trova «De Luca».
CREATE FUNCTION parole_del_nome(nome text, cognome text) RETURNS SETOF text LANGUAGE sql IMMUTABLE PARALLEL SAFE ROWS 6 AS $$
  SELECT parole_di_ricerca(nome || ' ' || cognome)
  UNION
  SELECT regexp_replace(testo_di_ricerca(unito), '[^a-z0-9]+', '', 'g') FROM unnest(ARRAY[nome, cognome]) AS unito
  EXCEPT
  SELECT ''
$$;
--> statement-breakpoint

-- 2. Le parole si riscrivono quando una persona o una casa nasce o cambia nome o indirizzo.
CREATE FUNCTION parole_della_persona() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM parola_di_ricerca WHERE persona_id = NEW.id;
  INSERT INTO parola_di_ricerca (parola, persona_id)
    SELECT p, NEW.id FROM parole_del_nome(NEW.nome, NEW.cognome) AS p;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER parole_della_persona AFTER INSERT OR UPDATE OF nome, cognome ON persona
  FOR EACH ROW EXECUTE FUNCTION parole_della_persona();
--> statement-breakpoint
CREATE FUNCTION parole_della_casa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM parola_di_ricerca WHERE casa_id = NEW.id;
  INSERT INTO parola_di_ricerca (parola, casa_id)
    SELECT p, NEW.id FROM parole_di_ricerca(concat_ws(' ', NEW.via, NEW.civico, NEW.interno, NEW.comune)) AS p;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER parole_della_casa AFTER INSERT OR UPDATE OF via, civico, interno, comune ON casa
  FOR EACH ROW EXECUTE FUNCTION parole_della_casa();
--> statement-breakpoint

-- 3. Le persone e le case che ci sono già.
INSERT INTO parola_di_ricerca (parola, persona_id)
  SELECT p, persona.id FROM persona, parole_del_nome(persona.nome, persona.cognome) AS p;
--> statement-breakpoint
INSERT INTO parola_di_ricerca (parola, casa_id)
  SELECT p, casa.id FROM casa, parole_di_ricerca(concat_ws(' ', casa.via, casa.civico, casa.interno, casa.comune)) AS p;
