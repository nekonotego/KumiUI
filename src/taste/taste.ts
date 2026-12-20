/**
 * Taste profile = the human-set layer. Everything the AI and the rules do is filtered through it.
 *
 *   explicit   what the person set (brand colors, allowed palettes, density, banned components,
 *              rule levels, tone, notes for the AI, escalation threshold)
 *   feedback   every keep/reject decision in the review queue, with reasons
 *   learned    adjustments derived from feedback (see learn.ts) — each one visible and removable
 *
 * Stored in localStorage in the playground; export/import as kumi.taste.json for the CLI (--taste).
 */
import type { Palette } from "../theme/palettes";
import { contrast } from "../theme/palettes";
import { trIn } from "../i18n/ui";
const tr = trIn("data");
import type { Level } from "../kit";

export type Reason = "太挤" | "太空" | "主次不清" | "配色不对" | "文案不对" | "组件不对" | "太像AI" | "很好"; // i18n-skip: stored keys; labels are in views/Review.tsx
export const REASONS: Reason[] = ["太挤", "太空", "主次不清", "配色不对", "文案不对", "组件不对", "太像AI", "很好"]; // i18n-skip

export interface Feedback {
  at: string; // ISO time
  intent: string;
  candidate: string; // variant strategy id, "rules", "llm", "critique"
  palette?: string;
  decision: "keep" | "reject";
  reasons: Reason[];
  note?: string;
}

export interface Learned {
  id: string;
  text: string; // human-readable, shown in the Taste view
  source: string; // which feedback produced it
  effect:
    | { kind: "density"; value: "compact" | "comfortable" }
    | { kind: "maxRows"; value: number }
    | { kind: "avoidPalette"; value: string }
    | { kind: "preferStrategy"; value: string }
    | { kind: "strictAI" }
    | { kind: "note"; value: string };
}

export interface Taste {
  version: 1;
  brand: { enabled: boolean; name: string; dominant: string; secondary: string; accent: string; ink: string; mode: "light" | "mixed" };
  palettes: string[]; // allowed ids for auto choice; empty = all
  density: "auto" | "compact" | "comfortable";
  banned: string[]; // component types never to use
  preferred: string[]; // component types to mention to the AI as preferred
  ruleLevels: Record<string, Level>;
  tone: "plain" | "formal" | "friendly";
  notes: string; // free text guidance for the AI
  threshold: number; // rules → AI escalation score
  maxRows: number;
  feedback: Feedback[];
  learned: Learned[];
  dismissed: string[]; // learned ids the human removed (never re-learn them)
}

export const DEFAULT_TASTE: Taste = {
  version: 1,
  brand: { enabled: false, name: tr("我的品牌"), dominant: "#f4f4f2", secondary: "#24303a", accent: "#2f6f62", ink: "#1b1d1c", mode: "mixed" },
  palettes: [],
  density: "auto",
  banned: [],
  preferred: [],
  ruleLevels: {},
  tone: "plain",
  notes: "",
  threshold: 80,
  maxRows: 7,
  feedback: [],
  learned: [],
  dismissed: [],
};

const KEY = "kumi.taste.v1";
export function loadTaste(): Taste {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    return raw ? { ...DEFAULT_TASTE, ...JSON.parse(raw) } : structuredClone(DEFAULT_TASTE);
  } catch {
    return structuredClone(DEFAULT_TASTE);
  }
}
export function saveTaste(t: Taste) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    /* private mode etc. — the profile still lives in memory */
  }
}

/* ── effective values: explicit settings first, then learned adjustments ── */
export function effective(t: Taste) {
  const learned = t.learned.filter((l) => !t.dismissed.includes(l.id));
  const last = <K extends Learned["effect"]["kind"]>(k: K) => [...learned].reverse().find((l) => l.effect.kind === k)?.effect as Extract<Learned["effect"], { kind: K }> | undefined;
  return {
    density: t.density !== "auto" ? t.density : last("density")?.value ?? "comfortable",
    maxRows: Math.min(t.maxRows, last("maxRows")?.value ?? 99),
    avoidPalettes: learned.filter((l) => l.effect.kind === "avoidPalette").map((l) => (l.effect as any).value as string),
    preferStrategies: learned.filter((l) => l.effect.kind === "preferStrategy").map((l) => (l.effect as any).value as string),
    strictAI: learned.some((l) => l.effect.kind === "strictAI"),
    notes: [t.notes, ...learned.filter((l) => l.effect.kind === "note").map((l) => (l.effect as any).value)].filter(Boolean),
  };
}

/* ── brand palette: three colors in, a full checked 60/30/10 palette out ── */
const hexToRgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c: number[]) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const mix = (a: string, b: string, t: number) => rgbToHex(hexToRgb(a).map((v, i) => v * (1 - t) + hexToRgb(b)[i] * t));
const isDark = (h: string) => {
  const [r, g, b] = hexToRgb(h);
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
};

export function brandPalette(t: Taste): Palette | null {
  if (!t.brand.enabled) return null;
  const b = t.brand;
  const secDark = isDark(b.secondary);
  let accent = b.accent;
  const p: Palette = {
    id: "brand",
    name: tr("{name}（品牌）", { name: b.name }),
    mode: secDark ? "mixed" : "light",
    fits: ["tool", "marketing", "content", "commerce"],
    note: tr("由你设定的三种角色色生成。"),
    dominant: { bg: b.dominant, surface: mix(b.dominant, "#ffffff", 0.6), ink: b.ink },
    secondary: { bg: b.secondary, ink: secDark ? "#f2f2f0" : b.ink, tint: mix(b.secondary, b.dominant, 0.9) },
    accent: { bg: accent, ink: isDark(accent) ? "#ffffff" : "#16181a" },
    semantic: { pos: "#2e6b45", neg: "#a63d2c", warn: "#8a6413" },
    fonts: { display: `"Mona Sans Variable", "Hiragino Sans", "PingFang SC", sans-serif`, ui: `"Mona Sans Variable", "Hiragino Sans", "PingFang SC", sans-serif`, num: `"IBM Plex Mono", ui-monospace, monospace` },
    radius: 5,
  };
  // auto-fix: darken the accent until it reads on the background (non-text 3:1) and carries white text
  for (let i = 0; i < 12 && (contrast(p.accent.ink, p.accent.bg) < 4.5 || contrast(p.accent.bg, p.dominant.bg) < 3); i++) {
    accent = mix(accent, "#000000", 0.08);
    p.accent = { bg: accent, ink: isDark(accent) ? "#ffffff" : "#16181a" };
  }
  return p;
}

/** short text for the AI system prompt */
export function tasteForPrompt(t: Taste): string {
  const e = effective(t);
  const lines = [
    t.banned.length && `Never use these components: ${t.banned.join(", ")}.`,
    t.preferred.length && `Prefer these components when they fit: ${t.preferred.join(", ")}.`,
    `Copy tone: ${t.tone === "plain" ? "plain and specific" : t.tone === "formal" ? "formal, complete sentences, no slang" : "friendly but not cute; no exclamation marks"}.`,
    `At most ${e.maxRows} rows per page; density ${e.density}.`,
    e.strictAI && "The owner has rejected pages for looking AI-made several times: be extra conservative — fewer blocks, no decorative components, no marketing language.",
    e.preferStrategies.length && `The owner tends to prefer layouts like: ${e.preferStrategies.join(", ")}.`,
    ...e.notes.map((n) => `Owner note: ${n}`),
  ].filter(Boolean);
  return lines.length ? `\nOWNER PREFERENCES (set by a human; follow them)\n- ${lines.join("\n- ")}\n` : "";
}
