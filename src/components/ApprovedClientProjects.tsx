// Add entries only after delivery is complete and written publication permission is recorded.
import React from "react";
type ApprovedProject={name:string;delivered:string;liveUrl:string;completed:true;publicationApproved:true};
const approvedProjects: ApprovedProject[]=[];
export function ApprovedClientProjects(){if(!approvedProjects.length)return null;return <section className="brand-shell py-12"><h2 className="text-2xl font-semibold">Client projects</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">{approvedProjects.map(p=><article key={p.liveUrl} className="rounded-lg border border-slate-200 bg-white p-5"><h3 className="font-semibold">{p.name}</h3><p className="mt-2">{p.delivered}</p><a href={p.liveUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block underline">View live website</a></article>)}</div></section>}
