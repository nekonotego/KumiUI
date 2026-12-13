/**
 * Outgoing mail (account verification, password reset). Three ways, first one available wins:
 *   1. Cloudflare Email Service: a `send_email` binding named EMAIL in wrangler.toml (Workers Paid for any recipient)
 *   2. Resend: RESEND_API_KEY (works anywhere, free tier 100 a day)
 *   3. nothing configured: on a local server the message is printed to the console (development only);
 *      accounts then skip email verification, and password reset is unavailable
 * MAIL_FROM sets the sender ("KumiUI <noreply@your-domain>"); the domain must be set up with the provider.
 */
export type Mail = { to: string; subject: string; text: string; html: string };
export type Mailer = { send(m: Mail): Promise<void>; real: boolean };

type Env = Record<string, any>;

export function mailer(env: Env): Mailer {
  const from = String(env.MAIL_FROM ?? "KumiUI <noreply@example.com>");
  const m = /^(.*)<([^>]+)>\s*$/.exec(from);
  const fromName = (m?.[1] ?? "KumiUI").trim().replace(/^"|"$/g, "") || "KumiUI";
  const fromEmail = (m?.[2] ?? from).trim();
  if (env.EMAIL && typeof env.EMAIL.send === "function") {
    return { real: true, send: async (x) => { await env.EMAIL.send({ to: x.to, from: { email: fromEmail, name: fromName }, subject: x.subject, text: x.text, html: x.html }); } };
  }
  if (env.RESEND_API_KEY) {
    return {
      real: true,
      send: async (x) => {
        const r = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
          body: JSON.stringify({ from: `${fromName} <${fromEmail}>`, to: [x.to], subject: x.subject, text: x.text, html: x.html }),
        });
        if (!r.ok) throw new Error(`邮件没发出去（Resend ${r.status}）`); // i18n-skip: operator log (Better Auth logs it)
      },
    };
  }
  return { real: false, send: async (x) => { if (env.KUMI_LOCAL === "1") console.log(`\n[mail → ${x.to}] ${x.subject}\n${x.text}\n`); } };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** a plain message with one link, in Chinese and English (accounts have no language setting yet) */
export function linkMail(kind: "verify" | "reset", to: string, url: string): Mail {
  // i18n-skip-start: the mail is already Chinese + English; accounts have no language, so it stays as it is
  const t = kind === "verify"
    ? { subject: "确认你的邮箱 / Confirm your email · KumiUI", zh: "点下面的链接确认邮箱，确认后就能开始检查页面。", en: "Open the link below to confirm your email and start checking pages.", btn: "确认邮箱 / Confirm email" }
    : { subject: "重设密码 / Reset your password · KumiUI", zh: "点下面的链接设置新密码。链接一小时内有效；不是你本人操作的话，忽略这封邮件即可。", en: "Open the link below to set a new password. It works for one hour; if you did not ask for this, ignore this email.", btn: "设置新密码 / Set a new password" };
  // i18n-skip-end
  return {
    to,
    subject: t.subject,
    text: `${t.zh}\n${t.en}\n\n${url}\n`,
    html: `<!doctype html><html lang="zh"><body style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.6;color:#1c1917;max-width:560px;margin:0 auto;padding:24px">
<p>${esc(t.zh)}</p><p lang="en">${esc(t.en)}</p>
<p><a href="${esc(url)}" style="display:inline-block;padding:10px 16px;background:#1d4f4a;color:#fff;text-decoration:none;border-radius:6px">${esc(t.btn)}</a></p>
<p style="font-size:13px;color:#57534e">${esc(url)}</p></body></html>`,
  };
}
