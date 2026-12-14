import { useNavigate, useParams } from "react-router-dom";
export function useDemoPage<T extends string>(pages: readonly T[], interactive:boolean, slug:string): [T,(next:T,query?:string)=>void] {
 const {view}=useParams();
 const navigate=useNavigate();
 const page=interactive && pages.includes(view as T) ? view as T : pages[0];
 return [page,(next:T,query="")=>{if(interactive && (next!==page||query))navigate("/portfolio/demo/"+encodeURIComponent(slug)+(next===pages[0]?"":"/"+next)+query);}];
}
