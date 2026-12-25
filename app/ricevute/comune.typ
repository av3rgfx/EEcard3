// Le parti uguali della ricevuta del canone (ricevuta.typ) e di quella della consegna (consegna.typ): carta, caratteri,
// colori, testa, tabella dei mesi, posto del testo legale e piede (DESIGN.md, «Ricevute stampate (percorso 1)»; ARCHITECTURE.md,
// «Esiti della sessione 5c» e «6c»). Qui c'è solo l'impaginazione: le parole e le cifre arrivano già scritte dall'app, in
// «--input dati=…», e non sono mai lette come codice.
#let d = json(bytes(sys.inputs.dati))
#let foglio = d.uso == "foglio"
// Il titolo del documento, che i lettori mostrano al posto del nome del file.
#let titolo = if d.numero == none { d.titolo } else { d.titolo + " " + d.numero }

// I colori di DESIGN.md, «Componenti e token», sempre in chiaro: è carta.
#let testo = rgb("#1b1714")
#let secondario = rgb("#5d554e")
#let verde = rgb("#1f7a45")
#let riga = rgb("#8f857c")
#let leggera = rgb("#ece7e2")
#let da-inserire-fondo = rgb("#fff3bf")

// Quanto sono larghe le etichette di «Chi e cosa».
#let largo = 47mm

// Di chi è la copia, se il foglio ne ha più d'una: sta anche nel piede, per una pagina che si separa dalle altre.
#let copia-di = state("copia", none)

// Il foglio e i titoli: «#show: pagina», dopo «#set document(…)».
#let pagina(corpo) = {
  set text(font: "Manrope", size: 9.5pt, weight: 400, fill: testo, lang: "it", region: "IT", hyphenate: false, number-type: "lining")
  set par(leading: 0.62em, spacing: 0.9em)
  // Una parola lunghissima va a capo dov'è, invece di uscire dal foglio.
  show regex("\\S{45,}"): parola => parola.text.clusters().join(sym.zws)
  set page(
    paper: "a4",
    margin: (x: 20mm, top: 17mm, bottom: 21mm),
    // Il piede si ripete e non si legge ad alta voce: Typst lo segna come decorazione. Ciò che dice sta anche nel testo.
    // Le due copie della consegna contano le pagine da capo, e sono uguali: l'ultimo numero vale per tutte e due.
    footer: context {
      set text(size: 7.5pt, fill: secondario)
      line(length: 100%, stroke: 0.5pt + leggera)
      v(-1.5mm)
      grid(
        columns: (1fr, auto),
        align: (left + horizon, right + horizon),
        [Preparata con #box(baseline: 15%, image("legame-small.svg", height: 9pt)) Connetto],
        [#if copia-di.get() != none [#copia-di.get() · ]#d.titolo #if d.numero != none [#d.numero ]· pagina #counter(page).display() di #counter(page).final().first()],
      )
    },
  )
  show heading.where(level: 1): set text(size: 20pt, weight: 700, tracking: -0.02em)
  show heading.where(level: 1): set block(below: 3mm)
  show heading.where(level: 2): set text(size: 10pt, weight: 600)
  show heading.where(level: 2): set block(above: 6mm, below: 2.5mm)
  set terms(separator: [], hanging-indent: largo, spacing: 3mm)
  show terms.item: set text(weight: 400)
  corpo
}

// ƎE nelle frasi: due «E» di Manrope, la prima girata, che non ha la «Ǝ». Si vede il segno e si legge «Enrico Erca», che è
// testo vero e trasparente: un disegno con il nome alternativo si sentirebbe «immagine» (assets/marchio/README.md).
#let nome-letto = box(width: 0pt, height: 0pt, place(top + left, box(width: 40mm, text(size: 1pt, fill: white.transparentize(100%))[Enrico~Erca])))
#let ee = box[#nome-letto#pdf.artifact(box[#box(scale(x: -100%)[E])#h(0.03em)E])]
#let con-ee(frase) = {
  let pezzi = frase.split("ƎE")
  for (n, pezzo) in pezzi.enumerate() {
    if n > 0 { ee }
    pezzo
  }
}
// Solo un disegno: il fatto è scritto accanto.
#let spunta = pdf.artifact(box(width: 11pt, height: 9pt, curve(
  stroke: (paint: verde, thickness: 1.5pt, cap: "round", join: "round"),
  curve.move((1pt, 4.4pt)), curve.line((4pt, 7.6pt)), curve.line((10pt, 0.8pt)),
)))
// L'attesa: un orologio. Anche questo è solo un disegno.
#let attesa = pdf.artifact(box(width: 11pt, height: 11pt, {
  place(circle(radius: 5pt, stroke: 1.3pt + secondario))
  place(curve(stroke: (paint: secondario, thickness: 1.3pt, cap: "round", join: "round"), curve.move((5pt, 2.2pt)), curve.line((5pt, 5.2pt)), curve.line((7.2pt, 6.4pt))))
}))
#let da-inserire(cosa) = box(fill: da-inserire-fondo, inset: (x: 2pt), outset: (y: 2pt), radius: 1pt)[#cosa da inserire]

// --- In testa: ƎE e i dati dell'agenzia.
#let testata = {
  grid(
    columns: (auto, 1fr),
    column-gutter: 6mm,
    align: (left + top, right + top),
    [#nome-letto#pdf.artifact(image("ee.svg", height: 11mm))],
    {
      set text(size: 8.5pt, fill: secondario)
      set par(leading: 0.55em)
      if d.agenzia.ragioneSociale == none { da-inserire[ragione sociale] } else { text(fill: testo, weight: 600, d.agenzia.ragioneSociale) }
      linebreak()
      [P. IVA ]
      if d.agenzia.partitaIva == none { da-inserire[partita IVA] } else { d.agenzia.partitaIva }
      linebreak()
      [Sede ]
      if d.agenzia.sede == none { da-inserire[sede] } else { d.agenzia.sede }
      if d.agenzia.banco != none [#linebreak()Banco #d.agenzia.banco]
    },
  )
  v(7mm)
}

// --- Titolo, numero e data. Nell'anteprima il numero non c'è ancora: nasce quando si registra.
#let intitolata = [
  = #d.titolo
  #if d.numero == none { text(size: 10.5pt, fill: secondario)[il numero arriva quando si registra] } else { text(size: 12pt, weight: 600, d.numero) }#h(3mm)#text(size: 10.5pt, fill: secondario)[#d.data]
  #v(5mm)
]

// --- Chi e cosa: un elenco vero, etichetta e valore.
// «altezza»: un'etichetta su due righe accanto a più valori non deve allontanare il secondo dal primo.
#let voce(etichetta, valore, altezza: auto) = terms.item(box(width: largo, height: altezza, inset: (right: 2.5mm), text(weight: 400, fill: secondario, etichetta)), valore)

// --- La tabella dei mesi, con le intestazioni di colonna e di riga. «righe»: per ognuna, l'intestazione e le celle.
// «a-sinistra»: quante colonne di parole. «in-alto»: quando una cella può avere più righe.
#let tabella(colonne, larghezze, righe, a-sinistra: 1, in-alto: false) = {
  show table.cell.where(y: 0): set text(size: 8pt, fill: secondario, weight: 600)
  table(
    columns: larghezze,
    align: (x, y) => (if x < a-sinistra { left } else { right }) + (if in-alto and y > 0 { top } else { bottom }),
    inset: (x: 2.2mm, y: 2.2mm),
    stroke: (_, y) => (bottom: if y == 0 { 0.7pt + riga } else { 0.5pt + leggera }),
    table.header(..colonne.map(c => pdf.header-cell(scope: "column", c))),
    ..righe.map(((intestazione, celle)) => (pdf.header-cell(scope: "row", level: 2, intestazione), ..celle)).flatten(),
  )
}

// --- Il posto del testo legale (PRODUCT.md §10.10): nessun testo provvisorio.
#let posto-del-testo-legale = {
  v(4mm)
  block(width: 100%, height: 21mm, breakable: false, fill: da-inserire-fondo, stroke: (paint: riga, thickness: 0.6pt, dash: "dashed"), radius: 2mm, inset: 3mm, align(horizon + center, text(size: 8.5pt)[
    Posto del testo legale · in attesa del parere legale
  ]))
  v(6mm)
}

// --- In fondo: la riga per una firma; nel PDF ciò che è già vero.
#let riga-della-firma(chi, nome) = {
  v(2mm)
  chi
  v(17mm)
  pdf.artifact(line(length: 100%, stroke: 0.7pt + riga))
  v(-1.5mm)
  text(size: 8.5pt, fill: secondario, nome)
}
#let riquadro(icona, corpo) = block(breakable: false, width: 100%, fill: rgb("#faf6f3"), radius: 2mm, inset: 4mm, grid(columns: (auto, 1fr), column-gutter: 3mm, icona, corpo))
#let registrato-e-originale = riquadro(spunta, {
  par(text(weight: 600, con-ee(d.registrato)))
  par(if d.originale != none { con-ee(d.originale) })
})
// «spazio»: in fondo alla pagina, o subito sotto le firme.
#let registrata(spazio) = {
  v(spazio)
  if d.registrata != none { text(size: 8pt, fill: secondario, d.registrata) }
}
