"use client";

import {useEffect,useState} from "react";

import {KEY,readDraft,writeDraft,type Handoff} from "../../lib/monitoringDraft";

export default function ImportScanPage() {
  const [handoff,setHandoff]=useState<Handoff|null>(null);
  const [name,setName]=useState("My monitored project");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<string|null>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    try {
      const encoded=window.location.hash.slice(1);
      const draft=readDraft(window.sessionStorage,encoded);
      if(!draft)return;
      writeDraft(window.sessionStorage,draft);
      setHandoff(draft.handoff);
      setName(draft.displayName);
      if(encoded) window.history.replaceState(null,"","/import");
    } catch {
      setError("This scan handoff could not be saved. Enable browser session storage or run a fresh scan in Playground.");
    } finally {setReady(true);}
  },[]);
  function editName(value:string){
    setName(value);
    if(handoff){try{writeDraft(window.sessionStorage,{handoff,displayName:value});}catch{setError("Could not preserve this draft in your browser.");}}
  }
  async function save(){
    if(!handoff||busy||!name.trim())return;
    setBusy(true);setError("");
    try {
      writeDraft(window.sessionStorage,{handoff,displayName:name.trim()});
      const response=await fetch("/api/monitoring/import",{
        method:"POST",credentials:"same-origin",headers:{"content-type":"application/json"},
        body:JSON.stringify({handoff,displayName:name.trim()})
      });
      if(response.status===401){
        // Browser session storage holds source-free data only, temporarily,
        // so sign-in never needs a report, code path or token in its URL.
        window.location.assign("/auth?next=/import");
        return;
      }
      if(response.status===402){window.location.assign("/dashboard?billing=required");return;}
      const body:unknown=await response.json();
      if(!response.ok||!body||typeof body!=="object") throw new Error("Cloud could not accept this scan.");
      const receipt=body as {projectId?:unknown;error?:unknown};
      if(typeof receipt.projectId!=="string") throw new Error(typeof receipt.error==="string"?receipt.error:"Cloud could not accept this scan.");
      window.sessionStorage.removeItem(KEY);
      setResult(receipt.projectId);
      setHandoff(null);
    } catch(e) {
      setError(e instanceof Error?e.message:"Cloud could not accept this scan. Please retry.");
    } finally {setBusy(false);}
  }
  return <main className="cloud-shell">
    <header className="masthead"><a className="wordmark" href="/dashboard"><span className="wordmark-mark">✳</span>ship/check</a>
      <nav><a href="/dashboard">Your projects</a></nav>
    </header>
    <section className="dashboard-intro">
      <p className="eyebrow">SCAN → CLOUD</p>
      <h1>Keep this monitored.</h1>
      <p>Continue from the Playground into your own Cloud account. Cloud Monitoring is £5 per account per month. Checkout currently uses Stripe test mode; no real payment is taken. Only a source-free scan summary, identified AI models and CMS components, and public website hints are shared. We never transfer the full report or source files.</p>
    </section>
    <section className="dashboard-panel">
      {!ready ? <p role="status">Restoring your scan…</p> : result ? <>
        <h2>Monitoring enabled.</h2>
        <p>Your project is in Cloud. You'll see new notices independently of future scans. Re-run and share a scan to update its discovered inventory.</p>
        <p><a className="cloud-cta" href={"/dashboard/projects/"+result}>View monitored project</a></p>
      </> : handoff ? <>
        <h2>Save this project</h2>
        <p>{handoff.inventory.components.length} source-declared technologies · {(handoff.inventory.siteHints??[]).length} website fingerprints. Empty inventories are still valid: a scan may find nothing that can be monitored.</p>
        <label style={{display:"grid",gap:8,maxWidth:450}}>Project name
          <input style={{padding:12,borderRadius:7,border:"1px solid #aab9ad",font:"inherit"}} value={name} maxLength={120} disabled={busy} onChange={e=>editName(e.target.value)} />
        </label>
        <p>Monitoring is optional. Selecting the button below gives Cloud permission to retain this minimal inventory and compare it with provider notices. Public CMS recognition does not verify plugin versions.</p>
        <button className="auth-primary" type="button" onClick={()=>void save()} disabled={busy||!name.trim()}>{busy?"Connecting…":"Keep this project monitored"}</button>
        <p className="auth-help">You'll be asked to sign in if necessary. Your chosen project name and scan will be waiting for you when you return. No GitHub Actions or repository access is required.</p>
      </> : <>
        <h2>No scan ready to connect</h2>
        <p>Run a scan in the <a href="https://check.good-ship.co.uk">Playground</a>, then choose <strong>Keep this project monitored</strong> in the results.</p>
      </>}
      {error&&<p role="alert" className="auth-error">{error}</p>}
    </section>
  </main>;
}
