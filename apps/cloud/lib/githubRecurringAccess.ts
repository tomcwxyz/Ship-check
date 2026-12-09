import {createGitHubAppJwt,githubAppConfig} from "./githubApp";
import type {GitCommit,GitRepository} from "./gitProviders";
import type {RepositorySelection} from "./githubSelection";
import {resolveGithubSelection} from "./githubSelection";
export class RepositoryAccessError extends Error {constructor(){super("GitHub installation access is no longer available.");this.name="RepositoryAccessError";}}
type Fetcher=typeof fetch;
async function get<T>(path:string,token:string,fetcher:Fetcher):Promise<T>{
  const response=await fetcher("https://api.github.com"+path,{headers:{authorization:"Bearer "+token,accept:"application/vnd.github+json","x-github-api-version":"2022-11-28","user-agent":"Ship-Check"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
  if([401,403,404,410].includes(response.status))throw new RepositoryAccessError();
  if(!response.ok)throw new Error("GitHub is temporarily unavailable.");
  return await response.json() as T;
}
export type PersonalGrant={installationId:number;repositoryId:number;ownerId:number;branch:string};
export async function checkPersonalInstallation(grant:Pick<PersonalGrant,"installationId"|"ownerId">,fetcher:Fetcher=fetch){
  if(!Number.isSafeInteger(grant.installationId)||grant.installationId<1||!Number.isSafeInteger(grant.ownerId)||grant.ownerId<1)throw new RepositoryAccessError();
  const config=githubAppConfig();
  if(!config)throw new Error("GitHub is not configured.");
  const installation=await get<{id:number;target_type:string;account?:{id:number;type:string};suspended_at?:string|null}>("/app/installations/"+grant.installationId,createGitHubAppJwt(config),fetcher);
  if(installation.id!==grant.installationId||installation.target_type!=="User"||installation.account?.type!=="User"||installation.account.id!==grant.ownerId||installation.suspended_at!==null)throw new RepositoryAccessError();
}
export async function authorisePersonalGrant(userToken:string,selection:RepositorySelection,fetcher:Fetcher=fetch):Promise<PersonalGrant>{
  const resolved=await resolveGithubSelection(userToken,selection,fetcher);
  const user=await get<{id:number;type:string}>("/user",userToken,fetcher);
  if(user.type!=="User"||!Number.isSafeInteger(user.id)||user.id<1||!resolved.repository.canAdminister)throw new RepositoryAccessError();
  const grant={installationId:selection.installationId,repositoryId:selection.repositoryId,ownerId:user.id,branch:selection.branch};
  await checkPersonalInstallation(grant,fetcher);
  return grant;
}
/** Installation authority remains valid only while the same personal owner
 * retains the installation and the selected repository belongs to that owner. */
export async function resolveRecurringCommit(grant:PersonalGrant,token:string,fetcher:Fetcher=fetch):Promise<GitCommit>{
  const data=await get<{id:number;full_name:string;default_branch:string;private:boolean;owner?:{id:number}}>("/repositories/"+grant.repositoryId,token,fetcher);
  if(data.id!==grant.repositoryId||data.owner?.id!==grant.ownerId||typeof data.full_name!=="string"||! /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(data.full_name)||data.full_name.split("/").some(x=>x==="."||x==="..")||typeof data.default_branch!=="string"||typeof data.private!=="boolean")throw new RepositoryAccessError();
  const repository:GitRepository={provider:"github",host:"github.com",repositoryId:String(data.id),fullName:data.full_name,defaultBranch:data.default_branch,private:data.private};
  const ref=await get<{ref:string;object?:{type:string;sha:string}}>("/repos/"+data.full_name.split("/").map(encodeURIComponent).join("/")+"/git/ref/heads/"+grant.branch.split("/").map(encodeURIComponent).join("/"),token,fetcher);
  if(ref.ref!=="refs/heads/"+grant.branch||ref.object?.type!=="commit"||! /^[a-f0-9]{40}$/.test(ref.object.sha))throw new RepositoryAccessError();
  return {repository,branch:grant.branch,sha:ref.object.sha};
}
