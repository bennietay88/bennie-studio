// Main may reuse a successful PR run ONLY for the identical tested merge tree
// and sufficient selected coverage. Any missing evidence causes ordinary CI.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
export function receiptCovers(receipt, required) {
 return receipt?.version===1 && receipt.passed===true &&
   receipt.tree===required.tree && receipt.prNumber===required.prNumber &&
   receipt.headSha===required.headSha &&
   (receipt.scope==="full" || receipt.scope===required.scope) &&
   (receipt.unitScope==="full" || receipt.unitScope===required.unitScope) &&
   (!required.sqlRequired || receipt.sqlRequired===true);
}
function gh(args) { return execFileSync("gh",args,{encoding:"utf8",timeout:15000,stdio:["ignore","pipe","pipe"]}); }
export function findVerifiedReceipt(required) {
 if(process.env.GITHUB_EVENT_NAME!=="push" || process.env.GITHUB_REF!=="refs/heads/main")return false;
 const repo=process.env.GITHUB_REPOSITORY, sha=process.env.GITHUB_SHA;
 if(!/^[a-f0-9]{40}$/.test(sha||"") || !repo)return false;
 try {
  const prs=JSON.parse(gh(["api","repos/"+repo+"/commits/"+sha+"/pulls"]));
  const pr=prs.find(p=>p.merged_at && p.merge_commit_sha===sha && p.base?.ref==="main");
  if(!pr || !/^[a-f0-9]{40}$/.test(pr.head?.sha||""))return false;
  const runs=JSON.parse(gh(["api","repos/"+repo+"/actions/workflows/ci.yml/runs?event=pull_request&status=success&head_sha="+pr.head.sha+"&per_page=5"])).workflow_runs||[];
  for(const run of runs){
   if(run.event!=="pull_request"||run.conclusion!=="success"||run.head_sha!==pr.head.sha)continue;
   const folder=mkdtempSync(join(tmpdir(),"bennie-ci-receipt-"));
   try {
    gh(["run","download",String(run.id),"--repo",repo,"--name","ci-verification-"+run.id+"-"+run.run_attempt,"--dir",folder]);
    const receipt=JSON.parse(readFileSync(join(folder,"verification.json"),"utf8"));
    if(receiptCovers(receipt,{...required,prNumber:pr.number,headSha:pr.head.sha}))return true;
   }catch{ /* An expired or missing receipt cannot authorize skipping tests. */ }
   finally {rmSync(folder,{recursive:true,force:true});}
  }
 }catch{ /* API unavailable or permissions insufficient: fall back to CI. */ }
 return false;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
 const [tree,scope,unitScope,sqlRequired]=process.argv.slice(2);
 console.log("reused="+findVerifiedReceipt({tree,scope,unitScope,sqlRequired:sqlRequired==="true"}));
}
