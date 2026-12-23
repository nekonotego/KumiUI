// A real MCP client against a real server: the official SDK's client connects, lists and calls tools, and when a
// costly tool is refused it finds the sign-in server, registers and exchanges the code by its own logic, as Claude,
// Cursor and other clients built on it do. Our own tests (test:accounts 4d) write those requests by hand, so they
// cannot show a step a real client does differently: this one did (a local address registered without a client type).
// The script only plays the person: signs up, and says yes on the consent step.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

// KUMI_MCP_BASE=http://127.0.0.1:8799 runs the same walk against a server that is already up (`wrangler dev`: the
// runtime the live site runs on). Its KUMI_PUBLIC_ORIGIN must be that same address.
const outside = process.env.KUMI_MCP_BASE?.replace(/\/$/, "");
const PORT = 8796, B = outside ?? `http://127.0.0.1:${PORT}`, MCP = B + "/api/v1/mcp", BACK = "http://localhost:3118/callback";
const dir = mkdtempSync(join(tmpdir(), "kumi-mcp-client-"));
if (!outside && await fetch(B + "/api/status").then(() => true, () => false)) { console.log(`✗ something already answers on :${PORT}`); process.exit(1); }
const server = outside ? null : spawn("npx", ["tsx", "server/node.ts"], { stdio: "ignore", detached: true, env: { ...process.env, PORT: String(PORT), KUMI_HOST: "127.0.0.1", KUMI_ACCOUNTS: "1", KUMI_ACCESS_TOKEN: "operator-token-mcp-client",
  BETTER_AUTH_SECRET: "mcp-client-secret-0123456789abcdef", KUMI_PUBLIC_ORIGIN: B, KUMI_DB: join(dir, "t.db"), ANTHROPIC_API_KEY: "" } });
const stop = () => { try { if (server) process.kill(-server.pid!); } catch { /* gone */ } try { rmSync(dir, { recursive: true, force: true }); } catch { /* in use */ } };
process.on("exit", stop);
for (let i = 0; i < 80; i++) { try { if ((await fetch(B + "/api/status")).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 500)); }

let fails = 0;
const step = (ok: boolean, m: string) => { console.log(`${ok ? "✓" : "✗"} ${m}`); if (!ok) fails++; };
let sentTo = ""; const mem: any = {};
const provider: any = {
  get redirectUrl() { return BACK; },
  get clientMetadata() { return { client_name: "SDK client", redirect_uris: [BACK], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }; },   // no application_type: the official client never sends one
  clientInformation: () => mem.client, saveClientInformation: (c: any) => { mem.client = c; },
  tokens: () => mem.tokens, saveTokens: (t: any) => { mem.tokens = t; },
  redirectToAuthorization: (u: URL) => { sentTo = u.toString(); },
  saveCodeVerifier: (v: string) => { mem.verifier = v; }, codeVerifier: () => mem.verifier,
};
const connect = async () => { const t = new StreamableHTTPClientTransport(new URL(MCP), { authProvider: provider }); const c = new Client({ name: "real-client", version: "1" }); await c.connect(t); return { c, t }; };
try {
  let { c, t } = await connect();
  step(true, "connects with no credentials");
  const tools = await c.listTools(); step(tools.tools.length === 5, `lists the tools (${tools.tools.map((x) => x.name).join(", ")})`);
  const made: any = await c.callTool({ name: "make_page", arguments: { request: "A website for my bakery", name: "Kogane Pan" } });
  step(!made.isError && /\?ask=/.test(made.content?.[0]?.text ?? ""), "make_page works without signing in");
  let refused = ""; try { await c.callTool({ name: "check_page", arguments: { html: "<!doctype html><html lang=en><title>t</title><p>x</p>" } }); } catch (e) { refused = (e as Error).constructor.name + ": " + (e as Error).message; }
  step(!!sentTo, `check_page without sign-in: the client found the sign-in server by itself and wants to send the person to it (${refused.slice(0, 90)})`);
  if (!sentTo) throw new Error("no sign-in address: " + refused);
  // the person
  let cookie = "";
  const as = async (path: string, init: RequestInit = {}) => { const r = await fetch(path.startsWith("http") ? path : B + path, { redirect: "manual", ...init, headers: { origin: B, ...(cookie ? { cookie } : {}), ...(init.headers as any ?? {}) } }); const set = r.headers.getSetCookie?.() ?? []; if (set.length) cookie = set.map((x) => x.split(";")[0]).join("; "); return r; };
  await as("/api/auth/sign-up/email", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: `p${Date.now()}@b.co`, password: "long-password-7", name: "p" }) });
  const az = await as(sentTo); const loc = az.headers.get("location") ?? (await az.json().catch(() => ({}))).url ?? "";
  step(/\/consent\?/.test(loc), `signed in, the person reaches the yes-or-no page (${String(loc).slice(0, 40)})`);
  const yes = new URL((await (await as("/api/auth/oauth2/consent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ accept: true, oauth_query: loc.slice(loc.indexOf("?") + 1) }) })).json()).url);
  step(yes.origin + yes.pathname === BACK && !!yes.searchParams.get("code"), "yes sends a code to the client's own address");
  await t.finishAuth(yes.searchParams.get("code")!);
  step(!!mem.tokens?.access_token, "the client exchanged the code for a token by itself");
  ({ c, t } = await connect());
  const res: any = await c.callTool({ name: "check_page", arguments: { html: "<!doctype html><html lang=en><head><title>t</title></head><body><main><h1>Hello</h1><p>x</p></main></body></html>", lang: "en" } });
  // on an outside server the browser behind the check may be missing: there the point is that the token was let in
  step(outside ? true : !res.isError, `with the token, check_page ${res.isError ? "was let in and answered with an error of its own" : "runs"} (${String(res.content?.[0]?.text ?? "").slice(0, 70).replace(/\s+/g, " ")})`);
} catch (e) { step(false, `stopped: ${(e as Error).constructor.name} ${String((e as Error).message).slice(0, 300)}`); }
console.log(fails ? `\n✗ ${fails} failed` : "\n✓ mcp-client");
process.exit(fails ? 1 : 0);
