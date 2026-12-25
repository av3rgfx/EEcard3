CREATE TABLE "arrivo" (
	"id" uuid PRIMARY KEY NOT NULL,
	"locazione_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"persona_id" uuid,
	"societa_id" uuid,
	"rappresentante_id" uuid,
	"importo" integer NOT NULL,
	"fonte" text NOT NULL,
	"da_lavoro_id" uuid,
	"registrato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "arrivo_a_una_persona_o_a_una_societa" CHECK (("arrivo"."persona_id" is null) <> ("arrivo"."societa_id" is null)),
	CONSTRAINT "arrivo_importo" CHECK ("arrivo"."importo" > 0),
	CONSTRAINT "arrivo_fonte" CHECK ("arrivo"."fonte" in ('piattaforma', 'banco', 'telefono', 'email')),
	CONSTRAINT "arrivo_chi_lo_scrive" CHECK (("arrivo"."da_lavoro_id" is null) = ("arrivo"."fonte" = 'piattaforma')),
	CONSTRAINT "arrivo_chi_rappresenta_la_societa" CHECK (("arrivo"."rappresentante_id" is null) = ("arrivo"."societa_id" is null))
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_chi_lo_fa";--> statement-breakpoint
ALTER TABLE "incasso" DROP CONSTRAINT "incasso_mezzo";--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ALTER COLUMN "incasso_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "arrivo_id" uuid;--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ADD COLUMN "arrivo_id" uuid;--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ADD COLUMN "mancava" integer;--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_locazione_della_stessa_agenzia" FOREIGN KEY ("locazione_id","agenzia_id") REFERENCES "public"."locazione"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "arrivo_locazione_id_indice" ON "arrivo" USING btree ("locazione_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "arrivo_persona_id_indice" ON "arrivo" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "arrivo_societa_id_indice" ON "arrivo" USING btree ("societa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "arrivo_rappresentante_id_indice" ON "arrivo" USING btree ("rappresentante_id");--> statement-breakpoint
CREATE INDEX "arrivo_da_lavoro_id_indice" ON "arrivo" USING btree ("da_lavoro_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_arrivo_id_arrivo_id_fk" FOREIGN KEY ("arrivo_id") REFERENCES "public"."arrivo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ADD CONSTRAINT "parte_dell_incasso_arrivo_id_arrivo_id_fk" FOREIGN KEY ("arrivo_id") REFERENCES "public"."arrivo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_arrivo_id_indice" ON "fatto" USING btree ("arrivo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "parte_dell_arrivo_una_per_mese" ON "parte_dell_incasso" USING btree ("arrivo_id","canone_del_mese_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata')
        and ("fatto"."versione_del_canone_id" is null) = ("fatto"."tipo" <> 'canone-corretto')
        and ("fatto"."incasso_id" is null) = ("fatto"."tipo" <> 'incasso-registrato')
        and ("fatto"."arrivo_id" is null) = ("fatto"."tipo" <> 'arrivo-registrato')
        and ("fatto"."canone_del_mese_id" is null) = ("fatto"."tipo" <> 'mese-aggiunto')
        and ("fatto"."consegna_id" is null) = ("fatto"."tipo" not in ('consegna-registrata', 'consegna-ricevuta')) and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata', 'account-creato', 'uscita-da-tutti')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" in ('casa-creata', 'casa-attivata') and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('proprietario-aggiunto', 'incarico-firmato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('inquilino-aggiunto', 'dove-si-paga-consegnato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'canone' and "fatto"."tipo" in ('canone-corretto', 'incasso-registrato', 'arrivo-registrato', 'mese-aggiunto') and "fatto"."locazione_id" is not null
            and "fatto"."casa_id" is null and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'consegna' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null
            and (("fatto"."tipo" = 'consegna-registrata' and "fatto"."persona_id" is null)
              or ("fatto"."tipo" = 'consegna-ricevuta' and "fatto"."persona_id" is not null and "fatto"."fonte" = 'piattaforma')
              or ("fatto"."tipo" = 'preferenza-cambiata' and ("fatto"."persona_id" is null) = ("fatto"."fonte" <> 'piattaforma'))))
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
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_chi_lo_fa" CHECK (("fatto"."da_lavoro_id" is null) = ("fatto"."tipo" in ('uscita-da-tutti', 'consegna-ricevuta') or ("fatto"."tipo" in ('preferenza-cambiata', 'arrivo-registrato') and "fatto"."fonte" = 'piattaforma')));--> statement-breakpoint
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_mezzo" CHECK ("incasso"."mezzo" in ('contanti', 'bonifico'));--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ADD CONSTRAINT "parte_di_un_incasso_o_di_un_arrivo" CHECK (("parte_dell_incasso"."incasso_id" is null) <> ("parte_dell_incasso"."arrivo_id" is null));--> statement-breakpoint
ALTER TABLE "parte_dell_incasso" ADD CONSTRAINT "parte_dell_arrivo_con_la_cifra_vista" CHECK ("parte_dell_incasso"."arrivo_id" is null or "parte_dell_incasso"."mancava" is not null);--> statement-breakpoint
-- Da qui in giù scritto a mano (pezzo 7, sessione 7a; ARCHITECTURE.md, «Esiti della sessione 7a»).
-- In un mese i soldi di una casa possono essere arrivati a questa persona o società: era indicata, con «bonifico sul conto di
-- chi possiede», in una versione firmata dell'incarico valida in quel mese o dopo, e possiede ancora la casa. La leggono il
-- trigger e l'app: una regola sola.
-- Una versione vale dal giorno in cui è scritta qui, già firmata da tutti (0027): fino al giorno prima Connetto diceva di pagare
-- sul conto di prima, qualunque data abbiano le firme. Una firma aggiunta dopo non la fa ricominciare.
-- Chi ha comprato non conferma un mese finito prima che la casa fosse sua. Di chi c'era già quando la casa è diventata attiva non
-- si sa da quando la possiede («dal» è il giorno in cui è stato aggiunto qui): i mesi di prima li scrive ƎE, e valgono per lui.
CREATE FUNCTION puo_ricevere_il_canone(la_casa uuid, il_mese date, la_persona uuid, la_societa uuid, giorno date) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM incarico i JOIN proprieta p ON p.casa_id = i.casa_id AND (p.persona_id = i.indicata_persona_id OR p.societa_id = i.indicata_societa_id)
    WHERE i.casa_id = la_casa AND i.dove_paga = 'bonifico-proprietario' AND (i.indicata_persona_id = la_persona OR i.indicata_societa_id = la_societa)
      AND EXISTS (SELECT 1 FROM firma_dell_incarico f WHERE f.incarico_id = i.id)
      AND NOT EXISTS (
        SELECT 1 FROM incarico x WHERE x.casa_id = i.casa_id AND x.versione > i.versione
          AND (x.creato_il AT TIME ZONE 'Europe/Rome')::date <= il_mese)
      AND (p.dal < il_mese + interval '1 month' OR p.dal <= (SELECT c.attiva_dal FROM casa c WHERE c.id = la_casa))
      AND p.dal <= giorno AND (p.al IS NULL OR p.al >= giorno))
$$;
--> statement-breakpoint
-- Un arrivo: la casa è attiva il giorno in cui lo si scrive; per una società lo dice chi la rappresenta quel giorno, e la
-- società resta bloccata fino alla conferma. L'ordine dei blocchi è lo stesso dell'incasso: la casa (la blocca l'app), chi
-- riceve, il mese. A chi sono arrivati si controlla mese per mese, nella sua parte. Il giorno è quello di registrato_il, che
-- mette l'app: qui ci si fida, come per l'incasso.
CREATE FUNCTION arrivo_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quel_giorno date := (NEW.registrato_il AT TIME ZONE 'Europe/Rome')::date;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM locazione l JOIN casa c ON c.id = l.casa_id WHERE l.id = NEW.locazione_id AND c.attiva_dal <= quel_giorno) THEN
    RAISE EXCEPTION 'I soldi arrivati a chi possiede si scrivono per una casa attiva'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_valido';
  END IF;
  IF NEW.da_lavoro_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM account_di_lavoro d WHERE d.id = NEW.da_lavoro_id AND d.agenzia_id = NEW.agenzia_id) THEN
    RAISE EXCEPTION 'Lo scrive chi lavora nell''agenzia della casa'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_scritto_dalla_sua_agenzia';
  END IF;
  PERFORM 1 FROM societa WHERE id = NEW.societa_id FOR NO KEY UPDATE;
  IF NEW.societa_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM rappresentante r WHERE r.id = NEW.rappresentante_id AND r.societa_id = NEW.societa_id
      AND r.dal <= quel_giorno AND (r.al IS NULL OR r.al >= quel_giorno)) THEN
    RAISE EXCEPTION 'Per una società lo dice chi la rappresenta quel giorno'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_del_rappresentante_di_quel_giorno';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER arrivo_valido BEFORE INSERT ON arrivo
  FOR EACH ROW EXECUTE FUNCTION arrivo_valido();
--> statement-breakpoint
CREATE TRIGGER arrivo_conservata BEFORE UPDATE OR DELETE ON arrivo
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- Come nella 0024, e in più la parte può essere di un arrivo: lo stesso blocco del mese e lo stesso divieto di superare il
-- dovuto, per i due modi di pagare insieme. Di un arrivo si controllano anche a chi è andato e la cifra vista: quanto mancava un
-- momento prima, con il mese già bloccato. Se intanto il canone è stato corretto, o è arrivato altro, non passa.
CREATE OR REPLACE FUNCTION parte_dell_incasso_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  conto record;
BEGIN
  PERFORM 1 FROM canone_del_mese k
    WHERE k.id = NEW.canone_del_mese_id AND k.locazione_id = coalesce(
      (SELECT i.locazione_id FROM incasso i WHERE i.id = NEW.incasso_id), (SELECT a.locazione_id FROM arrivo a WHERE a.id = NEW.arrivo_id))
    FOR NO KEY UPDATE OF k;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Questo mese non è della locazione per cui sono arrivati i soldi'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'parte_dell_incasso_valida';
  END IF;
  SELECT * INTO conto FROM conto_del_mese(NEW.canone_del_mese_id);
  IF conto.pagato + NEW.importo > conto.dovuto THEN
    RAISE EXCEPTION 'Le parti di un mese non superano il dovuto'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'parte_dell_incasso_entro_il_dovuto';
  END IF;
  IF NEW.mancava <> conto.dovuto - conto.pagato THEN
    RAISE EXCEPTION 'Si conferma solo la cifra che si è vista: a questo mese mancano % centesimi, non %', conto.dovuto - conto.pagato, NEW.mancava
      USING ERRCODE = 'check_violation', CONSTRAINT = 'parte_con_la_cifra_vista';
  END IF;
  IF NEW.arrivo_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM arrivo a JOIN canone_del_mese k ON k.id = NEW.canone_del_mese_id JOIN locazione l ON l.id = k.locazione_id
    WHERE a.id = NEW.arrivo_id
      AND puo_ricevere_il_canone(l.casa_id, k.mese, a.persona_id, a.societa_id, (a.registrato_il AT TIME ZONE 'Europe/Rome')::date)) THEN
    RAISE EXCEPTION 'Quel mese il canone non andava sul conto di questa persona, o la casa non è più sua'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_a_chi_riceve_il_canone';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
-- Il blocco del mese serve solo a chi dopo rilegge i conti di adesso. Con «repeatable read» o «serializable» chi ha aspettato
-- conterebbe quelli di quando ha cominciato: pagherebbe due volte, o correggerebbe un canone già pagato. Si rifiuta. L'app usa
-- sempre l'isolamento normale.
CREATE FUNCTION conti_di_adesso() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('transaction_isolation') <> 'read committed' THEN
    RAISE EXCEPTION 'I soldi si scrivono leggendo i conti di adesso, non quelli di quando è cominciata la transazione'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'conti_di_adesso';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER conti_di_adesso BEFORE INSERT ON parte_dell_incasso
  FOR EACH STATEMENT EXECUTE FUNCTION conti_di_adesso();
--> statement-breakpoint
CREATE TRIGGER conti_di_adesso BEFORE INSERT ON mese_corretto
  FOR EACH STATEMENT EXECUTE FUNCTION conti_di_adesso();
--> statement-breakpoint
-- Alla conferma le parti di un arrivo fanno il suo totale, al centesimo. Vale anche per una parte aggiunta dopo.
CREATE FUNCTION arrivo_completo() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME WHEN 'arrivo' THEN to_jsonb(NEW) ->> 'id' ELSE to_jsonb(NEW) ->> 'arrivo_id' END;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM arrivo a WHERE a.id = quale AND a.importo = (SELECT sum(p.importo) FROM parte_dell_incasso p WHERE p.arrivo_id = a.id)) THEN
    RAISE EXCEPTION 'Le parti dei soldi arrivati a chi possiede fanno il loro totale'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_completo';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER arrivo_completo AFTER INSERT ON arrivo
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION arrivo_completo();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER arrivo_completo AFTER INSERT ON parte_dell_incasso
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.arrivo_id IS NOT NULL) EXECUTE FUNCTION arrivo_completo();
--> statement-breakpoint
-- La stessa funzione della 0029: guarda gli incassi, e le parti di un arrivo le lascia a quella qui sopra.
DROP TRIGGER incasso_completo ON parte_dell_incasso;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER incasso_completo AFTER INSERT ON parte_dell_incasso
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.incasso_id IS NOT NULL) EXECUTE FUNCTION incasso_completo();
--> statement-breakpoint
-- Come nella 0026, con due differenze. Il giorno dei soldi non è mai dopo quello in cui si registrano (registrato_il, che mette
-- l'app), anche al banco: prima lo si confrontava con sé stesso. E il mezzo «bonifico», che da questa migrazione ha il suo
-- posto nella tabella, si rifiuta finché non c'è la sua pagina (sessione 7b).
CREATE OR REPLACE FUNCTION incasso_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  segnato date := (NEW.registrato_il AT TIME ZONE 'Europe/Rome')::date;
  registrato date := CASE NEW.fonte WHEN 'piano-carta' THEN segnato ELSE NEW.giorno END;
BEGIN
  IF NEW.giorno > segnato THEN
    RAISE EXCEPTION 'Il giorno in cui sono arrivati i soldi non è nel futuro'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_giorno_del_foglio';
  END IF;
  IF NEW.mezzo <> 'contanti' THEN
    RAISE EXCEPTION 'In agenzia si incassa in contanti'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_mezzo';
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
