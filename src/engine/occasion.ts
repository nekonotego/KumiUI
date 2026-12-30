/**
 * What a request says about one occasion ("电影放映会，1月16日 19:00，下北泽 Trollywood，40 个座位") and about the ways a
 * thing can be had ("糖量可以选无糖、半糖、全糖"). Word for word, and only what is written: a day, a time, a place or a
 * number of seats that is not in the request is not on the page.
 */
export interface Occasion { what?: string; date: string; time?: string; place?: string; seats?: string; price?: string }
export interface Choice { name: string; options: string[] }

// i18n-skip-start
const KIND = "(?:放映会|放映會|观影会|映画会|上映会|音乐会|音樂會|演唱会|演奏会|音楽会|讲座|講座|讲演|分享会|读书会|讀書會|読書会|见面会|交流会|勉強会|发布会|开幕式|市集|派对|派對|展览|展覽|展示会|工作坊|运动会|コンサート|ライブ|ワークショップ|パーティー|イベント|活动|活動)(?!用品|策划|公司|场地|管理|运营|店|グッズ|会場)";
const LATIN_KIND = /(?<!\p{L})((?:[\p{L}\d'’&-]+\s+){0,3}(?:concert|screening|film night|movie night|jazz night|gig|workshop|meet-?up|party|exhibition|book club|reading|talk|open day|concierto|proyecci[oó]n|taller|charla|fiesta|exposici[oó]n))(?!\p{L})/iu;
const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)";
const DATE = new RegExp(`(?<!\\d)\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}(?!\\d)|(?<!\\d)\\d{1,2}/\\d{1,2}/\\d{4}(?!\\d)|(?:\\d{4}\\s?年\\s?)?\\d{1,2}\\s?月\\s?\\d{1,2}\\s?[日号號](?:\\s?[（(][^）)]{1,4}[）)]|\\s?(?:周|週|星期)[一二三四五六日天])?|(?<![\\d/])\\d{1,2}/\\d{1,2}(?![\\d/]|\\s?折)|\\b${MONTH}\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?|\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:de\\s+|of\\s+)?${MONTH}\\b(?:,?\\s+(?:de\\s+|del\\s+)?\\d{4}\\b)?`, "i");
const AT = "(?:(?:上午|下午|晚上|早上|中午|午後|午前)\\s?)?\\d{1,2}(?:\\s?[:：]\\s?\\d{2}(?:\\s?[ap]\\.?m\\b\\.?)?|\\s?[点點時时](?![间間候])(?:\\s?\\d{1,2}\\s?分|半)?|\\s?[ap]\\.?m\\b\\.?)", TIME = new RegExp(`(?<!\\d)${AT}(?:\\s?(?:[-–—~〜至到]|to|a|から)\\s?${AT})?`, "i"); // to the minute, and to its end when one is given
const SEATS = /(?:限|仅限|定员|定員|limited to\s+|max\.?\s+)?\s?(?<![\d,.])(?:\d{1,3}(?:[,.]\d{3})+|\d{1,5})\s?(?:个|個)?\s?(?:座位|座席|座|席|人|名|位|seats?|places?|people|plazas?|asientos?)(?![\p{L}])/iu;
const AMOUNT = "(?:[¥￥$€£]\\s?\\d+(?:[,.]\\d+)*|\\d+(?:[,.]\\d+)*\\s?(?:日元|元|円|块|€|£|euros?|yen))", FREE = "免费(?:入场)?|無料|free(?: entry| admission)?|gratis";
/** the entry fee: after its own label, with what else is said of it ("$20-$30", "100元起"), or a clause that is nothing but an amount; a budget or free parking is not one */
const FEE = new RegExp(`(?:票价|票價|门票|門票|入场费|入場料|参加费|参加費|チケット(?:代)?|料金|tickets?|entradas?|admission|entry)\\s*(?:是|为|は|:|：)?\\s*((?:${AMOUNT}|${FREE})[^，、。；;,\\n]{0,24})`, "i"), ONLY = new RegExp(`^(${AMOUNT}|${FREE})$`, "i");
const VENUE = /(?:店|馆|館|厅|廳|院|场|場|堂|空间|空間|公园|公園|广场|広場|中心|教室|酒吧|咖啡|楼|樓|层|階|书屋|ホール|スタジオ|カフェ|\b(?:hall|theat(?:re|er)|club|bar|caf[eé]|studio|gallery|park|library|museum|centre|center|teatro|sala|parque))$|^[\u3040-\u9fff]{2,10}\s+[A-Z][\w&'’. -]+$/i;
const NOT_VENUE = /^(?:开|開|入|散|退|进|到)[场場]$|想|要|请|可以|希望|网|風格|风格|页|照片|按钮|颜色|报名|參加|参加|want|need|page|site|photo/i;
/** "3,500" is three and a half thousand, "2,50" two and a half: the last mark with one or two digits after it is the decimal one */
export const amountOf = (s: string): number => { const m = /\d[\d,.]*/.exec(s)?.[0].replace(/[.,]$/, "") ?? "", d = /^(.*)[.,](\d{1,2})$/.exec(m); return m ? Number(d ? `${d[1].replace(/[.,]/g, "")}.${d[2]}` : m.replace(/[.,]/g, "")) : NaN; };
/** one plain price and nothing more: not a range, not "per hour", not "from" */
export const isPlainPrice = (s: string): boolean => /^(?:[¥￥$€£]|JPY|USD|RMB|CNY|EUR|GBP)?\s?\d[\d,.]*\s?(?:日元|元|円|块|€|£|euros?|yen|dollars?|JPY|USD|RMB|CNY|EUR|GBP)?$/i.test(s.trim());
/** 小杯 / S / Large: the name of a size, not of a thing sold */
export const isSize = (s: string): boolean => /^(?:XS|S|M|L|XL|XXL|[超特]?[小中大](?:杯|份|碗|号|號|盒|瓶|サイズ)?|small|medium|large|regular|tall|grande|venti|peque[ñn][oa]|median[oa])$/i.test(s.trim());

/** one occasion with its day; undefined when the request names none, or gives no day */
export function readOccasion(text: string): Occasion | undefined {
  const t = text ?? "", date = DATE.exec(t)?.[0].trim(); if (!date) return;
  const clauses = t.split(/[，。；;\n！!]|,(?!\d)|\.\s/).map((x) => x.trim()).filter(Boolean);
  const cjk = new RegExp(`^(.*?${KIND})`).exec(clauses.find((c) => new RegExp(KIND).test(c)) ?? "")?.[1], latin = cjk ? undefined : LATIN_KIND.exec(t)?.[1];
  if (!cjk && !latin) return;
  const what = (cjk ?? latin!).replace(DATE, "").replace(TIME, "").replace(/^(?:请|麻烦|帮我|给我|我想|我要|想要|需要|想|做|建|办|弄|写|一下|一?[个個场場次份张]|我们的?|我的)+/, "").replace(/^(?:这|這|下|本)?(?:周|週|星期)[一二三四五六日天末]?(?:早上|上午|中午|下午|傍晚|晚上|晚|夜)?的?/, "").replace(/^(?:(?:an?|the|my|our|for|page|site|website|p[aá]gina|web|sitio|una?|el|la|para|mi|nuestr[oa])\s+)+/i, "").replace(/^[的の\s]+/, "").trim();
  const rest = clauses.map((c) => c.replace(DATE, " ").replace(TIME, " ").trim());
  const labelled = /(?:(?:地点|地點|会场|会場|會場|場所)\s*(?:是|は)?\s*[:：]?|\b(?:venue|place|location|lugar)\s*[:：])\s*([^，、。；;,\n]{2,60})/i.exec(t)?.[1] ?? rest.map((c) => /^(?:在|于|於|at\s|en\s)\s*(.{2,60})$/i.exec(c)?.[1]).find((x) => x && !NOT_VENUE.test(x));
  const place = (labelled ?? rest.find((c) => c.length <= 60 && VENUE.test(c) && !NOT_VENUE.test(c) && !new RegExp(KIND).test(c)))?.trim();
  const price = (FEE.exec(t)?.[1] ?? t.split(/[，、。；;\n]|,(?!\d)|\.\s/).map((c) => ONLY.exec(c.trim())?.[1]).find(Boolean))?.trim();
  return { ...(what.length >= 2 ? { what } : {}), date, ...(TIME.test(t) ? { time: TIME.exec(t)![0].trim() } : {}), ...(place ? { place } : {}), ...(SEATS.test(t) ? { seats: SEATS.exec(t)![0].trim() } : {}), ...(price ? { price } : {}) };
}
/** an entry fee read as a thing sold belongs on the ticket */
export const isFee = (name: string): boolean => /^(?:票价|票價|门票|門票|入场费|入場料|参加费|参加費|チケット代?|料金|tickets?|entradas?|admission|费用|价格)$/i.test(name.trim());
/** the request asks for people to sign up */
export const wantsSignUp = (text: string): boolean => /报名|報名|申し込|申込|参加登録|登记参加|\b(?:rsvp|sign ?up|register|registration|inscri\w+)\b/i.test(text ?? "");

/** "糖量可以选无糖、半糖、全糖", "甘さは無糖・半糖・普通から選べます", "choice of milk: oat, soy or whole" */
export function readChoices(text: string): Choice[] {
  const t = text ?? "", out: Choice[] = [];
  const add = (name: string, list: string) => { const options = list.split(/\s*(?:、|\/|／|・|,|，|\s(?:or|and|o|y)\s|或者?|还是|和)\s*/).map((x) => x.replace(/^(?:or|and|o|y)\s/i, "").trim()).filter(Boolean); const n = name.trim();
    // a wish about the page ("顾客可以选日期、门店") is not a list of what there is
    if (options.length >= 2 && options.length <= 12 && options.every((o) => o.length <= 20) && !/客|用户|人$|页|網|网/.test(n) && !options.some((o) => /日期|时间|時間|尺寸|座位|门店|数量|颜色|date|time|size/i.test(o)) && !out.some((c) => c.name === n)) out.push({ name: n, options }); };
  for (const m of t.matchAll(/([\u4e00-\u9fff]{1,6}?)(?:可以|可|能|任)?(?:选择|选|選)\s*[:：]?\s*((?:[^，,。；;、/／\n]{1,12}(?:、|\/|／)){1,11}[^，,。；;、/／\n]{1,12})/g)) add(m[1], m[2]);
  for (const m of t.matchAll(/([^\s、。，]{1,8}?)[はを]([^。\n]{3,80}?)から(?:お)?選/g)) add(m[1], m[2]);
  for (const m of t.matchAll(/(?:choice of|choose (?:your|the)|elige (?:tu|la|el))\s+([\p{L} ]{2,20}?)\s*(?::\s*((?:[^,.;)\n]{1,20},\s*){0,10}[^,.;)\n]{1,20}?\s(?:or|and|o|y)\s[^,.;)\n]{1,20})|\(([^)\n]{5,120})\))/giu)) add(m[1], m[2] ?? m[3]); // to the "or" that closes the list, or to the bracket: what follows is another matter
  return out.slice(0, 4);
}
// i18n-skip-end
