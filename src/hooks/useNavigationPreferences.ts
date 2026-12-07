import {useState,useEffect,useCallback} from "react";
import {defaultPreferences,parseNavigationPreferences,type NavigationPreferences} from "../lib/workspaceNavigation";
function load(key:string){try{return parseNavigationPreferences(localStorage.getItem(key));}catch{return defaultPreferences();}}
export function useNavigationPreferences(key:string){
  const [state,setState]=useState(()=>({key,value:load(key)}));
  const value=state.key===key?state.value:load(key);
  useEffect(()=>{setState(current=>current.key===key?current:{key,value:load(key)});},[key]);
  useEffect(()=>{if(state.key===key&&key)try{localStorage.setItem(key,JSON.stringify(state.value));}catch{/* storage disabled */}},[state,key]);
  const update=useCallback((fn:(p:NavigationPreferences)=>NavigationPreferences)=>setState(current=>({key,value:fn(current.key===key?current.value:load(key))})),[key]);
  return [value,update] as const;
}
