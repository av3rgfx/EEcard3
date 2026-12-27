CREATE TABLE "contabile_di_chi_abita" (
	"id" uuid PRIMARY KEY NOT NULL,
	"locazione_id" uuid NOT NULL,
	"agenzia_id" uuid NOT NULL,
	"persona_id" uuid,
	"societa_id" uuid,
	"caricata_da" uuid NOT NULL,
	"rappresentante_id" uuid,
	"a_persona_id" uuid,
	"a_societa_id" uuid,
	"inviata_il" timestamp with time zone DEFAULT now() NOT NULL,
	"sostituisce_id" uuid,
	"contenuto" "bytea" NOT NULL,
	"impronta" text GENERATED ALWAYS AS (encode(sha256(contenuto), 'hex')) STORED NOT NULL,
	CONSTRAINT "contabile_di_chi_abita_di_una_persona_o_di_una_societa" CHECK (("contabile_di_chi_abita"."persona_id" is null) <> ("contabile_di_chi_abita"."societa_id" is null)),
	CONSTRAINT "contabile_di_chi_abita_a_una_persona_o_a_una_societa" CHECK (("contabile_di_chi_abita"."a_persona_id" is null) <> ("contabile_di_chi_abita"."a_societa_id" is null)),
	CONSTRAINT "contabile_di_chi_abita_chi_la_carica" CHECK (case when "contabile_di_chi_abita"."societa_id" is null then "contabile_di_chi_abita"."caricata_da" = "contabile_di_chi_abita"."persona_id" and "contabile_di_chi_abita"."rappresentante_id" is null else "contabile_di_chi_abita"."rappresentante_id" is not null end),
	CONSTRAINT "contabile_di_chi_abita_peso" CHECK (octet_length("contabile_di_chi_abita"."contenuto") between 1 and 20971520)
);
--> statement-breakpoint
CREATE TABLE "mese_della_contabile" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"contabile_id" uuid NOT NULL,
	"mese" date NOT NULL,
	CONSTRAINT "mese_della_contabile_primo_giorno" CHECK (extract(day from "mese_della_contabile"."mese") = 1)
);
--> statement-breakpoint
CREATE TABLE "risposta_alla_contabile" (
	"contabile_id" uuid PRIMARY KEY NOT NULL,
	"risposta" text NOT NULL,
	"arrivo_id" uuid,
	"persona_id" uuid,
	"rappresentante_id" uuid,
	"il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "risposta_alla_contabile_quale" CHECK ("risposta_alla_contabile"."risposta" in ('arrivato', 'di-meno', 'gia-confermato')),
	CONSTRAINT "risposta_alla_contabile_chi" CHECK (case when "risposta_alla_contabile"."risposta" = 'gia-confermato' then "risposta_alla_contabile"."persona_id" is not null else "risposta_alla_contabile"."arrivo_id" is not null and "risposta_alla_contabile"."persona_id" is null and "risposta_alla_contabile"."rappresentante_id" is null end)
);
--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_caricata_da_persona_id_fk" FOREIGN KEY ("caricata_da") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_locazione_della_stessa_agenzia" FOREIGN KEY ("locazione_id","agenzia_id") REFERENCES "public"."locazione"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_persona_della_stessa_agenzia" FOREIGN KEY ("persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_societa_della_stessa_agenzia" FOREIGN KEY ("societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_a_persona_della_stessa_agenzia" FOREIGN KEY ("a_persona_id","agenzia_id") REFERENCES "public"."persona"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_a_societa_della_stessa_agenzia" FOREIGN KEY ("a_societa_id","agenzia_id") REFERENCES "public"."societa"("id","agenzia_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contabile_di_chi_abita" ADD CONSTRAINT "contabile_di_chi_abita_al_posto_di" FOREIGN KEY ("sostituisce_id") REFERENCES "public"."contabile_di_chi_abita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mese_della_contabile" ADD CONSTRAINT "mese_della_contabile_contabile_id_contabile_di_chi_abita_id_fk" FOREIGN KEY ("contabile_id") REFERENCES "public"."contabile_di_chi_abita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risposta_alla_contabile" ADD CONSTRAINT "risposta_alla_contabile_arrivo_id_arrivo_id_fk" FOREIGN KEY ("arrivo_id") REFERENCES "public"."arrivo"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risposta_alla_contabile" ADD CONSTRAINT "risposta_alla_contabile_persona_id_persona_id_fk" FOREIGN KEY ("persona_id") REFERENCES "public"."persona"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risposta_alla_contabile" ADD CONSTRAINT "risposta_alla_contabile_rappresentante_id_rappresentante_id_fk" FOREIGN KEY ("rappresentante_id") REFERENCES "public"."rappresentante"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risposta_alla_contabile" ADD CONSTRAINT "risposta_alla_contabile_di_chi_abita" FOREIGN KEY ("contabile_id") REFERENCES "public"."contabile_di_chi_abita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_locazione_id_indice" ON "contabile_di_chi_abita" USING btree ("locazione_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_persona_id_indice" ON "contabile_di_chi_abita" USING btree ("persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_societa_id_indice" ON "contabile_di_chi_abita" USING btree ("societa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_a_persona_id_indice" ON "contabile_di_chi_abita" USING btree ("a_persona_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_a_societa_id_indice" ON "contabile_di_chi_abita" USING btree ("a_societa_id","agenzia_id");--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_caricata_da_indice" ON "contabile_di_chi_abita" USING btree ("caricata_da");--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_rappresentante_id_indice" ON "contabile_di_chi_abita" USING btree ("rappresentante_id");--> statement-breakpoint
CREATE UNIQUE INDEX "contabile_di_chi_abita_sostituita_una_volta" ON "contabile_di_chi_abita" USING btree ("sostituisce_id");--> statement-breakpoint
CREATE INDEX "contabile_di_chi_abita_impronta_indice" ON "contabile_di_chi_abita" USING btree ("agenzia_id","impronta");--> statement-breakpoint
CREATE UNIQUE INDEX "mese_della_contabile_una_volta" ON "mese_della_contabile" USING btree ("contabile_id","mese");--> statement-breakpoint
CREATE INDEX "risposta_alla_contabile_arrivo_id_indice" ON "risposta_alla_contabile" USING btree ("arrivo_id");--> statement-breakpoint
CREATE INDEX "risposta_alla_contabile_persona_id_indice" ON "risposta_alla_contabile" USING btree ("persona_id");--> statement-breakpoint
CREATE INDEX "risposta_alla_contabile_rappresentante_id_indice" ON "risposta_alla_contabile" USING btree ("rappresentante_id");--> statement-breakpoint
-- Da qui in giù scritto a mano (pezzo 7, sessione 7h; ARCHITECTURE.md, «Esiti della sessione 7h»). Solo tabelle nuove: nessuna riga che c'è
-- viene toccata.
-- Il PDF è già compresso, e si legge a pezzi: come la contabile della consegna (0030).
ALTER TABLE contabile_di_chi_abita ALTER COLUMN contenuto SET STORAGE EXTERNAL;
--> statement-breakpoint
-- Una contabile la carica chi abita oggi, o chi rappresenta oggi la società che abita, per una casa attiva. La casa resta bloccata fino
-- alla conferma: due telefoni insieme passano uno alla volta. L'ordine dei blocchi è lo stesso dei soldi: la casa, la società, poi i mesi.
-- Se ne sostituisce una, è dello stesso inquilino, per lo stesso affitto e la stessa persona, e nessuno le ha ancora risposto.
CREATE FUNCTION contabile_di_chi_abita_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  quel_giorno date := (NEW.inviata_il AT TIME ZONE 'Europe/Rome')::date;
BEGIN
  PERFORM 1 FROM casa c JOIN locazione l ON l.casa_id = c.id WHERE l.id = NEW.locazione_id AND c.attiva_dal <= quel_giorno FOR NO KEY UPDATE OF c;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Una contabile si manda per una casa attiva'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'contabile_di_chi_abita_casa_attiva';
  END IF;
  PERFORM 1 FROM societa WHERE id = NEW.societa_id FOR NO KEY UPDATE;
  IF NOT EXISTS (
    SELECT 1 FROM inquilino q WHERE q.locazione_id = NEW.locazione_id AND (q.persona_id = NEW.persona_id OR q.societa_id = NEW.societa_id)
      AND q.dal <= quel_giorno AND (q.al IS NULL OR q.al >= quel_giorno)) THEN
    RAISE EXCEPTION 'Una contabile la manda chi abita la casa quel giorno'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'contabile_di_chi_abita_di_chi_abita';
  END IF;
  IF NEW.societa_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM rappresentante r WHERE r.id = NEW.rappresentante_id AND r.societa_id = NEW.societa_id AND r.persona_id = NEW.caricata_da
      AND r.dal <= quel_giorno AND (r.al IS NULL OR r.al >= quel_giorno)) THEN
    RAISE EXCEPTION 'Per una società la contabile la manda chi la rappresenta quel giorno'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'contabile_di_chi_abita_del_rappresentante';
  END IF;
  IF NEW.sostituisce_id IS NOT NULL THEN
    PERFORM 1 FROM contabile_di_chi_abita b WHERE b.id = NEW.sostituisce_id AND b.locazione_id = NEW.locazione_id
      AND (b.persona_id = NEW.persona_id OR b.societa_id = NEW.societa_id) AND (b.a_persona_id = NEW.a_persona_id OR b.a_societa_id = NEW.a_societa_id)
      FOR NO KEY UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Si sostituisce solo la propria contabile, per lo stesso affitto'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'contabile_di_chi_abita_solo_la_sua';
    END IF;
    IF EXISTS (SELECT 1 FROM risposta_alla_contabile r WHERE r.contabile_id = NEW.sostituisce_id) THEN
      RAISE EXCEPTION 'Una contabile che ha già una risposta non si sostituisce'
        USING ERRCODE = 'check_violation', CONSTRAINT = 'contabile_di_chi_abita_senza_risposta';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER contabile_di_chi_abita_valida BEFORE INSERT ON contabile_di_chi_abita
  FOR EACH ROW EXECUTE FUNCTION contabile_di_chi_abita_valida();
--> statement-breakpoint
CREATE TRIGGER conti_di_adesso BEFORE INSERT ON contabile_di_chi_abita
  FOR EACH STATEMENT EXECUTE FUNCTION conti_di_adesso();
--> statement-breakpoint
CREATE TRIGGER contabile_di_chi_abita_conservata BEFORE UPDATE OR DELETE ON contabile_di_chi_abita
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- I mesi di una contabile: non oltre quello che viene, di chi riceveva quel canone, non ancora pagati, e uno solo in attesa per persona. Il
-- mese, se è già nato, si blocca come per i soldi: chi conferma nello stesso istante passa prima o dopo, mai in mezzo.
-- Un mese non ancora nato non si apre qui: la contabile è una prova, e il canone non lo tocca.
CREATE FUNCTION mese_della_contabile_valido() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  la record;
  quel_mese uuid;
BEGIN
  SELECT b.locazione_id, b.persona_id, b.societa_id, b.a_persona_id, b.a_societa_id, l.casa_id, (b.inviata_il AT TIME ZONE 'Europe/Rome')::date AS giorno INTO la
  FROM contabile_di_chi_abita b JOIN locazione l ON l.id = b.locazione_id WHERE b.id = NEW.contabile_id;
  IF NEW.mese >= date_trunc('month', la.giorno) + interval '2 months' THEN
    RAISE EXCEPTION 'Una contabile arriva fino al mese che viene'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_della_contabile_fino_a_quello_che_viene';
  END IF;
  SELECT k.id INTO quel_mese FROM canone_del_mese k WHERE k.locazione_id = la.locazione_id AND k.mese = NEW.mese FOR NO KEY UPDATE;
  IF quel_mese IS NOT NULL AND EXISTS (SELECT 1 FROM conto_del_mese(quel_mese) t WHERE t.pagato >= t.dovuto) THEN
    RAISE EXCEPTION 'Questo mese è già pagato'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_della_contabile_gia_pagato';
  END IF;
  IF NOT puo_ricevere_il_canone(la.casa_id, NEW.mese, la.a_persona_id, la.a_societa_id, la.giorno) THEN
    RAISE EXCEPTION 'Quel mese il canone non andava sul conto di questa persona, o la casa non è più sua'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_della_contabile_a_chi_riceve';
  END IF;
  IF EXISTS (
    SELECT 1 FROM contabile_di_chi_abita b JOIN mese_della_contabile m ON m.contabile_id = b.id
    WHERE b.locazione_id = la.locazione_id AND (b.persona_id = la.persona_id OR b.societa_id = la.societa_id) AND m.mese = NEW.mese AND b.id <> NEW.contabile_id
      AND NOT EXISTS (SELECT 1 FROM contabile_di_chi_abita z WHERE z.sostituisce_id = b.id)
      AND NOT EXISTS (SELECT 1 FROM risposta_alla_contabile r WHERE r.contabile_id = b.id)) THEN
    RAISE EXCEPTION 'Per questo mese c''è già una sua contabile da confermare'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'mese_della_contabile_una_in_attesa';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER mese_della_contabile_valido BEFORE INSERT ON mese_della_contabile
  FOR EACH ROW EXECUTE FUNCTION mese_della_contabile_valido();
--> statement-breakpoint
CREATE TRIGGER mese_della_contabile_conservata BEFORE UPDATE OR DELETE ON mese_della_contabile
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
--> statement-breakpoint
-- Una contabile ha almeno un mese, e i suoi mesi si scrivono con lei: aggiunti dopo, chi riceve non li avrebbe letti.
CREATE FUNCTION contabile_di_chi_abita_completa() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM mese_della_contabile m WHERE m.contabile_id = NEW.id) THEN
    RAISE EXCEPTION 'Una contabile è di almeno un mese'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'contabile_di_chi_abita_completa';
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE CONSTRAINT TRIGGER contabile_di_chi_abita_completa AFTER INSERT ON contabile_di_chi_abita
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION contabile_di_chi_abita_completa();
--> statement-breakpoint
-- La risposta: a una contabile non sostituita, una volta sola (chiave primaria). Il blocco della contabile è lo stesso di chi la sostituisce:
-- se arrivano insieme, uno dei due aspetta e poi si ferma. L'arrivo che la chiude è della stessa persona a cui è stata mandata, dello stesso
-- affitto e di almeno uno dei suoi mesi; «già confermato» lo dice chi riceve i soldi, o chi rappresenta quel giorno la società.
CREATE FUNCTION risposta_alla_contabile_valida() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  la record;
  quel_giorno date := (NEW.il AT TIME ZONE 'Europe/Rome')::date;
BEGIN
  SELECT b.locazione_id, b.a_persona_id, b.a_societa_id INTO la FROM contabile_di_chi_abita b WHERE b.id = NEW.contabile_id FOR NO KEY UPDATE;
  IF EXISTS (SELECT 1 FROM contabile_di_chi_abita z WHERE z.sostituisce_id = NEW.contabile_id) THEN
    RAISE EXCEPTION 'A una contabile sostituita non si risponde più'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'risposta_alla_contabile_di_adesso';
  END IF;
  IF NEW.arrivo_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM arrivo a WHERE a.id = NEW.arrivo_id AND a.locazione_id = la.locazione_id AND (a.persona_id = la.a_persona_id OR a.societa_id = la.a_societa_id)
      AND (NEW.risposta = 'gia-confermato' OR EXISTS (
        SELECT 1 FROM parte_dell_incasso p JOIN canone_del_mese k ON k.id = p.canone_del_mese_id JOIN mese_della_contabile m ON m.mese = k.mese AND m.contabile_id = NEW.contabile_id
        WHERE p.arrivo_id = a.id))) THEN
    RAISE EXCEPTION 'Questi soldi non sono quelli della contabile'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'risposta_alla_contabile_con_i_suoi_soldi';
  END IF;
  IF NEW.persona_id IS NOT NULL AND NOT coalesce(NEW.persona_id = la.a_persona_id AND NEW.rappresentante_id IS NULL, false) AND NOT EXISTS (
    SELECT 1 FROM rappresentante r WHERE r.id = NEW.rappresentante_id AND r.societa_id = la.a_societa_id AND r.persona_id = NEW.persona_id
      AND r.dal <= quel_giorno AND (r.al IS NULL OR r.al >= quel_giorno)) THEN
    RAISE EXCEPTION 'Risponde chi riceve quei soldi, o chi rappresenta oggi la società'
      USING ERRCODE = 'check_violation', CONSTRAINT = 'risposta_alla_contabile_di_chi_riceve';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER risposta_alla_contabile_valida BEFORE INSERT ON risposta_alla_contabile
  FOR EACH ROW EXECUTE FUNCTION risposta_alla_contabile_valida();
--> statement-breakpoint
CREATE TRIGGER risposta_alla_contabile_conservata BEFORE UPDATE OR DELETE ON risposta_alla_contabile
  FOR EACH ROW EXECUTE FUNCTION riga_conservata();
