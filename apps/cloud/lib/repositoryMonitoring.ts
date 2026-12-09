import {createHash,randomUUID} from "node:crypto";
import {createCloudHistoryStore,type CloudHistoryDatabase,type CloudHistorySqlExecutor} from "@ship-check/adapters";
import {hasCloudSubscription} from "./entitlements";
import {syncDiscoveredTechnologyInventory} from "./technologyMonitoring";
import type {PersonalGrant} from "./githubRecurringAccess";
import type {privateMonitoringHandoff} from "./privateRepositoryScan";

type Handoff=ReturnType<typeof privateMonitoringHandoff>;
type JobRow={project_id:string;account_id:string;installation_id:string|number;repository_id:string|number;owner_id:string|number;branch:string;last_commit:string|null;lease_id:string;failure_count:number};
export type RepositoryJob={projectId:string;accountId:string;grant:PersonalGrant;lastCommit:string|null;leaseId:string;failureCount:number};
export function repositoryMonitoringIdentity(grant:Pick<PersonalGrant,"repositoryId"|"branch">){
  const key=JSON.stringify(["github:github.com:"+grant.repositoryId,grant.branch]);
  return createHash("sha256").update("project-source-v1\0caller-provided\0"+key).digest("hex");
}
function inTransaction(tx:CloudHistorySqlExecutor):CloudHistoryDatabase{
  return {query:tx.query.bind(tx),transaction:run=>run(tx)};
}
export async function enableRepositoryMonitoring(db:CloudHistoryDatabase,accountId:string,projectId:string,grant:PersonalGrant){
  return db.transaction(async tx=>{
    const project=await tx.query<{project_identity:string;identity_basis:string}>("SELECT project_identity,identity_basis FROM ship_check_projects WHERE id=$1 AND account_id=$2 FOR UPDATE",[projectId,accountId]);
    if(project.rows[0]?.identity_basis!=="caller-provided"||project.rows[0]?.project_identity!==repositoryMonitoringIdentity(grant))return false;
    const consent=await tx.query("SELECT project_id FROM ship_check_technology_monitoring WHERE project_id=$1 AND account_id=$2 AND auto_discovery_enabled=true FOR UPDATE",[projectId,accountId]);
    if(consent.rows.length!==1||!await hasCloudSubscription(inTransaction(tx),accountId))return false;
    await tx.query(`INSERT INTO ship_check_repository_monitoring(project_id,account_id,provider,host,installation_id,repository_id,owner_id,branch)
      VALUES($1,$2,'github','github.com',$3,$4,$5,$6)
      ON CONFLICT(project_id) DO UPDATE SET installation_id=EXCLUDED.installation_id,repository_id=EXCLUDED.repository_id,
        owner_id=EXCLUDED.owner_id,branch=EXCLUDED.branch,consented_at=now(),state='active',failure_count=0,
        next_check_at=now(),lease_id=NULL,lease_until=NULL,last_commit=NULL
      WHERE ship_check_repository_monitoring.account_id=$2`,[projectId,accountId,grant.installationId,grant.repositoryId,grant.ownerId,grant.branch]);
    return true;
  });
}
export async function disconnectRepositoryMonitoring(db:CloudHistoryDatabase,accountId:string,projectId:string){
  await db.query("DELETE FROM ship_check_repository_monitoring WHERE project_id=$1 AND account_id=$2",[projectId,accountId]);
}
export async function getRepositoryMonitoring(db:CloudHistoryDatabase,accountId:string,projectId:string){
  const r=await db.query<{branch:string;state:string;last_commit:string|null;last_checked_at:Date|string|null;last_scanned_at:Date|string|null;next_check_at:Date|string}>(`SELECT branch,state,last_commit,last_checked_at,last_scanned_at,next_check_at
    FROM ship_check_repository_monitoring WHERE project_id=$1 AND account_id=$2`,[projectId,accountId]);
  return r.rows[0]??null;
}
export async function claimRepositoryJob(db:CloudHistoryDatabase):Promise<RepositoryJob|null>{
  const lease=randomUUID();
  const result=await db.query<JobRow>(`WITH due AS (
    SELECT r.project_id FROM ship_check_repository_monitoring r
    JOIN ship_check_technology_monitoring m ON m.project_id=r.project_id AND m.account_id=r.account_id AND m.auto_discovery_enabled=true
    WHERE r.state IN ('active','retry','paused-billing') AND r.next_check_at<=now()
      AND (r.lease_until IS NULL OR r.lease_until<now())
    ORDER BY r.next_check_at,r.project_id LIMIT 1 FOR UPDATE OF r SKIP LOCKED
  ) UPDATE ship_check_repository_monitoring r SET lease_id=$1,lease_until=now()+interval '6 minutes'
    FROM due WHERE r.project_id=due.project_id RETURNING r.*`,[lease]);
  const row=result.rows[0];if(!row)return null;
  return {projectId:row.project_id,accountId:row.account_id,grant:{installationId:Number(row.installation_id),repositoryId:Number(row.repository_id),ownerId:Number(row.owner_id),branch:row.branch},lastCommit:row.last_commit,leaseId:row.lease_id,failureCount:row.failure_count};
}
export async function repositoryJobStillAllowed(db:CloudHistoryDatabase,job:RepositoryJob){
  const result=await db.query(`SELECT r.project_id FROM ship_check_repository_monitoring r
    JOIN ship_check_technology_monitoring m ON m.project_id=r.project_id AND m.account_id=r.account_id
    WHERE r.project_id=$1 AND r.account_id=$2 AND r.lease_id=$3 AND r.lease_until>now() AND m.auto_discovery_enabled=true`,[job.projectId,job.accountId,job.leaseId]);
  return result.rows.length===1;
}
export async function finishRepositoryJob(db:CloudHistoryDatabase,job:RepositoryJob,state:"active"|"retry"|"paused-access"|"paused-billing"){
  const minutes=state==="retry"?Math.min(1440,15*2**Math.min(job.failureCount,7)):1440;
  await db.query(`UPDATE ship_check_repository_monitoring SET state=$4,
    failure_count=CASE WHEN $4='retry' THEN failure_count+1 ELSE 0 END,
    last_checked_at=now(),next_check_at=now()+($5::int*interval '1 minute'),lease_id=NULL,lease_until=NULL
    WHERE project_id=$1 AND account_id=$2 AND lease_id=$3`,[job.projectId,job.accountId,job.leaseId,state,minutes]);
}
/** History and inventory are committed together with the lease and consent
 * recheck. A disconnected or superseded job cannot write a stale result. */
export async function persistRepositoryRefresh(db:CloudHistoryDatabase,job:RepositoryJob,handoff:Handoff,sha:string){
  if(handoff.metadata.project.identity.value!==repositoryMonitoringIdentity(job.grant)||handoff.metadata.project.commit!==sha||handoff.inventory.sourceInventory!=="complete")throw new Error("Invalid refresh provenance.");
  return db.transaction(async tx=>{
    const project=await tx.query("SELECT id FROM ship_check_projects WHERE id=$1 AND account_id=$2 FOR UPDATE",[job.projectId,job.accountId]);
    if(project.rows.length!==1)return false;
    const consent=await tx.query("SELECT project_id FROM ship_check_technology_monitoring WHERE project_id=$1 AND account_id=$2 AND auto_discovery_enabled=true FOR UPDATE",[job.projectId,job.accountId]);
    if(consent.rows.length!==1)return false;
    const lease=await tx.query("SELECT project_id FROM ship_check_repository_monitoring WHERE project_id=$1 AND account_id=$2 AND lease_id=$3 AND lease_until>now() FOR UPDATE",[job.projectId,job.accountId,job.leaseId]);
    const transaction=inTransaction(tx);
    if(lease.rows.length!==1||!await hasCloudSubscription(transaction,job.accountId))return false;
    await createCloudHistoryStore(transaction).ingest(job.accountId,job.projectId,handoff.metadata);
    if(!await syncDiscoveredTechnologyInventory(transaction,job.projectId,job.accountId,handoff.inventory.components,{replaceComponents:true}))throw new Error("Monitoring consent unavailable.");
    await tx.query(`UPDATE ship_check_repository_monitoring SET last_commit=$4,last_checked_at=now(),last_scanned_at=now(),
      next_check_at=now()+interval '1 day',state='active',failure_count=0,lease_id=NULL,lease_until=NULL
      WHERE project_id=$1 AND account_id=$2 AND lease_id=$3`,[job.projectId,job.accountId,job.leaseId,sha]);
    return true;
  });
}
