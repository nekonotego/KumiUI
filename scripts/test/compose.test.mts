/**
 * The composer reaches the newer parts without a person picking them: components a request names, the scenes
 * built on them, a trade palette when the request names a trade, and a hero layout for the trade.
 */
import "../../src/packs";
import { compose } from "../../src/engine/compose";
import { lint } from "../../src/engine/lint";
import { samples } from "../../src/data/samples";
import { choosePalette, palettes } from "../../src/theme/palettes";
import { LIBRARY } from "../../src/theme/library";
import { defs } from "../../src/catalog/defs";

let fails = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) fails++; };
const types = (intent: string) => { const r = compose(intent, samples as never); return { t: new Set(Object.values(r.spec.elements).map((e: any) => e.type as string)), errs: lint(r.spec).filter((i) => i.severity === "error"), spec: r.spec }; };
const has = (intent: string, ...want: string[]) => { const r = types(intent); ok(want.every((w) => r.t.has(w)) && r.errs.length === 0, `“${intent}” → ${want.join(", ")}${r.errs.length ? ` (lint: ${r.errs[0].message})` : want.every((w) => r.t.has(w)) ? "" : ` (got ${[...r.t].join(", ")})`}`); return r; };

has("购物车页面", "Cart", "Checkout");
has("shopping cart page", "Cart", "Checkout");
has("文件管理", "BulkList", "SearchBox", "Pagination", "Upload");
has("短信验证码页面", "CodeInput");
has("顾客评价页", "Rating", "Pagination");
has("餐厅订位页", "BookingSlots", "Quantity");
// named in the request, on top of the scene that matched
has("管客户和销售管道，要分页和搜索补全", "Kanban", "Pagination", "SearchBox");
has("a customer list with a bottom sheet and undo", "Sheet", "BulkList");
has("カートのページ", "Cart", "Checkout");
{ const r = types("law firm website"); ok((Object.values(r.spec.elements).find((e: any) => e.type === "Hero") as any)?.props.layout === "editorial", "an English request names its trade too"); }
{ const r = types("做一个渐变字和磁性按钮的页面"); ok(![...r.t].some((t) => defs[t]?.meta.tier === "showcase"), "showcase effects named in a request are not added by the composer (a person adds them)"); }

const cafe = choosePalette("marketing", "一家咖啡店的官网");
ok(LIBRARY.includes(cafe as never) && (cafe as any).trades.includes("cafe") && !(cafe as any).looks.some((l: string) => l === "single-field" || l === "flat-loud"), `a café site gets a café palette from the library, never a saturated full-page one (${cafe.id})`);
ok(choosePalette("marketing", "一家咖啡店的官网").id === cafe.id, "the same request gets the same palette every time");
ok(palettes.includes(choosePalette("tool", "记账和预算")) && palettes.includes(choosePalette("marketing", "产品介绍页")), "no trade in the request → one of the eight built-in palettes, as before");
ok(palettes.includes(choosePalette("marketing", "一家咖啡店的官网", (p) => palettes.includes(p))), "a person's own palette filter still applies");
{ const law = types("律师事务所官网"), plain = types("产品官网");
  const hero = (s: any) => Object.values(s.elements).find((e: any) => e.type === "Hero") as any;
  ok(hero(law.spec)?.props.layout === "editorial" && !hero(plain.spec)?.props.layout, "a law firm's site opens with the editorial hero; a product site keeps the split one"); }
if (fails) { console.log(`\n✗ compose: ${fails} failed`); process.exit(1); }
console.log("\n✓ compose");
