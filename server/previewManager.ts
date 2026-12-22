import { canManageSalesOperations } from "./salesOperations.js";

export async function cleanupUnused(db:any, now=Date.now()){
  const {data,error}=await db.rpc("studio_previews",{}, {get:true});
  if(error) throw error;
  const due=data.filter((s:any)=>!s.converted&&!s.everViewed&&Date.parse(s.expires)<=now-14*86400000);
  let failed=0;
  for(const s of due.slice(0,25)){
    const result=await db.rpc("studio_preview_action",{act:"cleanup",target:s.id,revision:s.revision});
    if(result.error) failed++;
  }
  if(failed) console.warn("Protected or failed preview cleanup",failed);
}

export function registerPreviewManager(app:any,authenticate:any,profile:any,db:any){
  app.post("/api/admin/preview-manager",authenticate,async(req:any,res:any)=>{
    res.set("Cache-Control","private, no-store");
    try {
      if(!canManageSalesOperations(await profile(req.user.id))) return res.sendStatus(403);
      const {act,target,revision,confirmed}=req.body||{};
      if(act==="list"){
        const {data,error}=await db.rpc("studio_previews",{}, {get:true});
        if(error) throw error;
        return res.json(data);
      }
      if(!["inspect","revoke","renew","delete"].includes(act)||typeof target!=="string"||
         !/^[a-f0-9-]{36}$/i.test(target)||typeof revision!=="string"||!/^[a-f0-9]{32}$/.test(revision)||
         (act!=="inspect"&&confirmed!==true)) return res.sendStatus(400);
      const {data,error}=await db.rpc("studio_preview_action",{act,target,revision});
      if(error) return res.status(409).json({error:"Draft protected or changed. Refresh before trying again."});
      return res.json(data);
    } catch {return res.status(500).json({error:"Preview management unavailable."});}
  });
}
