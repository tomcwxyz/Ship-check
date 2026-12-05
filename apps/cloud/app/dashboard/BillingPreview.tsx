"use client";
import { useState } from "react";

export default function BillingPreview(){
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
    <p>Test-mode subscription checkout. No real payments or monitoring entitlements are changed by this preview.</p>
    <button type="button" className="auth-primary" disabled={busy} onClick={()=>void open("checkout")}>Test subscription checkout</button>
    <p><button type="button" disabled={busy} onClick={()=>void open("portal")}>Manage test subscription</button></p>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
