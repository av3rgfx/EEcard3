ALTER TABLE "fatto" DROP CONSTRAINT "fatto_voce_e_tipo";--> statement-breakpoint
ALTER TABLE "fatto" DROP CONSTRAINT "fatto_accesso_completo";--> statement-breakpoint
ALTER TABLE "fatto" ALTER COLUMN "da_lavoro_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_chi_lo_fa" CHECK (("fatto"."da_lavoro_id" is null) = ("fatto"."tipo" = 'uscita-da-tutti'));--> statement-breakpoint
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_voce_e_tipo" CHECK (("fatto"."rappresentante_id" is null or "fatto"."voce" = 'dati-della-societa') and ("fatto"."firma_id" is null) = ("fatto"."tipo" <> 'incarico-firmato')
        and ("fatto"."adesione_id" is null) = ("fatto"."tipo" <> 'adesione-firmata') and (
        ("fatto"."voce" = 'accesso' and "fatto"."tipo" in ('fermato', 'riaperto', 'recapito-cambiato', 'nome-cambiato', 'forma-cambiata', 'account-creato', 'uscita-da-tutti')
            and "fatto"."persona_id" is not null and "fatto"."casa_id" is null and "fatto"."locazione_id" is null and "fatto"."societa_id" is null)
        or ("fatto"."voce" = 'incarico-di-gestione' and "fatto"."casa_id" is not null and "fatto"."locazione_id" is null
            and (("fatto"."tipo" in ('casa-creata', 'casa-attivata') and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('proprietario-aggiunto', 'incarico-firmato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
        or ("fatto"."voce" = 'contratto' and "fatto"."locazione_id" is not null and "fatto"."casa_id" is null
            and (("fatto"."tipo" = 'locazione-salvata' and "fatto"."persona_id" is null and "fatto"."societa_id" is null)
              or ("fatto"."tipo" in ('inquilino-aggiunto', 'dove-si-paga-consegnato') and ("fatto"."persona_id" is null) <> ("fatto"."societa_id" is null))))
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
ALTER TABLE "fatto" ADD CONSTRAINT "fatto_accesso_completo" CHECK ("fatto"."voce" <> 'accesso'
        or ("fatto"."tipo" = 'fermato' and "fatto"."motivo" is not null and "fatto"."motivo" <> 'fermo-da-solo'
            and ("fatto"."motivo" <> 'altro' or "fatto"."nota" is not null) and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'riaperto' and "fatto"."motivo" is not null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'recapito-cambiato' and "fatto"."canale" is not null and "fatto"."dopo" is not null and "fatto"."motivo" is null)
        or ("fatto"."tipo" = 'nome-cambiato' and "fatto"."prima" is not null and "fatto"."dopo" is not null and "fatto"."motivo" is null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'forma-cambiata' and "fatto"."prima" is distinct from "fatto"."dopo" and "fatto"."motivo" is null and "fatto"."canale" is null)
        or ("fatto"."tipo" = 'account-creato' and "fatto"."canale" is not null and "fatto"."dopo" is not null and "fatto"."prima" is null and "fatto"."motivo" is null)
        or ("fatto"."tipo" = 'uscita-da-tutti' and "fatto"."fonte" = 'piattaforma' and "fatto"."motivo" is null and "fatto"."nota" is null and "fatto"."canale" is null
            and "fatto"."prima" is null and "fatto"."dopo" is null and "fatto"."passkey_cancellate" is null));