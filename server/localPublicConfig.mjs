/** Browser configuration must never contain a server role or secret key. */
export function isPublicSupabaseKey(value){
 if(typeof value!=="string")return false;
 if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(value))return true;
 try{
  const parts=value.split(".");
  if(parts.length!==3)return false;
  const claims=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"));
  return claims.role==="anon";
 }catch{return false;}
}
