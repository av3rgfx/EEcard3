-- Il canone corretto (pezzo 5, sessione 5a; ARCHITECTURE.md, «Esiti della sessione 5a»): le versioni di canone, oneri e
-- giorno dopo una correzione, i mesi aperti per cui valgono e il fatto «canone-corretto». Solo aggiunte: la locazione, il
-- mese e le sue righe restano com'erano.
CREATE TABLE "mese_corretto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"canone_del_mese_id" uuid NOT NULL,
	"versione_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "versione_del_canone" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"locazione_id" uuid NOT NULL,
	"versione" integer NOT NULL,
	"canone" integer NOT NULL,
	"oneri" integer NOT NULL,
	"giorno_di_scadenza" integer NOT NULL,
	"motivo" text NOT NULL,
	"giorno" date NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"creata_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "versione_del_canone_numero" CHECK ("versione_del_canone"."versione" >= 2),
	CONSTRAINT "versione_del_canone_importi" CHECK ("versione_del_canone"."canone" > 0 and "versione_del_canone"."oneri" >= 0),
	CONSTRAINT "versione_del_canone_giorno_di_scadenza" CHECK ("versione_del_canone"."giorno_di_scadenza" between 1 and 31),
	CONSTRAINT "versione_del_canone_motivo" CHECK (length(btrim("versione_del_canone"."motivo")) between 1 and 200)
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" ADD COLUMN "versione_del_canone_id" uuid;--> statement-breakpoint
ALTER TABLE "mese_corretto" ADD CONSTRAINT "mese_corretto_canone_del_mese_id_canone_del_mese_id_fk" FOREIGN KEY ("canone_del_mese_id") REFERENCES "public"."canone_del_mese"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mese_corretto" ADD CONSTRAINT "mese_corretto_versione_id_versione_del_canone_id_fk" FOREIGN KEY ("versione_id") REFERENCES "public"."versione_del_canone"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versione_del_canone" ADD CONSTRAINT "versione_del_canone_locazione_id_locazione_id_fk" FOREIGN KEY ("locazione_id") REFERENCES "public"."locazione"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versione_del_canone" ADD CONSTRAINT "versione_del_canone_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mese_corretto_una_volta" ON "mese_corretto" USING btree ("canone_del_mese_id","versione_id");--> statement-breakpoint
CREATE INDEX "mese_corretto_versione_id_indice" ON "mese_corretto" USING btree ("versione_id");--> statement-breakpoint
CREATE UNIQUE INDEX "versione_del_canone_una_per_numero" ON "versione_del_canone" USING btree ("locazione_id","versione");--> statement-breakpoint
CREATE INDEX "versione_del_canone_da_lavoro_id_indice" ON "versione_del_canone" USING btree ("da_lavoro_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_versione_del_canone_id_versione_del_canone_id_fk" FOREIGN KEY ("versione_del_canone_id") REFERENCES "public"."versione_del_canone"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fatto_versione_del_canone_id_indice" ON "fatto" USING btree ("versione_del_canone_id");--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata')
        and ("fatto"."versione_del_canone_id" is null) = ("fatto"."tipo" <> 'canone-corretto') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata', 'account-creato', 'uscita-da-tutti')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" in ('casa-creata', 'casa-attivata') and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('proprietario-aggiunto', 'incarico-firmato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('inquilino-aggiunto', 'dove-si-paga-consegnato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'canone' and "fatto"."tipo" = 'canone-corretto' and "fatto"."locazione_id" is not null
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
-- Canone, oneri e giorno che valgono oggi per una locazione: l'ultima correzione, o i dati di partenza. Li leggono da qui
-- la scheda della casa, il lavoro notturno (src/notte/canoni.server.ts) e il mese d'inizio delle ricevute.
CREATE FUNCTION canone_in_vigore(di uuid) RETURNS TABLE (versione integer, canone integer, oneri integer, giorno_di_scadenza integer)
LANGUAGE sql STABLE AS $$
  SELECT coalesce(v.versione, 1), coalesce(v.canone, l.canone), coalesce(v.oneri, l.oneri), coalesce(v.giorno_di_scadenza, l.giorno_di_scadenza)
  FROM locazione l
    LEFT JOIN LATERAL (SELECT * FROM versione_del_canone x WHERE x.locazione_id = l.id ORDER BY x.versione DESC LIMIT 1) v ON true
  WHERE l.id = di
$$;
--> statement-breakpoint
-- La storia di un mese aperto: com'era quando si è aperto (posto 0), poi una riga per ogni correzione che lo riguarda. Vale
-- l'ultima. «corretto_il» è il giorno della correzione. Da qui il dovuto del mese per i clienti e, dalla 5b, per l'incasso.
CREATE FUNCTION versioni_del_mese(di uuid) RETURNS TABLE (posto integer, corretto_il date, scadenza date, canone integer, oneri integer)
LANGUAGE sql STABLE AS $$
  SELECT 0, NULL::date, k.scadenza,
    coalesce((SELECT r.importo FROM riga_del_canone r WHERE r.canone_del_mese_id = k.id AND r.voce = 'canone'), 0),
    coalesce((SELECT r.importo FROM riga_del_canone r WHERE r.canone_del_mese_id = k.id AND r.voce = 'oneri'), 0)
  FROM canone_del_mese k WHERE k.id = di
  UNION ALL
  SELECT v.versione, v.giorno, least(k.mese + v.giorno_di_scadenza - 1, (k.mese + interval '1 month')::date - 1), v.canone, v.oneri
  FROM mese_corretto c
    JOIN versione_del_canone v ON v.id = c.versione_id
    JOIN canone_del_mese k ON k.id = c.canone_del_mese_id
  WHERE c.canone_del_mese_id = di
$$;
--> statement-breakpoint
-- Una versione del canone e il mese che la usa non cambiano e non si cancellano (riga_conservata, migrazione 0017).
CREATE TRIGGER versione_del_canone_conservata BEFORE UPDATE OR DELETE ON versione_del_canone
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER mese_corretto_conservata BEFORE UPDATE OR DELETE ON mese_corretto
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- La versione 1: a casa attiva canone, oneri e giorno già scritti nella locazione non si riscrivono, nemmeno da un'altra
-- strada. Un dato ancora vuoto si riempie (sessione 4d), e prima dell'attivazione la locazione si cambia come sempre.
CREATE FUNCTION canone_di_partenza_conservato() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ((OLD.canone IS NOT NULL AND NEW.canone IS DISTINCT FROM OLD.canone)
      OR (OLD.oneri IS NOT NULL AND NEW.oneri IS DISTINCT FROM OLD.oneri)
      OR (OLD.giorno_di_scadenza IS NOT NULL AND NEW.giorno_di_scadenza IS DISTINCT FROM OLD.giorno_di_scadenza))
    AND EXISTS (SELECT 1 FROM casa WHERE casa.id = OLD.casa_id AND casa.attiva_dal IS NOT NULL) THEN
    RAISE EXCEPTION 'A casa attiva canone, oneri e giorno si correggono con una versione nuova'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'canone_di_partenza_conservato';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER canone_di_partenza_conservato BEFORE UPDATE OF canone, oneri, giorno_di_scadenza ON locazione
  FOR EACH ROW EXECUTE FUNCTION canone_di_partenza_conservato();
--> statement-breakpoint
-- Una versione vale solo per i mesi della sua locazione. Qui la sessione 5b, con le parti dell'incasso, rifiuta anche un
-- mese già pagato.
CREATE FUNCTION mese_corretto_valido() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM canone_del_mese k JOIN versione_del_canone v ON v.locazione_id = k.locazione_id
    WHERE k.id = NEW.canone_del_mese_id AND v.id = NEW.versione_id) THEN
    RAISE EXCEPTION 'Questa versione del canone è di un''altra locazione'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_corretto_valido';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER mese_corretto_valido BEFORE INSERT ON mese_corretto
  FOR EACH ROW EXECUTE FUNCTION mese_corretto_valido();
