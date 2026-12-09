"use client";
import {useState} from "react";
type Status={branch:string;state:string;last_commit:string|null;last_checked_at:string|null;last_scanned_at:string|null;next_check_at:string};
export default function RepositoryMonitoring({projectId,status}:{projectId:string;status:Status}){
  const [disconnected,setDisconnected]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function disconnect(){
    if(!window.confirm("Stop automatic repository scans? Your existing scan history and technology notices remain."))return;
    setBusy(true);setError("");
    try{const r=await fetch("/api/github/monitoring",{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({projectId})});if(!r.ok)throw new Error();setDisconnected(true);}
    catch{setError("Could not disconnect the repository. Please retry.");}finally{setBusy(false);}
  }
  const date=(value:string|null)=>value?new Date(value).toLocaleString("en-GB"):"Not yet";
  return <section className="dashboard-panel"><h2>Automatic repository checks</h2>
    {disconnected?<p role="status">Disconnected. No further automatic source scans will be started.</p>:<>
      <p>Branch: <code>{status.branch}</code> · {status.state==="active"?"Active":status.state==="paused-billing"?"Paused — subscription required":status.state==="paused-access"?"Paused — reconnect GitHub": "Retry scheduled"}</p>
      <p>Last checked: {date(status.last_checked_at)} · Last scanned: {date(status.last_scanned_at)}</p>
      {status.last_commit&&<p>Last scanned commit: <code>{status.last_commit.slice(0,12)}</code></p>}
      {status.state!=="paused-access"&&<p>Next check due: {date(status.next_check_at)}</p>}
      <p>Only new commits trigger a scan. The last successful inventory is retained if a check fails.</p>
      {status.state==="paused-access"&&<p><a href="/github">Reconnect and enable monitoring again</a></p>}
      <button disabled={busy} onClick={disconnect}>{busy?"Disconnecting…":"Disconnect repository"}</button>
      {error&&<p role="alert">{error}</p>}
    </>}
  </section>;
}
