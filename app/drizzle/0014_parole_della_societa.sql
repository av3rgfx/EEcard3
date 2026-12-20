ALTER TABLE "parola_di_ricerca" DROP CONSTRAINT "parola_di_ricerca_di_chi";--> statement-breakpoint
ALTER TABLE "parola_di_ricerca" ADD COLUMN "societa_id" uuid;--> statement-breakpoint
ALTER TABLE "parola_di_ricerca" ADD CONSTRAINT "parola_di_ricerca_societa_id_societa_id_fk" FOREIGN KEY ("societa_id") REFERENCES "public"."societa"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "parola_di_ricerca_societa_indice" ON "parola_di_ricerca" USING btree ("parola" text_pattern_ops,"societa_id") WHERE "parola_di_ricerca"."societa_id" is not null;--> statement-breakpoint
CREATE INDEX "parola_di_ricerca_societa_id_indice" ON "parola_di_ricerca" USING btree ("societa_id");--> statement-breakpoint
ALTER TABLE "parola_di_ricerca" ADD CONSTRAINT "parola_di_ricerca_di_chi" CHECK (num_nonnulls("parola_di_ricerca"."persona_id", "parola_di_ricerca"."casa_id", "parola_di_ricerca"."societa_id") = 1);--> statement-breakpoint
-- Scritto a mano da qui in giù (drizzle-kit non descrive le funzioni né i trigger), come la migrazione 0010.
-- La società nella ricerca dell'operatore (pezzo 2-bis, sessione 2-bis b; proposta 4 del ticket
-- .scratch/casa-di-una-societa/01-revisione-societa.md): si trova con una parola della ragione sociale, e la forma
-- («S.r.l.», «srl», «S.p.A.»…) si scrive o no. Per questo la forma non è fra le parole salvate, e la stessa funzione la
-- toglie dal testo cercato (src/lavoro/persone.server.ts): le due parti non possono andare per conto loro.
-- La forma è una sigla intera, con le lettere attaccate o separate da punti e spazi, fra due non-lettere: «Sassi» e
-- «Spazio» restano come sono.
CREATE FUNCTION senza_la_forma(testo text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT regexp_replace(
    testo_di_ricerca(testo),
    '(^|[^a-z0-9])(s[. ]{0,2}r[. ]{0,2}l([. ]{0,2}s)?|s[. ]{0,2}p[. ]{0,2}a|s[. ]{0,2}a[. ]{0,2}p[. ]{0,2}a|s[. ]{0,2}a[. ]{0,2}s|s[. ]{0,2}n[. ]{0,2}c|s[. ]{0,2}s|s[. ]{0,2}c[. ]{0,2}a[. ]{0,2}r[. ]{0,2}l|s[. ]{0,2}c[. ]{0,2}r[. ]{0,2}l)(?=[^a-z0-9]|$)',
    '\1 ',
    'g'
  )
$$;
--> statement-breakpoint
-- Le parole si riscrivono quando una società nasce o cambia ragione sociale.
CREATE FUNCTION parole_della_societa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM parola_di_ricerca WHERE societa_id = NEW.id;
  INSERT INTO parola_di_ricerca (parola, societa_id)
    SELECT p, NEW.id FROM parole_di_ricerca(senza_la_forma(NEW.ragione_sociale)) AS p;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER parole_della_societa AFTER INSERT OR UPDATE OF ragione_sociale ON societa
  FOR EACH ROW EXECUTE FUNCTION parole_della_societa();
--> statement-breakpoint
-- Le società che ci sono già.
INSERT INTO parola_di_ricerca (parola, societa_id)
  SELECT p, societa.id FROM societa, parole_di_ricerca(senza_la_forma(societa.ragione_sociale)) AS p;
