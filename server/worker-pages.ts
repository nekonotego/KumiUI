/**
 * Page checks on Cloudflare Workers, using Browser Run (a browser Cloudflare hosts; `browser` binding in wrangler.toml).
 * Same checks and fixes as the Node server (src/check/page/*), same network policy:
 *   uploads: fake origin + CSP (no fetch / XHR / WebSocket / frames), public-internet assets only
 *   URLs:    public addresses only (Workers cannot resolve DNS, so names and IP literals are checked; the browser
 *            runs in Cloudflare's network and cannot reach this account's private services either way)
 */
import { launch, type Browser } from "@cloudflare/playwright";
import axeSource from "axe-core/axe.min.js";
import type { PageRunner } from "./app";
import { Said, tr } from "./msg";
import { collectPage, type Lang, type PageLike } from "../src/check/page/run";
import { fixDiff, fixHtml } from "../src/check/page/fix";
import { SANDBOX_CSP, SANDBOX_URL, SETTLE } from "../src/check/page/assets";
import { privateHostname } from "../src/check/page/addr";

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

function opener(b: Browser, src: Source) {
  return async (w: number, h: number, mobile = false): Promise<PageLike> => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
    const pg = await ctx.newPage();
    await pg.route("**/*", (r) => {
      const u = r.request().url();
      if ("html" in src && u.split("#")[0] === SANDBOX_URL) return r.fulfill({ status: 200, body: src.html, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": SANDBOX_CSP } });
      return publicUrl(u) ? r.continue() : r.abort();
    });
    await pg.goto("html" in src ? SANDBOX_URL : src.url, { waitUntil: "load", timeout: 45_000 });
    // same wait as the Node runner: until the page stops changing, not a fixed pause (src/check/page/assets.ts SETTLE)
    await pg.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
    const r = await pg.evaluate(`(${SETTLE})(${JSON.stringify({ floor: 2500, quiet: 600, cap: 10_000 })})`).catch(() => undefined);
    const close = pg.close.bind(pg);
    return Object.assign(pg, { kumiSettled: typeof (r as any)?.quiet === "boolean" ? (r as any).quiet : undefined,
      close: async () => { await close().catch(() => {}); await ctx.close().catch(() => {}); } }) as unknown as PageLike;
  };
}

export function workerPageRunner(binding: any): PageRunner {
  const check = (src: Source, lang: Lang, shot = true) => withBrowser(binding, (b) =>
    collectPage(opener(b, src), { url: "url" in src ? src.url : "upload", lang, shot, axeSource }));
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
