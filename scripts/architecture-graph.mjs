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
const edges=new Map([...nodes.keys()].map(k=>[k,new Set()]));
const packages=new Map();
const unresolved=[];
const dynamic=[];
for(const [key,file] of nodes){
 const source=ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true);
 function add(spec){
   const resolved=ts.resolveModuleName(spec,file,parsed.options,ts.sys).resolvedModule;
   const target=resolved&&relative(resolved.resolvedFileName);
   if(target&&nodes.has(target))edges.get(key).add(target);
   else if(spec.startsWith('.')||spec.startsWith('@/')){if(!resolved)unresolved.push({file:key,spec});}
   else if(!spec.startsWith('node:')){const name=spec.startsWith('@')?spec.split('/').slice(0,2).join('/'):spec.split('/')[0];const used=packages.get(name)||new Set();used.add(key);packages.set(name,used);}
 }
 function visit(n){
   if((ts.isImportDeclaration(n)||ts.isExportDeclaration(n))&&n.moduleSpecifier&&ts.isStringLiteralLike(n.moduleSpecifier))add(n.moduleSpecifier.text);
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
console.log(JSON.stringify({files:nodes.size,cycles,zeroIncomingCandidates:[...incoming].filter(([k,n])=>n===0&&/^(src|server)\//.test(k)).map(([k])=>k),dependencyCandidates:Object.keys({...pkg.dependencies,...pkg.devDependencies}).filter(k=>!packages.has(k)),unresolved,dynamicImports:[...new Set(dynamic)],warning:'Candidates only: CSS, HTML, npm scripts, generated routes, dynamic registries, assets and external consumers require separate review.'},null,2));
