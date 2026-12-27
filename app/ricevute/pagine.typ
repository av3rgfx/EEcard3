// Le foto di un foglio, già riscritte, in un PDF solo: una per pagina, intera, in A4 (pezzo 7, sessione 7j; src/typst.server.ts, «unisciLeFoto»).
// Una foto larga ha la pagina larga. Nessuna data: né quella dello scatto, che non c'è più, né quella dell'unione.
#set document(title: "Contabile fotografata", date: none)
#set text(lang: "it")
#set page(margin: 0pt)
#let pagine = int(sys.inputs.pagine)
#for n in range(1, pagine + 1) {
  let foto = image("/" + str(n) + ".jpg", width: 100%, height: 100%, fit: "contain", alt: "Foto del foglio, pagina " + str(n) + " di " + str(pagine))
  context {
    let vera = measure(image("/" + str(n) + ".jpg"))
    page(..if vera.width > vera.height { (width: 297mm, height: 210mm) } else { (width: 210mm, height: 297mm) }, foto)
  }
}
