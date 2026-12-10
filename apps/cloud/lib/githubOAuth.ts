import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { GitRepository } from "./gitProviders";

export const GITHUB_ORIGIN = "https://cloud-check.good-ship.co.uk";
export const GITHUB_CALLBACK = GITHUB_ORIGIN + "/api/github/callback";
export const STATE_COOKIE = "__Host-ship-check-github-state";
export const SESSION_COOKIE = "__Host-ship-check-github-session";
export const STATE_TTL = 600;
export const SESSION_TTL = 900;
type Config = { clientId: string; clientSecret: string; slug: string };
export function githubOAuthConfig(): Config | null {
  const clientId = process.env.SHIP_CHECK_GITHUB_CLIENT_ID?.trim();
  const clientSecret = process.env.SHIP_CHECK_GITHUB_CLIENT_SECRET?.trim();
  const slug = process.env.SHIP_CHECK_GITHUB_APP_SLUG?.trim();
  if (process.env.SHIP_CHECK_GITHUB_ENABLED !== "1" || !clientId || !clientSecret || !slug || !/^[a-z0-9-]+$/.test(slug)) return null;
  return { clientId, clientSecret, slug };
}
type Envelope = { value: string; expires: number };
function key(secret: string) {
  return createHash("sha256").update("ship-check-github-cookie-v1\0" + secret).digest();
}
/** Authenticated encryption; cookie is bound to the verified Cloud user and purpose.
 * No raw user token is returned to JS or stored in a database. */
export function sealGithubValue(value: string, subject: string, purpose: string, secret: string, ttl: number, now = Date.now()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  cipher.setAAD(Buffer.from(subject + "\0" + purpose));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify({ value, expires: now + ttl * 1000 }), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}
export function openGithubValue(sealed: string | undefined, subject: string, purpose: string, secret: string, now = Date.now()): string | null {
  if (!sealed || sealed.length > 3500) return null;
  try {
    const bytes = Buffer.from(sealed, "base64url");
    if (bytes.length < 29) return null;
    const decipher = createDecipheriv("aes-256-gcm", key(secret), bytes.subarray(0,12));
    decipher.setAAD(Buffer.from(subject + "\0" + purpose));
    decipher.setAuthTag(bytes.subarray(12,28));
    const payload = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString("utf8")) as Envelope;
    return typeof payload.value === "string" && payload.expires > now ? payload.value : null;
  } catch { return null; }
}
export function newGithubState(): string { return randomBytes(32).toString("base64url"); }
export function stateMatches(expected: string | null, supplied: string | null): boolean {
  if (!expected || !supplied || !/^[A-Za-z0-9_-]{43}$/.test(supplied)) return false;
  const a = Buffer.from(expected), b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a,b);
}
export function githubAuthorizeUrl(config: Config, state: string): URL {
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: GITHUB_CALLBACK, state, scope: "offline_access" }).toString();
  return url;
}
export async function exchangeGithubCode(config: Config, code: string, fetcher: typeof fetch = fetch): Promise<string> {
  if (!/^[A-Za-z0-9_-]{1,256}$/.test(code)) throw new Error("Invalid GitHub authorisation.");
  const response = await fetcher("https://github.com/login/oauth/access_token", {
    method: "POST", headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, code, redirect_uri: GITHUB_CALLBACK }),
    redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("GitHub authorisation failed.");
  const value = await response.json() as {access_token?:unknown;token_type?:unknown};
  if (typeof value.access_token !== "string" || !/^[A-Za-z0-9_-]{10,1024}$/.test(value.access_token) || String(value.token_type).toLowerCase() !== "bearer") throw new Error("GitHub authorisation failed.");
  return value.access_token;
}
type Installation = {id:number; account?:{login?:string}};
type Repo = {id:number;full_name:string;default_branch:string;private:boolean;permissions?:{pull?:boolean;admin?:boolean}};
export type AccessibleGitHubRepository = GitRepository & {installationId:number; canAdminister:boolean};
async function githubGet<T>(path: string, token: string, fetcher: typeof fetch): Promise<T> {
  const response = await fetcher("https://api.github.com" + path, {
    headers: { authorization: "Bearer " + token, accept:"application/vnd.github+json", "x-github-api-version":"2022-11-28", "user-agent":"Ship-Check" },
    redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("GitHub repository access unavailable.");
  return await response.json() as T;
}
/** Only the intersection of user access and app installation access is listed.
 * Cursor parameters are validated; no browser-supplied API URLs are accepted. */
export async function githubInstallations(token:string,page=1,fetcher:typeof fetch=fetch):Promise<{installations:Installation[];total:number}> {
  if (!Number.isSafeInteger(page)||page<1||page>1000) throw new Error("Invalid page.");
  const data=await githubGet<{installations:Installation[];total_count:number}>("/user/installations?per_page=100&page="+page,token,fetcher);
  return {installations:data.installations.filter(i=>Number.isSafeInteger(i.id)&&i.id>0),total:data.total_count};
}
export async function githubRepositories(token:string,installationId:number,page=1,fetcher:typeof fetch=fetch):Promise<{repositories:AccessibleGitHubRepository[];total:number}> {
  if (!Number.isSafeInteger(installationId)||installationId<1||!Number.isSafeInteger(page)||page<1||page>1000) throw new Error("Invalid repository selection.");
  const data=await githubGet<{repositories:Repo[];total_count:number}>(`/user/installations/${installationId}/repositories?per_page=100&page=${page}`,token,fetcher);
  return {repositories:data.repositories.filter(r=>Number.isSafeInteger(r.id)&&r.id>0&&typeof r.full_name==="string"&&/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(r.full_name)&&typeof r.default_branch==="string"&&typeof r.private==="boolean"&&r.permissions?.pull===true).map(r=>({
    provider:"github",host:"github.com",repositoryId:String(r.id),fullName:r.full_name,defaultBranch:r.default_branch,private:r.private,installationId,canAdminister:r.permissions?.admin===true
  })),total:data.total_count};
}
