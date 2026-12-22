-- L'incasso al banco (pezzo 5, sessione 5b; ARCHITECTURE.md, «Esiti della sessione 5b»; scelte dell'agente A–G del ticket
-- .scratch/luca-paga-in-agenzia/01-revisione-incasso-ricevuta.md): l'incasso, le sue parti per mese, la ricevuta numerata e
-- il contatore dei numeri. Solo aggiunte. Le parti generate vengono da src/db/schema.ts; le regole in fondo sono scritte a mano.
CREATE TABLE "incasso" (
	"id" uuid PRIMARY KEY NOT NULL,
	"locazione_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"persona_id" uuid,
	"societa_id" uuid,
	"giorno" date NOT NULL,
	"importo" integer NOT NULL,
	"mezzo" text NOT NULL,
	"fonte" text NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"registrato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "incasso_di_una_persona_o_di_una_societa" CHECK (("incasso"."persona_id" is null) <> ("incasso"."societa_id" is null)),
	CONSTRAINT "incasso_importo" CHECK ("incasso"."importo" > 0),
	CONSTRAINT "incasso_mezzo" CHECK ("incasso"."mezzo" in ('contanti')),
	CONSTRAINT "incasso_fonte" CHECK ("incasso"."fonte" in ('banco'))
);
--> statement-breakpoint
CREATE TABLE "parte_dell_incasso" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incasso_id" uuid NOT NULL,
	"canone_del_mese_id" uuid NOT NULL,
	"importo" integer NOT NULL,
	CONSTRAINT "parte_dell_incasso_importo" CHECK ("parte_dell_incasso"."importo" > 0)
);
--> statement-breakpoint
CREATE TABLE "ricevuta" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"incasso_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"anno" integer NOT NULL,
	"numero" integer NOT NULL,
	CONSTRAINT "ricevuta_numero" CHECK ("ricevuta"."numero" >= 1)
);
--> statement-breakpoint
CREATE TABLE "serie_delle_ricevute" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"anno" integer NOT NULL,
	"ultimo" integer NOT NULL,
	CONSTRAINT "serie_delle_ricevute_ultimo" CHECK ("serie_delle_ricevute"."ultimo" >= 1)
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "incasso_id" uuid;--> statement-breakpoint
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_locazione_della_stessa_agenzia" FOREIGN KEY ("locazione_id","agenzia_id") REFERENCES "public"."locazione"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ADD CONSTRAINT "parte_dell_incasso_incasso_id_incasso_id_fk" FOREIGN KEY ("incasso_id") REFERENCES "public"."incasso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ADD CONSTRAINT "parte_dell_incasso_canone_del_mese_id_canone_del_mese_id_fk" FOREIGN KEY ("canone_del_mese_id") REFERENCES "public"."canone_del_mese"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_incasso_id_incasso_id_fk" FOREIGN KEY ("incasso_id") REFERENCES "public"."incasso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_agenzia_id_agenzia_id_fk" FOREIGN KEY ("agenzia_id") REFERENCES "public"."agenzia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "serie_delle_ricevute" ADD CONSTRAINT "serie_delle_ricevute_agenzia_id_agenzia_id_fk" FOREIGN KEY ("agenzia_id") REFERENCES "public"."agenzia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "incasso_persona_id_indice" ON "incasso" USING btree ("persona_id","agenzia_id","giorno");--> statement-breakpoint
CREATE INDEX "incasso_societa_id_indice" ON "incasso" USING btree ("societa_id","agenzia_id","giorno");--> statement-breakpoint
CREATE INDEX "incasso_locazione_id_indice" ON "incasso" USING btree ("locazione_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "incasso_da_lavoro_id_indice" ON "incasso" USING btree ("da_lavoro_id");--> statement-breakpoint
CREATE UNIQUE INDEX "parte_dell_incasso_una_per_mese" ON "parte_dell_incasso" USING btree ("incasso_id","canone_del_mese_id");--> statement-breakpoint
CREATE INDEX "parte_dell_incasso_canone_del_mese_id_indice" ON "parte_dell_incasso" USING btree ("canone_del_mese_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ricevuta_una_per_incasso" ON "ricevuta" USING btree ("incasso_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ricevuta_numero_unico" ON "ricevuta" USING btree ("agenzia_id","anno","numero");--> statement-breakpoint
CREATE UNIQUE INDEX "serie_delle_ricevute_una_per_anno" ON "serie_delle_ricevute" USING btree ("agenzia_id","anno");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_incasso_id_incasso_id_fk" FOREIGN KEY ("incasso_id") REFERENCES "public"."incasso"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_incasso_id_indice" ON "fatto" USING btree ("incasso_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata')
        and ("fatto"."versione_del_canone_id" is null) = ("fatto"."tipo" <> 'canone-corretto')
        and ("fatto"."incasso_id" is null) = ("fatto"."tipo" <> 'incasso-registrato') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata', 'account-creato', 'uscita-da-tutti')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" in ('casa-creata', 'casa-attivata') and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('proprietario-aggiunto', 'incarico-firmato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('inquilino-aggiunto', 'dove-si-paga-consegnato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'canone' and "fatto"."tipo" in ('canone-corretto', 'incasso-registrato') and "fatto"."locazione_id" is not null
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
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)));
--> statement-breakpoint
-- Entro quando si paga un mese, quanto è dovuto e quanto è già arrivato. Il dovuto si legge solo dall'ultima versione del
-- mese (migrazione 0023). Da qui «pagato», «pagato in parte» e «da pagare»: nessuno stato è scritto a mano.
CREATE FUNCTION conto_del_mese(di uuid) RETURNS TABLE (scadenza date, dovuto integer, pagato integer) LANGUAGE sql STABLE AS $$
  SELECT v.scadenza, v.canone + v.oneri,
    coalesce((SELECT sum(p.importo) FROM parte_dell_incasso p WHERE p.canone_del_mese_id = di), 0)::integer
  FROM versioni_del_mese(di) v ORDER BY v.posto DESC LIMIT 1
$$;
--> statement-breakpoint
-- I contanti che una persona o una società ha già dato in un giorno, su tutte le sue case (PRODUCT.md §10.3, D14).
CREATE FUNCTION contanti_del_giorno(la_persona uuid, la_societa uuid, quel_giorno date) RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT coalesce(sum(i.importo), 0)::integer FROM incasso i
  WHERE (i.persona_id = la_persona OR i.societa_id = la_societa) AND i.giorno = quel_giorno AND i.mezzo = 'contanti'
$$;
--> statement-breakpoint
-- Un incasso al banco: la casa è attiva, il suo incarico in vigore, firmato da tutti, dice «in agenzia», chi paga è un
-- inquilino di quel giorno (scelta G) e i suoi contanti della giornata restano sotto i 5.000 € (scelta E). Chi paga resta
-- bloccato fino alla conferma: due computer insieme non superano la soglia. La stessa soglia è in src/lavoro/incasso.ts.
CREATE FUNCTION incasso_valido() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM locazione l JOIN casa c ON c.id = l.casa_id JOIN inquilino x ON x.locazione_id = l.id
    WHERE l.id = NEW.locazione_id AND c.attiva_dal <= NEW.giorno
      AND (x.persona_id = NEW.persona_id OR x.societa_id = NEW.societa_id)
      AND x.dal <= NEW.giorno AND (x.al IS NULL OR x.al >= NEW.giorno)
      AND (SELECT i.dove_paga FROM incarico i WHERE i.casa_id = c.id ORDER BY i.versione DESC LIMIT 1) = 'agenzia'
      AND incarico_firmato_da_tutti(c.id, NEW.giorno)) THEN
    RAISE EXCEPTION 'In agenzia paga un inquilino di oggi, dove lo dice l''incarico firmato'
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
CREATE TRIGGER incasso_valido BEFORE INSERT ON incasso
  FOR EACH ROW EXECUTE FUNCTION incasso_valido();
--> statement-breakpoint
-- La terza difesa contro il doppio pagamento: le parti di un mese non superano mai il dovuto, nemmeno per chi scrive senza
-- passare dall'app. Il mese resta bloccato fino alla conferma: due scritture insieme si mettono in fila, e la seconda
-- rilegge ciò che la prima ha scritto. Il mese è della locazione dell'incasso.
CREATE FUNCTION parte_dell_incasso_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  conto record;
BEGIN
  PERFORM 1 FROM canone_del_mese k JOIN incasso i ON i.locazione_id = k.locazione_id
    WHERE k.id = NEW.canone_del_mese_id AND i.id = NEW.incasso_id FOR NO KEY UPDATE OF k;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Questo mese non è della locazione dell''incasso'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'parte_dell_incasso_valida';
  END IF;
  SELECT * INTO conto FROM conto_del_mese(NEW.canone_del_mese_id);
  IF conto.pagato + NEW.importo > conto.dovuto THEN
    RAISE EXCEPTION 'Le parti di un mese non superano il dovuto'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'parte_dell_incasso_entro_il_dovuto';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER parte_dell_incasso_valida BEFORE INSERT ON parte_dell_incasso
  FOR EACH ROW EXECUTE FUNCTION parte_dell_incasso_valida();
--> statement-breakpoint
-- Il numero della ricevuta (scelta C): agenzia e anno dall'incasso, il numero dalla riga contatore, che resta bloccata fino
-- alla conferma. Se la transazione torna indietro, torna indietro anche il numero. Chi inserisce non sceglie niente.
CREATE FUNCTION ricevuta_numerata() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT i.agenzia_id, extract(year FROM i.giorno) INTO NEW.agenzia_id, NEW.anno FROM incasso i WHERE i.id = NEW.incasso_id;
  INSERT INTO serie_delle_ricevute AS s (agenzia_id, anno, ultimo) VALUES (NEW.agenzia_id, NEW.anno, 1)
    ON CONFLICT (agenzia_id, anno) DO UPDATE SET ultimo = s.ultimo + 1
    RETURNING s.ultimo INTO NEW.numero;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER ricevuta_numerata BEFORE INSERT ON ricevuta
  FOR EACH ROW EXECUTE FUNCTION ricevuta_numerata();
--> statement-breakpoint
-- Alla conferma ogni incasso è intero: le parti fanno il totale al centesimo e la ricevuta c'è. Si controlla alla fine
-- della transazione, perché le righe nascono una dopo l'altra; vale anche per una parte aggiunta più tardi.
CREATE FUNCTION incasso_completo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME WHEN 'incasso' THEN to_jsonb(NEW) ->> 'id' ELSE to_jsonb(NEW) ->> 'incasso_id' END;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM incasso i JOIN ricevuta r ON r.incasso_id = i.id
    WHERE i.id = quale AND i.importo = (SELECT sum(p.importo) FROM parte_dell_incasso p WHERE p.incasso_id = i.id)) THEN
    RAISE EXCEPTION 'Le parti di un incasso fanno il suo totale, e la sua ricevuta c''è'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_completo';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER incasso_completo AFTER INSERT ON incasso
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION incasso_completo();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER incasso_completo AFTER INSERT ON parte_dell_incasso
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION incasso_completo();
--> statement-breakpoint
-- Incassi, parti e ricevute non cambiano e non si cancellano (PRODUCT.md §7; riga_conservata, migrazione 0017).
CREATE TRIGGER incasso_conservata BEFORE UPDATE OR DELETE ON incasso
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER parte_dell_incasso_conservata BEFORE UPDATE OR DELETE ON parte_dell_incasso
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER ricevuta_conservata BEFORE UPDATE OR DELETE ON ricevuta
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- Un mese già pagato non si corregge (PRODUCT.md §10.3, «Canone scritto male»). Uno pagato in parte sì, finché la cifra
-- corretta non è più bassa di quanto è già arrivato. La regola sta solo qui, e nell'anteprima della pagina
-- (siCorregge, in src/lavoro/correzione.ts).
CREATE FUNCTION mese_si_corregge(di uuid, cifra_nuova integer) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT c.pagato = 0 OR (c.pagato < c.dovuto AND cifra_nuova >= c.pagato) FROM conto_del_mese(di) c
$$;
--> statement-breakpoint
-- Come nella 0023, e in più: il mese si blocca, così una correzione e un incasso scritti insieme si mettono in fila, e uno
-- che non si corregge è rifiutato anche per chi scrive senza passare dall'app.
CREATE OR REPLACE FUNCTION mese_corretto_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  cifra_nuova integer;
BEGIN
  SELECT v.canone + v.oneri INTO cifra_nuova
  FROM canone_del_mese k JOIN versione_del_canone v ON v.locazione_id = k.locazione_id
  WHERE k.id = NEW.canone_del_mese_id AND v.id = NEW.versione_id FOR NO KEY UPDATE OF k;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Questa versione del canone è di un''altra locazione'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_corretto_valido';
  END IF;
  IF NOT mese_si_corregge(NEW.canone_del_mese_id, cifra_nuova) THEN
    RAISE EXCEPTION 'Un mese già pagato non si corregge'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_corretto_gia_pagato';
  END IF;
  RETURN NEW;
END;
$$;
