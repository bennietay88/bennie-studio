import {useEffect,useState} from "react";
import {supabase} from "../lib/supabase";
/** Counts represent open sales tasks, never sent messages or estimated figures. */
export function useWorkspaceSalesCounts(enabled:boolean,scope:string){
  const [state,setState]=useState<{scope:string;due:number|null;replies:number|null}>({scope:"",due:null,replies:null});
  useEffect(()=>{
    if(!enabled||!scope)return;
    let active=true,request=0;
    async function refresh(){
      const current=++request;
      try{
        const [due,replies]=await Promise.all([
          supabase.from("sales_tasks").select("id",{count:"exact",head:true}).eq("status","open").eq("task_type","follow_up").lte("due_at",new Date().toISOString()),
          supabase.from("sales_tasks").select("id",{count:"exact",head:true}).eq("status","open").eq("task_type","reply"),
        ]);
        if(active&&current===request)setState({scope,due:due.error?null:due.count??null,replies:replies.error?null:replies.count??null});
      }catch{if(active&&current===request)setState({scope,due:null,replies:null});}
    }
    void refresh();
    const timer=window.setInterval(()=>{if(document.visibilityState==="visible")void refresh();},45000);
    window.addEventListener("focus",refresh);
    const channel=supabase.channel("workspace-sales-counts-"+scope).on("postgres_changes",{event:"*",schema:"public",table:"sales_tasks"},()=>{void refresh();}).subscribe();
    return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);void supabase.removeChannel(channel);};
  },[enabled,scope]);
  return enabled&&state.scope===scope?state:{due:null,replies:null};
}
