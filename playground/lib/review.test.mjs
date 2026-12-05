import test from "node:test";
import assert from "node:assert/strict";
import { selectFocusedReview } from "./focus.ts";
import { compareScanReports } from "./comparison.ts";
import { parseComparisonReport } from "./comparisonInput.ts";
const finding=(id,summary=id)=>({id,title:id,summary,checkId:"a",severity:"high",evidence:[],remediation:{fix:"fix",verify:"verify",agentPrompt:"agent"}});
const report=(overrides={})=>({schemaVersion:"0.1",tool:{name:"ship-check",version:"test"},project:{path:"fixture"},generatedAt:"2026-12-05T00:00:00Z",packs:["secure-build"],checks:[{checkId:"a",checkVersion:"1"}],ruleset:{value:"a"},findings:[],gaps:[],observations:[],...overrides});
test("focus prioritises known exploited findings within severity",()=>assert.equal(selectFocusedReview(report({findings:[finding("a"),finding("b","CISA KEV: known exploited")]})).id,"b"));
test("comparison uses canonical transitions and refuses different rulesets",()=>{
 const result=compareScanReports(report({findings:[finding("a")]}),report({findings:[finding("b")]}));
 assert.equal(result.findings.introduced[0].id,"b");assert.equal(result.findings.noLongerActive[0].id,"a");
 assert.equal(compareScanReports(report(),report({ruleset:{value:"b"}})).comparable,false);
});
test("reject example and malformed comparison inputs",()=>{
 assert.throws(()=>parseComparisonReport(JSON.stringify(report({_illustrative:true}))));
 assert.throws(()=>parseComparisonReport(JSON.stringify(report({checks:[null]}))));
 assert.equal(parseComparisonReport(JSON.stringify(report())).tool.name,"ship-check");
});
