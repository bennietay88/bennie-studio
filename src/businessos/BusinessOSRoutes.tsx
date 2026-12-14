import {lazy,Suspense} from "react";
import {Routes,Route,Link} from "react-router-dom";
import "./businessos.css";
const Home=lazy(()=>import("./home")),Analytics=lazy(()=>import("./analytics")),Growth=lazy(()=>import("./growth")),Operations=lazy(()=>import("./operations")),Daily=lazy(()=>import("./daily")),Execution=lazy(()=>import("./execution"));
export default function BusinessOSRoutes(){return <div className="bos-root" data-analytics-ignore><Suspense fallback={<p role="status">Loading Business Growth OS…</p>}><Routes><Route index element={<Home/>}/><Route path="analytics" element={<Analytics/>}/><Route path="growth" element={<Growth/>}/><Route path="operations" element={<Operations/>}/><Route path="daily" element={<Daily/>}/><Route path="execution" element={<Execution/>}/><Route path="*" element={<p>Workspace not found. <Link to="/businessos">Return to Business OS</Link></p>}/></Routes></Suspense></div>;}
