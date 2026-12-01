import fs from 'node:fs';
import path from 'node:path';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { createHash } from 'node:crypto';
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
const assetFiles=fs.existsSync('public')?walk('public'):[];
const assets=assetFiles.map(file=>({file,bytes:fs.statSync(file).size,sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')}));
const hashes=new Map();
for(const asset of assets){const list=hashes.get(asset.sha256)||[];list.push(asset);hashes.set(asset.sha256,list);}
const duplicateAssets=[...hashes.values()].filter(list=>list.length>1).map(list=>({paths:list.map(a=>a.file),redundantBytes:list[0].bytes*(list.length-1)}));
const largeAssets=assets.filter(a=>a.bytes>500000).sort((a,b)=>b.bytes-a.bytes).map(({file,bytes})=>({file,bytes}));
console.log(JSON.stringify({assetBytes:assets.reduce((sum,a)=>sum+a.bytes,0),duplicateAssets,largeAssets,node:process.version,groups,largest:largest.sort((a,b)=>b.lines-a.lines).slice(0,30),dependencies:Object.keys(pkg.dependencies??{}).length,devDependencies:Object.keys(pkg.devDependencies??{}).length,duplicateDependencyDeclarations,artifacts},null,2));
