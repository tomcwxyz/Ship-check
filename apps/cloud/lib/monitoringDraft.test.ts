import {describe,it,expect} from "vitest";
import {KEY,decodeDraft,readDraft,writeDraft} from "./monitoringDraft";
const handoff={schemaVersion:"ship-check-monitoring-handoff/0.1",metadata:{},inventory:{schemaVersion:"ship-check-technology-inventory/0.1",components:[],sourceInventory:"complete"}};
const encode=(data:unknown)=>Buffer.from(JSON.stringify(data)).toString("base64url");
function storage(){const data=new Map<string,string>();return {getItem:(key:string)=>data.get(key)??null,setItem:(key:string,value:string)=>{data.set(key,value);}};}
describe("monitoring draft",()=>{
 it("uses name in incoming handoff and preserves edits across login reload",()=>{
 const s=storage();const incoming=decodeDraft(encode({handoff,displayName:"MyApp"}));
 expect(incoming.displayName).toBe("MyApp");
 writeDraft(s,{...incoming,displayName:"My renamed application"});
 expect(readDraft(s,"")?.displayName).toBe("My renamed application");
 expect(readDraft(s,"")?.handoff).toEqual(handoff);
 });
 it("new scan replaces saved draft and old links still work",()=>{
 const s=storage();s.setItem(KEY,encode(handoff));
 expect(readDraft(s,"")?.displayName).toBe("My monitored project");
 expect(readDraft(s,encode({handoff,displayName:"Other"}))?.displayName).toBe("Other");
 });
 it("handles unicode and blank edits",()=>{
 const s=storage();const draft=decodeDraft(encode({handoff,displayName:"Café"}));
 expect(draft.displayName).toBe("Café");writeDraft(s,{...draft,displayName:""});
 expect(readDraft(s,"")?.displayName).toBe("");
 });
 it("rejects invalid handoffs",()=>expect(()=>decodeDraft(encode({handoff:{},displayName:"bad"}))).toThrow());
});
