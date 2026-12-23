// Chi scrive un incasso nel database senza passare dall'app (prove, dati grandi) aggiunge i due file a ogni ricevuta che non
// li ha: senza, l'incasso non si conferma (migrazione 0025). Una ricevuta di carta ha solo la copia
// (0026). Non sono PDF veri: pesano poco e non si aprono.
export const FILE_FINTI = `insert into file_della_ricevuta (ricevuta_id, tipo, contenuto)
  select r.id, t.tipo, '%PDF-finto' from ricevuta r cross join (values ('foglio'), ('pdf')) t(tipo)
  where (r.carta is null or t.tipo = 'pdf') and not exists (select 1 from file_della_ricevuta f where f.ricevuta_id = r.id)`;
