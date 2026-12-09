import { describe,it,expect,vi } from "vitest";
import { sealGithubValue,openGithubValue,newGithubState,stateMatches,githubRepositories } from "./githubOAuth";
import { gitRepositoryKey,knownGitProvider } from "./gitProviders";
describe("GitHub user connection",()=>{
  it("binds encrypted state to account, purpose and expiry",()=>{
    const state=newGithubState(), sealed=sealGithubValue(state,"account-a","state","secret",10,1000);
    expect(sealed).not.toContain(state);
    expect(stateMatches(openGithubValue(sealed,"account-a","state","secret",2000),state)).toBe(true);
    expect(openGithubValue(sealed,"account-b","state","secret",2000)).toBeNull();
    expect(openGithubValue(sealed,"account-a","session","secret",2000)).toBeNull();
    expect(openGithubValue(sealed,"account-a","state","secret",11001)).toBeNull();
    expect(openGithubValue(sealed,"account-a","state","different",2000)).toBeNull();
    expect(stateMatches(state,newGithubState())).toBe(false);
  });
  it("only lists repositories with verified read access",async()=>{
    const repository={id:7,full_name:"owner/project",default_branch:"main",private:true,permissions:{pull:true,admin:false}};
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(Response.json({total_count:2,repositories:[repository,{...repository,id:8,permissions:{pull:false}}]}));
    const result=await githubRepositories("user-token",9,1,fetcher);
    expect(result.repositories).toHaveLength(1);
    expect(result.repositories[0]?.canAdminister).toBe(false);
    expect(gitRepositoryKey(result.repositories[0]!)).toBe("github:github.com:7");
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.github.com/user/installations/9/repositories?per_page=100&page=1");
    await expect(githubRepositories("user-token",-1,1,fetcher)).rejects.toThrow("Invalid repository selection");
  });
  it("recognises Framagit as GitLab without trusting arbitrary hosts",()=>{
    expect(knownGitProvider("framagit.org")).toBe("gitlab");
    expect(knownGitProvider("github.com.evil.test")).toBeNull();
    expect(knownGitProvider("__proto__")).toBeNull();
  });
});
