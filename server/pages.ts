/**
 * Browser-based page checks for the Node server (Python + Playwright): check and fix uploaded HTML.
 * One job at a time (a browser per job is heavy), each in its own temp folder that is removed afterwards.
 * Pages always run in the sandbox mode of check_url.py / fix_html.py (see SANDBOX_CSP there).
 */
import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PageRunner } from "./app";

const SCRIPTS = new URL("../scripts/", import.meta.url).pathname;
const run = (script: string, args: string[], timeout: number) =>
  new Promise<void>((ok, bad) => execFile("python3", [join(SCRIPTS, script), ...args], { timeout, maxBuffer: 20_000_000 }, (e, _o, err) => (e ? bad(new Error(String(err || e.message).split("\n").filter(Boolean).slice(-1)[0] ?? "检查失败")) : ok())));

let queue: Promise<unknown> = Promise.resolve();
const oneAtATime = <T>(job: () => Promise<T>): Promise<T> => { const p = queue.then(job, job); queue = p.catch(() => undefined); return p; };

async function inTemp<T>(html: string, job: (dir: string, page: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "kumi-gate-"));
  const page = join(dir, "page.html");
  writeFileSync(page, html);
  try { return await job(dir, page); } finally { rmSync(dir, { recursive: true, force: true }); }
}

export function pageRunner(): PageRunner {
  return {
    check: (html, lang) => oneAtATime(() => inTemp(html, async (dir, page) => {
      const out = join(dir, "r.json"), shot = join(dir, "s.jpg");
      await run("check_url.py", ["--sandbox", "--json", out, "--lang", lang, "--shot", shot, "--", page], 300_000);
      return { rep: JSON.parse(readFileSync(out, "utf8")), shot: existsSync(shot) ? `data:image/jpeg;base64,${readFileSync(shot).toString("base64")}` : undefined };
    })),
    fix: (html, lang) => oneAtATime(() => inTemp(html, async (dir, page) => {
      const out = join(dir, "f.json");
      await run("fix_html.py", [page, "--sandbox", "--lang", lang, "--json", out], 900_000);
      const r = JSON.parse(readFileSync(out, "utf8"));
      return { fixed: readFileSync(r.out, "utf8"), diff: readFileSync(r.diff, "utf8"), done: r.fixed, before: r.before, after: r.after, left: r.left, afterRep: r.afterReport };
    })),
  };
}
