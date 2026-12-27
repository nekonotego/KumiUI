/**
 * Which trade a request is about. Kept apart from the palette library on purpose: recipes read this to choose a hero
 * layout, and they are bundled into the command line and the in-page check, which must not carry fifty palettes and
 * the web fonts with them. No imports here.
 */
export type Trade = "agency" | "game" | "consumer-product" | "studio" | "retail" | "hardware" | "restaurant" | "bakery" | "fintech" | "cafe" | "ai" | "saas" | "devtool" | "wellness" | "hotel" | "workshop" | "law" | "wedding" | "clinic";

export const TRADES: Trade[] = ["saas", "devtool", "ai", "fintech", "hardware", "game", "retail", "consumer-product", "cafe", "bakery", "restaurant", "hotel", "clinic", "wellness", "law", "agency", "studio", "workshop", "wedding"];

/**
 * What a person typed → the trades it sounds like (Chinese, English, Japanese, Spanish); empty when nothing matches.
 * Latin words match whole words only ("spa" is not in "workspace", "law" not in "flawless"), and words that name a
 * part of an interface or a kind of page rather than a trade are left out on purpose: menu, store as in "app store",
 * agent, device, dashboard, portfolio as in investments. scripts/test/compose.test.mts holds the cases.
 */
// i18n-skip-start
const W = (cjk: string, latin: string) => new RegExp(`${cjk}|(?<![a-z])(?:${latin})(?![a-z])`, "i");
const TRADE_WORDS: [Trade, RegExp][] = [
  ["cafe", W("咖啡|茶饮|奶茶|カフェ|喫茶|コーヒー|珈琲|焙煎", "coffee ?shops?|coffee|cafes?|café|tea ?(?:shop|house|room)s?|roastery|cafeter[ií]as?|teter[ií]as?")],
  ["bakery", W("麵包|面包|烘焙|蛋糕|甜品|パン屋|ベーカリー|ケーキ|糕点|点心店|洋菓子", "bakery|bakeries|pastry|patisserie|cake ?shop|panader[ií]as?|pasteler[ií]as?|reposter[ií]a")],
  ["restaurant", W("餐廳|菜馆|菜館|饭馆|川菜|粤菜|湘菜|餐车|餐厅|餐馆|饭店|料理店|居酒屋|レストラン|食堂|面馆|小吃|火锅|烧烤|快餐|汉堡|拉面|ラーメン|寿司|ハンバーガー|バーガー|焼肉|定食|そば|うどん|カレー|食堂", "restaurants?|food ?trucks?|tacos?|burgers?|ramen|sushi|noodles?|taquer[ií]as?|bistro|diner|eatery|trattoria|izakaya|pizzeria|restaurantes?|taberna|mes[oó]n|marisquer[ií]a|hamburgueser[ií]as?|bar de tapas")],
  ["hotel", W("酒店|民宿|旅馆|ホテル|旅館|客栈|宾馆|ゲストハウス|民泊|民宿|宿のサイト|の宿|ペンション|コテージ", "hotels?|inns?|lodge|lodging|b&b|bnb|guest ?house|hostel|hoteles|hostal(?:es)?|casas? rural(?:es)?|casas? de hu[eé]spedes|alojamientos?|posada|albergue")],
  ["clinic", W("診所|牙醫|整体院|诊所|医院|牙科|门诊|クリニック|病院|歯科", "clinics?|dental|dentists?|medical|doctor'?s|physio(?:therapy)?|orthodontist|pediatric(?:ian)?|cl[ií]nicas?|dentistas?|consultorio|fisioterapia|pediatra|veterinari[oa]s?")],
  // "SPA" in capitals is a single-page app, not a spa
  ["wellness", W("瑜伽|健身|美容|按摩|养生|サロン|ヨガ|ジム|エステ|理发|美发|发廊|美甲|健身房|美容院|理髪|ネイル", "wellness|yoga|pilates|salons?|fitness|gym|massage|gimnasio|est[eé]tica|peluquer[ií]as?|masajes?|bienestar|sal[oó]n de belleza|barber[ií]as?")],
  ["law", W("律師|律师|法律|会计|税务|律所|法务|弁護士|税理士|司法書士|会計事務所|法律事務所", "law ?firms?|law|lawyers?|legal|attorneys?|solicitors?|accounting|accountants?|cpa|notary|abogad[oa]s?|bufete|gestor[ií]a|asesor[ií]a|contabilidad|notar[ií]a")],
  ["wedding", W("婚禮|婚礼|婚纱|ウェディング|結婚", "weddings?|bridal|bride|bodas?|novias?")],
  ["retail", W("门店|商店|零售|店铺|ショップ|小売|花店|书店|鞋店|服装店|水果店|杂货店|便利店|超市|小卖部|专卖店|文具店|宠物店|花屋|本屋|雑貨店|八百屋", "(?:online|retail|book|gift|grocery|convenience|pet|flower|clothing|furniture|liquor|thrift|vintage|toy|shoe) ?(?:store|shop)s?|shops?|storefronts?|retail(?:er|ers)?|boutiques?|tiendas?|comercios?|librer[ií]as?|florister[ií]as?|ferreter[ií]as?|zapater[ií]as?|jugueter[ií]as?")],
  ["consumer-product", W("消费品|品牌|电商|商品|ブランド|通販", "consumer (?:product|brand|goods)s?|brands?|e-?commerce|dtc|d2c|marcas?|comercio electr[oó]nico")],
  ["agency", W("代理商|营销公司|广告公司|广告代理|公关公司|代理店|広告代理", "agency|agencies|marketing firm|ad firm|agencias?")],
  ["studio", W("工作室|设计室|攝影|摄影|作品集|スタジオ|ポートフォリオ", "(?<!android |visual |roblox |lm |ai )studios?(?! code)|photograph(?:y|er|ers)|(?<!investment |stock |fund |crypto |asset )portfolio(?! (?:tracker|management|manager|returns?|performance|value|allocation|rebalanc\\w*|risk))|estudios? de (?:dise[nñ]o|fotograf[ií]a|arquitectura)|fot[oó]graf[oa]s?|fotograf[ií]a|portafolio|porfolio")],
  ["workshop", W("工坊|手作|木工|陶艺|工房|手工|皮具|银饰|花艺", "workshops?|crafts?|craftsm[ae]n|pottery|woodwork(?:ing)?|ceramics?|handmade|taller(?:es)?|artesan[ií]a|artesan[oa]s?|cer[aá]mica|carpinter[ií]a|alfarer[ií]a")],
  ["devtool", W("开发者|開発者", "api|sdk|cli|developers?|devtools?|dev tools?|desarrolladores?")],
  ["ai", W("人工智能|智能体|大模型|生成式", "ai|llms?|copilot|chatbots?|gpt|ia|inteligencia artificial")],
  ["fintech", W("金融|支付|理财|银行|決済|証券|保险|量化", "fintech|payments?|bank(?:s|ing)?|invoic(?:e|es|ing)|lending|loans?|trading|brokerage|insurance|neobank|pagos|bancos?|banca|facturaci[oó]n|pr[eé]stamos?|seguros")],
  ["saas", W("订阅服务|サース", "saas|crm|b2b|erp")],
  ["hardware", W("硬件|耳机|手表|智能设备|ハードウェア|ガジェット", "hardware(?! stores?)|gadgets?|wearables?|headphones?|earbuds?|iot|smart ?(?:watch|home|speaker)s?|auriculares|relojes? inteligentes?")],
  ["game", W("游戏|电竞|ゲーム", "games?|gaming|esports?|gamers?|juegos?|videojuegos?")],
];
// i18n-skip-end
/** a phrase without the words that only say what kind of place it is ("青叶咖啡" → "青叶", "牙科诊所" → "") */
export const withoutTrade = (s: string): string => TRADE_WORDS.reduce((x, [, re]) => x.replace(new RegExp(re.source, "gi"), " "), s).replace(/\s+/g, " ").trim();
/** the trades whose word a phrase ends on ("青叶咖啡" → cafe) */
export const tradesAtEnd = (s: string): Trade[] => TRADE_WORDS.filter(([, re]) => new RegExp(`(?:${re.source})$`, "i").test(s)).map(([t]) => t);
const SPA = /(?<![A-Za-z])[Ss]pa(?![A-Za-z])/;
export const tradesOf = (intent: string): Trade[] => {
  const out = TRADE_WORDS.filter(([, re]) => re.test(intent)).map(([t]) => t);
  if (SPA.test(intent) && !out.includes("wellness")) out.push("wellness");
  return out;
};

/** the schema.org type a downloaded shop page declares for search and maps; the plain LocalBusiness when unsure */
const SCHEMA: Partial<Record<Trade, string>> = { cafe: "CafeOrCoffeeShop", bakery: "Bakery", restaurant: "Restaurant", hotel: "LodgingBusiness", clinic: "MedicalClinic", wellness: "HealthAndBeautyBusiness", law: "LegalService", retail: "Store", studio: "ProfessionalService" };
export const schemaType = (intent: string): string => /牙科|歯科|デンタル|dental|dentist|dentista/i.test(intent) ? "Dentist" : /花店|花屋|フラワー|florist|floristería|flower shop|flowers? (store|stall)/i.test(intent) ? "Florist" : SCHEMA[tradesOf(intent)[0]] ?? "LocalBusiness";

/**
 * Opening hours as schema.org writes them ("Mo-Sa 09:30-18:30"), read from what the owner wrote, only when the whole
 * text is one day range and one time range ("Mon–Sat 9:30–18:30", "Every day 11:30–22:00", "月〜土 9:30–18:30",
 * "每天 10:00-19:00"). Anything else returns nothing: a page with no hours in its data is better than wrong ones.
 */
const DAY: Record<string, string> = { mon: "Mo", tue: "Tu", wed: "We", thu: "Th", fri: "Fr", sat: "Sa", sun: "Su", "月": "Mo", "火": "Tu", "水": "We", "木": "Th", "金": "Fr", "土": "Sa", "日": "Su", "一": "Mo", "二": "Tu", "三": "We", "四": "Th", "五": "Fr", "六": "Sa", "天": "Su" }; // i18n-skip
const hm = (t: string) => { const [h, m = "00"] = t.split(/[:：]/); return Number(h) <= 24 && Number(m) < 60 ? `${h.padStart(2, "0")}:${m.padStart(2, "0")}` : null; };
export function schemaHours(text: string): string | undefined {
  const s = text.trim().replace(/\s+/g, " ");
  const time = /(\d{1,2}[:：]\d{2})\s*[–—~〜～-]\s*(\d{1,2}[:：]\d{2})$/.exec(s);
  if (!time) return;
  const days = s.slice(0, time.index).trim().replace(/[,，、:：]$/, "").trim().toLowerCase();
  const a = hm(time[1]), b = hm(time[2]); if (!a || !b) return;
  if (/^(every ?day|daily|open daily|毎日|每天|每日|todos los días)$/.test(days)) return `Mo-Su ${a}-${b}`;
  const r = /^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s*[–—~〜～-]\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?$/.exec(days)
    ?? /^([月火水木金土日])(?:曜日?)?\s*[–—~〜～-]\s*([月火水木金土日])(?:曜日?)?$/.exec(days)
    ?? /^(?:周|星期)([一二三四五六日天])\s*(?:至|到|[–—~〜～-])\s*(?:周|星期)?([一二三四五六日天])$/.exec(days);
  return r ? `${DAY[r[1]]}-${DAY[r[2]]} ${a}-${b}` : undefined;
}
