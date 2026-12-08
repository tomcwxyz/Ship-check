"use client";
import { useState } from "react";

export default function BillingPreview({active=false}:{active?:boolean}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function open(action:"checkout"|"portal"){
    if(busy)return;
    setBusy(true);setError("");
    try{
      const res=await fetch("/api/billing/preview?action="+action,{method:"POST",credentials:"same-origin",cache:"no-store"});
      const data=await res.json();
      if(!res.ok||typeof data.url!=="string")throw new Error(data.error||"Could not open billing.");
      const url=new URL(data.url);
      if(url.protocol!=="https:"||!["checkout.stripe.com","billing.stripe.com"].includes(url.hostname))throw new Error("Unexpected billing URL.");
      window.location.assign(url.href);
    }catch(e){setError(e instanceof Error?e.message:"Could not open billing.");}
    finally{setBusy(false);}
  }
  return <section className="dashboard-panel">
    <p className="section-index">BILLING TEST ONLY</p>
    <h2>Cloud Monitoring · £5/month</h2>
    <p>Test-mode subscription checkout. No real payments are taken. An active test subscription unlocks Cloud Monitoring.</p>
    <div className="billing-actions">
      <button type="button" className="auth-primary" disabled={busy} onClick={()=>void open(active?"portal":"checkout")}>{active?"Manage test subscription":"Start test subscription"}</button>
      {active ? <a className="auth-secondary" href="/import">Return to your scan draft</a> : <button className="auth-secondary" type="button" disabled={busy} onClick={()=>void open("portal")}>Manage existing subscription</button>}
    </div>
    {active&&<p role="status">Test subscription active.</p>}
    {error&&<p className="auth-error" role="alert">{error}</p>}
  </section>;
}
