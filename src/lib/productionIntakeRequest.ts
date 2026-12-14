/** Draft a customer asset request; no delivery, credential storage or launch assertion. */
export type IntakeField = "brand"|"industry"|"audience"|"goal"|"email"|"services"|"facts"|"logo"|"heroImage"|"sourceUrl"|"brandNotes";
export function productionIntakeRequest(form:Partial<Record<IntakeField,string>>,offer:unknown){
 const present=(key:IntakeField)=>Boolean(form[key]?.trim());
 const missing:[IntakeField,string][]=[
  ["brand","Confirm the trading name."],["industry","Describe the business and industry."],
  ["audience","Describe the ideal customers."],["goal","Confirm the primary website goal."],
  ["email","Confirm the public contact email."],["services","Supply service or product names and accurate descriptions."],
  ["facts","Supply verified company facts, credentials and approved claims."],
  ["logo","Supply approved logo files or confirm that no logo exists."],
  ["heroImage","Supply approved imagery and usage permission or confirm that imagery is not required."]
 ];
 const items=missing.filter(([key])=>!present(key)).map(([,label])=>label);
 if(present("sourceUrl")&&!present("brandNotes"))items.push("Confirm the existing-site brand identity and what must be preserved.");
 const commerce=offer==="online-store"?[
  "Confirm product catalogue, SKUs, variants, currency, prices, stock and image rights.",
  "Confirm shipping zones, rates, fulfilment, tax and returns policies.",
  "Confirm payment gateway, checkout, inventory and order-notification requirements.",
  "Arrange access using an authorised secure channel; never send passwords, API keys or card data in this document.",
  "Agree separate sandbox checkout, failed-payment, refund and fulfilment acceptance evidence before store launch."
 ]:[];
 return {missing:items,commerce,document:["# Website project — information request","","Please confirm or provide the following items where applicable. This is an intake draft, not a launch approval.","",...items.map(x=>"- "+x),...(commerce.length?["","## Online Store requirements",...commerce.map(x=>"- "+x)]:[]),"","Please use the agreed secure channel for files and permissions. Do not include credentials, payment card data or private customer records."].join("\n")};
}
