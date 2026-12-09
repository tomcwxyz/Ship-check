import {beforeEach,describe,expect,it,vi} from "vitest";
import type {CloudHistoryDatabase} from "@ship-check/adapters";
import type {GitCommit} from "./gitProviders";
import {refreshOneRepository} from "./repositoryRefresh";
import {RepositoryAccessError} from "./githubRecurringAccess";
const mocks=vi.hoisted(()=>({
  config:vi.fn(),mint:vi.fn(),revoke:vi.fn(),installation:vi.fn(),resolve:vi.fn(),
  archive:vi.fn(),scan:vi.fn(),handoff:vi.fn(),claim:vi.fn(),finish:vi.fn(),persist:vi.fn(),allowed:vi.fn(),subscription:vi.fn()
}));
vi.mock("./githubApp",()=>({githubAppConfig:mocks.config,mintRepositoryToken:mocks.mint,revokeRepositoryToken:mocks.revoke}));
vi.mock("./githubRecurringAccess",()=>({checkPersonalInstallation:mocks.installation,resolveRecurringCommit:mocks.resolve,
  RepositoryAccessError:class extends Error{}}));
vi.mock("./githubArchive",()=>({fetchGithubArchive:mocks.archive}));
vi.mock("./privateRepositoryScan",()=>({scanPrivateRepository:mocks.scan,privateMonitoringHandoff:mocks.handoff}));
vi.mock("./repositoryMonitoring",()=>({claimRepositoryJob:mocks.claim,finishRepositoryJob:mocks.finish,persistRepositoryRefresh:mocks.persist,repositoryJobStillAllowed:mocks.allowed}));
vi.mock("./entitlements",()=>({hasCloudSubscription:mocks.subscription}));
const db={} as CloudHistoryDatabase;
const factory=vi.fn();
const commit:GitCommit={repository:{provider:"github",host:"github.com",repositoryId:"42",fullName:"owner/project",defaultBranch:"main",private:true},branch:"main",sha:"a".repeat(40)};
const job={projectId:"project",accountId:"account",grant:{installationId:10,repositoryId:42,ownerId:3,branch:"main"},lastCommit:"b".repeat(40),leaseId:"lease",failureCount:0};
beforeEach(()=>{
  vi.resetAllMocks();
  mocks.config.mockReturnValue({appId:"1",privateKey:"key"});
  mocks.claim.mockResolvedValue(job);
  mocks.subscription.mockResolvedValue(true);
  mocks.allowed.mockResolvedValue(true);
  mocks.mint.mockResolvedValue({token:"scoped"});
  mocks.resolve.mockResolvedValue(commit);
  mocks.archive.mockResolvedValue(Buffer.from("archive"));
  mocks.scan.mockResolvedValue({report:true});
  mocks.handoff.mockReturnValue({metadata:{},inventory:{}});
  mocks.persist.mockResolvedValue(true);
});
describe("automatic repository refresh",()=>{
  it("does no work without a due job",async()=>{
    mocks.claim.mockResolvedValue(null);
    expect(await refreshOneRepository(db,factory)).toEqual({status:"idle"});
    expect(mocks.mint).not.toHaveBeenCalled();
  });
  it("pauses before fetching private code without a subscription",async()=>{
    mocks.subscription.mockResolvedValue(false);
    expect(await refreshOneRepository(db,factory)).toEqual({status:"paused-billing"});
    expect(mocks.finish).toHaveBeenCalledWith(db,job,"paused-billing");
    expect(mocks.mint).not.toHaveBeenCalled();
  });
  it("checks unchanged commits without downloading or scanning",async()=>{
    mocks.claim.mockResolvedValue({...job,lastCommit:commit.sha});
    expect(await refreshOneRepository(db,factory)).toEqual({status:"unchanged"});
    expect(mocks.archive).not.toHaveBeenCalled();
    expect(mocks.scan).not.toHaveBeenCalled();
    expect(mocks.revoke).toHaveBeenCalledWith("scoped");
  });
  it("revalidates personal installation access and saves only the handoff",async()=>{
    expect(await refreshOneRepository(db,factory)).toEqual({status:"scanned"});
    expect(mocks.installation).toHaveBeenCalledTimes(2);
    expect(mocks.persist).toHaveBeenCalledWith(db,job,{metadata:{},inventory:{}},commit.sha);
    expect(mocks.revoke).toHaveBeenCalledTimes(2);
  });
  it("does not save after consent is revoked during scanning",async()=>{
    mocks.allowed.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await refreshOneRepository(db,factory)).toEqual({status:"cancelled"});
    expect(mocks.persist).not.toHaveBeenCalled();
  });
  it("pauses if installation access is revoked",async()=>{
    mocks.installation.mockRejectedValue(new RepositoryAccessError());
    expect(await refreshOneRepository(db,factory)).toEqual({status:"paused-access"});
    expect(mocks.archive).not.toHaveBeenCalled();
  });
  it("retries a scanner failure without replacing the last good inventory",async()=>{
    mocks.scan.mockRejectedValue(new Error("scanner failed"));
    expect(await refreshOneRepository(db,factory)).toEqual({status:"retry"});
    expect(mocks.persist).not.toHaveBeenCalled();
    expect(mocks.finish).toHaveBeenCalledWith(db,job,"retry");
  });
});
