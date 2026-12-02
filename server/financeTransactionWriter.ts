/** Stripe source-linked finance writes. A duplicate source is a no-op only
 * when its immutable business, currency and amount match. Never overwrite review data.
 */
export function createFinanceTransactionWriter(supabaseAdmin:any) {
 return async (payload:Record<string,any>) => {
  const sourceType=String(payload.source_type||"");
  const sourceId=String(payload.source_id||"");
  const currency=String(payload.currency||"").toUpperCase();
  const amount=Number(payload.amount);
  if(!sourceType||!sourceId||!Number.isFinite(amount)||amount<0||! /^[A-Z]{3}$/.test(currency))throw Error("FINANCE_SOURCE_INVALID");
  const find=async()=>{
   const {data,error}=await supabaseAdmin.from("finance_transactions").select("id,business_id,currency,amount,transaction_type")
      .eq("source_type",sourceType).eq("source_id",sourceId).maybeSingle();
   if(error)throw error;
   if(!data)return false;
   if((data.business_id??null)!==(payload.business_id??null)||String(data.currency).toUpperCase()!==currency||
      Number(data.amount)!==amount||data.transaction_type!==payload.transaction_type)throw Error("FINANCE_SOURCE_SCOPE_MISMATCH");
   return true;
  };
  if(await find())return {duplicate:true};
  const {data:settings,error:settingsError}=await supabaseAdmin.from("finance_settings").select("base_currency").eq("id","platform").maybeSingle();
  if(settingsError)throw settingsError;
  const baseCurrency=String(settings?.base_currency||"").toUpperCase();
  const supplied=payload.base_currency_amount==null?null:Number(payload.base_currency_amount);
  const baseAmount=currency===baseCurrency?amount:(supplied!==null&&Number.isFinite(supplied)&&/^[A-Z]{3}$/.test(baseCurrency)?supplied:null);
  const {error}=await supabaseAdmin.from("finance_transactions").insert({
   ...payload,currency,base_currency:baseAmount==null?null:baseCurrency,base_currency_amount:baseAmount,
   reconciliation_status:baseAmount==null?"REVIEW_REQUIRED":(payload.reconciliation_status||"UNRECONCILED"),
   review_status:baseAmount==null?"REVIEW_REQUIRED":(payload.review_status||"NOT_REVIEWED"),
   document_status:payload.document_status||"MISSING",
  });
  if(error){if(error.code==="23505"&&await find())return {duplicate:true};throw error;}
  return {duplicate:false};
 };
}
