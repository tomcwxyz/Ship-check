"use client";
import { useState } from "react";
import { compareScanReports, renderComparisonMarkdown, type ReportComparison } from "../lib/comparison";
import { parseComparisonReport, MAX_COMPARISON_BYTES } from "../lib/comparisonInput";
import type { ScanReport } from "../lib/types";

export default function ReportComparisonPanel({report}:{report:ScanReport}) {
  const [baseline,setBaseline]=useState<ScanReport|null>(null);
  const [name,setName]=useState("");
  const [error,setError]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [comparison,setComparison]=useState<ReportComparison|null>(null);
  async function load(file:File|undefined){
    setBaseline(null);setComparison(null);setConfirmed(false);setError("");setName("");
    if(!file)return;
    if(file.size>MAX_COMPARISON_BYTES){setError("Choose a report under 2 MB.");return;}
    try{const parsed=parseComparisonReport(await file.text());setBaseline(parsed);setName(file.name);}
    catch{setError("Could not read a complete Ship Check JSON report. Example reports are not supported.");}
  }
  function compare(){
    if(!baseline||!confirmed)return;
    try{setComparison(compareScanReports(baseline,parseComparisonReport(JSON.stringify(report))));setError("");}
    catch{setError("These reports cannot be compared. Run a fresh scan with the same ruleset.");}
  }
  function download(){
    if(!comparison)return;
    const url=URL.createObjectURL(new Blob([renderComparisonMarkdown(comparison)],{type:"text/markdown"}));
    const a=document.createElement("a");a.href=url;a.download="ship-check-comparison.md";a.click();setTimeout(()=>URL.revokeObjectURL(url),200);
  }
  return <details className="product-panel">
    <summary><strong>Compare with an earlier scan</strong></summary>
    <p>Load a JSON report from Desktop, CLI or Playground. Comparison happens in your browser; no report is uploaded.</p>
    <label>Earlier report <input type="file" accept=".json,application/json" onChange={e=>void load(e.target.files?.[0])}/></label>
    {baseline&&<div>
      <p>{name} · {baseline.project.path} · {new Date(baseline.generatedAt).toLocaleString("en-GB")}</p>
      <label><input type="checkbox" checked={confirmed} onChange={e=>{setConfirmed(e.target.checked);setComparison(null);}}/> I confirm both reports concern the same project.</label>
      <p><button type="button" className="secondary" disabled={!confirmed} onClick={compare}>Compare reports</button></p>
    </div>}
    {error&&<p role="alert" className="form-error">{error}</p>}
    {comparison&&(comparison.comparable?<div>
      <h3>What changed</h3>
      <p>Source snapshot: {comparison.sourceSnapshot}. A finding no longer active is not proof of remediation.</p>
      {([["Findings",comparison.findings],["Unanswered controls",comparison.gaps],["Observed surfaces",comparison.surfaces]] as const).map(([title,groups])=><section key={title}>
        <h4>{title}</h4>
        {Object.entries(groups).map(([key,items])=><details key={key}><summary>{key.replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase())}: {items.length}</summary>{items.length>0&&<ul>{items.map((item:{id:string;title:string})=><li key={item.id}>{item.title}</li>)}</ul>}</details>)}
      </section>)}
      <button type="button" className="secondary" onClick={download}>Download comparison (Markdown)</button>
    </div>:<p role="status">{comparison.reason}</p>)}
  </details>;
}
