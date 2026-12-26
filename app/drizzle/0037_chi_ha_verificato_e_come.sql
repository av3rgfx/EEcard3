-- Chi ha verificato che i soldi sono arrivati a chi possiede, e su che cosa si è basato (pezzo 7, sessione 7f; PRODUCT.md §12,
-- 26/12/2026; ARCHITECTURE.md, «Esiti della sessione 7f»). Aggiunge e non tocca nessuna riga già scritta: gli arrivi scritti da ƎE prima
-- restano senza la base, perché nessuno la sa; quelli nuovi senza non passano (trigger qui sotto).
ALTER TABLE "arrivo" DROP CONSTRAINT "arrivo_fonte";--> statement-breakpoint
ALTER TABLE "arrivo" DROP CONSTRAINT "arrivo_chi_rappresenta_la_societa";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_fonte";--> statement-breakpoint
ALTER TABLE "arrivo" ADD COLUMN "base" text;--> statement-breakpoint
ALTER TABLE "arrivo" ADD COLUMN "accreditato_il" date;--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_base" CHECK ("arrivo"."base" in ('detto', 'estratto-conto'));--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_base_con_i_suoi_campi" CHECK (case "arrivo"."base"
        when 'detto' then "arrivo"."fonte" in ('banco', 'telefono', 'email')
        when 'estratto-conto' then "arrivo"."fonte" = 'estratto-conto' and "arrivo"."accreditato_il" is not null
        else "arrivo"."fonte" <> 'estratto-conto' and "arrivo"."accreditato_il" is null end);--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_fonte" CHECK ("arrivo"."fonte" in ('piattaforma', 'banco', 'telefono', 'email', 'estratto-conto'));--> statement-breakpoint
ALTER TABLE "arrivo" ADD CONSTRAINT "arrivo_chi_rappresenta_la_societa" CHECK (("arrivo"."rappresentante_id" is null) = ("arrivo"."societa_id" is null or "arrivo"."base" is not distinct from 'estratto-conto'));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_fonte" CHECK ("fatto"."fonte" in ('piattaforma', 'banco', 'telefono', 'email', 'piano-carta')
        or ("fatto"."fonte" in ('raccomandata', 'a-mano') and "fatto"."tipo" in ('dove-si-paga-consegnato', 'informativa-consegnata'))
        or ("fatto"."fonte" = 'estratto-conto' and "fatto"."tipo" = 'arrivo-registrato'));--> statement-breakpoint
-- Da qui in giù scritto a mano. Come nella 0033, e in più:
-- - ciò che scrive chi lavora in agenzia ha sempre la sua base;
-- - il giorno dell'accredito, quello che scrive la banca, non è dopo il giorno in cui si scrive, a Roma, né di un anno prima o più: la
--   stessa regola del giorno di un bonifico a ƎE nell'app (GIORNI_INDIETRO, src/lavoro/bonifico.ts), qui anche nel database;
-- - il rappresentante della società serve quando l'ha detto lui: chi guarda l'estratto conto non ne ha bisogno.
CREATE OR REPLACE FUNCTION arrivo_valido() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF NEW.da_lavoro_id IS NOT NULL AND NEW.base IS NULL THEN
    RAISE EXCEPTION 'Chi scrive al posto di chi ha ricevuto i soldi dice su che cosa si è basato'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_con_la_sua_base';
  END IF;
  IF NEW.accreditato_il > quel_giorno OR NEW.accreditato_il < quel_giorno - 364 THEN
    RAISE EXCEPTION 'Il giorno dell''accredito non è nel futuro, né di un anno fa o più'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_giorno_dell_accredito';
  END IF;
  PERFORM 1 FROM societa WHERE id = NEW.societa_id FOR NO KEY UPDATE;
  IF NEW.societa_id IS NOT NULL AND NEW.base IS DISTINCT FROM 'estratto-conto' AND NOT EXISTS (
    SELECT 1 FROM rappresentante r WHERE r.id = NEW.rappresentante_id AND r.societa_id = NEW.societa_id
      AND r.dal <= quel_giorno AND (r.al IS NULL OR r.al >= quel_giorno)) THEN
    RAISE EXCEPTION 'Per una società lo dice chi la rappresenta quel giorno'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'arrivo_del_rappresentante_di_quel_giorno';
  END IF;
  RETURN NEW;
END;
$$;
