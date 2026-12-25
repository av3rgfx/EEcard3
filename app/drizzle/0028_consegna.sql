CREATE TABLE "consegna" (
	"id" uuid PRIMARY KEY NOT NULL,
	"casa_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"incarico_id" uuid NOT NULL,
	"persona_id" uuid,
	"societa_id" uuid,
	"rappresentante_id" uuid,
	"giorno" date NOT NULL,
	"importo" integer NOT NULL,
	"mezzo" text NOT NULL,
	"fattura" text,
	"delegato" text,
	"delega_del" date,
	"da_lavoro_id" uuid NOT NULL,
	"registrata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consegna_a_una_persona_o_a_una_societa" CHECK (("consegna"."persona_id" is null) <> ("consegna"."societa_id" is null)),
	CONSTRAINT "consegna_importo" CHECK ("consegna"."importo" > 0),
	CONSTRAINT "consegna_mezzo" CHECK ("consegna"."mezzo" in ('contanti')),
	CONSTRAINT "consegna_fattura" CHECK (length(btrim("consegna"."fattura")) between 1 and 40),
	CONSTRAINT "consegna_rappresentante" CHECK (("consegna"."societa_id" is null) = ("consegna"."rappresentante_id" is null)),
	CONSTRAINT "consegna_delega" CHECK (("consegna"."delegato" is null) = ("consegna"."delega_del" is null) and ("consegna"."delegato" is null or (length(btrim("consegna"."delegato")) between 3 and 120 and "consegna"."delega_del" <= "consegna"."giorno")))
);
--> statement-breakpoint
CREATE TABLE "parte_della_consegna" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"consegna_id" uuid NOT NULL,
	"canone_del_mese_id" uuid NOT NULL,
	"incassato" integer NOT NULL,
	"calcolato" integer NOT NULL,
	"compenso" integer NOT NULL,
	"motivo" text,
	CONSTRAINT "parte_della_consegna_importi" CHECK ("parte_della_consegna"."incassato" > 0 and "parte_della_consegna"."calcolato" between 0 and "parte_della_consegna"."incassato" and "parte_della_consegna"."compenso" between 0 and "parte_della_consegna"."incassato"),
	CONSTRAINT "parte_della_consegna_motivo" CHECK (("parte_della_consegna"."motivo" is null) = ("parte_della_consegna"."compenso" = "parte_della_consegna"."calcolato") and length(btrim("parte_della_consegna"."motivo")) between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "consegna_id" uuid;--> statement-breakpoint
ALTER TABLE "incasso" ADD COLUMN "consegna_id" uuid;--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_casa_della_stessa_agenzia" FOREIGN KEY ("casa_id","agenzia_id") REFERENCES "public"."casa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_incarico_della_stessa_agenzia" FOREIGN KEY ("incarico_id","agenzia_id") REFERENCES "public"."incarico"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parte_della_consegna" ADD CONSTRAINT "parte_della_consegna_consegna_id_consegna_id_fk" FOREIGN KEY ("consegna_id") REFERENCES "public"."consegna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parte_della_consegna" ADD CONSTRAINT "parte_della_consegna_canone_del_mese_id_canone_del_mese_id_fk" FOREIGN KEY ("canone_del_mese_id") REFERENCES "public"."canone_del_mese"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "consegna_casa_id_indice" ON "consegna" USING btree ("casa_id","agenzia_id","giorno");--> statement-breakpoint
CREATE INDEX "consegna_incarico_id_indice" ON "consegna" USING btree ("incarico_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "consegna_persona_id_indice" ON "consegna" USING btree ("persona_id","agenzia_id","giorno");--> statement-breakpoint
CREATE INDEX "consegna_societa_id_indice" ON "consegna" USING btree ("societa_id","agenzia_id","giorno");--> statement-breakpoint
CREATE INDEX "consegna_rappresentante_id_indice" ON "consegna" USING btree ("rappresentante_id");--> statement-breakpoint
CREATE INDEX "consegna_da_lavoro_id_indice" ON "consegna" USING btree ("da_lavoro_id");--> statement-breakpoint
CREATE UNIQUE INDEX "parte_della_consegna_una_per_mese" ON "parte_della_consegna" USING btree ("consegna_id","canone_del_mese_id");--> statement-breakpoint
CREATE INDEX "parte_della_consegna_canone_del_mese_id_indice" ON "parte_della_consegna" USING btree ("canone_del_mese_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_consegna_id_consegna_id_fk" FOREIGN KEY ("consegna_id") REFERENCES "public"."consegna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "incasso" ADD CONSTRAINT "incasso_consegna_id_consegna_id_fk" FOREIGN KEY ("consegna_id") REFERENCES "public"."consegna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_consegna_id_indice" ON "fatto" USING btree ("consegna_id");--> statement-breakpoint
CREATE INDEX "incasso_consegna_id_indice" ON "incasso" USING btree ("consegna_id");--> statement-breakpoint
CREATE INDEX "incasso_da_consegnare_indice" ON "incasso" USING btree ("agenzia_id","locazione_id") WHERE "incasso"."consegna_id" is null;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata')
        and ("fatto"."versione_del_canone_id" is null) = ("fatto"."tipo" <> 'canone-corretto')
        and ("fatto"."incasso_id" is null) = ("fatto"."tipo" <> 'incasso-registrato')
        and ("fatto"."canone_del_mese_id" is null) = ("fatto"."tipo" <> 'mese-aggiunto')
        and ("fatto"."consegna_id" is null) = ("fatto"."tipo" <> 'consegna-registrata') and (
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
        or ("fatto"."voce" = 'consegna' and "fatto"."tipo" = 'consegna-registrata' and "fatto"."casa_id" is not null
            and "fatto"."locazione_id" is null and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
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
-- Scritto a mano (pezzo 6, sessione 6b; ARCHITECTURE.md, «Esiti della sessione 6b»). I contanti che una persona o una
-- società ha già ritirato in un giorno, su tutte le sue case, al netto del compenso (scelta C). Con la delega conta chi
-- l'ha data.
CREATE FUNCTION contanti_consegnati(la_persona uuid, la_societa uuid, quel_giorno date) RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT coalesce(sum(c.importo), 0)::integer FROM consegna c
  WHERE (c.persona_id = la_persona OR c.societa_id = la_societa) AND c.giorno = quel_giorno AND c.mezzo = 'contanti'
$$;
--> statement-breakpoint
-- Il giorno in cui una delega è già servita, o null: vale per un ritiro solo (proposta 9). La stessa delega è data dalla
-- stessa persona o società, allo stesso nome e con la stessa data; il nome si confronta come nella ricerca, senza badare a
-- maiuscole, accenti e ordine. Nella stessa visita, cioè nello stesso giorno, vale anche per un'altra casa: ogni casa ha la
-- sua consegna (scelta B), ma il ritiro è uno.
CREATE FUNCTION delega_gia_usata(la_persona uuid, la_societa uuid, il_delegato text, del date, la_casa uuid, quel_giorno date) RETURNS date LANGUAGE sql STABLE AS $$
  SELECT c.giorno FROM consegna c
  WHERE (c.persona_id = la_persona OR c.societa_id = la_societa) AND c.delega_del = del
    AND ARRAY(SELECT p FROM parole_di_ricerca(c.delegato) p ORDER BY p) = ARRAY(SELECT p FROM parole_di_ricerca(il_delegato) p ORDER BY p)
    AND (c.casa_id = la_casa OR c.giorno <> quel_giorno)
  ORDER BY c.giorno DESC LIMIT 1
$$;
--> statement-breakpoint
-- Una consegna al banco: la casa è attiva, vale la versione in vigore del suo incarico, firmata da tutti, e riceve la
-- persona o la società indicata lì, che la possiede ancora quel giorno; se il compenso si trattiene c'è la regola (scelta
-- K). Per una società c'è chi la rappresenta quel giorno, e la delega è sua. Chi riceve resta bloccato fino alla conferma:
-- due computer insieme non superano la soglia dei contanti e non usano due volte la stessa delega. La soglia è la stessa di
-- src/lavoro/incasso.ts.
CREATE FUNCTION consegna_valida() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM incarico i JOIN casa c ON c.id = i.casa_id
    WHERE i.id = NEW.incarico_id AND c.id = NEW.casa_id AND c.attiva_dal <= NEW.giorno
      AND NOT EXISTS (SELECT 1 FROM incarico x WHERE x.casa_id = i.casa_id AND x.versione > i.versione)
      AND incarico_firmato_da_tutti(c.id, NEW.giorno)
      AND i.dove_paga <> 'bonifico-proprietario'
      AND (i.indicata_persona_id = NEW.persona_id OR i.indicata_societa_id = NEW.societa_id)
      AND (NOT i.compenso_trattenuto OR (i.compenso_come IS NOT NULL AND i.compenso_valore IS NOT NULL AND i.compenso_iva IS NOT NULL))
      AND EXISTS (SELECT 1 FROM proprieta p WHERE p.casa_id = c.id AND (p.persona_id = NEW.persona_id OR p.societa_id = NEW.societa_id)
        AND p.dal <= NEW.giorno AND (p.al IS NULL OR p.al >= NEW.giorno))) THEN
    RAISE EXCEPTION 'Si consegna a chi è indicato nell''incarico in vigore, firmato da tutti e con la regola del compenso'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'consegna_valida';
  END IF;
  PERFORM 1 FROM persona WHERE id = NEW.persona_id FOR NO KEY UPDATE;
  PERFORM 1 FROM societa WHERE id = NEW.societa_id FOR NO KEY UPDATE;
  IF NEW.societa_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM rappresentante r WHERE r.id = NEW.rappresentante_id AND r.societa_id = NEW.societa_id
      AND r.dal <= NEW.giorno AND (r.al IS NULL OR r.al >= NEW.giorno) AND (NEW.delega_del IS NULL OR NEW.delega_del >= r.dal)) THEN
    RAISE EXCEPTION 'Per una società ritira chi la rappresenta quel giorno, o chi ha la sua delega'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'consegna_del_rappresentante_di_quel_giorno';
  END IF;
  IF NEW.delegato IS NOT NULL AND delega_gia_usata(NEW.persona_id, NEW.societa_id, NEW.delegato, NEW.delega_del, NEW.casa_id, NEW.giorno) IS NOT NULL THEN
    RAISE EXCEPTION 'Una delega vale per un ritiro solo'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'consegna_delega_usata';
  END IF;
  IF NEW.mezzo = 'contanti' AND contanti_consegnati(NEW.persona_id, NEW.societa_id, NEW.giorno) + NEW.importo >= 500000 THEN
    RAISE EXCEPTION 'Da 5.000 euro in su, sommati nella giornata, niente contanti'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'consegna_contanti_del_giorno';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER consegna_valida BEFORE INSERT ON consegna
  FOR EACH ROW EXECUTE FUNCTION consegna_valida();
--> statement-breakpoint
-- La terza difesa contro la doppia consegna: un incasso si segna «consegnato» una volta sola, con una consegna della sua
-- casa, dal giorno in cui è arrivato; nient'altro di un incasso cambia, e non si cancella. Due scritture insieme si mettono
-- in fila sulla riga dell'incasso, e la seconda la trova già consegnata. Un incasso nasce sempre da consegnare.
DROP TRIGGER incasso_conservata ON incasso;
--> statement-breakpoint
CREATE FUNCTION incasso_conservata() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'UPDATE' OR OLD.consegna_id IS NOT NULL OR NEW.consegna_id IS NULL
    OR to_jsonb(NEW) - 'consegna_id' <> to_jsonb(OLD) - 'consegna_id' THEN
    RAISE EXCEPTION 'Un incasso non cambia e non si cancella: si consegna, una volta sola'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_conservata';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM consegna c JOIN locazione l ON l.casa_id = c.casa_id
    WHERE c.id = NEW.consegna_id AND l.id = NEW.locazione_id AND c.giorno >= NEW.giorno) THEN
    RAISE EXCEPTION 'Un incasso si consegna con una consegna della sua casa, dal giorno in cui è arrivato'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'incasso_consegnato';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER incasso_conservata BEFORE UPDATE OR DELETE ON incasso
  FOR EACH ROW EXECUTE FUNCTION incasso_conservata();
--> statement-breakpoint
CREATE TRIGGER incasso_nasce_da_consegnare BEFORE INSERT ON incasso
  FOR EACH ROW WHEN (NEW.consegna_id IS NOT NULL) EXECUTE FUNCTION incasso_conservata();
--> statement-breakpoint
-- Alla conferma ogni consegna è intera: mese per mese le sue parti sono gli incassi consegnati con lei, l'importo è la
-- somma dei netti, e la fattura c'è se e solo se un compenso si trattiene. Se l'incarico non lo trattiene, il compenso è
-- zero. Si controlla alla fine della transazione; vale anche per una parte o un incasso aggiunti più tardi.
CREATE FUNCTION consegna_completa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME WHEN 'consegna' THEN to_jsonb(NEW) ->> 'id' ELSE to_jsonb(NEW) ->> 'consegna_id' END;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM consegna c JOIN incarico i ON i.id = c.incarico_id CROSS JOIN LATERAL (
      SELECT sum(p.incassato - p.compenso) AS netto, sum(p.compenso) AS compenso, sum(p.calcolato) AS calcolato
      FROM parte_della_consegna p WHERE p.consegna_id = c.id) p
    WHERE c.id = quale AND c.importo = p.netto AND (c.fattura IS NOT NULL) = (p.compenso > 0)
      AND (i.compenso_trattenuto OR p.compenso + p.calcolato = 0)
  ) OR EXISTS (
    SELECT 1 FROM (
      SELECT p.canone_del_mese_id AS mese, sum(p.importo) AS quanto FROM incasso x JOIN parte_dell_incasso p ON p.incasso_id = x.id
      WHERE x.consegna_id = quale GROUP BY p.canone_del_mese_id) a
      FULL JOIN (SELECT p.canone_del_mese_id AS mese, p.incassato AS quanto FROM parte_della_consegna p WHERE p.consegna_id = quale) b USING (mese)
    WHERE a.quanto IS DISTINCT FROM b.quanto) THEN
    RAISE EXCEPTION 'Una consegna fa, mese per mese, gli incassi consegnati meno il compenso, con la sua fattura'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'consegna_completa';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER consegna_completa AFTER INSERT ON consegna
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION consegna_completa();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER consegna_completa AFTER INSERT ON parte_della_consegna
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION consegna_completa();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER consegna_completa AFTER UPDATE OF consegna_id ON incasso
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION consegna_completa();
--> statement-breakpoint
-- Consegne e parti non cambiano e non si cancellano: il conto fatto non si rifà (riga_conservata, migrazione 0017).
CREATE TRIGGER consegna_conservata BEFORE UPDATE OR DELETE ON consegna
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER parte_della_consegna_conservata BEFORE UPDATE OR DELETE ON parte_della_consegna
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
