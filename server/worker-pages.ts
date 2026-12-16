/**
 * Page checks on Cloudflare Workers, using Browser Run (a browser Cloudflare hosts; `browser` binding in wrangler.toml).
 * Same checks and fixes as the Node server (src/check/page/*), same network policy:
 *   uploads: fake origin + CSP (no fetch / XHR / WebSocket / frames), public-internet assets only
 *   URLs:    public addresses only (Workers cannot resolve DNS, so names and IP literals are checked; the browser
 *            runs in Cloudflare's network and cannot reach this account's private services either way). Every
 *            request, response and redirect hop is checked (worker-guard.ts): one private hop abandons the check.
 *            WebSockets never connect. An answer of 400 or more is refused, as on Node.
 */
import { launch, type Browser } from "@cloudflare/playwright";
import { isolate } from "../src/check/page/isolate";
import axeSource from "axe-core/axe.min.js";
import type { PageRunner } from "./app";
import { Said, tr } from "./msg";
import { collectPage, type Lang, type PageLike } from "../src/check/page/run";
import { fixDiff, fixHtml } from "../src/check/page/fix";
import { SANDBOX_CSP, SANDBOX_URL, SETTLE } from "../src/check/page/assets";
import { privateHostname } from "../src/check/page/addr";
import { guardPage } from "./worker-guard";

const publicUrl = (u: string) => { try { const p = new URL(u); return p.protocol === "data:" || p.protocol === "blob:" || (/^https?:$/.test(p.protocol) && !privateHostname(p.hostname)); } catch { return false; } };

type Source = { url: string } | { html: string };

async function withBrowser<T>(binding: any, job: (b: Browser) => Promise<T>, deadlineMs = 240_000): Promise<T> {
  const b = await launch(binding, { keep_alive: 120_000 });
  // a page can hang its own main thread: past the deadline the browser is closed, which ends the job
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; void b.close().catch(() => {}); }, deadlineMs);
  try { return await job(b); }
  catch (e) { if (timedOut) throw new Said(tr("检查超时：页面一直没有响应（可能有死循环），已停止")); throw e; }
  finally { clearTimeout(timer); await b.close().catch(() => {}); }
}

function opener(b: Browser, src: Source, blockedAll: string[] = []) {
  return async (w: number, h: number, mobile = false): Promise<PageLike> => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
    const pg = await ctx.newPage();
    const guard = await guardPage(pg as any, {
      publicUrl,
      serve: async (r) => {
        if (!("html" in src) || r.request().url().split("#")[0] !== SANDBOX_URL) return false;
        await r.fulfill({ status: 200, body: src.html, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": SANDBOX_CSP } });
        return true;
      },
    });
    let resp;
    try { resp = await pg.goto("html" in src ? SANDBOX_URL : src.url, { waitUntil: "load", timeout: 45_000 }); }
    catch (e) { await ctx.close().catch(() => {}); if (guard.blocked.length) throw new Said(tr("只检查公网上的网页")); throw e; }
    if (guard.blocked.length) { await ctx.close().catch(() => {}); throw new Said(tr("只检查公网上的网页")); }
    if (resp && resp.status() >= 400) { await ctx.close().catch(() => {}); throw new Error(`HTTP ${resp.status()}`); }
    // same wait as the Node runner: until the page stops changing, not a fixed pause (src/check/page/assets.ts SETTLE)
    await pg.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
    // our scripts in their own JavaScript world, as in the Node runner (src/check/page/isolate.ts); a runtime without
    // CDP sessions keeps the old behaviour
    (pg as { kumiIsolated?: boolean }).kumiIsolated = await isolate(pg as never).catch(() => false);
    const r = await pg.evaluate(`(${SETTLE})(${JSON.stringify({ floor: 2500, quiet: 600, cap: 10_000 })})`).catch(() => undefined);
    guard.check();
    // hops seen later (while probing) are collected for the caller, which refuses the whole report
    const watch = setInterval(() => { if (guard.blocked.length) { blockedAll.push(...guard.blocked.splice(0)); } }, 200);
    const close = pg.close.bind(pg);
    return Object.assign(pg, { kumiSettled: typeof (r as any)?.quiet === "boolean" ? (r as any).quiet : undefined,
      close: async () => { clearInterval(watch); blockedAll.push(...guard.blocked.splice(0)); await close().catch(() => {}); await ctx.close().catch(() => {}); } }) as unknown as PageLike;
  };
}

export function workerPageRunner(binding: any): PageRunner {
  const check = (src: Source, lang: Lang, shot = true) => withBrowser(binding, async (b) => {
    const blocked: string[] = [];
    const rep = await collectPage(opener(b, src, blocked), { url: "url" in src ? src.url : "upload", lang, shot, axeSource });
    // a private hop later in the check (a fetch after load, a redirect from a menu) closed its page; say no rather than report
    if (blocked.length) throw new Said(tr("只检查公网上的网页"));
    return rep;
  });
  return {
    check: async (html, lang) => { const rep = await check({ html }, lang); return { rep, shot: rep.shot }; },
    checkUrl: async (url, lang) => {
      if (!publicUrl(url)) throw new Said(tr("只检查公网上的网页"));
      const rep = await check({ url }, lang); return { rep, shot: rep.shot };
    },
    fix: (html, lang) => withBrowser(binding, async (b) => {
      const r = await fixHtml(html, {
        check: (h) => collectPage(opener(b, { html: h }), { url: "upload", lang, axeSource }),
        scan: async (h, w, hh, probe) => { const pg = await opener(b, { html: h })(w, hh); try { return await pg.evaluate(`(${probe})()`); } finally { await pg.close(); } },
      }, lang);
      return { fixed: r.html, diff: fixDiff("page.html", html, r.html), done: r.done, before: r.before, after: r.after, left: r.left, afterRep: r.afterReport };
    }),
  };
}
