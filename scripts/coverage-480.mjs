/**
 * Writes docs/480-元素对照.md: every element of the 480-element gallery (docs/data/lucian-catalog.json) against KumiUI.
 * The verdict comes from rules on the element's own tags and category, first match wins; OVERRIDES fixes the ones the
 * rules get wrong. Run: node scripts/coverage-480.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
const { items } = JSON.parse(readFileSync("docs/data/lucian-catalog.json", "utf8"));
const has = (t, ...xs) => xs.some((x) => t.includes(x));
const C = (...names) => ({ k: "有", v: names.map((n) => "`" + n + "`").join("、") });
const S = (name) => ({ k: "展示级", v: "`" + name + "`" });
const B = (v) => ({ k: "内置", v });
const N = (v) => ({ k: "不做", v });
const L = (v = "") => ({ k: "还没有", v });
const O = (v) => ({ k: "范围外", v });

const OVERRIDES = {
  "001": S("MagneticButton"), "003": C("ConfirmAction"), "008": C("CommandSnippet"), "010": C("Menu"), "014": C("Checklist"), "015": C("ChoiceGroup", "PlanPicker"), "018": C("Quantity"), "019": C("ChoiceGroup"),
  "024": C("RangeSlider"), "026": C("CodeInput"), "029": C("TagInput"), "033": C("EditableList"), "039": C("Tabs", "AxSegmented"), "042": C("Stepper"), "046": C("CommandMenu"), "047": C("AxSegmented"),
  "053": C("SwipeDeck"), "056": C("PlanPicker"), "060": C("CompareSlider"), "061": C("Gallery"), "070": C("Toast"), "071": C("BulkList"), "079": B("加载中的区块显示和自己形状一样的骨架"), "086": C("AgentRun", "ChatThread"),
  "098": C("StatGroup"), "099": C("GoalRing"), "124": B("检查关卡和配色检查（checkPalette）就是对比度检查"), "143": O("电子表格"), "151": C("Heatmap"), "178": C("BulkList"), "197": L("新手引导的高亮遮罩"),
  "214": C("Row", "Panel"), "217": C("CompareTable"), "221": C("Sheet"), "230": C("Cart"), "240": C("Cart"), "250": C("UnsavedBar"), "161": C("CohortGrid"), "197": { k: "有", v: "`Tour`（一步一步的引导卡片，不盖住页面；没有高亮遮罩）" }, "255": C("Kanban"), "269": C("ConfirmAction"), "273": C("SlideOver"),
  "308": C("SortableList"), "317": C("SortableList", "DataTable"), "328": C("ExpandGrid"), "336": C("Sheet"), "339": C("CoverFlow"), "423": C("PlanPicker"), "424": C("Accordion"), "426": C("StatGroup"), "433": C("ChoiceGroup", "Switch"),
  "435": C("Toast"), "436": C("ConfirmAction"), "442": C("ProductCard"), "443": C("Checkout"), "444": C("Stepper", "Checkout"), "445": C("Cart"), "446": C("Rating"), "449": C("Pagination"),
  "462": C("ConfirmAction"), "467": C("MentionInput"), "470": C("BulkList", "Toast"), "472": C("ProgressList"), "473": C("TagInput"), "474": N("玻璃用在内容卡片上，检查会报 glass-card"), "103": C("Breadcrumb"), "239": C("CommandSnippet"), "272": C("CommandSnippet"), "216": C("Hero"), "419": C("Hero"), "233": C("PromptBox"), "252": C("Alert"),
  "441": C("ProductCard"), "258": C("BlurPhoto"), "203": C("ProductHotspots"), "313": C("SizePicker"), "265": C("DeliveryCutoff"), "356": C("ProductZoom"), "225": C("CookieNotice"), "288": C("ProductCard"), "292": C("FilterGallery"), "298": C("CouponCode"),
  "278": C("SeatPrice"), "305": C("Sheet", "ChoiceGroup"), "356": C("ProductZoom"), "452": C("PromptBox"), "453": C("AgentRun"), "454": C("AgentRun"), "455": C("AgentRun", "ConfirmAction"),
};

function verdict([id, name, cat, tags]) {
  if (OVERRIDES[id]) return OVERRIDES[id];
  const t = tags;
  // 1. effects that exist only as showcase
  if (has(t, "magnetic")) return S("MagneticButton");
  if (has(t, "parallax")) return S("ParallaxBand");
  if (has(t, "scroll-reveal")) return S("RevealList");
  if (has(t, "glow") && !has(t, "badges")) return S("GlowCard");
  if (has(t, "gradient-text")) return S("GradientHeadline");
  if (cat === "Cursor & Hover" && has(t, "cursor", "pointer")) return S("CursorArea");
  // 2. left out whatever the category
  if (has(t, "canvas", "particles", "starfield", "generative", "flow-field")) return N("画布粒子类背景：不传达信息，减少动态效果时只能整个去掉");
  if (has(t, "glitch", "scramble", "rgb")) return N("闪烁和故障效果可能引发不适（WCAG 2.3.1）");
  if (has(t, "gamification", "game", "confetti", "scratch-card", "prize", "celebration")) return N("游戏化奖励：目标客户（企业站和后台）用不上");
  if (has(t, "fomo")) return N("“刚刚有人购买”一类提示常被用来造假");
  if (cat === "Text Motion") return has(t, "streaming") ? C("AgentRun") : has(t, "tooltip") ? B("提示气泡") : has(t, "read-aloud", "reading") ? L("朗读和阅读辅助") : N("会动的文字不能按读者自己的速度读（WCAG 2.2.2）");
  if (cat === "Scroll Motion") return has(t, "sticky", "horizontal", "pin") ? C("StickyStory") : has(t, "infinite", "feed") ? C("Pagination", "LiveFeed") : has(t, "picker") ? L("滚轮选择器") : N("滚动触发的装饰动画；区块只在页面打开时进场一次");
  if (cat === "Hero & Backgrounds" && has(t, "scroll", "video", "preloader", "text-mask", "beams", "perspective")) return N("滚动或视频驱动的首屏效果：减少动态效果时要整个去掉，首屏还得成立");
  if (has(t, "password") && has(t, "strength", "strength-meter")) return C("PasswordField");
  if (has(t, "masonry")) return C("Masonry");
  if (has(t, "mention", "mentions")) return C("MentionInput");
  if (has(t, "permission", "priming", "focus-mode", "do-not-disturb", "passkey", "webauthn", "biometric")) return L("系统权限和登录方式的引导");
  if ((cat === "Site Builder Tools" || cat === "Document & Data Editing" || cat === "Layout, Schedule & Design") && !has(t, "install", "code-sample", "contrast", "breadcrumb", "markdown-preview")) return O("编辑器或设计工具里的专用控件");
  if (cat === "Cursor & Hover") return N("只在鼠标悬停时出现的效果，触屏和键盘用户看不到");
  if (cat === "Promos & Rewards") return has(t, "popup", "modal") ? C("ConfirmAction") : has(t, "progress") ? C("ProgressBar", "GoalRing") : N("促销小游戏：目标客户用不上");
  if (cat === "Data Motion") return has(t, "data-table") ? C("DataTable", "LiveFeed") : N("一直在动的图表读数更慢；图表只在数据变化时过渡");
  if (has(t, "3d", "css-3d", "isometric", "hologram") && !has(t, "tilt")) return N("3D 展示件：好看但不说明状态");
  if (has(t, "illustration") && has(t, "toggle", "switch", "theme")) return N("插画式开关：功能和普通开关一样（`Switch`）");
  // 3. components
  const rules = [
    [["command-palette"], C("CommandMenu")], [["kanban"], C("Kanban")], [["otp", "verification-code", "pin", "passcode"], C("CodeInput")], [["tag-input", "email-chips", "tags"], C("TagInput")],
    [["pagination", "pager"], C("Pagination")], [["toast", "snackbar"], C("Toast")], [["tooltip"], B("提示气泡")], [["accordion", "faq", "disclosure"], C("Accordion")], [["breadcrumb"], C("Breadcrumb")],
    [["wizard"], C("Stepper")], [["dropzone", "upload", "file-upload"], C("Upload")], [["rating", "stars"], C("Rating")], [["dual-thumb", "range"], C("RangeSlider")], [["quantity"], C("Quantity")],
    [["checkbox", "radio", "radio-cards", "chips", "multi-select"], C("ChoiceGroup")], [["bottom-sheet", "detents"], C("Sheet")], [["side-panel", "drawer", "master-detail"], C("SlideOver")],
    [["context-menu", "account-menu", "dropdown", "speed-dial"], C("Menu")], [["modal", "dialog", "confirm", "destructive"], C("ConfirmAction")], [["sidebar", "rail"], C("AppSidebar")],
    [["autocomplete", "combobox", "typeahead"], C("SearchBox")], [["date-picker", "date"], C("AxDateRange")], [["booking", "time-slot", "scheduling"], C("BookingSlots", "WeekCalendar")],
    [["comparison-table", "compare"], C("CompareTable")], [["before-after"], C("CompareSlider")], [["pricing", "plan", "plans", "plan-card"], C("PlanPicker")], [["lightbox"], C("Gallery")],
    [["cart", "order-summary", "promo-code", "free-shipping"], C("Cart")], [["checkout", "payment"], C("Checkout")], [["skeleton"], B("加载中的区块显示骨架")], [["empty-state", "no-results", "404", "not-found"], C("AxEmptyState")],
    [["agent", "tool-call"], C("AgentRun")], [["chat", "chat-input", "prompt", "composer", "chat-widget"], C("ChatThread", "PromptBox")], [["notification", "bell", "notifications"], C("NotificationCenter")],
    [["alert", "banner", "announcement", "save-bar"], C("Alert")], [["inline-edit"], C("EditableList")], [["undo"], C("BulkList", "Toast")], [["hold"], C("ConfirmAction")],
    [["data-table", "table"], C("DataTable")], [["reorder", "sort"], C("SortableList")], [["dock"], C("Dock")], [["tilt"], C("TiltCard")], [["testimonial", "testimonials", "quote"], C("Quote")],
    [["logos", "trust", "badges"], C("EvidenceStrip")], [["stats", "kpi", "odometer", "count-up"], C("StatGroup")], [["heatmap", "contribution-heatmap"], C("Heatmap")],
    [["sparkline", "line", "bar", "chart", "donut"], C("LineChart", "BarList")], [["timeline", "changelog", "tracking", "steps"], C("Timeline", "Stepper")], [["rings", "ring"], C("GoalRing", "ProgressBar")],
    [["checklist", "todo"], C("Checklist")], [["tabs", "segmented", "segmented-control"], C("Tabs", "AxSegmented")], [["bento", "features"], C("FeatureList", "FeatureTabs")],
    [["marquee", "ticker", "rolling"], C("Ticker")], [["feed", "realtime"], C("LiveFeed")], [["carousel", "card-stack", "swipe", "stories"], C("SwipeDeck", "CoverFlow")],
    [["hero", "headline"], C("Hero")], [["cta"], C("Hero", "Band")], [["footer"], C("Footer")], [["header", "navbar", "mega-menu", "hamburger"], C("Site")], [["code", "install", "terminal", "api", "cli"], C("CommandSnippet")],
    [["settings", "preferences"], C("SettingsList")], [["switch", "toggle"], C("Switch")], [["select", "listbox"], C("Select")], [["search"], C("SearchBox")],
    [["progress", "loading", "spinner", "meter", "quota", "usage"], C("ProgressBar")], [["form", "validation", "contact-form", "signup", "login", "sign-in", "sign-up", "newsletter", "subscribe", "password"], C("Form")],
    [["input", "textarea", "floating-label"], C("Input", "Form")], [["sticky", "scroll"], C("StickyStory")], [["profile", "avatars", "team", "members"], C("PeopleList")], [["button"], C("Button")],
    [["product", "product-card", "product-detail"], L("商品卡和商品详情")], [["map", "location"], L("地图")],
  ];
  for (const [keys, v] of rules) if (has(t, ...keys)) return v;
  // 4. tools rather than page components
  if (cat === "Document & Data Editing" || cat === "Layout, Schedule & Design" || cat === "Site Builder Tools") return O("编辑器或设计工具里的专用控件");
  if (cat === "Workflow & Systems") return O("具体业务的专用控件，放在行业包里做");
  if (cat === "Analytics & Data") return L("专门的图表类型");
  return L();
}

const rows = items.map((it) => ({ it, v: verdict(it) }));
const count = (k) => rows.filter((r) => r.v.k === k).length;
const cats = [...new Set(items.map((x) => x[2]))];
let md = `# 480 个元素逐个对照

> 由 \`node scripts/coverage-480.mjs\` 生成，不要手改。元素目录来自 [Lucian UX/UI Prompt](https://lucianlabs.dev/uxui-prompt/)（MIT），这里只用了编号、英文名、类别和标签。

每个元素一行，结论有六种：

| 结论 | 数量 | 意思 |
| --- | --- | --- |
| 有 | ${count("有")} | KumiUI 有组件能做同一件事（不是指有一模一样的动画） |
| 内置 | ${count("内置")} | 不是单独的组件，所有组件默认就有 |
| 展示级 | ${count("展示级")} | 有，但只在人手动选时才用；作曲器不会自动用，检查关卡仍会提示 |
| 不做 | ${count("不做")} | 故意不做，后面写了原因 |
| 范围外 | ${count("范围外")} | 编辑器、设计工具或具体业务的专用控件，不属于页面组件库 |
| 还没有 | ${count("还没有")} | 该有但还没做 |

对照方法：先按元素自己的标签和类别用规则判断，再人工改掉规则判断错的（脚本里的 \`OVERRIDES\`，${Object.keys(OVERRIDES).length} 个）。规则判断的那部分没有逐个点开元素看，个别可能不准。

`;
for (const c of cats) {
  const rs = rows.filter((r) => r.it[2] === c);
  const n = (k) => rs.filter((r) => r.v.k === k).length;
  md += `## ${c}（${rs.length}）\n\n有 ${n("有") + n("内置")} · 展示级 ${n("展示级")} · 不做 ${n("不做")} · 范围外 ${n("范围外")} · 还没有 ${n("还没有")}\n\n| 编号 | 元素 | 结论 | KumiUI 里是什么 / 原因 |\n| --- | --- | --- | --- |\n${rs.map(({ it, v }) => `| ${it[0]} | ${it[1]} | ${v.k} | ${v.v} |`).join("\n")}\n\n`;
}
writeFileSync("docs/480-元素对照.md", md);
console.log(Object.fromEntries(["有", "内置", "展示级", "不做", "范围外", "还没有"].map((k) => [k, count(k)])));
