import type { ScanReport } from "./types";
export const MAX_COMPARISON_BYTES = 2_000_000;
const object = (v:unknown):v is Record<string,unknown> => !!v && typeof v==="object" && !Array.isArray(v);
const item = (v:unknown):boolean => object(v) && typeof v.id==="string" && typeof v.title==="string";
const finding = (v:unknown):boolean => object(v) && item(v) && typeof v.summary==="string" && ["critical","high","medium","low","info"].includes(String(v.severity));
export function parseComparisonReport(raw:string):ScanReport {
  const value:unknown=JSON.parse(raw);
  if(!object(value)||value._illustrative||value.schemaVersion!=="0.1"||!object(value.tool)||value.tool.name!=="ship-check"||value.tool.version==="demo"||
     !object(value.project)||typeof value.project.path!=="string"||typeof value.generatedAt!=="string"||!Number.isFinite(Date.parse(value.generatedAt))||
     !Array.isArray(value.packs)||!value.packs.every(p=>typeof p==="string")||!Array.isArray(value.checks)||!value.checks.every(c=>object(c)&&typeof c.checkId==="string"&&(c.checkVersion===undefined||typeof c.checkVersion==="string"))||
     !Array.isArray(value.findings)||!value.findings.every(finding)||!Array.isArray(value.gaps)||!value.gaps.every(item)||!Array.isArray(value.observations)||!value.observations.every(item)||
     (value.suppressedFindings!==undefined&&(!Array.isArray(value.suppressedFindings)||!value.suppressedFindings.every(s=>object(s)&&finding(s.finding))))||
     (value.ruleset!==undefined&&(!object(value.ruleset)||typeof value.ruleset.value!=="string")))throw new Error("Choose a complete, non-example Ship Check JSON report.");
  const snap=value.project.snapshot;
  if(snap!==undefined&&(!object(snap)||!object(snap.inventory)||(snap.inventory.fingerprint!==undefined&&(!object(snap.inventory.fingerprint)||typeof snap.inventory.fingerprint.value!=="string"||typeof snap.inventory.fingerprint.completeness!=="string"))))throw new Error("The report has an invalid source snapshot.");
  return value as unknown as ScanReport;
}
