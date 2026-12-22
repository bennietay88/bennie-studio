import {DeviceViewport} from "./DeviceViewport";
import React from "react";
import { WebsiteRenderer } from "./WebsiteRenderer";
export default function StaffInspection({website}:{website:any}){
 const [width,set]=React.useState("100%");
 return <div>
 <div className="flex gap-2 justify-center mb-3">{Object.entries({Desktop:"100%",Tablet:"768px",Mobile:"390px"}).map(([label,w])=>
 <button type="button" className="border rounded-lg px-3 py-2 aria-pressed:bg-indigo-100" key={w} aria-pressed={width===w} onClick={()=>set(w)}>{label}</button>)}</div>
 <div className="mx-auto max-w-full" style={{width}}><DeviceViewport><WebsiteRenderer initialData={website} enableRealtime={false} embeddedPreview /></DeviceViewport></div>
 </div>;
}
