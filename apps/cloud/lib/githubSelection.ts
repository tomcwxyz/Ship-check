import type { GitCommit } from "./gitProviders";
import { githubRepositories, type AccessibleGitHubRepository } from "./githubOAuth";

export type RepositorySelection = {
  installationId: number; repositoryId: number; page: number; branch: string;
};
export function parseRepositorySelection(value: unknown): RepositorySelection {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid repository selection.");
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(k => !["installationId","repositoryId","page","branch"].includes(k))) throw new Error("Invalid repository selection.");
  const {installationId,repositoryId,page,branch}=v;
  if (typeof installationId !== "number" || !Number.isSafeInteger(installationId) || installationId<1 ||
      typeof repositoryId !== "number" || !Number.isSafeInteger(repositoryId) || repositoryId<1 ||
      typeof page !== "number" || !Number.isSafeInteger(page) || page<1 || page>1000 ||
      typeof branch !== "string" || branch.length<1 || branch.length>255 ||
      !/^[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(branch) || branch.includes("..") ||
      branch.split("/").some(p=>!p || p.startsWith(".") || p.endsWith(".") || p.endsWith(".lock"))) {
    throw new Error("Invalid repository or branch selection.");
  }
  return {installationId,repositoryId,page,branch};
}
/** Browser selection is only a hint. Recheck the intersection of current user
 * permissions and installation access, then pin a branch using the user token.
 * An installation token alone would not establish the user's right to read it.
 */
export async function resolveGithubSelection(
  userToken: string, selection: RepositorySelection, fetcher: typeof fetch=fetch
): Promise<{ repository: AccessibleGitHubRepository; commit: GitCommit }> {
  const input=parseRepositorySelection(selection);
  const {repositories}=await githubRepositories(userToken,input.installationId,input.page,fetcher);
  const repository=repositories.find(repo=>repo.repositoryId===String(input.repositoryId));
  if (!repository) throw new Error("Repository access is unavailable. Refresh the repository list.");
  const [owner,name]=repository.fullName.split("/");
  const url="https://api.github.com/repos/"+encodeURIComponent(owner!)+"/"+encodeURIComponent(name!)+"/git/ref/heads/"+input.branch.split("/").map(encodeURIComponent).join("/");
  const response=await fetcher(url,{
    headers:{authorization:"Bearer "+userToken,accept:"application/vnd.github+json","x-github-api-version":"2022-11-28","user-agent":"Ship-Check"},
    redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error("Branch access is unavailable.");
  const data=await response.json() as {ref?:unknown;object?:{type?:unknown;sha?:unknown}};
  if (data.ref!=="refs/heads/"+input.branch || data.object?.type!=="commit" || typeof data.object.sha!=="string" || !/^[a-f0-9]{40}$/.test(data.object.sha)) throw new Error("GitHub returned an invalid branch reference.");
  return {repository,commit:{repository,branch:input.branch,sha:data.object.sha}};
}
