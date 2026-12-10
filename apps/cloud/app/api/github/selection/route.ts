import { NextRequest } from "next/server";
import { verifiedIdentity, subjectHash } from "../../../../lib/neonAuth";
import {getGithubConnectionToken} from "../../../../lib/githubConnection";
import { cloudTechnologyRateLimit,cloudDatabase,cloudRuntime } from "../../../../lib/cloudRuntime";
import { GITHUB_ORIGIN, SESSION_COOKIE, githubOAuthConfig, openGithubValue } from "../../../../lib/githubOAuth";
import { parseRepositorySelection, resolveGithubSelection } from "../../../../lib/githubSelection";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer"};
const fail=(status:number,error:string)=>Response.json({error},{status,headers});
export async function POST(request:NextRequest){
  const config=githubOAuthConfig();
  if(!config||request.nextUrl.origin!==GITHUB_ORIGIN)return fail(503,"GitHub connections unavailable.");
  if(request.headers.get("origin")!==GITHUB_ORIGIN)return fail(403,"Origin not authorised.");
  if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail(415,"JSON required.");
  try{
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity)return fail(401,"Sign in first.");
    if(!(await cloudTechnologyRateLimit(request)).allowed)return fail(429,"Too many requests.");
    const account=await cloudRuntime().historyService.resolveAccount({schemaVersion:"0.1",authSubjectHash:subjectHash(identity.id)});
    const token=await getGithubConnectionToken(cloudDatabase(),account.id,config);
    if(!token)return fail(401,"Reconnect GitHub.");
    const reader=request.body?.getReader();
    if(!reader)return fail(400,"Invalid selection.");
    let size=0;const chunks:Uint8Array[]=[];
    while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>2048){await reader.cancel();return fail(413,"Selection too large.");}chunks.push(value);}
    let selection;
    try{selection=parseRepositorySelection(JSON.parse(Buffer.concat(chunks).toString("utf8")));}catch{return fail(400,"Invalid repository or branch selection.");}
    const resolved=await resolveGithubSelection(token,selection);
    return Response.json({repository:resolved.repository,commit:resolved.commit.sha,branch:resolved.commit.branch},{headers});
  }catch{return fail(503,"Repository or branch access could not be verified. Reconnect or refresh and try again.");}
}
