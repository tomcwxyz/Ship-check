"use client";
import {useState} from "react";
export default function DisconnectGithub(){
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 async function disconnect(){
  if(!window.confirm("Disconnect GitHub from Ship Check and stop all automatic repository scans? Existing scan history and technology notices will remain. To remove the GitHub App itself, manage its installation in GitHub."))return;
  setBusy(true);setError(false);
  try{const response=await fetch("/api/github/disconnect",{method:"POST"});if(!response.ok)throw new Error();window.location.reload();}
  catch{setError(true);setBusy(false);}
 }
 return <><button type="button" className="auth-switch" disabled={busy} onClick={disconnect}>{busy?"Disconnecting…":"Disconnect GitHub"}</button>{error&&<p role="alert">Could not disconnect GitHub. Please retry.</p>}</>;
}
