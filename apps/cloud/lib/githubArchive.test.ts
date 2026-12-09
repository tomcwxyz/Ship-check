import {describe,it,expect,vi} from "vitest";
import {fetchGithubArchive} from "./githubArchive";
import type {GitCommit} from "./gitProviders";
const commit:GitCommit={sha:"a".repeat(40),branch:"main",repository:{provider:"github",host:"github.com",repositoryId:"7",fullName:"old/repo",defaultBranch:"main",private:true}};
const zip=Buffer.from([0x50,0x4b,0x03,0x04,1,2,3,4]);
function responses(location="https://codeload.github.com/owner/project/legacy.zip/token"){
  return vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({id:7,full_name:"owner/project",size:100}))
    .mockResolvedValueOnce(new Response(null,{status:302,headers:{location}}))
    .mockResolvedValueOnce(new Response(zip));
}
describe("GitHub archive acquisition",()=>{
  it("pins a commit, checks immutable identity, and never forwards the bearer credential",async()=>{
    const fetcher=responses();
    expect(await fetchGithubArchive(commit,"secret-token",fetcher)).toEqual(zip);
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.github.com/repositories/7");
    expect(fetcher.mock.calls[1]?.[0]).toBe("https://api.github.com/repos/owner/project/zipball/"+commit.sha);
    expect(new Headers(fetcher.mock.calls[1]?.[1]?.headers).get("authorization")).toBe("Bearer secret-token");
    expect(new Headers(fetcher.mock.calls[2]?.[1]?.headers).has("authorization")).toBe(false);
    expect(fetcher.mock.calls[2]?.[1]?.redirect).toBe("error");
  });
  it.each(["http://codeload.github.com/a","https://codeload.github.com.evil.test/a","https://user@codeload.github.com/a","https://127.0.0.1/a"])("rejects unexpected redirects",async location=>{
    const fetcher=responses(location);
    await expect(fetchGithubArchive(commit,"secret-token",fetcher)).rejects.toThrow("snapshot could not be downloaded");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("rejects changed repository identity",async()=>{
    const fetcher=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({id:8,full_name:"owner/project",size:100}));
    await expect(fetchGithubArchive(commit,"secret-token",fetcher)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("enforces actual streamed size, not just the advertised length",async()=>{
    await expect(fetchGithubArchive(commit,"secret-token",responses(),4)).rejects.toThrow();
  });
  it("rejects unpinned and non-GitHub snapshots before making a request",async()=>{
    const fetcher=responses();
    await expect(fetchGithubArchive({...commit,sha:"main"},"secret-token",fetcher)).rejects.toThrow("Invalid repository snapshot");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
