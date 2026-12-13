import {readFileSync} from "node:fs";
import {join} from "node:path";
import type {Plugin} from "vite";
import {WORK_SAMPLES} from "../src/lib/unifiedPortfolioStudies";
import {LOCAL_DEMO_PHOTOS} from "../src/portfolio-native/data/demoPhotos.generated";
const root=join(process.cwd(),"migration-assets","portfolio");
export function portfolioArtwork(){
 const assets=new Map<string,Buffer>();
 function add(url:string,source:string){
  const input=readFileSync(join(root,source),"utf8").trim();
  const bytes=Buffer.from(input,"base64");
  if(bytes.length<100||bytes.toString("ascii",0,4)!=="RIFF"||bytes.toString("ascii",8,12)!=="WEBP"||bytes.readUInt32LE(4)+8!==bytes.length)throw Error("Invalid original artwork: "+source);
  assets.set(url,bytes);
 }
 for(const s of WORK_SAMPLES)add("/portfolio-artwork/covers/"+s.id+"-cover.webp",s.id+".webp.b64");
 for(const [key,url] of Object.entries(LOCAL_DEMO_PHOTOS))add(url,"photos/"+key+".webp.b64");
 return assets;
}
export function unifiedPortfolioArtwork():Plugin{
 let assets:Map<string,Buffer>;
 return {name:"unified-portfolio-artwork",buildStart(){assets=portfolioArtwork();},configureServer(server){assets=portfolioArtwork();server.middlewares.use((req,res,next)=>{const url=(req.url||"").split("?")[0];const data=assets.get(url);if(!data)return next();res.setHeader("Content-Type","image/webp");res.setHeader("Content-Length",data.length);res.end(data);});},generateBundle(){for(const [url,data] of assets)this.emitFile({type:"asset",fileName:url.slice(1),source:data});}};
}
