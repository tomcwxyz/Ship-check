import type {CloudHistoryDatabase} from "@ship-check/adapters";
import {githubOAuthConfig,sealGithubValue,openGithubValue} from "./githubOAuth";
type Config=NonNullable<ReturnType<typeof githubOAuthConfig>>;
export type GithubCredentials={accessToken:string;refreshToken:string;accessExpiresAt:number;refreshExpiresAt:number};
const TOKEN=/^[A-Za-z0-9_.-]{10,1024}$/;
export function parseGithubCredentials(value:unknown,now=Date.now()):GithubCredentials{
  if(!value||typeof value!=="object")throw new Error("GitHub authorisation failed.");
  const v=value as Record<string,unknown>;
  if(typeof v.access_token!=="string"||!TOKEN.test(v.access_token)||typeof v.refresh_token!=="string"||!TOKEN.test(v.refresh_token)||
    String(v.token_type).toLowerCase()!=="bearer"||typeof v.expires_in!=="number"||!Number.isSafeInteger(v.expires_in)||v.expires_in<60||v.expires_in>86400||
    typeof v.refresh_token_expires_in!=="number"||!Number.isSafeInteger(v.refresh_token_expires_in)||v.refresh_token_expires_in<v.expires_in||v.refresh_token_expires_in>366*86400)
    throw new Error("GitHub must return expiring access and refresh credentials.");
  return {accessToken:v.access_token,refreshToken:v.refresh_token,accessExpiresAt:now+v.expires_in*1000,refreshExpiresAt:now+v.refresh_token_expires_in*1000};
}
export function sealGithubCredentials(value:GithubCredentials,accountId:string,secret:string,now=Date.now()){
  const sealed=sealGithubValue(JSON.stringify(value),accountId,"durable-github-v1",secret,Math.ceil((value.refreshExpiresAt-now)/1000),now);
  if(sealed.length>3500)throw new Error("GitHub connection credentials exceed the storage limit.");
  return sealed;
}
export function openGithubCredentials(sealed:string,accountId:string,secret:string,now=Date.now()):GithubCredentials|null{
  const data=openGithubValue(sealed,accountId,"durable-github-v1",secret,now);
  if(!data)return null;
  try{const c=JSON.parse(data) as GithubCredentials;
    if(!TOKEN.test(c.accessToken)||!TOKEN.test(c.refreshToken)||!Number.isFinite(c.accessExpiresAt)||!Number.isFinite(c.refreshExpiresAt)||c.refreshExpiresAt<=now||c.accessExpiresAt>c.refreshExpiresAt)return null;
    return c;
  }catch{return null;}
}
async function exchange(config:Config,params:Record<string,string>,fetcher:typeof fetch=fetch){
  const response=await fetcher("https://github.com/login/oauth/access_token",{
    method:"POST",headers:{accept:"application/json","content-type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({client_id:config.clientId,client_secret:config.clientSecret,...params}),
    redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)
  });
  if(!response.ok)throw new Error("GitHub token exchange unavailable.");
  const value=await response.json();
  if(value?.error==="bad_refresh_token"||value?.error==="expired_token"||value?.error==="invalid_grant")return null;
  return parseGithubCredentials(value);
}
export async function exchangeDurableGithubCode(config:Config,code:string,callback:string,fetcher:typeof fetch=fetch){
  if(!/^[A-Za-z0-9_-]{1,256}$/.test(code))throw new Error("Invalid GitHub authorisation.");
  const c=await exchange(config,{code,redirect_uri:callback},fetcher);
  if(!c)throw new Error("GitHub authorisation expired.");
  return c;
}
export async function saveGithubConnection(db:CloudHistoryDatabase,accountId:string,credentials:GithubCredentials,config:Config){
  await db.query(`INSERT INTO ship_check_github_connections(account_id,encrypted_credentials) VALUES($1,$2)
    ON CONFLICT(account_id) DO UPDATE SET encrypted_credentials=EXCLUDED.encrypted_credentials,updated_at=now()`,
    [accountId,sealGithubCredentials(credentials,accountId,config.clientSecret)]);
}
/** Serialise rotating refresh tokens under a row lock. Never send a token to
 * the browser, or treat the app installation alone as user authorisation. */
export async function getGithubConnectionToken(db:CloudHistoryDatabase,accountId:string,config:Config,fetcher:typeof fetch=fetch):Promise<string|null>{
  return db.transaction(async tx=>{
    const result=await tx.query<{encrypted_credentials:string}>("SELECT encrypted_credentials FROM ship_check_github_connections WHERE account_id=$1 FOR UPDATE",[accountId]);
    if(!result.rows[0])return null;
    const credentials=openGithubCredentials(result.rows[0].encrypted_credentials,accountId,config.clientSecret);
    if(!credentials)return null;
    if(credentials.accessExpiresAt>Date.now()+120_000)return credentials.accessToken;
    const refreshed=await exchange(config,{grant_type:"refresh_token",refresh_token:credentials.refreshToken},fetcher);
    if(!refreshed)return null;
    await tx.query("UPDATE ship_check_github_connections SET encrypted_credentials=$2,updated_at=now() WHERE account_id=$1",[accountId,sealGithubCredentials(refreshed,accountId,config.clientSecret)]);
    return refreshed.accessToken;
  });
}
export async function githubConnectionExists(db:CloudHistoryDatabase,accountId:string){
 const result=await db.query("SELECT account_id FROM ship_check_github_connections WHERE account_id=$1",[accountId]);return result.rows.length===1;
}
