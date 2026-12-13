import {Link,type LinkProps} from "react-router-dom";
import {supabase} from "../lib/supabase";
export function BusinessOSLink({href,...props}:Omit<LinkProps,"to">&{href:string}){return <Link {...props} to={href}/>;}
export async function businessOSFetch(path:string,init:RequestInit={}){
 if(!/^\/api\/businessos(?:\/|\?|$)/.test(path))throw Error("Unsupported Business OS route");
 const {data}=await supabase.auth.getSession();const token=data.session?.access_token;
 if(!token)return new Response(JSON.stringify({error:"Sign in to Bennie Studio."}),{status:401,headers:{"Content-Type":"application/json"}});
 const headers=new Headers(init.headers);headers.set("Authorization","Bearer "+token);
 return window.fetch(path,{...init,headers,cache:"no-store"});
}
