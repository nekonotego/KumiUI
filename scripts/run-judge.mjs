// Runs the model judge and shows progress while also saving everything to harness/llm-run.txt (UTF-8).
// Used by run-ai-judge.bat; plain Node so it behaves the same in cmd, PowerShell and Terminal.
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
mkdirSync("harness", { recursive: true });
const log = createWriteStream("harness/llm-run.txt", { encoding: "utf8" });
const say = (s) => { process.stdout.write(s); log.write(s); };
say(`[${new Date().toLocaleString()}] start: model judge, up to 20 calls (1 preflight first)\n`);
const child = spawn(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/harness.ts", "--llm"], { env: { ...process.env, KUMI_HARNESS_MAX_CALLS: "20" } });
child.stdout.on("data", (d) => say(d.toString()));
child.stderr.on("data", (d) => say(d.toString()));
child.on("error", (e) => say(`\nFAILED TO START: ${e.message}\n`));
child.on("close", (code) => { say(`\n[${new Date().toLocaleString()}] finished, exit code ${code}\n`); log.end(); });
