// Compiles source files as ES modules without running them, to catch what a parse alone misses: the early errors
// (a const declared twice in one scope, an import named twice), which stop a module loading in the page.
//   node --experimental-vm-modules tools/check-js.mjs src/story/Fear.js src/story/Siege.js
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
let bad = 0;
for (const f of process.argv.slice(2)) {
  try { new vm.SourceTextModule(readFileSync(f, 'utf8'), { identifier: f }); console.log('ok', f); } catch (e) { bad++; console.log('ERR', f, e.message); }
}
process.exit(bad ? 1 : 0);
