/** Provider-neutral repository identity. IDs are scoped to the forge, not names.
 * Only explicitly configured public hosts are permitted for hosted acquisition.
 * Self-hosted origins require a separately reviewed network policy.
 */
export type GitProvider = "github" | "gitlab" | "forgejo" | "bitbucket";
export type GitRepository = {
  provider: GitProvider;
  host: string;
  repositoryId: string;
  fullName: string;
  defaultBranch: string;
  private: boolean;
};
export type GitRepositorySelection = {
  repository: GitRepository;
  branch: string;
};
export type GitCommit = { sha: string; repository: GitRepository; branch: string };
export interface GitProviderAdapter<Credential> {
  listRepositories(credential: Credential, page: number): Promise<GitRepository[]>;
  resolveCommit(credential: Credential, selection: GitRepositorySelection): Promise<GitCommit>;
}
const hosts: Readonly<Record<string, GitProvider>> = {
  "github.com": "github",
  "gitlab.com": "gitlab",
  "framagit.org": "gitlab",
  "codeberg.org": "forgejo",
  "bitbucket.org": "bitbucket"
};
export function knownGitProvider(host: string): GitProvider | null {
  return Object.hasOwn(hosts, host) ? hosts[host]! : null;
}
export function gitRepositoryKey(repository: GitRepository): string {
  if (knownGitProvider(repository.host) !== repository.provider || !/^[A-Za-z0-9_-]{1,160}$/.test(repository.repositoryId))
    throw new Error("Unsupported repository identity.");
  return [repository.provider, repository.host, repository.repositoryId].join(":");
}
