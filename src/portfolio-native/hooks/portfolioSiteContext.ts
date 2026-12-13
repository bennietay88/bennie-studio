import {createContext,useContext,useEffect,useState,type ReactNode,createElement} from "react";
import {demoFor,siteSchema,type SiteLayout} from "../shared/portfolioSite";
const Context=createContext<SiteLayout|null>(null);
export function NativePortfolioProvider({children}:{children:ReactNode}){
 const [site,setSite]=useState<SiteLayout|null>(null);
 useEffect(()=>{const controller=new AbortController();fetch("/api/public/portfolio-cms/site",{signal:controller.signal,headers:{Accept:"application/json"}}).then(async r=>{if(!r.ok)return;const data=await r.json();const parsed=siteSchema.safeParse(data?.site);if(parsed.success&&!controller.signal.aborted)setSite(parsed.data);}).catch(()=>{});return()=>controller.abort();},[]);
 return createElement(Context.Provider,{value:site},children);
}
export function useDemoContent(id:string){return demoFor(useContext(Context),id);}
