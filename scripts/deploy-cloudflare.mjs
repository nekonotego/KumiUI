#!/usr/bin/env node
/**
 * One-command Cloudflare deploy: npm run deploy:cf
 *
 * On your own computer:
 * 1. checks you are logged in to wrangler (runs `wrangler login` if not)
 * 2. builds, deploys, and reads the site address from wrangler's output
 * 3. writes that address into wrangler.toml as KUMI_PUBLIC_ORIGIN (only if it is still the placeholder)
 * 4. creates the two secrets if they are missing — generated here, piped straight into wrangler, never printed:
 *      BETTER_AUTH_SECRET  (accounts)
 *      KUMI_ACCESS_TOKEN   (operator token for /api/admin/*), also saved to .env.operator so you can use it
 * 5. deploys again so the address takes effect
 *
 * Unattended (Cloudflare's own builds, which run this as the Worker's deploy command on every push to main; or any CI
 * that sets CLOUDFLARE_API_TOKEN): nobody is there to log in, and nothing is written back to the repository.
 * - the public repository's wrangler.toml holds placeholders for the two things that are the operator's own: the D1
 *   database id and the site address. The build gives them as variables, KUMI_D1_ID and KUMI_PUBLIC_ORIGIN; the id is
 *   written into the build's own copy of wrangler.toml, the address is passed to the deploy
 * - BETTER_AUTH_SECRET is generated once, when missing
 * - KUMI_ACCESS_TOKEN (the operator's token) and ANTHROPIC_API_KEY (the model that designs sites) are set from build
 *   secrets of those names when given. Otherwise set them on the Worker itself (dashboard → the Worker → Settings →
 *   Variables and secrets): a value already there is kept. With no KUMI_ACCESS_TOKEN anywhere, a random one is set once:
 *   the site works, and the operator view stays shut until you set one
 * Nothing secret is printed in either mode.
 * The D1 database and its tables already exist (id in wrangler.toml); email stays off until you turn it on there.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const win = process.platform === "win32";
const run = (args, opts = {}) => spawnSync(win ? "npx.cmd" : "npx", ["wrangler", ...args], { encoding: "utf8", shell: win, ...opts });
const step = (s) => console.log(`\n── ${s}`);
const ci = !!process.env.CLOUDFLARE_API_TOKEN || process.env.WORKERS_CI === "1";

if (!ci) {
  step("检查 wrangler 登录");
  let who = run(["whoami"]);
  if (!/You are logged in|associated with/i.test(who.stdout + who.stderr)) {
    console.log("还没登录，打开浏览器登录 Cloudflare…");
    if (run(["login"], { stdio: "inherit" }).status !== 0) process.exit(1);
  }
}

// the site's own address: wrangler.toml's, unless the build names another
const inToml = (readFileSync("wrangler.toml", "utf8").match(/^KUMI_PUBLIC_ORIGIN = "([^"]+)"/m) ?? [])[1] ?? "";
const named = (process.env.KUMI_PUBLIC_ORIGIN ?? "").trim().replace(/\/$/, "");
let origin = named || (/REPLACE/.test(inToml) ? "" : inToml);
const withOrigin = () => (ci && origin && origin !== inToml ? ["--var", `KUMI_PUBLIC_ORIGIN:${origin}`] : []);
// the database: the public repository's wrangler.toml does not say which, the build does
if (ci && /database_id = "REPLACE/.test(readFileSync("wrangler.toml", "utf8"))) {
  const id = (process.env.KUMI_D1_ID ?? "").trim();
  if (!/^[0-9a-f-]{36}$/.test(id)) { console.error("wrangler.toml 里没有 D1 数据库的 id：给构建一个 KUMI_D1_ID 变量（数据库 kumiui 的 id）。"); process.exit(1); }
  writeFileSync("wrangler.toml", readFileSync("wrangler.toml", "utf8").replace(/database_id = "[^"]*"/, `database_id = "${id}"`));
}

// what this code writes must have a place in the live database: a push with a missing column would succeed, and lose
// those writes until somebody looks. Stops here when it has not (a first deploy, with no address yet, has nothing to ask)
if (origin) {
  step("对照线上数据库");
  if (spawnSync(win ? "npx.cmd" : "npx", ["tsx", "scripts/schema-check.ts", origin], { stdio: "inherit", shell: win }).status !== 0) process.exit(1);
}

step("构建");
if (spawnSync(win ? "npm.cmd" : "npm", ["run", "build"], { stdio: "inherit", shell: win }).status !== 0) process.exit(1);

step("部署");
const d = run(["deploy", ...withOrigin()]);
process.stdout.write(d.stdout); process.stderr.write(d.stderr);
if (d.status !== 0) process.exit(1);
const url = (d.stdout.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) ?? [])[0];

let toml = readFileSync("wrangler.toml", "utf8");
let again = false;
if (ci && !origin && url) { origin = url; again = true; } // wrangler.toml still holds the placeholder: the address is in the deploy's output
if (ci && !origin) { console.error("没有得到网站地址：在 wrangler.toml 里写上 KUMI_PUBLIC_ORIGIN。"); process.exit(1); }
if (!ci && url && /KUMI_PUBLIC_ORIGIN = "https:\/\/kumiui\.REPLACE/.test(toml)) {
  toml = toml.replace(/KUMI_PUBLIC_ORIGIN = "[^"]*"/, `KUMI_PUBLIC_ORIGIN = "${url}"`);
  writeFileSync("wrangler.toml", toml);
  console.log(`网站地址写进了 wrangler.toml：${url}`);
  again = true;
}

step("密钥");
const list = run(["secret", "list", "--format", "json"]);
let have = [];
try { have = JSON.parse(list.stdout).map((s) => s.name); } catch { /* first deploy: none yet */ }
const put = (name, value) => {
  const r = run(["secret", "put", name], { input: value });
  if (r.status !== 0) { console.error(`${name} 没设成功：\n${r.stderr}`); process.exit(1); }
  console.log(`${name} 已设置（没有显示内容）`);
};
if (!have.includes("BETTER_AUTH_SECRET")) put("BETTER_AUTH_SECRET", randomBytes(32).toString("base64"));
else console.log("BETTER_AUTH_SECRET 已经有了");
if (ci) {
  if (process.env.KUMI_ACCESS_TOKEN) put("KUMI_ACCESS_TOKEN", process.env.KUMI_ACCESS_TOKEN);
  else if (!have.includes("KUMI_ACCESS_TOKEN")) { put("KUMI_ACCESS_TOKEN", randomBytes(24).toString("base64url")); console.log("运营者口令是随机生成的，没有显示也没有保存：要用运营后台，在 Cloudflare 控制台这个 Worker 的 Settings → Variables and secrets 里把 KUMI_ACCESS_TOKEN 改成你自己定的。"); }
  if (process.env.ANTHROPIC_API_KEY) put("ANTHROPIC_API_KEY", process.env.ANTHROPIC_API_KEY);
  else if (!have.includes("ANTHROPIC_API_KEY")) console.log("没有 ANTHROPIC_API_KEY：网站照常能用，登录用户的“AI 设计”不出现。");
} else if (!have.includes("KUMI_ACCESS_TOKEN")) {
  const token = randomBytes(24).toString("base64url");
  put("KUMI_ACCESS_TOKEN", token);
  writeFileSync(".env.operator", `# 运营者口令：调用 /api/admin/* 时放在 Authorization: Bearer 后面。不要提交、不要发给别人。\nKUMI_ACCESS_TOKEN=${token}\n`);
  console.log("运营者口令存在 .env.operator（已被 .gitignore 忽略）");
} else console.log("KUMI_ACCESS_TOKEN 已经有了" + (existsSync(".env.operator") ? "（见 .env.operator）" : ""));

if (again) { step("用新地址再部署一次"); if (run(["deploy", ...withOrigin()], { stdio: "inherit" }).status !== 0) process.exit(1); }

// the site answers, and says it has accounts: the one check that the deploy is the product and not an empty Worker
if (ci) {
  step("确认网站在回答");
  let st = null;
  for (let i = 0; i < 10 && !st; i++) { st = await fetch(origin + "/api/status").then((x) => (x.ok ? x.json() : null)).catch(() => null); if (!st) await new Promise((r) => setTimeout(r, 3000)); }
  if (!st?.accounts) { console.error(`${origin}/api/status 没有给出预期的回答。`); process.exit(1); }
  console.log(`${origin} 在线：账号已开，模型${st.ready ? "已接" : "未接"}。`);
}

console.log(`\n完成。${ci ? `打开 ${origin}` : url ? `打开 ${url}` : ""}\n邮件还没开：要开的话见 docs/接入.md「部署方」。`);
