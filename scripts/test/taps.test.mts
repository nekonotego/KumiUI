/** Small tap targets: only a link laid out inside a sentence is exempt, not anything whose parent happens to hold text. */
import { execFileSync } from "node:child_process";
let out = ""; try { out = execFileSync("npx", ["tsx", "scripts/kumi-check.ts", "examples/taps/toolbar.html", "--lang", "en"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e: any) { out = String(e.stdout ?? "") + String(e.stderr ?? ""); }
const ok = /2 tap targets on phones are under 24px/.test(out);
console.log(`${ok ? "✓" : "✗"} two 10px buttons beside a label are reported; the link inside the sentence is not counted`);
if (!ok) { console.log(out.slice(0, 600)); process.exit(1); }
