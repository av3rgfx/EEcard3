import { readFileSync } from "node:fs";
import type { RouteConfigEntry } from "@react-router/dev/routes";
import ts from "typescript";

// La prima rete del guardiano (ARCHITECTURE.md, «Dati e permessi», «Guardiano»): un controllo automatico che diventa
// rosso se una pagina o un file non passa dal guardiano. Legge il codice di ogni pagina dell'elenco delle pagine
// (src/routes.ts) senza eseguirlo. Una pagina passa se:
// - ogni suo «loader» e «action» comincia chiedendo al guardiano: il primo «await» è una funzione di
//   src/guardiano/guardiano.server.ts (prima ci può stare solo il controllo dell'origine, che non legge niente);
// - non legge il database da sé: niente import del collegamento (servizi.server, db.server) né delle tabelle (db/schema).
// Le pagine aperte a tutti (l'accesso, la pagina iniziale) sono in PAGINE_APERTE del guardiano, ciascuna con il perché.
// La seconda rete sono le prove che aprono ogni pagina come ognuna delle 7 persone (tests/pagine-sette-persone.test.ts).

export const MODULO_DEL_GUARDIANO = /(?:^|\/)guardiano\/guardiano\.server(?:\.ts)?$/;
const DATABASE_DA_SE = /(?:^|\/)(?:servizi\.server|db\.server|db\/schema)(?:\.ts)?$/;
const FUNZIONI_DEI_DATI = ["loader", "action"];

export type Pagina = { percorso: string; file: string };

export function pagineDa(voci: RouteConfigEntry[], sopra = ""): Pagina[] {
  return voci.flatMap((voce) => {
    const qui = voce.path ? `${sopra}/${voce.path}`.replace(/\/+/g, "/") : sopra;
    const questa = voce.index || voce.path ? [{ percorso: qui || "/", file: voce.file }] : [];
    return [...questa, ...pagineDa(voce.children ?? [], qui)];
  });
}

// I nomi che il file importa dal guardiano: quelli singoli e lo spazio dei nomi («import * as guardiano»).
function importatiDalGuardiano(file: ts.SourceFile) {
  const nomi = new Set<string>();
  const spazi = new Set<string>();
  const problemi: string[] = [];
  for (const istruzione of file.statements) {
    if (!ts.isImportDeclaration(istruzione) || !ts.isStringLiteral(istruzione.moduleSpecifier)) continue;
    const da = istruzione.moduleSpecifier.text;
    const legami = istruzione.importClause?.namedBindings;
    if (DATABASE_DA_SE.test(da) && istruzione.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword) {
      problemi.push(`legge il database da sé: importa ${da}`);
    }
    if (!MODULO_DEL_GUARDIANO.test(da) || !legami) continue;
    if (ts.isNamespaceImport(legami)) spazi.add(legami.name.text);
    else for (const elemento of legami.elements) if (!elemento.isTypeOnly) nomi.add(elemento.name.text);
  }
  return { nomi, spazi, problemi };
}

// Il primo «await» del corpo, in ordine di scrittura, senza entrare nelle funzioni scritte dentro.
function primoAwait(corpo: ts.Node): ts.AwaitExpression | undefined {
  let trovato: ts.AwaitExpression | undefined;
  const visita = (nodo: ts.Node) => {
    if (trovato) return;
    if (ts.isAwaitExpression(nodo)) {
      trovato = nodo;
      return;
    }
    if (ts.isFunctionLike(nodo) && nodo !== corpo) return;
    ts.forEachChild(nodo, visita);
  };
  ts.forEachChild(corpo, visita);
  return trovato;
}

function funzioniEsportate(file: ts.SourceFile) {
  const trovate: { nome: string; funzione: ts.FunctionLikeDeclaration | null }[] = [];
  const esportata = (nodo: ts.Node) =>
    ts.canHaveModifiers(nodo) && (ts.getModifiers(nodo) ?? []).some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
  for (const istruzione of file.statements) {
    if (ts.isFunctionDeclaration(istruzione) && istruzione.name && esportata(istruzione)) {
      if (FUNZIONI_DEI_DATI.includes(istruzione.name.text)) trovate.push({ nome: istruzione.name.text, funzione: istruzione });
    }
    if (ts.isVariableStatement(istruzione) && esportata(istruzione)) {
      for (const dichiarazione of istruzione.declarationList.declarations) {
        if (!ts.isIdentifier(dichiarazione.name) || !FUNZIONI_DEI_DATI.includes(dichiarazione.name.text)) continue;
        const valore = dichiarazione.initializer;
        trovate.push({
          nome: dichiarazione.name.text,
          funzione: valore && (ts.isArrowFunction(valore) || ts.isFunctionExpression(valore)) ? valore : null,
        });
      }
    }
    // «export { loader } from …» o «export { x as loader }»: il controllo non vede cosa fa, quindi non passa.
    if (ts.isExportDeclaration(istruzione) && istruzione.exportClause && ts.isNamedExports(istruzione.exportClause)) {
      for (const elemento of istruzione.exportClause.elements) {
        if (FUNZIONI_DEI_DATI.includes(elemento.name.text)) trovate.push({ nome: elemento.name.text, funzione: null });
      }
    }
  }
  return trovate;
}

// I problemi di una pagina che deve passare dal guardiano; nessun problema vuol dire che passa.
export function problemiDellaPagina(testo: string, nome = "pagina.tsx"): string[] {
  const file = ts.createSourceFile(nome, testo, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const { nomi, spazi, problemi } = importatiDalGuardiano(file);
  const delGuardiano = (chiamata: ts.Expression) => {
    if (!ts.isCallExpression(chiamata)) return false;
    const chi = chiamata.expression;
    if (ts.isIdentifier(chi)) return nomi.has(chi.text);
    return ts.isPropertyAccessExpression(chi) && ts.isIdentifier(chi.expression) && spazi.has(chi.expression.text);
  };
  for (const { nome: quale, funzione } of funzioniEsportate(file)) {
    if (!funzione?.body) {
      problemi.push(`${quale}: il controllo non vede cosa fa (scrivila come funzione in questo file)`);
      continue;
    }
    const primo = primoAwait(funzione.body);
    if (!primo) problemi.push(`${quale}: non chiede niente al guardiano`);
    else if (!delGuardiano(primo.expression)) {
      problemi.push(`${quale}: prima del guardiano fa «${primo.expression.getText(file).slice(0, 60)}»`);
    }
  }
  return problemi;
}

export function pagineSenzaGuardiano(pagine: Pagina[], aperte: Readonly<Record<string, string>>, cartella: URL) {
  return pagine.flatMap(({ percorso, file }) => {
    if (percorso in aperte) return [];
    const problemi = problemiDellaPagina(readFileSync(new URL(file, cartella), "utf8"), file);
    return problemi.map((problema) => `${percorso} (${file}): ${problema}`);
  });
}
