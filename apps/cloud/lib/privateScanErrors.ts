/** Report only fixed stage codes. Never log repository contents, tokens, URLs,
 * upstream response bodies or arbitrary exceptions from a scanner. */
export type PrivateScanStage="github-config"|"github-selection"|"github-installation"|"github-token"|"github-archive"|"sandbox-start"|"sandbox-write"|"scanner-run"|"scanner-output"|"sandbox-cleanup"|"github-recheck"|"monitoring-handoff"|"monitoring-persist"|"unknown";
export class PrivateScanError extends Error{
 constructor(readonly stage:PrivateScanStage,message="Private repository scan could not be completed."){super(message);this.name="PrivateScanError";}
}
export function privateScanStage(error:unknown):PrivateScanStage{return error instanceof PrivateScanError?error.stage:"unknown";}
export async function scanStage<T>(stage:PrivateScanStage,run:()=>Promise<T>):Promise<T>{
 try{return await run();}catch(error){if(error instanceof PrivateScanError)throw error;throw new PrivateScanError(stage);}
}
export function privateScanMessage(stage:PrivateScanStage):string{
 switch(stage){
 case "github-config":return "The GitHub scanning service is not configured.";
 case "github-selection":case "github-recheck":return "Repository or branch access could not be verified. Check GitHub access.";
 case "github-installation":case "github-token":return "Ship Check could not obtain a read-only GitHub installation credential.";
 case "github-archive":return "The selected commit could not be downloaded within the repository size allowance.";
 case "sandbox-start":case "sandbox-write":return "The isolated scanner could not be started or supplied with the snapshot.";
 case "scanner-run":return "The isolated scanner could not complete this check.";
 case "scanner-output":return "The scanner returned an incompatible or incomplete report.";
 case "sandbox-cleanup":return "Scanner cleanup could not be confirmed.";
 default:return "The private repository could not be scanned. Please retry.";
 }
}
