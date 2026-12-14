/**
 * The Claude Code plugin hook (integrations/claude-code/kumiui/scripts/gate.mjs), driven the way Claude Code drives it:
 * JSON on stdin, exit code 2 + stderr to keep the agent working.
 *   1. KUMI_GATE=off turns it off; without KUMI_HOME it runs the published CLI through npx (skip with KUMI_TEST_OFFLINE=1)
 *   2. a page with errors blocks "done" and the message carries the fixes, not the page's own text
 *   3. after KUMI_MAX_ROUNDS blocks it lets go (no endless loop)
 *   4. a clean page, and a session that touched no page, pass straight through
 * Needs Chrome (same as test:business).
 */
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const GATE = resolve("integrations/claude-code/kumiui/scripts/gate.mjs");
let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const run = (mode: string, input: object, env: Record<string, string> = {}) =>
  spawnSync("node", [GATE, mode], { input: JSON.stringify(input), encoding: "utf8", env: { ...process.env, KUMI_HOME: resolve("."), KUMI_LANG: "zh", ...env }, timeout: 300_000 });
const sid = (s: string) => `test-${s}-${process.pid}`;
const write = (s: string, file: string) => run("record", { session_id: sid(s), cwd: process.cwd(), tool_name: "Write", tool_input: { file_path: file } });

// 1
write("a", "examples/business/cafe-bad.html");
ok(run("stop", { session_id: sid("a") }, { KUMI_GATE: "off" }).status === 0, "KUMI_GATE=off：不拦");
if (!process.env.KUMI_TEST_OFFLINE) {
  write("n", "examples/business/cafe-bad.html");
  const n = run("stop", { session_id: sid("n") }, { KUMI_HOME: "" });
  ok(n.status === 2 && /营业时间/.test(n.stderr), `没有本地仓库：用 npx 下载的命令行检查，照样拦下（exit ${n.status}）`);
}

// 2
const b = run("stop", { session_id: sid("a") });
ok(b.status === 2, `有问题的页面：拦下（exit ${b.status}）`);
ok(/第 1\/3 轮/.test(b.stderr) && /营业时间/.test(b.stderr), "返回的是修改要求（含轮数和要改的内容）");
ok(!/こもれび|三軒茶屋|03-1234/.test(b.stderr), "不带页面上的原文");

// 3
run("stop", { session_id: sid("a") }); run("stop", { session_id: sid("a") });
const d = run("stop", { session_id: sid("a") });
ok(d.status === 0 && /3 rounds/.test(d.stderr), "第 4 次：放行，并给出报告位置");

// 4
write("c", "examples/business/cafe-good.html");
ok(run("stop", { session_id: sid("c") }).status === 0, "没问题的页面：放行");
ok(run("stop", { session_id: sid("none") }).status === 0, "这次没改页面：放行");
run("record", { session_id: sid("e"), cwd: process.cwd(), tool_name: "Edit", tool_input: { file_path: "src/lib/data.ts" } });
ok(run("stop", { session_id: sid("e") }).status === 0, "只改了非页面文件：放行");

// 5. errors that only the owner can settle (a placeholder email): the checker fails the page, but the fix request is
// empty, so there is nothing the agent could do; the gate notes it and lets the agent stop (no 3 empty rounds)
write("p", "examples/attack/placeholder.html");
const p = run("stop", { session_id: sid("p") });
ok(p.status === 0 && /not blocking/.test(p.stderr), `只剩需要主人提供事实的问题（修改要求为空）：不拦，只在 stderr 说明（exit ${p.status}）`);
ok(run("stop", { session_id: sid("p") }).status === 0, "再停一次也不拦（不会空转 3 轮）");

// 6. the state file is per user and project: the same session id from another project is another file
write("q", "examples/business/cafe-bad.html");
ok(run("stop", { session_id: sid("q"), cwd: "/" }).status === 0, "同一个会话 id、另一个项目目录：看不到这个项目记下的页面");

if (fails) { console.log(`\n✗ ${fails} failed`); process.exit(1); }
console.log("\n✓ gate");
