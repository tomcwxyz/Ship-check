"use client";
import { useState } from "react";

export default function BillingPreview({status="none",available=true}:{status?:string;available?:boolean}){
  const active=["active","trialing"].includes(status);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function open(action:"checkout"|"portal"){
    if(busy)return;
    setBusy(true);setError("");
    try{
      const res=await fetch("/api/billing/live?action="+action,{method:"POST",credentials:"same-origin",cache:"no-store"});
      const data=await res.json();
      if(!res.ok||typeof data.url!=="string")throw new Error(data.error||"Could not open billing.");
      const url=new URL(data.url);
      if(url.protocol!=="https:"||!["checkout.stripe.com","billing.stripe.com"].includes(url.hostname))throw new Error("Unexpected billing URL.");
      window.location.assign(url.href);
    }catch(e){setError(e instanceof Error?e.message:"Could not open billing.");}
    finally{setBusy(false);}
  }
  if(status==="complimentary") return <section className="dashboard-panel"><p className="section-index">CLOUD SUBSCRIPTION</p><h2>Complimentary access</h2><p>Your Cloud Monitoring subscription is free. No payment details required.</p><a className="auth-secondary" href="/import">Return to your scan draft</a></section>;
  return <section className="dashboard-panel">
    <p className="section-index">CLOUD SUBSCRIPTION</p>
    <h2>Cloud Monitoring · £5/month</h2>
    <p>New subscribers receive seven days free, then £5/month automatically unless cancelled. Payment details are required to start. Cancel through Manage subscription.</p>
    <div className="billing-actions">
      <button type="button" className="auth-primary" disabled={busy||!available} onClick={()=>void open(active?"portal":"checkout")}>{active?"Manage subscription":"Start 7-day free trial"}</button>
      {active ? <a className="auth-secondary" href="/import">Return to your scan draft</a> : <button className="auth-secondary" type="button" disabled={busy||!available} onClick={()=>void open("portal")}>Manage existing subscription</button>}
    </div>
    {active&&<p role="status">{status==="trialing"?"Your free trial is active.":"Subscription active."}</p>}
    {!available&&<p role="status">Checkout is temporarily unavailable. Free scans remain available.</p>}
    {error&&<p className="auth-error" role="alert">{error}</p>}
  </section>;
}
