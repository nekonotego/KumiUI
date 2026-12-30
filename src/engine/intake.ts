/**
 * Intake: hear what a person wants before anything is built.
 *
 *   readFacts(text)        what the request already says about the business (name, phone, address, trade, goal)
 *   understand(text, f)    "this is what I heard" + the few questions whose answers change the page
 *   businessSite(b, …)     one website made only of what the person gave. A fact nobody gave is not on the page:
 *                          no sample menu, no made-up hours, no stock slogan. What is still missing is returned as a
 *                          list, so the person sees exactly what to add.
 *
 * No model is called here. The same words always give the same questions and the same page.
 */
import type { SpecBuilder } from "./spec";
import { tradesAtEnd, tradesOf, withoutTrade, type Trade } from "../theme/trades";
import { affirmed, findTerms } from "./vocab";
import { heroLayoutForImages } from "./recipes";
import { HERO_PICS } from "../catalog/heroLayouts";
import { isLatin, UI_LANG as LANG_FOR_LIST, trIn } from "../i18n/ui";
/** a list in running text: "a, b" in Latin languages, "a、b" in Chinese and Japanese */
const LIST_SEP = isLatin(LANG_FOR_LIST) ? ", " : "、";
import { amountOf, isFee, isPlainPrice, isSize, readChoices, readOccasion, wantsSignUp, type Choice, type Occasion } from "./occasion";
const tr = trIn("engine");

export type Goal = "visit" | "book" | "contact" | "buy" | "get";
export interface Offer { name: string; price?: string; note?: string; /** the heading it stands under ("Coffee", "Food"), when the list was written with headings */ group?: string }
export interface Facts {
  name?: string;
  /** what the business is, in the person's own words: becomes the line under the name */
  about?: string;
  trade?: Trade;
  goal?: Goal;
  offers?: Offer[];
  /** opening hours as the person wrote them; shown word for word */
  hours?: string;
  address?: string;
  phone?: string;
  email?: string;
  /** where the main button of a product leads (the store page, the sign-up page); only a link the person gave */
  link?: string;
  /** `of`: the offer this picture shows (its name), when the person said so; such a picture is shown with that offer, not in the first screen */
  images?: { src: string; alt: string; of?: string }[];
  /** the people a visitor will meet: name, what they do, one more line */
  people?: { name: string; role?: string; note?: string }[];
  /** one occasion the page is for: its day, time, place and seats, shown as a ticket */
  occasion?: Occasion;
  /** the ways a thing can be had ("sugar: none, half, full") */
  choices?: Choice[];
}
export type FactKey = "name" | "about" | "trade" | "goal" | "offers" | "hours" | "address" | "phone" | "link";

const clean = (s: unknown, max: number): string | undefined => { const v = typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : ""; return v || undefined; };
/** the longest list a page takes: a full menu, not a catalogue */
export const MAX_OFFERS = 80;
/** facts as given, trimmed and bounded: nothing here is trusted to be short or well-formed */
/** "Tanaka Ichiro, dentist, sees children on Saturdays" — one person a line: name, what they do, anything else */
const JOB = /(?:师|師|员|員|长|長|教练|向导|老师|店主|主厨|主理人|经理|医生|职人|職人|担当|シェフ|コーチ|スタッフ|ガイド|オーナー)$|^(?:tuner|luthier|chef|baker|barista|founder|owner|manager|teacher|coach|guide|instructor|therapist|dentist|doctor|gardener|mechanic|lutier|dueñ[oa]|fundador[a]?|cociner[oa]|profesor[a]?|encargad[oa]|gu[ií]a)$/i; // i18n-skip
export function parsePeople(text: string): NonNullable<Facts["people"]> {
  return String(text ?? "").split(/\n|；/).map((l) => l.replace(/^[\s•·*\-–—]+/, "").trim()).filter(Boolean).slice(0, 12).map((l) => {
    // "老周 向导 在湖边长大": words apart, and one of them is a job. James Baker is a name: a job with a capital counts only after a first and last name, with more said behind it
    const words = l.split(/\s+/), at = words.findIndex((w, i) => i > 0 && i < 4 && w.length <= 16 && JOB.test(w) && (!/^\p{Lu}/u.test(w) || (i > 1 && i < words.length - 1))), job = /[,，、|｜—–]/.test(words.slice(0, at + 1).join(" ")) ? -1 : at;
    if (job > 0) return { name: words.slice(0, job).join(" ").slice(0, 40), role: words[job], ...(words[job + 1] ? { note: words.slice(job + 1).join(" ").slice(0, 120) } : {}) };
    // "Inés Robledo aprendió en un taller del Albaicín": a name is short; a whole sentence is a name and what is said about them, never a name cut in the middle of a word
    const said = l.length > 40 && !/[,，、|｜\t—–]/.test(l) ? /^((?:\p{Lu}[\p{L}'’.-]*\s+){1,3})(\S.*)$/u.exec(l) : null; if (said) return { name: said[1].trim(), note: said[2].slice(0, 120) };
    const [name, role, ...rest] = l.split(/\s*[,，、|｜\t]\s*|\s+[—–-]\s+|\s{2,}/).map((x) => x.trim()).filter(Boolean);
    return { name: (name ?? "").slice(0, 40), ...(role ? { role: role.slice(0, 60) } : {}), ...(rest.length ? { note: rest.join(", ").slice(0, 120) } : {}) };
  }).filter((p) => p.name);
}

/** a picture the person said nothing about: "照片 3" describes it to nobody and is not printed under it */
const unnamedPic = (alt: string): boolean => alt.replace(/\s*\d+$/, "") === tr("照片");
/** a picture address a page may carry: a web or site-relative address, or the picture itself (a person's own photo, made small in the browser) */
export const okPic = (s: string): boolean => /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) ? s.length <= 420_000 : s.length <= 2000 && /^(https?:\/\/|\/(?!\/)|\.\/)/i.test(s.trim());
export function tidyFacts(f: Facts | null | undefined): Facts {
  if (!f || typeof f !== "object") return {};
  const offers = (Array.isArray(f.offers) ? f.offers : []).map((o) => ({ name: clean(o?.name, 120) ?? "", price: clean(o?.price, 40), note: clean(o?.note, 200), group: clean((o as Offer)?.group, 24) })).filter((o) => o.name).slice(0, MAX_OFFERS);
  return {
    name: ((n) => n && n.length > 60 && / /.test(n.slice(0, 60)) ? n.slice(0, 60).replace(/\s+\S*$/, "") : n?.slice(0, 60))(clean(f.name, 120)), // a long name is cut between words, never inside one
    about: clean(f.about, 160), hours: clean(f.hours, 200), address: clean(f.address, 160),
    phone: clean(f.phone, 32)?.replace(/[^\d+\-() ]/g, "") || undefined, email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(f.email, 120) ?? "") ? clean(f.email, 120) : undefined,
    link: /^https?:\/\/[^\s<>"]{3,300}$/i.test(clean(f.link, 300) ?? "") ? clean(f.link, 300) : undefined,
    trade: f.trade, goal: (["visit", "book", "contact", "buy", "get"] as const).find((g) => g === f.goal), offers: offers.length ? offers : undefined,
    ...(f.occasion?.date ? { occasion: Object.fromEntries((["what", "date", "time", "place", "seats", "price"] as const).flatMap((k) => { const v = clean(f.occasion?.[k], k === "place" || k === "what" ? 80 : 40); return v ? [[k, v]] : []; })) as unknown as Occasion } : {}),
    ...(Array.isArray(f.choices) && f.choices.length ? { choices: f.choices.slice(0, 4).map((c) => ({ name: clean(c?.name, 20) ?? "", options: (Array.isArray(c?.options) ? c.options : []).map((o) => clean(o, 20) ?? "").filter(Boolean).slice(0, 12) })).filter((c) => c.name && c.options.length >= 2) } : {}),
    images: (Array.isArray(f.images) ? f.images : []).filter((x) => x && typeof x.src === "string" && okPic(x.src) && typeof x.alt === "string" && x.alt.trim()).slice(0, 6).map((x) => ({ src: x.src.trim(), alt: x.alt.trim().slice(0, 200), ...(clean(x.of, 60) ? { of: clean(x.of, 60) } : {}) })),
    people: ((p) => (p.length ? p : undefined))((Array.isArray(f.people) ? f.people : []).map((x) => ({ name: clean(x?.name, 40) ?? "", role: clean(x?.role, 60), note: clean(x?.note, 120) })).filter((x) => x.name).slice(0, 12)),
  };
}

/** "名称 价格" per line → offers. A line with no price is an offer without one. */
export function parseOffers(text: string): Offer[] {
  // a line with no price that ends in a colon, or stands in brackets, is a heading for the lines under it
  let group: string | undefined; const out: Offer[] = [];
  const lines = text.split(/\n|；|;/).map((x) => x.trim()).filter(Boolean).slice(0, 120).flatMap(eachPriced).map((l): { l: string; name: string; price?: string; note?: string } => {
    const m = AMOUNT.exec(l), price = m ? undefined : NO_AMOUNT.exec(l); // "6寸 198-258元", "味玉 +150円"; "钢琴 单独报价"
    // "半日划行 260 元 清晨六点下水", "Seville Orange £7.50 thick cut": the price stands in the middle, what follows says more
    const mid = m || price ? null : PRICE_INSIDE.exec(l) ?? WORD_INSIDE.exec(l); if (mid) return { l, ...perWhat({ name: mid[1].trim(), price: mid[2].trim(), note: mid[3].trim() }) };
    // "Harbour chart: drag a boat to a free berth": a thing, and what it does
    const told = m || price ? null : /^([^:：]{2,40})(?:：|:\s)\s*(\S.{5,})$/.exec(l); if (told) return { l, name: told[1].trim(), note: told[2].trim() };
    return m && m[1].trim() ? { l, ...perWhat({ name: m[1].trim(), price: m[2].trim() }) } : price ? { l, name: price[1].trim(), price: price[2] } : { l, name: l };
  });
  // a menu written with bare headings ("Bread / Sourdough $8 / Rye $7.50 / Pastries / …"): every line without a price
  // stands over two or more with one. One such line anywhere else, and they are all things sold without a price.
  const bare = lines.map((x, i) => (x.price ? -1 : i)).filter((i) => i >= 0);
  const heads = bare.length > 0 && bare[0] === 0 && bare.every((i) => lines[i + 1]?.price && lines[i + 2]?.price && lines[i].l.length <= 24);
  for (const x of lines) {
    const head = /^(?:[【\[［](.{1,24})[】\]］]|(.{1,24})[:：])$/.exec(x.l);
    if (head || (heads && !x.price)) { group = (head ? head[1] ?? head[2] : x.l).trim(); continue; }
    if (out.push({ name: x.name.slice(0, 120), ...(x.note ? { note: x.note } : {}), ...(x.price ? { price: x.price.slice(0, 40) } : {}), ...(group ? { group } : {}) }) >= MAX_OFFERS) break;
  }
  return out;
}

// i18n-skip-start
const AMOUNT = /^(.*?)[\s:：,，]*([+＋]?\s?(?:[¥￥$€£]|JPY|USD|RMB)?\s?\d[\d,.]*(?:\s?[-–—~〜至到]\s?[¥￥$€£]?\d[\d,.]*)?\s?(?:元|円|日元|块|刀|€|£|euros?|yen|dollars?|EUR|USD|JPY|起|~|〜)*(?:\s?[/／]\s?[^\s\d/／()（）]{1,6})?(?:\s?[（(][^）)]{1,10}[）)])?)\s*$/i;
const PRICE_INSIDE = /^(\D.*?)[\s:：,，]+((?:[¥￥$€£]\s?\d[\d,.]*(?:\s?[-–—~〜至到]\s?[¥￥$€£]?\s?\d[\d,.]*)?|\d[\d,.]*\s?(?:元|円|日元|块|€|£)?(?:\s?[-–—~〜至到]\s?[¥￥$€£]?\s?\d[\d,.]*)?\s?(?:元|円|日元|块|€|£|euros?|yen))(?:\s?[/／]\s?[^\s\d/／()（）]{1,6})?起?)[\s,，、:：–—-]+(\S.*)$/i;
const NO_AMOUNT = /^(.*?\S)[\s:：]+(面议|面議|单独报价|另议|询价|時価|时价|免费|免費|無料|応相談|要相談|要見積(?:もり)?|free|ask us|on request|consultar|gratis)$/i;
/** "老表估价 免费 只说能不能修": a word stands where the price would; only one that cannot be part of a sentence about the thing */
const WORD_INSIDE = /^(\S.*?)[\s:：]+(面议|面議|另议|时价|時価|免费|免費|無料|応相談|Free|FREE|Gratis|GRATIS)[\s,，、:：–—-]+(\S.*)$/;
/** a price belongs with the words that say what it is for or that it is the lowest: "£45 an hour sticking keys" is £45 an hour, "Trastes desde 180 €" costs from 180 € */
function perWhat(o: { name: string; price: string; note?: string }): { name: string; price: string; note?: string } {
  const from = /^(\S.*?)[\s:：,，]+(from|desde|a partir de)$/i.exec(o.name);
  const per = o.note ? /^((?:an?|per|each|por|la|al)\s(?:hour|half[- ]hour|day|night|week|month|year|person|head|piece|visit|session|lesson|class|hora|d[ií]a|noche|semana|mes|año|persona|sesi[oó]n|clase|unidad)|一?(?:小时|晚|天|位|人|次|节|個月|个月))(?:[\s,，、:：–—-]+(\S.*))?$/i.exec(o.note) : null;
  const note = per ? per[2] : o.note;
  return { name: from ? from[1] : o.name, price: [from?.[2].toLowerCase(), o.price, per?.[1]].filter(Boolean).join(" "), ...(note ? { note } : {}) };
}
const MONEY = /(?:[¥￥$€£]\s?\d[\d,.]*|\d[\d,.]*\s?(?:元|円|日元|块|€|£))(?:\s?[/／]\s?[^\s\d/／()（）]{1,6})?(?:起|〜|~)?/gi;
/** several things with their prices on one line ("珍珠奶茶18元 杨枝甘露25元 柠檬茶15元") are a line each; words after the last price stay with it */
function eachPriced(l: string): string[] {
  if ((l.match(MONEY) ?? []).length < 2) return [l];
  const parts = l.replace(MONEY, (m, at: number, all: string) => (/^\s+[^\s\d\-–—~〜至到（(+/]/.test(all.slice(at + m.length)) ? m + "\n" : m)).split("\n").map((x) => x.trim());
  if (parts.length > 1 && !(parts.at(-1)!.match(MONEY) ?? []).length) parts.splice(-2, 2, parts.slice(-2).join(" "));
  return parts;
}
const PRICE_END = /(?:[¥￥$€£]\s?\d[\d,.]*|\d[\d,.]*\s?(?:元|円|日元|块|€|£|eur(?:os?)?|usd|yen))\s*(?:起|~|〜|\+)?(?:\s?[/／]\s?[^\s\d/／()（）]{1,6})?(?:\s?[（(][^）)]{1,10}[）)])?\s*$/i;
const CLOCK = "(?:\\d{1,2}\\s?[:：.]\\s?\\d{2}|\\d{1,2}\\s?(?:am|pm|h)\\b|[上下]午\\s?\\d{1,2}|\\d{1,2}\\s?[点時时])";
const HOURS = new RegExp(CLOCK, "i");
const RANGE = new RegExp(CLOCK + "\\s?(?:[-–—~〜至到]|to|a)\\s?" + CLOCK, "i");
const ALL_DAY = /^(?:全年无休|全年無休|年中無休|每天|每日|毎日)?\s*(?:24\s?(?:小时|小時|時間|h(?:ours?|oras)?)|全天)\s*(?:营业|營業|営業|开放|開放|abierto|open)$|^open 24(?: hours|\/7)$|^abierto (?:las )?24 horas$/i;
const DAYS = /[周週][一二三四五六日末]|星期|礼拜|每天|全年|[月火水木金土日]曜|定休|毎日|平日|\b(?:mon|tue|wed|thu|fri|sat|sun|daily|weekdays?|weekends?|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bados?|domingos?|todos los d[ií]as|cerrado|closed)\w*|营业|営業|休息|horario|\bopen\b|\bhours\b/i;
const PLACE = /[路街道巷弄]\s?\d|\d+\s?[号號](?!码)|丁目|番地|〒|[都道府県].{1,6}[市区郡].{1,14}\d|\b\d{1,5}\s+[A-Z][\w.' -]{2,30}\s(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|boulevard|blvd|way|square|sq)\b\.?|\b\d{1,5},?\s+(?:bis\s+)?(?:rue|avenue|boulevard|bd|place|chemin|via|viale|piazza|corso)\s+\S|\b(?:calle|avenida|av(?:da)?\.?|paseo|plaza|carrer|c\/)\s+\S.*\d/i;
const DISTRICT = /^[\u4e00-\u9fff]{2,4}[市縣县都府][\u4e00-\u9fff]{1,5}[区區]$/;
const PHONE = /(?:\+|\()?\d[\d\s().-]{7,18}\d/;
const MAIL = /[^\s@，,:：<>()]+@[^\s@，,<>()]+\.[a-z]{2,}/i;
// a label in front of a value: which field it names (fax, post codes and order numbers name none)
const LABELS: ["address" | "hours" | "phone" | "email" | "none", RegExp][] = [
  ["none", /^(?:fax|传真|傳真|ファックス|邮编|郵便番号|postal code|post code|zip|c\.?\s?p\.?|订单号?|order|no\.|编号|番号|统一社会信用代码|税号|nif|cif|vat)(?![a-z])/i],
  ["address", /^(?:地址|住址|住所|所在地|address|adresse|direcci[oó]n)(?![a-z])/i],
  ["hours", /^(?:营业时间|營業時間|営業時間|开放时间|时间(?=[\s:：\d])|opening hours|hours|horario)(?![a-z])/i],
  ["phone", /^(?:电话|電話|手机|联系电话|tel[eé]fono|tel|phone|mobile|m[oó]vil|whatsapp|微信电话)(?![a-z])\.?/i],
  ["email", /^(?:邮箱|邮件|电子邮件|メール|e-?mail|correo)(?![a-z])/i],
];
// i18n-skip-end
/** a line of running text that holds a price list and more ("红富士 5斤 39.9元，10斤 69.9元，包邮。电话 0535…") is read piece by piece */
const sentences = (l: string): string[] => {
  const parts = l.split(/[，；。]|,(?!\d)|;/).map((x) => x.trim()).filter((x) => x.length > 1);
  return parts.filter((x) => PRICE_END.test(x)).length >= 2 ? parts : [l];
};
/** the first line of a pasted listing is its name when it ends as a place does ("💅小满美甲💅", "さくら整体院") and says nothing else */
const nameOnTop = (l: string | undefined): string | undefined => {
  const n = l?.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}）)]+$/gu, "") ?? "";
  return n.length >= 2 && n.length <= 24 && !/[\d,，、。:：]/.test(n) && (tradesAtEnd(n).some(isLocal) || ENDS_AS_PLACE.test(n)) && !!withoutTrade(n).replace(PLAIN, "").trim() ? n : undefined;
};
/**
 * Sort a description the person already has (a listing, a bio, a menu pasted from anywhere) into the intake's fields.
 * Every value is a line of their own text, moved, never reworded; what fits no field is returned as `rest` and stays
 * out. One line, one field: the first address, phone, email and description win, later ones go to `rest`.
 * Deliberately narrow: a fax number, a post code, a date or an order number is nobody's phone, a bare time or a line of
 * digits is nobody's description. A wrong guess here ends up on a public page, so an unsure line is left out.
 */
export function factsFromText(text: string): { facts: Facts; rest: string[] } {
  const lines = String(text ?? "").slice(0, 20_000).split(/\n|；/).map((l) => l.replace(/^[\s•·*\-–—]+/, "").trim()).filter((l) => l.length > 1).slice(0, 160).flatMap(sentences).flatMap(eachPriced);
  const out: Facts = {}; const offers: string[] = [], hours: string[] = [], rest: string[] = [];
  const cjk = /[\u3040-\u30ff\u4e00-\u9fff]/.test(text);
  const top = nameOnTop(lines[0]); if (top) { out.name = top; lines.shift(); }
  for (const l of lines) {
    if (l.length > 300) { rest.push(l); continue; }
    const label = LABELS.find(([, re]) => re.test(l))?.[0];
    const val = label ? l.replace(LABELS.find(([k]) => k === label)![1], "").replace(/^[\s:：.\-]+/, "").trim() : l;
    const phone = PHONE.exec(val)?.[0].trim() ?? ""; const digits = phone.replace(/\D/g, "");
    const phoneOk = digits.length >= 9 && digits.length <= 15 && !/\d{4}[-/.年]\s?\d{1,2}[-/.月]\s?\d{1,2}/.test(val);
    const words = val.replace(/[\d\s\p{P}\p{S}]/gu, "").length;
    if (label === "none" || !val) rest.push(l);
    else if (label === "email" || (!label && MAIL.test(val) && val.replace(MAIL, "").trim().length <= 12)) { const m = MAIL.exec(val)?.[0]; if (m && !out.email) out.email = m; else rest.push(l); }
    else if (label === "address") { if (!out.address && val.length <= 120) out.address = val; else rest.push(l); }
    else if (label === "hours") hours.push(val);
    else if (label === "phone") { if (phoneOk && !out.phone) out.phone = phone; else rest.push(l); }
    else if (/^open\b/i.test(val) && val.length <= 80 && (HOURS.test(val) || /\b(?:\d\s?days|daily|every\s?day|mon|tue|wed|thu|fri|sat|sun)/i.test(val))) hours.push(val); // "Open 7 days": the word is part of what it says
    else if (PRICE_END.test(val)) offers.push(val);
    else if (ALL_DAY.test(val) || RANGE.test(val) || (HOURS.test(val) && DAYS.test(val))) hours.push(val);
    else if ((PLACE.test(val) || DISTRICT.test(val)) && val.length <= 120) { if (!out.address) out.address = val; else rest.push(l); }
    else if (phoneOk && val.replace(PHONE, "").trim().length <= 4) { if (!out.phone) out.phone = phone; else rest.push(l); }
    else if (!out.about && val.length <= 160 && words >= (cjk ? 8 : 16) && words / val.replace(/\s/g, "").length >= 0.7) out.about = val;
    else rest.push(l);
  }
  if (offers.length) out.offers = parseOffers(offers.join("\n"));
  if (hours.length) out.hours = hours.slice(0, 4).join(cjk ? "；" : " · ").slice(0, 200);
  return { facts: out, rest };
}

// i18n-skip-start
const GOAL_WORDS: [Goal, RegExp][] = [
  ["get", /下载|试用|免费试|注册|ダウンロード|無料体験|無料トライアル|\b(?:download|free trial|try it|sign ?up|install|descargar|prueba gratis|registrarse)\b/i],
  ["book", /预约|預約|预定|订房|订位|挂号|予約|\b(?:book(?:ing)?|reserv\w+|appointment|cita)s?\b/i],
  ["buy", /购买|下单|网店|购物车|買う|購入|\b(?:buy|shop online|order online|checkout|cart|comprar|carrito|venta online)\b/i],
  ["contact", /联系|打电话|来电|電話して|电话预约|聯絡|\bcalls?\b|\bring us\b|ll[aá]ma(?:r|nos|me)\b|咨询|询价|留言|问い合わせ|相談|\b(?:contact|contacto|contactar|presupuesto|enquir\w+|inquir\w+|quote|get in touch)\b/i],
  ["visit", /到店|来店|怎么走|地址|営業時間|アクセス|\b(?:visit|directions|find us|walk-?in|visitar|horario)\b|c[oó]mo llegar/i],
];
const WORK_WORDS = /审批|審批|考勤|排班|台账|录入|统计|进销存|内部|勤怠|承認|申請|社内|集計|后台|後台|管理|看板|工单|工單|库存|庫存|报表|報表|ダッシュボード|管理画面|\b(?:admin|back ?office|approvals?|timesheets?|payroll|tracker|internal|aprobaci[oó]n|n[oó]minas?|interno|dashboard|panel|tickets?|inventory|inventario|pedidos|gesti[oó]n|administraci[oó]n|m[eé]tricas)\b/i;
/** "tickets $20" sells entry; "tickets" by itself is a support desk */
const atWork = (t: string): boolean => WORK_WORDS.test(t.replace(/\btickets?\b(?=\s*(?:are|cost|:)?\s*(?:[$€£¥]|\d|free|on sale|at the door))/gi, ""));
const SITE_WORDS = /官网|官網|网站|網站|主页|主頁|首页|首頁|网页|網頁|作品集|店铺页|落地页|产品页|宣传页|介绍页|介紹頁|单页|ランディングページ|LP\b|製品ページ|紹介ページ|ホームページ|サイト|\b(?:website|web ?site|site|landing ?page|home ?page|sitio(?: ?web)?|web (?:de|del|para))\b|p[aá]gina web|p[aá]gina de (?:aterrizaje|producto|inicio)|landing\b|(?:una|la|mi|nuestra) web\b|\bpage for (?:a|an|my|our)\b|p[aá]gina para (?:mi|un|una|nuestr[oa])\b/i;
// i18n-skip-end
/** a page people work in, said by its own words, whatever the trade */
export const forWork = (text: string): boolean => WORK_WORDS.test(text) && !wantsSite(text);
/** words about the page on screen ("加一个地图", "把电话改成…", "add a map"), not a request for another one */
export const asksChange = (text: string): boolean => /^\s*(?:请|麻烦|帮我|能不能|可以|想)*(?:把|加|添加|增加|再加|删|去掉|去除|移除|改|换|调|隐藏|不要|拿掉|刪|換)|^\s*(?:please |can you |could you )?(?:add|remove|delete|change|move|hide|replace|rename|put|make (?:it|the|this))\b|(?:追加|削除|変更|直)して|^\s*(?:añad|agreg|quita|cambia|elimina|pon )/i.test(text) && !(wantsSite(text) && tradesOf(text).length)
  && !(forWork(text) && /换成|換成|改成|改做|换做|\b(?:change|switch) (?:it |this |the page )?(?:in)?to\b|turn (?:it|this) into|に(?:変|替)えて|cambia\w* (?:a|por)\b/i.test(text)); // i18n-skip -- "换成库存管理页面" is another page
/** a page for the public about a business, as opposed to a tool someone works in */
export const wantsSite = (text: string): boolean => SITE_WORDS.test(text) || (!atWork(text) && !!readOccasion(text));

/** a request in clauses: a full stop ends one when a new sentence starts after it, not after a short form ("St. Mary's", "Crumb & Co. Ltd", "Avda. Sol"); "5,500円" is one number */
const clausesOf = (t: string): string[] => t.split(/(?<!\d),|,(?!\d)|[，、;；。\n]|(?<!(?:^|[^\p{L}])(?:\p{L}{1,2}|[Aa]ve|[Aa]vda|[Bb]lvd|[Ii]nc|[Ll]td|[Ss]ra|[Mm]rs|[Aa]pt|[Bb]ldg|[Tt]el|[Ss]te|[Uu]rb|[Ee]sq|[Pp]rof))\.(?:\s+(?=[\p{Lu}¿¡])|\s*$)|(?<=[ap]\.m\.)\s+(?=\p{Lu})(?!Mon|Tue|Wed|Thu|Fri|Sat|Sun|Daily|Every)/u).map((x) => x.trim()).filter(Boolean);

/** a name the request marks as one */
function labelledName(t: string): string | undefined {
  // a name: in quotes, after "called" / 叫 / 店名は / se llama, or set off by commas right after the kind of place ("my bakery, Crumb & Co, open…")
  return /[「『“"《]([^」』”"》]{2,120})[」』”"》]/.exec(t)?.[1]
    ?? /(?:店名(?:は|[是叫]做?)?|名叫做?|叫做?|という名前の|called|named|se llama|llamad[oa])\s*[:：]?\s*([^\s，,。.；;、][^，,。.；;、\n]{0,28}?)(?=\s*(?:[，,。.；;、\n]|$|\s(?:open|at|in|on|with|phone|tel|abierto|en)\b))/i.exec(t)?.[1]?.trim()
    ?? /\b(?:my|our|a|an|the|mi|nuestr[oa])\s+(?:[\w'-]+\s+){0,3}?[\w'-]+,\s*([A-ZÀ-Þ][\w&'’.\- ]{1,30}?)\s*(?=,|$)/.exec(t)?.[1]?.trim();
}

// i18n-skip-start
const SITE_NOUN = "(?:官方|公式)?(?:官网|网站|主页|首页|网页|落地页|ホームページ|ウェブサイト|サイト|HP|LP)";
// who is asking, or who the page is for: never the name of the place
const NOT_A_NAME = /^(?:是|不|[一两几][家个间款所座位名套]|某|这|那|我|你|您|他|她|咱|自己|本店|个|家人|私|僕|うち|当店|弊社)|(?:人|者|孩子|学生|家长|用户|会员|们|顾客|客户|老板|朋友|妈妈|爸爸|宝宝|老师|员工|读者|粉丝|同学|お客様|さん)$|[的の]|做|想|需要|可以/;
// words that describe a kind of place without naming one
const PLAIN = /素食|海鲜|有机|无人|亲子|二手|汽车|维修|纹身|全日制|24小时|作品|毕业|和食|ペット|事务所|事務所|[湖海河江山路街水乡村城][边辺头里中上]|市中心|郊区|家庭|家常|高端|精品|小型|大型|中型|连锁|独立|社区|本地|当地|街角|日式|中式|韩式|法式|意式|美式|西式|泰式|传统|现代|简约|个人|企业|公司|集团|工厂|机构|学校|培训|教育|课程|产品|新品|服务|活动|展会|展览|平台|系统|软件|应用|工具|项目|团队|自家|手冲|手工|体育|图书|博物|美术|儿童|宠物|猫咖|线上|实体|个体|个性|文艺|网红|特色|専門|自家焙煎|個人|会社|老人|社团|协会|东京|大阪|京都|上海|北京|广州|深圳|杭州|成都|香港|台北|東京|[店馆屋院所室厅堂铺]/g;
const ENDS_AS_PLACE = /整体$|食堂$|酒場$|美甲$|果园$|农场$|[店馆館屋房坊铺舗堂阁閣轩軒亭庵記记院]$|工作室$|事务所$|事務所$/;
/**
 * The name in "给青叶咖啡做个官网", "青叶咖啡的官网", "青葉珈琲のホームページ", "a website for Aoba Coffee": what is left
 * of the phrase once the words for the kind of place are taken out. Made *for* something that ends like a place it is `sure`: used as the name,
 * and the intake still asks (`understand`), so a wrong reading is put right there. "X的官网" is built the same for a name
 * and for a description ("素食餐厅的官网"), and "给老陈做" like "给会员做": those are only offered, they never reach a page by themselves.
 */
function guessName(t: string): { name: string; sure: boolean } | undefined {
  const cjk = (x: string | undefined, made: boolean) => {
    const n = x?.trim(); if (!n || n.length < 2 || n.length > 20 || NOT_A_NAME.test(n)) return;
    const own = withoutTrade(n).replace(PLAIN, "").replace(/\s/g, "");
    if (own.length < 2 || /[ないたる]$/.test(own)) return; // "おしゃれな", "新しい": a description
    const place = tradesAtEnd(n).some(isLocal) || ENDS_AS_PLACE.test(n);
    return made || place ? { name: n, sure: made && place } : undefined; // "旧书交换的网站" says what it is about
  };
  const clauses = clausesOf(t);
  for (const c of clauses.flatMap((x) => x.split(/[！!？?]/)).map((x) => x.trim())) {
    const for_ = new RegExp(`(?:给|帮|为|替)([^\\s].{1,20}?)(?:做|建|设计|搭|开发|制作|弄|写)(?:一下|[一]?[个份套张])?(?:新的?|简单的|漂亮的|好看的|正式的)?${SITE_NOUN}`).exec(c)?.[1];
    const of = new RegExp(`^(?:(?:请|麻烦|帮我|给我|我想|我要|想要|需要|想)*(?:做|建|设计|搭|制作|生成)(?:一下|[一]?[个份套张])?)?(.{2,20}?)[的の]?${SITE_NOUN}`).exec(c)?.[1];
    const n = cjk(for_?.replace(/^(?:我们?|咱们?|自己)(?:的|家的?)?(?:小?店|公司|工作室|品牌)?/, ""), true) ?? cjk(of, false); if (n) return n;
  }
  // "青叶咖啡，三轩茶屋的自家烘焙咖啡店官网": a name set off in front of what the place is. Offered as read, and asked about.
  if (clauses.length > 1 && clauses[0].length <= 12 && !WISH.test(clauses[0]) && (new RegExp(`${SITE_NOUN}$`).test(clauses[1]) || /[的の].*[店馆館院所室厅堂屋]$/.test(clauses[1]))) { const n = cjk(clauses[0], true); if (n?.sure) return n; }
  // Latin letters: only a phrase written as a name (capitals), and not when it goes on as a description ("for New York bakeries")
  const latin = /\b(?:[Ww]eb ?site|[Ss]ite|[Ll]anding(?: [Pp]age)?|[Hh]ome ?[Pp]age|[Ww]eb(?: [Pp]age)?|[Pp][aá]gina(?: web)?|[Ss]itio(?: web)?)\s+(?:for|para|de)\s+((?:[A-ZÀ-Þ][\w'’À-ÿ.-]*|&|\d+)(?:\s+(?:[A-ZÀ-Þ][\w'’À-ÿ.-]*|&|\d+|(?:and|of|the|de|del|la|y)(?=\s+[A-ZÀ-Þ])))*)(?=\s*(?:[,.;:!?\n(—–-]|$)|\s+(?:with|that|which|where|in|at|on|so|and|to|open|selling|con|en|que|y)\b)/;
  const n = clauses.map((c) => latin.exec(c)?.[1]).find(Boolean)?.replace(/[.,]+$/, "");
  if (!n || n.length > 40 || /^(?:A|An|My|Our|Your|Their|His|Her|This|Some|Mi|Tu|Un|Una|Nuestr[oa])\b/.test(n)) return;
  return /[A-Za-zÀ-ÿ]{2}/.test(withoutTrade(n).replace(/\b(?:new|small|local|online|modern|company|business|startup|the|and|of|de|la|el|kids|teens|mothers|fathers|parents|students|seniors|dogs?|cats?|pets?|vegan[oa]?|grooming)\b/gi, "")) ? { name: n, sure: true } : undefined;
}
// i18n-skip-end

// i18n-skip-start
// a wish about the page, a comparison or a plan: not something the place says about itself
const WISH = new RegExp(`${SITE_NOUN}|页面|页|风格|颜色|配色|色调|字体|照片|图片|按钮|菜单|价目|价格|预约|预定|联系|介绍|展示|显示|目标|受众|客户|用户|放|加上|包括|参考|类似|模仿|好像|竞品|隔壁|对面|附近有|要|想|需|可以|希望|不|请|帮|给|叫|名|作って|作り|してほしい|欲しい|たい|できる|よう|予約|メニュー|写真|ください|\\b(?:want|need|should|please|like|similar|look|feel|show|include|with|page|website|site|called|named|menu|photos?|book(?:ing)?|online|orders?|colou?rs?|target|customers?|prices?|quiero|necesito|como|p[aá]gina|web|sitio|llamad[oa]|se llama)\\b`, "i");
/**
 * The line a place says about itself, written into the request ("三轩茶屋的自家烘焙咖啡店，每天现烤"): a clause that ends on
 * the kind of place and says more than that, with the one after it when that is no wish about the page. Only offered:
 * whether a sentence is for the page or for us is the person's to say.
 */
function guessAbout(t: string): string | undefined {
  const plain = (c: string | undefined): c is string => !!c && !WISH.test(c) && !/\d{3}|\d[:：]\d|\d\s*(?:元|円|日元|€|\$)|[$¥€]\s*\d/.test(c) && !HOURS.test(c) && !(DAYS.test(c) && /休|营业|開|开门|开放|open|close|cerrad|abiert/i.test(c)); // "每天现烤" is about the bread, "每天营业" about the hours
  for (const sentence of t.split(/[。！!？?\n]|\.\s+(?=[A-ZÀ-Þ])/)) {
    const cs = clausesOf(sentence);
    const i = cs.findIndex((c) => {
      if (!plain(c) || c.length > 80) return false;
      if (/[\u3040-\u9fff]/.test(c)) return (tradesAtEnd(c).some(isLocal) || ENDS_AS_PLACE.test(c)) && c.replace(/^(?:我们)?(?:是|在)?(?:一[家间个所])?/, "").length >= 6;
      return /^(?:an?|the|we(?:'re| are)|un[ao]?|somos)\s/i.test(c) && tradesOf(c).some(isLocal) && c.split(/\s+/).length >= 4;
    });
    if (i < 0) continue;
    const next = cs[i + 1], cjk = /[\u3040-\u9fff]/.test(cs[i]);
    return cs[i] + (plain(next) && next.length <= 24 ? (cjk ? (/[\u3040-\u30ff]/.test(t) ? "、" : "，") : ", ") + next : "");
  }
}
// i18n-skip-end

/** a budget, a threshold or a count is not something sold ("人均 50 元", "满 3000 円", "座位20") */
const NOT_SOLD = /^(?:人均|每人|面积|座位|电话|房间|楼层|员工|成立|开业|至少|最多|不到|超过|共|第|预算|大约|约|满|起|budget|about|around|over|from|desde|presupuesto|予算|約|平均)/i; // i18n-skip
// i18n-skip-start
/** what it does, listed after its own label ("功能：拍小票记账，按月对账", "Features: scan receipts, monthly summaries"): word for
 *  word, never from a sentence without the label. What a place's page should do ("网站功能：在线预约") is a wish about the page. */
const LISTED = /(?:^|[^\p{L}]|[，。；])((?:主要|核心)?(?:功能|特点|特色|卖点|亮点|機能|特徴)|服务(?:项目)?|サービス(?:内容)?|features|services|funciones|caracter[ií]sticas|servicios)(?:有|包括|は)?\s*[:：]\s*([^。！!？?\n]+?)(?=[。！!？?\n]|\.(?:\s|$)|$)/iu;
function listed(t: string, place: boolean): { name: string }[] {
  const m = LISTED.exec(t); if (!m || (place && !/服务|サービス|servic/i.test(m[1]))) return [];
  const items = m[2].split(/(?<!\d)[，,]|[，,](?!\d{3})|[、；;]|\s+(?:and|y)\s+(?=[^，,]*$)/).map((x) => x.trim().replace(/^(?:以及|还有|(?:和|and|y)\s)\s*/i, "").trim()).filter((x) => x.length >= 2 && x.length <= 48);
  return items.length >= 2 && items.length <= 12 ? items.filter((x) => !parseOffers(x).some((o) => o.price) && !HOURS.test(x)).map((name) => ({ name })) : [];
}
// i18n-skip-end
/** what the request itself already says. Only things that can be read without guessing. */
export function readFacts(text: string): Facts {
  const t = text ?? "";
  const guess = guessName(t), name = labelledName(t) ?? (guess?.sure ? guess.name : undefined);
  // hours and an address written into the request are read the way a pasted description is, clause by clause
  const clauses = clausesOf(t);
  const said = factsFromText(clauses.join("\n")).facts;
  // things sold with a price, written into the request ("手冲 38 元，拿铁 32 元"); a label before a colon is not part of the name
  const offers = (said.offers ?? []).filter((o) => o.price).map((o) => ({ ...o, name: o.name.replace(/^[^:：]{1,12}[:：]\s*/, "").replace(new RegExp(`^.*${SITE_NOUN}\\s+`), "") })).filter((o) => o.name);
  // one thing with its price is enough ("可颂 18 元"); a budget or a threshold is not something sold ("人均 50 元", "满 3000 円")
  const sold = offers.filter((o) => !NOT_SOLD.test(o.name));
  // "换机油200 补胎50 洗车30": two or more in a row, each a name with its number, are a list even without the currency
  const bare = clauses.map((c) => c.split(/\s+/).filter((w) => /^[\u4e00-\u9fff]{2,8}\d{1,5}$/.test(w) && !NOT_SOLD.test(w))).find((x) => x.length >= 2);
  if (!sold.length && bare) sold.push(...bare.map((w) => ({ name: w.replace(/\d+$/, ""), price: /\d+$/.exec(w)![0] })));
  sold.unshift(...listed(t, tradesOf(t).some(isLocal)).filter((x) => !sold.some((o) => o.name === x.name)));
  // the closed day is often its own clause right after the hours ("11:00〜22:00、水曜定休")
  const closed = clauses.find((c) => /定休|休み|休息|休业|休業|閉店|closed|cerrado/i.test(c) && !/\d{1,2}[:：]\d{2}/.test(c) && c.length <= 24);
  const hours = said.hours && closed && !said.hours.includes(closed) ? `${said.hours}${/[\u3040-\u9fff]/.test(closed) ? "、" : ", "}${closed}` : said.hours;
  const phone = /(?:\+?\d[\d\-() ]{7,16}\d)/.exec(t)?.[0];
  const email = /[^\s@，,]+@[^\s@，,]+\.[a-z]{2,}/i.exec(t)?.[0];
  const link = /https?:\/\/[^\s<>"，。、）)]+/i.exec(t)?.[0];
  const occasion = atWork(t) ? undefined : readOccasion(t), choices = readChoices(t);
  // the area alone is where it is, when nothing more exact is said ("给我的店做个官网，在三轩茶屋")
  const area = isLocal(tradesOf(t)[0]) && !occasion ? clauses.map((c) => /^(?:开在|位于|在)([\u4e00-\u9fff]{2,12})$/.exec(c)?.[1]).find((x) => x && !/网|線|线|手机|页|这|那|里|上|下|家$|一起|周|月|日|年/.test(x)) : undefined; // i18n-skip
  if (occasion) sold.splice(0, sold.length, ...sold.filter((o) => !isFee(o.name)));
  return tidyFacts({ ...(occasion ? { occasion } : {}), ...(choices.length ? { choices } : {}), link, name: (name ?? occasion?.what)?.replace(/^["'“「『]+|["'”」』]+$/g, ""), phone: phone ?? said.phone, email, ...(hours && !occasion ? { hours } : {}), ...(sold.length ? { offers: sold } : {}), ...(said.address && said.address !== name ? { address: said.address.replace(/^(?:en|at|in|位于|在)\s+/i, "") } : area ? { address: area } : {}), trade: tradesOf(t)[0], goal: occasion ? (link ? "get" : wantsSignUp(t) ? "book" : "visit") : GOAL_WORDS.find(([, re]) => re.test(t))?.[0] });
}

export interface Question { key: FactKey; ask: string; why: string; kind: "text" | "lines" | "choice"; options?: { value: string; label: string }[]; placeholder?: string; /** an answer read from the request that is not certain enough to use: one press takes it */ suggest?: string }
export interface Understanding {
  /** a public website, or a tool page (the composer's scenes handle those) */
  site: boolean;
  /** a product used on a screen: a picture of that screen says more than any photo */
  screen: boolean;
  heard: { label: string; value: string }[];
  /** asked in this order; each one changes what is on the page */
  questions: Question[];
  /** facts a visitor would look for that are still not given */
  missing: FactKey[];
}

const TRADE_LABEL: Record<Trade, string> = {
  cafe: tr("咖啡店、茶饮店"), bakery: tr("面包店、甜品店"), restaurant: tr("餐厅"), hotel: tr("酒店、民宿"), clinic: tr("诊所、牙科"), wellness: tr("瑜伽、健身、美容"), law: tr("律所、会计、税务"), wedding: tr("婚礼"),
  retail: tr("零售门店"), "consumer-product": tr("消费品牌、网店"), agency: tr("营销或广告公司"), studio: tr("设计、摄影工作室"), workshop: tr("手作工坊"), devtool: tr("开发者工具"), ai: tr("AI 产品"), fintech: tr("金融、支付"),
  saas: tr("SaaS 产品"), hardware: tr("硬件产品"), game: tr("游戏"),
};
const GOAL_LABEL: Record<Goal, string> = { visit: tr("到店里来"), book: tr("预约"), contact: tr("留下联系方式或来问价"), buy: tr("直接买"), get: tr("下载或开始试用") };
/** places people go to: hours and an address matter there, and not for a product */
const LOCAL: Trade[] = ["cafe", "bakery", "restaurant", "hotel", "clinic", "wellness", "law", "wedding", "retail", "studio", "workshop"];
export const tradeLabel = (t: Trade): string => TRADE_LABEL[t];
export const goalLabel = (g: Goal): string => GOAL_LABEL[g];
export const isLocal = (t?: Trade): boolean => !!t && LOCAL.includes(t);
/** what is used on a screen, or belongs to nobody's premises */
const NO_PREMISES = /产品官网|產品|产品页|product (?:web)?(?:site|page)|製品|página de producto|软件|軟體|应用(?!心理)|\bapp\b|小程序|平台|系统|插件|网店|线上|在线|个人主页|个人网站|简历|作品集|博客|电子书|播客|アプリ|ソフト|ツール|プラグイン|オンライン|ブログ|個人サイト|software|platform|\btool\b|plug-?in|extension|online|saas|blog|podcast|newsletter|résumé|resume|\bcv\b|personal (?:site|website|page)|aplicaci[oó]n|plataforma|en l[ií]nea|curr[ií]culum/i; // i18n-skip
const SOFTWARE = /软件|軟體|应用(?!心理)|\bapp\b|小程序|平台|插件|アプリ|ソフト|ツール|プラグイン|software|platform|\btool\b|plug-?in|extension|saas|aplicaci[oó]n|plataforma/i; // i18n-skip
/**
 * Whether people go there. A list of trades can never name them all: a tofu maker, a climbing hall and a canoe guide were
 * once taken for software, told "what it does", and never asked when they open. So a business is a place unless its
 * trade or its words say it is not; an address or hours that were given settle it.
 */
export const isPlace = (text: string, f: Pick<Facts, "trade" | "hours" | "address" | "occasion">): boolean => isLocal(f.trade) || !!f.hours || !!f.address || (!f.trade && !f.occasion && !NO_PREMISES.test(text));

/** facts from the request merged under the ones the person typed in the form (the form wins) */
export const mergeFacts = (text: string, given?: Facts): Facts => { const a = readFacts(text), b = tidyFacts(given); return tidyFacts({ ...a, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v != null && (!Array.isArray(v) || v.length))) }); };

/** what is asked about a fact, and what it does for a visitor: the same words before the page is made and on the page itself */
const QUESTIONS: Partial<Record<FactKey, Omit<Question, "key">>> = {
  name: { kind: "text", ask: tr("叫什么名字？"), why: tr("客人靠它记住你、再找到你；会放在最上面和页脚"), placeholder: tr("例如：青叶咖啡") },
  about: { kind: "text", ask: tr("用一句话说你们做什么、给谁"), why: tr("第一次来的人靠这句知道来对了没有；会原样放在名字下面，不会替你编"), placeholder: tr("自家烘焙咖啡店，每天现烤") },
  offers: { kind: "lines", ask: tr("卖什么、做什么？一行一项，后面可以写价格"), why: tr("客人用它决定要不要来；会排成价目表"), placeholder: tr("手冲咖啡 650 円\n拿铁 580 円") },
  hours: { kind: "text", ask: tr("营业时间？"), why: tr("免得客人白跑一趟；照你写的原样显示"), placeholder: tr("周三至周一 8:00–20:00") },
  address: { kind: "text", ask: tr("地址？"), why: tr("客人点一下就打开地图"), placeholder: tr("东京都世田谷区三轩茶屋 2-14-3") },
  phone: { kind: "text", ask: tr("电话？"), why: tr("手机上点一下就能拨"), placeholder: "03-1234-5678" },
  link: { kind: "text", ask: tr("下载或试用的链接？"), why: tr("最显眼的按钮会通到这里；不填就不放这个按钮，不会放一个点了没反应的"), placeholder: "https://" },
};
export const gapQuestion = (key: FactKey, occasion = false): Question => ({ key, ...QUESTIONS[key]!, ...(occasion && key === "about" ? { ask: tr("用一句话说这是个什么活动"), why: tr("第一次听说的人靠这句决定来不来；会原样放在名字下面，不会替你编"), placeholder: tr("一起看一部老电影，看完聊一会儿") } : {}) });
export const isOccasion = (text: string): boolean => !!readFacts(text).occasion;

export function understand(text: string, given?: Facts): Understanding {
  const f = mergeFacts(text, given);
  // a back office for a shop is a page to work in, even though "shop" is a local trade
  const site = wantsSite(text) || !!given?.name || (!!f.trade && isLocal(f.trade) && !WORK_WORDS.test(text));
  const named = findTerms(affirmed(text)).filter((x) => x.how.kind === "use").map((x) => x.zh);
  const ruled = text.replace(affirmed(text), "").trim();
  const heard: Understanding["heard"] = [];
  heard.push({ label: tr("页面类型"), value: site ? tr("对外的网站") : tr("工作用的页面") });
  if (f.trade) heard.push({ label: tr("行业"), value: TRADE_LABEL[f.trade] });
  if (f.name) heard.push({ label: tr("名字"), value: f.name });
  if (f.goal) heard.push({ label: tr("访客最该做的事"), value: f.occasion && f.goal !== "visit" ? tr("报名") : f.occasion ? tr("看时间和地点") : GOAL_LABEL[f.goal] });
  if (named.length) heard.push({ label: tr("点名要的"), value: [...new Set(named)].slice(0, 6).join(LIST_SEP) });
  if (ruled && ruled !== text.trim()) heard.push({ label: tr("不要的"), value: tr("已排除你说不要的部分") });
  if (f.about) heard.push({ label: tr("一句话介绍"), value: f.about });
  if (f.hours) heard.push({ label: tr("营业时间"), value: f.hours });
  if (f.address) heard.push({ label: tr("地址"), value: f.address });
  if (f.occasion) heard.push({ label: tr("什么时候、在哪"), value: [f.occasion.date, f.occasion.time, f.occasion.place, f.occasion.seats, f.occasion.price].filter(Boolean).join(LIST_SEP) });
  for (const c of f.choices ?? []) heard.push({ label: c.name, value: c.options.join(LIST_SEP) });
  if (f.phone) heard.push({ label: tr("电话"), value: f.phone });
  if (f.link) heard.push({ label: tr("按钮通到"), value: f.link });
  // what is sold, as it will read on the page: every item, so a dropped one is seen before the page is made
  if (f.offers?.length) heard.push({ label: tr("卖什么"), value: f.offers.map((o) => (o.price ? `${o.name} ${o.price}` : o.name)).join(LIST_SEP) });
  if (!site) return { site, screen: false, heard, questions: [], missing: [] };

  const local = isPlace(text, f);
  const q: Question[] = [];
  const guess = !given?.name?.trim() && !labelledName(text) ? f.name : undefined; // read from the sentence: asked all the same, and it stands if nothing else is written
  if (guess) q.push({ key: "name", kind: "text", ask: tr("名字是「{name}」吗？", { name: guess }), why: tr("从你的话里读到的。对就空着，不对就写上正确的"), placeholder: guess });
  if (!f.name) q.push({ ...gapQuestion("name"), suggest: guessName(text)?.name });
  if (!f.trade && !f.occasion) q.push({ key: "trade", kind: "choice", ask: tr("是哪一行？"), why: tr("决定配色、字体和首屏的排法"), options: (["cafe", "restaurant", "clinic", "wellness", "law", "studio", "retail", "consumer-product", "saas"] as Trade[]).map((t) => ({ value: t, label: TRADE_LABEL[t] })) });
  if (!f.about) q.push({ ...gapQuestion("about", !!f.occasion), suggest: guessAbout(text) });
  if (!f.goal) q.push({ key: "goal", kind: "choice", ask: tr("访客看完最该做哪一件事？"), why: tr("决定最显眼的那个按钮，以及页面有没有预约或联系表单"), options: (Object.keys(GOAL_LABEL) as Goal[]).map((g) => ({ value: g, label: GOAL_LABEL[g] })) });
  if (!f.offers?.length && !f.occasion) q.push(gapQuestion("offers"));
  if (local && !f.hours && !f.occasion) q.push(gapQuestion("hours"));
  if ((local || f.occasion) && !f.address && !f.occasion?.place) q.push(gapQuestion("address"));
  if (f.goal === "get" && !f.link) q.push(gapQuestion("link"));
  if (!f.phone && !f.occasion && (local || !f.trade || f.goal === "contact" || f.goal === "book")) q.push(gapQuestion("phone"));
  return { site, screen: !local && !f.occasion && (SOFTWARE.test(text) || ["saas", "devtool", "ai", "fintech"].includes(f.trade ?? "")), heard, questions: q, missing: q.map((x) => x.key).filter((k) => k !== "name" || !guess) };
}

const MISSING_NOTE: Record<FactKey, string> = {
  name: tr("名字"), about: tr("一句话介绍"), trade: tr("行业"), goal: tr("访客最该做的事"), offers: tr("卖什么、多少钱"), hours: tr("营业时间"), address: tr("地址"), phone: tr("电话"), link: tr("下载或试用的链接"),
};
/** what the page as it stands still lacks, of the things the intake found missing: a price list added by hand counts */
export function stillMissing(keys: FactKey[], elements: Record<string, { type: string; props: Record<string, any> }>): FactKey[] {
  const els = Object.values(elements), gap = new Set(placeholderTexts());
  const real = (v: unknown) => typeof v === "string" && !!v.trim() && !gap.has(v);
  const of = (...types: string[]) => els.filter((e) => types.includes(e.type)).map((e) => e.props);
  const links = els.flatMap((e) => (Array.isArray(e.props.actions) ? e.props.actions : [])).map((a) => String(a?.href ?? ""));
  const here: Partial<Record<FactKey, () => boolean>> = {
    name: () => of("Site").some((p) => real(p.product)),
    about: () => of("Hero").some((p) => real(p.lead)),
    offers: () => of("SizePicker").some((p) => p.sizes?.length) || [...of("PriceMenu").flatMap((p) => (p.groups ?? []).flatMap((g: any) => g?.items ?? [])), ...of("PictureList").flatMap((p) => p.items ?? [])].some((x: any) => real(x?.name)) || of("FeatureList").some((p) => [p.lead, ...(p.items ?? [])].some((x: any) => real(x?.title) && !gap.has(x?.body))),
    hours: () => of("StoreLocation").some((p) => real(p.hours)) || of("OpeningHours").some((p) => p.days?.length && !JSON.stringify(p.days).includes(tr("营业时间写在这里"))),
    address: () => of("StoreLocation").some((p) => real(p.address)),
    phone: () => of("StoreLocation").some((p) => real(p.phone)) || links.some((h) => h.startsWith("tel:")),
    link: () => links.some((h) => /^https?:/.test(h)),
  };
  return keys.filter((k) => !here[k]?.());
}

export const missingLabel = (k: FactKey): string => MISSING_NOTE[k];

/**
 * One public website from the person's facts. Sections exist only for facts that were given.
 * Returns the root key and what is still missing.
 */
/** how many feature cards the request asks for by number, if it does ("三张特性卡片", "three feature cards", "3つの特徴") */
// i18n-skip-start
const NUM: Record<string, number> = { 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, two: 2, three: 3, four: 4, five: 5, six: 6, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 };
export function askedCards(text: string): number | undefined {
  const m = /(\d|[两二三四五六]|two|three|four|five|six|dos|tres|cuatro|cinco|seis)\s*(?:张|个|條|条|つの|項目の?)?\s*(?:特性|特点|卖点|亮点|功能|特徴|機能|(?:key\s+)?features?|benefits?|caracter[ií]sticas?|ventajas?)/i.exec(text ?? "")
    ?? /(?:features?|caracter[ií]sticas?)\s*(?:cards?|tarjetas?)?\s*[x×(（]?\s*(\d)/i.exec(text ?? "");
  if (!m) return undefined;
  const n = /\d/.test(m[1]) ? Number(m[1]) : NUM[m[1].toLowerCase()];
  return n >= 2 && n <= 6 ? n : undefined;
}
// i18n-skip-end
/** the marked gaps a generated site may contain: a page still holding one of these is not ready to put online */
export const placeholderTexts = (): string[] => [tr("名称写在这里"), tr("价格写在这里"), tr("营业时间写在这里"), tr("地址写在这里"), tr("店名写在这里"), tr("名字写在这里"), tr("用一句话写它替用户做了什么。"), tr("商品名写在这里"), tr("优惠码写在这里"), tr("这里写网站用 Cookie 做什么。"),
  // the marked gaps a block added by hand starts with (compose.ts blankProps)
  tr("选项一写在这里"), tr("选项二写在这里"), tr("比较的项目写在这里"), tr("这里贴客人的原话"), tr("说这句话的人"), tr("这里写你最想说的一件事"), tr("第二件事写在这里"), tr("第三件事写在这里"), tr("数字写在这里"), tr("出处写在这里"), tr("哪一天写在这里"),
  tr("标题写在这里"), tr("内容写在这里"), tr("选项写在这里"), tr("项目写在这里"), tr("方案名写在这里"), tr("问题写在这里"), tr("按钮上的字写在这里"), tr("说明写在这里。")];

/** the parts of a business site that can be arranged, and how each can be set (a model's design plan, or the rules' default) */
export type SectionId = "photos" | "offers" | "team" | "visit" | "contact";
export type SectionTone = "plain" | "tint" | "wash" | "deep";
export interface SitePlan {
  order?: SectionId[];
  tone?: Partial<Record<SectionId, SectionTone>>;
  look?: { offers?: "lines" | "columns" | "large" | "tiles" | "cards" | "centred"; team?: "rows" | "columns" | "names"; visit?: "row" | "stack" | "split" };
}
export const SECTION_IDS: readonly SectionId[] = ["photos", "offers", "team", "visit", "contact"];

/** The facts a business page is really made from: what was given, what the request itself says, and the main action the
 *  page takes when nobody named one. The page and the design plan both start here: the designer was once handed only
 *  the given facts, so a request that said everything in one sentence looked to it like a page with no sections. */
export function siteFacts(text: string, given?: Facts): Facts & { goal: Goal } {
  const f = mergeFacts(text, given);
  return { ...f, goal: f.goal ?? (isPlace(text, f) && (isLocal(f.trade) || f.hours || f.address) ? "visit" : "contact") };
}

const choicesOf = (b: SpecBuilder, choices: Facts["choices"]): string[] => (choices ?? []).map((c) => b.el("ChoiceGroup", { title: c.name, layout: "chips", options: c.options.map((label) => ({ label, value: label })) }));
/** side by side in twos; one alone takes the row */
const pickRows = (b: SpecBuilder, keys: string[]): string[] => Array.from({ length: Math.ceil(keys.length / 2) }, (_, i) => { const two = keys.slice(i * 2, i * 2 + 2); return b.row(...two.map((k) => [two.length === 2 ? 6 : 12, k] as [number, string])); });

export function businessSite(b: SpecBuilder, text: string, given?: Facts, hero?: string, plan?: SitePlan): { key: string; missing: FactKey[] } {
  const f = siteFacts(text, given);
  const u = understand(text, given);
  const local = isPlace(text, f), known = isLocal(f.trade);
  const name = f.name ?? (known ? tr("店名写在这里") : tr("名字写在这里")); // the request is not a name: a page headed "A website for my bakery" would be worse than a plain placeholder
  const goal = f.goal;
  const nav: { label: string; href?: string }[] = [];
  const kids: string[] = [];
  const trades = [...(f.trade ? [f.trade] : []), ...tradesOf(text)]; // every trade the request names, the stated one first

  const when = f.occasion, signUp = !!when && goal === "book";
  const primary = signUp || (when && wantsSignUp(text)) ? tr("报名") : when && goal === "get" ? tr("去报名或买票") : goal === "get" ? (/试用|免费试|無料|trial|try|prueba/i.test(text) ? tr("免费试用") : /注册|sign ?up|registr/i.test(text) ? tr("注册") : /下载|ダウンロード|download|descarg|\bapp\b/i.test(text) ? tr("下载") : tr("开始使用")) : goal === "book" ? tr("预约") : goal === "buy" ? tr("看看有什么") : goal === "contact" ? tr("联系我们") : tr("怎么来");
  // every button goes somewhere: the main one to the part of the page that does what it says, the phone one dials
  const hasForm = goal === "book" || goal === "contact";
  let target: string | null = when && !hasForm ? "ticket" : hasForm ? "contact" : goal === "buy" && f.offers?.length ? "offers" : f.hours || f.address || f.phone ? "visit" : f.offers?.length ? "offers" : null;
  if (goal === "get") target = null; // the button leaves the page: it goes to the link given, or is not there
  // the button says where it goes: with no hours, address or phone, "how to get here" would land on the prices
  const services = trades.some((x) => ["clinic", "wellness", "law", "agency", "studio", "workshop", "wedding"].includes(x));
  const lead = target === "ticket" ? tr("看时间和地点") : target === "offers" && goal !== "buy" ? (services ? tr("看服务和价格") : tr("看看有什么")) : target === "visit" && !f.address ? (f.hours ? tr("营业时间") : tr("电话")) : primary; // "how to get here" needs a here
  const actions: { label: string; primary?: boolean; icon?: string; href?: string }[] = goal === "get" ? (f.link ? [{ label: primary, primary: true, href: f.link }] : []) : target ? [{ label: lead, primary: true, href: "#" + target }] : []; // nowhere to lead yet (no hours, address, phone or list given) → no main button, never one that does nothing
  if (f.phone) actions.push({ label: tr("打电话 {phone}", { phone: f.phone }), icon: "phone", href: "tel:" + f.phone.replace(/[^+\d]/g, "") });
  // a picture the person tied to something they sell is shown with it (two or more make a row of picture cards); the rest
  // are pictures of the place and go to the first screen and the photo section as before
  const tied = (f.images ?? []).filter((x) => x.of && f.offers?.some((o) => o.name === x.of));
  const cards = tied.length >= 2 ? tied : [];
  const pics = (f.images ?? []).filter((x) => !cards.includes(x));
  const facts = [f.hours && { label: tr("营业时间"), value: f.hours }, f.address && { label: tr("地址"), value: f.address }, f.phone && { label: tr("电话"), value: f.phone }].filter(Boolean) as { label: string; value: string }[];
  // a picture layout only with the person's own pictures; a place with a picture and facts opens on both
  const auto = when && !pics.length ? "editorial" : pics.length >= 3 ? heroLayoutForImages(text, 3) ?? "collage" : pics.length && local && facts.length ? "place" : pics.length ? (local ? "photo" : "product") : "word"; // no picture: the name is the picture, set as wide as the screen
  // a first screen asked for by name is used when the page has the pictures it shows; it is decided here, before the
  // pictures are shared out, so the ones it has no room for still go to the photo section
  const layout = hero && hero in HERO_PICS && HERO_PICS[hero as keyof typeof HERO_PICS] <= pics.length ? hero : auto;
  // the "place" first screen already shows hours and address, so there is no separate section to jump to
  if (target === "visit" && layout === "place") { target = null; actions.shift(); } // and no button that would lead nowhere
  // the first screen takes as many pictures as its layout shows; the rest are not dropped, they get a section of their own
  const inHero = Math.max(1, HERO_PICS[layout as keyof typeof HERO_PICS] ?? 3);
  kids.push(b.el("Hero", { title: name, ...(f.about ? { lead: f.about } : {}), actions, layout, ...(pics.length ? { images: pics.slice(0, inHero) } : {}), ...(facts.length && layout === "place" ? { facts: facts.slice(0, 3) } : {}) }));
  // hours, address and phone are shown once: on the "place" first screen, or else in the when-and-where band below
  // (the strip under any other first screen said the same thing a few hundred pixels before the band did)

  if (when && (signUp || goal === "get")) nav.push({ label: tr("时间和地点"), href: "#ticket" });
  if (when) kids.push(b.el("Section", { id: "ticket" }, [b.row([12, b.el("EventTicket", { title: when.what ?? name, date: when.date, ...(when.time ? { time: when.time } : {}), ...(when.place ?? f.address ? { place: when.place ?? f.address } : {}), ...(when.seats ? { seats: when.seats } : {}), ...(when.price ? { price: when.price } : {}) })])]));
  const at: Record<string, number> = {}; // where each section landed, so the page can be put in the order its trade is read in
  const works = trades.some((x) => x === "studio" || x === "agency" || x === "wedding" || x === "workshop"); // their pictures are the work: each keeps its caption
  // pictures the first screen has no room for are shown, not dropped: the person sent them to be seen
  at.photos = kids.length;
  if (pics.length > inHero) kids.push(b.el("Section", { id: "photos", tone: "wide" }, [b.row([12, b.el("Gallery", { title: tr("照片"), images: pics.slice(inHero).map((x) => ({ src: x.src, alt: x.alt, ...(works && !unnamedPic(x.alt) ? { caption: x.alt } : {}) })) })])]));
  at.offers = kids.length;
  // a product (not a place) lists what it does, not a price list: lines with no price become features; cards asked for
  // by number ("三张特性卡片") with nothing to put in them are left as gaps marked to be filled, never written for the person
  const asFeatures = !local && (f.offers?.length ?? 0) >= 3 && f.offers!.every((o) => !o.price); // FeatureList shows one lead and two or more beside it
  // a product told with both: what it does (three or more lines with no price) is not part of its price list
  const does = !local && !services && goal !== "buy" && !asFeatures ? (f.offers ?? []).filter((o) => !o.price && !cards.some((c) => c.of === o.name)) : [];
  const both = does.length >= 3 && does.length <= 7;
  const feats = both ? does.map((o) => ({ title: o.name, body: o.note ?? "" })) : asFeatures ? f.offers!.slice(0, 7).map((o) => ({ title: o.name, body: o.note ?? "" })) : (askedCards(text) ?? 0) >= 3 ? Array.from({ length: askedCards(text)! }, (_, i) => ({ title: tr("第 {n} 个特点：写在这里", { n: i + 1 }), body: tr("用一句话写它替用户做了什么。") })) : [];
  if (feats.length >= 3) {
    const id = asFeatures ? "offers" : "features"; // cards still to be written can stand beside a price list: never two parts with one id
    nav.push({ label: tr("能做什么"), href: "#" + id });
    kids.push(b.el("Section", { id, title: tr("能做什么") }, [b.row([12, b.el("FeatureList", { lead: feats[0], items: feats.slice(1) })])]));
  }
  if (f.offers?.length && !asFeatures) {
    nav.push({ label: goal === "buy" ? tr("商品") : tr("价目"), href: "#offers" });
    const pictured = cards.map((c) => ({ ...f.offers!.find((o) => o.name === c.of)!, image: { src: c.src, alt: c.alt } })).filter((x, i, all) => all.findIndex((y) => y.name === x.name) === i);
    // sizes are drawn and pressed, not listed as three things for sale; what can be chosen stands beside them
    const sized = f.offers.filter((o) => isSize(o.name)).map((o) => ({ label: o.name, amount: o.note, price: amountOf(o.price ?? ""), currency: /円|日元|yen|JPY/i.test(o.price ?? "") ? "JPY" : /元|块|RMB/i.test(o.price ?? "") ? "CNY" : /\$|USD/.test(o.price ?? "") ? "USD" : /€|euros?/i.test(o.price ?? "") ? "EUR" : /£/.test(o.price ?? "") ? "GBP" : null })); // i18n-skip
    const one = f.offers.filter((o) => isSize(o.name)), single = new Set(one.map((o) => o.group ?? "")).size === 1 && new Set(one.map((o) => o.name)).size === one.length && one.every((o) => isPlainPrice(o.price ?? "")); // the sizes of one thing, each at one price; anything else stays a list, word for word
    const cups = single && sized.length >= 2 && sized.length <= 6 && new Set(sized.map((s) => s.currency)).size === 1 && sized[0].currency && sized.every((s) => Number.isInteger(s.price) || s.price < 1000) ? sized : [];
    const plain = f.offers.filter((o) => !pictured.some((x) => x.name === o.name) && !(both && does.includes(o)) && !(cups.length && isSize(o.name)));
    const picks = [...(cups.length ? [b.el("SizePicker", { title: tr("选大小"), look: "cups", currency: cups[0].currency, sizes: cups.map(({ label, price, amount }) => ({ label, price, ...(amount ? { amount } : {}) })) })] : []), ...choicesOf(b, f.choices)];
    const offerKids = [...(pictured.length ? [b.row([12, b.el("PictureList", { title: tr("价目表"), items: pictured.map((o) => ({ name: o.name, ...(o.price ? { price: o.price } : {}), ...(o.note ? { note: o.note } : {}), image: o.image })) })])] : []),
      ...pickRows(b, picks),
      ...(plain.length ? [b.row([12, b.el("PriceMenu", { title: tr("价目表"), look: plan?.look?.offers ?? (plain.length <= 4 && new Set(plain.map((o) => o.group ?? "")).size === 1 ? "large" : undefined), groups: [...new Set(plain.map((o) => o.group ?? ""))].map((g) => ({ name: g || tr("项目"), items: plain.filter((o) => (o.group ?? "") === g).map((o) => ({ name: o.name, ...(o.price ? { price: o.price } : {}), ...(o.note ? { note: o.note } : {}) })) })) })])] : [])];
    kids.push(b.el("Section", { id: "offers", title: goal === "buy" ? tr("商品") : trades.some((x) => x === "cafe" || x === "bakery" || x === "restaurant") ? tr("菜单") : trades.includes("hotel") ? tr("房型和价格") : services ? tr("服务和价格") : tr("价目") }, offerKids));
  }
  if (f.choices?.length && !(f.offers?.length && !asFeatures)) kids.push(b.el("Section", { id: "choices", title: tr("可以选的") }, pickRows(b, choicesOf(b, f.choices))));
  at.team = kids.length;
  if (f.people?.length) kids.push(b.el("Section", { id: "team", title: trades.includes("clinic") ? tr("谁给你看") : known ? tr("谁在店里") : tr("团队") }, [b.row([12, b.el("PeopleList", { title: tr("团队"), ...(plan?.look?.team ? { look: plan.look.team } : {}), people: f.people.map((p) => ({ name: p.name, ...(p.role ? { role: p.role } : {}), ...(p.note ? { note: p.note } : {}) })) })])]));
  at.visit = kids.length;
  if (facts.length && layout !== "place") {
    // the link names what is really there: no "opening hours" in the menu when no hours were given
    nav.push({ label: f.hours && f.address ? tr("营业时间和地址") : f.hours ? tr("营业时间") : f.address ? tr("地址") : tr("电话"), href: "#visit" });
    // when and where in one place, on the band: hours as the owner wrote them, the address with a map link, a phone that dials
    const loc = b.el("StoreLocation", { title: tr("怎么来"), ...(plan?.look?.visit ? { look: plan.look.visit } : {}), ...(f.hours ? { hours: f.hours } : {}), ...(f.address ? { address: f.address } : {}), ...(f.phone ? { phone: f.phone } : {}) });
    kids.push(b.el("Section", { id: "visit", title: f.address ? tr("来之前") : f.hours && f.phone ? tr("什么时候打电话") : f.hours ? tr("营业时间") : tr("电话"), tone: "band" }, [b.row([12, loc])]));
  }
  at.contact = kids.length;
  if (goal === "book" || goal === "contact") {
    // no link to it in the bar: the button beside it says the same word
    const fields = signUp ? [{ label: tr("称呼"), required: true }, { label: tr("邮箱"), kind: "email", required: true }, { label: tr("几个人来"), kind: "number", required: true }]
      : goal === "book"
      ? [{ label: tr("称呼"), required: true }, { label: tr("电话"), kind: "tel", required: true }, ...(trades.includes("hotel") ? [{ label: tr("入住日期"), name: "check-in", kind: "date", required: true }, { label: tr("离店日期"), name: "check-out", kind: "date", required: true, after: "check-in" }] : [{ label: tr("希望的日期"), kind: "date", required: true }]), { label: tr("想说明的事"), kind: "textarea" }]
      : [{ label: tr("称呼"), required: true }, { label: tr("邮箱"), kind: "email", required: true }, { label: tr("想问什么"), kind: "textarea", required: true }];
    // no time slots are shown: nobody gave any, and made-up availability would be a promise the shop did not make
    const formNote = signUp ? tr("提交后由主办的人和你确认。") : goal === "book" ? tr("提交后我们会和你确认时间。") : tr("我们会回复你留的邮箱。");
    kids.push(b.el("Section", { id: "contact", title: primary, intro: formNote }, [b.row([12, b.el("Form", { title: primary, fields, submit: tr("发送"), success: tr("收到了。") })])]));
  }
  at.end = kids.length;
  // the order a visitor of this kind of place reads in: somewhere to eat shows what there is to eat first; somewhere to stay
  // shows the place, then the rooms; a studio shows the work, then what it costs; everyone else, what they do and then where
  const food = trades.some((x) => x === "cafe" || x === "bakery" || x === "restaurant");
  const care = trades.some((x) => x === "clinic" || x === "wellness"); // who will see you matters before what it costs
  const byTrade: SectionId[] = food ? ["offers", "photos", "team", "visit", "contact"] : trades.includes("hotel") || works ? ["photos", "offers", "team", "visit", "contact"] : care ? ["team", "offers", "photos", "visit", "contact"] : ["offers", "photos", "team", "visit", "contact"];
  // a design plan may put the sections in another order; any it leaves out keep their place after the ones it names
  const planned = (plan?.order ?? []).filter((x, i, a) => SECTION_IDS.includes(x) && a.indexOf(x) === i);
  const order: SectionId[] = planned.length ? [...planned, ...byTrade.filter((x) => !planned.includes(x))] : byTrade;
  const names = ["photos", "offers", "team", "visit", "contact"]; const slice = (n: string) => kids.slice(at[n], at[names[names.indexOf(n) + 1] ?? "end"] ?? at.end);
  const parts = new Map(order.map((id) => [id, slice(id)] as const)); // taken before the reorder: `at` counts the old order
  const body = order.flatMap((id) => parts.get(id)!); kids.splice(at.photos, kids.length - at.photos, ...body); // what stands before them (the first screen, a ticket) stays
  // the page reads in movements: each section takes the tone the plan gives it, or, by default, every second one steps to a
  // light tone of the palette (pictures edge to edge and the when-and-where band keep their own)
  let n = 0;
  for (const id of order) for (const k of parts.get(id)!) {
    const e = b.elements[k]; if (e?.type !== "Section") continue;
    const own = e.props.tone === "wide" || e.props.tone === "band";
    const want = plan?.tone?.[id];
    if (want && !(own && id === "photos")) { if (want === "plain") delete e.props.tone; else e.props.tone = want; }
    else if (!own && !plan?.tone) { if (n % 2 === 1 && id !== "contact") e.props.tone = "tint"; }
    n++;
  }
  // the main thing to do, once more at the foot of the page, for someone who read all the way down — unless the page
  // already ends on it (the form, or when and where): then the band only repeats the first screen right after the action
  const last = [...order].reverse().find((n) => parts.get(n)!.length);
  const out = goal === "get" && f.link; // the main button leaves the page
  if ((target || out) && body.length >= 2 && last !== "contact" && last !== "visit") kids.push(b.el("Band", { title: name, ...(f.about ? { intro: f.about } : {}) , actions: actions.filter((a) => a.href) }));
  kids.push(b.el("Footer", { product: name, note: [f.address, f.phone, f.email].filter(Boolean).join(" · ") || undefined, columns: [] }));
  const key = b.el("Site", { product: name, nav: nav.slice(0, 4), ...(target ? { cta: lead, ctaHref: "#" + target } : out ? { cta: primary, ctaHref: f.link } : {}) }, kids);
  return { key, missing: u.missing };
}
