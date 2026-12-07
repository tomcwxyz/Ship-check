export const KEY="ship-check-pending-monitoring-handoff";
export type Handoff={
  schemaVersion:"ship-check-monitoring-handoff/0.1";
  metadata:unknown;
  inventory:{schemaVersion:"ship-check-technology-inventory/0.1";components:unknown[];sourceInventory:string;siteHints?:unknown[]};
};

export function decodeDraft(encoded:string):Draft {
  if(!/^[A-Za-z0-9_-]{1,24000}$/.test(encoded)) throw new Error("This scan handoff is too large or invalid.");
  const input=encoded.replace(/-/g,"+").replace(/_/g,"/");
  const text=new TextDecoder().decode(Uint8Array.from(atob(input),char=>char.charCodeAt(0)));
  const value:unknown=JSON.parse(text);
  if(!value||typeof value!=="object"||Array.isArray(value)) throw new Error("Unrecognised scan handoff.");
  const root=value as Record<string,unknown>;
  const data=root.handoff??root;
  if(!data||typeof data!=="object"||Array.isArray(data))throw new Error("Unrecognised scan handoff.");
  const handoff=data as Record<string,unknown>;
  if(handoff.schemaVersion!=="ship-check-monitoring-handoff/0.1"||
    !handoff.inventory||typeof handoff.inventory!=="object"||Array.isArray(handoff.inventory)||
    !Array.isArray((handoff.inventory as Record<string,unknown>).components))
    throw new Error("Unrecognised scan handoff.");
  return {handoff:handoff as Handoff,displayName:normaliseName(root.displayName)};
}

export type Draft={handoff:Handoff;displayName:string};
export function normaliseName(value:unknown):string {
  return typeof value==="string" && value.trim() ? value.trim().slice(0,120) : "My monitored project";
}
export function readDraft(storage:Pick<Storage,"getItem">,fragment:string):Draft|null {
  if(fragment)return decodeDraft(fragment);
  const saved=storage.getItem(KEY);
  if(!saved)return null;
  if(!saved.startsWith("{"))return decodeDraft(saved);
  const parsed:unknown=JSON.parse(saved);
  if(!parsed||typeof parsed!=="object"||!("handoff" in parsed)||!("displayName" in parsed)||typeof parsed.displayName!=="string")throw new Error("Invalid draft.");
  const bytes=new TextEncoder().encode(JSON.stringify(parsed));
  if(bytes.length>18_000)throw new Error("Invalid draft.");
  const encoded=btoa(Array.from(bytes,b=>String.fromCharCode(b)).join("")).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  const draft=decodeDraft(encoded);
  return {...draft,displayName:parsed.displayName.slice(0,120)};
}
export function writeDraft(storage:Pick<Storage,"setItem">,draft:Draft){
  const json=JSON.stringify(draft);
  if(new TextEncoder().encode(json).length>18_000)throw new Error("This scan handoff is too large.");
  storage.setItem(KEY,json);
}
