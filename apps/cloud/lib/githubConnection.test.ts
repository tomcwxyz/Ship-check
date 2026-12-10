import {describe,it,expect,vi} from "vitest";
import {parseGithubCredentials,sealGithubCredentials,openGithubCredentials,getGithubConnectionToken} from "./githubConnection";
import type {CloudHistoryDatabase} from "@ship-check/adapters";
const response={access_token:"ghu_test_token",refresh_token:"ghr_test_token",token_type:"bearer",expires_in:28800,refresh_token_expires_in:15811200};
describe("durable GitHub connection",()=>{
 it("requires expiring credentials and encrypts both tokens for one account",()=>{
  const c=parseGithubCredentials(response,1000);const sealed=sealGithubCredentials(c,"a","secret",1000);
  expect(sealed).not.toContain(c.refreshToken);
  expect(openGithubCredentials(sealed,"b","secret",2000)).toBeNull();
  expect(openGithubCredentials(sealed,"a","wrong",2000)).toBeNull();
  expect(openGithubCredentials(sealed,"a","secret",2000)).toEqual(c);
  expect(openGithubCredentials(sealed,"a","secret",c.refreshExpiresAt+1)).toBeNull();
  expect(()=>parseGithubCredentials({...response,refresh_token:undefined})).toThrow();
 });
 it("rotates expired access tokens atomically",async()=>{
  const config={clientId:"client",clientSecret:"secret",slug:"ship-check"};
  const c=parseGithubCredentials(response,Date.now()-29_000_000);
  const query=vi.fn().mockResolvedValueOnce({rows:[{encrypted_credentials:sealGithubCredentials(c,"a","secret")}]}).mockResolvedValueOnce({rows:[]});
  const db={query,transaction:async (run:(tx:unknown)=>Promise<unknown>)=>run({query})} as unknown as CloudHistoryDatabase;
  const fetcher=vi.fn<typeof fetch>().mockResolvedValue(Response.json({...response,access_token:"ghu_new_token",refresh_token:"ghr_new_token"}));
  expect(await getGithubConnectionToken(db,"a",config,fetcher)).toBe("ghu_new_token");
  expect(query.mock.calls[0]?.[0]).toContain("FOR UPDATE");
  expect(openGithubCredentials(query.mock.calls[1]?.[1][1],"a","secret")?.refreshToken).toBe("ghr_new_token");
 });
});
