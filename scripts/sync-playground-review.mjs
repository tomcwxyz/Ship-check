import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../", import.meta.url);
for (const name of ["focus", "comparison"]) {
  const source = readFileSync(new URL("packages/cli/src/"+name+".ts",root),"utf8");
  const target = new URL("playground/lib/"+name+".ts",root);
  const expected = '// Generated from the canonical CLI source; run node scripts/sync-playground-review.mjs --write from the repository root.\n'+source.replace('"@ship-check/schemas"','"./types"');
  if(process.argv.includes("--write")) writeFileSync(target,expected);
  else if(readFileSync(target,"utf8")!==expected) throw new Error("Playground "+name+" differs from CLI. Run node scripts/sync-playground-review.mjs --write.");
}
