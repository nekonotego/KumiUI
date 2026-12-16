/**
 * Which trade a request is about. Kept apart from the palette library on purpose: recipes read this to choose a hero
 * layout, and they are bundled into the command line and the in-page check, which must not carry fifty palettes and
 * the web fonts with them. No imports here.
 */
export type Trade = "agency" | "game" | "consumer-product" | "studio" | "retail" | "hardware" | "restaurant" | "bakery" | "fintech" | "cafe" | "ai" | "saas" | "devtool" | "wellness" | "hotel" | "workshop" | "law" | "wedding" | "clinic";

export const TRADES: Trade[] = ["saas", "devtool", "ai", "fintech", "hardware", "game", "retail", "consumer-product", "cafe", "bakery", "restaurant", "hotel", "clinic", "wellness", "law", "agency", "studio", "workshop", "wedding"];

/**
 * What a person typed → the trades it sounds like (Chinese, English, Japanese); empty when nothing matches.
 * Latin words match whole words only ("spa" is not in "workspace", "law" not in "flawless"), and words that name a
 * part of an interface or a kind of page rather than a trade are left out on purpose: menu, store as in "app store",
 * agent, device, dashboard, portfolio as in investments. scripts/test/compose.test.mts holds the cases.
 */
// i18n-skip-start
const W = (cjk: string, latin: string) => new RegExp(`${cjk}|(?<![a-z])(?:${latin})(?![a-z])`, "i");
const TRADE_WORDS: [Trade, RegExp][] = [
  ["cafe", W("咖啡|茶饮|奶茶|カフェ|喫茶", "coffee ?shops?|coffee|cafes?|café|tea ?(?:shop|house|room)s?|roastery")],
  ["bakery", W("面包|烘焙|蛋糕|甜品|パン屋|ベーカリー|ケーキ", "bakery|bakeries|pastry|patisserie|cake ?shop")],
  ["restaurant", W("餐厅|餐馆|饭店|料理店|居酒屋|レストラン|食堂", "restaurants?|bistro|diner|eatery|trattoria|izakaya|pizzeria")],
  ["hotel", W("酒店|民宿|旅馆|ホテル|旅館", "hotels?|inns?|lodge|lodging|b&b|bnb|guest ?house|hostel")],
  ["clinic", W("诊所|医院|牙科|门诊|クリニック|病院|歯科", "clinics?|dental|dentists?|medical|doctor'?s|physio(?:therapy)?|orthodontist|pediatric(?:ian)?")],
  // "SPA" in capitals is a single-page app, not a spa
  ["wellness", W("瑜伽|健身|美容|按摩|养生|サロン|ヨガ|ジム|エステ", "wellness|yoga|pilates|salons?|fitness|gym|massage")],
  ["law", W("律师|法律|会计|税务|律所|法务|弁護士|税理士|司法書士|会計事務所|法律事務所", "law ?firms?|law|lawyers?|legal|attorneys?|solicitors?|accounting|accountants?|cpa|notary")],
  ["wedding", W("婚礼|婚纱|ウェディング|結婚", "weddings?|bridal|bride")],
  ["retail", W("门店|商店|零售|店铺|ショップ|小売", "(?:online|retail|book|gift|grocery|convenience|pet|flower|clothing|furniture|liquor|thrift|vintage|toy|shoe) ?(?:store|shop)s?|shops?|storefronts?|retail(?:er|ers)?|boutiques?")],
  ["consumer-product", W("消费品|品牌|电商|商品|ブランド|通販", "consumer (?:product|brand|goods)s?|brands?|e-?commerce|dtc|d2c")],
  ["agency", W("代理商|营销公司|广告公司|广告代理|公关公司|代理店|広告代理", "agency|agencies|marketing firm|ad firm")],
  ["studio", W("工作室|设计室|摄影|作品集|スタジオ|ポートフォリオ", "(?<!android |visual |roblox |lm |ai )studios?(?! code)|photograph(?:y|er|ers)|(?<!investment |stock |fund |crypto |asset )portfolio(?! (?:tracker|management|manager|returns?|performance|value|allocation|rebalanc\\w*|risk))")],
  ["workshop", W("工坊|手作|木工|陶艺|工房", "workshops?|crafts?|craftsm[ae]n|pottery|woodwork(?:ing)?|ceramics?|handmade")],
  ["devtool", W("开发者|開発者", "api|sdk|cli|developers?|devtools?|dev tools?")],
  ["ai", W("人工智能|智能体|大模型|生成式", "ai|llms?|copilot|chatbots?|gpt")],
  ["fintech", W("金融|支付|理财|银行|決済|証券|保险|量化", "fintech|payments?|bank(?:s|ing)?|invoic(?:e|es|ing)|lending|loans?|trading|brokerage|insurance|neobank")],
  ["saas", W("订阅服务|サース", "saas|crm|b2b|erp")],
  ["hardware", W("硬件|耳机|手表|智能设备|ハードウェア|ガジェット", "hardware(?! stores?)|gadgets?|wearables?|headphones?|earbuds?|iot|smart ?(?:watch|home|speaker)s?")],
  ["game", W("游戏|电竞|ゲーム", "games?|gaming|esports?|gamers?")],
];
// i18n-skip-end
const SPA = /(?<![A-Za-z])[Ss]pa(?![A-Za-z])/;
export const tradesOf = (intent: string): Trade[] => {
  const out = TRADE_WORDS.filter(([, re]) => re.test(intent)).map(([t]) => t);
  if (SPA.test(intent) && !out.includes("wellness")) out.push("wellness");
  return out;
};
