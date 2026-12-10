import {NextRequest} from "next/server";
import {verifiedIdentity,subjectHash} from "../../../../lib/neonAuth";
import {cloudDatabase,cloudRuntime,cloudTechnologyRateLimit} from "../../../../lib/cloudRuntime";
import {GITHUB_ORIGIN} from "../../../../lib/githubOAuth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:NextRequest){
  const headers={"cache-control":"no-store","x-content-type-options":"nosniff"};
  if(request.nextUrl.origin!==GITHUB_ORIGIN||request.headers.get("origin")!==GITHUB_ORIGIN)return Response.json({error:"Origin not authorised."},{status:403,headers});
  try{
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity)return Response.json({error:"Sign in first."},{status:401,headers});
    if(!(await cloudTechnologyRateLimit(request)).allowed)return Response.json({error:"Too many requests."},{status:429,headers});
    const account=await cloudRuntime().historyService.resolveAccount({schemaVersion:"0.1",authSubjectHash:subjectHash(identity.id)});
    await cloudDatabase().transaction(async tx=>{
      await tx.query("SELECT id FROM ship_check_accounts WHERE id=$1 FOR UPDATE",[account.id]);
      await tx.query("DELETE FROM ship_check_repository_monitoring WHERE account_id=$1",[account.id]);
      await tx.query("DELETE FROM ship_check_github_connections WHERE account_id=$1",[account.id]);
    });
    return Response.json({disconnected:true},{headers});
  }catch{return Response.json({error:"GitHub could not be disconnected."},{status:503,headers});}
}
