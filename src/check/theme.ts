/**
 * One look for everything a person reads from the check: the client report (report.ts toHTML) and the bookmark
 * panel (page/bookmarklet.ts). Teal is the brand and only marks actions and links; red / amber / slate / green
 * only mark severity, and every severity also has a shape, so it reads in greyscale print and without colour.
 * Text on a brand-coloured fill is --k-on-brand: white on the dark teal, near-black on the light teal of dark mode.
 */
export const SHAPE = { error: "●", warn: "▲", note: "○", ok: "✓" } as const;

export const THEME_CSS = `
:root, :host { --k-page:#F6F5F1; --k-card:#FFFFFF; --k-line:#E2E0DA; --k-head:#F0EEE8; --k-t1:#1B1D1C; --k-t2:#444644; --k-t3:#606261;
  --k-brand:#1F5F5B; --k-brand-hover:#184B48; --k-brand-tint:#E3EEEC; --k-on-brand:#FFFFFF;
  --k-err:#B42318; --k-err-tint:#FEF3F2; --k-err-line:#FDA29B; --k-warn:#8A5A00; --k-warn-tint:#FFF8E6; --k-warn-line:#F5C66B;
  --k-note:#475467; --k-note-tint:#F2F4F7; --k-note-line:#D0D5DD; --k-ok:#1E6B43; --k-ok-tint:#ECF7F0; --k-ok-line:#9BD3B0;
  --k-font: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Hiragino Sans", "PingFang SC", "Noto Sans CJK SC", "Noto Sans Arabic", sans-serif;
  --k-mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
@media (prefers-color-scheme: dark) { :root, :host { --k-page:#161A19; --k-card:#1D2221; --k-line:#2E3533; --k-head:#222827; --k-t1:#E8EAE9; --k-t2:#A9AEAC; --k-t3:#8C9290;
  --k-brand:#5FB3AC; --k-brand-hover:#7CC4BE; --k-brand-tint:#1F3432; --k-on-brand:#0E1F1E; --k-err:#F97066; --k-err-tint:#2A1A19; --k-err-line:#7A2E27;
  --k-warn:#F5B74A; --k-warn-tint:#2A2316; --k-warn-line:#6B5320; --k-note:#A9AEAC; --k-note-tint:#222827; --k-note-line:#3A4240; --k-ok:#6FCF97; --k-ok-tint:#17271E; --k-ok-line:#2D5A3F; } }
.k-verdict { border:1px solid var(--k-note-line); background:var(--k-note-tint); color:var(--k-t1); border-radius:8px; padding:16px 20px; margin:0; }
.k-verdict b { display:block; font-size:20px; line-height:1.3; } .k-verdict i { font-style:normal; }
.k-verdict.no { border-color:var(--k-err-line); background:var(--k-err-tint); } .k-verdict.no b { color:var(--k-err); }
.k-verdict.warn { border-color:var(--k-warn-line); background:var(--k-warn-tint); } .k-verdict.warn b { color:var(--k-warn); }
.k-verdict.ok { border-color:var(--k-ok-line); background:var(--k-ok-tint); } .k-verdict.ok b { color:var(--k-ok); }
.k-verdict span { display:block; margin-top:4px; color:var(--k-t2); font-size:14px; }
.k-lv { font-weight:600; white-space:nowrap; } .k-lv i { font-style:normal; margin-inline-end:4px; }
.k-lv.error { color:var(--k-err); } .k-lv.warn { color:var(--k-warn); } .k-lv.note { color:var(--k-note); }
.k-f { background:var(--k-card); border:1px solid var(--k-line); border-inline-start:4px solid var(--k-note-line); border-radius:8px; padding:12px 16px; margin:0 0 8px; break-inside:avoid; }
.k-f.error { border-inline-start-color:var(--k-err); } .k-f.warn { border-inline-start-color:var(--k-warn); }
.k-f h3 { font-size:16px; line-height:1.45; margin:4px 0; color:var(--k-t1); font-weight:600; }
.k-f p { margin:4px 0 0; color:var(--k-t2); font-size:14px; line-height:1.55; hyphens:auto; overflow-wrap:anywhere; }
.k-f .k-meta { display:flex; flex-wrap:wrap; gap:4px 12px; align-items:baseline; font-size:12px; color:var(--k-t3); }
.k-where { font-family:var(--k-mono); font-size:12px; background:var(--k-head); color:var(--k-t2); border-radius:4px; padding:0 4px; overflow-wrap:anywhere; direction:ltr; unicode-bidi:isolate; }
`;
