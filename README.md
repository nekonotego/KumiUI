# KumiUI — say it, get the page; not right, change it yourself

[中文](README.zh.md) · **[Open KumiUI](https://kumiui.ai1234.workers.dev)** (no account, no install)

Write one sentence about the website you need. KumiUI makes the whole page from what you wrote and nothing else: no invented reviews, addresses or prices, and it tells you what is still missing. Change words, blocks, colours or the whole style by hand, then take it away as one HTML file or as React code. The file is yours; put it anywhere.

- **For shop owners and people without a designer**: one sentence, a few questions, a finished page.
- **For web studios and freelancers**: a first draft in minutes that you can edit, export and check before handover.
- **For AI assistants and coding agents**: the same through MCP, plus a check that runs before the agent says “done”.

**Questions, ideas, or need more than the free limits?** [Open an issue](https://github.com/nekonotego/KumiUI/issues). Issues are public, so leave out your clients' details. Nothing is on sale yet.

# Check any page before launch

KumiUI also opens pages made elsewhere in a real browser at phone, tablet and desktop widths and finds the problems clients and visitors notice. You get a report you can send to the client, and a fix list you can paste into the AI tool you build with (Claude, Cursor, Lovable, v0…). Same site, same result every time, so it fits into your handover checklist and your CI.

> Automated checks find many common problems, not all of them. A clean report is not a legal compliance certificate.

## What it finds

| Area | Examples |
| --- | --- |
| **Accessibility** (WCAG 2.2 A/AA) | Low-contrast text, images without alt text, unlabelled form fields, empty links and buttons, missing page language; keyboard focus you can't see or that a sticky header or cookie banner covers (2.4.11); touch targets under 24 px (2.5.8); keyboard traps; dialogs that lose focus |
| **Phones and layout** | Sideways scrolling at 390 px and 820 px, text too small, cramped tap targets, lines too long to read, too many font sizes |
| **Launch readiness** | Broken images, default page titles (“Vite + React”), placeholder contacts (`example.com`, `(555) 555-5555`), `#` links, “Lorem ipsum”; notes for missing search description, share image and favicon |
| **Interaction** | Controls that show no hover or focus state, menus and dialogs that can't be opened or closed from the keyboard |
| **Motion** | Buttons that take more than half a second to react, constant-speed (linear) transitions, transitions on size or position that stutter on slow phones, hover zoom, animations that never stop |
| **Local businesses** | Opening hours missing or only in an image, address only inside a map, phone number you can't tap, menu without prices, no structured data for search and maps |
| **Looks generic** | Patterns that make AI-built pages look alike: gradient heroes, glass cards, identical three-column feature rows, default fonts |

Every finding says where it is, why it matters and how to fix it, with the WCAG success criterion where one applies. Reports and fix requests come in 17 languages: English, Spanish, Portuguese (Brazil), French, German, Italian, Dutch, Polish, Russian, Turkish, Vietnamese, Indonesian, Arabic (laid out right to left), Korean, Japanese, and Simplified and Traditional Chinese (`--lang en|es|pt-BR|fr|de|it|nl|pl|ru|tr|vi|id|ar|ko|ja|zh|zh-TW`). The bookmark follows your browser's language and loads only that one. The report language is yours; the page can be in any language. The KumiUI app itself is in English, Chinese, Japanese and Spanish; the other languages are for reports, fix requests and the bookmark's panel.

The checks also read the page's language: they flag a page whose declared language doesn't match its text (WCAG 3.1.1), right-to-left text laid out left to right, and button labels cut off (common after translation). Buttons that buy, pay, delete or send are recognised in all 17 languages and never pressed during the keyboard walk. Opening hours, addresses and prices are read in English, Spanish, Portuguese, French, German, Korean, Japanese and Chinese; on pages in other languages those checks stay quiet instead of guessing. Country rule packs (Japan's price-display and medical-advertising rules today) run only on pages in that language.

## Four ways to use it

**1. Bookmark (no install).** Drag the “KumiUI check” button from the check page to your bookmarks bar. Open any page and click it: a panel lists the problems, with *Copy the fix request for your AI* and *Download the report*. The check runs in your browser; the page is not uploaded.

**2. Many sites at once, for client reports.**

```bash
npx -y github:nekonotego/KumiUI#cli batch urls.txt --lang en --by "Your Studio"
```

This writes one report per site under your studio's name, an `index.html`, and `summary.csv`. Error pages (404, 500) are marked as failed rather than checked. Only public addresses are checked unless you add `--allow-local` for your own staging site.

- `--pages 5` checks up to five pages of each site: the address you gave plus pages linked from its navigation (about, services, contact…; legal pages, logins, carts and files are left out). One report per site; each problem says which pages it is on.
- `--since <earlier-folder>` compares with an earlier run: each report opens with what was fixed, what is new and what is still open, and the summary has *Fixed* and *New* columns. Every run keeps its reports as `.json` next to the `.html` for this.

**3. One page, from the command line or CI.**

```bash
npx -y github:nekonotego/KumiUI#cli check https://staging.client.com --prompt
npx -y github:nekonotego/KumiUI#cli check dist/index.html --html report.html --fail-on error
```

Exit code `0` passed, `1` errors found, `2` the checker could not run. A GitHub Action is in [`action.yml`](action.yml).

**4. Inside your AI agent.** In Claude Code:

```
/plugin install kumiui --marketplace nekonotego/KumiUI
```

A hook checks the pages the agent changed before it says “done”. While errors remain, the agent gets the fix list and keeps working, for at most 3 rounds. Codex and Cursor configs are in [`integrations/`](integrations/); the MCP server runs with `npx -y github:nekonotego/KumiUI#cli mcp`.

Needs Node.js 20+ and Google Chrome (or `npx playwright install chromium`).

## How it is built

- **Rules first.** The result comes from fixed rules. An optional AI reviewer can only lower a score, never raise it, and its scoring is calibrated against recorded human verdicts.
- **Safe on other people's pages.** Uploaded files run sandboxed. Every network request the page makes is checked so it never reaches private addresses. The fix request and the MCP answers never quote the page's text, ids or attribute values (only our own wording and a structural location such as `main > div.card`), so instructions hidden in a page can't reach your AI agent.
- **Fixes never touch the original.** `--fix` writes a copy plus a diff, and never changes a page that has no findings.
- **Tested on itself.** Test suites run on every push, with seeded bad pages and known-good pages, including no-false-alarm checks.

KumiUI also includes a component library and a page composer that build pages which pass these checks. See [`docs/给AI-agent用.md`](docs/给AI-agent用.md), [`docs/检查关卡.md`](docs/检查关卡.md) and [`AGENTS.md`](AGENTS.md) (docs are in Chinese for now).

## License

MIT. See [LICENSE](LICENSE).

## Take a page away as React code

A finished website can leave as one HTML file, or as React code you own: one component and one stylesheet, plain React and CSS, nothing from KumiUI at run time. Every style sits inside one class, so the rest of your project is untouched; there are no hooks or handlers, so it renders on a server as it is. Forms and buttons are yours to wire.

The example sites are available in the shadcn registry format:

```
npx shadcn@latest add https://raw.githubusercontent.com/nekonotego/KumiUI/main/public/r/kumi-coffee-shop.json
```

Others: `kumi-guesthouse`, `kumi-photography-studio`, `kumi-florist`, `kumi-product-site`, `kumi-design-studio` (list in `public/r/registry.json`). The example photos are replaced by grey placeholders. `npm run test:react` renders each template inside a foreign project whose stylesheet resets and restyles bare tags, and compares every element with the original page.
