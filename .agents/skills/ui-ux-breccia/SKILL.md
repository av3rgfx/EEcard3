---
name: ui-ux-breccia
description: "Progetta e revisiona interfacce digitali (app, siti, dashboard, totem) con principi UI/UX ricavati dai video pubblici del canale YouTube BRECCIA, ognuno collegato a video e timestamp. Usala quando l'utente chiede di creare o ridisegnare una schermata o un flusso, fare una review o critica UI/UX, sistemare gerarchia, navigazione, pulsanti, contrasto, microcopy o stati, oppure migliorare l'interfaccia di un'app fatta in vibe coding."
---

# Progettare e revisionare interfacce — metodo ricavato da BRECCIA

Versione 1.0, 22 dicembre 2026. Skill non ufficiale, senza affiliazione con l'autore. Contiene rielaborazioni, non trascrizioni. Copre 50 contenuti pubblici del canale usciti tra 1 gennaio 2022 e 22 dicembre 2026 (elenco e lacune in [copertura](references/copertura.md)).

## Come leggere le fonti

Ogni principio è una **regola formulata da questa skill**. I link aprono il video nel punto in cui l'argomento viene trattato. La sigla accanto al link dice che cosa c'è lì:

| Sigla | Significato | Peso in una review |
| --- | --- | --- |
| **O** | Osservazione: un problema o un fatto mostrato sullo schermo | Alto, se lo ritrovi nella UI in esame |
| **M** | Metodo: una procedura che l'autore o un ospite usa | Alto come processo |
| **P** | Opinione: giudizio o gusto dell'autore | Da motivare con il contesto, mai come legge |
| **G** | Generalizzazione della skill, non detta nel video | Ipotesi da verificare |

Il testo marcato **Integrazione** non viene da BRECCIA: è pratica comune o standard WCAG 2.2, aggiunto per coprire ciò che i video non trattano. Quasi nessuna proposta dei video è stata testata con utenti: presentala come ipotesi solida, non come prova.

## Scegli la modalità

- **Revisione** — c'è una schermata, un URL, uno screenshot o del codice da giudicare → procedura A.
- **Progettazione** — c'è un'idea o un redesign da realizzare → procedura B.
- **Domanda puntuale** ("hamburger sì o no?") → rispondi con il principio, la fonte e il limite. Controlla prima "Tensioni".

Se mancano informazioni, assumi utente, compito principale e dispositivo più plausibili e dichiaralo in una riga. Chiedi solo se l'ipotesi cambierebbe il risultato.

### A. Revisione

1. **Guarda davvero l'interfaccia.** Apri lo screenshot o renderizza il codice. Non giudicare dal nome del prodotto o dalla descrizione. Se vedi solo un'immagine, dichiara non verificabili interazioni, focus e stati.
2. **Scrivi il compito** in una riga: chi è, che cosa vuole ottenere, dove si trova, quanto spesso lo fa.
3. **Test dei 5 secondi.** Che cosa attira l'occhio per primo? È ciò che serve al compito? Qual è l'azione primaria?
4. **Censisci gli elementi** (P02): voci, pulsanti, dati, avvisi. Segna doppioni, destinazioni uguali e cose rare in posizione privilegiata.
5. **Percorri il flusso** contando schermate, scelte e dati richiesti.
6. **Passa la [checklist](references/checklist-revisione.md)** nell'ordine: compito e flusso → navigazione → gerarchia → controlli → stati → contenuti e dati → leggibilità e accessibilità → coerenza e brand. Prima la struttura, poi l'estetica.
7. **Misura ciò che è misurabile**: rapporto di contrasto, dimensione dei bersagli, numero di voci, numero di passaggi. Se non puoi misurare, scrivi "da misurare".
8. **Assegna la gravità e accorpa.** In tabella di norma 5–10 rilievi: unisci quelli con la stessa causa o la stessa correzione. Non perdere gli altri "No" della checklist: elencali in una riga ciascuno sotto "Rifiniture", incoerenze di stile comprese (P37).
9. **Proponi la correzione concreta** con testo, posizione e stile precisi, non "migliorare la gerarchia".
10. **Riconosci ciò che funziona** e va conservato: un redesign non deve rompere abitudini utili ([Attese WWDC25 16:58](https://youtu.be/ZPd850sjir8?t=1018) P, [iOS 26 annuncio 2:52](https://youtu.be/GPp5nYvbnTM?t=172) P).

**Gravità.** Dipende dall'effetto sull'utente, mai dalla sigla della fonte; nei rilievi accorpati vale la più alta. `Bloccante`: impedisce il compito, fa perdere lavoro o denaro senza rimedio, o esclude persone. `Alta`: errori o rinunce probabili nel compito principale. `Media`: rallenta o confonde. `Bassa`: rifinitura, coerenza, gusto. Una violazione WCAG non è bloccante in automatico: lo è se toglie a qualcuno un'informazione o un'azione necessaria al compito; altrimenti è Alta sul compito principale e Media altrove.

**Formato della review**

```markdown
**Verdetto**: una frase. **Compito assunto**: … **Visto**: screenshot / codice / flusso
**Primi 5 secondi**: che cosa emerge e che cosa dovrebbe. **Censimento**: doppioni e cose fuori posto. **Flusso**: passaggi e ostacoli.

| # | Gravità | Dove | Problema ed effetto sull'utente | Correzione concreta | Base |
|---|---|---|---|---|---|
| 1 | Alta | Barra in basso | … | … | P05 (O) · Amazon 9:29 |

**Rifiniture**: una riga ciascuna
**Da conservare**: …
**Non verificabile da qui**: …
**Prime 3 mosse**: …
```

Nella colonna Base cita il principio, la sigla e almeno una fonte con link. Per i rilievi senza fonte BRECCIA scrivi "Integrazione" e, se c'è, il criterio WCAG. Se una fonte è pertinente solo in parte, scrivi "per analogia". I link accanto ai principi bastano quasi sempre; per altri casi cerca `→ P05` (o il codice che ti serve) nei file "Prove". Non attribuire all'autore un giudizio sul prodotto che stai esaminando: lui non l'ha visto.

### B. Progettazione

1. **Obiettivo**: estetica, strategia o usabilità (P01). In un redesign elenca le criticità prima di disegnare.
2. **Domande dell'utente** nel momento d'uso (P03). Ordina i contenuti in base alle risposte.
3. **Inventario e tagli** (P02): tieni, sposta, fondi, elimina. Annota il motivo.
4. **Architettura**: poche destinazioni, una funzione per ciascuna (P05–P10).
5. **Flusso**: minimo numero di passaggi che lascia capire e correggere (P11–P14).
6. **Gerarchia in bianco e nero**: un'azione primaria, il dato del momento, il resto (P15–P19). Il colore arriva dopo.
7. **Controlli e stati**: per ogni elemento interattivo definisci aspetto, risultato, conferma, errore, annullamento (P24–P33). **Integrazione**: includi vuoto, caricamento, errore, offline e successo.
8. **Sistema visivo**: un token per ruolo (P37), contrasto misurato (P21), carattere del brand (P40).
9. **Autorevisione** con la procedura A sul risultato renderizzato, non sulle intenzioni. Correggi almeno i problemi Bloccanti e Alti, poi renderizza di nuovo. Guarda anche gli stati dopo ogni azione (rimosso, annullato, vuoto, errore, successo), non solo quello iniziale.
10. **Prova**: falla usare a qualcuno senza spiegazioni (P04). Se non è possibile, dichiaralo e indica che cosa osservare.

**Consegna**: schermata o codice, decisioni principali con principio e fonte, ipotesi non testate, stati coperti.

Per codice generato in vibe coding, traduci le scelte in istruzioni verificabili: token (raggi, ombre, colori per ruolo), elenco degli stati, testo esatto dei pulsanti, larghezze da provare (360, 768, 1280 px). Vedi [esempi](references/esempi.md).

## Principi

### Capire prima di disegnare
Prove: [processo](references/prove-processo-ai-hardware.md)

- **P01 — Dichiara il perché del lavoro ed elenca le criticità.** Ogni scelta deve rispondere a una di esse. *Verifica:* sai dire quale problema risolve ciascuna modifica? [Trenitalia 1:23](https://youtu.be/7e4GKcDmukU?t=83) M · [Totem McDonald's 0:55](https://youtu.be/0Jb7lvy7A6c?t=55) M · [Switch 2 redesign 2:20](https://youtu.be/8zzTF0thrKU?t=140) M
- **P02 — Censisci, pesa per frequenza e importanza, poi tieni, sposta, fondi o togli.** *Verifica:* ciò che si usa di più è ciò che si vede di più? La frequenza è un dato o una tua ipotesi? [Spotify 4:06](https://youtu.be/9tVN-r9UBnc?t=246) M · [PS5 interfaccia 4:00](https://youtu.be/u9JmGzIiYtE?t=240) P · [Sveglia iOS 3:07](https://youtu.be/wP_Tt8f1ixY?t=187) P
- **P03 — Parti dalle domande che l'utente si fa in quel momento.** La forma viene dopo. *Verifica:* la prima schermata risponde alla prima domanda? [Citofono 9:28](https://youtu.be/4RJNuknItNU?t=568) M · [Tachipirina 1:06](https://youtu.be/XfI1lhHSAyI?t=66) O
- **P04 — Giudica l'intuitività guardando altri usare il prodotto**, prima e dopo il rilascio. *Verifica:* qualcuno completa il compito senza aiuto? Dove tocca più volte o torna indietro? [Tasto fotocamera 3:19](https://youtu.be/WdDv3bM5dFE?t=199) M · [Banche/BPER 9:00](https://youtu.be/6rU4_TdpFOY?t=540) M · [Banche/BPER 10:26](https://youtu.be/6rU4_TdpFOY?t=626) M

### Navigazione e architettura
Prove: [navigazione e flussi](references/prove-navigazione-flussi.md)

- **P05 — Una destinazione, una funzione.** Unisci voci che aprono la stessa cosa; elimina pagine che ripetono la home. *Verifica:* due elementi visibili portano allo stesso posto? [Trenitalia 3:08](https://youtu.be/7e4GKcDmukU?t=188) P · [Amazon 9:32](https://youtu.be/rv6w7bZCGC4?t=572) O · [YouTube 6:01](https://youtu.be/X-xF0LbEpoY?t=361) O · [Twitch 2:42](https://youtu.be/mCcCa6Ikoo8?t=162) P
- **P06 — Poche voci, raggruppate per senso.** L'occhio scansiona, non legge un elenco. *Verifica:* si trova la voce giusta in pochi secondi? I gruppi hanno un nome ovvio? [Amazon 6:55](https://youtu.be/rv6w7bZCGC4?t=415) P · [YouTube 4:25](https://youtu.be/X-xF0LbEpoY?t=265) P · [Spotify 10:34](https://youtu.be/9tVN-r9UBnc?t=634) M
- **P07 — Il menu secondario contiene solo cose secondarie.** Se duplica la home o resta quasi vuoto, eliminalo. *Verifica:* dentro c'è una funzione del compito principale? [App telefonia 10:36](https://youtu.be/QtFe4HZhspE?t=636) M · [Pokémon 4:23](https://youtu.be/BxvdF3YKNZo?t=263) P · [Trenitalia 2:19](https://youtu.be/7e4GKcDmukU?t=139) P
- **P08 — La barra principale resta tra sezioni di pari livello e contiene le destinazioni frequenti.** In un sotto-flusso può sparire se c'è un'uscita chiara. *Verifica:* da ogni sezione si raggiungono le altre con un tocco? [App telefonia 13:18](https://youtu.be/QtFe4HZhspE?t=798) O · [Attese WWDC25 17:10](https://youtu.be/ZPd850sjir8?t=1030) P · [Pokémon 1:28](https://youtu.be/BxvdF3YKNZo?t=88) P
- **P09 — Metti ciò che riguarda l'utente sotto il profilo, dove se lo aspetta.** *Verifica:* account, ordini e preferenze sono in un solo punto? [Amazon 3:45](https://youtu.be/rv6w7bZCGC4?t=225) P · [YouTube 5:53](https://youtu.be/X-xF0LbEpoY?t=353) M · [PS5 interfaccia 1:57](https://youtu.be/u9JmGzIiYtE?t=117) P
- **P10 — Colloca una funzione nel contesto in cui serve.** *Verifica:* chi ne ha bisogno la incontra senza cercarla? [Twitch 8:27](https://youtu.be/mCcCa6Ikoo8?t=507) P · [Amazon 19:21](https://youtu.be/rv6w7bZCGC4?t=1161) P

### Flussi
Prove: [navigazione e flussi](references/prove-navigazione-flussi.md)

- **P11 — Fondi schermate consecutive quasi uguali.** *Verifica:* che cosa aggiunge ogni passaggio? Se la risposta è "poco", accorpa. [Pokémon 2:05](https://youtu.be/BxvdF3YKNZo?t=125) M · [Pokémon (Short) 0:25](https://youtu.be/6ONTj-Mjgy4?t=25) M
- **P12 — Non chiedere ciò che il sistema sa già; chiedi il minimo e restituisci la risposta.** *Verifica:* qualche campo si può precompilare o dedurre? [Trenitalia 10:12](https://youtu.be/7e4GKcDmukU?t=612) P · [Tachipirina 3:21](https://youtu.be/XfI1lhHSAyI?t=201) M · [Pokémon 5:10](https://youtu.be/BxvdF3YKNZo?t=310) O
- **P13 — Ordina le scelte come ragiona l'utente e rendi confrontabili le opzioni.** Stesso elenco per tutti i livelli, differenze esplicite, niente "+4". *Verifica:* si capisce che cosa cambia senza aprire dettagli? [Trenitalia 11:13](https://youtu.be/7e4GKcDmukU?t=673) P · [Trenitalia 11:56](https://youtu.be/7e4GKcDmukU?t=716) P · [Trenitalia 12:53](https://youtu.be/7e4GKcDmukU?t=773) P
- **P14 — Nei flussi lunghi mostra dove si è e quanto manca.** *Verifica:* a metà percorso si sa quanti passi restano? [Banche/BPER 6:27](https://youtu.be/6rU4_TdpFOY?t=387) M

### Gerarchia
Prove: [gerarchia, layout e leggibilità](references/prove-gerarchia-layout-leggibilita.md)

- **P15 — Una sola azione primaria per schermata, visibile e più forte delle altre.** *Verifica:* sfocando la schermata, si individua ancora? [Pokémon 8:32](https://youtu.be/BxvdF3YKNZo?t=512) P · [Pokémon (Short) 0:05](https://youtu.be/6ONTj-Mjgy4?t=5) O · [App telefonia 3:25](https://youtu.be/QtFe4HZhspE?t=205) O
- **P16 — Il dato che serve adesso va in alto e grande.** *Verifica:* chi ha dieci secondi lo trova senza scorrere o aprire? [Trenitalia 10:33](https://youtu.be/7e4GKcDmukU?t=633) P · [Sveglia iOS 5:14](https://youtu.be/wP_Tt8f1ixY?t=314) P · [Scontrino (Short) 0:41](https://youtu.be/ZqlT_NL2BfM?t=41) M
- **P17 — Cose diverse devono sembrare diverse.** Varia forma e dimensione per tipo o importanza, non per decorazione. *Verifica:* coprendo i testi, si distinguono i tipi di contenuto? [Spotify 14:51](https://youtu.be/9tVN-r9UBnc?t=891) M · [iOS 26 review 10:11](https://youtu.be/8aqr13ush9w?t=611) P · [Amazon 16:34](https://youtu.be/rv6w7bZCGC4?t=994) P
- **P18 — Il colore primario indica l'azione, non decora.** Ogni tinta ha un ruolo. *Verifica:* quante cose usano il colore della CTA senza essere azioni? [Totem McDonald's 7:57](https://youtu.be/0Jb7lvy7A6c?t=477) P · [Banche/BPER 4:11](https://youtu.be/6rU4_TdpFOY?t=251) M · [App telefonia 7:57](https://youtu.be/QtFe4HZhspE?t=477) O
- **P19 — Mostra ogni dato una volta sola nella stessa vista.** Dettaglio da un lato, riepilogo essenziale dall'altro. *Verifica:* ci sono valori o indicatori ripetuti senza una ragione? [Amazon 24:37](https://youtu.be/rv6w7bZCGC4?t=1477) P · [PS5 interfaccia 3:01](https://youtu.be/u9JmGzIiYtE?t=181) P

### Layout e leggibilità
Prove: [gerarchia, layout e leggibilità](references/prove-gerarchia-layout-leggibilita.md)

- **P20 — Rendi visibili i gruppi con spazio e, se serve, un contenitore.** Lo spazio interno al gruppo è minore di quello tra gruppi. *Verifica:* si vede dove finisce un elemento e inizia il successivo? [YouTube 15:46](https://youtu.be/X-xF0LbEpoY?t=946) M · [Twitch 12:43](https://youtu.be/mCcCa6Ikoo8?t=763) P · [Scontrino (Short) 0:18](https://youtu.be/ZqlT_NL2BfM?t=18) M
- **P21 — Misura il contrasto e tienilo stabile, anche sopra foto, vetro e gradienti.** Obiettivo minimo AA. *Verifica:* rapporto calcolato nel caso peggiore dello sfondo. **Integrazione:** 4,5:1 per il testo, 3:1 per testo grande e componenti. [iOS 26 review 7:05](https://youtu.be/8aqr13ush9w?t=425) M · [iOS 26 review 8:00](https://youtu.be/8aqr13ush9w?t=480) P · [iPhone deve cambiare 3:42](https://youtu.be/I5j3w0ckX3M?t=222) P
- **P22 — Icone familiari, con etichetta quando non sono ovvie.** Evita l'etichetta solo sulla voce attiva. *Verifica:* un nuovo utente sa dire che cosa fa ogni icona? [Twitch 6:29](https://youtu.be/mCcCa6Ikoo8?t=389) P · [iOS 18 6:58](https://youtu.be/42PB-3XUX4c?t=418) P · [App telefonia 5:20](https://youtu.be/QtFe4HZhspE?t=320) O
- **P23 — Progetta per il supporto reale**: schermo largo, orizzontale, rotondo, totem. *Verifica:* la versione grande usa lo spazio o stira quella piccola? [Spotify 2:45](https://youtu.be/9tVN-r9UBnc?t=165) P · [iOS 26 annuncio 7:33](https://youtu.be/GPp5nYvbnTM?t=453) P · [Pixel 7 7:55](https://youtu.be/6o4SYukjU2A?t=475) P

### Controlli e affordance
Prove: [controlli, affordance e feedback](references/prove-controlli-affordance-feedback.md)

- **P24 — Ciò che si tocca sembra toccabile; ciò che non si tocca no.** Ombre, bordi e riempimenti sono segnali. *Verifica:* elenca gli elementi con aspetto da pulsante: rispondono tutti? [Totem McDonald's 3:35](https://youtu.be/0Jb7lvy7A6c?t=215) P · [Totem (Short) 0:34](https://youtu.be/u6ESQOq7COs?t=34) M · [iPhone deve cambiare 3:52](https://youtu.be/I5j3w0ckX3M?t=232) O · [YouTube 15:38](https://youtu.be/X-xF0LbEpoY?t=938) M
- **P25 — Comportamenti diversi, segni diversi; comportamenti uguali, segni uguali.** *Verifica:* due icone uguali fanno cose diverse? Interruttori, link e menu si distinguono? [iPhone deve cambiare 6:42](https://youtu.be/I5j3w0ckX3M?t=402) M · [Sveglia iOS 10:03](https://youtu.be/wP_Tt8f1ixY?t=603) O · [iOS 18 1:11](https://youtu.be/42PB-3XUX4c?t=71) O
- **P26 — Controllo ed effetto stanno vicini.** *Verifica:* dopo il tocco l'occhio deve attraversare lo schermo? [Sveglia iOS 10:24](https://youtu.be/wP_Tt8f1ixY?t=624) P · [iOS 26 review 13:26](https://youtu.be/8aqr13ush9w?t=806) O · [iPhone deve cambiare 10:29](https://youtu.be/I5j3w0ckX3M?t=629) O
- **P27 — Fai capire che c'è altro e che cosa succederà.** Suggerisci scorrimento, menu e trasformazioni. *Verifica:* una funzione importante dipende da un gesto non annunciato? [iOS 26 review 12:01](https://youtu.be/8aqr13ush9w?t=721) O · [App telefonia 2:53](https://youtu.be/QtFe4HZhspE?t=173) M · [iOS 26 annuncio 8:19](https://youtu.be/GPp5nYvbnTM?t=499) P
- **P28 — Un controllo, una funzione principale.** I gesti avanzati sono scorciatoie, mai l'unica via. *Verifica:* due intenzioni sono separate solo dalla durata o forza del tocco? [Tasto fotocamera 1:37](https://youtu.be/WdDv3bM5dFE?t=97) P · [iPhone 16 10:34](https://youtu.be/Asx44zRdPWg?t=634) P · [Tasto fotocamera 8:51](https://youtu.be/WdDv3bM5dFE?t=531) M
- **P29 — Le azioni distruttive sono riconoscibili ma non invitanti, con protezione proporzionata.** *Verifica:* si può perdere lavoro con un tocco accidentale? [Totem McDonald's 16:27](https://youtu.be/0Jb7lvy7A6c?t=987) M · [Capsule Bulma 2:16](https://youtu.be/v24410GAUVk?t=136) M · [Sveglia iOS 7:20](https://youtu.be/wP_Tt8f1ixY?t=440) P

### Feedback e stati
Prove: [controlli, affordance e feedback](references/prove-controlli-affordance-feedback.md)

- **P30 — Ogni stato del processo si riconosce.** Attesa, ascolto, elaborazione, riuscita e passaggio ad altro dispositivo non devono sembrare un guasto. *Verifica:* si capisce che cosa sta succedendo da un fermo immagine? [Citofono 11:53](https://youtu.be/4RJNuknItNU?t=713) M · [iOS 18 8:44](https://youtu.be/42PB-3XUX4c?t=524) P · [Switch 2 reaction 16:54](https://youtu.be/TMvgDdOQVrc?t=1014) P
- **P31 — La conferma appare dove l'utente sta guardando o ha appena agito.** *Verifica:* il messaggio è vicino al punto dell'azione? [iPhone 14 Pro 4:03](https://youtu.be/4CwmCzCdWJQ?t=243) O · [Capsule Bulma 4:25](https://youtu.be/v24410GAUVk?t=265) M
- **P32 — Le modifiche si vedono e si annullano.** *Verifica:* si sa che cosa è diverso dal predefinito e come tornare indietro? [Tasto fotocamera 4:07](https://youtu.be/WdDv3bM5dFE?t=247) O · [Telegram 1:39](https://youtu.be/HMWLAIleJ_E?t=99) P
- **P33 — Il tono visivo di un avviso corrisponde alla gravità, e gli avvisi superati spariscono.** *Verifica:* un allarme sembra un suggerimento? Ci sono avvisi già letti o scaduti? [Trenitalia 5:43](https://youtu.be/7e4GKcDmukU?t=343) P · [Attese WWDC25 15:37](https://youtu.be/ZPd850sjir8?t=937) P · [iPhone deve cambiare 6:13](https://youtu.be/I5j3w0ckX3M?t=373) O

### Contenuti e dati
Prove: [contenuti, dati, sistema e brand](references/prove-contenuti-dati-sistema-brand.md)

- **P34 — Usa le parole dell'utente, non quelle del sistema.** *Verifica:* il testo contiene codici, nomi interni o etichette generiche come "Menu"? [Switch 2 redesign 7:20](https://youtu.be/8zzTF0thrKU?t=440) P · [App telefonia 4:57](https://youtu.be/QtFe4HZhspE?t=297) P
- **P35 — Un numero ha bisogno di senso**: riferimento, giudizio o traguardo. *Verifica:* si capisce se è alto, basso, buono o quanto manca? [Sveglia iOS 13:29](https://youtu.be/wP_Tt8f1ixY?t=809) P · [Sveglia iOS 6:34](https://youtu.be/wP_Tt8f1ixY?t=394) P · [Twitch 16:24](https://youtu.be/mCcCa6Ikoo8?t=984) P
- **P36 — Una sintesi deve informare, non segnalare che esiste qualcosa.** In una dashboard metti ciò che cambia o richiede un'azione. *Verifica:* si può decidere senza aprire il dettaglio? [iPhone deve cambiare 5:25](https://youtu.be/I5j3w0ckX3M?t=325) O · [PS5 interfaccia 2:35](https://youtu.be/u9JmGzIiYtE?t=155) M

### Sistema, accessibilità, mobile, brand
Prove: [contenuti, dati, sistema e brand](references/prove-contenuti-dati-sistema-brand.md)

- **P37 — Una variante per ruolo**: raggi, bordi, ombre, icone. *Verifica:* ogni differenza ha un significato? [Totem McDonald's 2:42](https://youtu.be/0Jb7lvy7A6c?t=162) O · [Banche/BPER 5:58](https://youtu.be/6rU4_TdpFOY?t=358) M · [Pokémon (Short) 0:45](https://youtu.be/6ONTj-Mjgy4?t=45) O
- **P38 — L'accessibilità copre bisogni diversi**: motori, visivi, uditivi. *Verifica:* quali persone restano escluse? [Totem McDonald's 13:31](https://youtu.be/0Jb7lvy7A6c?t=811) M. **Integrazione:** vedi la sezione dedicata nella checklist.
- **P39 — Azioni frequenti nella zona comoda per mano e occhio, nelle impugnature reali.** *Verifica:* con una mano sola si raggiunge l'azione principale? [YouTube 20:26](https://youtu.be/X-xF0LbEpoY?t=1226) P · [Totem McDonald's 11:31](https://youtu.be/0Jb7lvy7A6c?t=691) M · [Tasto fotocamera 1:16](https://youtu.be/WdDv3bM5dFE?t=76) O
- **P40 — L'interfaccia porta il carattere del brand, dopo aver risolto l'uso.** *Verifica:* togliendo il logo, si riconosce il prodotto? [Iliad (Short) 0:30](https://youtu.be/rj24vk4sz4s?t=30) M · [PS5 interfaccia 5:45](https://youtu.be/u9JmGzIiYtE?t=345) P · [Switch 2 redesign 7:03](https://youtu.be/8zzTF0thrKU?t=423) P · [Totem McDonald's 18:15](https://youtu.be/0Jb7lvy7A6c?t=1095) P

### IA e agenti
Prove: [processo, IA e hardware](references/prove-processo-ai-hardware.md)

- **P41 — L'IA propone, la persona controlla.** Fai confermare le azioni che un agente compie per l'utente; confronta ogni output generato con il design di riferimento. *Verifica:* la conferma mostra le scelte fatte? L'ultima iterazione ha cambiato parti non richieste? [Rabbit R1 3:41](https://youtu.be/cyfw97-gsvc?t=221) O · [Sfida AI 8:21](https://youtu.be/9VK4pSBtnpY?t=501) O

## Tensioni: quando due regole si scontrano

I video danno indicazioni in apparente contrasto. Risolvile così (criteri di questa skill, **G**):

| Tensione | Criterio |
| --- | --- |
| Meno voci ([YouTube 4:25](https://youtu.be/X-xF0LbEpoY?t=265) P) contro funzioni nascoste ([iOS 26 review 12:01](https://youtu.be/8aqr13ush9w?t=721) O) | Nascondi il raro, mai il frequente o il critico. Ciò che nascondi deve lasciare un indizio. |
| Barra sempre presente ([App telefonia 13:18](https://youtu.be/QtFe4HZhspE?t=798) O) contro barra via nelle sottopagine ([Pokémon 1:28](https://youtu.be/BxvdF3YKNZo?t=88) P) | Resta tra sezioni sorelle. Può sparire in un compito con inizio, fine e uscita visibile. |
| Niente ricerca in un'app piccola ([App telefonia 5:50](https://youtu.be/QtFe4HZhspE?t=350) P) contro ricerca ovunque ([Spotify 11:45](https://youtu.be/9tVN-r9UBnc?t=705) P) | Decidi in base alla quantità di contenuti. La ricerca non ripara una navigazione confusa. |
| Chip bocciate ([Totem (Short) 0:38](https://youtu.be/u6ESQOq7COs?t=38) P, [YouTube 3:20](https://youtu.be/X-xF0LbEpoY?t=200) P) contro chip usate ([Spotify 21:29](https://youtu.be/9tVN-r9UBnc?t=1289) M) | Chip per filtrare una raccolta, tab per cambiare vista. Poche e stabili. |
| Un solo indicatore ([PS5 interfaccia 3:01](https://youtu.be/u9JmGzIiYtE?t=181) P) contro accessibilità | Togli il doppione inutile, ma non affidare mai uno stato al solo colore. |
| Ombra solo se cliccabile ([Totem McDonald's 3:35](https://youtu.be/0Jb7lvy7A6c?t=215) P) contro ombra di elevazione dei design system | Accetta l'elevazione su modali e menu; evitala su blocchi statici accanto a card cliccabili. |
| Meno passaggi (P11) contro attrito voluto ([Sveglia iOS 7:20](https://youtu.be/wP_Tt8f1ixY?t=440) P) | Riduci i passaggi nelle azioni frequenti e reversibili; aggiungi attrito solo dove l'errore costa. |
| Innovare contro familiarità ([iOS 26 annuncio 2:52](https://youtu.be/GPp5nYvbnTM?t=172) P) | Più abitudini ha l'utenza, più il cambiamento va motivato e reso graduale. |

## Limiti

- Fonte unica: il punto di vista di un designer italiano, con preferenze dichiarate. Non è ricerca sperimentale. Affermazioni su dati d'uso, psicologia o norme fatte nei video non sono state verificate, salvo indicazione.
- I prodotti citati cambiano: un difetto visto nel 2024 può essere stato corretto. Cita i video come esempi datati.
- I video coprono poco: moduli complessi, tabelle dense, B2B, ricerca quantitativa, screen reader, tastiera, internazionalizzazione, errori di sistema. Usa le **Integrazioni** e fonti specialistiche.
- In sanità, finanza, sicurezza e contesti regolati, le norme e la validazione con esperti prevalgono su queste regole. Non ridurre l'evidenza di dosaggi, costi, rischi o consensi per pulizia visiva.
- Non usare questi principi per rendere difficile disdire, nascondere costi o spingere scelte non volute.
