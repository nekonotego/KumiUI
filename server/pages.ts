/**
 * Browser-based page checks for the Node server (local Chrome via playwright-core): check and fix uploaded HTML.
 * One job at a time (a browser per job is heavy), each in its own temp folder that is removed afterwards.
 * Pages always run sandboxed (fake origin + CSP, public assets only; see SANDBOX_CSP in src/check/page/assets.ts).
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PageRunner } from "./app";
import { Said, tr } from "./msg";
import { checkPage, fixFile } from "../src/check/page/node";

let queue: Promise<unknown> = Promise.resolve();
let waiting = 0;
const MAX_WAITING = 3;
/** one browser job at a time; a short line, not an unbounded one (each job may take minutes) */
const oneAtATime = <T>(job: () => Promise<T>): Promise<T> => {
  if (waiting >= MAX_WAITING) return Promise.reject(new Said(tr("正在检查的页面太多，请过一两分钟再试")));
  waiting++;
  const run = () => { waiting--; return job(); };
  const p = queue.then(run, run); queue = p.catch(() => undefined); return p;
};

async function inTemp<T>(html: string, job: (dir: string, page: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "kumi-gate-"));
  const page = join(dir, "page.html");
  writeFileSync(page, html);
  try { return await job(dir, page); } finally { rmSync(dir, { recursive: true, force: true }); }
}

export function pageRunner(): PageRunner {
  return {
    check: (html, lang) => oneAtATime(() => inTemp(html, async (_dir, page) => {
      const rep = await checkPage(page, { lang, sandbox: true, shot: true });
      return { rep, shot: rep.shot };
    })),
    // a URL typed into the web page: public addresses only, checked again after DNS for every request the page makes
    checkUrl: (url, lang) => oneAtATime(async () => {
      const rep = await checkPage(url, { lang, shot: true, publicOnly: true });
      return { rep, shot: rep.shot };
    }),
    fix: (html, lang) => oneAtATime(() => inTemp(html, async (_dir, page) => {
      const r = await fixFile(page, { lang, sandbox: true });
      return { fixed: r.html, diff: readFileSync(r.diff, "utf8"), done: r.done, before: r.before, after: r.after, left: r.left, afterRep: r.afterReport };
    })),
  };
}
