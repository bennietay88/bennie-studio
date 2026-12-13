import postgres from "postgres";
let client:ReturnType<typeof postgres>|null=null;
export function getDb(){
 const raw=process.env.SITEFOUNDRY_DATABASE_URL;
 if(!raw)return null;
 const url=new URL(raw);
 if(!["postgres:","postgresql:"].includes(url.protocol)||!url.hostname.endsWith(".neon.tech")||!url.username||!url.password)throw Error("Invalid custom-project data connection");
 client??=postgres(raw,{prepare:false,max:1,ssl:{rejectUnauthorized:true},connect_timeout:5,idle_timeout:20});
 return client;
}
