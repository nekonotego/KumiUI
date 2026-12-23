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
 * From GitHub Actions (.github/workflows/deploy.yml; CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are set, nobody is
 * there to log in, and nothing may be written back to the repository):
 * - the site address is KUMI_PUBLIC_ORIGIN when the workflow gives one (a domain of your own), otherwise the account's
 *   workers.dev address, asked from Cloudflare; it is passed to every deploy as a variable, wrangler.toml is not touched
 * - BETTER_AUTH_SECRET is generated once, when missing
 * - KUMI_ACCESS_TOKEN (the operator's token) and ANTHROPIC_API_KEY (the model that designs sites) are taken from the
 *   workflow's secrets when given and set on every run, so changing the GitHub secret changes the Worker's. With no
 *   KUMI_ACCESS_TOKEN given, a random one is set once: the site works, and the operator view stays shut until you give one
 * Nothing secret is printed in either mode.
 * The D1 database and its tables already exist (id in wrangler.toml); email stays off until you turn it on there.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const win = process.platform === "win32";
const run = (args, opts = {}) => spawnSync(win ? "npx.cmd" : "npx", ["wrangler", ...args], { encoding: "utf8", shell: win, ...opts });
const step = (s) => console.log(`\n── ${s}`);
const ci = !!process.env.CLOUDFLARE_API_TOKEN;

if (!ci) {
  step("检查 wrangler 登录");
  let who = run(["whoami"]);
  if (!/You are logged in|associated with/i.test(who.stdout + who.stderr)) {
    console.log("还没登录，打开浏览器登录 Cloudflare…");
    if (run(["login"], { stdio: "inherit" }).status !== 0) process.exit(1);
  }
}

// the site's own address, known before the first deploy when Cloudflare can be asked for the account's workers.dev name
const name = (readFileSync("wrangler.toml", "utf8").match(/^name = "([^"]+)"/m) ?? [])[1];
let origin = (process.env.KUMI_PUBLIC_ORIGIN ?? "").trim().replace(/\/$/, "");
if (ci && !origin && process.env.CLOUDFLARE_ACCOUNT_ID) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${process.env.CLOUDFLARE_ACCOUNT_ID}/workers/subdomain`, { headers: { authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}` } }).then((x) => x.json()).catch(() => null);
  if (r?.result?.subdomain) origin = `https://${name}.${r.result.subdomain}.workers.dev`;
}
const withOrigin = () => (ci && origin ? ["--var", `KUMI_PUBLIC_ORIGIN:${origin}`] : []);

step("构建");
if (spawnSync(win ? "npm.cmd" : "npm", ["run", "build"], { stdio: "inherit", shell: win }).status !== 0) process.exit(1);

step("部署");
const d = run(["deploy", ...withOrigin()]);
process.stdout.write(d.stdout); process.stderr.write(d.stderr);
if (d.status !== 0) process.exit(1);
const url = (d.stdout.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) ?? [])[0];

let toml = readFileSync("wrangler.toml", "utf8");
let again = false;
if (ci && !origin && url) { origin = url; again = true; } // Cloudflare did not say the address beforehand: it is in the deploy's output
if (ci && !origin) { console.error("没有得到网站地址：给工作流一个 KUMI_PUBLIC_ORIGIN 变量。"); process.exit(1); }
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
  else if (!have.includes("KUMI_ACCESS_TOKEN")) { put("KUMI_ACCESS_TOKEN", randomBytes(24).toString("base64url")); console.log("运营者口令是随机生成的，没有显示也没有保存：要用运营后台，在 GitHub 仓库的 Secrets 里加一个你自己定的 KUMI_ACCESS_TOKEN，再运行一次。"); }
  if (process.env.ANTHROPIC_API_KEY) put("ANTHROPIC_API_KEY", process.env.ANTHROPIC_API_KEY);
  else console.log("没有给 ANTHROPIC_API_KEY：网站照常能用，登录用户的“AI 设计”不出现。");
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
