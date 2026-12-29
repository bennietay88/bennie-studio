import {test} from "@playwright/test";
import assert from "node:assert/strict";
import * as esbuild from "esbuild";

// Exercise the real components against in-memory records. Never call a payment provider.
test("review and publish quote rates separately from managed approval",async({page:p})=>{
const bundle=await esbuild.build({write:false,bundle:true,define:{"process.env.NODE_ENV":'"production"'},stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`
import React from 'react';
import {createRoot} from 'react-dom/client';
import {OwnerOperations} from './src/components/SuperAdmin/OwnerOperations';
import {nextRateState} from './src/lib/serviceRates';
import {useServiceRates} from './src/lib/useServiceRates';
let row:any,draft:any;
window.fetch=async(path,o={})=>{
let body=o.body?JSON.parse(o.body):null;
let out:any={};
if(path==="/api/public/service-rates")out={rates:row?.data.live};
if(path.includes('commercial-catalogue'))out={products:[{id:'p',name:'Managed Website',slug:'managed-website'}],prices:[{id:'m',product_id:'p',currency:'USD',market:'INTL',recurring_monthly_price:59,recurring_setup_fee:99,recurring_stripe_monthly_price_id:"price_month",recurring_stripe_setup_price_id:"price_setup",updated_at:'now'}]};
if(path.includes('/records')) {
 if(body?.recordType==='catalogue_item'){row={record_key:body.recordKey,revision:body.expectedRevision+1,data:nextRateState(row?.data,body.status,body.data.draft)};out={record:row}}
 else if(body){draft={...body,record_key:body.recordKey,revision:body.expectedRevision+1,id:"draft"};window.managed=draft;out={record:draft}}
 else out={records:[row,draft].filter(Boolean)};
}
if(path.endsWith('/jobs')&&body){window.queued=body;out={job:{id:"job123"}}}
return Response.json(out);
};
function View(){const rates=useServiceRates();return <div id="result">{rates.tasks}</div>}
createRoot(document.body).render(<><OwnerOperations initialView="studio-pricing"/><View/></>);
`},plugins:[{name:'mocks',setup(build){build.onResolve({filter:/\/supabase$|\/PlatformSiteCms$|\/PortfolioCms$/},({path})=>({path,namespace:'stub'}));build.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export const supabase={auth:{getSession:async()=>({data:{session:{access_token:"test"}}})}}, PlatformSiteCms=()=>null, PortfolioCms=()=>null;'}))}}]});
p.on("dialog",d=>d.accept());
await p.setContent('<body></body>');
await p.addScriptTag({content:bundle.outputFiles[0].text});
const click=(name:string)=>p.getByRole("button",{name,exact:true}).click();
await p.getByLabel("Small website fix USD from").fill("65");
await p.getByLabel("Small website fix MYR from").fill("180");
await click("Save draft");await p.getByText("Proposed · $65 · RM 180").waitFor();
await click("Publish service prices");await p.waitForFunction(()=>document.querySelector('#result')?.textContent==='$65');
await p.locator('summary').filter({hasText:'Managed Website'}).click();
await p.getByLabel('Setup fee',{exact:true}).fill("95");await p.getByLabel("Setup Stripe Price ID").fill('price_new');
await click("Save checkout draft");await click("Approve saved changes and queue");
await p.waitForFunction(()=>!!(window as any).queued);
assert.deepEqual(await p.evaluate(()=>(window as any).managed.data.changes),{recurringSetupFee:95,recurringStripeSetupPriceId:'price_new'});
assert.equal(await p.evaluate(()=>(window as any).queued.payload.priceRevision),2);
});
