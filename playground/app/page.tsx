"use client";
import { groupedAgentBrief } from "../lib/agentBrief";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Coverage, Finding, ScanReport } from "../lib/types";
import { selectFocusedReview } from "../lib/focus";
import ReportComparisonPanel from "./ReportComparisonPanel";

type Mode = "github" | "site";
const SITE_SCAN_AVAILABLE = process.env.NEXT_PUBLIC_SHIP_CHECK_PLAYGROUND_SITE_SCANS_ENABLED === "1";
type Panel = "findings" | "verify" | "coverage" | "technologies";
const demo: ScanReport = {
  schemaVersion: "0.1", tool: { name: "ship-check", version: "demo" },
  project: { path: "example/illustrative-next-app", fileCount: 28 },
  generatedAt: "2026-10-20T12:00:00.000Z",
  packs: ["secure-build"], observations: [],
  checks: Array.from({ length: 18 }, (_, i) => ({ checkId: `example.${i}`, status: i < 12 ? "passed" : i < 16 ? "unverified" : "not-assessed" })),
  summary: { total: 2, critical: 0, high: 1, medium: 1, low: 0, info: 0 },
  findings: [
    { id: "demo-auth", checkId: "example.auth", title: "Check access to a server endpoint",
      summary: "This illustrative project exposes a server action that could trigger paid work without showing an authentication check.",
      severity: "high", confidence: "medium", evidence: [{ path: "app/api/generate/route.ts", line: 18, detail: "An expensive server action is reachable." }],
      remediation: { why: "Unauthorised requests may trigger paid API usage.", fix: "Require server-side authorisation before the action.", verify: "Try the endpoint without a session and confirm it is rejected.", agentPrompt: "Inspect app/api/generate/route.ts. Add a server-side authorisation check before any paid request and test unauthenticated requests." }
    },
    { id: "demo-header", checkId: "example.headers", title: "Content Security Policy needs review",
      summary: "An example deployment lacks a defined content security policy.",
      severity: "medium", confidence: "medium", evidence: [{ detail: "No Content-Security-Policy header was observed." }],
      remediation: { why: "Browser-side defence in depth is reduced.", fix: "Create a suitable CSP and test it with the app.", verify: "Inspect production response headers and check for unintended blocked resources.", agentPrompt: "Implement a suitable Content-Security-Policy for the deployment and verify that application resources still load." }
    }
  ],
  gaps: [
    { id: "demo-rls", checkId:"example.rls", evidence:[], title: "Database permissions not verified", summary: "Source evidence alone cannot establish the live database's permissions.", area: "database", verify: "Use a read-only metadata inspection to confirm grants and row-level security settings." },
    { id: "demo-cron", checkId:"example.cron", evidence:[], title: "Background job authentication unverified", summary: "A scheduled endpoint may depend on a secret set at the host.", area: "access-control", verify: "Verify that the deployed cron route rejects requests without its expected credential." }
  ],
  coverage: [
    { area: "code-security", status: "assessed", detail: "Selected source checks completed." },
    { area: "configuration", status: "partial", detail: "Repository configuration was assessed; hosting controls were not." },
    { area: "database", status: "not-assessed", detail: "No authorised database evidence was provided." },
    { area: "runtime", status: "not-assessed", detail: "No deployment URL was provided." }
  ]
};

function severityClass(value: string) {
  return ["critical", "high", "medium", "low"].includes(value) ? value : "neutral";
}
function downloadable(name: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 200);
}
function markdown(report: ScanReport, example: boolean) {
  return [
    "# Ship Check review", example ? "**Illustrative demonstration — not a real scan.**" : "",
    `Project: ${report.project.path}`,
    `Checks: ${report.checks.length}; findings: ${report.findings.length}; unanswered: ${report.gaps.length}`,
    "## Findings",
    ...report.findings.map(f => `### [${f.severity.toUpperCase()}] ${f.title}\n${f.summary}\n\nFix: ${f.remediation.fix}\nVerify: ${f.remediation.verify}\n\nAgent prompt: ${f.remediation.agentPrompt}`),
    "## Needs verification", ...report.gaps.map(g => `### ${g.title}\n${g.summary}\nVerify: ${g.verify}`),
    "## Coverage", ...report.coverage.map(c => `- ${c.area}: ${c.status}. ${c.detail}`),
    "\nThese checks use available evidence; they do not prove that a project is safe to deploy."
  ].join("\n\n");
}
function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    scan: <><path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/><path d="m9 12 2 2 4-4"/></>,
    github: <><path d="M9 19c-4 1-5-2-6-2"/><path d="M15 22v-3.5a3.5 3.5 0 0 0-1-2.5c3-.3 6-1.5 6-6.5a5 5 0 0 0-1.3-3.4 4.7 4.7 0 0 0-.1-3.4s-1.3-.4-3.6 1.5a13 13 0 0 0-6 0C6.7 2.3 5.4 2.7 5.4 2.7a4.7 4.7 0 0 0-.1 3.4A5 5 0 0 0 4 9.5C4 14.5 7 15.7 10 16a3.5 3.5 0 0 0-1 2.5V22"/></>,
    globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c6 6 6 12 0 18M12 3c-6 6-6 12 0 18"/></>,
    arrow: <><path d="M5 12h14m-6-6 6 6-6 6"/></>,
    copy: <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></>,
    download: <><path d="M12 3v13m-5-5 5 5 5-5M4 18v3h16v-3"/></>,
    tick: <><path d="m5 12 4 4L19 6"/></>,
    alert: <><path d="m12 3 10 18H2L12 3Z"/><path d="M12 9v4m0 4h.01"/></>,
    question: <><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3m0 4h.01"/></>
  };
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name] ?? paths.scan}</svg>;
}
function FindingRow({ item }: { item: Finding }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  return <article className="finding">
    <button className="finding-title" aria-expanded={open} onClick={() => setOpen(!open)}>
      <span className={`severity ${severityClass(item.severity)}`}>{item.severity}</span>
      <span className="finding-main"><strong>{item.title}</strong><small>{item.summary}</small></span>
      <span className="expand">{open ? "−" : "+"}</span>
    </button>
    {open && <div className="finding-detail">
      <p><b>Why it matters</b><br/>{item.remediation.why}</p>
      <p><b>Suggested fix</b><br/>{item.remediation.fix}</p>
      <p><b>How to verify</b><br/>{item.remediation.verify}</p>
      {item.evidence[0] && <p className="evidence"><b>Evidence</b> · {item.evidence[0].path ?? "Runtime/configuration"}{item.evidence[0].line ? `:${item.evidence[0].line}` : ""} — {item.evidence[0].detail}</p>}
      <button className="copy-btn" onClick={async () => { await navigator.clipboard.writeText(item.remediation.agentPrompt); setCopied(true); setTimeout(() => setCopied(false), 2000); }}><Icon name={copied ? "tick" : "copy"}/>{copied ? "Copied" : "Copy instructions for my coding agent"}</button>
    </div>}
  </article>;
}
function encodeHandoff(value: NonNullable<ScanReport["monitoringHandoff"]>, displayName:string):string {
  const bytes=new TextEncoder().encode(JSON.stringify({handoff:value,displayName}));
  if(bytes.byteLength>18_000) throw new Error("This scan has too much metadata for browser handoff.");
  let raw="";
  for(const byte of bytes) raw+=String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}

function Results({ report, example, projectName, onReset }: { report: ScanReport; example: boolean; projectName: string; onReset: () => void }) {
  const [panel, setPanel] = useState<Panel>("findings");
  const [handoffError,setHandoffError]=useState("");
  const [briefStatus,setBriefStatus]=useState("");
  const notAssessed = useMemo(() => report.coverage.filter(c => c.status === "not-assessed").length, [report]);
  const inventory = report.monitoringHandoff?.inventory;
  const technologies = (inventory?.components ?? []).flatMap(value => {
    if (!value || typeof value !== "object") return [];
    const item = value as Record<string, unknown>;
    if (typeof item.id !== "string" || typeof item.kind !== "string") return [];
    return [{id:item.id,kind:item.kind,version:typeof item.version === "string" ? item.version : undefined}];
  });
  const focused = selectFocusedReview(report);
  const cmsFingerprints=(report.observations??[]).filter(o=>o.checkId==="runtime.cms-fingerprint" && /^runtime\.cms-fingerprint:(wordpress|drupal)$/.test(o.id));
  return <section className="results" aria-live="polite">
    <div className="results-head">
      <div><div className="eyebrow">{example ? "ILLUSTRATIVE DEMONSTRATION · NOT A REAL SCAN" : "SCAN COMPLETED"}</div>
        <h2>{example ? "Here's what the results look like." : `Review of ${projectName}`}</h2>
        <p className="subtle">{example ? report.project.path : projectName} · {report.checks.length} checks · {example ? "Example findings only" : "Ship-check " + report.tool.version}</p>
      </div><button className="quiet" onClick={onReset}>↶ New scan</button>
    </div>
    <div className="stats">
      <div><b>{report.findings.length}</b><span>Findings</span></div>
      <div><b>{report.gaps.length}</b><span>To verify</span></div>
      <div><b>{notAssessed}</b><span>Areas not assessed</span></div>
    </div>
    {cmsFingerprints.length>0&&<div className="site-cms-finding" aria-label="Website technology detected">
      <strong><Icon name="globe"/> Website technology recognised</strong>
      {cmsFingerprints.map(o=><p key={o.id}>{o.summary} No installed plugin or module versions were verified. To monitor them, install the connector on a website you administer.</p>)}
    </div>}
    <p className="disclaimer"><Icon name="alert"/> No findings does not mean safe to ship. These checks assess only the evidence available.</p>
    {focused.type !== "none" && <aside className="product-panel">
      <div className="eyebrow">SUGGESTED NEXT STEP</div>
      <h3>{focused.title}</h3>
      <p>{focused.action === "fix" ? focused.fix : focused.verify}</p>
      <button type="button" className="secondary" onClick={() => setPanel(focused.action === "fix" ? "findings" : "verify")}>{focused.action === "fix" ? "Review findings" : "Review unanswered questions"}</button>
    </aside>}
    <div className="tabs" role="tablist" aria-label="Scan results">
      {([["findings", "What needs fixing"], ["verify", "What needs checking"], ["coverage", "What we inspected"], ["technologies", "Technologies"]] as const).map(([id, label]) =>
        <button key={id} type="button" role="tab" aria-selected={panel === id} className={panel === id ? "selected" : ""} onClick={() => setPanel(id)}>{label}</button>)}
    </div>
    {report.findings.length > 1 && <div className="actions" style={{marginTop:16}}><button className="secondary" type="button" onClick={async()=>{try{await navigator.clipboard.writeText((example?"ILLUSTRATIVE EXAMPLE — not a real scan.\n\n":"")+groupedAgentBrief(report.findings));setBriefStatus("Copied repair brief");}catch{setBriefStatus("Could not copy; download the brief instead.");}}}><Icon name="copy"/> Copy all findings for coding agent</button><button className="secondary" type="button" onClick={()=>downloadable("ship-check-agent-brief.md",(example?"ILLUSTRATIVE EXAMPLE — not a real scan.\n\n":"")+groupedAgentBrief(report.findings),"text/markdown")}><Icon name="download"/> Repair brief</button><span role="status">{briefStatus}</span></div>}
    <div className="tab-panel" role="tabpanel">
      {panel === "findings" && (report.findings.length ? [...report.findings].sort((a,b) => ["critical","high","medium","low","info"].indexOf(a.severity) - ["critical","high","medium","low","info"].indexOf(b.severity)).map(f => <FindingRow key={f.id} item={f}/>) : <div className="empty">No confirmed findings in the assessed areas. Check the coverage before deciding what to do next.</div>)}
      {panel === "verify" && (report.gaps.length ? report.gaps.map(g => <article key={g.id} className="gap"><span className="gap-icon"><Icon name="question"/></span><div><h3>{g.title}</h3><p>{g.summary}</p><div className="verify"><b>How to check:</b> {g.verify}</div></div></article>) : <div className="empty">No explicit unanswered controls surfaced. This is not full coverage.</div>)}
      {panel === "technologies" && <div>
        <h3>Recognised technologies</h3>
        <p>Source declarations are not proof of live use. Website fingerprints do not verify installed plugins.</p>
        {technologies.length ? technologies.map(t => <article className="gap" key={t.kind+":"+t.id}><div><h3>{t.id}</h3><p>{t.kind.replaceAll("-"," ")}{t.version ? " · "+t.version : " · version not established"}</p></div></article>) : <p>{inventory?.sourceInventory === "complete" ? "No supported technology identifiers were recognised in the inspected source." : "A source inventory was not available from this scan."}</p>}
        {cmsFingerprints.map(o => <article className="gap" key={o.id}><div><h3>{o.title}</h3><p>{o.summary} — public fingerprint only.</p></div></article>)}
      </div>}
      {panel === "coverage" && report.coverage.map((c: Coverage) => <div key={c.area} className="coverage"><span className={`coverage-dot ${c.status}`}/><div><b>{c.area.replaceAll("-", " ")}</b><p>{c.detail}</p></div><span className="coverage-status">{c.status.replace("-", " ")}</span></div>)}
    </div>
    {!example && <ReportComparisonPanel report={report} />}
    {!example && <div className="disclaimer" style={{marginTop:24,display:"grid",gap:10}}>
      <strong>Keep an eye on this project with Ship Check Cloud</strong>
      <span>Monitor discovered AI models and relevant WordPress/Drupal security notices after this scan. Cloud stores only a source-free summary and recognised technology identifiers, with your consent. No GitHub Actions required. Cloud monitoring is an optional service; £5 per account per month; seven days free, then £5/month unless cancelled.</span>
      {report.monitoringHandoff
        ? <button type="button" className="primary" style={{justifySelf:"start"}} onClick={()=>{
            try {
              const encoded=encodeHandoff(report.monitoringHandoff!,projectName);
              window.location.assign("https://cloud-check.good-ship.co.uk/import#"+encoded);
            } catch(e) {setHandoffError(e instanceof Error?e.message:"Could not continue to Cloud.");}
          }}>Keep this project monitored <Icon name="arrow"/></button>
        : <span className="hint">Monitoring handoff isn't available from this scanner version yet. The scan report is still available to download.</span>}
      {handoffError && <span role="alert" className="form-error">{handoffError}</span>}
    </div>}
    <div className="results-footer">
      <span className="subtle">Keep the report to share with a developer or agent.</span>
      <div className="actions">
        <button className="secondary" onClick={() => downloadable("ship-check-review.md", markdown(report, example), "text/markdown")}><Icon name="download"/> Markdown</button>
        <button className="secondary" onClick={() => downloadable("ship-check-report.json", JSON.stringify({ ...report, ...(example ? { _illustrative: true } : {}) }, null, 2), "application/json")}><Icon name="download"/> JSON</button>
      </div>
    </div>
  </section>;
}
export default function Page() {
  const [mode, setMode] = useState<Mode>("github");
  const [url, setUrl] = useState("");
  const [vulnerabilityIntelligence, setVulnerabilityIntelligence] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<ScanReport | null>(null);
  const [example, setExample] = useState(false);
  const [projectName,setProjectName]=useState("");
  const resultsRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!report||!resultsRef.current)return;
    const node=resultsRef.current;
    node.focus({preventScroll:true});
    node.scrollIntoView({block:"start",behavior:"instant"});
  },[report]);
  async function scan(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    setError(""); setBusy(true); setReport(null);
    try {
      const response = await fetch("/api/scan", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: mode, url, vulnerabilityIntelligence }), cache: "no-store" });
      const data: unknown = await response.json();
      if (!data || typeof data !== "object") throw new Error("An unexpected response was received.");
      const payload = data as { report?: ScanReport; projectName?: string; error?: string };
      if (!response.ok || !payload.report) throw new Error(payload.error || "Scan could not complete.");
      setProjectName(payload.projectName?.trim().slice(0,120) || "My monitored project");
      setExample(false); setReport(payload.report);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Scan failed."); }
    finally { setBusy(false); }
  }
  function showExample() { if(busy)return; setError(""); setExample(true); setReport(demo); }
  function reset() { setReport(null); setExample(false); setError(""); window.scrollTo({ top: 0, behavior: "smooth" }); }
  return <main>
    <header className="masthead">
      <a className="wordmark" href="/" aria-label="Ship Check home"><span className="mark">✳</span><span>ship<span className="muted-mark">/</span>check</span></a>
      <nav><a href="https://cloud-check.good-ship.co.uk">Cloud Monitoring</a><a href="https://github.com/tomcwxyz/Ship-check/releases">Desktop</a><a href="/source" target="_blank" rel="noreferrer">Source code ↗</a><a href="/guide" target="_blank" rel="noreferrer">CLI guide ↗</a></nav>
    </header>
    <section className="hero">
      <div className="hero-content">
        <div className="eyebrow"><span className="live-dot"/> PUBLIC PLAYGROUND <span className="middot">·</span> NO LOGIN</div>
        <h1>Before you ship,<br/><em>check.</em></h1>
        <p className="hero-lede">{SITE_SCAN_AVAILABLE ? "Scan a public GitHub repository or website." : "Scan a public GitHub repository."} See what needs fixing, what remains unverified, and where to focus before you launch.</p>
      </div>
      <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="hero-symbol">✓</div><div className="orbit-note orbit-note-top">Understand</div><div className="orbit-note orbit-note-bottom">Improve</div></div>
    </section>
    <section className="scan-section" aria-labelledby="scan-title">
      <div className="section-index">01 / START HERE</div>
      <div className="scan-grid">
        <div className="scan-intro"><h2 id="scan-title">A second pair<br/>of eyes.</h2><p>No installation or sign-up to scan a public GitHub repository{SITE_SCAN_AVAILABLE ? " or website" : ""}. Choose to keep it monitored afterwards.</p><p className="micro">You get 3 scans per day. We don't keep your source code or scan history.</p></div>
        <form className="scan-card" onSubmit={scan}>
          <div className="mode-switch" role="group" aria-label="What to scan">
            <button type="button" disabled={busy} aria-pressed={mode === "github"} className={mode === "github" ? "active" : ""} onClick={() => { setMode("github"); setUrl(""); setError(""); }}><Icon name="github"/> GitHub repo</button>
            <button type="button" disabled={busy||!SITE_SCAN_AVAILABLE} title={SITE_SCAN_AVAILABLE ? "Scan a public website" : "Website scanning is being safety-tested"} aria-pressed={mode === "site"} className={mode === "site" ? "active" : ""} onClick={() => { setMode("site"); setUrl(""); setError(""); setVulnerabilityIntelligence(false); }}><Icon name="globe"/> Website</button>
          </div>
          <label htmlFor="project-url">{mode === "github" ? "Public GitHub repository" : "Public website URL"}</label>
          <input id="project-url" disabled={busy} type="text" autoComplete="off" spellCheck={false} maxLength={500} required value={url} onChange={e => setUrl(e.target.value)} placeholder={mode === "github" ? "https://github.com/owner/repository" : "https://your-app.example"} />
          <p className="hint">{mode === "github" ? "Selected source and configuration checks for public repositories." : "Reads public HTTPS metadata and a small HTML sample to suggest WordPress or Drupal. Does not inspect installed plugins or perform vulnerability probing."}</p>
          {mode === "github" && process.env.NEXT_PUBLIC_SHIP_CHECK_PRIVATE_CHECKS_ENABLED === "1" && <p className="hint">Private repository? <a href="https://cloud-check.good-ship.co.uk/github">Sign in and connect GitHub to check it free.</a></p>}
          {mode === "github" && <label className="hint" style={{display:"flex",gap:"0.65rem",alignItems:"flex-start",cursor:"pointer"}}><input type="checkbox" disabled={busy} checked={vulnerabilityIntelligence} onChange={e=>setVulnerabilityIntelligence(e.target.checked)} style={{width:"auto",marginTop:"0.2rem"}} /><span><b>Check known dependency vulnerabilities (optional)</b><br/>This may send package names and versions to OSV and request official Node.js release information. It does not send application source files. Networked checking may take longer.</span></label>}
          {error && <div className="form-error" role="alert">{error}</div>}
          <button type="submit" className="primary" disabled={busy || !url.trim()}><Icon name="scan"/>{busy ? "Checking your project…" : "Check my project"}<Icon name="arrow"/></button>
          {report&&!example&&<div className="scan-complete" role="status"><strong>Scan complete.</strong> {report.findings.length} findings · {report.gaps.length} to verify. <a href="#results">View results</a></div>}
          {busy && <p className="hint" role="status">An isolated, temporary scan is running. This may take a little time; keep this tab open.</p>}
          <div className="form-foot"><span><Icon name="tick"/> No account</span><span><Icon name="tick"/> No permanent storage</span></div>
        </form>
      </div>
    </section>
    {report && <div id="results" ref={resultsRef} tabIndex={-1} aria-label="Scan results"><Results key={example ? "demo" : report.generatedAt} report={report} example={example} projectName={projectName} onReset={reset}/></div>}
    {!report&&<section className="example-section">
      <div><div className="eyebrow">JUST LOOKING?</div><h2>See what you'd get.</h2><p>Explore a clearly labelled, illustrative report first. No scan allowance used.</p></div>
      <button className="example-link" type="button" disabled={busy} onClick={showExample}>Explore example results <Icon name="arrow"/></button>
    </section>}
    <section className="example-section">
      <div><div className="eyebrow">ONE TOOL, DIFFERENT WAYS TO CHECK</div><h2>Check for free. Monitor over time.</h2><p>Use Desktop or CLI for private and local projects. Keep recognised technologies monitored in Cloud without sending source code.</p><p>Cloud monitoring: £5/month per account. Seven days free, then £5/month unless cancelled.</p></div>
      <a className="example-link" href="https://cloud-check.good-ship.co.uk">Explore Cloud Monitoring <Icon name="arrow"/></a>
    </section>
    <section className="principles">
      <div className="section-index">02 / OUR APPROACH</div>
      <h2>Clarity, not false confidence.</h2>
      <div className="principle-grid">
        <div><span>01</span><h3>Findings</h3><p>Concrete concerns supported by the evidence we could inspect.</p></div>
        <div><span>02</span><h3>Unanswered questions</h3><p>Important things we can't establish, with guidance for verifying them.</p></div>
        <div><span>03</span><h3>Coverage</h3><p>What was actually checked, and what remains outside the scan.</p></div>
      </div>
    </section>
    <section className="playground-questions" aria-labelledby="questions-heading">
      <div className="section-index">03 / GOOD TO KNOW</div>
      <h2 id="questions-heading">What can Ship Check tell you?</h2>
      <div className="questions-grid">
        <article>
          <h3>Can I scan a GitHub repository?</h3>
          <p>Yes, if it is public. Ship Check reviews selected source code and configuration evidence, then separates findings from things it cannot verify. Known dependency vulnerability lookups are optional.</p>
        </article>
        <article>
          <h3>What about a live website?</h3>
          <p>Public HTTPS checks examine visible security headers and other publicly visible browser evidence. They can suggest WordPress or Drupal, but cannot establish an installed plugin list or replace a full security test.</p>
        </article>
        <article>
          <h3>Do you store my code?</h3>
          <p>No. Playground runs temporary scans and does not retain your source code or reports. If you choose Cloud monitoring afterwards, you explicitly approve sharing a source-free summary and recognised technology identifiers.</p>
        </article>
      </div>
    </section>
    <footer><div className="wordmark"><span className="mark">✳</span> ship/check</div><p>Built by <a href="https://good-ship.co.uk" target="_blank" rel="noreferrer">The Good Ship ↗</a>. Open-source code, transparent limits, practical next actions.</p><p className="small">Ship Check is an assurance aid, not a penetration test or certification. Public playground scans are temporary and subject to limits.</p></footer>
  </main>;
}
