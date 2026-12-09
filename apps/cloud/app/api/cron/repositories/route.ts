import {timingSafeEqual} from "node:crypto";
import {cloudDatabase} from "../../../../lib/cloudRuntime";
import {refreshOneRepository} from "../../../../lib/repositoryRefresh";
import {createPrivateScanSandbox} from "../../../../lib/privateScanSandbox";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=300;
const headers={"cache-control":"no-store","x-content-type-options":"nosniff"};
export async function GET(request:Request){
  if(process.env.SHIP_CHECK_GITHUB_MONITORING_ENABLED!=="1"||process.env.SHIP_CHECK_GITHUB_SCAN_ENABLED!=="1"||process.env.SHIP_CHECK_TECH_MONITORING_ENABLED!=="1"||process.env.SHIP_CHECK_GITHUB_ENABLED!=="1")return Response.json({error:"Not enabled."},{status:503,headers});
  const secret=process.env.CRON_SECRET;
  if(!secret||secret.length<24)return Response.json({error:"Scheduler not configured."},{status:503,headers});
  const actual=Buffer.from(request.headers.get("authorization")??""),expected=Buffer.from("Bearer "+secret);
  if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return Response.json({error:"Unauthorised."},{status:401,headers});
  try{return Response.json(await refreshOneRepository(cloudDatabase(),createPrivateScanSandbox),{headers});}
  catch{return Response.json({error:"Repository refresh unavailable."},{status:503,headers});}
}
