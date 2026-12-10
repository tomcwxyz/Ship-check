import {getGithubConnectionToken} from "../../../../lib/githubConnection";
import {NextRequest} from "next/server";
import {verifiedIdentity,subjectHash} from "../../../../lib/neonAuth";
import {cloudDatabase,cloudRuntime,cloudTechnologyRateLimit} from "../../../../lib/cloudRuntime";
import {GITHUB_ORIGIN,SESSION_COOKIE,githubOAuthConfig,openGithubValue} from "../../../../lib/githubOAuth";
import {parseRepositorySelection} from "../../../../lib/githubSelection";
import {authorisePersonalGrant,RepositoryAccessError} from "../../../../lib/githubRecurringAccess";
import {enableRepositoryMonitoring,disconnectRepositoryMonitoring} from "../../../../lib/repositoryMonitoring";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const fail=(status:number,error:string)=>Response.json({error},{status,headers});
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
async function readBody(request:NextRequest){
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))throw new Error("JSON required.");
  const reader=request.body?.getReader();if(!reader)throw new Error("Invalid request.");
  let size=0;const chunks:Uint8Array[]=[];
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();throw new Error("Request too large.");}chunks.push(value);}
  const value:unknown=JSON.parse(Buffer.concat(chunks).toString("utf8"));
  if(!value||typeof value!=="object"||Array.isArray(value))throw new Error("Invalid request.");
  return value as Record<string,unknown>;
}
async function handle(request:NextRequest,disconnect:boolean){
  if(request.nextUrl.origin!==GITHUB_ORIGIN||request.headers.get("origin")!==GITHUB_ORIGIN)return fail(403,"Origin not authorised.");
  try{
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity)return fail(401,"Sign in first.");
    if(!(await cloudTechnologyRateLimit(request)).allowed)return fail(429,"Too many requests.");
    let body:Record<string,unknown>;try{body=await readBody(request);}catch{return fail(400,"Invalid request.");}
    if(typeof body.projectId!=="string"||!uuid.test(body.projectId))return fail(400,"Invalid project.");
    const subject=subjectHash(identity.id),principal={schemaVersion:"0.1" as const,authSubjectHash:subject};
    const project=await cloudRuntime().historyService.getProject(principal,body.projectId);
    if(disconnect){await disconnectRepositoryMonitoring(cloudDatabase(),project.accountId,project.id);return Response.json({disconnected:true},{headers});}
    const config=githubOAuthConfig();
    if(!config||process.env.SHIP_CHECK_GITHUB_MONITORING_ENABLED!=="1"||process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED!=="1"||process.env.SHIP_CHECK_TECH_MONITORING_ENABLED!=="1")return fail(503,"Automatic repository monitoring is not yet available.");
    if(body.consent!==true)return fail(400,"Explicit recurring access consent is required.");
    const userToken=await getGithubConnectionToken(cloudDatabase(),project.accountId,config);
    if(!userToken)return fail(401,"Reconnect GitHub.");
    let selection;try{selection=parseRepositorySelection(body.selection);}catch{return fail(400,"Invalid repository selection.");}
    const grant=await authorisePersonalGrant(userToken,selection);
    if(!await enableRepositoryMonitoring(cloudDatabase(),project.accountId,project.id,grant))return fail(409,"The project, subscription or monitoring consent could not be verified.");
    return Response.json({enabled:true},{headers});
  }catch(error){return error instanceof RepositoryAccessError?fail(403,"Automatic monitoring requires a personal GitHub installation you own. Organisation monitoring is not yet supported."):fail(503,"Repository monitoring could not be updated.");}
}
export function POST(request:NextRequest){return handle(request,false);}
export function DELETE(request:NextRequest){return handle(request,true);}
