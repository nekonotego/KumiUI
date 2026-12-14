#!/usr/bin/env node
/**
 * One-command Cloudflare deploy: npm run deploy:cf
 *
 * 1. checks you are logged in to wrangler (runs `wrangler login` if not)
 * 2. builds, deploys, and reads the site address from wrangler's output
 * 3. writes that address into wrangler.toml as KUMI_PUBLIC_ORIGIN (only if it is still the placeholder)
 * 4. creates the two secrets if they are missing — generated here, piped straight into wrangler, never printed:
 *      BETTER_AUTH_SECRET  (accounts)
 *      KUMI_ACCESS_TOKEN   (operator token for /api/admin/*), also saved to .env.operator so you can use it
 * 5. deploys again so the address takes effect
 * The D1 database and its tables already exist (id in wrangler.toml); email stays off until you turn it on there.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const win = process.platform === "win32";
const run = (args, opts = {}) => spawnSync(win ? "npx.cmd" : "npx", ["wrangler", ...args], { encoding: "utf8", shell: win, ...opts });
const step = (s) => console.log(`\n── ${s}`);

step("检查 wrangler 登录");
let who = run(["whoami"]);
if (!/You are logged in|associated with/i.test(who.stdout + who.stderr)) {
  console.log("还没登录，打开浏览器登录 Cloudflare…");
  if (run(["login"], { stdio: "inherit" }).status !== 0) process.exit(1);
}

step("构建");
if (spawnSync(win ? "npm.cmd" : "npm", ["run", "build"], { stdio: "inherit", shell: win }).status !== 0) process.exit(1);

step("部署");
const d = run(["deploy"]);
process.stdout.write(d.stdout); process.stderr.write(d.stderr);
if (d.status !== 0) process.exit(1);
const url = (d.stdout.match(/https:\/\/[a-z0-9.-]+\.workers\.dev/i) ?? [])[0];

let toml = readFileSync("wrangler.toml", "utf8");
let again = false;
if (url && /KUMI_PUBLIC_ORIGIN = "https:\/\/kumiui\.REPLACE/.test(toml)) {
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
if (!have.includes("KUMI_ACCESS_TOKEN")) {
  const token = randomBytes(24).toString("base64url");
  put("KUMI_ACCESS_TOKEN", token);
  writeFileSync(".env.operator", `# 运营者口令：调用 /api/admin/* 时放在 Authorization: Bearer 后面。不要提交、不要发给别人。\nKUMI_ACCESS_TOKEN=${token}\n`);
  console.log("运营者口令存在 .env.operator（已被 .gitignore 忽略）");
} else console.log("KUMI_ACCESS_TOKEN 已经有了" + (existsSync(".env.operator") ? "（见 .env.operator）" : ""));

if (again) { step("用新地址再部署一次"); if (run(["deploy"], { stdio: "inherit" }).status !== 0) process.exit(1); }

console.log(`\n完成。${url ? `打开 ${url}` : ""}\n邮件还没开：要开的话见 docs/接入.md「部署方」。`);
