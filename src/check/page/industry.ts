/**
 * Business checks: the things a customer of a local shop, restaurant, salon or clinic looks for, checked on any page.
 * Only runs when the page is clearly a local business (structured data says so, or two independent signals agree),
 * so online shops, SaaS pages and dashboards are left alone.
 * Pure TypeScript on the facts the FACTS probe returns, so it runs the same on Node and on Workers.
 * Findings say how many / what is missing, never quote page text.
 */
import type { RawFinding } from "./run";

export interface Facts { text: string; lang?: string; types: string[]; keys: string[]; tel: number; mapLinks: number; mapFrames: number; imgs: string[]; /** how many second-level headings the page has */ h2?: number }

// a place people walk into; LocalBusiness and ProfessionalService alone are also what agencies, consultants and
// law firms put in their SEO plugin, so they do not make a page a shop or clinic by themselves
const GENERIC_TYPE = /^(LocalBusiness|ProfessionalService|Organization|Corporation|OnlineBusiness)$/;
const LOCAL_TYPE = /^(LocalBusiness|Store|Restaurant|CafeOrCoffeeShop|Bakery|BarOrPub|FastFoodRestaurant|FoodEstablishment|IceCreamShop|HairSalon|BeautySalon|NailSalon|DaySpa|HealthAndBeautyBusiness|Dentist|MedicalClinic|Physician|Optician|Pharmacy|VeterinaryCare|AutoRepair|AutoDealer|Hotel|LodgingBusiness|BedAndBreakfast|ExerciseGym|SportsActivityLocation|ProfessionalService|Florist|BookStore|ClothingStore|GroceryStore|HomeAndConstructionBusiness|ChildCare|EducationalOrganization|MovieTheater|Museum|TouristAttraction|.+Store|.+Shop)$/;
const HOURS_WORD = /(営業時間|営業日|診療時間|受付時間|营业时间|营业日|门诊时间|開店時間|opening hours|business hours|hours of operation|store hours|office hours|our hours|\bhours\s*:|open (?:today|now|daily)|營業時間|營業日|門診時間|horarios?|horário|heures d'ouverture|horaires|öffnungszeiten|sprechzeiten|geöffnet|영업\s?시간|운영\s?시간|진료\s?시간)/i;
const ACCESS_WORD = /(アクセス|最寄り?駅|徒歩\s?\d|交通方式|怎么走|乘车|到店路线|directions|getting here|how to get|find us|visit us|our location|怎麼走|到店路線|cómo llegar|como chegar|accès|plan d'accès|nous trouver|anfahrt|so finden sie uns|wegbeschreibung|오시는\s?길|찾아오시는\s?길)/i;
// (the third and fourth alternatives: an address in Japan written in simplified Chinese, as on a Chinese-language page of a shop there)
const ADDRESS = /(〒\s?\d{3}-?\d{4}|(東京都|北海道|(大阪|京都)府|[^\s、。]{2,3}県)[^\s、。]{1,8}[市区町村郡]|(东京都|(大阪|京都)府|[^\s，、。]{2,3}县)[^\s，、。]{1,8}[市区町村郡]|(京都|大阪|横滨|名古屋|札幌|神户|福冈|川崎|广岛|仙台|埼玉|千叶)市[^\s，、。]{1,6}区|[^\s，。]{2,4}[省市][^\s，。]{1,8}[区县市][^\s，。]{1,12}[路街道巷弄][^\s，。]{0,6}\s?\d+\s?号|[\u4e00-\u9fff]\d{1,2}[-‐−]\d{1,3}([-‐−]\d{1,4})?(?!\d)|\d{1,2}丁目|\b\d{1,4}-\d{1,4}(-\d{1,4})?\s+[A-Z][A-Za-z\u0100-\u017f-]+,\s*[A-Z][A-Za-z\u0100-\u017f-]+|\b[A-Z][a-z\u0100-\u017f]+-(ku|shi|cho|machi|gun)\b|\d{1,5}\s+[A-Z][A-Za-z.]+(\s[A-Z][A-Za-z.]+)*\s(Street|St\.?|Avenue|Ave\.?|Road|Rd\.?|Boulevard|Blvd\.?|Lane|Ln\.?|Drive|Dr\.?)\b|\b[A-Z]{2}\s\d{5}(-\d{4})?\b|\b[A-Z]{1,2}\d[A-Z\d]?\s\d[A-Z]{2}\b)/;
/** street addresses in the other report languages: Taiwan, Spain, Brazil/Portugal, France, Germany, Korea */
const ADDRESS_INTL = /([^\s，。]{2,4}[市縣][^\s，。]{1,8}[區鄉鎮市][^\s，。]{0,12}[路街道巷弄段][^\s，。]{0,8}\s?\d+\s?號|(^|[\s,(])(calle|c\/|avenida|avda\.?|plaza|paseo|carrer|ronda|camino|rua|travessa|alameda|praça|rodovia|estrada)\s+[^\n,]{2,40}?,?\s*(n[º°o]\.?\s*)?\d{1,5}|\b\d{5}-\d{3}\b|\b\d{1,4}(\s?(bis|ter))?,?\s+(rue|avenue|boulevard|bd|place|chemin|allée|quai|impasse|route|cours)\s|[a-zäöüß-]+(straße|strasse|str\.|weg|platz|allee|gasse|ring|damm|ufer|chaussee)\s*\d{1,4}\s?[a-z]?(\s|,|$)|[가-힣]+(로|길)\s?\d{1,4}(-\d{1,4})?|(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충청|충북|충남|전라|전북|전남|경상|경북|경남|제주)[가-힣]*\s+[가-힣]+(시|군|구))/im;
const hasAddress = (t: string) => ADDRESS.test(t) || ADDRESS_INTL.test(t);
const TIME_RANGE = /(\d{1,2}[:：]\d{2}\s*[〜~～\-–—－至到]\s*\d{1,2}[:：]\d{2}|\d{1,2}\s?(時|点)\s*[〜~～\-–—至到]\s*\d{1,2}\s?(時|点)|\d{1,2}(:\d{2})?\s?(am|pm)\s*(-|–|—|to)\s*\d{1,2}(:\d{2})?\s?(am|pm)|\d{1,2}([.:]\d{2})?\s*[-–—]\s*\d{1,2}([.:]\d{2})?\s?uhr|\d{1,2}\s?h\s?\d{0,2}\s*([-–—à]|a)\s*\d{1,2}\s?h\s?\d{0,2}|(오전|오후)?\s?\d{1,2}\s?시\s*[~\-–～]\s*(오전|오후)?\s?\d{1,2}\s?시)/i;
const CLOSED = /(定休日?|休業日?|休診日?|[月火水木金土日]曜[^\n]{0,10}休|祝日[^\n]{0,4}休|年中無休|無休|不定休|休息日|周[一二三四五六日天]休|星期[一二三四五六日天]休|全年无休|节假日|closed\s+(on\s+)?(mon|tue|wed|thu|fri|sat|sun|holidays?)|open\s+(daily|7 days|every day|seven days)|毎日|每天|公休|全年無休|週[一二三四五六日]休|國定假日|cerrado|abierto todos los días|todos los días|fechado|aberto todos os dias|todos os dias|fermé|fermeture|ouvert tous les jours|7j\/7|7 jours sur 7|geschlossen|ruhetag|täglich geöffnet|täglich|휴무|휴진|정기\s?휴일|연중무휴|매일)|\bevery\s?day\b|\b7 days a week\b|todos los días|tous les jours|jeden tag|\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?\s*[–—~〜-]\s*(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b|[月火水木金土日](曜日?)?\s*[〜~～ー–-]\s*[月火水木金土日]|(周|星期)[一二三四五六日天]\s*(至|到|[〜~～–-])\s*(周|星期)?[一二三四五六日天]|\b(lunes|martes|miércoles|jueves|viernes|sábado|domingo)\s+a\s+(lunes|martes|miércoles|jueves|viernes|sábado|domingo)\b/i;
const WEEKDAYS = [/(月曜|周一|星期一|\bmon(day)?\b|週一|lunes|segunda|lundi|montag|월요일)/i, /(火曜|周二|星期二|\btue(s(day)?)?\b|週二|martes|terça|mardi|dienstag|화요일)/i, /(水曜|周三|星期三|\bwed(nesday)?\b|週三|miércoles|quarta|mercredi|mittwoch|수요일)/i, /(木曜|周四|星期四|\bthu(r(s(day)?)?)?\b|週四|jueves|quinta|jeudi|donnerstag|목요일)/i, /(金曜|周五|星期五|\bfri(day)?\b|週五|viernes|sexta|vendredi|freitag|금요일)/i, /(土曜|周六|星期六|\bsat(urday)?\b|週六|sábado|samedi|samstag|토요일)/i, /(日曜|周日|周天|星期日|星期天|\bsun(day)?\b|週日|domingo|dimanche|sonntag|일요일)/i];
const PHONE = /((TEL|Tel|tel|電話|电话|Phone|phone|Call|call|☎|📞|Teléfono|teléfono|Telefone|telefone|Téléphone|téléphone|Tél|tél|Telefon|telefon|전화|연락처)\s*[:：.]?\s*\+?\(?\d[\d\-\s().]{7,}\d|\b0\d{1,4}-\d{1,4}-\d{3,4}\b|(?<!\d)1[3-9]\d{9}(?!\d)|\(\d{3}\)\s?\d{3}-\d{4}|\+\d{1,3}[\s.-]?\(?\d{1,4}\)?[\s.-]?\d{2,4}[\s.-]?\d{2,4}([\s.-]?\d{2,4})?|\b0\d{1,2}-\d{3,4}-\d{4}\b)/;
const MENU_WORD = /(メニュー|料金|価格表|お品書き|菜单|价目|价格表|收费标准|\bmenu\b|\bprice list\b|價目|價格表|收費標準|菜單|menú|carta|precios|tarifas|cardápio|preços|tabela de preços|la carte|tarifs|prix|speisekarte|preise|preisliste|메뉴|가격|요금)/i;
const PRICE = /([¥￥$€£]\s?\d|\d[\d,]*\s?(円|元|yen)|税込|税別|免费|免費|無料|free\b|R\$\s?\d|\d[\d.,]*\s?(€|eur\b|원|₩)|[€₩]\s?\d|gratis|grátis|gratuit|kostenlos|무료)/i;
const HOURS_IMG = /(営業|hours|时间|時間|menu|メニュー|菜单|price|料金|价目|營業|菜單|價目|horario|horário|horaires|öffnungszeiten|영업|메뉴|carta|cardápio|carte|speisekarte|preise|precios|preços|tarifs|가격)/i;

const MEDICAL_TYPE = /^(Dentist|MedicalClinic|Physician|Hospital|MedicalBusiness|Optician|VeterinaryCare|MedicalOrganization)$/;
const MEDICAL_WORD = /(診療科|診療時間|診療案内|外来|歯科医院|クリニック|医院|病院|院長|診察|門诊|诊所|牙科|医院|clinic|dental|dentist|physician)/i;
/** Japan, 医療広告ガイドライン: wording a clinic's site may not use (superlatives, guarantees, testimonials, before/after) */
const MED_SUPERLATIVE = /(日本一|地域一番|業界一|No\.?\s?1|ナンバーワン|最高の(治療|技術|医療)|最先端の(治療|医療)|唯一の)/i;
const MED_GUARANTEE = /(絶対(に)?(安全|治る|成功|保証)|(効果|治療|結果)を?(完全|絶対)?保証(します|いたします)|必ず(治|成功|効果)|100\s?%\s?(安全|成功|効果)|痛みは?(一切|全く)ありません)/;
const MED_TESTIMONIAL = /(患者様の(声|体験談)|体験談|口コミ(紹介)?|お客様の声)/;
const MED_BEFORE_AFTER = /(ビフォー?・?アフター|before\s*(&|and|\/)\s*after|症例写真|術前術後)/i;
/** Japan, 消費税法 総額表示: a price shown to consumers must include tax; "税抜" alone is not allowed */
const TAX_EX = /(\d[\d,]*\s?円?\s?[（(]?\s?(税抜|税別|本体価格|\+\s?税|＋\s?税)|(税抜|税別)(価格)?\s?[:：]?\s?[¥￥]?\d)/;
const TAX_IN = /(税込|税込み|内税|うち消費税|総額)/;
/** China, 广告法 第十六条: a medical advertisement may not promise a cure, state a cure or success rate, or rank itself */
const CN_MED_CLAIM = /(治愈率|有效率|成功率\s?\d|保证治愈|包治|根治|药到病除|无效退款|不(会)?复发|(全(市|省|国)|本市|业内)(最好|第一|最强|顶尖)|最好的(医生|医院|诊所|治疗|牙医)|第一(家|名)(医院|诊所))/;
const CN_MEDICAL = /(诊所|医院|牙科|门诊|医生|口腔|治疗|就诊|看诊|体检)/g;
const chinese = (f: Facts) => /^zh(-cn|-hans)?$/i.test(f.lang ?? "") || (!/[\u3040-\u30ff]/.test(f.text) && (f.text.match(/[\u4e00-\u9fff]/g) ?? []).length >= 20);
const japanese = (f: Facts) => /^ja/i.test(f.lang ?? "") || /[\u3040-\u30ff]{6,}/.test(f.text);

/** checks that come from the law of the place, not from the kind of page: run on any consumer page */
export function lawFindings(f: Facts): RawFinding[] {
  if (!f) return [];
  if (chinese(f) && !japanese(f)) {
    const medical = f.types.some((t) => MEDICAL_TYPE.test(t)) || (f.text.match(CN_MEDICAL) ?? []).length >= 2;
    return medical && CN_MED_CLAIM.test(f.text) ? [{ id: "cn-med-claim", level: "error", where: "page" }] : [];
  }
  if (!japanese(f)) return [];
  const out: RawFinding[] = [];
  const b2b = /(法人|事業者|業務用|業者|卸売?|BtoB|B2B|取引先)[^\n]{0,8}(様|向け|専用|限定)|会員制卸|業務用卸/.test(f.text);
  if (TAX_EX.test(f.text) && !TAX_IN.test(f.text) && !b2b) out.push({ id: "jp-tax-excluded", level: "error", where: "page" });
  const medical = f.types.some((t) => MEDICAL_TYPE.test(t)) || ((f.text.match(new RegExp(MEDICAL_WORD.source, "gi")) ?? []).length >= 2);
  if (medical) {
    if (MED_SUPERLATIVE.test(f.text)) out.push({ id: "jp-med-superlative", level: "error", where: "page" });
    if (MED_GUARANTEE.test(f.text)) out.push({ id: "jp-med-guarantee", level: "error", where: "page" });
    if (MED_TESTIMONIAL.test(f.text)) out.push({ id: "jp-med-testimonial", level: "error", where: "page" });
    const explained = /(費用|料金|価格)/.test(f.text) && /(リスク|副作用)/.test(f.text) && /(治療内容|治療期間|期間|回数|内容)/.test(f.text);
    if ((MED_BEFORE_AFTER.test(f.text) || f.imgs.some((s) => /(before|after|ビフォー|アフター|術前|術後)/i.test(s))) && !explained) out.push({ id: "jp-med-before-after", level: "warn", where: "page" });
  }
  return out;
}

const walkIn = (f: Facts) => f.types.some((t) => LOCAL_TYPE.test(t) && !GENERIC_TYPE.test(t));
export function isLocalBusiness(f: Facts): boolean {
  if (walkIn(f)) return true;
  if ((f.h2 ?? 0) >= 40) return false; // that many sections side by side is a catalogue or a directory that names such things, not one shop
  // any company has an address and a map link in its footer; a shop or clinic also talks about its opening hours
  const hours = HOURS_WORD.test(f.text) || f.imgs.some((x) => HOURS_IMG.test(x));
  const signals = [ACCESS_WORD.test(f.text), hasAddress(f.text), f.mapLinks + f.mapFrames > 0];
  return hours && signals.filter(Boolean).length >= 1;
}

/** page languages whose hours / address / price words the patterns above know */
const BIZ_LANG = /^(en|ja|zh|ko|es|pt|fr|de)\b/i;
const knownLang = (f: Facts) => BIZ_LANG.test(f.lang ?? "") || (!f.lang && !/[\u0400-\u04ff\u0590-\u06ff\u0900-\u097f\u0e00-\u0e7f]{12,}/.test(f.text.slice(0, 4000)));

export function businessFindings(f: Facts): RawFinding[] {
  if (!f || !isLocalBusiness(f)) return [];
  // a page in a language these patterns do not read: say nothing rather than “no opening hours” on a page that has them
  if (!knownLang(f)) return f.types.some((t) => LOCAL_TYPE.test(t)) && !(f.keys.includes("openingHours") || f.keys.includes("openingHoursSpecification")) ? [{ id: "biz-ld-no-hours", level: "note", where: "page" }] : [];
  const out: RawFinding[] = [];
  const has = (k: string) => f.keys.includes(k);
  const ld = f.types.some((t) => LOCAL_TYPE.test(t));
  // "no opening hours" is a must-fix only when the structured data names a place people walk into
  const hoursText = TIME_RANGE.test(f.text);
  const hoursLd = has("openingHours") || has("openingHoursSpecification");
  const hoursImg = f.imgs.filter((s) => HOURS_IMG.test(s)).length;

  const sure = walkIn(f) ? "error" : "warn";
  // a place to stay has check-in times, not opening hours: asking it for hours would be a wrong finding
  const lodging = f.types.some((t) => /^(Hotel|LodgingBusiness|BedAndBreakfast|Hostel|Motel|Resort|Campground)$/.test(t));
  if (lodging) { /* no hours expected */ } else if (!hoursText && !hoursLd) {
    if (HOURS_WORD.test(f.text) || hoursImg) out.push({ id: "biz-hours-unreadable", level: sure, where: "page", a: { n: hoursImg } });
    else out.push({ id: "biz-no-hours", level: sure, where: "page" });
  } else if (hoursText && !CLOSED.test(f.text) && WEEKDAYS.filter((w) => w.test(f.text)).length < 5 && !has("openingHoursSpecification")) {
    out.push({ id: "biz-no-closed-day", level: "warn", where: "page" });
  }

  const addrText = hasAddress(f.text);
  if (!addrText && !has("address") && !has("streetAddress")) {
    out.push({ id: f.mapLinks + f.mapFrames ? "biz-address-only-map" : "biz-no-address", level: f.mapLinks + f.mapFrames ? "warn" : sure, where: "page" });
  }

  const phoneText = PHONE.test(f.text);
  if (phoneText && f.tel === 0) out.push({ id: "biz-phone-not-link", level: "warn", where: "page" });
  else if (!phoneText && f.tel === 0 && !has("telephone")) out.push({ id: "biz-no-phone", level: "note", where: "page" });

  if (MENU_WORD.test(f.text) && !PRICE.test(f.text) && !has("priceRange")) out.push({ id: "biz-menu-no-price", level: "warn", where: "page" });

  if (!ld) out.push({ id: "biz-no-structured", level: "note", where: "page" });
  else if (!hoursLd && !lodging) out.push({ id: "biz-ld-no-hours", level: "note", where: "page" });
  return out;
}

/** wording, merged into the check's message table (assets.MSG) */
export const BIZ_MSG: Record<"zh" | "en" | "ja", Record<string, [string, string]>> = {
  zh: {
    "cn-med-claim": ["医疗机构的页面写了治愈率、“保证治愈”或“全市最好”这类说法", "中国《广告法》第十六条不允许医疗广告保证疗效、说明治愈率或有效率、和其他机构比较。删掉这些说法，写清楚能看什么、谁来看、怎么预约"],
    "jp-tax-excluded": ["价格只写了税前（税抜），没有写含税总额", "日本的消费税法规定，面向消费者的价格要写含税总额（総額表示），例如“1,100円（税込）”。只写税抜价格不合规"],
    "jp-med-superlative": ["医疗机构的页面用了“日本一”“No.1”“最先端”这类最高级说法", "日本的医疗广告指南禁止和其他医院比较、自称最好。改成具体的事实（设备名称、诊疗内容）"],
    "jp-med-guarantee": ["医疗机构的页面写了“绝对安全”“一定治好”这类保证", "医学上不存在绝对安全或一定有效，按医疗广告指南属于虚假广告。删掉保证，写清楚风险和副作用"],
    "jp-med-testimonial": ["医疗机构的页面放了患者体验谈或口碑", "日本的医疗广告指南禁止在医院网站上刊登患者对治疗内容和效果的体验谈。删掉，或者只保留和治疗无关的内容（比如候诊环境）"],
    "jp-med-before-after": ["医疗机构的页面有术前术后（ビフォーアフター）照片", "只能在写清楚治疗内容、费用、风险和副作用的前提下刊登；只放照片不合规"],
    "biz-no-hours": ["页面上没有营业时间", "写出每天几点到几点，例如“10:00–20:00，周二休息”。顾客最常为这个找到你的网站"],
    "biz-hours-unreadable": ["提到了营业时间，但读不到具体时间（可能写在图片里）", "把营业时间写成文字。图片里的字读屏念不出来，搜索和地图也读不到，手机上放大还会糊"],
    "biz-no-closed-day": ["写了营业时间，但没写休息日", "写明哪天休息，或者写“每天营业”，顾客才不会白跑一趟"],
    "biz-no-address": ["页面上没有地址", "写出完整地址和怎么走（最近的车站、步行几分钟），再加一个地图链接"],
    "biz-address-only-map": ["地址只在地图里，没有写成文字", "把地址写成文字。嵌入的地图在手机上常常加载不出来，也没法复制给导航"],
    "biz-phone-not-link": ["电话号码不能点", "把电话写成链接（<a href=\"tel:…\">），手机上点一下就能打"],
    "biz-no-phone": ["没有找到电话或其他联系方式", "如果接电话，写出号码；如果不接，写清楚怎么联系（预约表单、LINE、邮件）"],
    "biz-menu-no-price": ["有菜单或服务，但没写价格", "写出价格，或者写“面议”“¥ 3,000 起”。不知道价格的顾客常常直接离开"],
    "biz-no-structured": ["没有给搜索和地图看的店铺信息（结构化数据）", "加一段 LocalBusiness 结构化数据（JSON-LD），写上名称、地址、电话、营业时间，Google 搜索和地图才能直接显示"],
    "biz-ld-no-hours": ["结构化数据里没有营业时间", "在 LocalBusiness 里加 openingHoursSpecification，搜索结果里才会显示“营业中”"],
  },
  en: {
    "cn-med-claim": ["A medical page states a cure rate, promises a cure or claims to be the best", "China's Advertising Law (Art. 16) does not allow medical ads to guarantee results, state cure or success rates, or compare with others. Remove the claim and say what is treated, by whom and how to book"],
    "jp-tax-excluded": ["Prices are shown before tax only (税抜), without the tax-inclusive total", "Japan's Consumption Tax Act requires consumer prices to show the total including tax (総額表示), e.g. “¥1,100 (tax incl.)”"],
    "jp-med-superlative": ["A medical site uses superlatives such as “No. 1 in Japan” or “most advanced”", "Japan's medical advertising guidelines forbid comparing with other clinics or claiming to be the best. State concrete facts instead"],
    "jp-med-guarantee": ["A medical site promises results (“absolutely safe”, “will be cured”)", "No treatment is guaranteed; the guidelines treat this as false advertising. Remove the promise and state risks and side effects"],
    "jp-med-testimonial": ["A medical site shows patient testimonials or reviews", "The guidelines forbid patient testimonials about treatment and its effects on a clinic's own site. Remove them"],
    "jp-med-before-after": ["A medical site shows before/after photos", "Allowed only next to the treatment details, cost, risks and side effects; photos alone are not"],
    "biz-no-hours": ["No opening hours on the page", "Write the hours for each day, e.g. “10:00–20:00, closed Tuesdays”. It is the most common reason people look you up"],
    "biz-hours-unreadable": ["Opening hours are mentioned but cannot be read (probably in an image)", "Write the hours as text. Text in images is not read by screen readers, search or maps, and blurs when zoomed on a phone"],
    "biz-no-closed-day": ["Hours are given but not the days you are closed", "Say which days you are closed, or “open every day”, so nobody makes a wasted trip"],
    "biz-no-address": ["No address on the page", "Write the full address and how to get there (nearest station, minutes on foot), plus a map link"],
    "biz-address-only-map": ["The address is only inside a map, not written out", "Write the address as text. Embedded maps often fail to load on phones and cannot be copied into navigation"],
    "biz-phone-not-link": ["The phone number cannot be tapped", "Make it a link (<a href=\"tel:…\">) so a phone can call it in one tap"],
    "biz-no-phone": ["No phone or other way to get in touch", "Give the number if you take calls; otherwise say how to reach you (booking form, chat, email)"],
    "biz-menu-no-price": ["A menu or services are listed without prices", "Give prices, or “on request” or “from $30”. People who cannot see a price often leave"],
    "biz-no-structured": ["No business details for search and maps (structured data)", "Add LocalBusiness JSON-LD with name, address, phone and hours so Google Search and Maps can show them"],
    "biz-ld-no-hours": ["Structured data has no opening hours", "Add openingHoursSpecification to the LocalBusiness so search results can show “Open now”"],
  },
  ja: {
    "cn-med-claim": ["医療機関のページに治癒率、「必ず治る」「市内で一番」などの表現がある", "中国の広告法第16条では、医療広告で効果を保証すること、治癒率・有効率を示すこと、他院と比べることが禁じられています。表現を削り、診療内容・担当医・予約方法を書いてください"],
    "jp-tax-excluded": ["価格が税抜のみで、税込の総額が書かれていない", "消費者向けの価格は消費税込みの総額表示が義務です（例：「1,100円（税込）」）。税抜のみの表示は消費税法に反します"],
    "jp-med-superlative": ["医療機関のページに「日本一」「No.1」「最先端」などの最上級表現がある", "医療広告ガイドラインでは他院との比較や最上級表現（比較優良広告）は禁止です。設備名や診療内容など具体的な事実に置き換える"],
    "jp-med-guarantee": ["医療機関のページに「絶対安全」「必ず治る」などの保証表現がある", "医学上ありえない表現として虚偽広告にあたります。保証表現を削り、リスクや副作用を書く"],
    "jp-med-testimonial": ["医療機関のページに患者の体験談・口コミがある", "治療内容や効果に関する患者の体験談は医療広告ガイドラインで禁止です。削除する"],
    "jp-med-before-after": ["医療機関のページに術前術後（ビフォーアフター）写真がある", "治療内容・費用・主なリスクや副作用を併記しない限り掲載できません"],
    "biz-no-hours": ["営業時間が載っていない", "曜日ごとの営業時間を書く（例：「10:00〜20:00、火曜定休」）。お客様がサイトを見る一番の理由です"],
    "biz-hours-unreadable": ["営業時間に触れているが、時間が読み取れない（画像の可能性）", "営業時間を文字で書く。画像の文字は読み上げ・検索・地図に読まれず、スマホで拡大するとぼやけます"],
    "biz-no-closed-day": ["営業時間はあるが、定休日が書かれていない", "定休日、または「年中無休」と書く。無駄足を防げます"],
    "biz-no-address": ["住所が載っていない", "住所と行き方（最寄り駅、徒歩何分）を書き、地図へのリンクを添える"],
    "biz-address-only-map": ["住所が地図の中にしかなく、文字で書かれていない", "住所を文字で書く。埋め込み地図はスマホで表示されないことがあり、ナビにコピーもできません"],
    "biz-phone-not-link": ["電話番号がタップできない", "電話番号をリンクにする（<a href=\"tel:…\">）。スマホからワンタップでかけられます"],
    "biz-no-phone": ["電話番号などの連絡先が見つからない", "電話を受けるなら番号を、受けないなら連絡方法（予約フォーム、LINE、メール）を書く"],
    "biz-menu-no-price": ["メニューやサービスに価格がない", "価格、または「要相談」「3,000円〜」と書く。価格が見えないと離脱されがちです"],
    "biz-no-structured": ["検索や地図向けの店舗情報（構造化データ）がない", "LocalBusiness の JSON-LD に店名・住所・電話・営業時間を入れると、Google 検索とマップに表示されます"],
    "biz-ld-no-hours": ["構造化データに営業時間がない", "LocalBusiness に openingHoursSpecification を加えると、検索結果に「営業中」が出ます"],
  },
};
