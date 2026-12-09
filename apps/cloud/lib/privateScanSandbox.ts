import {Sandbox} from "@vercel/sandbox";
import type {PrivateScanSandboxFactory} from "./privateRepositoryScan";
export const createPrivateScanSandbox:PrivateScanSandboxFactory=async options=>{
  const sandbox=await Sandbox.create(options);
  return {
    writeFiles:files=>sandbox.writeFiles(files),
    runCommand:async command=>{
      const result=await sandbox.runCommand(command);
      return {exitCode:result.exitCode??-1,stdout:()=>result.stdout()};
    },
    stop:()=>sandbox.stop()
  };
};
