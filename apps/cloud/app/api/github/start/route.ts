import { NextRequest, NextResponse } from "next/server";
import { verifiedIdentity, subjectHash } from "../../../../lib/neonAuth";
import { cloudTechnologyRateLimit } from "../../../../lib/cloudRuntime";
import { GITHUB_ORIGIN, STATE_COOKIE, STATE_TTL, SESSION_COOKIE, githubOAuthConfig, githubAuthorizeUrl, newGithubState, sealGithubValue } from "../../../../lib/githubOAuth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest) {
  const config=githubOAuthConfig();
  if(!config || request.nextUrl.origin!==GITHUB_ORIGIN) return new Response("GitHub connections are not yet available.",{status:503,headers:{"cache-control":"no-store"}});
  try {
    if(!(await cloudTechnologyRateLimit(request)).allowed) return new Response("Too many requests.",{status:429});
    const identity=await verifiedIdentity(request.headers.get("cookie"));
    if(!identity) return NextResponse.redirect(GITHUB_ORIGIN+"/auth");
    const state=newGithubState();
    const response=NextResponse.redirect(githubAuthorizeUrl(config,state));
    response.cookies.set(STATE_COOKIE,sealGithubValue(state,subjectHash(identity.id),"state",config.clientSecret,STATE_TTL),{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:STATE_TTL});
    response.cookies.set(SESSION_COOKIE,"",{secure:true,httpOnly:true,sameSite:"lax",path:"/",maxAge:0});
    response.headers.set("cache-control","no-store");
    response.headers.set("referrer-policy","no-referrer");
    return response;
  } catch { return new Response("GitHub connection unavailable.",{status:503,headers:{"cache-control":"no-store"}}); }
}
