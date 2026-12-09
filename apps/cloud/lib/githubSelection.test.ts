import {describe,it,expect,vi} from "vitest";
import {parseRepositorySelection,resolveGithubSelection} from "./githubSelection";
const selection={installationId:5,repositoryId:7,page:1,branch:"feature/test"};
const repo={id:7,full_name:"owner/project",default_branch:"main",private:true,permissions:{pull:true}};
const sha="a".repeat(40);
describe("GitHub branch selection",()=>{
  it.each(["../main","main//test","-main","main.lock","main?x=1","main/.test","main%2Ftest"])("rejects invalid branch %s",branch=>{
    expect(()=>parseRepositorySelection({...selection,branch})).toThrow();
  });
  it("revalidates repository access and resolves the exact branch to a commit",async()=>{
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({total_count:1,repositories:[repo]}))
      .mockResolvedValueOnce(Response.json({ref:"refs/heads/feature/test",object:{type:"commit",sha}}));
    const result=await resolveGithubSelection("user-token",selection,fetcher);
    expect(result.commit.sha).toBe(sha);
    expect(result.repository.repositoryId).toBe("7");
    expect(fetcher.mock.calls[1]?.[0]).toBe("https://api.github.com/repos/owner/project/git/ref/heads/feature/test");
  });
  it("does not resolve a branch for a repository outside the authorised selection",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValue(Response.json({total_count:1,repositories:[repo]}));
    await expect(resolveGithubSelection("user-token",{...selection,repositoryId:8},fetcher)).rejects.toThrow("Repository access is unavailable");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("rejects a mismatched reference",async()=>{
    const fetcher=vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({total_count:1,repositories:[repo]}))
      .mockResolvedValueOnce(Response.json({ref:"refs/heads/other",object:{type:"commit",sha}}));
    await expect(resolveGithubSelection("user-token",selection,fetcher)).rejects.toThrow("invalid branch reference");
  });
});
