# shop-page

A skill for Claude (and other agents that read `SKILL.md`). Give it what a local business sent you, a rambling email and a few photos that do not match, and it makes one complete web page for that shop: one HTML file, plus a list of what the owner still has to confirm.

![Five example pages](examples.webp)

The shops are made up. The photos are CC0 from [cslr/cc0pictures](https://github.com/cslr/cc0pictures).

## Try it in one minute

You may not need the whole thing. Paste [three-rules.md](three-rules.md) after your own request. No installation.

## The whole process

Copy this folder to `~/.claude/skills/shop-page`, then:

```
cd ~/.claude/skills/shop-page
npm install
pip install -r requirements.txt
```

Needs Node 18, Python 3.9 and Google Chrome. Then ask Claude: "Make a website for this shop", with the email and photos.

Cutting subjects out of photos needs a model file of about 170 MB. The script tells you where to get it the first time. Everything else works without it.

| Script | What it does |
| --- | --- |
| `photos.py look` | size, edge colours, brightness and sharpness of each photo |
| `photos.py cut` | cuts the subject out |
| `photos.py grade` | brings photos into one light |
| `photos.py seams` | finds straight lines that make a page look like stacked blocks |
| `widths.mjs` | opens the page on ten screens and finds cut, overlapping or missing things |
| `check.mjs` | checks that every fact in the plan is the owner's own words |
| `bundle.mjs` | puts everything into one file |

Everything runs on your computer. The scripts send nothing anywhere.

## Does it work?

We tested it against plain Claude: same email, same photos, one try each. Three fresh Claude judges saw both pages without knowing which was which. "Votes" counts how often they would rather sell ours.

| Compared with | Shops won | Votes |
| --- | --- | --- |
| Plain Claude | 5 of 5 | 11 of 15 |
| Plain Claude with the three rules | 3 of 5 | 10 of 15 |

What that does and does not say:

- An earlier version lost to plain Claude, 2 shops of 6. This one was changed after that.
- The gain is mostly in being easy to understand. On looks alone it was about even (7 of 15 against plain Claude, 8 of 15 against the three rules).
- The three shops with photos won 9 votes of 9 against the three rules. The two without photos won 1 of 6. Too few to be sure.
- The judges were Claude too, and looked at screenshots. No real shop owner has judged these pages. If you use it for a real client, please tell us how it went in the issues.
- During the tests the designer could also read notes on 12 existing websites. Those are not included, and the text here is a shorter English version of the Chinese original, so your results may differ. The bike repair page above was made afterwards with nothing but this folder; it was not part of the test.
- In the tests a page took 9 to 12 minutes. Plain Claude took about 4.

## 中文

把店主发来的一段话和几张不搭的照片交给 Claude，它做出一整页网站，再列出要店主确认的事。最省事的用法：把 `three-rules.md` 里的三条规则贴在你的要求后面，不用安装。测试结果和不足都写在上面，没有真的店主评过；你要是拿去给真客户用，欢迎在 issues 里说说结果。

MIT licence.
