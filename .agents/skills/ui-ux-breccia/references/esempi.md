# Esempi originali

Prodotti, testi e numeri sono inventati per questa skill. Non provengono dai video.

## 1. Revisione breve: app di prenotazione campi da padel

**Compito assunto:** chi ha già un gruppo vuole prenotare lo stesso campo della settimana scorsa, dal telefono, in meno di un minuto.

**Situazione.** La home ha un banner "Benvenuto nel club!", sei tessere uguali (Prenota, Le mie partite, Calendario, Tornei, Shop, Profilo) e una barra in basso con Prenota, Calendario, Menu. "Prenota" e "Calendario" aprono la stessa griglia. Gli orari liberi sono verdi e quelli occupati rossi, senza altro segno.

| # | Gravità | Dove | Problema ed effetto | Correzione | Base |
|---|---|---|---|---|---|
| 1 | Alta | Home | Sei tessere di pari peso: la prenotazione non emerge | Card grande "Prenota di nuovo: Campo 2, giovedì 20:00" con un pulsante primario; il resto in righe secondarie | P15, P16, P17 |
| 2 | Alta | Griglia orari | Libero e occupato si distinguono solo per colore | Orari occupati barrati e disattivati, con testo "Occupato" | Integrazione (WCAG 1.4.1) |
| 3 | Media | Barra | Due voci per la stessa griglia | Tieni "Prenota"; sposta la vista calendario dentro la pagina come tab | P05 |
| 4 | Media | Barra | "Menu" non dice che cosa contiene | Sostituisci con "Profilo" e metti lì preferenze e pagamenti | P07, P09, P34 |

**Prime 3 mosse:** card di riprenotazione, stato non affidato al colore, voci unificate.

## 2. Prima e dopo: conferma distruttiva

**Prima.** Titolo "Attenzione", testo "Operazione irreversibile. Procedere?", due pulsanti pieni e uguali: "Annulla" e "Conferma". "Annulla" è ambiguo: annulla la finestra o l'abbonamento?

**Dopo**

> **Eliminare il progetto "Cucina Rossi"?**
> 14 file e 3 preventivi verranno cancellati. Potrai recuperarli per 30 giorni.
> `[Tieni il progetto]` pulsante primario · `Elimina progetto` testo rosso, secondario

**Perché.** Il testo nomina l'oggetto e la conseguenza (P34). L'azione pericolosa si riconosce ma non attira (P29). Il recupero riduce il costo dell'errore (P32). Verifica: leggendo solo i pulsanti si capisce che cosa accade?

## 3. Prima e dopo: un dato senza significato

**Prima.** Card "Umidità 71" con un grafico senza scala.

**Dopo.** "Umidità in cantina: 71% — troppo alta. L'intervallo consigliato per il vino è 60–70%. Arieggia oggi." Un'icona accompagna il testo, così lo stato non dipende dal colore.

**Perché.** Numero, riferimento, giudizio e azione stanno insieme (P35, P36). Le soglie dell'esempio sono illustrative: in un prodotto reale servono fonti affidabili.

## 4. Progettazione: confronto tra piani

**Brief.** App per officine: piani Base 19 €, Officina 39 €, Rete 89 € al mese.

1. **Domanda dell'utente:** "Qual è il più economico che mi basta?" (P03)
2. **Ordine:** numero di postazioni → piano consigliato → dettagli (P13)
3. **Elenco comune di cinque righe**: postazioni, promemoria ai clienti, magazzino, più sedi, assistenza telefonica. Le voci non incluse restano visibili con il segno "—" e la scritta "Non incluso". Niente "e altre 7 funzioni".
4. **Azione:** un solo pulsante primario sul piano consigliato, gli altri secondari (P15). Testo: "Prova Officina per 14 giorni". Sotto: "Poi 39 € al mese. Disdici quando vuoi dal profilo."
5. **Stati:** caricamento dei prezzi, prezzo non disponibile, piano già attivo ("Il tuo piano").
6. **Da provare:** chiedi a tre persone quale piano sceglierebbero per un'officina con quattro postazioni e perché.

## 5. Istruzioni pronte per il vibe coding

```text
Ridisegna la schermata "Ordini" per un titolare di negozio che la apre dal telefono 10 volte al giorno
per sapere che cosa spedire adesso.
STRUTTURA: in alto "Da spedire oggi: 6" con la scadenza più vicina; sotto l'elenco; storico in un'altra tab.
AZIONE PRIMARIA: una sola, "Prepara spedizione". Il colore d'azione si usa solo per questa.
STILE: raggio delle card 12px, raggio dei controlli 8px; un solo livello di ombra, solo su elementi cliccabili.
RIGA ORDINE: nome cliente, scadenza in parole ("entro le 17:00"), numero di articoli. Tutta la riga apre il dettaglio;
nessun pulsante "Dettagli".
STATI: caricamento, nessun ordine, errore di rete con "Riprova", offline con ora dell'ultimo aggiornamento.
ACCESSIBILITÀ: testo ≥ 4,5:1, bersagli ≥ 44px, focus visibile, stato mai solo a colori.
VERIFICA: apri a 360, 768 e 1280 px, cattura le schermate e confrontale con la checklist prima di consegnare.
Non modificare le altre schermate.
```

## 6. Domanda puntuale: "Metto l'hamburger?"

**Risposta tipo.** Su un'app con quattro sezioni, no: usa una barra con etichette. Un menu secondario ha senso per funzioni rare come privacy e condizioni, senza ripetere la home (P07). È un'opinione dell'autore, che fa eccezione per i siti mobile; con molte sezioni di pari livello può restare la soluzione migliore.

## 7. Prova pratica della skill (22 dicembre 2026)

**Materiale.** Home inventata di "Borsa Verde", app per una cassetta settimanale di frutta e verdura, con 14 difetti inseriti di proposito. I revisori erano modelli di IA che non conoscevano l'elenco dei difetti.

| Prova | Difetti trovati | Come |
| --- | --- | --- |
| Senza skill | 14 su 14 | 21 rilievi, nessuna fonte |
| Con la prima versione della skill | 13 su 14 | 10 rilievi con fonti; mancava l'incoerenza dei raggi |
| Con la versione corretta | 14 su 14 | 10 rilievi e 6 rifiniture, con fonti e parti da conservare |

**Lettura corretta.** La skill non ha fatto trovare più difetti: su questa schermata il modello li vedeva già. Ha dato priorità, accorpato, citato le fonti e indicato che cosa conservare. È una prova sola per variante, su difetti scelti da chi ha scritto la skill, e la versione corretta è stata riprovata sulla stessa schermata: non dimostra un'efficacia generale.

**Esempio di decisioni nel redesign**

| Prima | Dopo | Principi |
| --- | --- | --- |
| Avviso di pagamento lilla, 12 px, contrasto 2,68:1, senza azione | Riquadro di allerta in cima con "Aggiorna la carta", unica azione primaria | P15, P33 |
| "Consegna: slot ID 4471-B" | "Domani, mercoledì 23 dicembre, tra le 9:00 e le 12:00" | P16, P34 |
| "Catalogo", "Prodotti" e due menu uguali | Barra con Cassetta, Catalogo, Ricette, Profilo | P05, P07, P22 |
| Pallino rosso | "Esaurito: non arriverà" e "Cerca un sostituto" | Integrazione, P30 |
| "Svuota" uguale a "Conferma", senza annullamento | Link rosso separato, conferma con numero di prodotti, ripristino | P29, P32 |

Controlli sul redesign: rimozione, annullamento, svuotamento e ripristino funzionano; contrasto minimo del testo 6,39:1 nella schermata iniziale; pulsanti da almeno 44 px. Non provato con persone, né con screen reader.
