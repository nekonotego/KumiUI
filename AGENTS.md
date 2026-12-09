# AGENTS.md: map for coding agents (Claude Code, Codex, Cursor…)

This file is a table of contents, not a manual. Read the linked doc before touching that area.

## What this repo is
A UI component catalog + an agent that composes pages from it + an editor + a judge.
Pages are JSON specs (`{root, elements, state}`) rendered by json-render; an agent may only use catalog components.

## Before you change anything
1. `npx tsc -p .` must pass.
2. `npm run harness` must exit 0 (no regressions vs `harness/baseline.json`). If you made pages better on purpose, run `npm run harness -- --baseline` and say why in your message.
3. UI changes: `npm run build && (cd dist && python3 -m http.server 4173 &) && npm run harness -- --render` — every page must stay at 0 axe violations.
4. Read `harness/PROGRESS.md` first: it is the hand-off from the last session.

## Where things are
| Area | Code | Doc |
| --- | --- | --- |
| Components | `src/components/*.tsx`, styles `src/components/kumi.css` | `docs/adding-components.md` |
| Component catalog (props schemas, groups) | `src/catalog/defs.ts`, `src/registry.tsx` | same |
| Page recipes (rules-first composer) | `src/engine/recipes.ts` | `docs/architecture.md` |
| Generate pipeline (rules → LLM → check → fix) | `src/engine/pipeline.ts` | `docs/editor-and-pipeline.md` |
| Lint (anti-AI, layout, data) | `src/engine/lint.ts` | `docs/anti-ai.md`, `docs/ai-tells.md` |
| Evaluator (separate judge, rubric, calibration) | `src/engine/evaluator.ts` | this file, "Judging" |
| Metric definitions (optional data layer) | `src/engine/metrics.ts` | `docs/授权与收费.md` |
| Palettes 60/30/10 | `src/theme/palettes.ts` | README "配色" |
| Editor + coach | `src/editor/` | `docs/editor-and-pipeline.md` |
| Server API (Hono: Node / Workers) | `server/app.ts`, `server/store.ts`, `server/schema.sql` | README |
| Data connectors | `server/connectors.ts`, `server/sources.ts` | `docs/proof/README.md` |
| MCP server | `server/mcp.ts` | README |
| A2UI export | `scripts/a2ui.ts`, `src/engine/a2ui.ts` | README |
| Harness | `scripts/harness.ts`, `scripts/harness_render.py` | this file |
| Customer components | `scripts/index-components.ts`, `src/custom/`, env `KUMI_COMPONENTS` | README v0.11 |
| URL checker (any site) | `scripts/check_url.py`, MCP `check_url` | README v0.11 |
| Style presets (material/surface/motion) | `src/theme/surface.ts` | README v0.11 |
| Form write-back | `server/sources.ts` `writeForm`, route `/api/forms/:source/:form` | `kumi.sources.example.json` |
| Public split | `scripts/split-public.mjs` | private docs |
| Paid pack (not in public repo) | `packs/pro/` | `packs/pro/LICENSE.md` |

## Hard rules
- Components take no color/style props. Colors come from CSS vars set by the palette. Never add `style` passthrough.
- No gradients-as-decoration, emoji headings, "一键 / 革命性 / 赋能" copy. The linter will flag them; do not whitelist to pass.
- Every interactive component: keyboard reachable, visible focus, labelled for screen readers. Scroll regions get `tabIndex={0}` + `role="region"` + label.
- Motion respects `prefers-reduced-motion`. Glass/frosted surfaces only on floating layers (nav, overlays, popovers), never on content cards, and must keep 4.5:1 text contrast; fallback when `backdrop-filter` is unsupported or `prefers-reduced-transparency`.
- Secrets live only in `.env` / Worker secrets. Connectors read-only. The browser never sends URLs, headers or queries to the server (no SSRF surface).
- Do not edit `harness/baseline.json` by hand.
- Writes are opt-in twice (declared form + `KUMI_ALLOW_WRITES=1`). Never add a write path that skips either.
- Customer components are read, never modified. Do not "fix" files under a `KUMI_COMPONENTS` folder.

## Judging (how quality is decided)
- Generator and evaluator are separate. The composer never grades its own page.
- Rubric: 主次 hierarchy · 疏密 density · 配色 palette · 文案 copy · 组件 fit · 不像 AI aiTell · 所有人能用 a11y · 数据正确 data. Anchors for 1/3/5 are in `src/engine/evaluator.ts`.
- Rule scores only say "no obvious errors". Near-100 rule scores do not mean a page is good.
- Human verdicts (`judgments` table: decision + reasons + the exact page) are the ground truth. `calibrate()` fits weights and the threshold to them and reports agreement. The LLM judge can only lower a rules score, and sees similar past human verdicts as precedent.
- When the evaluator disagrees with a human, the human wins; add a rule or a rubric anchor that would have caught it, then re-run the harness.

## Adding a component (short version)
1. Component in `src/components/`, register in `src/registry.tsx`, schema in `src/catalog/defs.ts`, gallery copy + demo in `src/views/galleryCopy.ts`.
2. Run the gallery and axe on it. 3. If a recipe should use it, add it in `recipes.ts` and run the harness.

## Commands
`npm run dev` · `npm run build` · `npm run server` (API + UI on :8787) · `npm run mcp` · `npm run harness` · `npx tsx scripts/test/sources.test.mts` · `npx tsx scripts/test/backends.proof.mts`
