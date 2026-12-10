import { hasCloudSubscription } from "../../../../lib/entitlements";
import { headers } from "next/headers";
import TechnologyMonitoring from "./TechnologyMonitoring";
import RepositoryMonitoring from "./RepositoryMonitoring";
import {getRepositoryMonitoring} from "../../../../lib/repositoryMonitoring";
import { notFound, redirect } from "next/navigation";
import { cloudDatabase, cloudRuntime } from "../../../../lib/cloudRuntime";
import { verifiedIdentity, subjectHash } from "../../../../lib/neonAuth";

export const dynamic = "force-dynamic";

export default async function ProjectHistory({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const h = await headers();
  const identity = await verifiedIdentity(h.get("cookie"));
  if (!identity) redirect("/auth");
  const principal = { schemaVersion: "0.1" as const, authSubjectHash: subjectHash(identity.id) };
  let project: Awaited<ReturnType<ReturnType<typeof cloudRuntime>["historyService"]["getProject"]>>;
  let timeline: Awaited<ReturnType<ReturnType<typeof cloudRuntime>["historyService"]["getTimeline"]>>|null=null;
  try {
    project = await cloudRuntime().historyService.getProject(principal,id);

  } catch {
    notFound();
  }
  if(!(await hasCloudSubscription(cloudDatabase(),project.accountId))) redirect("/dashboard?billing=required");
  const repositoryStatus=process.env.SHIP_CHECK_GITHUB_MONITORING_ENABLED==="1"?await getRepositoryMonitoring(cloudDatabase(),project.accountId,id):null;
  const eventCount=await cloudDatabase().query<{present:boolean}>("SELECT EXISTS(SELECT 1 FROM ship_check_history_events WHERE project_id=$1) AS present",[id]);
  if(eventCount.rows[0]?.present)timeline=await cloudRuntime().historyService.getTimeline(principal,id);
  const latest = timeline?.latestAttention;
  const events = [...(timeline?.events??[])].reverse().slice(0,50);
  return <main className="cloud-shell">
    <header className="masthead">
      <a className="wordmark" href="/dashboard"><span className="wordmark-mark">✳</span><span>ship<span className="wordmark-slash">/</span>check</span></a>
      <nav><a href="/dashboard">← All projects</a></nav>
    </header>
    <section className="dashboard-intro">
      <p className="eyebrow">PROJECT ASSURANCE HISTORY</p>
      <h1>{project.displayName || "Untitled project"}</h1>
      {timeline&&latest?<><p>Last scanned {new Date(timeline.latestAt).toLocaleString("en-GB")}. This is evidence from the last reported scan, not a guarantee about what is deployed now.</p>
      <div className="history-stats">
        <div><b>{latest.findings}</b><span>Findings</span></div>
        <div><b>{latest.unverified}</b><span>Still to verify</span></div>
        <div><b>{latest.checkErrors}</b><span>Check errors</span></div>
        <div><b>{latest.coverage.notAssessed}</b><span>Areas not assessed</span></div>
      </div></>:<p role="status">{repositoryStatus?"Your first scan has been requested. Its status is shown below. No findings are available until the scan completes.":"No scan history is available yet."} <a href={`/dashboard/projects/${id}`}>Refresh status</a></p>}
    </section>
    <section className="dashboard-panel">
      <p className="section-index">01 / TREND</p>
      <h2>Scan history</h2>
      <p>Only summary assurance metadata is retained. Changed counts do not necessarily mean an issue was fixed; check rule and coverage continuity.</p>
      <div className="event-list">{events.map(({ event, continuity })=><article key={event.scan.identity.value} className="event-item">
        <div><b>{new Date(event.scan.generatedAt).toLocaleString("en-GB")}</b><span>Engine {event.scan.engineVersion} · {event.counts.findings} findings · {event.counts.unverified} unanswered</span></div>
        <small>{continuity ? (continuity.ruleset === "changed" ? "Ruleset changed · " : "") + (continuity.coverageChanged ? "Coverage changed" : "Comparable scan") : "Baseline scan"}</small>
      </article>)}</div>
      {timeline && timeline.eventCount > events.length && <p>Showing the latest {events.length} of {timeline.eventCount} scans.</p>}
    </section>
    {process.env.SHIP_CHECK_TECH_MONITORING_ENABLED === "1" && <TechnologyMonitoring projectId={id} />}
    {repositoryStatus&&<RepositoryMonitoring projectId={id} status={{...repositoryStatus,last_checked_at:repositoryStatus.last_checked_at?new Date(repositoryStatus.last_checked_at).toISOString():null,last_scanned_at:repositoryStatus.last_scanned_at?new Date(repositoryStatus.last_scanned_at).toISOString():null,next_check_at:new Date(repositoryStatus.next_check_at).toISOString()}}/>}
    <footer className="cloud-footer">Ship Check Cloud · <a href="/dashboard">Return to your projects</a></footer>
  </main>;
}
