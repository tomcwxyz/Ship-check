"use client";
import { useState, type FormEvent } from "react";
import type { ScanReport } from "@ship-check/schemas";
type ScanResult={report:ScanReport;handoff:unknown|null;commit:string;branch:string;projectName:string};
export default function RepositorySelection({installationId,repositoryId,page,defaultBranch,scanEnabled,monitoringEnabled,monitored}:{installationId:number;repositoryId:string;page:number;defaultBranch:string;scanEnabled:boolean;monitoringEnabled:boolean;monitored:{branch:string;project_id:string;state:string}[]}){
  const [branch,setBranch]=useState(defaultBranch);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [commit,setCommit]=useState("");
  const [result,setResult]=useState<ScanResult|null>(null);
  const [projectId,setProjectId]=useState("");
  const [recurring,setRecurring]=useState(false);
  const current=monitored.find(m=>m.branch===branch&&m.state!=="paused-access");
  const [adding,setAdding]=useState(false);
  async function addMonitoring(){
    setAdding(true);setError("");
    try{const response=await fetch("/api/github/add",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({consent:true,selection:{installationId,repositoryId:Number(repositoryId),page,branch}}),cache:"no-store"});const data=await response.json();if(!response.ok||typeof data.projectId!=="string")throw new Error(typeof data.error==="string"?data.error:"Could not add repository.");window.location.assign("/dashboard/projects/"+encodeURIComponent(data.projectId));}
    catch(e){setError(e instanceof Error?e.message:"Could not add repository.");setAdding(false);}
  }
  async function select(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");setCommit("");setResult(null);setProjectId("");setRecurring(false);
    try{
      const response=await fetch(scanEnabled?"/api/github/scan":"/api/github/selection",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({installationId,repositoryId:Number(repositoryId),page,branch}),cache:"no-store"});
      const data=await response.json();
      if(!response.ok||typeof data.commit!=="string")throw new Error(typeof data.error==="string"?data.error:"Repository access could not be verified.");
      setCommit(data.commit);
      if(scanEnabled&&data.report?.tool?.name==="ship-check")setResult(data);
    }catch(e){setError(e instanceof Error?e.message:"Repository or branch access could not be verified.");}
    finally{setBusy(false);}
  }
  async function monitor(){
    if(!result?.handoff)return;setBusy(true);setError("");
    try{
      const response=await fetch("/api/monitoring/import",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({handoff:result.handoff,displayName:(result.projectName+" / "+result.branch).slice(0,120)}),cache:"no-store"});
      const data=await response.json();
      if(!response.ok||typeof data.projectId!=="string")throw new Error(typeof data.error==="string"?data.error:"Monitoring could not be enabled.");
      setProjectId(data.projectId);
    }catch(e){setError(e instanceof Error?e.message:"Monitoring could not be enabled.");}finally{setBusy(false);}
  }
  async function enableRecurring(){
    if(!projectId||!result||!window.confirm("Allow Ship Check to read this repository and branch automatically, check for changes daily and rescan new commits? You can disconnect at any time."))return;
    setBusy(true);setError("");
    try{const response=await fetch("/api/github/monitoring",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({projectId,consent:true,selection:{installationId,repositoryId:Number(repositoryId),page,branch:result.branch}}),cache:"no-store"});const data=await response.json();if(!response.ok||data.enabled!==true)throw new Error(typeof data.error==="string"?data.error:"Automatic monitoring could not be enabled.");setRecurring(true);}
    catch(e){setError(e instanceof Error?e.message:"Automatic monitoring could not be enabled.");}finally{setBusy(false);}
  }
  function download(){
    if(!result)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(result.report,null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download="ship-check-private-report.json";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div><form onSubmit={select}><label>Branch <input value={branch} onChange={e=>{setBranch(e.target.value);setCommit("");setResult(null);setProjectId("");}} required maxLength={255} disabled={busy||adding}/></label>{" "}
    <button className="auth-secondary" type="submit" disabled={busy||adding}>{busy?"Working…":scanEnabled?"Run private check":"Verify branch access"}</button>
  </form>
    {current?<p><a className="project-link" href={"/dashboard/projects/"+encodeURIComponent(current.project_id)}>View monitored project →</a></p>:monitoringEnabled&&<><p className="repo-note">Adds this branch to Cloud, runs its first scan and checks for new commits daily. Only scan summaries and technology inventory are retained.</p><button type="button" className="auth-primary" disabled={busy||adding||!branch.trim()} onClick={addMonitoring}>{adding?"Adding & running first scan…":"Add to monitoring"}</button>{adding&&<p role="status">Starting your first scan. Keep this page open to see its result.</p>}</>}
    {error&&<p role="alert">{error}</p>}{commit&&<p role="status">Commit <code>{commit.slice(0,12)}</code>{!scanEnabled?". Scanning is not enabled yet.":""}</p>}
    {result&&<section className="dashboard-panel"><h3>Check results</h3><p>{result.report.summary.total} findings · {result.report.gaps.length} questions to verify · {result.report.project.fileCount} files assessed</p>
    <p>Critical: {result.report.summary.critical} · High: {result.report.summary.high} · Medium: {result.report.summary.medium} · Low: {result.report.summary.low}</p>
    <button onClick={download}>Download full JSON report</button>
    <details><summary>Findings and evidence gaps</summary><ul>{result.report.findings.map(f=><li key={f.id}><strong>{f.severity}: {f.title}</strong><p>{f.summary}</p></li>)}{result.report.gaps.map(g=><li key={g.id}><strong>Verify: {g.title}</strong><p>{g.verify}</p></li>)}</ul></details>
    <details><summary>Coverage</summary><ul>{result.report.coverage.map(c=><li key={c.area}>{c.area}: {c.status} — {c.detail}</li>)}</ul></details>
    {result.handoff?<><p>Cloud can keep the discovered technologies monitored and retain a source-free summary. Automatic branch checks require a separate opt-in.</p>{projectId?<><a href={"/dashboard/projects/"+encodeURIComponent(projectId)}>Open monitored project →</a>{monitoringEnabled&&!recurring&&<><p>For personal GitHub installations you own, allow daily commit checks and automatic rescanning on changes.</p><button disabled={busy} onClick={enableRecurring}>Enable automatic repository checks</button></>}{recurring&&<p role="status">Automatic repository checks enabled.</p>}</>:<button disabled={busy} onClick={monitor}>Keep technologies monitored</button>}</>:<p>Monitoring is unavailable for this scan because its inventory could not be verified as complete.</p>}
    </section>}
  </div>;
}
