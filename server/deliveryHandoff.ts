/** One transaction owns project identity across conversion, payment and onboarding. */
export async function ensureDeliveryProject(db:any,payload:Record<string,unknown>){
  const {data,error}=await db.rpc("studio_delivery_project",{payload});
  if(error)throw error;
  if(!data)throw Error("Missing delivery handoff");
  return data as string;
}
