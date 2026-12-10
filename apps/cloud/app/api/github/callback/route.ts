import { NextRequest, NextResponse } from "next/server";
import { verifiedIdentity, subjectHash } from "../../../../lib/neonAuth";
import {exchangeDurableGithubCode,saveGithubConnection} from "../../../../lib/githubConnection";
import { cloudTechnologyRateLimit,cloudDatabase,cloudRuntime } from "../../../../lib/cloudRuntime";
import { GITHUB_ORIGIN, GITHUB_CALLBACK, STATE_COOKIE, SESSION_COOKIE, githubOAuthConfig, openGithubValue, stateMatches } from "../../../../lib/githubOAuth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest) {
  const config=githubOAuthConfig();
  if(!config||request.nextUrl.origin!==GITHUB_ORIGIN) return new Response("GitHub connections are not yet available.",{status:503,headers:{"cache-control":"no-store"}});
  const redirect=(path:string)=> {
    const response=NextResponse.redirect(GITHUB_ORIGIN+path);
    response.cookies.set(STATE_COOKIE,"",{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:0});
    response.headers.set("cache-control","no-store");
    response.headers.set("referrer-policy","no-referrer");
    return response;
  };
  try {
    if(!(await cloudTechnologyRateLimit(request)).allowed) return redirect("/github?error=rate");
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity) return redirect("/auth");
    const subject=subjectHash(identity.id);
    const expected=openGithubValue(request.cookies.get(STATE_COOKIE)?.value,subject,"state",config.clientSecret);
    if(!stateMatches(expected,request.nextUrl.searchParams.get("state"))) return redirect("/github?error=state");
    const credentials=await exchangeDurableGithubCode(config,request.nextUrl.searchParams.get("code")??"",GITHUB_CALLBACK);
    const account=await cloudRuntime().historyService.resolveAccount({schemaVersion:"0.1",authSubjectHash:subject});
    await saveGithubConnection(cloudDatabase(),account.id,credentials,config);
    const response=redirect("/github");
    response.cookies.set(SESSION_COOKIE,"",{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:0});
    return response;
  } catch { return redirect("/github?error=connection"); }
}
