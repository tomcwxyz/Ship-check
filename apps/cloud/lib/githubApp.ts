import { createPrivateKey, sign } from "node:crypto";

/** Server-only GitHub App credential primitives. Callers MUST resolve the
 * installation and repository IDs from an authorised account-scoped grant,
 * never directly from a request body or an unverified installation callback.
 * No token is persisted or included in an error.
 */
type Config = { appId: string; privateKey: string };
type RepositoryGrant = { installationId: number; repositoryId: number };
type Fetcher = typeof fetch;

function positiveId(id: number): boolean {
  return Number.isSafeInteger(id) && id > 0;
}
function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
export function githubAppConfig(env: Record<string, string | undefined> = process.env): Config | null {
  const appId = env.SHIP_CHECK_GITHUB_APP_ID?.trim();
  const privateKey = env.SHIP_CHECK_GITHUB_APP_PRIVATE_KEY?.trim();
  if (!appId || !/^[0-9]+$/.test(appId) || !privateKey) return null;
  return { appId, privateKey: privateKey.replace(/\\n/g, "\n") };
}

export function createGitHubAppJwt(config: Config, now = Date.now()): string {
  const seconds = Math.floor(now / 1000);
  const input = encode({ alg: "RS256", typ: "JWT" }) + "." +
    encode({ iat: seconds - 60, exp: seconds + 540, iss: config.appId });
  try {
    const key = createPrivateKey(config.privateKey);
    if (key.asymmetricKeyType !== "rsa") throw new Error("wrong-key-type");
    return input + "." + sign("RSA-SHA256", Buffer.from(input), key).toString("base64url");
  } catch {
    throw new Error("GitHub App credentials are invalid.");
  }
}

export async function mintRepositoryToken(
  config: Config,
  grant: RepositoryGrant,
  fetcher: Fetcher = fetch
): Promise<{ token: string; expiresAt: string }> {
  if (!positiveId(grant.installationId) || !positiveId(grant.repositoryId)) {
    throw new Error("Invalid GitHub repository grant.");
  }
  const jwt = createGitHubAppJwt(config);
  let response: Response;
  try {
    response = await fetcher(
      `https://api.github.com/app/installations/${grant.installationId}/access_tokens`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${jwt}`,
          accept: "application/vnd.github+json",
          "content-type": "application/json",
          "x-github-api-version": "2022-11-28",
          "user-agent": "Ship-Check"
        },
        body: JSON.stringify({
          repository_ids: [grant.repositoryId],
          permissions: { contents: "read", metadata: "read" }
        }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(8000)
      }
    );
  } catch {
    throw new Error("GitHub repository access is temporarily unavailable.");
  }
  if (!response.ok) throw new Error("GitHub repository access could not be authorised.");
  let data: unknown;
  try { data = await response.json(); }
  catch { throw new Error("Invalid GitHub credential response."); }
  if (!data || typeof data !== "object") throw new Error("Invalid GitHub credential response.");
  const result = data as Record<string, unknown>;
  const permissions = result.permissions as Record<string, unknown> | undefined;
  const expiresAt = typeof result.expires_at === "string" ? Date.parse(result.expires_at) : NaN;
  const now = Date.now();
  if (typeof result.token !== "string" || !/^[A-Za-z0-9_.-]{10,8192}$/.test(result.token) ||
      !Number.isFinite(expiresAt) || expiresAt <= now || expiresAt > now + 3700_000 ||
      !permissions || permissions.contents !== "read" ||
      Object.keys(permissions).some(key => !["contents", "metadata"].includes(key) || permissions[key] !== "read") ||
      !Array.isArray(result.repositories) || result.repositories.length !== 1 ||
      result.repositories[0]?.id !== grant.repositoryId) {
    throw new Error("GitHub returned an unexpected repository credential scope.");
  }
  return { token: result.token, expiresAt: new Date(expiresAt).toISOString() };
}

/** Best-effort early revocation of a scoped installation token after source
 * acquisition. It also expires automatically. Never report the raw failure. */
export async function revokeRepositoryToken(token:string,fetcher:Fetcher=fetch):Promise<boolean>{
  try{
    const response=await fetcher("https://api.github.com/installation/token",{
      method:"DELETE",headers:{authorization:"Bearer "+token,accept:"application/vnd.github+json","x-github-api-version":"2022-11-28","user-agent":"Ship-Check"},
      redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)
    });
    return response.status===204;
  }catch{return false;}
}
