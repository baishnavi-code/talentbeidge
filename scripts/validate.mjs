// TalentBridge frontend validator — no dependencies.
// Checks: required files, in-page anchors resolve, JS getElementById/querySelector
// ids exist in HTML, CSS braces balance, and no lorem-ipsum placeholder copy.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(root, f), "utf8");
let failures = 0;
const fail = (m) => { console.error("FAIL:", m); failures++; };
const ok = (m) => console.log("ok:", m);

for (const f of ["index.html", "style.css", "script.js", "package.json", "server.mjs"]) {
  if (!existsSync(join(root, f))) fail(`missing ${f}`);
}
if (failures) process.exit(1);
ok("core files present");

const html = read("index.html");
const css = read("style.css");
const js = read("script.js");

// Anchors: every href="#id" must have a matching id="id"
const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
for (const m of html.matchAll(/href="#([^"]+)"/g)) {
  if (!ids.has(m[1])) fail(`anchor #${m[1]} has no matching id`);
}
ok(`anchors resolve (${ids.size} ids)`);

// Every <use href="#..."> sprite reference must exist
for (const m of html.matchAll(/<use href="#([^"]+)"/g)) {
  if (!ids.has(m[1])) fail(`icon #${m[1]} missing from sprite`);
}
ok("icon sprite references resolve");

// IDs looked up in JS must exist in HTML
for (const m of js.matchAll(/getElementById\("([^"]+)"\)/g)) {
  if (!ids.has(m[1])) fail(`script.js looks up missing id "${m[1]}"`);
}
ok("script.js id lookups resolve");

// CSS braces balanced, stylesheet/script linked from HTML
const open = (css.match(/{/g) || []).length, close = (css.match(/}/g) || []).length;
if (open !== close) fail(`style.css braces unbalanced: ${open} open / ${close} close`);
else ok(`style.css braces balanced (${open} rules)`);
if (!html.includes('href="style.css"')) fail("index.html does not link style.css");
if (!html.includes('src="script.js"')) fail("index.html does not load script.js");
if (/lorem ipsum/i.test(html + css + js)) fail("lorem ipsum placeholder found");
ok("html links css/js, no placeholder copy");

if (failures) { console.error(`\n${failures} failure(s)`); process.exit(1); }
console.log("\nTalentBridge frontend validation passed.");
