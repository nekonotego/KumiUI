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
import { linkMail, type Mailer } from "./email";

type Env = Record<string, string | undefined>;
/** the two calls we use (Better Auth's own types depend on the exact options and do not widen) */
export type Auth = { handler(req: Request): Promise<Response>; api: { getSession(o: { headers: Headers }): Promise<{ user: { id: string; email: string; name: string } } | null> } };

export const accountsOn = (env: Env, raw: unknown) => env.KUMI_ACCOUNTS === "1" && !!env.BETTER_AUTH_SECRET && (env.BETTER_AUTH_SECRET?.length ?? 0) >= 32 && !!raw;

const cache = new WeakMap<object, Auth>();

/** one Better Auth instance per database handle (Workers create the app per request, the binding is stable) */
export function getAuth(env: Env, raw: object, mail?: Mailer): Auth {
  const hit = cache.get(raw);
  if (hit) return hit;
  const origin = env.KUMI_PUBLIC_ORIGIN;
  const auth = betterAuth({
    database: raw as any,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: origin ?? "http://localhost:8787",
    basePath: "/api/auth",
    trustedOrigins: origin ? [origin] : ["http://localhost:8787"],
    // with a real mail provider: confirm the address before the first sign-in, and allow password reset
    emailAndPassword: {
      enabled: true, minPasswordLength: 10, maxPasswordLength: 128, autoSignIn: true,
      requireEmailVerification: !!mail?.real,
      resetPasswordTokenExpiresIn: 60 * 60,
      ...(mail?.real ? { sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => { await mail.send(linkMail("reset", user.email, url)); } } : {}),
    },
    emailVerification: mail?.real ? {
      sendOnSignUp: true, autoSignInAfterVerification: true, expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => { await mail.send(linkMail("verify", user.email, url)); },
    } : undefined,
    socialProviders: env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } } : undefined,
    session: { expiresIn: 60 * 60 * 24 * 14, updateAge: 60 * 60 * 24 },
    // brute force: a few sign-in / sign-up attempts per minute per address
    rateLimit: { enabled: true, window: 60, max: 30, customRules: { "/sign-in/email": { window: 60, max: 5 }, "/sign-up/email": { window: 60, max: 3 } } },
    // the client address comes from a header nobody else can set: Cloudflare's own on Workers, and on Node one the
    // server writes from the socket (server/node.ts overwrites whatever the client sent). Never x-forwarded-for.
    advanced: { useSecureCookies: !!origin?.startsWith("https://"), ipAddress: { ipAddressHeaders: [env.KUMI_IP_HEADER ?? "cf-connecting-ip"] } },
    telemetry: { enabled: false },
  });
  const a = auth as unknown as Auth;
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
