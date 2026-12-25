-- La consegna con bonifico (pezzo 6, sessione 6e; ARCHITECTURE.md, «Esiti della sessione 6e»; scheda 4 e scelte A, E, F e G del
-- ticket .scratch/consegna-a-marta/01-revisione-consegna-ricevuto.md): la contabile, il «Ricevuto» di chi riceve e il cambio
-- della preferenza. Solo aggiunte: le consegne in contanti già registrate restano com'erano. Le parti generate vengono da
-- src/db/schema.ts; le regole in fondo sono scritte a mano.
CREATE TABLE "conferma_della_consegna" (
	"id" uuid PRIMARY KEY NOT NULL,
	"consegna_id" uuid NOT NULL,
	"persona_id" uuid NOT NULL,
	"rappresentante_id" uuid,
	"confermata_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "contabile_della_consegna" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"casa_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"da_lavoro_id" uuid NOT NULL,
	"caricata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"consegna_id" uuid,
	"contenuto" "bytea" NOT NULL,
	"impronta" text GENERATED ALWAYS AS (encode(sha256(contenuto), 'hex')) STORED NOT NULL,
	CONSTRAINT "contabile_peso" CHECK (octet_length("contabile_della_consegna"."contenuto") between 1 and 20971520)
);
--> statement-breakpoint
ALTER TABLE "consegna" DROP CONSTRAINT "consegna_mezzo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_chi_lo_fa";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_della_casa_senza_dettagli";--> statement-breakpoint
ALTER TABLE "file_della_ricevuta" DROP CONSTRAINT "file_della_ricevuta_tipo";--> statement-breakpoint
ALTER TABLE "ricevuta" ADD COLUMN "dati" jsonb;--> statement-breakpoint
ALTER TABLE "conferma_della_consegna" ADD CONSTRAINT "conferma_della_consegna_consegna_id_consegna_id_fk" FOREIGN KEY ("consegna_id") REFERENCES "public"."consegna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conferma_della_consegna" ADD CONSTRAINT "conferma_della_consegna_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conferma_della_consegna" ADD CONSTRAINT "conferma_della_consegna_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_della_consegna" ADD CONSTRAINT "contabile_della_consegna_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_della_consegna" ADD CONSTRAINT "contabile_della_consegna_consegna_id_consegna_id_fk" FOREIGN KEY ("consegna_id") REFERENCES "public"."consegna"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_della_consegna" ADD CONSTRAINT "contabile_casa_della_stessa_agenzia" FOREIGN KEY ("casa_id","agenzia_id") REFERENCES "public"."casa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conferma_una_per_consegna" ON "conferma_della_consegna" USING btree ("consegna_id");--> statement-breakpoint
CREATE INDEX "conferma_della_consegna_persona_id_indice" ON "conferma_della_consegna" USING btree ("persona_id");--> statement-breakpoint
CREATE INDEX "conferma_della_consegna_rappresentante_id_indice" ON "conferma_della_consegna" USING btree ("rappresentante_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contabile_una_per_consegna" ON "contabile_della_consegna" USING btree ("consegna_id");--> statement-breakpoint
CREATE INDEX "contabile_della_consegna_casa_id_indice" ON "contabile_della_consegna" USING btree ("casa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "contabile_della_consegna_da_lavoro_id_indice" ON "contabile_della_consegna" USING btree ("da_lavoro_id");--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_bonifico_senza_delega" CHECK ("consegna"."mezzo" = 'contanti' or "consegna"."delegato" is null);--> statement-breakpoint
ALTER TABLE "consegna" ADD CONSTRAINT "consegna_mezzo" CHECK ("consegna"."mezzo" in ('contanti', 'bonifico'));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_preferenza_completo" CHECK ("fatto"."tipo" <> 'preferenza-cambiata' or ("fatto"."dopo" is not null and "fatto"."dopo" in ('agenzia', 'bonifico')
        and coalesce("fatto"."prima", 'bonifico') in ('agenzia', 'bonifico') and "fatto"."prima" is distinct from "fatto"."dopo"));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata')
        and ("fatto"."versione_del_canone_id" is null) = ("fatto"."tipo" <> 'canone-corretto')
        and ("fatto"."incasso_id" is null) = ("fatto"."tipo" <> 'incasso-registrato')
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
        or ("fatto"."voce" = 'canone' and "fatto"."tipo" in ('canone-corretto', 'incasso-registrato', 'mese-aggiunto') and "fatto"."locazione_id" is not null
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
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_chi_lo_fa" CHECK (("fatto"."da_lavoro_id" is null) = ("fatto"."tipo" in ('uscita-da-tutti', 'consegna-ricevuta') or ("fatto"."tipo" = 'preferenza-cambiata' and "fatto"."fonte" = 'piattaforma')));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_casa_senza_dettagli" CHECK ("fatto"."voce" = 'accesso' or ("fatto"."motivo" is null and "fatto"."nota" is null and "fatto"."canale" is null
        and "fatto"."passkey_cancellate" is null and ("fatto"."voce" = 'dati-della-societa' or "fatto"."tipo" = 'preferenza-cambiata' or ("fatto"."prima" is null and "fatto"."dopo" is null))));--> statement-breakpoint
ALTER TABLE "file_della_ricevuta" ADD CONSTRAINT "file_della_ricevuta_tipo" CHECK ("file_della_ricevuta"."tipo" in ('foglio', 'pdf', 'confermata'));--> statement-breakpoint
ALTER TABLE "ricevuta" ADD CONSTRAINT "ricevuta_dati" CHECK ("ricevuta"."dati" is null or "ricevuta"."consegna_id" is not null);
--> statement-breakpoint
-- La contabile, come i file delle ricevute, è già compressa: PostgreSQL la tiene com'è, e se ne legge un pezzo per volta.
ALTER TABLE contabile_della_consegna ALTER COLUMN contenuto SET STORAGE EXTERNAL;
--> statement-breakpoint
-- Una contabile caricata non cambia; si lega alla sua consegna una volta sola, e da lì non si cancella (riga_conservata,
-- migrazione 0017). Quella mai usata la toglie il lavoro notturno.
CREATE TRIGGER contabile_della_consegna_conservata BEFORE UPDATE OF id, casa_id, agenzia_id, da_lavoro_id, caricata_il, contenuto ON contabile_della_consegna
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER contabile_della_consegna_usata BEFORE UPDATE OF consegna_id ON contabile_della_consegna
  FOR EACH ROW WHEN (OLD.consegna_id IS NOT NULL OR NEW.consegna_id IS NULL) EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
CREATE TRIGGER contabile_della_consegna_non_si_cancella BEFORE DELETE ON contabile_della_consegna
  FOR EACH ROW WHEN (OLD.consegna_id IS NOT NULL) EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- «Ricevuto» vale solo per un bonifico, e lo preme chi l'ha ricevuto: la persona a cui è andata la consegna o, per una società,
-- chi la rappresenta quel giorno (in Italia); chi riceve deve possedere ancora la casa. Chi riceve si legge dalla consegna e non
-- dall'incarico: se intanto è cambiato, la conferma è di chi ha avuto i soldi.
CREATE FUNCTION conferma_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quel_giorno date := (NEW.confermata_il AT TIME ZONE 'Europe/Rome')::date;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM consegna c
    WHERE c.id = NEW.consegna_id AND c.mezzo = 'bonifico' AND c.giorno <= quel_giorno
      AND ((c.persona_id = NEW.persona_id AND NEW.rappresentante_id IS NULL)
        OR EXISTS (SELECT 1 FROM rappresentante r WHERE r.id = NEW.rappresentante_id AND r.societa_id = c.societa_id AND r.persona_id = NEW.persona_id
          AND r.dal <= quel_giorno AND (r.al IS NULL OR r.al >= quel_giorno)))
      AND EXISTS (SELECT 1 FROM proprieta p WHERE p.casa_id = c.casa_id AND (p.persona_id = c.persona_id OR p.societa_id = c.societa_id)
        AND p.dal <= quel_giorno AND (p.al IS NULL OR p.al >= quel_giorno))) THEN
    RAISE EXCEPTION 'Conferma un bonifico solo chi l''ha ricevuto, finché possiede la casa'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'conferma_valida';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER conferma_valida BEFORE INSERT ON conferma_della_consegna
  FOR EACH ROW EXECUTE FUNCTION conferma_valida();
--> statement-breakpoint
CREATE TRIGGER conferma_della_consegna_conservata BEFORE UPDATE OR DELETE ON conferma_della_consegna
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- Come nella 0029, e in più: la contabile c'è se e solo se la consegna è con bonifico, ed è di quella casa; i dati della
-- ricevuta ci sono per rifarla alla conferma; e il PDF «confermata» c'è se e solo se chi riceve ha confermato.
CREATE OR REPLACE FUNCTION consegna_completa() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quale uuid := CASE TG_TABLE_NAME
    WHEN 'consegna' THEN to_jsonb(NEW) ->> 'id'
    WHEN 'contabile_della_consegna' THEN (SELECT b.consegna_id::text FROM contabile_della_consegna b WHERE b.id = NEW.id)
    WHEN 'file_della_ricevuta' THEN (SELECT r.consegna_id::text FROM ricevuta r WHERE r.id = (to_jsonb(NEW) ->> 'ricevuta_id')::uuid)
    ELSE to_jsonb(NEW) ->> 'consegna_id' END;
BEGIN
  IF TG_TABLE_NAME IN ('ricevuta', 'file_della_ricevuta', 'contabile_della_consegna') AND quale IS NULL THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM consegna c JOIN incarico i ON i.id = c.incarico_id JOIN ricevuta r ON r.consegna_id = c.id CROSS JOIN LATERAL (
      SELECT sum(p.incassato - p.compenso) AS netto, sum(p.compenso) AS compenso, sum(p.calcolato) AS calcolato
      FROM parte_della_consegna p WHERE p.consegna_id = c.id) p
    WHERE c.id = quale AND c.importo = p.netto AND (c.fattura IS NOT NULL) = (p.compenso > 0)
      AND (i.compenso_trattenuto OR p.compenso + p.calcolato = 0)
      AND (c.mezzo = 'bonifico') = EXISTS (SELECT 1 FROM contabile_della_consegna b WHERE b.consegna_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM contabile_della_consegna b WHERE b.consegna_id = c.id AND b.casa_id <> c.casa_id)
      AND (c.mezzo = 'bonifico') = (r.dati IS NOT NULL)
      AND (SELECT array_agg(f.tipo ORDER BY f.tipo) FROM file_della_ricevuta f WHERE f.ricevuta_id = r.id)
        = CASE WHEN EXISTS (SELECT 1 FROM conferma_della_consegna k WHERE k.consegna_id = c.id) THEN ARRAY['confermata', 'foglio', 'pdf'] ELSE ARRAY['foglio', 'pdf'] END
  ) OR EXISTS (
    SELECT 1 FROM (
      SELECT p.canone_del_mese_id AS mese, sum(p.importo) AS quanto FROM incasso x JOIN parte_dell_incasso p ON p.incasso_id = x.id
      WHERE x.consegna_id = quale GROUP BY p.canone_del_mese_id) a
      FULL JOIN (SELECT p.canone_del_mese_id AS mese, p.incassato AS quanto FROM parte_della_consegna p WHERE p.consegna_id = quale) b USING (mese)
    WHERE a.quanto IS DISTINCT FROM b.quanto) THEN
    RAISE EXCEPTION 'Una consegna fa, mese per mese, gli incassi consegnati meno il compenso, con la sua fattura; la sua ricevuta c''è, con i suoi file, e con il bonifico c''è la contabile'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'consegna_completa';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER consegna_completa AFTER INSERT OR UPDATE OF consegna_id ON contabile_della_consegna
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION consegna_completa();
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER consegna_completa AFTER INSERT ON conferma_della_consegna
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION consegna_completa();
