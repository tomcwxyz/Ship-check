import {describe,it,expect,vi} from "vitest";
import {scanPrivateRepository} from "./privateRepositoryScan";
import type {GitCommit} from "./gitProviders";
const commit:GitCommit={sha:"a".repeat(40),branch:"main",repository:{provider:"github",host:"github.com",repositoryId:"7",fullName:"owner/project",defaultBranch:"main",private:true}};
const zip=Buffer.from([0x50,0x4b,0x03,0x04,1]);
const report={
 schemaVersion:"0.1",tool:{name:"ship-check",version:"0.0.0-alpha.14"},
 project:{path:"/tmp/project",gitRepository:false,inventorySource:"filesystem",fileCount:1,
 snapshot:{schemaVersion:"0.1",id:"0adfa1a7-8bb6-43c9-9936-aa5c6d84c08a",source:{schemaVersion:"0.1",id:"upload:repository.zip",type:"source",provider:"upload",label:"repository.zip",acquisition:"uploaded-snapshot",executionLocation:"user-device",capabilities:["source-files","dependency-manifests"],ephemeral:true,acquiredAt:"2026-12-09T00:00:00.000Z"},inventory:{source:"filesystem",fileCount:1}}},
 packs:[],checks:[],findings:[],summary:{total:0,critical:0,high:0,medium:0,low:0,info:0},generatedAt:"2026-12-09T00:00:00.000Z"
};
function sandbox(output=JSON.stringify(report),exitCode=0){
 const instance={writeFiles:vi.fn().mockResolvedValue(undefined),runCommand:vi.fn().mockResolvedValue({exitCode,stdout:vi.fn().mockResolvedValue(output)}),stop:vi.fn().mockResolvedValue(undefined)};
 return {instance,factory:vi.fn().mockResolvedValue(instance)};
}
describe("private sandbox scan",()=>{
 it("runs the pinned scanner without repository credentials and annotates truthful source provenance",async()=>{
  const {instance,factory}=sandbox();
  const result=await scanPrivateRepository(commit,zip,factory);
  expect(factory.mock.calls[0]?.[0]).toMatchObject({persistent:false,networkPolicy:{allow:["registry.npmjs.org"]}});
  expect(instance.writeFiles.mock.calls[0]?.[0]).toEqual([{path:"/vercel/sandbox/repository.zip",content:zip}]);
  expect(instance.runCommand.mock.calls[0]?.[0]).toEqual({cmd:"npm",args:["exec","--yes","--package=@good-ship/ship-check@0.0.0-alpha.14","--","ship-check","scan","/vercel/sandbox/repository.zip","--format","json","--fail-on","never"]});
  expect(result.project.commit).toBe(commit.sha);
  expect(result.project.snapshot?.source).toMatchObject({provider:"github",id:"github:github.com:7",executionLocation:"ship-check-managed",ref:"main",ephemeral:true});
  expect(result.project.snapshot?.source.capabilities).not.toContain("git-history");
  expect(instance.stop).toHaveBeenCalledOnce();
 });
 it("cleans up even when the scanner fails and does not expose raw output",async()=>{
  const {instance,factory}=sandbox("sensitive data",1);
  await expect(scanPrivateRepository(commit,zip,factory)).rejects.toThrow("Private repository scan could not be completed.");
  expect(instance.stop).toHaveBeenCalledOnce();
 });
 it("cleans up malformed output",async()=>{
  const {instance,factory}=sandbox("{}");
  await expect(scanPrivateRepository(commit,zip,factory)).rejects.toThrow();
  expect(instance.stop).toHaveBeenCalledOnce();
 });
 it("fails closed if sandbox cleanup is unconfirmed",async()=>{
  const {instance,factory}=sandbox();
  instance.stop.mockRejectedValueOnce(new Error("sensitive error"));
  await expect(scanPrivateRepository(commit,zip,factory)).rejects.toThrow("Private scan cleanup could not be confirmed.");
 });
});
