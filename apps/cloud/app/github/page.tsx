import RepositorySelection from "./RepositorySelection";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { verifiedIdentity, subjectHash } from "../../lib/neonAuth";
import { githubOAuthConfig, openGithubValue, githubInstallations, githubRepositories, SESSION_COOKIE, type AccessibleGitHubRepository } from "../../lib/githubOAuth";
export const dynamic="force-dynamic";
export default async function GitHubRepositories({searchParams}:{searchParams:Promise<{error?:string;installation?:string;page?:string;installationsPage?:string}>}) {
  const config=githubOAuthConfig();
  const identity=await verifiedIdentity((await headers()).get("cookie"));
  if(!identity) redirect("/auth");
  const params=await searchParams;
  const token=config?openGithubValue((await cookies()).get(SESSION_COOKIE)?.value,subjectHash(identity.id),"session",config.clientSecret):null;
  let installs:Awaited<ReturnType<typeof githubInstallations>>|null=null;
  let repos:{repositories:AccessibleGitHubRepository[];total:number}|null=null;
  let error=Boolean(params.error);
  const installation=Number(params.installation);
  const page=Math.max(1,Number(params.page)||1);
  const installationsPage=Math.max(1,Number(params.installationsPage)||1);
  if(token) try {
    installs=await githubInstallations(token,installationsPage);
    if(Number.isSafeInteger(installation)&&installs.installations.some(i=>i.id===installation)) repos=await githubRepositories(token,installation,page);
  } catch { error=true; }
  return <main className="cloud-shell">
    <header className="masthead"><a className="wordmark" href="/"><span className="wordmark-mark">✳</span><span>ship<span className="wordmark-slash">/</span>check</span></a><nav><a href="/dashboard">Projects</a><a href="https://check.good-ship.co.uk">Free scans</a></nav></header>
    <section className="dashboard-intro"><p className="eyebrow">REPOSITORY CONNECTIONS</p><h1>Connect GitHub.</h1><p>Choose which repositories Ship Check may read. Nothing is written back to your code.</p></section>
    <section className="dashboard-panel">
      {!config ? <p>Private repository connections are not yet available.</p> : <>
        {error&&<p role="alert">GitHub access could not be verified. Reconnect and try again.</p>}
        <p><a href={`https://github.com/apps/${config.slug}/installations/new`}>Install Ship Check on selected repositories</a> · <a href="/api/github/start">{token?"Reconnect GitHub":"Authorise GitHub"}</a></p>
        {installs&&<><h2>Installations</h2><p>Only installations available to your GitHub account are listed.</p>
          {installs.installations.length===0?<p>No accessible installations. Install the app first.</p>:<ul>{installs.installations.map(i=><li key={i.id}><a href={`/github?installation=${i.id}&installationsPage=${installationsPage}`}>{i.account?.login||"Installation "+i.id}</a></li>)}</ul>}
          {installationsPage>1&&<a href={`/github?installationsPage=${installationsPage-1}`}>Previous installations</a>}
          {installs.total>installationsPage*100&&<a href={`/github?installationsPage=${installationsPage+1}`}>Next installations</a>}
        </>}
        {repos&&<><h2>Accessible repositories</h2><p>{process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED==="1"?"Select a branch and run a private check. Three checks per account each UTC day.":"Repository discovery preview. Scanning is not enabled yet."}</p>
          {repos.repositories.length===0?<p>No readable repositories on this page.</p>:<ul>{repos.repositories.map(repo=><li key={repo.repositoryId}>{repo.fullName} · {repo.private?"Private":"Public"} · {repo.defaultBranch}<RepositorySelection installationId={repo.installationId} repositoryId={repo.repositoryId} page={page} defaultBranch={repo.defaultBranch} scanEnabled={process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED==="1"} monitoringEnabled={process.env.SHIP_CHECK_GITHUB_MONITORING_ENABLED==="1"}/></li>)}</ul>}
          {page>1&&<a href={`/github?installation=${installation}&installationsPage=${installationsPage}&page=${page-1}`}>Previous repositories</a>}
          {repos.total>page*100&&<a href={`/github?installation=${installation}&installationsPage=${installationsPage}&page=${page+1}`}>Next repositories</a>}
        </>}
      </>}
    </section>
  </main>;
}
