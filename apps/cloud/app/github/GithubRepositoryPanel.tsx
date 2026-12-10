import {githubOAuthConfig,githubInstallations,githubRepositories,type AccessibleGitHubRepository} from "../../lib/githubOAuth";
import {getGithubConnectionToken,githubConnectionExists} from "../../lib/githubConnection";
import {cloudDatabase} from "../../lib/cloudRuntime";
import {listRepositoryMonitoring} from "../../lib/repositoryMonitoring";
import RepositorySelection from "./RepositorySelection";
import DisconnectGithub from "./DisconnectGithub";
export type GithubParams={error?:string;installation?:string;page?:string;installationsPage?:string};
export default async function GithubRepositoryPanel({accountId,params,basePath,subscriptionActive}:{accountId:string;params:GithubParams;basePath:string;subscriptionActive:boolean}){
 const config=githubOAuthConfig();
 if(!config)return <section className="dashboard-panel"><h2>Git repositories</h2><p>GitHub connections are not yet available.</p></section>;
 const db=cloudDatabase();
 let token:string|null=null,connected=false,error=Boolean(params.error);
 let installs:Awaited<ReturnType<typeof githubInstallations>>|null=null;
 let repos:{repositories:AccessibleGitHubRepository[];total:number}|null=null;
 let installation=Number(params.installation);
 const page=Math.max(1,Math.min(1000,Math.floor(Number(params.page)||1)));
 const installationsPage=Math.max(1,Math.min(1000,Math.floor(Number(params.installationsPage)||1)));
 try{
   connected=await githubConnectionExists(db,accountId);
   token=await getGithubConnectionToken(db,accountId,config);
   if(token){
     installs=await githubInstallations(token,installationsPage);
     if(!installs.installations.some(i=>i.id===installation))installation=installs.installations[0]?.id??0;
     if(installation)repos=await githubRepositories(token,installation,page);
   }
 }catch{error=true;}
 const monitored=await listRepositoryMonitoring(db,accountId);
 const canMonitor=subscriptionActive&&process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED==="1"&&process.env.SHIP_CHECK_GITHUB_MONITORING_ENABLED==="1"&&process.env.SHIP_CHECK_TECH_MONITORING_ENABLED==="1";
 const installUrl=`https://github.com/apps/${config.slug}/installations/new`;
 return <section className="dashboard-panel" id="git-repositories">
 <p className="section-index">GIT REPOSITORIES</p>
 <h2>{installs?"Your GitHub repositories":"Connect GitHub"}</h2>
 {error&&<p role="alert">GitHub access could not be verified. Try authorising again; you do not need to reinstall the app.</p>}
 {!installs?<><p>{connected?"Your GitHub connection needs renewed authorisation.":"Already installed Ship Check on GitHub? Authorise your existing installation to see your repositories."}</p><p><a className="cloud-cta" href="/api/github/start">{connected?"Renew GitHub authorisation":"Authorise GitHub"}</a></p><p>First time connecting? <a href={installUrl}>Install Ship Check on selected repositories</a>.</p>{connected&&<DisconnectGithub/>}</>:<>
 <p>GitHub connected. Your connection is saved to your Cloud account.</p>
 <div className="repo-actions"><a href="https://github.com/settings/installations">Manage repository access on GitHub</a><a href="/api/github/start">Reauthorise</a><DisconnectGithub/></div>
 {installs.installations.length===0?<p>No accessible installations. <a href={installUrl}>Install Ship Check on selected repositories</a>.</p>:<>
 <div className="repo-actions">{installs.installations.map(i=><a key={i.id} aria-current={i.id===installation?"page":undefined} href={`${basePath}?installation=${i.id}&installationsPage=${installationsPage}#git-repositories`}>{i.account?.login||"Installation "+i.id}</a>)}</div>
 {installationsPage>1&&<a href={`${basePath}?installationsPage=${installationsPage-1}#git-repositories`}>Previous installations</a>}{" "}
 {installs.total>installationsPage*100&&<a href={`${basePath}?installationsPage=${installationsPage+1}#git-repositories`}>Next installations</a>}
 </>}
 {repos&&<><p>{repos.total} accessible repositories. {canMonitor?"Choose a branch and add it to monitoring.":subscriptionActive?"Repository discovery is enabled. Monitoring is not yet enabled.":"A Cloud subscription is needed for automatic monitoring."}</p>
 {repos.repositories.length===0?<p>No readable repositories on this page.</p>:<div className="project-grid">{repos.repositories.map(repo=><article className="project-card repo-card" key={repo.repositoryId}><span className="eyebrow">{repo.private?"PRIVATE":"PUBLIC"}</span><h3>{repo.fullName}</h3><RepositorySelection installationId={repo.installationId} repositoryId={repo.repositoryId} page={page} defaultBranch={repo.defaultBranch} scanEnabled={process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED==="1"} monitoringEnabled={canMonitor&&repo.canAdminister} monitored={monitored.filter(m=>m.repository_id===repo.repositoryId)}/></article>)}</div>}
 {page>1&&<a href={`${basePath}?installation=${installation}&installationsPage=${installationsPage}&page=${page-1}#git-repositories`}>Previous repositories</a>}{" "}
 {repos.total>page*100&&<a href={`${basePath}?installation=${installation}&installationsPage=${installationsPage}&page=${page+1}#git-repositories`}>Next repositories</a>}</>}
 </>}
 </section>;
}
