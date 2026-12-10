import {privateScanStage,privateScanMessage} from "../../../../lib/privateScanErrors";
import {getGithubConnectionToken} from "../../../../lib/githubConnection";
import {NextRequest} from "next/server";
import {verifiedIdentity,subjectHash} from "../../../../lib/neonAuth";
import {cloudTechnologyRateLimit,cloudRuntime,cloudDatabase} from "../../../../lib/cloudRuntime";
import {GITHUB_ORIGIN,SESSION_COOKIE,githubOAuthConfig,openGithubValue} from "../../../../lib/githubOAuth";
import {parseRepositorySelection} from "../../../../lib/githubSelection";
import {runAuthorisedPrivateScan} from "../../../../lib/privateScanService";
import {createPrivateScanSandbox} from "../../../../lib/privateScanSandbox";
import {claimPrivateScan} from "../../../../lib/privateScanQuota";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=240;
const headers={"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const fail=(status:number,error:string)=>Response.json({error},{status,headers});
export async function POST(request:NextRequest){
  const config=githubOAuthConfig();
  if(!config||process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED!=="1"||request.nextUrl.origin!==GITHUB_ORIGIN)return fail(503,"Private scanning is not yet available.");
  if(request.headers.get("origin")!==GITHUB_ORIGIN)return fail(403,"Origin not authorised.");
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail(415,"JSON required.");
  try{
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity)return fail(401,"Sign in first.");
    if(!(await cloudTechnologyRateLimit(request)).allowed)return fail(429,"Too many requests.");
    const subject=subjectHash(identity.id);
    const account=await cloudRuntime().historyService.resolveAccount({schemaVersion:"0.1",authSubjectHash:subject});
    const userToken=await getGithubConnectionToken(cloudDatabase(),account.id,config);
    if(!userToken)return fail(401,"Reconnect GitHub.");
    const reader=request.body?.getReader();
    if(!reader)return fail(400,"Invalid selection.");
    let size=0;const chunks:Uint8Array[]=[];
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>2048){await reader.cancel();return fail(413,"Selection too large.");}chunks.push(value);}
    let selection;
    try{selection=parseRepositorySelection(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{return fail(400,"Invalid repository or branch selection.");}
    if(!await claimPrivateScan(cloudDatabase(),account.id))return fail(429,"You have used your three private checks for today (UTC).");
    const result=await runAuthorisedPrivateScan(userToken,selection,createPrivateScanSandbox);
    return Response.json(result,{headers});
  }catch(error){const stage=privateScanStage(error);console.warn("Private scan failed",stage);return fail(503,privateScanMessage(stage));}
}
