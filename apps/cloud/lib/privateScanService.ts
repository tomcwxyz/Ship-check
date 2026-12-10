import {PrivateScanError,scanStage} from "./privateScanErrors";
import {githubAppConfig,mintRepositoryToken,revokeRepositoryToken} from "./githubApp";
import {resolveGithubSelection,type RepositorySelection} from "./githubSelection";
import {fetchGithubArchive} from "./githubArchive";
import {scanPrivateRepository,privateMonitoringHandoff,type PrivateScanSandboxFactory} from "./privateRepositoryScan";
import {githubRepositories} from "./githubOAuth";

export async function runAuthorisedPrivateScan(userToken:string,selection:RepositorySelection,createSandbox:PrivateScanSandboxFactory){
  const config=githubAppConfig();
  if(!config)throw new PrivateScanError("github-config");
  const {repository,commit}=await scanStage("github-selection",()=>resolveGithubSelection(userToken,selection));
  const credential=await scanStage("github-token",()=>mintRepositoryToken(config,{installationId:repository.installationId,repositoryId:Number(repository.repositoryId)}));
  let archive:Buffer;
  try{archive=await scanStage("github-archive",()=>fetchGithubArchive(commit,credential.token));}
  finally{await revokeRepositoryToken(credential.token);}
  const report=await scanPrivateRepository(commit,archive,createSandbox);
  // User access may change during scanning. Fail closed before handing back
  // evidence, rather than relying on installation-level authority alone.
  const current=await scanStage("github-recheck",()=>githubRepositories(userToken,selection.installationId,selection.page));
  if(!current.repositories.some(r=>r.repositoryId===repository.repositoryId))throw new PrivateScanError("github-recheck");
  let handoff:ReturnType<typeof privateMonitoringHandoff>|null=null;
  try{handoff=privateMonitoringHandoff(report,commit);}catch{/* A partial inventory is not a successful monitoring refresh. */}
  return {report,handoff,commit:commit.sha,branch:commit.branch,projectName:repository.fullName};
}
