/** Client-local navigation preferences. Only paths in the live authorized registry may render. */
export const SIDEBAR_MIN=220, SIDEBAR_MAX=380, SIDEBAR_DEFAULT=288;
export type NavigationPreferences={width:number;collapsed:boolean;expanded:Record<string,boolean>;favorites:string[];recent:string[]};
export const defaultPreferences=():NavigationPreferences=>({width:SIDEBAR_DEFAULT,collapsed:false,expanded:{},favorites:[],recent:[]});
export function clampSidebarWidth(value:number){return Number.isFinite(value)?Math.max(SIDEBAR_MIN,Math.min(SIDEBAR_MAX,Math.round(value))):SIDEBAR_DEFAULT;}
const paths=(value:unknown):string[]=>Array.isArray(value)?[...new Set(value.filter((p):p is string=>typeof p==="string"&&/^\/(admin|dashboard)(\/|$)/.test(p)))].slice(0,12):[];
export function parseNavigationPreferences(raw:string|null):NavigationPreferences{
  try{const p=JSON.parse(raw||"null");if(!p||typeof p!=="object")return defaultPreferences();
    const expanded=Object.fromEntries(Object.entries(p.expanded||{}).filter(([key,value])=>key.length<=80&&typeof value==="boolean")) as Record<string,boolean>;
    return {width:clampSidebarWidth(typeof p.width==="number"?p.width:SIDEBAR_DEFAULT),collapsed:p.collapsed===true,expanded,favorites:paths(p.favorites),recent:paths(p.recent).slice(0,5)};
  }catch{return defaultPreferences();}
}
export function activeNavigationPath(pathname:string,allowed:readonly string[]){
  return allowed.filter(path=>pathname===path||((path!=="/admin"&&path!=="/dashboard")&&pathname.startsWith(path+"/"))).sort((a,b)=>b.length-a.length)[0];
}
export function visibleShortcuts<T extends {to:string}>(paths:readonly string[],allowed:readonly T[]):T[]{
  return [...new Set(paths)].flatMap(path=>{const item=allowed.find(i=>i.to===path);return item?[item]:[];});
}
export function moveFavorite(paths:readonly string[],from:string,to:string){
  if(from===to||!paths.includes(from)||!paths.includes(to))return [...paths];
  const result=paths.filter(p=>p!==from);result.splice(paths.indexOf(to),0,from);return result;
}
export function rememberRecent(paths:readonly string[],path:string){return [path,...paths.filter(p=>p!==path)].slice(0,5);}
export function navigationStorageKey(uid:string,role:string,businessId?:string|null){return "bt-workspace-navigation-v2:"+encodeURIComponent(uid)+":"+encodeURIComponent(role)+":"+encodeURIComponent(businessId||"platform");}
