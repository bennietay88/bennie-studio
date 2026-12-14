// Vercel compiles API TypeScript to native Node ESM, unlike the bundled local
// server. Normalize only literal, runtime, repository-local module edges reachable
// from api/index.ts. Never rewrite client-only, type-only, package, or asset imports.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
const root = process.cwd();
const config = ts.readConfigFile("tsconfig.json", ts.sys.readFile);
if (config.error) throw Error(ts.flattenDiagnosticMessageText(config.error.messageText, "\n"));
const opts = ts.parseJsonConfigFileContent(config.config, ts.sys, root).options;
const seen = new Set();
const changed = [];
const invalid = [];
const write = process.argv.includes("--write");
const local = f => /^(api|server|src)\//.test(path.relative(root, f).split(path.sep).join("/"));
function visitFile(file) {
  file = path.resolve(file);
  if (seen.has(file) || !local(file) || /\.d\.[cm]?ts$/.test(file)) return;
  seen.add(file);
  const source = fs.readFileSync(file, "utf8");
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const replacements = [];
  function edge(node) {
    const spec = node.text;
    if (!spec.startsWith(".") && !spec.startsWith("@/")) return;
    const resolved = ts.resolveModuleName(spec, file, opts, ts.sys).resolvedModule;
    if (!resolved || !local(path.resolve(resolved.resolvedFileName))) {
      invalid.push(path.relative(root,file)+": "+spec+" (unresolved local runtime import)");
      return;
    }
    const target = path.resolve(resolved.resolvedFileName);
    if (/\.d\.[cm]?ts$/.test(target)) {
      invalid.push(path.relative(root,file)+": "+spec+" (runtime import resolves to declaration)");
      return;
    }
    if (!/\.[cm]?[jt]sx?$/.test(target)) return;
    let emitted = target.replace(/\.mts$/, ".mjs").replace(/\.cts$/, ".cjs").replace(/\.tsx?$/, ".js").replace(/\.jsx$/, ".js");
    let canonical = path.relative(path.dirname(file), emitted).split(path.sep).join("/");
    if (!canonical.startsWith(".")) canonical = "./"+canonical;
    if (spec !== canonical) replacements.push({start:node.getStart(ast)+1,end:node.getEnd()-1,text:canonical,old:spec});
    visitFile(target);
  }
  function walk(n) {
    if (ts.isImportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      const c=n.importClause;
      const named=c?.namedBindings;
      const onlyTypes=c?.isTypeOnly || (c && !c.name && named && ts.isNamedImports(named) && named.elements.length>0 && named.elements.every(e=>e.isTypeOnly));
      if (!onlyTypes) edge(n.moduleSpecifier);
    } else if (ts.isExportDeclaration(n) && n.moduleSpecifier && ts.isStringLiteralLike(n.moduleSpecifier)) {
      const onlyTypes=n.isTypeOnly || (n.exportClause && ts.isNamedExports(n.exportClause) && n.exportClause.elements.length>0 && n.exportClause.elements.every(e=>e.isTypeOnly));
      if (!onlyTypes) edge(n.moduleSpecifier);
    } else if (ts.isCallExpression(n) && n.expression.kind===ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) edge(n.arguments[0]);
    ts.forEachChild(n,walk);
  }
  walk(ast);
  if (replacements.length) {
    changed.push({file:path.relative(root,file),imports:replacements.map(r=>r.old+" -> "+r.text)});
    if (write) {
      let result=source;
      for (const r of replacements.sort((a,b)=>b.start-a.start)) result=result.slice(0,r.start)+r.text+result.slice(r.end);
      fs.writeFileSync(file,result);
    }
  }
}
visitFile(path.join(root,"api/index.ts"));
console.log(JSON.stringify({filesScanned:seen.size,normalized:changed,invalid},null,2));
if (invalid.length || (!write && changed.length)) process.exitCode=1;
