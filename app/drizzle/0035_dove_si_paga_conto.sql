-- Il conto su cui si paga (pezzo 7, sessione 7d; PRODUCT.md §12, 26/12/2026; ARCHITECTURE.md, «Esiti della sessione 7d»). Aggiunge e
-- non tocca nessuna riga già scritta: le consegne di «Dove si paga» restano com'erano, fatte in agenzia e senza un conto.
-- Scritto a mano: le due cifre di controllo di un IBAN (norma ISO 13616). Le prime quattro in fondo, le lettere come numeri da 10 a 35,
-- e il resto della divisione per 97 deve essere 1. Quelli italiani e di San Marino hanno 27 caratteri e la loro forma. La stessa
-- regola è in src/lavoro/iban.ts, che dice alla pagina che cosa correggere: una prova controlla che dicano lo stesso.
CREATE FUNCTION iban_valido(iban text) RETURNS boolean LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT CASE WHEN iban ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$' AND (iban !~ '^(IT|SM)' OR iban ~ '^..[0-9]{2}[A-Z][0-9]{10}[A-Z0-9]{12}$') THEN (
    SELECT string_agg(CASE WHEN c BETWEEN '0' AND '9' THEN c ELSE (ascii(c) - 55)::text END, '' ORDER BY i)::numeric % 97 = 1
    FROM string_to_table(substr(iban, 5) || substr(iban, 1, 4), NULL) WITH ORDINALITY AS lettere(c, i)
  ) ELSE false END
$$;
--> statement-breakpoint
CREATE TABLE "conto_bancario" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"persona_id" uuid,
	"societa_id" uuid,
	"numero" integer NOT NULL,
	"intestatario" text NOT NULL,
	"iban" text NOT NULL,
	"giorno" date NOT NULL,
	"verificato_con" text,
	"davanti_persona_id" uuid,
	"da_lavoro_id" uuid,
	"verifica" text,
	"scritto_da" text,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conto_bancario_id_agenzia_unica" UNIQUE("id","agenzia_id"),
	CONSTRAINT "conto_bancario_iban" CHECK (iban_valido("conto_bancario"."iban")),
	CONSTRAINT "conto_bancario_intestatario" CHECK (length(btrim("conto_bancario"."intestatario")) between 2 and 100 and "conto_bancario"."numero" > 0),
	CONSTRAINT "conto_bancario_verificato" CHECK (case when num_nonnulls("conto_bancario"."persona_id", "conto_bancario"."societa_id") = 1
          then coalesce("conto_bancario"."verificato_con", '') in ('foglio-della-banca', 'app-della-banca') and "conto_bancario"."davanti_persona_id" is not null and "conto_bancario"."da_lavoro_id" is not null
            and "conto_bancario"."davanti_persona_id" = coalesce("conto_bancario"."persona_id", "conto_bancario"."davanti_persona_id") and num_nonnulls("conto_bancario"."verifica", "conto_bancario"."scritto_da") = 0
          else num_nonnulls("conto_bancario"."persona_id", "conto_bancario"."societa_id", "conto_bancario"."verificato_con", "conto_bancario"."davanti_persona_id", "conto_bancario"."da_lavoro_id") = 0
            and length(btrim(coalesce("conto_bancario"."verifica", ''))) > 0 and length(btrim(coalesce("conto_bancario"."scritto_da", ''))) > 0 end)
);
--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_fonte";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_della_societa_completo";--> statement-breakpoint
DROP INDEX "dove_si_paga_uno_per_inquilino_e_versione";--> statement-breakpoint
ALTER TABLE "dove_si_paga" ADD COLUMN "conto_id" uuid;--> statement-breakpoint
ALTER TABLE "dove_si_paga" ADD COLUMN "come" text DEFAULT 'in-agenzia' NOT NULL;--> statement-breakpoint
-- Le righe già scritte sono state consegnate in agenzia; da qui in poi come è arrivato si dice sempre.
ALTER TABLE "dove_si_paga" ALTER COLUMN "come" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "informativa" ADD COLUMN "come" text DEFAULT 'in-agenzia' NOT NULL;--> statement-breakpoint
ALTER TABLE "informativa" ALTER COLUMN "come" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "conto_bancario" ADD CONSTRAINT "conto_bancario_agenzia_id_agenzia_id_fk" FOREIGN KEY ("agenzia_id") REFERENCES "public"."agenzia"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conto_bancario" ADD CONSTRAINT "conto_bancario_da_lavoro_id_account_di_lavoro_id_fk" FOREIGN KEY ("da_lavoro_id") REFERENCES "public"."account_di_lavoro"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conto_bancario" ADD CONSTRAINT "conto_bancario_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conto_bancario" ADD CONSTRAINT "conto_bancario_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conto_bancario" ADD CONSTRAINT "conto_bancario_davanti_della_stessa_agenzia" FOREIGN KEY ("davanti_persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conto_bancario_uno_per_volta" ON "conto_bancario" USING btree ("agenzia_id","persona_id","numero");--> statement-breakpoint
CREATE UNIQUE INDEX "conto_bancario_uno_per_volta_della_societa" ON "conto_bancario" USING btree ("agenzia_id","societa_id","numero");--> statement-breakpoint
CREATE UNIQUE INDEX "conto_bancario_uno_per_volta_di_ee" ON "conto_bancario" USING btree ("agenzia_id","numero") WHERE "conto_bancario"."persona_id" is null and "conto_bancario"."societa_id" is null;--> statement-breakpoint
CREATE INDEX "conto_bancario_davanti_persona_id_indice" ON "conto_bancario" USING btree ("davanti_persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "conto_bancario_da_lavoro_id_indice" ON "conto_bancario" USING btree ("da_lavoro_id");--> statement-breakpoint
ALTER TABLE "dove_si_paga" ADD CONSTRAINT "dove_si_paga_conto_della_stessa_agenzia" FOREIGN KEY ("conto_id","agenzia_id") REFERENCES "public"."conto_bancario"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dove_si_paga_conto_id_indice" ON "dove_si_paga" USING btree ("conto_id","agenzia_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dove_si_paga_uno_per_conto" ON "dove_si_paga" USING btree ("inquilino_id","incarico_id","conto_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dove_si_paga_uno_senza_conto" ON "dove_si_paga" USING btree ("inquilino_id","incarico_id") WHERE "dove_si_paga"."conto_id" is null;--> statement-breakpoint
ALTER TABLE "dove_si_paga" ADD CONSTRAINT "dove_si_paga_come" CHECK ("dove_si_paga"."come" in ('in-agenzia', 'raccomandata', 'a-mano'));--> statement-breakpoint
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
            and "fatto"."tipo" in ('societa-creata', 'ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata', 'conto-scritto', 'conto-cambiato')
            and "fatto"."societa_id" is not null and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null
            and "fatto"."rappresentante_id" is null)
        or ("fatto"."voce" = 'dati-della-societa' and "fatto"."tipo" in ('rappresentante-dal', 'rappresentante-fino-al')
            and "fatto"."societa_id" is not null and "fatto"."rappresentante_id" is not null
            and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null)
        or ("fatto"."voce" = 'dati-della-societa' and "fatto"."tipo" = 'adesione-firmata'
            and "fatto"."societa_id" is not null and "fatto"."rappresentante_id" is null
            and "fatto"."persona_id" is null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null)
        or ("fatto"."voce" = 'adesione-e-documento' and "fatto"."tipo" in ('adesione-firmata', 'informativa-consegnata', 'conto-scritto', 'conto-cambiato')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_fonte" CHECK ("fatto"."fonte" in ('piattaforma', 'banco', 'telefono', 'email', 'piano-carta')
        or ("fatto"."fonte" in ('raccomandata', 'a-mano') and "fatto"."tipo" in ('dove-si-paga-consegnato', 'informativa-consegnata')));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_della_societa_completo" CHECK ("fatto"."voce" <> 'dati-della-societa'
        or ("fatto"."tipo" in ('societa-creata', 'rappresentante-dal', 'rappresentante-fino-al', 'adesione-firmata', 'conto-scritto', 'conto-cambiato') and "fatto"."prima" is null and "fatto"."dopo" is null)
        or ("fatto"."tipo" in ('ragione-sociale-cambiata', 'partita-iva-cambiata', 'sede-cambiata')
            and "fatto"."prima" is not null and "fatto"."dopo" is not null and "fatto"."prima" <> "fatto"."dopo"));--> statement-breakpoint
ALTER TABLE "informativa" ADD CONSTRAINT "informativa_come" CHECK ("informativa"."come" in ('in-agenzia', 'raccomandata', 'a-mano', 'email'));--> statement-breakpoint
-- Scritto a mano. Il conto in vigore di una persona, di una società o, senza nessuno dei due, di ƎE: l'ultimo scritto.
CREATE FUNCTION conto_in_vigore(l_agenzia uuid, la_persona uuid, la_societa uuid) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN la_persona IS NOT NULL THEN (SELECT k.id FROM conto_bancario k WHERE k.agenzia_id = l_agenzia AND k.persona_id = la_persona ORDER BY k.numero DESC LIMIT 1)
    WHEN la_societa IS NOT NULL THEN (SELECT k.id FROM conto_bancario k WHERE k.agenzia_id = l_agenzia AND k.persona_id IS NULL AND k.societa_id = la_societa ORDER BY k.numero DESC LIMIT 1)
    ELSE (SELECT k.id FROM conto_bancario k WHERE k.agenzia_id = l_agenzia AND k.persona_id IS NULL AND k.societa_id IS NULL ORDER BY k.numero DESC LIMIT 1)
  END
$$;
--> statement-breakpoint
-- Il conto su cui paga chi abita in una casa, dall'ultima versione dell'incarico: di ƎE, o di chi riceve i soldi se quel giorno
-- possiede ancora la casa. Niente se si paga in agenzia, o se quel conto non è scritto.
CREATE FUNCTION conto_della_casa(la_casa uuid, il_giorno date) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT CASE i.dove_paga
    WHEN 'bonifico-ee' THEN conto_in_vigore(i.agenzia_id, NULL, NULL)
    WHEN 'bonifico-proprietario' THEN (
      SELECT conto_in_vigore(i.agenzia_id, p.persona_id, p.societa_id) FROM proprieta p
      WHERE p.casa_id = la_casa AND (p.persona_id = i.indicata_persona_id OR p.societa_id = i.indicata_societa_id)
        AND (p.al IS NULL OR p.al >= il_giorno) LIMIT 1)
  END
  FROM incarico i WHERE i.casa_id = la_casa ORDER BY i.versione DESC LIMIT 1
$$;
--> statement-breakpoint
-- Il conto di una società lo porta chi la rappresenta quel giorno; e un cambio non è di un giorno prima di quello che cambia.
CREATE FUNCTION conto_bancario_valido() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.persona_id IS NULL AND NEW.societa_id IS NOT NULL AND NEW.davanti_persona_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM rappresentante r WHERE r.societa_id = NEW.societa_id AND r.persona_id = NEW.davanti_persona_id
      AND r.dal <= NEW.giorno AND (r.al IS NULL OR r.al >= NEW.giorno)) THEN
    RAISE EXCEPTION 'Il conto di una società lo porta chi la rappresenta'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'conto_bancario_valido';
  END IF;
  IF NEW.giorno < (SELECT k.giorno FROM conto_bancario k WHERE k.id = conto_in_vigore(NEW.agenzia_id, NEW.persona_id, NEW.societa_id)) THEN
    RAISE EXCEPTION 'Un conto non cambia prima del giorno in cui è stato scritto'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'conto_bancario_valido';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER conto_bancario_valido BEFORE INSERT ON conto_bancario
  FOR EACH ROW EXECUTE FUNCTION conto_bancario_valido();
--> statement-breakpoint
CREATE TRIGGER conto_bancario_conservata BEFORE UPDATE OR DELETE ON conto_bancario
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- Come nella 0018, e in più: il conto scritto sul foglio è quello su cui si paga adesso, e il foglio non è di un giorno in cui quel
-- conto non c'era ancora. Se il conto cambia, una consegna già scritta resta vera, ma è di quello di prima: il foglio si riconsegna.
CREATE OR REPLACE FUNCTION dove_si_paga_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  la_casa uuid;
BEGIN
  SELECT l.casa_id INTO la_casa
  FROM inquilino x JOIN locazione l ON l.id = x.locazione_id
  WHERE x.id = NEW.inquilino_id AND x.agenzia_id = NEW.agenzia_id AND (x.al IS NULL OR x.al >= NEW.giorno);
  IF la_casa IS NOT NULL THEN
    PERFORM 1 FROM casa WHERE id = la_casa FOR SHARE;
  END IF;
  IF la_casa IS NULL
    OR NEW.incarico_id IS DISTINCT FROM (SELECT i.id FROM incarico i WHERE i.casa_id = la_casa ORDER BY i.versione DESC LIMIT 1)
    OR NOT incarico_firmato_da_tutti(la_casa, NEW.giorno) THEN
    RAISE EXCEPTION '«Dove si paga» viene dall''incarico in vigore, firmato da tutti i proprietari'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'dove_si_paga_valido';
  END IF;
  IF NEW.conto_id IS DISTINCT FROM conto_della_casa(la_casa, NEW.giorno)
    OR NEW.giorno < (SELECT k.giorno FROM conto_bancario k WHERE k.id = NEW.conto_id) THEN
    RAISE EXCEPTION '«Dove si paga» ha il conto su cui si paga adesso'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'dove_si_paga_conto';
  END IF;
  RETURN NEW;
END;
$$;
