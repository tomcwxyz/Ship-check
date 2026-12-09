"use client";
import { useState, type FormEvent } from "react";
export default function RepositorySelection({installationId,repositoryId,page,defaultBranch}:{installationId:number;repositoryId:string;page:number;defaultBranch:string}){
  const [branch,setBranch]=useState(defaultBranch);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [commit,setCommit]=useState("");
  async function select(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setBusy(true);setError("");setCommit("");
    try{
      const response=await fetch("/api/github/selection",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({installationId,repositoryId:Number(repositoryId),page,branch}),cache:"no-store"});
      const result=await response.json();
      if(!response.ok||typeof result.commit!=="string")throw new Error("Repository or branch access could not be verified.");
      setCommit(result.commit);
    }catch{setError("Repository or branch access could not be verified. Reconnect GitHub if necessary.");}
    finally{setBusy(false);}
  }
  return <form onSubmit={select}><label>Branch <input value={branch} onChange={e=>{setBranch(e.target.value);setCommit("");}} required maxLength={255} disabled={busy}/></label>{" "}
    <button type="submit" disabled={busy}>{busy?"Verifying…":"Verify branch access"}</button>
    {error&&<p role="alert">{error}</p>}{commit&&<p role="status">Access verified · commit <code>{commit.slice(0,12)}</code>. Scanning is not enabled yet.</p>}
  </form>;
}
