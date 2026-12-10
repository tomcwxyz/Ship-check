import {NextRequest} from "next/server";
import {verifiedIdentity,subjectHash} from "../../../../lib/neonAuth";
import {cloudDatabase,cloudRuntime,cloudTechnologyRateLimit} from "../../../../lib/cloudRuntime";
import {GITHUB_ORIGIN,githubOAuthConfig} from "../../../../lib/githubOAuth";
import {getGithubConnectionToken} from "../../../../lib/githubConnection";
import {parseRepositorySelection,resolveGithubSelection} from "../../../../lib/githubSelection";
import {authorisePersonalGrant,RepositoryAccessError} from "../../../../lib/githubRecurringAccess";
import {hasCloudSubscription,subscriptionRequired} from "../../../../lib/entitlements";
import {queueRepositoryMonitoring} from "../../../../lib/repositoryMonitoring";
import {refreshOneRepository} from "../../../../lib/repositoryRefresh";
import {createPrivateScanSandbox} from "../../../../lib/privateScanSandbox";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=300;
const headers={"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const fail=(status:number,error:string)=>Response.json({error},{status,headers});
export async function POST(request:NextRequest){
  const config=githubOAuthConfig();
  if(!config||process.env.SHIP_CHECK_GITHUB_MONITORING_ENABLED!=="1"||process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED!=="1"||process.env.SHIP_CHECK_TECH_MONITORING_ENABLED!=="1")return fail(503,"Automatic monitoring is not yet enabled.");
  if(request.nextUrl.origin!==GITHUB_ORIGIN||request.headers.get("origin")!==GITHUB_ORIGIN)return fail(403,"Origin not authorised.");
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail(415,"JSON required.");
  try{
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity)return fail(401,"Sign in first.");
    if(!(await cloudTechnologyRateLimit(request)).allowed)return fail(429,"Too many requests.");
    const reader=request.body?.getReader();if(!reader)return fail(400,"Invalid selection.");
    let size=0;const chunks:Uint8Array[]=[];
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return fail(413,"Selection too large.");}chunks.push(value);}
    let selection;
    try{const body=JSON.parse(Buffer.concat(chunks).toString("utf8"));if(body.consent!==true||Object.keys(body).some(k=>!["selection","consent"].includes(k)))return fail(400,"Explicit monitoring consent is required.");selection=parseRepositorySelection(body.selection);}catch{return fail(400,"Invalid repository selection.");}
    const account=await cloudRuntime().historyService.resolveAccount({schemaVersion:"0.1",authSubjectHash:subjectHash(identity.id)});
    const db=cloudDatabase();
    if(!await hasCloudSubscription(db,account.id))return fail(402,subscriptionRequired);
    const token=await getGithubConnectionToken(db,account.id,config);
    if(!token)return fail(401,"Authorise GitHub again.");
    const grant=await authorisePersonalGrant(token,selection);
    const {repository}=await resolveGithubSelection(token,selection);
    const queued=await queueRepositoryMonitoring(db,account.id,grant,repository.fullName+" / "+grant.branch);
    if(queued.alreadyMonitored)return Response.json({...queued,status:"already-monitored"},{headers});
    let status="queued";
    try{status=(await refreshOneRepository(db,createPrivateScanSandbox,{accountId:account.id,projectId:queued.projectId})).status;}catch{/* The durable first-scan job remains queued for the scheduler. */}
    return Response.json({...queued,status},{headers});
  }catch(error){return error instanceof RepositoryAccessError?fail(403,"Automatic checks require a personal GitHub installation you own."):fail(503,"Could not add the repository. Check access and try again.");}
}
