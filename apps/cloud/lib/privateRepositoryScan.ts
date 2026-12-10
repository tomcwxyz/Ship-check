import {PrivateScanError, type PrivateScanStage} from "./privateScanErrors";
import { ScanReportSchema, type ScanReport } from "@ship-check/schemas";
import { extractTechnologyInventory, toProjectHistoryMetadata } from "@ship-check/adapters";
import { gitRepositoryKey, type GitCommit } from "./gitProviders";
import { MAX_PRIVATE_ARCHIVE_BYTES } from "./githubArchive";

const MAX_REPORT_CHARS=1_200_000;
const ARCHIVE_PATH="/vercel/sandbox/repository.zip";
const DENY=["0.0.0.0/8","10.0.0.0/8","100.64.0.0/10","127.0.0.0/8","169.254.0.0/16","172.16.0.0/12","192.168.0.0/16","192.0.0.0/24","198.18.0.0/15","224.0.0.0/4","240.0.0.0/4"];
type ScanSandbox={
  writeFiles(files:{path:string;content:Buffer}[]):Promise<unknown>;
  runCommand(options:{cmd:string;args:string[]}):Promise<{exitCode:number;stdout():Promise<string>}>;
  stop():Promise<unknown>;
};
export type PrivateScanSandboxFactory=(options:{persistent:false;resources:{vcpus:1};timeout:number;networkPolicy:{allow:string[];subnets:{deny:string[]}}})=>Promise<ScanSandbox>;

/** Only an already-authorised immutable source archive crosses the sandbox boundary.
 * Run from the sandbox home, not the repository. Do not install repository packages,
 * load its npm config, or pass provider or Cloud secrets to the scanner. */
export async function scanPrivateRepository(
  commit:GitCommit,archive:Buffer,createSandbox:PrivateScanSandboxFactory,
  scannerVersion="0.0.0-alpha.14"
):Promise<ScanReport>{
  gitRepositoryKey(commit.repository);
  if(!/^[a-f0-9]{40}$/.test(commit.sha)||archive.length<4||archive.length>MAX_PRIVATE_ARCHIVE_BYTES||
    archive.readUInt32LE(0)!==0x04034b50||!/^\d+\.\d+\.\d+-alpha\.\d+$/.test(scannerVersion))throw new Error("Invalid private scan input.");
  let sandbox:ScanSandbox|undefined;
  let stage:PrivateScanStage="sandbox-start";
  try{
    sandbox=await createSandbox({persistent:false,resources:{vcpus:1},timeout:150_000,networkPolicy:{allow:["registry.npmjs.org"],subnets:{deny:DENY}}});
    stage="sandbox-write";
    await sandbox.writeFiles([{path:ARCHIVE_PATH,content:archive}]);
    stage="scanner-run";
    const command=await sandbox.runCommand({cmd:"npm",args:["exec","--yes",`--package=@good-ship/ship-check@${scannerVersion}`,"--","ship-check","scan",ARCHIVE_PATH,"--format","json","--fail-on","never"]});
    if(command.exitCode!==0)throw new Error("Private scan failed.");
    stage="scanner-output";
    const output=await command.stdout();
    if(!output||output.length>MAX_REPORT_CHARS)throw new Error("Invalid scan output.");
    const report=ScanReportSchema.parse(JSON.parse(output));
    if(report.tool.version!==scannerVersion||!report.project.snapshot||report.project.snapshot.source.provider!=="upload"||report.project.snapshot.inventory.fileCount<1)throw new Error("Unexpected scanner provenance.");
    // An archive has no Git history; keep filesystem coverage truthful. Annotate
    // the commit independently verified by the provider before acquisition.
    const label=`https://${commit.repository.host}/${commit.repository.fullName}`;
    report.project.path=label;
    report.project.commit=commit.sha;
    report.project.snapshot.inventory.commit=commit.sha;
    report.project.snapshot.source={
      ...report.project.snapshot.source,id:gitRepositoryKey(commit.repository),provider:commit.repository.provider,
      label,acquisition:"remote-readonly",executionLocation:"ship-check-managed",ref:commit.branch,ephemeral:true
    };
    return ScanReportSchema.parse(report);
  }catch{
    throw new PrivateScanError(stage);
  }finally{
    if(sandbox)try{await sandbox.stop();}catch{throw new PrivateScanError("sandbox-cleanup","Private scan cleanup could not be confirmed.");}
  }
}

/** Separate stable identities by forge, immutable repository ID and branch.
 * Only the canonical source-free handoff is eligible for Cloud persistence. */
export function privateMonitoringHandoff(report:ScanReport,commit:GitCommit){
  if(report.project.commit!==commit.sha||report.project.snapshot?.source.id!==gitRepositoryKey(commit.repository)||report.project.snapshot.source.ref!==commit.branch)throw new Error("Scan provenance does not match repository selection.");
  return {
    schemaVersion:"ship-check-monitoring-handoff/0.1" as const,
    metadata:toProjectHistoryMetadata(report,{projectIdentityKey:JSON.stringify([gitRepositoryKey(commit.repository),commit.branch])}),
    inventory:extractTechnologyInventory(report)
  };
}
