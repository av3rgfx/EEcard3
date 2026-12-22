# Checklist di revisione

Rispondi **Sì / No / Non verificabile / Non pertinente**. Ogni "No" diventa un rilievo solo se ha un effetto sul compito. Le voci con ★ sono da controllare sempre. I codici rimandano ai principi in SKILL.md; **INT** indica un'integrazione non tratta da BRECCIA.

## 1. Compito e flusso
- [ ] ★ L'azione per cui l'utente apre la schermata è visibile senza scorrere o aprire menu (P15, P16)
- [ ] ★ Ogni passaggio aggiunge una decisione o un'informazione nuova (P11)
- [ ] Nessun campo chiede dati già disponibili (P12)
- [ ] Le scelte seguono l'ordine in cui l'utente ragiona (P13)
- [ ] Piani e varianti si confrontano sullo stesso elenco, con differenze scritte (P13)
- [ ] Nei flussi lunghi si vedono posizione e passi restanti (P14)
- [ ] Indietro e uscita sono chiari, e non fanno perdere i dati senza avviso (P29, P32)

## 2. Navigazione
- [ ] ★ Nessuna coppia di elementi visibili porta alla stessa destinazione senza motivo (P05)
- [ ] ★ La barra principale contiene le destinazioni frequenti e resta tra sezioni sorelle (P08)
- [ ] I gruppi hanno un criterio riconoscibile e un nome ovvio (P06)
- [ ] Il menu secondario non nasconde funzioni primarie (P07)
- [ ] Account e preferenze stanno insieme (P09)
- [ ] La sezione attiva è evidenziata, e non solo con il colore (INT)

## 3. Gerarchia e layout
- [ ] ★ C'è una sola azione primaria (P15)
- [ ] ★ Il dato più utile adesso è il più evidente (P16)
- [ ] Il colore della CTA non compare su elementi decorativi (P18)
- [ ] Tipi di contenuto diversi si distinguono; elementi uguali sono trattati allo stesso modo (P17)
- [ ] Nessun dato è ripetuto nella stessa vista senza ragione (P19)
- [ ] Lo spazio dentro un gruppo è minore di quello tra i gruppi (P20)
- [ ] Il layout grande usa lo spazio invece di stirare quello piccolo (P23)

## 4. Controlli
- [ ] ★ Tutto ciò che sembra cliccabile lo è, e viceversa (P24)
- [ ] ★ Icone o stili uguali producono comportamenti uguali (P25)
- [ ] Pannelli e menu si aprono vicino al controllo che li richiama (P26)
- [ ] Scorrimento, caroselli e gesti sono annunciati visivamente (P27)
- [ ] Nessuna funzione dipende solo da un gesto nascosto (P28)
- [ ] Le azioni distruttive sono separate, riconoscibili e protette (P29)

## 5. Stati e feedback
- [ ] ★ Dopo ogni azione c'è una conferma nel punto giusto (P30, P31)
- [ ] ★ Esistono caricamento, vuoto, errore, offline e successo (INT)
- [ ] L'errore dice che cosa è successo e come rimediare, vicino al campo (INT)
- [ ] Le impostazioni modificate si riconoscono e si ripristinano (P32)
- [ ] Il tono degli avvisi corrisponde alla gravità; quelli superati spariscono (P33)
- [ ] Le animazioni spiegano un passaggio e non allungano l'attesa (P30)

## 6. Contenuti e dati
- [ ] ★ I pulsanti dicono che cosa succederà ("Paga 24,90 €", non "Conferma") (INT, coerente con P34)
- [ ] Nessun codice o termine interno senza spiegazione (P34)
- [ ] I numeri hanno unità, riferimento o giudizio (P35)
- [ ] Le sintesi permettono di decidere (P36)
- [ ] Costi, condizioni e rischi rilevanti sono visibili prima della scelta (INT)

## 7. Leggibilità e accessibilità
- [ ] ★ Testo ad almeno 4,5:1; testo grande (da 24 px, o circa 18,7 px in grassetto) e componenti ad almeno 3:1, nel caso peggiore dello sfondo (P21; soglie INT, WCAG 2.2 §1.4.3 e §1.4.11)
- [ ] ★ Nessuna informazione affidata al solo colore (INT, §1.4.1)
- [ ] Bersagli di almeno 24×24 px CSS o con spaziatura equivalente; meglio 44–48 px al tocco (INT, §2.5.8)
- [ ] Tutto si usa da tastiera, con focus visibile e ordine logico (INT, §2.1.1, §2.4.7)
- [ ] I trascinamenti hanno un'alternativa a tocco singolo (INT, §2.5.7)
- [ ] Testi alternativi, etichette dei campi e nomi accessibili sono presenti (INT)
- [ ] A 320 px di larghezza non serve scorrere in due direzioni (INT, §1.4.10)
- [ ] Le animazioni rispettano la preferenza di movimento ridotto (INT)
- [ ] Sono stati considerati bisogni motori, visivi e uditivi (P38)

## 8. Coerenza, mobile e brand
- [ ] Raggi, bordi, ombre e icone hanno una variante per ruolo (P37)
- [ ] Icone familiari, con etichetta se non ovvie (P22)
- [ ] Azioni frequenti nella zona raggiungibile, provata con impugnature reali (P39)
- [ ] Il carattere del brand si riconosce senza ridurre la leggibilità (P40)
- [ ] Le abitudini utili della versione precedente sono conservate

## Criterio di chiusura
La revisione è completa quando: hai visto l'interfaccia reale; ogni rilievo ha posizione, effetto, correzione e base; i valori misurabili sono misurati o marcati "da misurare"; hai indicato che cosa conservare e che cosa non hai potuto verificare.
