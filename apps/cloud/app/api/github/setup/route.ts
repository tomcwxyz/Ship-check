import { NextRequest, NextResponse } from "next/server";
import { GITHUB_ORIGIN, githubOAuthConfig } from "../../../../lib/githubOAuth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
/** Never trust installation_id or setup_action from the unverified GitHub redirect.
 * Start a fresh user authorisation before discovering accessible installations. */
export function GET(request:NextRequest) {
  if(!githubOAuthConfig()||request.nextUrl.origin!==GITHUB_ORIGIN) return new Response("GitHub connections are not yet available.",{status:503});
  const response=NextResponse.redirect(GITHUB_ORIGIN+"/api/github/start");
  response.headers.set("cache-control","no-store");
  response.headers.set("referrer-policy","no-referrer");
  return response;
}
