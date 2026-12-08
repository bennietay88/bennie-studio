import { readdirSync,readFileSync } from "node:fs";
import { join } from "node:path";
const roots=["api","server","src"];
const refs=new Map();
function scan(dir){
  for(const e of readdirSync(dir,{withFileTypes:true})){
    const path=join(dir,e.name);
    if(e.isDirectory()){scan(path);continue;}
    if(!/\.(?:ts|tsx|js|jsx|mjs)$/.test(path))continue;
    const source=readFileSync(path,"utf8");
    // Record names and source locations only. Never access process.env values.
    const pattern=/(?:process\s*\.\s*env|import\s*\.\s*meta\s*\.\s*env)\s*(?:\.\s*([A-Z][A-Z0-9_]*)|\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\])/g;
    for(const m of source.matchAll(pattern)){const key=m[1]||m[2];const set=refs.get(key)||new Set();set.add(path);refs.set(key,set);}
  }
}
roots.forEach(scan);
const rows=[...refs.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,files])=>({key,files:[...files].sort()}));
console.log(JSON.stringify({note:"Static literal references only; dynamic resolver keys and deployment metadata require separate inventory.",rows},null,2));
