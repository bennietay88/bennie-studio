// Ported from the existing SiteFoundry connector transport; pin public DNS and reject redirects.
import {lookup} from "node:dns/promises";
import {request as httpsRequest} from "node:https";
import {isIP} from "node:net";
import type {TLSSocket} from "node:tls";

export function isPublicIpv4(address:string){
 if(isIP(address)!==4)return false;
 const [a,b,c]=address.split(".").map(Number);
 return !(a===0||a===10||a===127||a>=224||(a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||(a===192&&(b===168||b===0||(b===88&&c===99)))||(a===198&&(b===18||b===19||(b===51&&c===100)))||(a===203&&b===0&&c===113));
}
export function assertPublicHttpsTarget(url:URL){
 const host=url.hostname.replace(/\.$/,"").toLowerCase();
 if(url.protocol!=="https:"||url.username||url.password||url.port&&url.port!=="443"||isIP(host.replace(/^\[|\]$/g,""))||!host.includes(".")||/\.(localhost|local|internal|test|invalid|example|onion|home|lan)$/.test(host)||host==="localhost")throw Error("A public HTTPS hostname is required.");
 return host;
}
export async function wordpressHttp(input:string,init:RequestInit={}):Promise<Response>{
 const url=new URL(input),host=assertPublicHttpsTarget(url);
 const signal=init.signal||AbortSignal.timeout(20000);
 const addresses=await lookup(host,{all:true,family:4});
 signal.throwIfAborted();
 if(!addresses.length||addresses.some(item=>!isPublicIpv4(item.address)))throw Error("WordPress DNS must resolve exclusively to public IPv4 addresses.");
 const address=addresses[0].address;
 const headers=Object.fromEntries(new Headers(init.headers).entries());
 for(const key of Object.keys(headers))if(["host","connection","transfer-encoding","content-length","proxy-authorization","accept-encoding"].includes(key.toLowerCase()))delete headers[key];
 headers["accept-encoding"]="identity";
 const body=typeof init.body==="string"?init.body:undefined;
 if(init.body!=null&&body===undefined)throw Error("Unsupported WordPress request body.");
 if(body!==undefined)headers["content-length"]=String(Buffer.byteLength(body));
 return new Promise<Response>((resolve,reject)=>{
  const req=httpsRequest(url,{method:init.method||"GET",headers,servername:host,rejectUnauthorized:true,family:4,agent:false,signal,lookup:(_hostname,options,cb)=>{if(typeof options==="object"&&options.all)cb(null,[{address,family:4}]);else cb(null,address,4);}},res=>{
   const status=res.statusCode||502;
   const expiry=(res.socket as TLSSocket).getPeerCertificate?.()?.valid_to;
   if(status>=300&&status<400){res.destroy();reject(Error("WordPress destination redirected. Verify the canonical HTTPS URL."));return;}
   const chunks:Buffer[]=[];let total=0;
   res.on("data",(chunk:Buffer)=>{total+=chunk.length;if(total>8*1024*1024){res.destroy(Error("WordPress response exceeds 8 MiB."));return;}chunks.push(chunk)});
   res.on("error",reject);
   res.on("end",()=>{const responseHeaders=new Headers();for(const [key,value] of Object.entries(res.headers)){if(Array.isArray(value))for(const item of value)responseHeaders.append(key,item);else if(typeof value==="string")responseHeaders.set(key,value);}responseHeaders.delete('x-sitefoundry-peer-cert-expiry');if(expiry&&Number.isFinite(Date.parse(expiry)))responseHeaders.set('x-sitefoundry-peer-cert-expiry',new Date(expiry).toISOString());resolve(new Response([204,205,304].includes(status)?null:new Uint8Array(Buffer.concat(chunks)),{status,headers:responseHeaders}));});
  });
  req.on("error",reject);req.end(body);
 });
}
