import {describe,it,expect} from "vitest";
import {groupedAgentBrief} from "./agentBrief";
import type {Finding} from "./types";
const make=(id:string,checkId:string,severity:Finding["severity"]):Finding=>({id,checkId,severity,title:id,summary:"summary",confidence:"high",evidence:[{path:id+".ts",line:5,detail:"not exported"}],remediation:{why:"why",fix:"fix",verify:"verify",agentPrompt:"inspect"}});
describe("grouped agent brief",()=>{it("groups by rule and preserves all locations in priority order",()=>{const b=groupedAgentBrief([make("a","r","low"),make("b","r","critical"),make("c","s","medium")]);expect(b).toContain("3 confirmed findings in 2 repair groups");expect(b).toContain("a.ts:5");expect(b).toContain("b.ts:5");expect(b.indexOf("Rule: r")).toBeLessThan(b.indexOf("Rule: s"));expect(b).not.toContain("not exported");});});
