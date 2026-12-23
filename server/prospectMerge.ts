import {z} from "zod";

const input=z.discriminatedUnion("action",[
 z.object({action:z.literal("review"),offset:z.number().int().min(0).max(100000)}).strict(),
 z.object({action:z.literal("merge"),keep:z.string().uuid(),duplicate:z.string().uuid(),revision:z.string().regex(/^[a-f0-9]{64}$/),confirmed:z.literal(true)}).strict()
]);

export function registerDuplicateReview(app:any,authenticate:any,getProfile:any,db:any){
 app.post("/api/admin/prospect-duplicates",authenticate,async(req:any,res:any)=>{
  res.set("Cache-Control","private, no-store");
  try{
   const profile=await getProfile(req.user.id);
   if(profile?.role!=="super_admin"||profile.status!=="active")return res.sendStatus(403);
   const parsed=input.safeParse(req.body);
   if(!parsed.success)return res.sendStatus(400);
   const body=parsed.data;
   if(body.action==="review"){
    const {data,error}=await db.from("studio_duplicate_candidates").select("*").order("keeper").order("duplicate").range(body.offset,body.offset+25);
    if(error)throw error;
    return res.json({rows:data.slice(0,25),more:data.length>25});
   }
   const {error}=await db.rpc("studio_merge_prospects",{keep_id:body.keep,remove_id:body.duplicate,expected:body.revision,actor:req.user.id});
   return error?res.status(409).json({error:"Protected or changed record. Refresh before reviewing again."}):res.json({merged:true});
  }catch{return res.status(503).json({error:"Duplicate review unavailable"});}
 });
}
