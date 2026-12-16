/**
 * Node runner for the page check (CLI, Node server, Docker): local Chromium via playwright-core.
 *   KUMI_CHROME=/path/to/chrome   use this browser (otherwise: Playwright's browsers, then an installed Chrome)
 *   KUMI_URLCHECK_PUBLIC_ONLY=1   refuse local files and every request to a private / loopback / link-local address
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { chromium, type Browser, type BrowserContext, type Route } from "playwright-core";
import { collectPage, type Lang, type PageLike, type PageReport } from "./run";
import { SANDBOX_CSP, SANDBOX_URL } from "./assets";
import * as A from "./assets";
import { egressArgs, startEgress } from "./egress";
import { privateAddress, loopbackAddress } from "./addr";
import { isolate } from "./isolate";

const require = createRequire(import.meta.url);

/**
 * A check that could not run, with a code a caller can put into the reader's language (batch index, CSV, CLI).
 * The message stays as it was (Chinese) for logs and older callers.
 */
export type CheckErrorCode = "timeout" | "http" | "private" | "no-browser" | "input";
export class CheckError extends Error {
  constructor(public code: CheckErrorCode, message: string, public detail?: string | number) { super(message); this.name = "CheckError"; }
}
export const axeSource = (): string => require("axe-core").source;
/** axe-core ships translations for some of our languages; zh / ja / en use our own wording first */
const AXE_LOCALE: Record<string, string> = { "zh-TW": "zh_TW", ko: "ko", es: "es", "pt-BR": "pt_BR", fr: "fr", de: "de", zh: "zh_CN", ja: "ja", it: "it", nl: "nl", pl: "pl", ru: "ru" };
export const axeLocale = (lang?: string): unknown => { const f = lang && AXE_LOCALE[lang]; if (!f) return undefined; try { return require(`axe-core/locales/${f}.json`); } catch { return undefined; } };

export function findChrome(): string | undefined {
  if (process.env.KUMI_CHROME) return process.env.KUMI_CHROME;
  try { const p = chromium.executablePath(); if (p && existsSync(p)) return p; } catch { /* not installed for this version */ }
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, "/ms-playwright", "/opt/pw-browsers", join(homedir(), ".cache", "ms-playwright"),
    join(homedir(), "AppData", "Local", "ms-playwright"), join(homedir(), "Library", "Caches", "ms-playwright")].filter(Boolean) as string[];
  const bins = ["chrome-linux64/chrome", "chrome-linux/chrome", "chrome-win/chrome.exe", "chrome-win64/chrome.exe",
    "chrome-mac/Chromium.app/Contents/MacOS/Chromium", "chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium"];
  for (const r of roots) {
    if (!existsSync(r)) continue;
    for (const d of readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse())
      for (const b of bins) if (existsSync(join(r, d, b))) return join(r, d, b);
  }
  return undefined;   // fall back to an installed Google Chrome (channel "chrome")
}

/**
 * egress: send every connection of the browser through the outbound gate (public addresses only). Use it whenever
 * the page is not your own: uploads, URLs typed by other people (server, MCP over the network, Docker).
 */
export async function launch(o: { egress?: boolean; loopback?: boolean } = {}): Promise<Browser> {
  const exe = findChrome();
  // loopback: the gate also lets connections reach this machine (127.x, ::1), never the LAN or cloud metadata
  const gate = o.egress ? await startEgress(o.loopback ? { allow: (ip) => !privateAddress(ip) || loopbackAddress(ip) } : {}) : null;
  try {
    const b = await chromium.launch({ ...(exe ? { executablePath: exe } : { channel: "chrome" }), args: gate ? egressArgs(gate.proxy) : [] });
    if (gate) b.on("disconnected", () => { void gate.close(); });
    return b;
  } catch (e) { await gate?.close(); throw new CheckError("no-browser", "找不到可用的 Chrome：安装 Google Chrome，或运行 npx playwright-core install chromium，或设置 KUMI_CHROME。" + (e instanceof Error ? ` (${e.message.split("\n")[0]})` : "")); }
}

/** true when every address the URL's host resolves to is public (same policy as the outbound gate: addr.ts) */
export async function isPublic(u: string): Promise<boolean> {
  try {
    const p = new URL(u);
    if (p.protocol === "data:" || p.protocol === "blob:") return true;
    if (p.protocol !== "http:" && p.protocol !== "https:") return false;
    const host = p.hostname.replace(/^\[|\]$/g, "");
    const addrs = isIP(host) ? [host] : (await lookup(host, { all: true })).map((x) => x.address);
    return addrs.length > 0 && !addrs.some(privateAddress);
  } catch { return false; }
}

/**
 * Wait until the page stops changing (A.SETTLE), not for a fixed number of milliseconds: first no pending network
 * requests, then a quiet window with no DOM change and fonts loaded. `floor` is the shortest wait, `cap` the longest;
 * when the cap is reached the page was still moving. The answer is the probe's return value, not a window property:
 * a page can define its own window.__kumiSettle and hide the fact that it never settles.
 */
async function settle(pg: { evaluate(e: string): Promise<any>; waitForLoadState?: (s: "networkidle", o?: { timeout?: number }) => Promise<void> }, floor = 2500): Promise<boolean | undefined> {
  await pg.waitForLoadState?.("networkidle", { timeout: 8_000 }).catch(() => {});
  const r = await pg.evaluate(`(${A.SETTLE})(${JSON.stringify({ floor, quiet: 600, cap: 10_000 })})`).catch(() => undefined);
  return typeof r?.quiet === "boolean" ? r.quiet : undefined;
}

export type NodeCheckOpts = { publicOnly?: boolean; deadlineMs?: number; lang?: Lang; width?: number; noMobile?: boolean; noInteract?: boolean; shot?: boolean; sandbox?: boolean; browser?: Browser };

/** target: http(s) URL or a local .html path; sandbox: an uploaded file (fake origin + CSP, public assets only) */
export async function checkPage(target: string, o: NodeCheckOpts = {}): Promise<PageReport> {
  const isUrl = /^https?:\/\//i.test(target);
  const publicOnly = o.publicOnly || process.env.KUMI_URLCHECK_PUBLIC_ONLY === "1";
  if (!isUrl && /^[a-z][a-z0-9+.-]*:/i.test(target) && !/^[a-z]:[\\/]/i.test(target)) throw new CheckError("input", `只检查 http(s) 网页或本机 HTML 文件：${target}`);
  if (!isUrl && publicOnly && !o.sandbox) throw new CheckError("private", "对外开放时不检查本机文件");
  if (isUrl && o.sandbox) throw new CheckError("input", "sandbox 只用于上传的文件");
  if (isUrl && publicOnly && !(await isPublic(target))) throw new CheckError("private", `拒绝检查内网或本机地址（命令行查自己的开发服务器请加 --allow-local）：${target}`);
  const url = isUrl ? target : pathToFileURL(resolve(target)).href;
  const html = o.sandbox ? readFileSync(target, "utf8") : "";
  const browser = o.browser ?? (await launch({ egress: publicOnly || !!o.sandbox }));
  // a page can hang its own main thread (for(;;){}): past the deadline this check's contexts are closed (the whole
  // browser only when it is ours: a browser the caller passed in goes on checking the next page) and the check ends
  // at once, even if closing a frozen page takes a while
  let timedOut = false;
  const contexts = new Set<BrowserContext>();
  let expire: (e: Error) => void = () => {};
  const deadline = new Promise<never>((_, bad) => { expire = bad; });
  const timer = setTimeout(() => {
    timedOut = true;
    if (o.browser) for (const c of contexts) void c.close().catch(() => {});
    else void browser.close().catch(() => {});
    expire(new CheckError("timeout", "检查超时：页面一直没有响应（可能有死循环），已停止"));
  }, o.deadlineMs ?? 240_000);
  try {
    // the first viewport decides whether the page ever settles; the later ones reload a warm page, so they wait
    // for quiet but not for the full floor again
    let first = true;
    const open = async (w: number, h: number, mobile = false): Promise<PageLike> => {
      if (timedOut) throw new CheckError("timeout", "检查超时：页面一直没有响应（可能有死循环），已停止");
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, serviceWorkers: "block" });
      contexts.add(ctx);
      ctx.on("close", () => contexts.delete(ctx));
      const pg = await ctx.newPage();
      if (o.sandbox) {
        await pg.route("**/*", async (r: Route) => {
          const u = r.request().url();
          if (u.split("#")[0] === SANDBOX_URL) return r.fulfill({ status: 200, body: html, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": SANDBOX_CSP } });
          return (await isPublic(u)) ? r.continue() : r.abort();
        });
      } else if (publicOnly) {
        await pg.route("**/*", async (r: Route) => ((await isPublic(r.request().url())) ? r.continue() : r.abort()));
      }
      const resp = await pg.goto(o.sandbox ? SANDBOX_URL : url, { waitUntil: "load", timeout: 60_000 });
      // an error page (404, 500…) is not the page that was asked for: checking it would report the error page's problems
      if (resp && resp.status() >= 400) { await ctx.close().catch(() => {}); throw new CheckError("http", `HTTP ${resp.status()}: ${url}`, resp.status()); }
      // our scripts run in their own JavaScript world: the page cannot patch the functions they call (isolate.ts)
      (pg as { kumiIsolated?: boolean }).kumiIsolated = await isolate(pg as never);
      const quiet = await settle(pg, first ? 2500 : 900);
      first = false;
      const close = pg.close.bind(pg);
      return Object.assign(pg, { kumiSettled: quiet, close: async () => { await close().catch(() => {}); await ctx.close().catch(() => {}); } }) as unknown as PageLike;
    };
    const job = collectPage(open, { url, lang: o.lang, width: o.width, noMobile: o.noMobile, noInteract: o.noInteract, shot: o.shot, axeSource: axeSource(), axeLocale: axeLocale(o.lang) });
    job.catch(() => {});   // after the deadline its rejection ("Target closed") is not news
    return await Promise.race([job, deadline]);
  } catch (e) {
    if (timedOut) throw new CheckError("timeout", "检查超时：页面一直没有响应（可能有死循环），已停止");
    throw e;
  } finally {
    clearTimeout(timer);
    if (!o.browser) await browser.close().catch(() => {});
    else for (const c of contexts) await c.close().catch(() => {});
  }
}

/** run one probe (a function's source) in a page at a viewport; same network policy as checkPage */
export async function scanPage(target: string, width: number, height: number, probe: string, o: { browser?: Browser; sandbox?: boolean } = {}): Promise<any> {
  const html = o.sandbox ? readFileSync(target, "utf8") : "";
  const browser = o.browser ?? (await launch({ egress: !!o.sandbox }));
  try {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: "block" });
    const pg = await ctx.newPage();
    if (o.sandbox) await pg.route("**/*", async (r: Route) => {
      const u = r.request().url();
      if (u.split("#")[0] === SANDBOX_URL) return r.fulfill({ status: 200, body: html, headers: { "content-type": "text/html; charset=utf-8", "content-security-policy": SANDBOX_CSP } });
      return (await isPublic(u)) ? r.continue() : r.abort();
    });
    await pg.goto(o.sandbox ? SANDBOX_URL : pathToFileURL(resolve(target)).href, { waitUntil: "load", timeout: 60_000 });
    (pg as { kumiIsolated?: boolean }).kumiIsolated = await isolate(pg as never);
    await settle(pg, 800);   // the fixer scans the page many times: a shorter floor, same quiet window
    const r = await pg.evaluate(`(${probe})()`);
    await ctx.close();
    return r;
  } finally { if (!o.browser) await browser.close().catch(() => {}); }
}

/**
 * fix a local HTML file: input stays untouched; the fixed copy and its .diff are written next to it
 * (so relative images and styles still load when the copy is checked again)
 */
export async function fixFile(input: string, o: { out?: string; lang?: Lang; sandbox?: boolean; browser?: Browser } = {}) {
  const { fixHtml, fixDiff } = await import("./fix");
  const { writeFileSync } = await import("node:fs");
  const out = o.out ?? input.replace(/(\.html?)$/i, ".fixed$1");
  if (resolve(out) === resolve(input)) throw new Error("输出文件不能和原文件相同（原文件不会被改动）");
  const src = readFileSync(input, "utf8");
  const browser = o.browser ?? (await launch({ egress: !!o.sandbox }));
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; void browser.close().catch(() => {}); }, 600_000);
  try {
    const fileFor = (html: string) => { if (html === src) return input; writeFileSync(out, html); return out; };
    const r = await fixHtml(src, {
      check: (html) => checkPage(fileFor(html), { browser, lang: o.lang, sandbox: o.sandbox }),
      scan: (html, w, h, probe) => scanPage(fileFor(html), w, h, probe, { browser, sandbox: o.sandbox }),
    }, o.lang);
    writeFileSync(out, r.html);
    const diffPath = out.replace(/\.html?$/i, "") + ".diff";
    writeFileSync(diffPath, fixDiff(input.split(/[\\/]/).pop()!, src, r.html, out.split(/[\\/]/).pop()));
    return { ...r, out, diff: diffPath };
  } catch (e) {
    if (timedOut) throw new Error("修复超时：页面一直没有响应，已停止");
    throw e;
  } finally { clearTimeout(timer); if (!o.browser) await browser.close().catch(() => {}); }
}

/* ── a few pages of one site ────────────────────────────────────────────────────────────────────────────────── */
// pages a client looks at before launch, in many languages; pages that are not worth a check (legal, login, cart,
// feeds, files) are left out
const WANT = /about|service|work|portfolio|project|case|contact|pricing|price|plans|team|product|shop|menu|book|faq|blog|careers|uber|über|leistung|kontakt|preise|nosotros|servicios|contacto|precios|propos|tarif|contatti|prezzi|会社|サービス|料金|お問い合わせ|事例|关于|服务|联系|价格|案例/i;
const SKIP = /privacy|terms|cookie|legal|impressum|datenschutz|login|log-in|signin|sign-in|signup|register|account|cart|checkout|basket|logout|wp-admin|wp-login|feed|rss|sitemap|\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|mp3)$|\/tag\/|\/category\/|\/author\/|\/page\/\d/i;

/**
 * pick up to n pages of the site at url (the url itself first): navigation links first, then body, then footer.
 * Only pages on the host the check started on: a site that redirects elsewhere is checked as that one address.
 * Past the deadline (a page that freezes) it gives up looking and returns [url].
 */
export async function discoverPages(url: string, n: number, o: { browser?: Browser; publicOnly?: boolean; deadlineMs?: number } = {}): Promise<string[]> {
  if (n <= 1) return [url];
  const publicOnly = o.publicOnly || process.env.KUMI_URLCHECK_PUBLIC_ONLY === "1";
  if (publicOnly && !(await isPublic(url))) throw new CheckError("private", `拒绝检查内网或本机地址（命令行查自己的开发服务器请加 --allow-local）：${url}`);
  const hostOf = (u: string) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, "").replace(/\.+$/, ""); } catch { return ""; } };
  const home = hostOf(url);
  const browser = o.browser ?? (await launch({ egress: publicOnly }));
  let ctx: BrowserContext | undefined, timedOut = false;
  let expire: () => void = () => {};
  const deadline = new Promise<"late">((done) => { expire = () => done("late"); });
  const timer = setTimeout(() => { timedOut = true; void ctx?.close().catch(() => {}); expire(); }, o.deadlineMs ?? 45_000);
  const look = async (): Promise<string[]> => {
    ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
    if (timedOut) return [url];
    const pg = await ctx.newPage();
    if (publicOnly) await pg.route("**/*", async (r: Route) => ((await isPublic(r.request().url())) ? r.continue() : r.abort()));
    await pg.goto(url, { waitUntil: "load", timeout: 60_000 });
    // a redirect to another site: its pages are not this site's pages
    if (hostOf(pg.url()) !== home) return [url];
    (pg as { kumiIsolated?: boolean }).kumiIsolated = await isolate(pg as never);
    await settle(pg, 1200);
    const links = (await pg.evaluate(`(${A.LINKS})()`)) as { href: string; path: string; text: string; area: number }[];
    const best = new Map<string, number>();
    for (const l of Array.isArray(links) ? links : []) {
      if (!l || typeof l.href !== "string" || typeof l.path !== "string" || hostOf(l.href) !== home || !/^https?:/i.test(l.href)) continue;
      if (SKIP.test(l.path)) continue;
      const depth = l.path.split("/").filter(Boolean).length;
      if (depth > 3) continue;
      const score = (Number(l.area) || 0) * 10 + (WANT.test(l.path + " " + String(l.text ?? "")) ? 20 : 0) - depth * 2;
      best.set(l.href, Math.max(best.get(l.href) ?? -Infinity, score));
    }
    const picked = [...best.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h);
    return [url, ...picked].filter((u, i, a) => a.indexOf(u) === i).slice(0, n);
  };
  try {
    const job = look();
    job.catch(() => {});
    const r = await Promise.race([job, deadline]);
    return r === "late" ? [url] : r;
  } catch (e) {
    if (timedOut) return [url];
    throw e;
  } finally {
    clearTimeout(timer);
    await ctx?.close().catch(() => {});
    if (!o.browser) await browser.close().catch(() => {});
  }
}
