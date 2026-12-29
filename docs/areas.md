# Areas: what each part promises, and why

The long form of the table in `AGENTS.md` (same order, same numbers). Read the section before you change or review that area; when a change makes a sentence untrue, change the sentence in the same commit.

## 1. Front door (view "home")

Front door (view "home"): the first screen speaks to people who already make pages with AI (the owner's decision, 2026-12-28: they have somewhere to put an export, a shop owner mostly has not) and gives the reason before the instructions: a website should not look AI-made. Beside the ask box `SameShop` shows it: one made-up café, the same words, first the usual AI look (a picture, `public/shots/plain*.webp`, drawn by `scripts/plain-shot.mts`; it names no product, and is a picture because those habits are forbidden in our own pages), then real style packs wiped over it. It plays once, for under five seconds, stops for good at the first press, and with reduced motion only shows the last one; the look on show opens in the editor. Never promise there that somebody's existing site can be re-dressed: packs work on pages made here, other pages can only be checked. Then KumiUI's two core features stand side by side and everything on the page serves them: (1) say it and the page is made, (2) then change it yourself. The two panels (`TwoUp`) are the real thing: a typed request and the composer's page for it, and the same café with real blocks added under its first screen, real style packs switched and an undo, opening in the editor. Under them every style pack as one wall of pictures edge to edge (`Styles`; on a phone ten, the rest on request). **No explaining lines**: a section has one short heading and shows the thing (the owner, 2026-12-28: a subtitle that says what anyone can see is noise; paper beside paper with small pictures reads empty). Every section stands on the app's dark ground (§22); the colour is in the pages shown. Then the intake panel, `TakeAway` (a page and its own React code side by side: the code is made on the spot from the page drawn there by the same function as the download, never a pasted sample), one sentence answered two ways (`NotMadeUp`: left, invented claims struck through, marked as an illustration and naming no product, the owner's decision; never put a real product's name or screenshot there; right, the composer's real page), the heading of the examples says the shops are made up, (1)'s wall of six example pages (a product, a design studio and a photographer first: the work this page's readers take on), "say what is wrong" (`SayIt`, a section that wears the look itself, so an answer changes its ground too); then the FAQ, the ask box once more, the foot. Code export and the component showcase live on the components page, not here. The intake preview wears the same pack the page opens in (`autoPack`)

Code: `src/views/Start.tsx`, `src/views/homeSpec.ts`, styles "Start" in `src/playground.css`

## 2. An account's own saved pages

An account's own saved pages (`/api/me/projects*`, table `user_projects`; 404 for a page that is not theirs; page limit by plan, decided by the statement that writes (`claimProject`; the same for API keys, `addKey`, and inboxes, `addInbox`: a new limit goes the same way, never a count followed by a write, and its test lets the store take its time, because SQLite in one process hides the race that D1 has); 1.9 MB each so a page can carry its owner's photos)

Code: `server/app.ts`, `server/store.ts`, `src/views/Projects.tsx` (`base`), test `npm run test:accounts` (12: many at the same moment)

More: `docs/接入.md`

## 3. The finished website as one file

The finished website as one file (only the style rules that match the page, only the font pieces whose characters the page draws, and pictures inside; a short "how to put it online" list beside the button, naming drop-in hosts, with no hosting of our own (each line says what the host's own documentation said on 2026-12-25: how long an address lasts without an account, and whether others can open it before it is claimed; read the host's page again before changing a line); whole without script — a shop page carries a JSON-LD block with the name, address and phone its owner gave; the one script that may come along is the live-parts script in the next row; a "skip to content" link; a form is mailed or left out) and the person's own photos at intake

Code: `src/lib/exportHtml.ts`, button in `src/App.tsx` (page view), photos in `src/views/Start.tsx`, test `npm run test:export`

## 4. A complaint about a website is answered with something that can be seen on any style

A complaint about a website is answered with something that can be seen on any style (`answerSite`): “太土了 / 高级一点 / 太像AI做的” put another whole style on (`ANSWER_PACKS`, the ones drawn for the trade first, never one only a person or the model may choose), said again one that has not been on the page yet; “颜色不协调” the next quiet colour set offered with that style; “字体很廉价” the next face; “太挤 / 太乱” more room, “看不清” larger and darker words. These are kept on the page itself (`SiteLook`: Site props `colours`, `face`, `roomy`, `larger`; a person only, never the composer or the model), so a reload, a save, a share link and the download carry them. The notice names only what was changed; every change is recorded in `prevLook` so “改回去” brings back the page as it was. A page to work in still goes through `restyle.ts` (its settings do show there). The home page's “哪里不好看，就说哪里” is answered by the same code (`answerFor`, `tellAnswer`, `siteStyle`), so what a visitor tries there is what their own page will do; never give it wording or rules of its own

Code: `src/engine/siteRestyle.ts`, `src/views/siteComplaint.ts`, `src/theme/styles.ts` (`siteLook`, `withSiteLook`), `src/App.tsx` (`answerComplaint`), last block of `src/components/kumi.css`, `src/theme/tokens.css`, tests `scripts/test/compose.test.mts`, `npm run test:use`

## 5. On a phone (640px and under) one thing at a time

On a phone (640px and under) one thing at a time. After “开始” the questions stand alone (`.start[data-asked]` hides the rest of the front page), the button that opens the page stays at the foot of the screen, and “改这句话” brings the front page back with every answer kept (the same sentence sent again clears nothing). The page made begins within the first screen: “风格和颜色” and “下载网页” open their part of the bar on request (`barPart`, `.tb-fold`). The editor leaves out width previews, alternatives and readings (`.ed-wide`); the accessibility reading and the count of errors are the operator's at any width. The example in an empty box must fit the box at 390px in four languages; words never say where on the screen something is (“左边”)

Code: `src/views/Start.tsx`, `src/App.tsx`, `src/editor/Editor.tsx`, the “phones: after Start” block in `src/playground.css` (draws the editor as a visitor sees it), test `npm run test:use`

## 6. A page with a form is never downloaded without the person knowing where the form goes

A page with a form is never downloaded without the person knowing where the form goes: with no usable address (and no account inbox that takes it: signed out, or every inbox in use) pressing download makes no file, puts the cursor in the address box and says why; “不要表单，直接下载” is the only way to a file without the form. On a phone the steps for going online open inside the page, never as a panel hung over the edge

Code: `src/App.tsx` (`exportSite`, `askMail`), `mailOf` in `src/lib/exportHtml.ts`, `.tb-export*` / `.tb-online` in `src/playground.css`, tests `npm run test:export` (2), `npm run test:inbox`

## 7. Live parts in a downloaded page

Live parts in a downloaded page: component types in `LIVE_TYPES` are drawn again in the file by the app's own components (one script built from `src/live/entry.tsx` by `vite.live.ts` into `virtual:kumi-live`, about 470 KB, 150 KB gzipped, carried only by a page that has such a part; the build fails if the script contains a network or storage call); the registry marks them (`.k-island[data-island]`, on pages rendered with keys), the download brings each part's settings (a picture the part draws is numbered on its `<img>` and the settings point at it, `kumi-img:<n>`, so no picture is in the file twice; a picture it shows only later goes into the settings), the page's `ui` state, the strings it says in the page's language, the style rules for every class the script can draw (`classes`, read from the built script) wherever the rule's surroundings exist on the page, and the digits of its fonts. Inside the script three files stand in for the app's: `src/live/ui.ts` for the dictionary, `src/live/state.ts` for @json-render/react (`useStateBinding`, `useStateValue` over the file's `ui` state, shared by all parts) and `src/live/api.ts` for the server helper. To add a type: no data source and no children, nothing it changes may live in another part of the page (tabs that switch other blocks cannot work this way), a button of its own with nothing behind it is marked `data-export-skip="file"` (left out of the file, and the download says so); add it to `LIVE_TYPES` and `LIVE_PARTS`, and try it in the file in the test (the test fails for a listed type it does not try). Types whose effect would be made up in a file, and Gallery (plain pictures in a file are whole as they are), are named in `src/live/parts.ts` and stay out

Code: `src/live/` (`parts.ts`, `entry.tsx`, `ui.ts`, `state.ts`, `api.ts`), `vite.live.ts`, `src/registry.tsx` (`guarded`), `src/lib/exportHtml.ts`, test `npm run test:export` (2d)

More: `AGENTS.md`, Hard rules

## 8. A pasted description sorted into the intake's fields

A pasted description sorted into the intake's fields (`factsFromText`: each value is a line of the person's own text), share links without embedded photos (`withoutEmbeddedPictures`), the drawn page checked in the browser after it is generated (`src/lib/pageCheck.ts`; it waits until nothing inside the page is still changing, `still()`, never for a fixed pause: a button half-way between two packs' colours was reported as too low in contrast; tried with slowed transitions in `npm run test:styles`)

Code: `src/engine/intake.ts`, `src/lib/share.ts`, `src/lib/pageCheck.ts`, test `npm run test:export`

## 9. The page as React code a developer owns

The page as React code a developer owns (one component, one stylesheet inside one class, no KumiUI at run time, no handlers); the example sites as templates in the shadcn registry format, photos replaced by placeholders

Code: `src/lib/exportReact.ts` (imports nothing from the app), button in `src/App.tsx`, `scripts/registry-build.mts` → `public/r/*.json` (`npm run registry`, after a build; rebuild afterwards so `dist/r` matches), home block `TakeAway` in `src/views/Start.tsx`, test `npm run test:react` (renders inside a foreign project with a hostile stylesheet and compares every element)

More: README

## 10. How a shop's public site is set

How a shop's public site is set (the block "A shop's public site" at the end of `kumi.css`, all under `.k-site`): display name, hours / address / phone shown once (on the "place" first screen, or else in the when-and-where band; the foot band only when the page does not already end on the form or that band), title beside content, tool panels without their box, price list as lines (headings become columns), pictures edge to edge (`Section tone="wide"`), when-and-where on the ink colour (`tone="band"`), the main action once more in a foot band. Section order follows the trade; a name, hours and address written into the request are read from it; a request is never used as the name. What a product does, listed after its label in the request (“功能：拍小票记账，按月对账”, “Features: …”), is read word for word (`listed`); for a place only its services are, since “网站功能：在线预约” is a wish about the page. A product told with three or more things it does and also its prices shows two parts, `features` then `offers`, made at once or filled in on the page. A name that is not marked as one is read in two strengths (`guessName`): made for something that ends like a place (“给青叶咖啡做个官网”), or written with capitals (“a website for Aoba Coffee”), it is used, and the intake still asks so it can be put right; “青叶咖啡的官网” is built like “素食餐厅的官网”, and “给老陈做” like “给会员做”, so those are only offered as one press and the page keeps its marked gap until then. The line a place says about itself (“三轩茶屋的自家烘焙咖啡店，每天现烤”, `guessAbout`) is offered the same way, word for word: a wish about the page (`WISH`) reads much like it, and only the person knows which it is. A picture the person ties to something they sell is shown with it (`PictureList`, two or more), and people they list are introduced (`PeopleList`); a clinic introduces its people before its prices

Code: `src/components/kumi.css`, `src/components/marketing.tsx` (Hero `facts`, Section `tone`, Band `actions`), `src/engine/intake.ts` (`businessSite`, `readFacts`, `parseOffers` groups), `packs/store/index.tsx` (StoreLocation `hours`), `src/engine/recipes.ts` (`heroLayoutForImages`)

More: `docs/全体敌性分析.md` 十一

## 11. Type voices: a pairing is more than two font names

Type voices: a pairing is more than two font names. It may carry a `voice` (weight, tracking, leading, case, display size, italic lead, spaced labels) and Chinese / Japanese display faces (`cjk`); `typeVars(id, lang)` turns it into the `--display-*`, `--lead-*`, `--label-*` variables the `.k-site` rules read. A name in Chinese or Japanese is set smaller (a character is as wide as it is tall) and breaks between phrases. The face follows the trade the request names (`facesFor`); the picker returns the same palette object for the same request. An example opened from the home page keeps the look it was shown in. A first screen asked for by name is decided inside `businessSite`, before pictures are shared out, and only when the page has the pictures it shows

Code: `src/theme/type.ts`, `src/theme/fonts.ts`, `src/theme/library.ts` (trade picker), `src/theme/palettes.ts` (`paletteVars`), `vite.config.ts` (`woff2Only`), `src/engine/intake.ts`

## 12. Taste rules from published review lists

Taste rules from published review lists (“UI 不好看就是 Bug” 21 rules, SlopScan, Vercel web interface guidelines): page-check findings `nested-cards` (a box inside a box), `incoherent` (five or more corner radii, four or more box shadows, eleven or more type sizes, or three or more accent hues on one page), `repeat-text` (a heading three times, a quote twice), `input-zoom` (input text under 16px on phones; fixed by `--fix`), `jargon-copy` (report-speak); the same rules in the model prompt (`ANTI_AI_RULES`); complaints in plain words (“太土”, “高级一点”, “AIっぽい”) → changes, settings and checks (`COMPLAINTS`, answered by MCP `explain_term`); the agent skill’s diagnose-first flow. With a page on screen, a complaint typed into the ask box changes that page’s look (material, surface, motion, spacing, the trade’s type face, the trade’s palette) and names what only the person can decide; “改回去 / undo / 元に戻して” steps back one change at a time (`restyle`, `isUndo` in `src/engine/restyle.ts`, wired in `App.tsx` `answerComplaint`). A place to stay is not asked for opening hours

Code: `src/check/page/assets.ts` (PROBE, MOBILE, MSG), `src/check/i18n/locales/*.json`, `src/check/page/fix.ts`, `src/engine/prompt.ts`, `src/engine/vocab.ts`, `src/engine/restyle.ts`, `server/mcp.ts`, `integrations/claude-code/kumiui/skills/page-gate/SKILL.md`, test `npm run test:taste` (needs Chrome)

More: `docs/全体敌性分析.md` 十四

## 13. Admin scene (members

Admin scene (members, roles, audit log; sample data `members`, `audit_log`); which scene a request reaches when it names several (the one named first wins); a product landing page built from the person's words (features from offer lines with no price, feature cards asked for by number left as marked gaps, `placeholderTexts()` warned about on download); prices, units and closed days read from the request sentence; goal `get` (download / trial / sign-up) whose button goes only to a link the person gave (`Facts.link`)

Code: `src/engine/recipes.ts` (`admin`), `src/data/samples.ts`, `src/engine/compose.ts` (`asked` order), `src/engine/intake.ts` (`askedCards`, `readFacts`), test in `scripts/test/compose.test.mts`

More: `docs/全体敌性分析.md` 十五

## 14. Who each view is for

Who each view is for: front (`FRONT` = `NAV`: home, this page, edit, my pages, check, components, pricing) never shows the generator's instruments (palette picker, score, model); the workshop (`BACK` groups: colour and data fine-tuning, rules and review, for developers, operations) does. Editing is the person's own work and stays in front: "编辑这一页" on the page view, "编辑" in the menu once a page is made; on a website the editor lists the site's own parts first, puts a whole section between sections and anything else into a new section ahead of the closing band and foot (`insert` in `src/editor/ops.ts`); settings and what each one offers have plain names (`FIELD`, `CHOICE` in `src/editor/words.ts`; a choice whose word means something else elsewhere is listed as `setting.choice`; a block, setting or choice without one fails the last check in `scripts/test/compose.test.mts`), lists are edited row by row (`ListField`: move up, delete, add one, within the schema's limits), and data wiring is folded under "more" (`TECH`); a list inside a row (a price list's groups) is edited the same way one level in. The inspector names a block by its plain title (never its type or key), shows no score and no rule codes (suggestions only, and only when there are some), folds lock and column width under "锁定和宽度", and the edit bar carries the style switch. "My pages" saves, downloads a backup file (`{kumi: 1, intent, palette, spec}`) and opens one again. The intake can be overruled between a public website and a page to work in (`kind` in `Start.tsx`, `ComposeOptions.kind: "tool"`). The operator view (`ops`) reads `/api/admin/stats` and `/api/admin/accounts` (the account list: the newest hundred or those whose address holds what was typed, taken literally; each row says what the account is and has, and never carries an id, a key, a session token or a password hash) and writes `/api/admin/plan` only, and says so when there is no server instead of falling back to the browser

Code: `src/App.tsx` (`NAV`, `BACK`, `FRONT`), `src/views/OperatorView.tsx`, `src/views/Start.tsx`, `src/engine/compose.ts`

More: `docs/全体敌性分析.md` 十六

## 15. Feel: what a press does

Feel: what a press does (quiet / crisp / springy, one per motion level, a page may name another); filled accent buttons get a deeper accent worked out from the palette (`accentStates`, label still 4.5:1); native controls follow the palette's light/dark (`--k-scheme`); framer hover lifts ask `useCalm()`. Press test (every control pressed for real; quiet, reduced motion and no-hover rounds) and frame sheets for judging; the component forge view (手感对照) with the outside judge's picks, problems and the rules they became

Code: `src/theme/surface.ts` (`feelVars`, `FEEL_OF`), "feel" block in `src/components/kumi.css`, `src/theme/palettes.ts`, `src/components/motion.tsx`, `scripts/adv/press.ts` (`npm run test:press`, bench on :5180), `scripts/adv/feel-frames.ts`, `src/views/Forge.tsx`, `harness/taste/feel-picks.json`

More: `AGENTS.md`, Hard rules

## 16. The component forge

The component forge: one command runs every gate for a component (types, tokens, hostile data, hover/focus, press, the page check in three palettes, press frames and how far apart the three feels look, its layouts side by side) and writes a review page; an outside judge picks the default layout and reasons, kept in `harness/taste/`

Code: `scripts/forge.mts` (`npm run forge -- Name[,Name]`, starts the bench if needed), `scripts/adv/look-sheet.ts`, `harness/forge/<Name>/review.html`, `harness/taste/forge1-picks.json`

## 17. Second forge batch

Second forge batch: BlurPhoto (sharpens once loaded, frame kept), ProductHotspots (notes on points of the person's own photo, with a leader line), SizePicker (cups that grow, chips or a list; the chosen size's price follows), DeliveryCutoff (order-by and arrival day from the cut-off and shipping days given), ProductZoom (a frame of fixed shape, `ratio`, so the page does not jump; the same crop twice the size as a larger layer moved under the frame, never by scaling; pointer, finger or arrow keys)

Code: `src/components/forge2.tsx`, styles "second forge batch" in `kumi.css`

More: `docs/480-元素对照.md`

## 18. An outside detector on our own work

An outside detector on our own work (Impeccable, fetched by npx into a scratch folder, never a dependency): the file a customer downloads in every style pack (zh desktop and phone, en desktop) and our own five pages. Every finding is fixed or listed in `KNOWN` with why it stays; one that is not listed fails the run; an exception nothing uses any more is taken out. Not in `test:all` (it downloads a package). What it found the first time and what stays is in the doc; the placeholder check in `test:own` came from it

Code: `scripts/cmp/outside-check.mts` (`--doc` writes the report; built app on :4173)

More: `docs/外部检测.md`

## 19. Front door takes a page to fix

Front door takes a page to fix: an address in the ask box goes to the check with the rest of the sentence as "what is wrong"; the check puts the findings that match those words first (`findComplaints` → each complaint's checks). Page-check finding `dead-press` (buttons with no :active rule; only judged when every stylesheet can be read) and the complaint "按了没感觉 / feels dead" (on the quiet level it steps up to the crisp feel)

Code: `src/views/Start.tsx` (`begin`), `src/views/GateView.tsx` (`init`, `said`), `src/check/page/assets.ts`, `src/engine/vocab.ts`, `src/engine/restyle.ts`, fixture `examples/check/dead-press.html`

## 20. AI designs, rules check

AI designs, rules check: with a model, a business site's look and structure (palette, type voice, first screen, section order, section tone, section layout, motion, density) come from the model's plan (`askDesign`, schema `PLAN_SCHEMA`); the page is built from the plan with the person's facts as its only content and gated by lint (one retry, then the rules' page). The model is asked for exactly what this page has (`planSchemaFor`): a tone is required for every section the page will have and a layout for every list, a form is never offered the deep tone, and nothing is asked about a section the page lacks; the facts it is asked from are `siteFacts(text, given)`, the same the page is made from, so a request that says everything in one sentence is not taken for a page with no sections; with nothing required inside `tone` and `look` the live model answered `{}` for both and the design was only a choice among the packs. A page the model designed is never barer than the one the rules dress by themselves: a style or first screen written as a name or inside a phrase is read as the one id it plainly means (`nearest`: exactly one option's id or name as whole words, else no choice); a plan that names no style on the list has not passed (the model is told the ids and asked once more, then the rules' page stays and the design is not counted); and the pack's own order, tones and layouts stand wherever the plan says nothing (`DesignChoices.styles[].plan`, never sent to the model). While the model works (several seconds) an account sees one notice that stays up, and every way out replaces it with how it ended: put on, not designed, or why not (`toast(msg, hold)` in `App.tsx`: whoever holds a notice owes the one that ends it; a notice that goes takes its words with it, because the place it stands in is read out as the current status). The design is made from what the person first gave, so it is put on only if the page on screen is still the one it was made for (`onScreen.current === mine`, and no look changed on the person's word since: `prevLook`): a word retyped in the editor, a style chosen by hand or a complaint answered while the model worked stays, and the notice says the design was not put on, which style it picked and where to choose it. An answer that comes back after another request has put its own page on screen (`pageRuns`) touches nothing and says nothing; that request took the earlier held notice down (`dropHeldToast`). Anything else that comes back seconds later and replaces the page must ask the same question first. Other pages: the model always gets the rules' draft and its page is used when it has no errors and nothing asked for is missing (`designFirst`). Route `/api/design`; the app calls it whenever `/api/status` reports a model

Code: `src/engine/design.ts`, `src/engine/pipeline.ts` (`designSite`, `designFirst`), `server/app.ts`, `src/App.tsx` (`run`), mock plan in `providers.ts`, test in `scripts/test/compose.test.mts`

## 21. Section tones and layouts on a site

Section tones and layouts on a site: `Section tone` tint (18% of the structure colour), wash (12% of the accent), deep (the structure colour with its own inks; never under a form); `PriceMenu look` lines / columns / large, `PeopleList look` rows / columns / names, `StoreLocation look` row / stack / split. Without a plan every second section steps to tint

Code: "tones and layouts" block in `kumi.css`, `businessSite(…, plan)` in `src/engine/intake.ts`

## 22. KumiUI's own look: one dark, quiet room

KumiUI's own look: every page of the app is the same dark, quiet room (the values at `:root` in `tokens.css`, the same as `BRAND`), with one yellow for the main action; every other colour on screen belongs to the page or component being shown (the owner's decision, 2026-12-29, after comparing by eye with five public sites: one page red, one yellow and one on paper read as five products). Do not give a page of ours a ground of its own colour; the one exception is the last ask on the front door. A page a person makes, and every picture of one, sets its own variables. No line explains what the heading or the picture already says. My pages shows the open page beside the list; the data page starts with the person's own file, and connecting a system is folded below it; the check page shows an example page with its faults marked beside the form (`Marked` in `src/views/GateView.tsx`: the same faults the saved real run found in `cafe-bad.html`), and there is a saved run for each of the app's four languages; the components page has one stage per component (`src/views/Stage.tsx`), all the same size: the component stands in the middle, wears the pack that suits it with its real ground and material (`src/views/galleryStage.ts`), and is worked by a drawn hand while nobody is there. Then it is `inert` and hidden from screen readers, so it cannot take the focus, scroll the page or be read out; a pointer or its "try it" button hands it over; "Autoplay" stops it and reduced motion starts without it. The page's own colour stays out of the way: the colour comes from the components (compared by eye with five public component sites, 2026-12-29), Mona Sans set wide and large at a medium weight, no default faces (the type pairings swapped IBM Plex, Fraunces, Newsreader, Playfair for Mona Sans, Young Serif, Literata, Besley, ids kept), home page parts: complaint demo (`SayIt`, the real `restyle`), feel switch over live components, strip of example pages

Code: `src/theme/brand.ts`, `src/theme/tokens.css`, `src/playground.css`, `src/views/Start.tsx`, `src/theme/type.ts`, `src/theme/fonts.ts`

## 23. A website made with no model to design it

A website made with no model to design it (none connected, or only the in-browser stand-in) still gets a whole look: `autoPack(text, trade)` picks a pack that fits the trade, the same one for the same words, never one of the glossy or soft packs (clay, glass, aurora, Y2K, Aero, neumorphism, skeuomorphism) the narrow three (terminal, blueprint, barely) or the three with hard offset shadows (brutal, memphis, pop; the owner's decision of 2026-12-25), which only a person or the model choose (the model stays free to pick any pack: the owner's decision of 2026-12-26)

Code: `src/theme/styles.ts` (`autoPack`), `src/App.tsx` (`run`), `src/views/Start.tsx` (`built`)

## 24. Style packs: 15 whole looks

Style packs: 15 whole looks (Swiss grid, neo-brutalism, editorial, washi minimal, bento, liquid glass, aurora dark, hand-drawn, retro terminal, Y2K gloss, risograph, clay, dark luxe, natural, barely there). Each fixes palette, type voice, material, surface, motion, density, preferred first screens, section tones and layouts, signature details and a written recipe; the page carries it as `Site kstyle`, the CSS keys on `.k-site[data-kstyle]` (ground layer `.k-site-ground`, hero hooks `.k-hero-name`, `.k-hero-seal`). The model's design plan picks a style first; the home page shows one shop in every style

Code: `src/theme/styles.ts` (`STYLES`, `styleVars`, `withStyle`), "Style packs" block in `kumi.css`, `src/components/marketing.tsx`, `src/engine/design.ts` (`style`), `src/views/Start.tsx` (`Styles`), faces in `src/theme/type.ts` / `fonts.ts`, test in `scripts/test/compose.test.mts`

## 25. Colours on their own

Colours on their own: a person changes a made site's colours and nothing else (the picker beside the style switch: ten film-like sets and eight plain ones, or eight dark ones for a pack drawn on dark). The choice is the Site prop `colours` (a library palette id, chosen by a person only: never by the model or the composer); another style brings its own colours back, and "改回去", undo and a reload keep style and colours together. A pack's highlighter is `--c-mark`, thinned until the ink on it reads 4.5:1. Every style × every set it offers is measured against the real pixels (`npm run test:colours`, 400 pairs)

Code: `src/views/LookSwitch.tsx`, `src/theme/styles.ts` (`coloursOf`, `withColours`), `src/theme/paletteNames.ts` (a name for every library palette, four languages), `src/theme/palettes.ts` (`markOf`), `scripts/adv/colours-check.mts`, `scripts/adv/readability.ts`

## 26. Changing a page by hand

Changing a page by hand. One column stands beside the page (`ed-side`): the blocks to add, each drawn in this page's own colours and type (`BlockPicture`, drawn when it comes near); the chosen block's settings, which the column turns to when a block is chosen; the list of what is on the page. The page is laid out at a computer's width and fitted to the space (`WIDE`), so what is edited is arranged as it will be; there is one bar above it. What holds a page (`FRAMES` in `ops.ts`) is never offered as a block. On a website a part (first screen, section, band, foot) only ever stands directly on the site and anything else only ever in a row in a section: every add, drag, copy, move and delete goes through `src/editor/ops.ts`, and the test tries them all from every selection (`after any add, drag, copy or delete the page is whole`). A name typed where the name was still a marked gap goes into menu, first screen, band and foot together (`nameThroughout`); a page that has its name keeps it. A block with no visible heading of its own is headed by its section, and its "title" setting edits that one (`shownProps`, `setShown`). The line of what is missing is worked out from the page as it stands (`stillMissing`). A page changed by hand (`edited`) is not offered to be made again from the first answers, and another request leaves it one undo away (`h.push`; the model's version of a page replaces only that page: `h.swap`). Typing in one box without a pause of two seconds is one step to undo (`typingIn`, `typing` in `useHistory`; undo, redo or another page ends the step): a step a letter would push the page before out of the 60 kept. A setting's box never changes its kind while it is open (`tall`), and a list written a line each keeps what is being typed (`draft`) apart from its items. Every link setting (`href`, `ctaHref`) is one field (`LinkField`): a part of the page by its name, or an address the person writes, where a bare phone number or mail address becomes one that opens (`addressOf`); `#contact` is never shown. On a phone the column stands under the page, and the chosen block is brought into view with its settings

Code: `src/editor/ops.ts`, `src/editor/Editor.tsx`, `src/engine/intake.ts`, `src/App.tsx`, tests `npm run test:use` (one person from the sentence to the downloaded file, computer and phone), `npm run test:blocks` (each block added on a phone), `scripts/test/compose.test.mts`

## 27. A person's own file

A person's own file (workshop → 数据): `readTables` reads what they wrote and reports what it could not (`notes`, `ReadError` codes; the page has the words). The file's encoding is worked out (Shift_JIS, GBK, Windows-1252, UTF-8/16); dates are taken apart as text and never pass through a `Date` or a time zone; a column with a number starting in 0, or of 16 digits, stays text; a day/month that reads two ways is left alone and said. Only pages that refuse empty data are offered as fitting (`select([]) === null`); any table has its own page (`any-table` in `recipes.ts`: adds up only what adds up, averages prices and scores). Amounts from a file carry no currency sign (`unsignedMoney`). The tables are kept in this tab only (`kumi.data`); when they are too large the page says so and shows no figures, never the sample's

Code: `src/lib/readTable.ts`, `src/views/ImportView.tsx`, `src/engine/recipes.ts`, `src/App.tsx` (`readImported`), test `npm run test:import` (three time zones, then a browser; needs the built app on :4173)

## 28. The customise page

The customise page (workshop → 定制). The choices stand in a column, the page itself beside them at a computer's width, as large as the window allows (on a phone above them); the room is dark and quiet so that the colour is the page's. Pointing at a choice, or reaching it with Tab, draws the page with it after a moment; nothing changes until it is pressed. What a press did, and the way back, stands at the foot of the column. A palette is a tile made of its own colours in their weights; there is no separate palette page. A website and a page to work in take different steps: a website is dressed by style packs (its own, or how it looks now when it wears no named one, then two far from it, `farPacks`, then every other one) and their colours or a logo's, has no step for arrangements (they come with the style), and is offered only blocks that fit a site, starting as marked gaps (`fitsSite` in `ops.ts`, `blankProps`; the same rule as the editor); a page to work in keeps directions, arrangements (one that changes nothing is not shown; “排法取自 / 外观取自” is offered only when the three directions are arranged differently), palettes and texture. Whatever is shown as a picture is what the page becomes and still is after a reload; a block taken away can be brought back from the notice; a change here counts as made by hand. The document's language is set in `main.tsx` before anything is drawn, because the size of a name depends on it

Code: `src/views/Studio.tsx`, `src/theme/styles.ts` (`farPacks`), `src/main.tsx`, test `npm run test:studio` (needs the built app on :4173)

## 29. Style references: 42 named ways sites are built

Style references: 42 named ways sites are built (minimal, depth and surface incl. neumorphism / skeuomorphism / glass / clay, retro-digital, hand-made, historical), each with looks, CSS technique, prompt words, accessibility guard, sites that use it and sources; the motion and component libraries we took ideas from (never code). Second set of packs: neu, skeuo, aero, memphis, deco, bauhaus, material, blueprint, pop, and dream (from the person's notes on a six-step colour method): 25 in all. The page view switches a made page into another pack (`restyle` gives exactly the page that pack would have made: section order, tones, layouts and the foot band; morphing with View Transitions unless reduced motion or the quiet level). A pack's palette is kept when another palette of the opposite darkness is asked for (its own colours are drawn for it), and undo or redo of a switch brings the pack's settings back

Code: `src/theme/styleRefs.ts`, `src/theme/styles.ts` (`restyle`), `src/App.tsx` (`switchStyle`), doc generated by `npx tsx scripts/style-refs-doc.ts`

More: `docs/风格参考.md`

## 30. Compositions: on wide screens a pack lays sections out its own way

Compositions: on wide screens a pack lays sections out its own way (Swiss heavy rules on a 3/9 grid, editorial running heads over rules with newspaper columns, washi upright titles in a right margin, Bauhaus titles swinging left and right, Memphis off-centre sections with sticker titles, technical margin notes, terminal one column, dream on the centre line, Pop Art comic panels with caption boxes, Deco on the axis) and sets its pictures its own way (Swiss and washi offset grids, Deco arches, terminal film strip, sketch polaroids, nature pebbles, bento quarters, Memphis tilts)

Code: "Compositions" and "fourth round" blocks at the end of `kumi.css`

## 31. Every style pack checked as a page

Every style pack checked as a page (zh desktop, zh phone, en desktop after switching in): in-page check finished and clean, no serious axe finding, every line of text measured against the real pixels behind it (words made transparent, page photographed: sees gradients, patterns, pictures and pseudo-element shapes axe cannot), nothing past the site's edge, nothing on the ground layer, no decoration read out by screen readers, no rule that loses a declaration when the download copies it, soft-UI button edges 3:1, nothing blurred under reduced transparency

Code: `scripts/adv/styles-check.mts`, `npm run test:styles` (needs the built app on :4173); restyle consistency and the Site schema's pack list in `scripts/test/compose.test.mts`

## 32. Page types people look for by name

Page types people look for by name (Refero's list): sign in / sign up (`signin`: a plain password field to sign in, a new password with its one rule to sign up; `Form` field kind `password`), pricing (`pricing`: only the plans and monthly prices the request writes, read by `plansFrom` with an ISO currency; without them an empty state says what to write; a plan picker is never added by name with its demo prices), page not found (`not-found`); blog (`PostList`: the titles written, no pictures or dates made up), about, careers (roles with place and terms in brackets, and an application asking which), paywall (plans as for pricing). Each lists only what the request writes (`itemsFrom`) and is otherwise a marked gap saying what to write

Code: `src/engine/recipes.ts`, `src/components/more.tsx` (Form), `src/components/motion.tsx` (PlanPicker locale), `src/components/more.tsx` (PostList), `src/engine/score.ts`, test in `scripts/test/compose.test.mts`

## 33. The public site's three kinds of people

The public site's three kinds of people. A visitor (no account): pages are made, changed and downloaded in the browser; the app never asks them for the operator's token (`isOperator()` in `src/lib/api.ts`: true on a server without accounts, or once the operator's token is in this tab), the menu leaves out the operator's rooms (`OPERATOR_GROUPS`), and “存到我的页面” shows the sign-in form in place (`Projects` `signIn`), the waiting page saved the moment they are in. An account: its own pages (`/api/me/projects*`; pages by plan, the newest 10 versions of each), its site designed by the model through `/api/me/design` (designs a day by plan; `/api/design` stays the operator's), checks a day. The operator: `?view=ops` with the token, or signed in with an account marked in the `operators` table (its menu gains the back office and no other operator room; `Me.operator`); numbers start at sign-up (accounts, accounts that kept a page, sign-ups and designs by day) because the server never sees what a visitor does in the browser. The pricing page prints only the limits `/api/status` → `limits` reports

Code: `src/lib/api.ts`, `src/App.tsx` (`opModel`, `siteModel`), `src/views/Projects.tsx`, `src/views/AccountPanel.tsx`, `src/views/PricingView.tsx`, `src/views/OperatorView.tsx`, `server/app.ts` (`PLAN_PAGES`, `PLAN_DESIGNS`, `KEEP_VERSIONS`), test `npm run test:public` (starts its own server on the built app; `KUMI_WALK_BASE` runs the same walk against `wrangler dev`) and `npm run test:accounts` (3c2, 3c3; 7: the operator as an account; 7b: the account list)

## 34. Which saved page the one on screen is

Which saved page the one on screen is. Every version in the history knows its page (`Version.page`): a change keeps it (`push`, `pushPalette`, `swap`), another page gets its own (`turn` with the ones before it still one undo away, `reset` without). What a page is saved as (`savedAs`: id, name, owner) goes by that number, never by "the last one saved", so a new page is never saved over another, undo and a reload find the saved page again, and signed out or in another account it is not there. Anything new that puts a different page on screen uses `turn` or `reset`, never `push`; `reset` only when `holdsWork` is false. Opening a saved page over one that is not saved (`keptSpec`) says so. It also knows the version it was made from (`savedAs.version`): a save sends it as `after`, and when a newer one was saved elsewhere the server writes nothing (409, decided inside the one INSERT) and the person is told; the next press is meant. Who is signed in belongs to the browser: a tab that sees it change, or is told to sign in, says so on a channel (`tellAccount`, `onAccount` in `src/lib/api.ts`) and every tab asks the server again; `Projects` is keyed by the account, so nothing of the last one stays. A tab can sleep through that message, so every call to the account's own routes also says whose account the tab shows (`x-kumi-account`, put on by `authHeaders()` and `forAccount()`): when somebody else is signed in the server does nothing (409, need `account`, decided in the access guard) and the tab asks again. The sign-in library's routes are held to the same mark when it is sent: signing out, signing the others out, a new password, and the yes or no to an assistant (`OAuthGate`) all mean the account on screen. The app says who is in now in its own notice (`MOVED`), because the panel that was pressed goes away with its account. A new screen that acts for an account uses one of the two, never a bare `fetch`; only `GET /api/me`, which asks who is in, goes without. "My pages" reads its list again when the window gets the focus back. The random walk (`scripts/test/shuffle.test.mts`) takes the account's steps in any order in two tabs of one browser and holds the screen against the server after each; `SEEDS=n STEPS=200` walks further, the same seed the same way

Code: `src/App.tsx` (`useHistory`, `project`), `src/views/Projects.tsx` (`onGone`), test `npm run test:shuffle`

## 35. A lost connection is not "no server"

A lost connection is not "no server". The first answer from a server (`met` in `src/lib/api.ts`) settles that there is one: from then on a call with no answer throws `noAnswer(status)` (0 = never got through, 5xx = the server is in trouble) and never falls back to the in-browser demo, so the next call works as soon as the connection is back. `useAccount().reload` keeps what is known when it gets no answer (it must not look like being signed out). A screen that calls `fetch` itself turns a rejection into `Response.error()` and asks `noAnswer` before giving any reason of its own: a password nobody checked is not "wrong", a list nobody read is not "empty", a sign-out nobody received has not happened, and a page whose form goes to the account is not downloaded without its inbox. The same for the very first request: a place without a server still answers it (404, 501, its own page), so no answer at all, or a 5xx, is a failed connection (`silent`), and nothing is known yet (`askStatus` gives a number): making a page goes on, My pages, the check page, the back office and the sign-in page for an assistant say so with "再读一次" (`Asking`), and it is asked again when the browser is back online. Only a copy that can never reach a server is the demo without having been answered (`ALONE`: the preview build, or a file opened from a disk). `isOperator()` is false until it is known. The same before the first answer: until it is known whose pages these are (`acct.loaded`), My pages and the check page say they are reading and offer nothing (a "save" pressed then went into the browser), and a list is only called empty once it has been read

Code: `src/lib/api.ts`, `src/views/AccountPanel.tsx`, `FormInbox.tsx`, `GateView.tsx`, `Projects.tsx`, `src/App.tsx` (`exportSite`), tests `npm run test:public` (1b, 2b, 3a, 3b), `npm run test:inbox`

## 36. Going online: Cloudflare builds the Worker `kumiui` from this repository on every push to main

Going online: Cloudflare builds the Worker `kumiui` from this repository on every push to main (Workers Builds, set up in the Cloudflare dashboard: no build command, deploy command `node scripts/deploy-cloudflare.mjs`, preview builds off). The public `wrangler.toml` holds placeholders for the operator's D1 id and site address; the build gives them as variables (`KUMI_D1_ID`, `KUMI_PUBLIC_ORIGIN`). The script builds, deploys, sets the Worker's secrets when missing without printing them, and ends by asking the live site's `/api/status`. `wrangler.toml` sends every `/api/*` path to the Worker (`run_worker_first`): without it a browser that navigates to one (a confirmation link, the way back from GitHub sign-in) gets the app's page. Before it builds, it asks the site that is live now for the fingerprint of its database (`/api/status?schema=1`: a hash of table, column and index names, `server/shape.ts`; the build's token may not read D1, the site can) and stops when it differs from `server/schema.sql`, naming the statements to run where wrangler may read the database. A site that does not answer, or is too old to say, holds nothing back, and the log says it was not checked. A push to main is a deploy: run the checks first

Code: `scripts/deploy-cloudflare.mjs`, `scripts/schema-check.ts`, `wrangler.toml`, `.node-version`

More: `docs/运营.md` (private)

## 37. KumiUI's own pages pass KumiUI's own check

KumiUI's own pages pass KumiUI's own check: the front door, pricing, check a page, my pages and components are run through `checkPage` and must have nothing to fix, a whole head, every press answered, no text box that zooms on a phone, no picture that jumps. The head lives in `index.html` (description, share title and picture, favicon, a `<noscript>` that says what KumiUI is); `__KUMI_ORIGIN__` in it is filled at build time from `KUMI_PUBLIC_ORIGIN` (`shareAddress()` in `vite.config.ts`; empty leaves `/share.png`); the description follows the language (`HOME_ABOUT` in `App.tsx`). `public/share.png` is a real screenshot of the English front door: retake it with `npx tsx scripts/share-shot.mts` (built app on :4173) when the front door changes. Shell, editor and workshop controls get their press shade in the "press" blocks of `src/playground.css`; a new control there needs one too or this test fails

Code: `index.html`, `public/favicon.svg`, `public/share.png`, `scripts/share-shot.mts`, `vite.config.ts`, `src/playground.css`, test `scripts/test/own.test.mts` (`npm run test:own`, needs the built app on :4173)

## 38. What the page check leaves alone

What the page check leaves alone, each with a page that must stay clean and one that must still be reported (`examples/audit/38`–`46`): a drawing of another page (`inert` and `aria-hidden` together) is not read as what this page says about itself (`FACTS`), and a page with forty or more second-level headings is a catalogue, not one shop; a picture with no size attributes inside a frame whose CSS fixes both sides (`inFrame` in `img-dimensions`); a hidden radio / checkbox / file input whose visible wrapper shows the focus (`shownByWrapper` in `FOCUS_NOW`; the input's own outline does not count); a button whose press makes a status message speak ("Added to basket": `SAID`, read before `no-expanded` is judged)

Code: `src/check/page/assets.ts`, `src/check/page/run.ts`, `scripts/test/audit.test.mts`

More: `docs/检查关卡.md`

## 39. The app's own words

The app's own words: Chinese source strings in `tr("…")`, English / Japanese / Spanish in `src/i18n/ui/<group>.<lang>.json`. The groups are merged into one dictionary (the last group wins), and a file that says `const tr = trIn("<group>")` looks in its own group first. The same Chinese word can mean two things (登录 is "Sign in" on a button and "Signed in" in the sample audit log): when two groups translate a word differently, a file that shows it must have it in its own group, or the test fails

Code: `src/i18n/ui.ts`, `src/i18n/ui/`, test `npm run test:ui-i18n`

More: README

## 40. What programs get when they ask this site by name

What programs get when they ask this site by name: `/robots.txt` (crawlers stay out of `/api/`), `/llms.txt` (what KumiUI is and where an agent connects; keep it true when the remote tools or the CLI change), and a 404 for any `/.well-known/…` document that does not exist (the Worker answers those, `run_worker_first`; the app's page with a 200 would break OAuth discovery). Every remote MCP tool declares `readOnlyHint`, `destructiveHint` and `openWorldHint` (the ChatGPT and Claude directories list nothing without them); a new tool must too. `make_page` (no key) reads a request the way the app will, says what it found and what is missing, and gives a link `/?ask=<the request>`: the front door starts from that as if it had been typed (`Start.tsx`; a sentence with an address in it is only put in the box), so the page is made in the person's browser and nothing is stored

Code: `public/robots.txt`, `public/llms.txt`, `server/worker.ts`, `wrangler.toml`, `server/remote-mcp.ts`, `src/views/Start.tsx`, tests `npm run test:own`, `npm run test:accounts` (3b, 4b, 4c), `npm run test:public` (4e)

More: `docs/接入.md`

## 41. Signing in for an assistant

Signing in for an assistant (Claude, ChatGPT, any MCP client): this server is the OAuth authorization server for its own MCP endpoint. The walk: 401 with `resource_metadata` → the two discovery documents (`discovery()` in `server/app.ts`, handed `/.well-known/*` by the Worker and the Node server) → the client registers itself → `/api/auth/oauth2/authorize` sends the browser to `/sign-in` or `/consent` (pages of the app, drawn by `OAuthGate` instead of `App`; `main.tsx` decides by the address) → the page hands the signed request back (`oauth2/continue`, `oauth2/consent`) and goes where the server says → token and refresh at `/api/auth/oauth2/token`. OAuth is only allowed over https or on this machine: on a server reached by plain http under another name the plugins stay off and accounts and API keys work as before (`forAssistants` in `server/auth.ts`). Tables: `jwks` and seven `oauth*` in `server/schema.sql` (on a live D1 they are created by hand, like the rest of the schema)

Code: `server/auth.ts` (`OAUTH_SIGN_IN`, `OAUTH_CONSENT`, `Auth.mcp`), `server/app.ts` (`/v1/mcp`, `discovery`), `server/worker.ts`, `server/node.ts`, `src/views/OAuthGate.tsx`, `src/main.tsx`, tests `npm run test:accounts` (4d: the whole walk and what the token opens; 4e: plain http), `npm run test:public` (4f: the browser's part), `npm run test:mcp-client` (the official SDK's client does the walk by its own logic against a server the test starts: the only test that can show a step a real client does differently; it found that a client registering `http://localhost:<port>/…` without saying what kind of client it is was refused, hence `clientRegistrationDefaultApplicationType: "infer"`; `KUMI_MCP_BASE=http://127.0.0.1:8799` runs the same walk against `wrangler dev`). The signing key in `jwks` is encrypted with `BETTER_AUTH_SECRET`: after that secret changes, every token request answers 500 until the `jwks` rows are deleted

More: `docs/接入.md`

## 42. The account's own safety page

The account's own safety page ("账号和安全" in the account bar): the devices it is signed in on (never their session tokens), signing one or all others out, the assistants it let in and taking one back, changing the password (every other device is signed out), deleting the account (always with the password; its pages, versions, keys, assistants and daily counts go with it). The sign-in library has routes for some of this and they are switched off, each for a reason found by trying it: `/list-sessions` and `/revoke-session` hand the page's script every device's session token; `/delete-user` deletes without a password while the session is under a day old; `/oauth2/delete-consent` removes the yes but leaves the tokens working (an access token for an hour, the refresh token for thirty days). So: taking an assistant back deletes its tokens too, and the MCP endpoint asks on every call whether the account's yes still exists (`assistantAllowed`), which also stops a deleted account's tokens at once. A new password is typed twice (sign-up, reset, change). Sign-in history (table `account_events`): sign-up, sign-in, wrong password, sign-out and password change are written where every sign-in passes (the `/auth/*` route in `server/app.ts`, from the request and the library's answer, never inside the library), shown to the account in the same panel and to the operator in the back office (`/api/admin/events`). Wrong passwords from one caller within an hour count up on one line wherever that line is (an IPv6 caller is its /64, `callerOf`); an address with no account and a request refused for coming too fast leave nothing; three kinds of line are kept and read apart (`PART` in `server/store.ts`): sign-ins (200), wrong passwords (50) and what was done on the safety page or to the account (100), so that guessing pushes out only other guesses, someone holding a copied sign-in fills only the changes, and a real sign-in cannot be buried by either; all go with the account. A password reset signs every device out and leaves its line. A line holds the time, the kind, the calling address and the browser, never a password or a token; writing it must never make a sign-in fail. The same history holds what the account did on this page and what was done to it (`detail`): a device signed out (which), the others signed out (how many; nothing when there were none), an assistant let in or taken back (its name, made plain by `nameOf`: no control or direction characters, no arrow, cut between characters; and where it leads back to: for a yes the address that yes was for, in the list every address it registered; a yes is written only when the account's list has the assistant afterwards and did not before, never from what was sent, so a yes sent again writes nothing); the same change from the same caller within the hour is one line that counts up; the wrapper reads what was sent by what it is (JSON, else a form), never by what the content-type header calls it, its plan changed (to what; the operator's address, calling address and note never reach the account). The back office has its own record (table `admin_log`, `/api/admin/log`, "操作记录"): who changed which account's plan from what to what, and accounts that deleted themselves as one line a day that counts up and holds no address (one account deleted by several requests at once counts once; accounts that leave at the same moment land on the same line: `countCall` counts and reads in one statement, and the day's line is an upsert on the unique `(action, day)`. Anything that decides "the first" or "one a day" is one statement, never a read followed by a write; `setPlan` returns what the plan was just before its own change (the write lands only if the plan is still what was read), and both records are written from that); a deleted account's address is taken out of its lines, the lines stay. A record that cannot be written is said on the server log (`lost`), never dropped in silence. `/api/me/security` answers `events: null` when the history cannot be read, and the page says so instead of showing none

Code: `server/app.ts` (`/api/me/security`, `/me/sessions/end`, `/me/assistants/revoke`, `/me/delete`), `server/store.ts` (`sessionsOf` … `forgetUserData`), `server/auth.ts` (`disabledPaths`, `Auth.mcp`), `src/views/AccountPanel.tsx` (`Safety`), tests `npm run test:accounts` (6a–6d: each promise checked from the other device's or the assistant's side; 8: the sign-in history; 9: what an independent review broke on 2026-12-24, by its finding numbers; 10: the operation records, each line read from the side that reads it; 11: what the second independent review broke, by its finding numbers) and `npm run test:public` (4g: the panel in a browser, on a phone, with axe)

More: `AGENTS.md`, Hard rules

## 43. Cloudflare's own model as the designer

Cloudflare's own model as the designer: on Workers, when no provider is configured (`fromEnv` finds none) and the `AI` binding is there (`[ai]` in `wrangler.toml`), the model is `WORKERS_AI_MODEL` through the binding (`workersAiModel` in `src/engine/providers.ts`): no key, the account's daily free allowance, asked with the plan's JSON schema. It is not promised to meet the schema and then throws; the design falls back to the rules' page as for any failed model call. A configured provider comes first; removing the binding turns it off. `/api/me/design` counts a design before asking the model (so parallel requests cannot slip under the limit) and takes it back when the model gave nothing (`uncountCall`). A request refused for being over the day's number is taken back too, for designs and for checks alike (`/api/gate/check`): the day's count is work done, and it is what the account is told and what the back office adds up. A design the model made counts whether or not the browser put it on (the person changed the page meanwhile and was told which style it picked): the owner's decision of 2026-12-25. Counting only what was put on would mean believing the browser's word for it, so do not add a "not used, give it back" call without a second cap on model calls. The binding cannot be called from a local `wrangler dev` without a Cloudflare login: the tests use a stand-in binding

Code: `src/engine/providers.ts`, `server/app.ts` (`model`, `/me/design`), `server/store.ts` (`uncountCall`), `wrangler.toml`, test `npm run test:accounts` (3c4)

## 44. Fifty people, front door to file

- **Files**: `scripts/test/people.data.ts` (who they are, what they write, what must be on their page), `scripts/test/people.test.mts`; `npm run test:people`, pages and pictures left in `/tmp/people`.
- **What it promises**: what a person says is on their page in their words, each thing on its own line with its own price; nothing nobody gave is there (no number, no dash, no marked gap); no word is broken and no words lie on others; the big button goes where they said; the file opens without a network and says the same. **Nothing typed at a finished page costs the person the page**: it changes its look, or the page stays and they are told what to do.
- **Why**: on 2026-12-28 22 of the 50 met something wrong that every other test had passed. "颜色太艳了" typed at a finished site replaced it with an orders dashboard. Boards were empty in every language but Chinese, because the status was compared as translated.
- **Rules it brought**: a request for a page is the only thing that replaces a page (`isGuess` in `compose.ts`, `asksChange` in `intake.ts`, used in `App.tsx`); words that name no page make a website, unless they are about work (`forWork`); a page's fixed words follow the app's language, so somebody who writes in another one is told and offered it (`langOf` in `Start.tsx`); data is compared as stored and translated only where shown (`kanban.tsx`); a trade nobody named gets a look that suits anybody (`FOR_ANYBODY` in `styles.ts`).
- **It is not proof that people can use it**: these are made-up people. Real ones are counted in the project's own table. Look at the pictures too: half of what was found on that day was seen, not measured.

## 45. An empty place says what it is for

- **Files**: `src/views/GapSlots.tsx`, `src/engine/fill.ts` (`fillGap`), `gapQuestion` in `src/engine/intake.ts`, `SiteSlot` in `src/components/marketing.tsx`, styles `.gap` in `src/playground.css`; `npm run test:use`, `scripts/test/compose.test.mts`.
- **What it promises**: a website on the page view that lacks something shows, after its own content, one dashed box with a place for each: what goes in it, what it does for a visitor, a field, "put it on the page", "not needed". Filled in, it is on the page at once, where a page made with it from the start would have it; what was changed by hand, half typed in another place, the style and the order stay. Crossed off, it is not asked again. With the last one the box is gone.
- **Why**: the owner on 2026-12-28: an empty place with no meaning reads as "not finished". The page used to leave a bare stretch and one small line in the bar.
- **Rules**: the reason given is a use for the visitor, never a figure or a promise; the words are the same as in the questions at the front door (one list); the box is `data-export-skip`, only on the page view, never in the saved page, the editor or an example; nothing is filled in for the person.
- **The name is written in the big line itself** (`src/views/NameIn.tsx`, `NameSlot`): while a page has no name its first line takes typing, in the letters, size and layout it will have; pressing the same gap in the bar or the foot leads there. Enter puts it in, Escape takes it back, leaving by any press puts it in before that press does its work (a download pressed right away has the name). The marked gap stays underneath, so a download without a name still warns.
