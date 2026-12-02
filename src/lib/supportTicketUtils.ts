import type { SupabaseClient } from "@supabase/supabase-js";

export type SupportMessage = {
  id: string;
  ticket_id: string;
  sender_id: string;
  content: string;
  created_at: string;
};
type SortableTicket = {created_at:string;priority:"low"|"medium"|"high"};

/** Sort the caller's already-filtered tickets without mutating its state. */
export function sortSupportTickets<T extends SortableTicket>(
  tickets: readonly T[], sortBy: "date"|"priority", sortOrder: "asc"|"desc",
): T[] {
  return [...tickets].sort((a,b)=>{
    if(sortBy==="date"){
      const dateA=new Date(a.created_at).getTime();
      const dateB=new Date(b.created_at).getTime();
      return sortOrder==="desc"?dateB-dateA:dateA-dateB;
    }
    const priorityMap={low:1,medium:2,high:3};
    const prioA=priorityMap[a.priority]||0;
    const prioB=priorityMap[b.priority]||0;
    return sortOrder==="desc"?prioB-prioA:prioA-prioB;
  });
}

/** Use the caller's authenticated client; database RLS remains authoritative. */
export async function loadSupportMessages(db:SupabaseClient,ticketId:string,setMessages:(messages:SupportMessage[])=>void){
  try{
    const {data,error}=await db.from("support_messages").select("*").eq("ticket_id",ticketId).order("created_at",{ascending:true});
    if(error)throw error;
    setMessages(data||[]);
  }catch(error){
    console.error("Error fetching messages:",error);
  }
}
