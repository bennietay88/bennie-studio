import fs from 'node:fs';
import path from 'node:path';
import { gzipSync, brotliCompressSync } from 'node:zlib';
const excluded = new Set(['.git','node_modules','dist','coverage','playwright-report','test-results','.vercel']);
function walk(dir) {
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
    if(excluded.has(e.name)||e.isSymbolicLink()) return [];
    const p=path.join(dir,e.name);
    return e.isDirectory()?walk(p):[p];
  });
}
const files=walk('.').filter(p=>/\.(ts|tsx|js|jsx|mjs|cjs|sql)$/.test(p));
const groups={};
const largest=[];
for(const file of files){
  const bytes=fs.statSync(file).size;
  const lines=fs.readFileSync(file,'utf8').split(/\r?\n/).length;
  const group=file.split(path.sep).length>1?file.split(path.sep)[0]:'root';
  const g=groups[group]??={files:0,lines:0,bytes:0};
  g.files++;g.lines+=lines;g.bytes+=bytes;
  largest.push({file,lines,bytes});
}
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'));
const duplicateDependencyDeclarations=Object.keys(pkg.dependencies??{}).filter(k=>k in (pkg.devDependencies??{}));
const artifacts=fs.existsSync('dist')?walk('dist').filter(p=>/\.(js|cjs|css)$/.test(p)).map(file=>{const content=fs.readFileSync(file);return {file,bytes:content.length,gzipBytes:gzipSync(content).length,brotliBytes:brotliCompressSync(content).length};}).sort((a,b)=>b.bytes-a.bytes):null;
console.log(JSON.stringify({node:process.version,groups,largest:largest.sort((a,b)=>b.lines-a.lines).slice(0,30),dependencies:Object.keys(pkg.dependencies??{}).length,devDependencies:Object.keys(pkg.devDependencies??{}).length,duplicateDependencyDeclarations,artifacts},null,2));
