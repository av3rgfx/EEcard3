-- Pezzo 2, sessione 2b: la casa nuova con le sue persone e la locazione in corso (ARCHITECTURE.md, «Esiti della sessione
-- 2b»). Generata da drizzle-kit e completata a mano: la funzione della chiave dell'indirizzo prima della colonna che la
-- usa, l'agenzia dei rapporti che ci sono già prima di renderla obbligatoria, i vincoli «unici» prima delle chiavi che li
-- usano, e in fondo i controlli delle date (scelta dell'agente G), che drizzle-kit non descrive.

-- L'indirizzo come lo confronta Connetto per non avere due volte la stessa casa: senza maiuscole, accenti, segni e spazi
-- in più; nel civico senza spazi e barre vicino a una lettera («14/A» è «14a»), ma con la barra fra due cifre («18/2»
-- non è «182»); nell'interno senza «int.» o «interno». La via resta intera: «Via Roma» e «Viale Roma» sono due strade.
-- Lo schema è scritto per intero: pg_dump e pg_restore lavorano con il search_path vuoto, e la colonna calcolata si
-- ricalcola mentre le case si ricaricano.
CREATE FUNCTION chiave_dell_indirizzo(via text, civico text, interno text, comune text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT concat_ws('|',
    btrim(regexp_replace(public.testo_di_ricerca(via), '[^a-z0-9]+', ' ', 'g')),
    replace(regexp_replace(btrim(regexp_replace(public.testo_di_ricerca(civico), '[^a-z0-9]+', ' ', 'g')), ' ?([a-z]+) ?', '\1', 'g'), ' ', '/'),
    regexp_replace(regexp_replace(public.testo_di_ricerca(interno), '^[^a-z0-9]*(interno|int)\y', ''), '[^a-z0-9]+', '', 'g'),
    btrim(regexp_replace(public.testo_di_ricerca(comune), '[^a-z0-9]+', ' ', 'g')))
$$;
--> statement-breakpoint
ALTER TABLE "inquilino" DROP CONSTRAINT "inquilino_al_dopo_dal";
--> statement-breakpoint
ALTER TABLE "locazione" DROP CONSTRAINT "locazione_al_dopo_dal";
--> statement-breakpoint
ALTER TABLE "inquilino" DROP CONSTRAINT "inquilino_locazione_id_locazione_id_fk";
--> statement-breakpoint
ALTER TABLE "inquilino" DROP CONSTRAINT "inquilino_persona_id_persona_id_fk";
--> statement-breakpoint
ALTER TABLE "locazione" DROP CONSTRAINT "locazione_casa_id_casa_id_fk";
--> statement-breakpoint
ALTER TABLE "proprieta" DROP CONSTRAINT "proprieta_casa_id_casa_id_fk";
--> statement-breakpoint
ALTER TABLE "proprieta" DROP CONSTRAINT "proprieta_persona_id_persona_id_fk";
--> statement-breakpoint
DROP INDEX "inquilino_locazione_id_indice";
--> statement-breakpoint
DROP INDEX "inquilino_persona_id_indice";
--> statement-breakpoint
DROP INDEX "locazione_casa_id_indice";
--> statement-breakpoint
DROP INDEX "proprieta_casa_id_indice";
--> statement-breakpoint
DROP INDEX "proprieta_persona_id_indice";
--> statement-breakpoint
ALTER TABLE "inquilino" ALTER COLUMN "dal" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "locazione" ALTER COLUMN "dal" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "casa" ADD COLUMN "chiave_dell_indirizzo" text GENERATED ALWAYS AS (chiave_dell_indirizzo(via, civico, interno, comune)) STORED NOT NULL;
--> statement-breakpoint
ALTER TABLE "casa" ADD COLUMN "attiva_dal" date;
--> statement-breakpoint
ALTER TABLE "inquilino" ADD COLUMN "agenzia_id" uuid;
--> statement-breakpoint
ALTER TABLE "inquilino" ADD COLUMN "creato_il" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "agenzia_id" uuid;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "tipo_di_contratto" text;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "stipula" date;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "durata_mesi" integer;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "canone" integer;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "oneri" integer;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "registro" text;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "registrazione" text;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "istat" integer;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "deposito" integer;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "deposito_presso" text;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "assicurazione" integer;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "assicurazione_mese" integer;
--> statement-breakpoint
ALTER TABLE "locazione" ADD COLUMN "creata_il" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
ALTER TABLE "proprieta" ADD COLUMN "agenzia_id" uuid;
--> statement-breakpoint
ALTER TABLE "proprieta" ADD COLUMN "regime_fiscale" text;
--> statement-breakpoint
ALTER TABLE "proprieta" ADD COLUMN "creato_il" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
-- I rapporti che ci sono già prendono l'agenzia della loro casa; quelli fra due agenzie diverse (non dovrebbero
-- essercene) fanno fallire la migrazione invece di restare.
UPDATE "proprieta" SET "agenzia_id" = c."agenzia_id" FROM "casa" c WHERE c."id" = "proprieta"."casa_id";
--> statement-breakpoint
UPDATE "locazione" SET "agenzia_id" = c."agenzia_id" FROM "casa" c WHERE c."id" = "locazione"."casa_id";
--> statement-breakpoint
UPDATE "inquilino" SET "agenzia_id" = l."agenzia_id" FROM "locazione" l WHERE l."id" = "inquilino"."locazione_id";
--> statement-breakpoint
ALTER TABLE "proprieta" ALTER COLUMN "agenzia_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "locazione" ALTER COLUMN "agenzia_id" SET NOT NULL;
--> statement-breakpoint
ALTER TABLE "inquilino" ALTER COLUMN "agenzia_id" SET NOT NULL;
--> statement-breakpoint
-- Le case che ci sono già erano tutte seguite da Connetto: attive dal primo giorno di un loro rapporto.
UPDATE "casa" SET "attiva_dal" = least("creata_il"::date,
  (SELECT min(r."dal") FROM "proprieta" r WHERE r."casa_id" = "casa"."id"),
  (SELECT min(l."dal") FROM "locazione" l WHERE l."casa_id" = "casa"."id"));
--> statement-breakpoint
ALTER TABLE "casa" ADD CONSTRAINT "casa_id_agenzia_unica" UNIQUE("id","agenzia_id");
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_id_agenzia_unica" UNIQUE("id","agenzia_id");
--> statement-breakpoint
ALTER TABLE "persona" ADD CONSTRAINT "persona_id_agenzia_unica" UNIQUE("id","agenzia_id");
--> statement-breakpoint
ALTER TABLE "inquilino" ADD CONSTRAINT "inquilino_locazione_della_stessa_agenzia" FOREIGN KEY ("locazione_id","agenzia_id") REFERENCES "public"."locazione"("id","agenzia_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "inquilino" ADD CONSTRAINT "inquilino_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_casa_della_stessa_agenzia" FOREIGN KEY ("casa_id","agenzia_id") REFERENCES "public"."casa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_casa_della_stessa_agenzia" FOREIGN KEY ("casa_id","agenzia_id") REFERENCES "public"."casa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "casa_indirizzo_unico" ON "casa" USING btree ("agenzia_id","chiave_dell_indirizzo");
--> statement-breakpoint
CREATE INDEX "casa_da_attivare_indice" ON "casa" USING btree ("agenzia_id","creata_il") WHERE "casa"."attiva_dal" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "inquilino_uno_per_locazione" ON "inquilino" USING btree ("locazione_id","persona_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "locazione_una_senza_decorrenza" ON "locazione" USING btree ("casa_id") WHERE "locazione"."dal" is null;
--> statement-breakpoint
CREATE UNIQUE INDEX "proprieta_una_in_corso" ON "proprieta" USING btree ("casa_id","persona_id") WHERE "proprieta"."al" is null;
--> statement-breakpoint
CREATE INDEX "inquilino_locazione_id_indice" ON "inquilino" USING btree ("locazione_id","agenzia_id");
--> statement-breakpoint
CREATE INDEX "inquilino_persona_id_indice" ON "inquilino" USING btree ("persona_id","agenzia_id");
--> statement-breakpoint
CREATE INDEX "locazione_casa_id_indice" ON "locazione" USING btree ("casa_id","agenzia_id");
--> statement-breakpoint
CREATE INDEX "proprieta_casa_id_indice" ON "proprieta" USING btree ("casa_id","agenzia_id");
--> statement-breakpoint
CREATE INDEX "proprieta_persona_id_indice" ON "proprieta" USING btree ("persona_id","agenzia_id");
--> statement-breakpoint
ALTER TABLE "inquilino" ADD CONSTRAINT "inquilino_al_dopo_dal" CHECK ("inquilino"."al" is null or ("inquilino"."dal" is not null and "inquilino"."al" >= "inquilino"."dal"));
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_tipo_di_contratto" CHECK ("locazione"."tipo_di_contratto" in ('4+4', '3+2', 'transitorio', 'studenti'));
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_importi" CHECK ("locazione"."canone" > 0 and "locazione"."oneri" >= 0 and "locazione"."deposito" >= 0 and "locazione"."assicurazione" > 0);
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_durata" CHECK ("locazione"."durata_mesi" between 1 and 600);
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_registro" CHECK ("locazione"."registro" in ('annuale', 'intera-durata'));
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_istat" CHECK ("locazione"."istat" between 0 and 100);
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_deposito_presso" CHECK ("locazione"."deposito_presso" is null or ("locazione"."deposito_presso" in ('proprietario', 'agenzia') and "locazione"."deposito" is not null and "locazione"."deposito" > 0));
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_assicurazione_mese" CHECK ("locazione"."assicurazione_mese" is null or ("locazione"."assicurazione_mese" between 1 and 12 and "locazione"."assicurazione" is not null));
--> statement-breakpoint
ALTER TABLE "locazione" ADD CONSTRAINT "locazione_al_dopo_dal" CHECK ("locazione"."al" is null or ("locazione"."dal" is not null and "locazione"."al" >= "locazione"."dal"));
--> statement-breakpoint
ALTER TABLE "proprieta" ADD CONSTRAINT "proprieta_regime_fiscale" CHECK ("proprieta"."regime_fiscale" in ('cedolare', 'ordinario'));
--> statement-breakpoint
-- Scelta dell'agente G: le date le controlla il database, alla fine della transazione (così un modulo può spostare
-- insieme la decorrenza e gli ingressi). Le scritture sulle locazioni di una casa passano una alla volta: il controllo
-- blocca la casa prima di guardare le altre locazioni, e due richieste insieme non possono passare tutte e due.
-- Un inquilino sta dentro le date della sua locazione; con la decorrenza o l'ingresso «da inserire» non c'è niente da
-- confrontare.
CREATE FUNCTION inquilino_dentro(i_dal date, i_al date, l_dal date, l_al date) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT NOT (
    (i_dal IS NOT NULL AND l_dal IS NOT NULL AND i_dal < l_dal)
    OR (l_al IS NOT NULL AND (i_al IS NULL OR i_al > l_al))
  )
$$;
--> statement-breakpoint
CREATE FUNCTION locazioni_separate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  adesso record;
BEGIN
  SELECT * INTO adesso FROM locazione WHERE id = NEW.id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  PERFORM 1 FROM casa WHERE id = adesso.casa_id FOR NO KEY UPDATE;
  IF adesso.dal IS NOT NULL AND EXISTS (
    SELECT 1 FROM locazione l
    WHERE l.casa_id = adesso.casa_id AND l.id <> adesso.id AND l.dal IS NOT NULL
      AND daterange(l.dal, l.al, '[]') && daterange(adesso.dal, adesso.al, '[]')
  ) THEN
    RAISE EXCEPTION 'Due locazioni della stessa casa si sovrappongono'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'locazioni_della_casa_separate';
  END IF;
  IF EXISTS (SELECT 1 FROM inquilino i WHERE i.locazione_id = adesso.id AND NOT inquilino_dentro(i.dal, i.al, adesso.dal, adesso.al)) THEN
    RAISE EXCEPTION 'Un inquilino è fuori dalle date della sua locazione'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'inquilino_dentro_la_locazione';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER locazioni_separate AFTER INSERT OR UPDATE OF casa_id, dal, al ON locazione
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION locazioni_separate();
--> statement-breakpoint
CREATE FUNCTION inquilino_dentro_la_locazione() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  adesso record;
  l record;
BEGIN
  SELECT * INTO adesso FROM inquilino WHERE id = NEW.id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT dal, al INTO l FROM locazione WHERE id = adesso.locazione_id FOR SHARE;
  IF FOUND AND NOT inquilino_dentro(adesso.dal, adesso.al, l.dal, l.al) THEN
    RAISE EXCEPTION 'Un inquilino è fuori dalle date della sua locazione'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'inquilino_dentro_la_locazione';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER inquilino_dentro_la_locazione AFTER INSERT OR UPDATE OF locazione_id, dal, al ON inquilino
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION inquilino_dentro_la_locazione();
