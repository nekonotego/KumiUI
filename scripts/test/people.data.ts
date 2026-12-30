/**
 * Fifty made-up people who come to KumiUI, written the way people write: half sentences, typos, prices in any form, a
 * message pasted from a chat. `keep` is what they said and must find on their page, in their own words. `not` must never
 * be on it. Used by scripts/test/people.test.mts. No real shop, person or number.
 */
export interface Person {
  who: string; lang: "zh" | "en" | "ja" | "es"; phone?: boolean; say: string;
  /** what they type into the questions, by field; a field that is not asked is a finding only when `keep` then fails */
  fill?: Partial<Record<"name" | "about" | "offers" | "hours" | "address" | "phone" | "link", string>>;
  /** options they press (by value) */ pick?: { trade?: string; goal?: string };
  paste?: string; people?: string; photos?: number;
  /** complaints they make about the page, one after the other */ gripe?: string[];
  keep?: string[]; not?: string[];
  /** they press "make the page in the language I wrote in" */ turn?: boolean;
  /** a page to work in, not a website */ tool?: boolean;
  /** they write nothing usable: the front door has to answer them, not make a page */ stays?: RegExp;
}
export const PEOPLE: Person[] = [
  // --- shop owners, Chinese
  { who: "拉面店老板，手机，只写一句", lang: "zh", phone: true, say: "我开了一家拉面店，想要个网站", fill: { name: "麺屋 山田", offers: "豚骨拉面 980円\n味玉 +150円\n煎饺（6个）480円", hours: "11:00-15:00 / 17:30-22:00 周一休", address: "东京都新宿区百人町1-2-3", phone: "03-0000-1111" }, keep: ["麺屋 山田", "豚骨拉面", "980", "味玉", "150", "煎饺", "480", "周一休", "百人町1-2-3", "03-0000-1111"] },
  { who: "奶茶店，说了杯型和糖量", lang: "zh", say: "奶茶店官网，小杯 12 元、中杯 15 元、大杯 18 元，糖量可以选无糖、半糖、全糖", fill: { name: "半糖" }, keep: ["小杯", "中杯", "大杯", "12", "15", "18", "糖量", "无糖", "半糖", "全糖"] },
  { who: "办放映会的人，一句说完", lang: "zh", phone: true, say: "电影放映会的报名页，1月16日 19:00，下北泽 Trollywood，40 个座位", keep: ["电影放映会", "1月16日", "19:00", "下北泽 Trollywood", "40 个座位", "报名"], not: ["example.com", "24 小时"] },
  // trades on no list of ours: each is asked when it opens and where it is, and every price stands apart from its words
  { who: "独木舟向导，带照片，要预约", lang: "zh", photos: 5, say: "野渡，千岛湖的独木舟向导官网，带人划船、在湖边露营", fill: { name: "野渡", about: "清晨下水，一船两人。", offers: "半日划行 260 元 清晨六点下水，含热茶\n湖边一夜 880 元 划到对岸扎营", hours: "四月到十一月，每天 6:00–19:00", address: "千岛湖镇东岸小码头" }, pick: { goal: "book" }, people: "老周 向导 在湖边长大，划了二十年", keep: ["半日划行", "清晨六点下水，含热茶", "260 元", "老周", "在湖边长大", "6:00–19:00", "东岸小码头"], not: ["能做什么"] },
  { who: "豆腐屋、写真なし", lang: "ja", phone: true, say: "豆腐処みなと屋、函館の豆腐店のホームページ", fill: { name: "豆腐処みなと屋", offers: "木綿豆腐 280円 しっかり固め\n絹ごし 260円 なめらか", hours: "火〜土 7:00–13:00", address: "函館市みなと通り2-8" }, pick: { goal: "visit" }, keep: ["木綿豆腐", "しっかり固め", "280円", "7:00–13:00", "みなと通り"] },
  { who: "奶茶店，价格写成一行", lang: "zh", phone: true, say: "奶茶店官网 珍珠奶茶18元 杨枝甘露25元 柠檬茶15元", fill: { name: "半糖" }, keep: ["半糖", "珍珠奶茶", "18", "杨枝甘露", "25", "柠檬茶", "15"], not: ["官网"] },
  { who: "美甲师，从朋友圈复制一大段", lang: "zh", phone: true, say: "美甲店的网站", paste: "💅小满美甲💅\n营业时间：10:00-21:00（周二休息）\n地址：杭州市西湖区文三路 88 号 2 楼\n电话：0571-0000-0000\n单色 128元\n猫眼 168元\n延长 258元起", keep: ["小满美甲", "10:00-21:00", "文三路 88 号", "0571-0000-0000", "单色", "128", "猫眼", "168", "258"], gripe: ["颜色太艳了"] },
  { who: "繁体字的花店", lang: "zh", say: "幫我的花店做一個網站，叫「晨間花事」，花束 $880 起，每日 11:00–20:00，台北市大安區", keep: ["晨間花事", "花束", "880", "11:00–20:00", "台北市大安區"] },
  { who: "瑜伽老师，不写价格", lang: "zh", say: "瑜伽教室网站，要能预约体验课", fill: { name: "慢慢瑜伽", about: "小班，最多六个人", phone: "138-0000-0000" }, keep: ["慢慢瑜伽", "小班，最多六个人", "138-0000-0000"], not: ["价格写在这里"] },
  { who: "律师，怕夸大", lang: "zh", say: "律师事务所的官网，不要写成功率，不要客户评价", fill: { name: "林与周律师事务所", offers: "劳动纠纷\n合同审查 2000元/份\n离婚与继承", address: "上海市静安区南京西路 100 号" }, keep: ["林与周律师事务所", "劳动纠纷", "合同审查", "2000", "离婚与继承", "南京西路 100 号"], not: ["成功率", "%"] },
  { who: "修车铺，只会说事", lang: "zh", phone: true, say: "修车的 换机油200 补胎50 洗车30 早八点到晚八点 13800000000", fill: { name: "老王汽修" }, keep: ["老王汽修", "换机油", "200", "补胎", "50", "洗车", "30", "13800000000"] },
  { who: "民宿，有照片", lang: "zh", say: "海边民宿的网站，可以订房", fill: { name: "听潮小筑", offers: "海景大床房 680元/晚\n亲子房 880元/晚", address: "福建省霞浦县三沙镇 5 号" }, photos: 4, keep: ["听潮小筑", "海景大床房", "680", "亲子房", "880", "三沙镇 5 号"], gripe: ["太挤了"] },
  { who: "宠物店，全填满", lang: "zh", say: "宠物美容店", fill: { name: "毛孩子俱乐部", about: "只做小型犬和猫", offers: "洗澡（5kg以下） 88元\n造型修剪 198元\n寄养 120元/天", hours: "周三到周日 10点到7点", address: "成都市武侯区科华北路 66 号", phone: "028-0000 0000" }, people: "小鹿，美容师，十年\n阿杰，店长", keep: ["毛孩子俱乐部", "只做小型犬和猫", "洗澡（5kg以下）", "88", "造型修剪", "198", "120", "周三到周日 10点到7点", "小鹿", "阿杰"] },
  { who: "健身房，抱怨四次", lang: "zh", say: "健身房官网，年卡 2880 元，月卡 399 元，24小时营业", fill: { name: "铁房子" }, keep: ["铁房子", "年卡", "2,?880", "月卡", "399", "24小时"], gripe: ["太土了", "还是太土", "看不清", "高级一点"] },
  { who: "书店，长句子", lang: "zh", say: "想给我们街角的独立书店做一个安静一点的网站，主要是告诉大家每个月的读书会是哪一天，卖的书不用全列出来，咖啡也有但不是重点，周一不开，其他时间中午十二点到晚上九点", fill: { name: "转角" }, keep: ["转角"], not: ["¥"] },
  { who: "婚礼摄影师", lang: "zh", say: "婚礼摄影 作品集网站", fill: { name: "Studio 白", offers: "半天 3800元\n全天 6800元" }, photos: 6, pick: { goal: "contact" }, keep: ["Studio 白", "半天", "3800", "全天", "6800"] },
  { who: "搬家公司", lang: "zh", phone: true, say: "搬家公司网站，打电话就能约", fill: { name: "轻松搬家", offers: "小型搬家 380元起\n钢琴 单独报价", phone: "400-000-0000" }, keep: ["轻松搬家", "小型搬家", "380", "钢琴", "单独报价", "400-000-0000"], not: ["单独报价 —"] },
  { who: "家教", lang: "zh", say: "我是数学家教，教初中，一小时200，想做个主页", fill: { name: "陈老师数学", offers: "一小时 200元" }, keep: ["陈老师数学", "200"] },
  { who: "蛋糕工作室，价格带范围", lang: "zh", say: "蛋糕工作室官网", fill: { name: "Butter & Co. <3", offers: "6寸 198-258元\n8寸 298-358元\n甜品台 面议" }, keep: ["Butter & Co. <3", "6寸", "198-258", "8寸", "298-358", "甜品台", "面议"] },
  { who: "公益组织", lang: "zh", say: "流浪猫救助的公益网站，想让人来领养", fill: { name: "猫的一家", about: "我们不收钱，只收猫粮" }, keep: ["猫的一家", "我们不收钱，只收猫粮"], not: ["元"] },
  { who: "农场主，只贴一段话", lang: "zh", phone: true, say: "农场", paste: "我们在山东烟台种苹果，红富士 5斤 39.9元，10斤 69.9元，顺丰包邮。电话 0535-0000000", fill: { name: "老李果园" }, keep: ["老李果园", "39.9", "69.9", "0535-0000000"] },
  { who: "游戏开发者", lang: "zh", say: "独立游戏的官网，要一个去 Steam 的按钮", fill: { name: "雾中灯塔", about: "一个人做的解谜游戏", link: "https://store.steampowered.com/app/000" }, pick: { goal: "get" }, keep: ["雾中灯塔", "一个人做的解谜游戏"] },
  // --- tools for work, Chinese
  { who: "电商运营", lang: "zh", tool: true, say: "电商订单后台，要能按状态筛选" },
  { who: "客服主管", lang: "zh", tool: true, say: "客服工单，要搜索和分页", gripe: ["太挤了"] },
  { who: "仓库管理员，手机", lang: "zh", phone: true, tool: true, say: "库存管理，快没货的要标出来" },
  { who: "人事", lang: "zh", tool: true, say: "员工请假审批的页面" },
  { who: "老板看周报", lang: "zh", tool: true, say: "给老板看的销售周报" },
  // --- people who do something odd
  { who: "什么都不写就按", lang: "zh", say: "", stays: /先写一句/ },
  { who: "只打了几个空格和标点", lang: "zh", phone: true, say: " 。。。 ", stays: /先写一句|听到/ },
  { who: "写了一段脚本", lang: "zh", say: "咖啡店官网 <script>alert(1)</script>", fill: { name: "<img src=x onerror=alert(1)>", offers: "拿铁 <b>32</b> 元" }, keep: ["拿铁"] },
  { who: "店名特别长", lang: "zh", phone: true, say: "餐厅官网", fill: { name: "老北京正宗铜锅涮羊肉炭火烤肉家庭聚餐宴会厅（望京旗舰店）", offers: "手切羊肉 68元", phone: "010-0000-0000" }, keep: ["望京旗舰店", "手切羊肉", "68"] },
  { who: "菜单有四十道菜", lang: "zh", say: "川菜馆的网站", fill: { name: "辣得好", offers: Array.from({ length: 40 }, (_, i) => `第${i + 1}道菜 ${20 + i}元`).join("\n") }, keep: ["辣得好", "第1道菜", "第40道菜", "59"] },
  { who: "说错了又改口", lang: "zh", say: "做个咖啡店，不对，是茶馆的网站", fill: { name: "一盏" }, keep: ["一盏"], not: ["咖啡"] },
  // --- English
  { who: "Barber, phone, typos", lang: "en", phone: true, say: "need a webiste for my barber shop, haircut $25, beard trim $15", fill: { name: "Sharp Side", hours: "Tue-Sat 9am-6pm", address: "12 Elm Street, Springfield", phone: "(555) 010-0199" }, keep: ["Sharp Side", "haircut", "25", "beard trim", "15", "Tue-Sat 9am-6pm", "12 Elm Street", "(555) 010-0199"] },
  { who: "Plumber who wants calls", lang: "en", phone: true, say: "Plumber website. Emergency callouts 24/7. Call 020 7946 0000", fill: { name: "Dave's Plumbing" }, keep: ["Dave's Plumbing", "020 7946 0000"], not: ["years of experience", "satisfied"] },
  { who: "Bakery with a full menu", lang: "en", say: "a website for our bakery called Rise & Shine", fill: { offers: "Bread\nSourdough $8\nRye $7.50\nPastries\nCroissant $4\nCinnamon roll $4.75", hours: "Wed–Sun 7am–2pm", address: "4 Mill Lane, Hudson" }, keep: ["Rise & Shine", "Sourdough", "8", "Rye", "7.50", "Croissant", "Cinnamon roll", "4.75", "Wed–Sun 7am–2pm", "4 Mill Lane"] },
  { who: "SaaS founder", lang: "en", say: "Landing page for an invoicing app for freelancers", fill: { name: "Paperclip", about: "Invoices that chase themselves", link: "https://example.org/signup" }, pick: { goal: "get" }, keep: ["Paperclip", "Invoices that chase themselves"], not: ["Trusted by", "customers", "10,000", "99.9"] },
  { who: "Wedding planner", lang: "en", say: "Wedding planner site, elegant, with a contact form", fill: { name: "Ivory & Oak", offers: "Full planning from $4,500\nDay-of coordination $1,200" }, keep: ["Ivory & Oak", "Full planning", "4,500", "Day-of coordination", "1,200"], gripe: ["too plain"] },
  { who: "Yoga studio, says what not to have", lang: "en", say: "Yoga studio website, no testimonials, no stock photos, calm colours", fill: { name: "Still Point", offers: "Drop-in $18\n10-class pass $150" }, keep: ["Still Point", "Drop-in", "18", "10-class pass", "150"] },
  { who: "Dentist", lang: "en", say: "dental clinic website where patients can book online", fill: { name: "Maple Dental", offers: "Check-up and clean $120\nWhitening $350", hours: "Mon-Fri 8-5", phone: "+1 415 555 0100" }, people: "Dr. Ana Ruiz, dentist, speaks Spanish", keep: ["Maple Dental", "Check-up and clean", "120", "Whitening", "350", "Mon-Fri 8-5", "415 555 0100", "Dr. Ana Ruiz"] },
  { who: "Food truck, one line", lang: "en", phone: true, say: "taco truck", fill: { name: "Taco Norte", offers: "Al pastor 3 for $10\nHorchata $4" }, keep: ["Taco Norte", "Al pastor", "Horchata"] },
  { who: "Freelance designer", lang: "en", say: "portfolio for a freelance illustrator", fill: { name: "June Park", about: "Editorial and children's books" }, photos: 5, keep: ["June Park", "Editorial and children's books"] },
  { who: "Support lead", lang: "en", tool: true, say: "support ticket dashboard with search" },
  { who: "Finance", lang: "en", tool: true, phone: true, say: "monthly revenue report for the board" },
  // --- Japanese
  { who: "喫茶店の店主", lang: "ja", say: "喫茶店のホームページを作りたい", fill: { name: "喫茶 木漏れ日", offers: "ブレンド 550円\nナポリタン 950円", hours: "8:00〜18:00（木曜定休）", address: "名古屋市中区栄3-1-1", phone: "052-000-0000" }, keep: ["喫茶 木漏れ日", "ブレンド", "550", "ナポリタン", "950", "木曜定休", "栄3-1-1", "052-000-0000"] },
  { who: "美容室、スマホ", lang: "ja", phone: true, say: "美容室のサイト、予約できるように。カット4,400円、カラー7,700円", fill: { name: "hair salon ゆう" }, keep: ["hair salon ゆう", "カット", "4,400", "カラー", "7,700"], gripe: ["ダサい"] },
  { who: "整体院、貼り付け", lang: "ja", phone: true, say: "整体院のホームページ", paste: "さくら整体院\n営業時間 9:00〜19:00\n住所 京都市左京区一乗寺1-1\nTEL 075-000-0000\n初回 3,000円\n60分コース 6,000円", keep: ["さくら整体院", "9:00〜19:00", "一乗寺1-1", "075-000-0000", "初回", "3,000", "60分コース", "6,000"] },
  { who: "税理士", lang: "ja", say: "税理士事務所のサイト", fill: { name: "青木税理士事務所", offers: "確定申告 55,000円〜\n顧問契約 月額33,000円〜" }, keep: ["青木税理士事務所", "確定申告", "55,000", "顧問契約", "33,000"], not: ["実績No.1"] },
  { who: "在庫担当", lang: "ja", tool: true, say: "在庫管理の画面、少ないものを目立たせたい" },
  // --- Spanish
  { who: "Restaurante familiar", lang: "es", say: "Quiero una web para mi restaurante, menú del día 14 €, paella 18 €", fill: { name: "Casa Pepa", hours: "Martes a domingo, 13:00–16:00", address: "Calle Mayor 5, Valencia", phone: "960 00 00 00" }, keep: ["Casa Pepa", "menú del día", "14", "paella", "18", "Martes a domingo", "Calle Mayor 5", "960 00 00 00"] },
  { who: "Peluquería, móvil", lang: "es", phone: true, say: "peluquería con reservas", fill: { name: "Rizos", offers: "Corte 20 €\nTinte 45 €" }, keep: ["Rizos", "Corte", "20", "Tinte", "45"], gripe: ["muy feo"] },
  { who: "Abogada", lang: "es", say: "Página web para una abogada de familia", fill: { name: "Laura Gil Abogada", about: "Divorcios y herencias en Sevilla" }, keep: ["Laura Gil Abogada", "Divorcios y herencias en Sevilla"], not: ["casos ganados"] },
  { who: "Almacén", lang: "es", tool: true, say: "panel de inventario con alertas de stock bajo" },
  // --- a page written in another language than the browser's
  { who: "中文界面，网站要英文内容", lang: "zh", say: "Website for a pottery studio in Lisbon", fill: { name: "Barro", offers: "Wheel class €45\nOpen studio €20", address: "Rua das Flores 10, Lisbon" }, turn: true, keep: ["Barro", "Wheel class", "45", "Open studio", "20", "Rua das Flores 10", "Services and prices"], not: ["价", "来之前"] },
];
