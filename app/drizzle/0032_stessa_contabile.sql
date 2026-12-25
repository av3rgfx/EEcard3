-- Per dire, appena caricata, se una contabile è già in un'altra consegna senza leggerle tutte (fine del pezzo 6; revisione OCR;
-- src/lavoro/contabile.server.ts). Solo un indice.
CREATE INDEX "contabile_della_consegna_impronta_indice" ON "contabile_della_consegna" USING btree ("agenzia_id","impronta");