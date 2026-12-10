import {PrivateScanError,privateScanStage, type PrivateScanStage} from "./privateScanErrors";
import type {CloudHistoryDatabase} from "@ship-check/adapters";
import {hasCloudSubscription} from "./entitlements";
import {githubAppConfig,mintRepositoryToken,revokeRepositoryToken} from "./githubApp";
import {checkPersonalInstallation,resolveRecurringCommit,RepositoryAccessError} from "./githubRecurringAccess";
import {fetchGithubArchive} from "./githubArchive";
import {scanPrivateRepository,privateMonitoringHandoff,type PrivateScanSandboxFactory} from "./privateRepositoryScan";
import {claimRepositoryJob,finishRepositoryJob,persistRepositoryRefresh,repositoryJobStillAllowed} from "./repositoryMonitoring";

export async function refreshOneRepository(db:CloudHistoryDatabase,createSandbox:PrivateScanSandboxFactory,target?:{accountId:string;projectId:string}){
  const config=githubAppConfig();
  if(!config)throw new Error("GitHub App is not configured.");
  const job=await claimRepositoryJob(db,target);
  if(!job)return {status:"idle"};
  const finish=async(state:"active"|"retry"|"paused-access"|"paused-billing",status:string)=>{await finishRepositoryJob(db,job,state);return {status};};
  let token:string|undefined;
  let stage:PrivateScanStage="github-installation";
  try{
    if(!await hasCloudSubscription(db,job.accountId))return finish("paused-billing","paused-billing");
    if(!await repositoryJobStillAllowed(db,job))return finish("active","cancelled");
    await checkPersonalInstallation(job.grant);
    stage="github-token";
    token=(await mintRepositoryToken(config,job.grant)).token;
    stage="github-selection";
    const commit=await resolveRecurringCommit(job.grant,token);
    if(commit.sha===job.lastCommit)return finish("active","unchanged");
    if(!await repositoryJobStillAllowed(db,job)||!await hasCloudSubscription(db,job.accountId))return finish("paused-billing","cancelled");
    stage="github-archive";
    const archive=await fetchGithubArchive(commit,token);
    await revokeRepositoryToken(token);token=undefined;
    stage="scanner-run";
    const report=await scanPrivateRepository(commit,archive,createSandbox);
    stage="monitoring-handoff";
    const handoff=privateMonitoringHandoff(report,commit);
    // Revalidate installation ownership and selected repository access after
    // scanning, including repository transfer/revocation during the scan.
    if(!await repositoryJobStillAllowed(db,job))return finish("active","cancelled");
    await checkPersonalInstallation(job.grant);
    token=(await mintRepositoryToken(config,job.grant)).token;
    await resolveRecurringCommit(job.grant,token);
    stage="monitoring-persist";
    if(!await persistRepositoryRefresh(db,job,handoff,commit.sha))return finish("paused-billing","cancelled");
    return {status:"scanned"};
  }catch(error){
    console.warn("Repository refresh failed",error instanceof PrivateScanError?privateScanStage(error):stage);
    return error instanceof RepositoryAccessError?finish("paused-access","paused-access"):finish("retry","retry");
  }finally{if(token)await revokeRepositoryToken(token);}
}
