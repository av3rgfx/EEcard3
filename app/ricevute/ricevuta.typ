// La ricevuta del canone (pezzo 5, sessione 5c; DESIGN.md, «Ricevute stampate (percorso 1)»; ARCHITECTURE.md, «Esiti della
// sessione 5c»): un modello solo per il foglio da stampare, il PDF da scaricare e l'anteprima. Qui c'è solo l'impaginazione:
// le parole e le cifre arrivano già scritte da src/lavoro/ricevuta.ts, in «--input dati=…», e non sono mai lette come codice.
// Cambiare questo file non cambia le ricevute già fatte: i loro file sono nel database.
#let d = json(bytes(sys.inputs.dati))
#let foglio = d.uso == "foglio"

// I colori di DESIGN.md, «Componenti e token», sempre in chiaro: è carta.
#let testo = rgb("#1b1714")
#let secondario = rgb("#5d554e")
#let rame = rgb("#97502a")
#let verde = rgb("#1f7a45")
#let riga = rgb("#8f857c")
#let leggera = rgb("#ece7e2")
#let da-inserire-fondo = rgb("#fff3bf")

#set document(title: if d.numero == none { d.titolo } else { d.titolo + " " + d.numero }, author: "ƎE", date: auto)
#set text(font: "Manrope", size: 9.5pt, weight: 400, fill: testo, lang: "it", region: "IT", hyphenate: false, number-type: "lining")
#set par(leading: 0.62em, spacing: 0.9em)
// Una parola lunghissima va a capo dov'è, invece di uscire dal foglio.
#show regex("\\S{45,}"): parola => parola.text.clusters().join(sym.zws)
#set page(
  paper: "a4",
  margin: (x: 20mm, top: 17mm, bottom: 21mm),
  // Il piede si ripete e non si legge ad alta voce: Typst lo segna come decorazione. Ciò che dice sta anche nel testo.
  footer: context {
    set text(size: 7.5pt, fill: secondario)
    line(length: 100%, stroke: 0.5pt + leggera)
    v(-1.5mm)
    grid(
      columns: (1fr, auto),
      align: (left + horizon, right + horizon),
      [Preparata con #box(baseline: 15%, image("legame-small.svg", height: 9pt)) Connetto],
      [#d.titolo #if d.numero != none [#d.numero ]· pagina #counter(page).display() di #counter(page).final().first()],
    )
  },
)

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
#let da-inserire(cosa) = box(fill: da-inserire-fondo, inset: (x: 2pt), outset: (y: 2pt), radius: 1pt)[#cosa da inserire]

// --- In testa: ƎE e i dati dell'agenzia.
#grid(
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
#v(7mm)

// --- La copia di una ricevuta di carta: il perché, e qual è l'originale, prima di tutto il resto (DESIGN.md, «Copia della
// ricevuta di carta»).
#if d.fascia != none {
  block(width: 100%, breakable: false, fill: leggera, stroke: (left: 1.2mm + riga), radius: (right: 2mm), inset: (x: 4mm, y: 3mm), text(weight: 600, d.fascia))
  v(4mm)
}

// --- Titolo, numero e data.
#show heading.where(level: 1): set text(size: 20pt, weight: 700, tracking: -0.02em)
#show heading.where(level: 1): set block(below: 3mm)
#show heading.where(level: 2): set text(size: 10pt, weight: 600)
#show heading.where(level: 2): set block(above: 6mm, below: 2.5mm)
= #d.titolo
// Nell'anteprima il numero non c'è ancora: nasce con l'incasso.
#if d.numero == none { text(size: 10.5pt, fill: secondario)[il numero arriva quando si registra] } else { text(size: 12pt, weight: 600, d.numero) }#h(3mm)#text(size: 10.5pt, fill: secondario)[#d.data]
#v(5mm)

// --- Chi e cosa: un elenco vero, etichetta e valore.
#let largo = 47mm
#set terms(separator: [], hanging-indent: largo, spacing: 3mm)
#show terms.item: set text(weight: 400)
// «altezza»: un'etichetta su due righe accanto a più valori non deve allontanare il secondo dal primo.
#let voce(etichetta, valore, altezza: auto) = terms.item(box(width: largo, height: altezza, inset: (right: 2.5mm), text(weight: 400, fill: secondario, etichetta)), valore)
#terms(
  voce("Chi paga", text(weight: 600, d.chiPaga)),
  // Con ƎE nell'etichetta: «Per conto di», da solo, si leggeva «chi paga lo fa per conto dei proprietari» (24/12/2026).
  voce(
    con-ee(d.ricevutoPer),
    d.perContoDi.map(p => text(weight: 600, p)).join(linebreak()),
    altezza: if d.perContoDi.len() > 1 { 0.7em } else { auto },
  ),
  voce("Casa", d.casa),
)

// --- I mesi.
== Mesi pagati con questa ricevuta
#{
  show table.cell.where(y: 0): set text(size: 8pt, fill: secondario, weight: 600)
  table(
    columns: (1fr,) + (auto,) * d.colonne.len(),
    align: (x, _) => if x == 0 { left + bottom } else { right + bottom },
    inset: (x: 2.2mm, y: 2.2mm),
    stroke: (_, y) => (bottom: if y == 0 { 0.7pt + riga } else { 0.5pt + leggera }),
    table.header(..("Mese", ..d.colonne).map(c => pdf.header-cell(scope: "column", c))),
    ..d.mesi.map(m => (pdf.header-cell(scope: "row", level: 2, text(weight: 600, m.mese)), ..m.cifre)).flatten(),
  )
}

// --- I totali, a destra.
#v(2mm)
#align(right, block(width: 88mm, breakable: false, {
  set align(right)
  for r in d.sopraIlTotale { [#text(fill: secondario, r.etichetta)#h(3mm)#text(weight: 600, r.cifra)#parbreak()] }
  [#text(size: 11pt, fill: secondario)[Pagato]#h(4mm)#text(size: 22pt, weight: 700, tracking: -0.02em, d.pagato)]
  v(-1mm)
  text(size: 9pt, d.inLettere)
}))
#v(3mm)
#terms(voce("Mezzo", text(weight: 600, d.mezzo)))
#if d.nonEFattura [#v(1mm)#text(weight: 600)[Questa ricevuta non è una fattura.]]

// --- Il posto del testo legale (PRODUCT.md §10.10): nessun testo provvisorio.
#v(4mm)
#block(width: 100%, height: 21mm, breakable: false, fill: da-inserire-fondo, stroke: (paint: riga, thickness: 0.6pt, dash: "dashed"), radius: 2mm, inset: 3mm, align(horizon + center, text(size: 8.5pt)[
  Posto del testo legale · in attesa del parere legale
]))
#v(6mm)

// --- In fondo: sul foglio la marca da bollo e la firma; nel PDF ciò che è già vero.
#if foglio {
  block(breakable: false, width: 100%, grid(
    columns: (26mm, 1fr, 72mm),
    column-gutter: 8mm,
    if d.bollo {
      block(width: 26mm, height: 30mm, stroke: 0.7pt + riga, radius: 1mm, align(center + horizon, text(size: 8pt, fill: secondario)[
        Marca da bollo#linebreak()2,00 €
      ]))
    },
    [],
    {
      v(2mm)
      [Per #ee]
      v(17mm)
      pdf.artifact(line(length: 100%, stroke: 0.7pt + riga))
      v(-1.5mm)
      text(size: 8.5pt, fill: secondario, d.firma)
    },
  ))
} else {
  block(breakable: false, width: 100%, fill: rgb("#faf6f3"), radius: 2mm, inset: 4mm, {
    grid(columns: (auto, 1fr), column-gutter: 3mm, spunta, {
      par(text(weight: 600, con-ee(d.registrato)))
      par(d.originale)
    })
  })
}
#v(1fr)
#if d.registrata != none { text(size: 8pt, fill: secondario, d.registrata) }
