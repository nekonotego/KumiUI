/**
 * A wider palette library, grouped by trade (café, clinic, SaaS, studio…) and by look (light neutral, earth, two-tone…).
 *
 * The colour values come from the MIT-licensed taste-skill palette list (see library.json for source and licence).
 * KumiUI does not take them as they are: each one is rebuilt into the 60 / 30 / 10 roles of palettes.ts, its status
 * colours are fitted to its own surface, and it must pass the same contrast checks as the built-in palettes
 * (checkPalette). The ones that cannot pass, and the looks docs/ai-tells.md calls AI defaults (violet, cyan on black),
 * are left out, with the reason kept in LIBRARY_DROPPED.
 *
 * The eight built-in palettes stay the default: the composer picks only from those. The library is for a person
 * choosing a look for a trade.
 */
import data from "./library.json";
import { checkPalette, contrast, libraryRegistry, mixOk, type PageKind, type Palette } from "./palettes";
import { TYPE_PAIRS, pairFor, type TypePair } from "./type";

export type Look = "light-neutral" | "dark-neutral" | "mono-accent" | "two-tone" | "single-field" | "flat-loud" | "pastel-fields" | "photographic-neutral" | "earth";
export type Trade = "agency" | "game" | "consumer-product" | "studio" | "retail" | "hardware" | "restaurant" | "bakery" | "fintech" | "cafe" | "ai" | "saas" | "devtool" | "wellness" | "hotel" | "workshop" | "law" | "wedding" | "clinic";
export interface LibraryPalette extends Palette { looks: Look[]; trades: Trade[]; type: TypePair["id"]; library: true }

type Src = { id: string; name: string; tags: string[]; trades: string[]; bg: string; surface?: string; ink: string; accent: string; accentInk?: string; field?: { bg: string; ink: string } };

const lum = (hex: string) => contrast(hex, "#000000") * 0.05 - 0.05;
const hue = (hex: string): { h: number; s: number } => {
  const n = parseInt(hex.slice(1), 16), r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (!d) return { h: 0, s: 0 };
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(mx + mn - 1) || 1) };
};
/** move a colour toward `to` (the ink on light pages, the surface on dark ones) until it reads at `min`:1 on every background */
const fit = (c: string, to: string, min: number, on: string[]): string => {
  for (let pct = 0; pct <= 100; pct += 4) { const x = pct ? mixOk(to, c, pct) : c; if (on.every((b) => contrast(x, b) >= min)) return x; }
  return to;
};

const KINDS: Record<string, PageKind[]> = {
  saas: ["marketing", "tool"], devtool: ["marketing", "tool"], fintech: ["marketing", "tool"], ai: ["marketing", "tool"], hardware: ["marketing", "commerce"], game: ["marketing"],
  retail: ["commerce", "marketing"], "consumer-product": ["commerce", "marketing"], bakery: ["commerce", "marketing"], cafe: ["commerce", "marketing"], restaurant: ["commerce", "marketing"],
  agency: ["marketing", "content"], studio: ["marketing", "content"], law: ["marketing", "content"], clinic: ["marketing", "content"], hotel: ["marketing", "commerce"], wedding: ["marketing", "content"], wellness: ["marketing", "content"], workshop: ["marketing", "content"],
};

function build(s: Src): { pal?: LibraryPalette; why?: string } {
  const dark = lum(s.bg) < 0.18;
  const a = hue(s.accent);
  if (a.s > 0.35 && a.h >= 245 && a.h <= 295) return { why: "violet accent (an AI default, docs/ai-tells.md)" };
  if (dark && a.s > 0.35 && a.h >= 165 && a.h <= 205) return { why: "cyan on a dark page (an AI default, docs/ai-tells.md)" };
  const surface = s.surface ?? mixOk(s.ink, s.bg, dark ? 8 : 3);
  const sec = s.field && s.field.bg.toLowerCase() !== s.bg.toLowerCase() ? s.field : { bg: mixOk(s.ink, s.bg, 12), ink: s.ink };
  const secInk = contrast(sec.ink, sec.bg) >= 4.5 ? sec.ink : contrast("#ffffff", sec.bg) >= contrast("#111111", sec.bg) ? "#ffffff" : "#111111";
  const tint = mixOk(s.ink, surface, 6);
  // an accent a shade too close to the page is nudged toward the ink (at most 12%); further than that it is another palette
  for (const pct of [4, 8, 12]) { if (contrast(s.accent, s.bg) >= 3 && contrast(s.accent, surface) >= 3) break; const x = mixOk(s.ink, s.accent, pct); if (contrast(x, s.bg) >= 3 && contrast(x, surface) >= 3) { s = { ...s, accent: x, accentInk: undefined }; break; } }
  const accInk = s.accentInk && contrast(s.accentInk, s.accent) >= 4.5 ? s.accentInk : contrast("#ffffff", s.accent) >= contrast("#111111", s.accent) ? "#ffffff" : "#111111";
  const on = [s.bg, surface];
  const base = dark ? { pos: "#7fc79a", neg: "#f0907c", warn: "#e0b860" } : { pos: "#2e6b45", neg: "#a63d2c", warn: "#8a6413" };
  const looks = s.tags as Look[], trades = s.trades as Trade[];
  const kinds = [...new Set(trades.flatMap((t) => KINDS[t] ?? ["marketing"]))] as PageKind[];
  const loud = looks.some((l) => l === "single-field" || l === "flat-loud");
  const type = pairFor(trades, looks);
  const pal: LibraryPalette = {
    id: `lib-${s.id}`, name: s.name, library: true, looks, trades, type: type.id,
    mode: dark ? "dark" : lum(sec.bg) < 0.18 ? "mixed" : "light",
    // a saturated page background is for a landing page, not for a tool people read all day
    fits: loud ? ["marketing"] : kinds.sort((x, y) => Number(y === "marketing") - Number(x === "marketing")),
    note: "",
    dominant: { bg: s.bg, surface, ink: s.ink },
    secondary: { bg: sec.bg, ink: secInk, tint },
    accent: { bg: s.accent, ink: accInk },
    semantic: { pos: fit(base.pos, s.ink, 4.5, on), neg: fit(base.neg, s.ink, 4.5, on), warn: fit(base.warn, s.ink, 4.5, on) },
    fonts: type.fonts,
    radius: looks.includes("flat-loud") || looks.includes("two-tone") ? 2 : looks.includes("pastel-fields") ? 6 : 4,
  };
  const bad = checkPalette(pal);
  return bad.length ? { why: bad[0].replace(/^[^:]+:\s*/, "") } : { pal };
}

export const LIBRARY: LibraryPalette[] = [];
export const LIBRARY_DROPPED: { id: string; why: string }[] = [];
for (const s of (data as { palettes: Src[] }).palettes) { const r = build(s); if (r.pal) LIBRARY.push(r.pal); else LIBRARY_DROPPED.push({ id: s.id, why: r.why ?? "" }); }
libraryRegistry.push(...LIBRARY);

export const TRADES: Trade[] = ["saas", "devtool", "ai", "fintech", "hardware", "game", "retail", "consumer-product", "cafe", "bakery", "restaurant", "hotel", "clinic", "wellness", "law", "agency", "studio", "workshop", "wedding"];
export const LOOKS: Look[] = ["light-neutral", "earth", "mono-accent", "dark-neutral", "two-tone", "photographic-neutral", "pastel-fields", "single-field", "flat-loud"];

/** what a person typed → the trades it sounds like (Chinese, English, Japanese); empty when nothing matches */
const TRADE_WORDS: [Trade, RegExp][] = [
  ["cafe", /咖啡|茶饮|奶茶|カフェ|喫茶|coffee|cafe|café|tea ?shop/i], ["bakery", /面包|烘焙|蛋糕|甜品|パン|ケーキ|bakery|pastry|patisserie/i],
  ["restaurant", /餐厅|餐馆|饭店|料理|居酒屋|レストラン|食堂|restaurant|bistro|diner|menu/i], ["hotel", /酒店|民宿|旅馆|ホテル|旅館|hotel|inn\b|lodg|bnb/i],
  ["clinic", /诊所|医院|牙科|门诊|クリニック|病院|歯科|clinic|dental|dentist|medical|doctor/i], ["wellness", /瑜伽|健身|美容|按摩|养生|spa|サロン|ヨガ|ジム|wellness|yoga|salon|fitness|gym/i],
  ["law", /律师|法律|会计|税务|事务所|弁護士|税理士|law|legal|attorney|accounting/i], ["wedding", /婚礼|婚纱|ウェディング|結婚|wedding|bridal/i],
  ["retail", /门店|商店|零售|店铺|ショップ|小売|shop|store|retail|boutique/i], ["consumer-product", /产品|品牌|电商|商品|ブランド|product|brand|ecommerce|e-commerce|dtc/i],
  ["agency", /代理|营销公司|广告|agency|marketing firm|代理店/i], ["studio", /工作室|设计室|摄影|作品集|スタジオ|studio|portfolio|photograph/i], ["workshop", /工坊|手作|木工|陶艺|工房|workshop|craft|pottery|woodwork/i],
  ["devtool", /开发者|\bapi\b|\bsdk\b|\bcli\b|開発者|developer|devtool/i], ["ai", /\bai\b|人工智能|智能体|大模型|agent|llm|copilot/i], ["fintech", /金融|支付|理财|记账|银行|決済|fintech|payment|bank|finance|invoice/i],
  ["saas", /saas|后台|管理系统|仪表盘|看板|crm|ダッシュボード|dashboard|b2b|workspace/i], ["hardware", /硬件|设备|耳机|手表|ハードウェア|hardware|device|gadget/i], ["game", /游戏|电竞|ゲーム|game|gaming|esports/i],
];
export const tradesOf = (intent: string): Trade[] => TRADE_WORDS.filter(([, re]) => re.test(intent)).map(([t]) => t);

/**
 * Palettes for a trade and a page kind, calm ones first: at most `n`, never two with the same look in a row, varied
 * by the seed so two cafés do not get the same four.
 */
export function libraryFor(trades: Trade[], kind: PageKind, n = 8, seed = ""): LibraryPalette[] {
  const pool = LIBRARY.filter((p) => (!trades.length || p.trades.some((t) => trades.includes(t))) && p.fits.includes(kind));
  let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const calm = (p: LibraryPalette) => (p.looks.some((l) => l === "single-field" || l === "flat-loud") ? 1 : 0);
  const sorted = pool.map((p, i) => ({ p, k: calm(p) * 1000 + ((i * 7 + h) % Math.max(pool.length, 1)) })).sort((a, b) => a.k - b.k).map((x) => x.p);
  const out: LibraryPalette[] = [];
  for (const p of sorted) { if (out.length >= n) break; if (out.length && out[out.length - 1].looks[0] === p.looks[0] && sorted.length > n) continue; out.push(p); }
  for (const p of sorted) { if (out.length >= n) break; if (!out.includes(p)) out.push(p); }
  return out;
}
export { TYPE_PAIRS };
