import test from "node:test";
import assert from "node:assert/strict";
import { groupedAgentBrief } from "./agentBrief.ts";
const make=(id,checkId,severity)=>({id,checkId,severity,title:id,summary:"summary",confidence:"high",evidence:[{path:id+".ts",line:5,detail:"not exported"}],remediation:{why:"why",fix:"fix",verify:"verify",agentPrompt:"inspect"}});
test("groups by rule and preserves all locations in priority order",()=>{
 const b=groupedAgentBrief([make("a","r","low"),make("b","r","critical"),make("c","s","medium")]);
 assert.ok(b.includes("3 confirmed findings in 2 repair groups"));
 assert.ok(b.includes("a.ts:5"));
 assert.ok(b.includes("b.ts:5"));
 assert.ok(b.indexOf("Rule: r")<b.indexOf("Rule: s"));
 assert.ok(!b.includes("not exported"));
});
