import {defineConfig} from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import {isPublicSupabaseKey} from "./server/localPublicConfig.mjs";

export default defineConfig(()=>{
 const url=process.env.VITE_SUPABASE_URL||"";
 const anon=process.env.VITE_SUPABASE_ANON_KEY||"";
 const expected=process.env.LOCAL_WORKER_PROJECT_REF||"";
 // Never load or expose the worker's private service role or provider keys.
 // Explicit public fields only, with a separate bundle from production.
 if(!/^[a-z0-9]{20}$/.test(expected)||url!=="https://"+expected+".supabase.co"||!isPublicSupabaseKey(anon)||anon===process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error("EXPLICIT_PUBLIC_SUPABASE_CONFIGURATION_REQUIRED");
 return {
  plugins:[react(),tailwindcss()],
  envPrefix:"LOCAL_WORKSPACE_PUBLIC_UNUSED_",
  publicDir:false as const,
  define:{"import.meta.env.VITE_SUPABASE_URL":JSON.stringify(url),"import.meta.env.VITE_SUPABASE_ANON_KEY":JSON.stringify(anon),"import.meta.env.VITE_LOCAL_OUTREACH_WORKSPACE":"true"},
  resolve:{alias:{"@/src":path.resolve("src"),"@":path.resolve("src")}},
  build:{outDir:"dist-local-outreach",emptyOutDir:true,rollupOptions:{input:path.resolve("local-outreach.html")}}
 };
});
