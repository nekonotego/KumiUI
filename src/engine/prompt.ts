/**
 * System prompt for the LLM agent = json-render's catalog prompt
 * + KumiUI layout rules + anti-AI rules + a profile of the user's data
 * (field names and kinds only — raw rows never go to the model).
 */
import { getPromptCatalog } from "../catalog";
import { profileAll, suggestComponents, type Row } from "./infer";

export const LAYOUT_RULES = [
  "Root is a Page (one screen) or a Shell whose children are Pages; each Page under a Shell gets visible: {\"$state\": \"/ui/page\", \"eq\": <nav value>}.",
  "Page children are Row elements only. A Row's `spans` has one number per child and sums to exactly 12.",
  "Width shows importance: main view 7-8 columns, supporting view 4-5. Use 4/4/4 only for items that are truly equal.",
  "Order a page top-down: FilterBar (if data has dates or many rows) → StatGroup (2-4 numbers) → main chart/board + one supporting block → detail table.",
  "Data components read rows from state /data/<source>. Use only dataset and field names listed under DATA. Never invent fields or numbers.",
  "Never wrap data components in Panel. Panel is only for form controls.",
  "At most 7 Rows per Page. Split into more Pages (via Shell) when a product needs more.",
];

export const ANTI_AI_RULES = [
  "Copy is plain and specific: short noun-phrase titles ('支出去向', not '智能洞察中心'). No slogans, no marketing adjectives, no exclamation marks, no emoji.", // i18n-skip
  "No filler: no welcome banners, tips, or descriptions that restate the title. Every block must answer a question the user has.",
  "No decorative KPIs: at most 4 numbers in a StatGroup, each computed from data. Never invent trends like '+12.5%'.",
  "At most one primary action per Page. Secondary actions are plain.",
  "Prefer one strong table over many small cards. Repetition of the same block type more than 3 times means the page lacks a focus.",
  "Badges only for statuses that change, at most 3 per page. Alerts only for real conditions.",
  "You cannot set colors, fonts, shadows or radii — the design system owns them. Do not try to describe visuals in text either.",
];

export function buildSystemPrompt(datasets: Record<string, Row[]>): string {
  const base = getPromptCatalog().prompt({ customRules: [...LAYOUT_RULES, ...ANTI_AI_RULES] });
  const profiles = profileAll(datasets);
  const data = profiles
    .map((p) => {
      const fields = p.fields.map((f) => `    - ${f.name}: ${f.kind}${f.signed ? " (signed)" : ""}${f.values ? ` values=[${f.values.join(", ")}]` : ""}`).join("\n");
      const hints = suggestComponents(p).map((s) => `    - ${s.component}: ${s.why}`).join("\n");
      return `  ${p.name} (${p.rows} rows)\n  fields:\n${fields}\n  fits:\n${hints}`;
    })
    .join("\n\n");
  return `${base}\n\nDATA (available at state /data/<name>; do not output the data itself)\n${data}\n`;
}

export function buildUserPrompt(intent: string, repair?: string): string {
  return repair
    ? `${intent}\n\nYour previous spec failed the design check. Fix every issue below and output the full spec again:\n${repair}`
    : intent;
}
