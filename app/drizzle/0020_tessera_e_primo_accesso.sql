CREATE TABLE "collegamento_di_primo_accesso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"impronta" text NOT NULL,
	"scade_il" timestamp with time zone NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tessera" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"adesione_id" uuid NOT NULL,
	"codice" text NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tessera_codice_forma" CHECK ("tessera"."codice" ~ '^EE-[0-9]{4}-[0-9]{2}$')
);
--> statement-breakpoint
ALTER TABLE "account" ADD COLUMN "benvenuto_visto_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "collegamento_di_primo_accesso" ADD CONSTRAINT "collegamento_di_primo_accesso_account_id_account_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."account"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tessera" ADD CONSTRAINT "tessera_adesione_id_adesione_id_fk" FOREIGN KEY ("adesione_id") REFERENCES "public"."adesione"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collegamento_di_primo_accesso_account_id_indice" ON "collegamento_di_primo_accesso" USING btree ("account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "collegamento_di_primo_accesso_impronta_unica" ON "collegamento_di_primo_accesso" USING btree ("impronta");--> statement-breakpoint
CREATE UNIQUE INDEX "tessera_una_per_adesione" ON "tessera" USING btree ("adesione_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tessera_codice_unico" ON "tessera" USING btree ("codice");--> statement-breakpoint
-- Da qui in giù la migrazione è scritta a mano (pezzo 4, sessione 4b; ARCHITECTURE.md, «Esiti della sessione 4b»).
-- Il codice di una tessera: «EE-1234-56» con sei cifre casuali, mai in fila. Le cifre vengono dai primi 48 bit, tutti
-- casuali, di un identificativo di PostgreSQL. Non è un segreto: serve a farsi trovare in agenzia e non apre niente.
CREATE FUNCTION codice_della_tessera() RETURNS text LANGUAGE sql VOLATILE AS $$
  SELECT 'EE-' || left(cifre, 4) || '-' || right(cifre, 2)
  FROM (SELECT lpad((('x' || left(replace(gen_random_uuid()::text, '-', ''), 12))::bit(48)::bigint % 1000000)::text, 6, '0') AS cifre) c;
$$;
--> statement-breakpoint
-- La tessera di un'adesione. Se il caso ridà un codice già dato si riprova; l'indice unico decide anche fra due adesioni
-- firmate nello stesso momento. Dopo 200 codici tutti presi è un errore chiaro, mai un giro senza fine.
CREATE FUNCTION crea_la_tessera(adesione uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  FOR tentativo IN 1..200 LOOP
    INSERT INTO tessera (adesione_id, codice) VALUES (adesione, codice_della_tessera()) ON CONFLICT (codice) DO NOTHING;
    IF FOUND THEN RETURN; END IF;
  END LOOP;
  RAISE EXCEPTION 'Nessun codice libero per la tessera' USING ERRCODE = 'check_violation', CONSTRAINT = 'tessera_senza_codici_liberi';
END;
$$;
--> statement-breakpoint
-- La tessera nasce con l'adesione, nella stessa istruzione: da ogni strada, e se una delle due non riesce non resta
-- nessuna delle due.
CREATE FUNCTION tessera_con_l_adesione() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM crea_la_tessera(NEW.id);
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER adesione_con_la_tessera AFTER INSERT ON adesione
  FOR EACH ROW EXECUTE FUNCTION tessera_con_l_adesione();
--> statement-breakpoint
-- Le adesioni già firmate hanno la loro tessera da subito (scelta dell'agente H).
SELECT crea_la_tessera(id) FROM adesione;
--> statement-breakpoint
-- Il codice non cambia e non torna libero.
CREATE TRIGGER tessera_conservata BEFORE UPDATE OR DELETE ON tessera
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- I collegamenti «manca un passo» si spengono da soli (scelta dell'agente J): al primo accesso riuscito, quando ƎE ferma
-- l'accesso e quando cambia un recapito. Nella stessa transazione del cambio, da qualunque strada arrivi.
CREATE FUNCTION spegni_i_collegamenti() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM collegamento_di_primo_accesso WHERE account_id = NEW.id;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER account_spegne_i_collegamenti AFTER UPDATE OF ultimo_accesso, fermato_il, email, cellulare ON account
  FOR EACH ROW WHEN (
    (OLD.ultimo_accesso, OLD.fermato_il, OLD.email, OLD.cellulare) IS DISTINCT FROM (NEW.ultimo_accesso, NEW.fermato_il, NEW.email, NEW.cellulare)
  )
  EXECUTE FUNCTION spegni_i_collegamenti();
