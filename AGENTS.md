# AGENTS.md: map for coding agents (Claude Code, Codex, Cursor…)

This file is a table of contents, not a manual. Read the linked doc before touching that area.

## What this repo is
A UI component catalog + an agent that composes pages from it + an editor + a judge.
Pages are JSON specs (`{root, elements, state}`) rendered by json-render; an agent may only use catalog components.

## Before you change anything
1. `npx tsc -p .` must pass.
2. `npm run harness` must exit 0 (no regressions vs `harness/baseline.json`). If you made pages better on purpose, run `npm run harness -- --baseline` and say why in your message.
3. UI changes: `npm run test:tokens`, then `npm run build && (cd dist && python3 -m http.server 4173 &) && npm run harness -- --render` — every page must stay at 0 axe violations and 0 off-scale sizes / off-role colors.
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
| Palettes 60/30/10 + text roles | `src/theme/palettes.ts`, `src/theme/tokens.css` | `docs/设计规范.md` |
| Editor + coach | `src/editor/` | `docs/editor-and-pipeline.md` |
| Server API (Hono: Node / Workers) | `server/app.ts`, `server/store.ts`, `server/schema.sql` | README |
| Data connectors | `server/connectors.ts`, `server/sources.ts` | `docs/proof/README.md` |
| MCP server | `server/mcp.ts` | README |
| A2UI export | `scripts/a2ui.ts`, `src/engine/a2ui.ts` | README |
| Harness | `scripts/harness.ts`, `scripts/harness_render.py` | this file |
| Customer components | `scripts/index-components.ts`, `src/custom/`, env `KUMI_COMPONENTS` | README.zh.md v0.11 |
| Page check (any site; runs on Node and on Workers) | `src/check/page/run.ts` (probes in `assets.ts`), Node runner `src/check/page/node.ts`, MCP `check_url` | `docs/检查关卡.md` |
| Auto-fix for HTML | `src/check/page/fix.ts` (parse5 source offsets), `check --fix` | `docs/检查关卡.md` |
| Accounts, API keys, remote MCP | `server/auth.ts`, `server/remote-mcp.ts`, `src/views/AccountPanel.tsx` | `docs/接入.md` |
| Web page check (URL or upload) | `src/views/GateView.tsx`, `/api/gate/check`, runners `server/pages.ts` (Node) and `server/worker-pages.ts` (Workers + Browser Run) | `docs/检查关卡.md` |
| Style presets (material/surface/motion) | `src/theme/surface.ts` | README.zh.md v0.11 |
| Directions (3 whole looks far apart, mix layout × look) | `src/engine/directions.ts`, Studio step 方向 | `docs/路线图.md` (private) |
| Component attack (hostile data × widths, random combinations × presets; `--props` for settings the default demo does not reach; `--palettes`) | `scripts/adv/attack-components.ts`, bench `scripts/adv/lab.html` | `docs/组件敌性分析.md` |
| Own replacements for borrowed controls (Form, Select, Tabs, Input, Switch, Alert) and newer components (CompareTable, Breadcrumb, BookingSlots, RecordHeader, FileList, PeopleList) | `src/components/more.tsx` | `docs/组件敌性分析.md` |
| Form write-back | `server/sources.ts` `writeForm`, route `/api/forms/:source/:form` | `kumi.sources.example.json` |
| Industry packs (scaffold + quality gate) | `scripts/pack/new.mjs`, `scripts/pack/check.ts`, `npm run pack:check -- <id>` | `docs/行业包.md` |
| Agent integrations (Claude Code plugin with Stop-hook gate, Codex, Cursor) | `integrations/`, test `npm run test:gate` | `docs/给AI-agent用.md` |
| Showcase tier (left out of the model's catalog) | `Meta.tier` in `src/catalog/defs.ts`, `getPromptCatalog()` | `docs/给AI-agent用.md` |
| Controls people ask for by name (BulkList, ConfirmAction, Sheet, Menu, ChoiceGroup, RangeSlider, Quantity, SearchBox, Pagination, ProgressBar, CodeInput, TagInput, Rating) | `src/components/controls.tsx`, test `npm run test:controls` (needs the bench on :5180) | `docs/组件覆盖对照.md` |
| Toast, EditableList, Cart, Checkout, Gallery (lightbox); DataTable `sticky` and `detail`; Hero's eleven layouts | `src/components/controls2.tsx`, `table.tsx`, `marketing.tsx` (`HERO_LAYOUTS`) | `docs/组件覆盖对照.md` |
| CohortGrid, Masonry, MentionInput, PasswordField, Tour, UnsavedBar | `src/components/controls3.tsx` | `docs/组件覆盖对照.md` |
| Design brief = a DESIGN.md in the open format (token front matter, the format's section names and order), with options to swap; MCP `design_brief`, `list_palettes` | `src/engine/brief.ts`, tests in `scripts/test/compose.test.mts` | `docs/接入.md` |
| Trade words (no imports; whole words only), hero layout names, browser-only font loading | `src/theme/trades.ts`, `src/catalog/heroLayouts.ts`, `src/theme/fonts.ts` | this file |
| Showcase effects (person-only, see Hard rules) | `src/components/showcase.tsx`, material `clear` in `src/theme/surface.ts` | `docs/组件覆盖对照.md` |
| What the composer reaches by itself: components a request names (`componentsFor`), scenes files / verify / reviews / cart, trade palettes (`setTradePicker`), hero layout by trade | `src/engine/compose.ts`, `recipes.ts`, `src/theme/library.ts`, test `scripts/test/compose.test.mts` (in `npm run test:library`) | this file |
| 480-element gallery, one row each | `scripts/coverage-480.mjs`, `docs/data/lucian-catalog.json` | `docs/480-元素对照.md` |
| Palette library by trade (50 palettes) and type pairings (fonts load on demand) | `src/theme/library.ts` + `library.json`, `src/theme/type.ts`, test `npm run test:library`; rendered sweep of every palette `npx tsx scripts/adv/attack-components.ts --palettes` (bench on :5180) | `docs/组件覆盖对照.md` |
| Design terms → component / style setting / left out and why; MCP `explain_term` | `src/engine/vocab.ts`, doc generated by `npx tsx scripts/vocab-doc.ts` | `docs/术语对照.md` |
| Motion checks on any page (slow feedback, linear, layout properties, hover zoom) | `MOTION` in `src/check/page/assets.ts`, test `npm run test:motion` | `docs/检查关卡.md` |
| Intake: what a request was heard as, the few questions that change the page, a business site built only from the person's facts (pictures beyond the first screen go in a Gallery) | `src/engine/intake.ts`, routed from `compose.ts` | this file, Hard rules |
| Front door (view "home"): ask box, intake panel, wall of example pages, live component tiles; the part below as a spec | `src/views/Start.tsx`, `src/views/homeSpec.ts`, styles "Start" in `src/playground.css` | this file |
| Example photos (CC0) and the sample check result shown on the check page | `public/demo/` (+ `NOTICE.md`), `public/samples/gate-<lang>.json` (the real check run on `examples/business/cafe-bad.html`; regenerate through `/api/gate/check`, never by hand) | `public/demo/NOTICE.md` |
| An account's own saved pages (`/api/me/projects*`, table `user_projects`; 404 for a page that is not theirs; page limit by plan, 1.9 MB each so a page can carry its owner's photos) | `server/app.ts`, `server/store.ts`, `src/views/Projects.tsx` (`base`), test `npm run test:accounts` | `docs/接入.md` |
| Contrast scan of every catalog group in two default palettes (text against the solid colour behind it; under 3:1 fails) | `scripts/adv/contrast-scan.mts`, `npm run test:contrast` (needs the built app on :4173) | this file |
| The finished website as one file (styles, used fonts and pictures inside; no script that runs — a shop page carries only a JSON-LD block with the name, address and phone its owner gave; a "skip to content" link; a form is mailed or left out) and the person's own photos at intake | `src/lib/exportHtml.ts`, button in `src/App.tsx` (page view), photos in `src/views/Start.tsx`, test `npm run test:export` | this file |
| Form inbox (opt-in): what visitors send through a downloaded page's form, kept as text for the account that made the page | `server/app.ts` (`/api/inbox/:key`, `/api/me/inbox*`), tables `form_inbox`, `form_submissions`, `src/views/FormInbox.tsx`, export option `formAction` in `src/lib/exportHtml.ts`, test `npm run test:accounts` (3d) | this file, Hard rules |
| A pasted description sorted into the intake's fields (`factsFromText`: each value is a line of the person's own text), share links without embedded photos (`withoutEmbeddedPictures`), the drawn page checked in the browser after it is generated (`src/lib/pageCheck.ts`) | `src/engine/intake.ts`, `src/lib/share.ts`, `src/lib/pageCheck.ts`, test `npm run test:export` | this file |
| Every check in one run (builds, starts and stops its own two servers) | `scripts/test/all.mjs`, `npm run test:all` (`-- --quick` leaves out audit, attack, language) | this file |
| The page as React code a developer owns (one component, one stylesheet inside one class, no KumiUI at run time, no handlers); the example sites as templates in the shadcn registry format, photos replaced by placeholders | `src/lib/exportReact.ts` (imports nothing from the app), button in `src/App.tsx`, `scripts/registry-build.mts` → `public/r/*.json` (`npm run registry`, after a build; rebuild afterwards so `dist/r` matches), home block `TakeAway` in `src/views/Start.tsx`, test `npm run test:react` (renders inside a foreign project with a hostile stylesheet and compares every element) | README |
| How a shop's public site is set (the block "A shop's public site" at the end of `kumi.css`, all under `.k-site`): display name, hours / address / phone shown once (on the "place" first screen, or else in the when-and-where band; the foot band only when the page does not already end on the form or that band), title beside content, tool panels without their box, price list as lines (headings become columns), pictures edge to edge (`Section tone="wide"`), when-and-where on the ink colour (`tone="band"`), the main action once more in a foot band. Section order follows the trade; a name, hours and address written into the request are read from it; a request is never used as the name. A picture the person ties to something they sell is shown with it (`PictureList`, two or more), and people they list are introduced (`PeopleList`); a clinic introduces its people before its prices | `src/components/kumi.css`, `src/components/marketing.tsx` (Hero `facts`, Section `tone`, Band `actions`), `src/engine/intake.ts` (`businessSite`, `readFacts`, `parseOffers` groups), `packs/store/index.tsx` (StoreLocation `hours`), `src/engine/recipes.ts` (`heroLayoutForImages`) | `docs/全体敌性分析.md` 十一 |
| Type voices: a pairing is more than two font names. It may carry a `voice` (weight, tracking, leading, case, display size, italic lead, spaced labels) and Chinese / Japanese display faces (`cjk`); `typeVars(id, lang)` turns it into the `--display-*`, `--lead-*`, `--label-*` variables the `.k-site` rules read. A name in Chinese or Japanese is set smaller (a character is as wide as it is tall) and breaks between phrases. The face follows the trade the request names (`facesFor`); the picker returns the same palette object for the same request. An example opened from the home page keeps the look it was shown in. A first screen asked for by name is decided inside `businessSite`, before pictures are shared out, and only when the page has the pictures it shows | `src/theme/type.ts`, `src/theme/fonts.ts`, `src/theme/library.ts` (trade picker), `src/theme/palettes.ts` (`paletteVars`), `vite.config.ts` (`woff2Only`), `src/engine/intake.ts` | this file |
| Taste rules from published review lists (“UI 不好看就是 Bug” 21 rules, SlopScan, Vercel web interface guidelines): page-check findings `nested-cards` (a box inside a box), `repeat-text` (a heading three times, a quote twice), `input-zoom` (input text under 16px on phones; fixed by `--fix`), `jargon-copy` (report-speak); the same rules in the model prompt (`ANTI_AI_RULES`); complaints in plain words (“太土”, “高级一点”, “AIっぽい”) → changes, settings and checks (`COMPLAINTS`, answered by MCP `explain_term`); the agent skill’s diagnose-first flow. A place to stay is not asked for opening hours | `src/check/page/assets.ts` (PROBE, MOBILE, MSG), `src/check/i18n/locales/*.json`, `src/check/page/fix.ts`, `src/engine/prompt.ts`, `src/engine/vocab.ts`, `server/mcp.ts`, `integrations/claude-code/kumiui/skills/page-gate/SKILL.md`, test `npm run test:taste` (needs Chrome) | `docs/全体敌性分析.md` 十四 |
| Public split | `scripts/split-public.mjs` | private docs |
| Paid pack (not in public repo) | `packs/pro/` | `packs/pro/LICENSE.md` |

## Hard rules
- A palette's status colours must read at 4.5:1 on its page, card and tint (`checkPalette`), and heat-map cells are tinted no further than `--heat-max` (`heatMax()` in `palettes.ts`). After adding or changing a palette, run the palette sweep.
- The composer never shows figures nobody gave: a component that displays measurements is added empty when a request only names it (`NO_INVENTED_FIGURES` in `compose.ts`), counts on a page come from what the page lists, and an amount to pay is worked out from the cart beside it. A picture layout is only chosen when the person's own pictures came with the request.
- `src/theme/trades.ts`, `src/catalog/heroLayouts.ts` and `src/engine/recipes.ts` are bundled into the command line and the in-page check: they must not import the palette library, a component, or anything that loads CSS or fonts (`src/theme/fonts.ts` is for `App.tsx` only).
- Components take no color/style props. Colors come from CSS vars set by the palette. Never add `style` passthrough.
- Design spec (`docs/设计规范.md`, generated by `npx tsx scripts/design-spec.ts`): font sizes only `var(--fs-xs…2xl)` (tool body 14px, `.k-site` body 16px), plus `var(--fs-3xl)` for the one display line of a public site (a shop's name on its first screen and in the foot band; defined on `.k-site` only); text colors only the roles `--text-1/2/3`, `--text-accent`, `--on-sec-1/2`, `--inv-1/2`, status colors; padding/margin/gap only multiples of 4; reading text ≤ 40 CJK chars per line. `npm run test:tokens` must pass.
- No gradients-as-decoration, emoji headings, "一键 / 革命性 / 赋能" copy. The linter will flag them; do not whitelist to pass.
- The one exception is the showcase tier (`meta.tier: "showcase"`, `src/components/showcase.tsx`, and the `clear` material): gradient headline, glow, magnetic button, cursor ring, scroll reveal, parallax, clear glass. A person may add them; the composer never does (`compose.ts` filters the tier, `getPromptCatalog()` leaves it out), `recommendStyles()` never recommends them, and the page check keeps reporting them on any page. Do not move a showcase effect into a recipe, and do not add a new one without the same guards: real text under a gradient, the system pointer left in place, nothing that moves at the quiet level or under reduced motion, no content that exists only on hover.
- Every interactive component: keyboard reachable, visible focus, labelled for screen readers. Scroll regions get `tabIndex={0}` + `role="region"` + label.
- Motion uses the tokens only: `var(--dur-1/2/3)`, `var(--ease)` (arriving), `var(--ease-exit)` (leaving), `var(--ease-move)` (travelling), distances `--dist-1/2/3`; scale stays within 0.96–1.05 (`npm run test:tokens`). One question decides whether a motion stays: after it moves, does the person know what just happened? If not, remove it.
- Motion respects `prefers-reduced-motion`. Glass/frosted surfaces only on floating layers (nav, overlays, popovers), never on content cards, and must keep 4.5:1 text contrast; fallback when `backdrop-filter` is unsupported or `prefers-reduced-transparency`.
- Every `/api` route goes through the access guard in `server/app.ts` (local-only by default, `KUMI_ACCESS_TOKEN` otherwise); only `/api/status` and the key-checked `/api/v1/*` (incl. the remote MCP `/api/v1/mcp`) are outside it. With `KUMI_ACCOUNTS=1` (accounts, `server/auth.ts`): `/api/auth/*` (Better Auth) is open, and a signed-in session reaches only `/api/gate/check` and `/api/me/*`, with a daily quota. With `KUMI_FORM_INBOX=1` as well (off by default, and nothing without accounts), exactly one more route is outside the guard: `POST /api/inbox/fi_<32 characters>`, where a visitor of a downloaded page sends its form. It only adds a row to an inbox an account created: it reads nothing back, sets no cookie, answers with a fixed page that repeats nothing sent, takes plain form posts of at most 16 KB / 12 fields / 2000 characters a value, 30 a day per inbox and 10 a day per sender address, keeps 500 per inbox, and mails or forwards nothing. Never widen that list or add another exemption, never let the inbox route return stored data, send mail or fetch anything; `npm run test:security` and `npm run test:accounts` must pass.
- Uploaded pages only ever run with `--sandbox` (fake origin + CSP: no fetch/XHR/WebSocket/frames, public-internet assets only). Never load an upload from file:// or fetch a URL on the server's behalf.
- `--fix` never writes over the input file and never changes a page that has no findings (`npm run test:fix`).
- Secrets live only in `.env` / Worker secrets. Connectors read-only and never take URLs, headers or queries from the browser. The one URL the browser may send is the page to check (`/api/gate/check`, behind the guard): public http(s) only, refused by name first and, on Node, by resolved address for every request the page makes; on Workers the browser runs in Cloudflare's network.
- The page check and fixer are one TypeScript implementation (`src/check/page/`) for Node and Workers. Do not add a second one; probes live in `assets.ts`.
- A page that is not the operator's own (uploads, URLs from other people, and every URL the CLI or `batch` is given unless `--allow-local`) runs with `launch({ egress: true })`: every browser connection goes through `src/check/page/egress.ts` (one DNS lookup, public addresses only — covers redirects, WebSockets, rebinding), service workers blocked, and a deadline that closes the browser. Page text never goes into the fix prompt, and ids and class names in a location are cut to 12 characters. `npm run test:attack` must pass.
- "Not a public address" is decided in one place, `src/check/page/addr.ts` (no node imports, so the Worker bundles it too): the gate, the Node request filter and the Worker URL check all call it. Never write a second address test; add the case there, with a row in the table at the top of `scripts/test/attack.test.mts`.
- The check waits for the page to stop changing (`SETTLE` in `assets.ts`: no pending requests, then a quiet window), never for a fixed number of milliseconds — a fixed pause makes the same page pass one run and fail the next. When the page is still moving at the cap, the report says so (`skip.unsettled`). Do not replace it with `waitForTimeout`.
- The example businesses on the home page are made up and say so; their photos are only for our own pages. A customer's page never gets a picture the customer did not give.
- No contact address in the source: the pricing page reads `VITE_PILOT_EMAIL` at build time and hides the button without it.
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
4. Run the component attack on it (`npx vite scripts/adv --config vite.config.ts --port 5180 &` then `npx tsx scripts/adv/attack-components.ts --only YourComponent`): it must survive empty, one-row, 600-row, very long text, huge numbers and half-null data at 1440px and 390px with no crash, no "null/undefined/NaN" on screen, no sideways scroll and no serious axe finding. The attack also feeds the same hostile data to list props (not only datasets). Missing values show as "—" (`txt()` in `lib/data.ts`), missing dates are skipped (`isDateLike()`), keys include the index, and stateful lists keyed by id dedupe with `uniqueBy()`.

## Commands
`npm run test:all` runs everything below in one go. `npm run dev` · `npm run build` · `npm run server` (API + UI on :8787) · `npm run mcp` · `npm run harness` · `npx tsx scripts/test/sources.test.mts` · `npx tsx scripts/test/backends.proof.mts`
