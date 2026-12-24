/**
 * Accounts (Better Auth), for the public page check: people sign up, get a few free checks a day and their own
 * API keys for connectors. Off unless KUMI_ACCOUNTS=1 and BETTER_AUTH_SECRET is set.
 *
 * What a signed-in visitor can reach is deliberately small: the page check (/api/gate/check, with a daily quota)
 * and their own account and keys (/api/me/*). Projects, connectors, data, models and the editor stay behind the
 * operator's access token.
 *
 *   KUMI_ACCOUNTS=1
 *   BETTER_AUTH_SECRET=<32+ random bytes>      (Worker secret on Cloudflare)
 *   KUMI_PUBLIC_ORIGIN=https://check.example   (the site's address; cookies and origin checks use it)
 *   KUMI_FREE_DAILY=5                          (page checks per account per day)
 *   GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET    (optional: "sign in with GitHub")
 */
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";
import { mcp, requireMcpAuth } from "@better-auth/mcp";
import { linkMail, type Mailer } from "./email";

type Env = Record<string, string | undefined>;
/** the two calls we use (Better Auth's own types depend on the exact options and do not widen) */
export type Auth = { handler(req: Request): Promise<Response>;
  api: { getSession(o: { headers: Headers }): Promise<{ user: { id: string; email: string; name: string }; session: { id: string } } | null>;
    /** throws when the password is not the account's */
    verifyPassword(o: { headers: Headers; body: { password: string } }): Promise<unknown>;
    deleteUser(o: { headers: Headers; body: { password: string } }): Promise<unknown> };
  /** the remote MCP endpoint behind sign-in: `run` gets the account's id when the request carries a token this server
   *  issued for that endpoint, and the id of the assistant it was issued to; otherwise, and when `run` answers null
   *  (the account took that assistant's permission back), the answer is the 401 that tells an MCP client where to sign in */
  mcp(run: (req: Request, userId: string, clientId: string, issuedAt: number) => Promise<Response | null>): (req: Request) => Promise<Response> };

/** where a person signs in for an assistant, and where they say yes or no to it (pages of the app, `src/views/OAuthGate.tsx`) */
export const OAUTH_SIGN_IN = "/sign-in", OAUTH_CONSENT = "/consent";

export const accountsOn = (env: Env, raw: unknown) => env.KUMI_ACCOUNTS === "1" && !!env.BETTER_AUTH_SECRET && (env.BETTER_AUTH_SECRET?.length ?? 0) >= 32 && !!raw;

const cache = new WeakMap<object, Auth>();

/** one Better Auth instance per database handle (Workers create the app per request, the binding is stable) */
export function getAuth(env: Env, raw: object, mail?: Mailer): Auth {
  const hit = cache.get(raw);
  if (hit) return hit;
  const origin = env.KUMI_PUBLIC_ORIGIN;
  const base = origin ?? "http://localhost:8787";
  // the address a person adds as a connector; tokens are issued for it and for nothing else
  const resource = base.replace(/\/$/, "") + "/api/v1/mcp";
  // OAuth is only allowed over https, or on this machine. A server reached by plain http under another name (a box on
  // the office network) keeps its accounts and API keys; assistants just cannot sign people in there.
  const forAssistants = (() => { try { const u = new URL(base); return u.protocol === "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname); } catch { return false; } })();
  const auth = betterAuth({
    database: raw as any,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: base,
    basePath: "/api/auth",
    trustedOrigins: origin ? [origin] : ["http://localhost:8787"],
    // with a real mail provider: confirm the address before the first sign-in, and allow password reset
    emailAndPassword: {
      enabled: true, minPasswordLength: 10, maxPasswordLength: 128, autoSignIn: true,
      requireEmailVerification: !!mail?.real,
      resetPasswordTokenExpiresIn: 60 * 60,
      // "forgot password" is what a person does when someone else may be in: the new password signs every device out
      revokeSessionsOnPasswordReset: true,
      ...(mail?.real ? { sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => { await mail.send(linkMail("reset", user.email, url)); } } : {}),
    },
    emailVerification: mail?.real ? {
      sendOnSignUp: true, autoSignInAfterVerification: true, expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => { await mail.send(linkMail("verify", user.email, url)); },
    } : undefined,
    socialProviders: env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } } : undefined,
    user: { deleteUser: { enabled: true } },
    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
    // brute force: a few sign-in / sign-up attempts per minute per address
    // kept in the database (table rateLimit): in memory they would be per Worker instance, and gone with it
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30, customRules: { "/sign-in/email": { window: 60, max: 5 }, "/sign-up/email": { window: 60, max: 3 }, "/oauth2/register": { window: 3600, max: 10 } } },
    // Sign-in for assistants (Claude, ChatGPT and other MCP clients): this server is the OAuth 2.1 authorization server
    // for its own MCP endpoint. A client registers itself (RFC 7591), which needs nothing fetched from it: the other
    // way, a client metadata document, would have this server fetch an address a stranger names, and it never does that.
    // The jwt plugin signs the access tokens; its own /token route would hand a browser session a token signed with
    // the same key, so it is off.
    // Off over HTTP, because the app has its own routes under /api/me/ that are stricter:
    // /list-sessions and /revoke-session hand the page's script the session tokens of every other device, which the
    // cookie keeps away from script on purpose; /delete-user deletes without a password while the session is a day old.
    // /verify-password answers "is this the password?" thirty times a minute to whoever holds a session: a stolen
    // session would be a way to guess the password. The app asks it only from inside (server/app.ts, /me/delete).
    disabledPaths: [...(forAssistants ? ["/token"] : []), "/list-sessions", "/revoke-session", "/delete-user", "/delete-user/callback", "/verify-password",
      // the same things as the account's own routes do, done without a line in its history: signing every device out,
      // taking an assistant back (and leaving its tokens), changing what an assistant may do
      "/revoke-sessions", "/oauth2/delete-consent", "/oauth2/update-consent"],
    plugins: !forAssistants ? [] : [
      jwt({ disableSettingJwtHeader: true }),
      // allowPublicClientPrelogin: the sign-in page may show the name a client registered under before the person has
      // signed in (only for the request in its address, which this server signed)
      // clientRegistrationDefaultApplicationType "infer": a client that registers an address on the person's own
      // machine (http://localhost:<port>/…, what desktop and command-line clients do) without saying what kind of
      // client it is counts as a native one. The default would call it a web client and refuse it, and the official
      // MCP client never says.
      mcp({ loginPage: OAUTH_SIGN_IN, consentPage: OAUTH_CONSENT, resource, allowDynamicClientRegistration: true, allowUnauthenticatedClientRegistration: true, allowPublicClientPrelogin: true, clientRegistrationDefaultApplicationType: "infer" }),
    ],
    // the client address comes from a header nobody else can set: Cloudflare's own on Workers, and on Node one the
    // server writes from the socket (server/node.ts overwrites whatever the client sent). Never x-forwarded-for.
    advanced: { useSecureCookies: !!origin?.startsWith("https://"), ipAddress: { ipAddressHeaders: [env.KUMI_IP_HEADER ?? "cf-connecting-ip"] } },
    telemetry: { enabled: false },
  });
  const a = auth as unknown as Auth;
  a.mcp = !forAssistants ? () => async () => new Response(JSON.stringify({ error: "invalid_token", error_description: "This tool needs a KumiUI API key (Authorization: Bearer kumi_…)." }), { status: 401, headers: { "content-type": "application/json", "WWW-Authenticate": 'Bearer realm="kumiui", error="invalid_token"' } })
    : (run) => {
      // the same answer a request with no token gets: the client is told where to sign in again
      const again = () => new Response(JSON.stringify({ error: "invalid_token", error_description: "This assistant's permission was taken back, or the token is not one of ours. Sign in again." }),
        { status: 401, headers: { "content-type": "application/json", "www-authenticate": `Bearer error="invalid_token", resource_metadata="${base}/.well-known/oauth-protected-resource/api/v1/mcp"` } });
      return requireMcpAuth(auth as never, async (req, claims) => {
        const who = typeof claims.sub === "string" ? claims.sub : "", client = typeof claims.azp === "string" ? claims.azp : typeof claims.client_id === "string" ? claims.client_id : "";
        return (who && client ? await run(req, who, client, typeof claims.iat === "number" ? claims.iat : 0) : null) ?? again();
      }, { resource });
    };
  cache.set(raw, a);
  return a;
}

/** random API key, shown once; only its hash is stored */
export function newApiKey(): { key: string; prefix: string } {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  const key = "kumi_" + Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return { key, prefix: key.slice(0, 9) };
}
