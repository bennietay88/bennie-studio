// Conservative inventory: candidates require human/runtime review, never automatic deletion.
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
const config=ts.readConfigFile('tsconfig.json',ts.sys.readFile);
if(config.error)throw Error(ts.flattenDiagnosticMessageText(config.error.messageText,'\n'));
const parsed=ts.parseJsonConfigFileContent(config.config,ts.sys,process.cwd());
const root=process.cwd();
const relative=f=>path.relative(root,path.resolve(f)).split(path.sep).join('/');
const isSource=f=>/^(src|server|api|scripts|tests|e2e)\//.test(relative(f))||/^[^/]+\.ts$/.test(relative(f));
const nodes=new Map(parsed.fileNames.filter(isSource).filter(f=>/\.[cm]?[jt]sx?$/.test(f)).map(f=>[relative(f),f]));
const runtimeEdges=new Map([...nodes.keys()].map(k=>[k,new Set()]));
const edges=new Map([...nodes.keys()].map(k=>[k,new Set()]));
const packages=new Map();
const unresolved=[];
const dynamic=[];
const nonCodeReferences=[];
const importExtensions=['','.ts','.tsx','.js','.jsx','.mts','.cts','.mjs','.cjs','.json','.css','.scss','.sass','.less'];
function resolveLiteral(spec,file,parsedOptions){
 const result=ts.resolveModuleName(spec,file,parsedOptions,ts.sys).resolvedModule;
 if(result)return {path:result.resolvedFileName,extension:result.extension};
 if(!spec.startsWith('.')&&!spec.startsWith('@/'))return null;
 const base=spec.startsWith('@/')?path.resolve('src',spec.slice(2)):path.resolve(path.dirname(file),spec);
 for(const extension of importExtensions){
  const candidate=base+extension;
  if(fs.existsSync(candidate)&&fs.statSync(candidate).isFile())return {path:candidate,extension:path.extname(candidate)};
 }
 for(const extension of importExtensions.slice(1)){
  const candidate=path.join(base,'index'+extension);
  if(fs.existsSync(candidate)&&fs.statSync(candidate).isFile())return {path:candidate,extension:path.extname(candidate)};
 }
 return null;
}
for(const [key,file] of nodes){
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
 function add(spec,typeOnly=false){
   const resolved=resolveLiteral(spec,file,parsed.options);
   const target=resolved&&relative(resolved.path);
   if(target&&nodes.has(target)){edges.get(key).add(target);if(!typeOnly)runtimeEdges.get(key).add(target);}
   else if(resolved&&(resolved.extension==='.css'||/\.(scss|sass|less)$/.test(resolved.path)))nonCodeReferences.push({file:key,spec,target});
   else if((spec.startsWith('.')||spec.startsWith('@/'))&&!resolved)unresolved.push({file:key,spec});
   else if(!spec.startsWith('node:')){const name=spec.startsWith('@')?spec.split('/').slice(0,2).join('/'):spec.split('/')[0];const used=packages.get(name)||new Set();used.add(key);packages.set(name,used);}
 }
 function visit(n){
   if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteralLike(n.moduleSpecifier))add(n.moduleSpecifier.text,Boolean(n.isTypeOnly||n.importClause?.isTypeOnly));
   if(ts.isCallExpression(n)&&(n.expression.kind===ts.SyntaxKind.ImportKeyword||(ts.isIdentifier(n.expression)&&n.expression.text==='require'))){const arg=n.arguments[0];if(arg&&ts.isStringLiteralLike(arg))add(arg.text);else dynamic.push(key);}
   ts.forEachChild(n,visit);
 }
 visit(source);
}
const incoming=new Map([...nodes.keys()].map(k=>[k,0]));
for(const targets of edges.values())for(const target of targets)incoming.set(target,incoming.get(target)+1);
let index=0;const indices=new Map(),low=new Map(),stack=[],active=new Set(),cycles=[];
function connect(v){indices.set(v,index);low.set(v,index++);stack.push(v);active.add(v);for(const w of edges.get(v)){if(!indices.has(w)){connect(w);low.set(v,Math.min(low.get(v),low.get(w)));}else if(active.has(w))low.set(v,Math.min(low.get(v),indices.get(w)));}if(low.get(v)===indices.get(v)){const group=[];let w;do{w=stack.pop();active.delete(w);group.push(w);}while(w!==v);if(group.length>1||edges.get(v).has(v))cycles.push(group.sort());}}
for(const v of nodes.keys())if(!indices.has(v))connect(v);
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
const dependencyNames=Object.keys({...pkg.dependencies,...pkg.devDependencies});
const textFiles=['src','server','api','scripts','tests','e2e'].flatMap(dir=>fs.existsSync(dir)?walk(dir):[]);
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>{const target=path.join(dir,entry.name);return entry.isDirectory()?walk(target):/\.(css|scss|sass|less|html|json|mjs|cjs|js|ts|tsx)$/.test(entry.name)?[target]:[];});}
const textualPackageReferences=new Map();
for(const file of textFiles){
 const content=fs.readFileSync(file,'utf8');
 for(const name of dependencyNames){
  if(content.includes(name)){const refs=textualPackageReferences.get(name)||new Set();refs.add(relative(file));textualPackageReferences.set(name,refs);}
 }
}
const typeDeclarationPackages=dependencyNames.filter(name=>name.startsWith("@types/"));
const dependencyCandidates=dependencyNames.filter(name=>!name.startsWith("@types/")&&!packages.has(name)&&!textualPackageReferences.has(name));
const reachable=new Set();
function visitRuntime(key){if(reachable.has(key)||!runtimeEdges.has(key))return;reachable.add(key);for(const child of runtimeEdges.get(key))visitRuntime(child);}
for(const root of ["src/main.tsx","api/index.ts","middleware.ts","vite.config.ts","vite.local-outreach.config.ts","src/localOutreachMain.tsx","src/lib/managedHelmet.tsx","scripts/portable-outreach.mjs","scripts/start-local-outreach.mjs","scripts/diagnose-local-outreach.mjs","scripts/local-outreach-server.ts","scripts/local-outreach-worker.ts"])visitRuntime(root);
const typeOnlyCandidates=[...nodes.keys()].filter(key=>/^(src|server)\//.test(key)&&!reachable.has(key)&&(/\.d\.ts$/.test(key)||ts.createSourceFile(key,fs.readFileSync(nodes.get(key),"utf8"),ts.ScriptTarget.Latest,true).statements.every(n=>ts.isInterfaceDeclaration(n)||ts.isTypeAliasDeclaration(n)||(ts.isImportDeclaration(n)&&n.importClause?.isTypeOnly)||(ts.isExportDeclaration(n)&&n.isTypeOnly))));
const runtimeUnreachableCandidates=[...nodes.keys()].filter(key=>/^(src|server)\//.test(key)&&!reachable.has(key)&&!typeOnlyCandidates.includes(key));
const bodyGroups=new Map();
for(const [key,file] of nodes){
 if(!/^(src|server|api)\//.test(key)||key.endsWith(".d.ts"))continue;
 const source=ts.createSourceFile(file,fs.readFileSync(file,"utf8"),ts.ScriptTarget.Latest,true);
 function visitBody(n){
  if((ts.isFunctionDeclaration(n)||ts.isFunctionExpression(n)||ts.isArrowFunction(n)||ts.isMethodDeclaration(n))&&n.body&&ts.isBlock(n.body)){
   const scan=ts.createScanner(ts.ScriptTarget.Latest,true,ts.LanguageVariant.Standard,n.body.getText(source));const tokens=[];
   for(let k=scan.scan();k!==ts.SyntaxKind.EndOfFileToken;k=scan.scan())tokens.push(k+":"+scan.getTokenText());
   if(tokens.length>=60){
    const fingerprint=tokens.join("\u0000");
    const rows=bodyGroups.get(fingerprint)||[];
    rows.push({file:key,line:source.getLineAndCharacterOfPosition(n.getStart(source)).line+1,tokens:tokens.length});
    bodyGroups.set(fingerprint,rows);
   }
  }
  ts.forEachChild(n,visitBody);
 }
 visitBody(source);
}
const exactBodyDuplicates=[...bodyGroups.values()].filter(rows=>rows.length>1).sort((a,b)=>b[0].tokens-a[0].tokens);
console.log(JSON.stringify({files:nodes.size,exactBodyDuplicates,runtimeReachable:reachable.size,runtimeUnreachableCandidates,typeOnlyCandidates,typeDeclarationPackages,cycles,zeroIncomingCandidates:[...incoming].filter(([k,n])=>n===0&&/^(src|server)\//.test(k)).map(([k])=>k),dependencyCandidates,dependencyReferenceCandidates:dependencyNames.filter(name=>!packages.has(name)&&textualPackageReferences.has(name)).map(name=>({package:name,references:[...textualPackageReferences.get(name)]})),unresolved,dynamicImports:[...new Set(dynamic)],nonCodeReferences,warning:'Candidates require review: generated routes, dynamic registries, assets, npm script semantics, type-only dependencies and external consumers may not be represented by this graph.'},null,2));
