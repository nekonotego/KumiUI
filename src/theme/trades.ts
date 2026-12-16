/**
 * Which trade a request is about. Kept apart from the palette library on purpose: recipes read this to choose a hero
 * layout, and they are bundled into the command line and the in-page check, which must not carry fifty palettes and
 * the web fonts with them. No imports here.
 */
export type Trade = "agency" | "game" | "consumer-product" | "studio" | "retail" | "hardware" | "restaurant" | "bakery" | "fintech" | "cafe" | "ai" | "saas" | "devtool" | "wellness" | "hotel" | "workshop" | "law" | "wedding" | "clinic";

export const TRADES: Trade[] = ["saas", "devtool", "ai", "fintech", "hardware", "game", "retail", "consumer-product", "cafe", "bakery", "restaurant", "hotel", "clinic", "wellness", "law", "agency", "studio", "workshop", "wedding"];

/** what a person typed → the trades it sounds like (Chinese, English, Japanese); empty when nothing matches */
const TRADE_WORDS: [Trade, RegExp][] = [
  ["cafe", /咖啡|茶饮|奶茶|カフェ|喫茶|coffee|cafe|café|tea ?shop/i], ["bakery", /面包|烘焙|蛋糕|甜品|パン|ケーキ|bakery|pastry|patisserie/i],
  ["restaurant", /餐厅|餐馆|饭店|料理|居酒屋|レストラン|食堂|restaurant|bistro|diner|menu/i], ["hotel", /酒店|民宿|旅馆|ホテル|旅館|hotel|inn\b|lodg|bnb/i],
  ["clinic", /诊所|医院|牙科|门诊|クリニック|病院|歯科|clinic|dental|dentist|medical|doctor/i], ["wellness", /瑜伽|健身|美容|按摩|养生|spa|サロン|ヨガ|ジム|wellness|yoga|salon|fitness|gym/i],
  ["law", /律师|法律|会计|税务|事务所|弁護士|税理士|law|legal|attorney|accounting/i], ["wedding", /婚礼|婚纱|ウェディング|結婚|wedding|bridal/i],
  ["retail", /门店|商店|零售|店铺|ショップ|小売|shop|store|retail|boutique/i], ["consumer-product", /消费品|品牌|电商|商品|ブランド|consumer product|brand|ecommerce|e-commerce|dtc/i],
  ["agency", /代理|营销公司|广告|agency|marketing firm|代理店/i], ["studio", /工作室|设计室|摄影|作品集|スタジオ|studio|portfolio|photograph/i], ["workshop", /工坊|手作|木工|陶艺|工房|workshop|craft|pottery|woodwork/i],
  ["devtool", /开发者|\bapi\b|\bsdk\b|\bcli\b|開発者|developer|devtool/i], ["ai", /\bai\b|人工智能|智能体|大模型|agent|llm|copilot/i], ["fintech", /金融|支付|理财|银行|決済|fintech|payments?\b|bank|invoic/i],
  ["saas", /saas|后台|管理系统|仪表盘|看板|crm|ダッシュボード|dashboard|b2b|workspace/i], ["hardware", /硬件|设备|耳机|手表|ハードウェア|hardware|device|gadget/i], ["game", /游戏|电竞|ゲーム|game|gaming|esports/i],
];
export const tradesOf = (intent: string): Trade[] => TRADE_WORDS.filter(([, re]) => re.test(intent)).map(([t]) => t);
