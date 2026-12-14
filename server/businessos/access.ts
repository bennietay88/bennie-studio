import {createHash,timingSafeEqual} from "node:crypto";
export type Owner={userId:string};
export function workerAuthorized(request:Request){const token=process.env.BUSINESSOS_WORKER_TOKEN;if(!token||token.length<32)return false;const hash=(v:string)=>createHash("sha256").update(v).digest();return timingSafeEqual(hash(request.headers.get("authorization")||""),hash("Bearer "+token));}
export function sameOrigin(request:Request){const origin=request.headers.get("origin");if(!origin)return false;return origin===new URL(request.url).origin;}
