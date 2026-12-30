/**
 * The words people use when they ask for UI ("bento grid", "bottom sheet", "磁性按钮", "撤销"), and what each one
 * is in KumiUI: a component, a style setting, something every component already does, something the page check
 * flags, or something we leave out on purpose (with the reason).
 *
 * The list merges two public vocabularies of design terms for prompting (about 85 visual and UX terms, and about
 * 140 interaction terms); the wording and the mapping here are ours. docs/术语对照.md is generated from this file.
 *
 * Used by: the Studio feature step (a request that names a term offers its component), the MCP tool explain_term,
 * and the design brief (terms we leave out are answered honestly instead of silently ignored).
 */
export type TermHow =
  | { kind: "use"; components: string[] }              // a catalog component does this
  | { kind: "style"; setting: string }                 // a material / surface / motion-level setting
  | { kind: "builtin" }                                // every component already behaves this way
  | { kind: "check"; rule: string }                    // the page check reports it on any page
  | { kind: "avoid"; rule?: string }                   // left out on purpose; `rule` when the check also flags it
  | { kind: "later" };                                 // not there yet
export interface Term { id: string; en: string; zh: string; area: Area; how: TermHow; note: string }
export type Area = "look" | "light" | "motion" | "pointer" | "scroll" | "type" | "layout" | "pattern" | "state" | "nav" | "form" | "layer" | "feedback" | "table";

const use = (...components: string[]): TermHow => ({ kind: "use", components });
const style = (setting: string): TermHow => ({ kind: "style", setting });
const builtin: TermHow = { kind: "builtin" }, later: TermHow = { kind: "later" };
const avoid = (rule?: string): TermHow => ({ kind: "avoid", rule });
const T: Term[] = [];
const t = (area: Area, en: string, zh: string, how: TermHow, note = "") => T.push({ id: en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""), en, zh, area, how, note });

// i18n-skip-start
// ── look ──
t("look", "Bento Grid", "便当网格", use("Row", "Panel"), "Rows on the 12-column grid with panels of different spans; the linter keeps each component above its minimum width.");
t("look", "Glassmorphism", "玻璃拟态", style("material: frosted"), "Only on floating layers (nav, menus, dialogs, sheets). Glass on content cards is flagged as glass-card.");
t("look", "Liquid Glass", "液态玻璃", style("material: glass"), "Tinted pane with a light rim, on floating layers only; it always frosts what is behind it so text keeps 4.5:1. Falls back to solid without backdrop-filter.");
t("look", "Clear Glass", "透明玻璃", style("material: clear"), "Showcase: the page shows through with little blur, for layers over photos or video; text gets a halo of the surface colour. Never recommended automatically.");
t("look", "Neumorphism", "新拟物化", avoid(), "Controls shaped only by soft shadows fall under 3:1 against the page, so their edges are not visible to everyone.");
t("look", "Claymorphism", "黏土拟态", avoid(), "Puffy 3D shapes say nothing about state and age quickly.");
t("look", "Neubrutalism", "新粗野主义", style("surface: outline"), "Thick lines and a hard offset shadow (the 结构感 preset).");
t("look", "Mesh Gradient", "网格渐变", avoid("gradient-hero"), "A gradient used as decoration is the most recognised AI-made look.");
t("look", "Aurora Gradient", "极光渐变", avoid("glow"), "Dark page with coloured glow: an AI default.");
t("look", "Film Grain", "胶片颗粒", style("surface: paper"), "A 3% grain on a warm paper tone; too faint to affect contrast.");
t("look", "Halftone", "半调", later, "An image treatment; components do not generate images.");
t("look", "Duotone", "双色调", later, "An image treatment. Two-tone palettes are in the palette library.");
// ── light and texture ──
t("light", "Glow", "发光效果", use("GlowCard"), "Showcase tier: a person can add it, the composer does not, and the page check still reports glow.");
t("light", "Border Glow", "边框发光", use("GlowCard"), "Showcase tier: a person can add it, the composer does not, and the page check still reports glow.");
t("light", "Inner Shadow", "内阴影", later, "Inputs use a border, which stays visible in forced-colours mode.");
t("light", "Layered Shadows", "多层阴影", style("surface: raised"), "");
t("light", "Ambient Shadow", "环境阴影", style("surface: soft"), "");
t("light", "Backdrop Blur", "背景模糊", style("material: frosted"), "Floating layers only.");
t("light", "Spotlight", "聚光灯效果", avoid(), "A light that follows the cursor decorates; it does not exist on touch screens or for keyboard users.");
t("light", "Gradient Border", "渐变边框", avoid(), "Decoration; selected and focused states use a solid accent border.");
t("light", "Specular Highlight", "高光", style("material: glass"), "The light rim on glass layers.");
t("light", "Chromatic Aberration", "色差", avoid(), "Colour fringing lowers text legibility.");
// ── motion ──
t("motion", "Stagger", "交错动画", builtin, "Blocks enter one after another: 40ms apart (standard), 70ms (expressive), off (quiet).");
t("motion", "Spring Animation", "弹簧动画", builtin, "Springs are critically damped: they settle without bouncing back and forth.");
t("motion", "Easing", "缓动", builtin, "Three curves: --ease (arriving), --ease-exit (leaving), --ease-move (travelling).");
t("motion", "Duration", "动画时间", builtin, "Three steps: 120 / 200 / 320ms at the standard level.");
t("motion", "Fade In", "淡入", builtin, "");
t("motion", "Fade Out", "淡出", builtin, "");
t("motion", "Slide In", "滑入", builtin, "At most 16px of travel (--dist-3).");
t("motion", "Scale Animation", "缩放动画", builtin, "Only between 0.96 and 1.05; test:tokens enforces it.");
t("motion", "Press Feedback", "按压反馈", builtin, "Buttons shrink to 0.97 while pressed, plus a state layer.");
t("motion", "Morph", "变形", later, "");
t("motion", "Shared Element Transition", "共享元素转场", use("ExpandGrid"), "A card grows into its detail in place.");
t("motion", "FLIP Animation", "FLIP 动画", use("SortableList", "Kanban"), "Items glide to their new place when the order changes.");
t("motion", "Overshoot", "过冲", avoid(), "Bouncy easing reads as a template; springs here do not overshoot.");
t("motion", "Hit Stop", "顿帧", avoid(), "A game technique; in a tool it only delays the response.");
t("motion", "Impact Frame", "冲击帧", avoid(), "Same as Hit Stop.");
// ── pointer ──
t("pointer", "Magnetic Button", "磁性按钮", use("MagneticButton"), "Showcase tier: a person can add it, the composer does not, and the page check still reports nothing for it. Leans 8px at most; still on touch, at the quiet level and under reduced motion.");
t("pointer", "3D Tilt", "3D 倾斜", use("TiltCard"), "Showcase tier: for landing pages, not offered to the composer by default.");
t("pointer", "Hover Reveal", "悬停显现", avoid(), "Content that only appears on hover is unreachable on touch; show it, or put it behind a button.");
t("pointer", "Hover Lift", "悬停浮起", style("motion: expressive"), "Cards rise 3px on hover at the expressive level.");
t("pointer", "Image Zoom", "图片放大", avoid("hover-zoom"), "Hover zoom of 1.1× or more is flagged; growing says nothing about state.");
t("pointer", "Cursor Trail", "光标轨迹", avoid(), "");
t("pointer", "Custom Cursor", "自定义光标", use("CursorArea"), "Showcase tier: a person can add it, the composer does not, and the page check still reports nothing for it. A ring follows the pointer; the system pointer stays.");
t("pointer", "Image Magnifier", "图像放大镜", later, "");
t("pointer", "Ripple", "涟漪效果", builtin, "Press is shown with a state layer (14% of the text colour) instead of a ripple.");
t("pointer", "Particle Trail", "粒子拖尾", avoid(), "");
t("pointer", "Cursor-following Gradient", "跟随光标的渐变", avoid(), "");
t("pointer", "Icon Shift", "图标位移", avoid(), "An arrow on every button is itself flagged in generated pages.");
t("pointer", "Hover Preview", "悬停预览", later, "");
// ── scroll ──
t("scroll", "Parallax Scroll", "视差滚动", use("ParallaxBand"), "Showcase tier: a person can add it, the composer does not, and the page check still reports nothing for it. Three layers, 24px at most, off under reduced motion.");
t("scroll", "Scroll Reveal", "滚动显现", use("RevealList"), "Showcase tier: a person can add it, the composer does not, and the page check still reports nothing for it. Blocks appear once; with motion off they are simply there.");
t("scroll", "Scroll Snap", "滚动吸附", use("CoverFlow", "Screens"), "");
t("scroll", "Scroll-driven Animation", "滚动驱动动画", use("StickyStory"), "");
t("scroll", "Sticky Scroll", "粘性滚动", use("StickyStory"), "One side stays while the other scrolls.");
t("scroll", "Scrollytelling", "滚动叙事", use("StickyStory"), "");
t("scroll", "Horizontal Scroll", "横向滚动", use("CoverFlow", "Ticker"), "A labelled scroll region reachable from the keyboard.");
t("scroll", "Scroll Progress", "滚动进度", later, "");
t("scroll", "Scrubbing", "滚动逐帧控制", later, "");
t("scroll", "Infinite Scroll", "无限滚动", use("Pagination", "LiveFeed"), "Pages by default, so the footer stays reachable and a position can be linked.");
t("scroll", "Smooth Scroll", "平滑滚动", builtin, "Off under reduced motion.");
t("scroll", "Hide on Scroll", "向下隐藏导航", later, "");
// ── type ──
t("type", "Kinetic Typography", "动态字体", avoid(), "Moving text cannot be read at the reader's own pace (WCAG 2.2.2).");
t("type", "Typewriter Effect", "打字机效果", use("AgentRun", "ChatThread"), "Only where text really arrives over time (a model answering).");
t("type", "Text Scramble", "文字乱码", avoid(), "");
t("type", "Gradient Text", "渐变文字", use("GradientHeadline"), "Showcase tier: a person can add it, the composer does not, and the page check still reports it as gradient-text. Both ends of the gradient are readable text colours.");
t("type", "Text Reveal", "文字显现", avoid(), "");
t("type", "Marquee", "文字跑马灯", use("Ticker"), "Pauses on hover and focus, and stops under reduced motion.");
t("type", "Number Counter", "数字递增动画", use("StatGroup", "GoalRing"), "The numbers come from data; a count-up on invented figures is flagged.");
t("type", "Variable Font Animation", "可变字体动画", avoid(), "");
t("type", "Text Stroke", "文字描边", avoid(), "");
t("type", "Glitch Effect", "故障效果", avoid(), "Flashing can trigger seizures (WCAG 2.3.1).");
// ── layout ──
t("layout", "Masonry Layout", "瀑布流布局", use("Masonry"), "Columns of uneven cards; one column on a phone, source order kept.");
t("layout", "Split Screen", "分屏", use("Hero", "Row"), "");
t("layout", "Asymmetric Layout", "非对称布局", use("FeatureList"), "Three identical icon cards in a row are flagged; FeatureList is asymmetric by design.");
t("layout", "Hero Section", "首屏区域", use("Hero"), "Eleven layouts (split, centred, product, photo, place, collage, editorial, word, film, statement, triptych). Left-aligned by default, no eyebrow pill.");
t("layout", "Sticky Nav", "粘性导航", use("Site"), "");
t("layout", "Responsive Grid", "响应式网格", builtin, "Rows reflow with container queries.");
t("layout", "Floating Action Button", "悬浮操作按钮", later, "");
t("layout", "Bottom Sheet", "底部面板", use("Sheet"), "");
t("layout", "Drawer", "抽屉", use("SlideOver"), "");
t("layout", "Lightbox", "灯箱", use("Gallery"), "");
t("layout", "Sidebar", "侧栏", use("AppSidebar", "Shell"), "Collapses to a 64px rail.");
t("layout", "Bottom Navigation", "底部导航", use("TabBar", "Dock"), "");
// ── patterns ──
t("pattern", "Shopping Cart", "购物车", use("Cart"), "Quantities, remove with Undo, promo code, free-shipping progress, totals.");
// the forge's components (src/components/forge1.tsx, forge2.tsx): what people call them when they ask
t("pattern", "Product Card", "商品卡", use("ProductCard"), "Its own photo, name, price and folded details; add to cart answers in place.");
t("pattern", "Filter Gallery", "筛选图集", use("FilterGallery"), "Category chips; what stays moves to its new place.");
t("feedback", "Cookie Banner", "Cookie 提示", use("CookieNotice"), "Accept and decline carry the same weight; the choice is said back and can be changed.");
t("pattern", "Coupon Code", "优惠码", use("CouponCode"), "Copy with a confirmation; selected for copying by hand when the browser refuses.");
t("pattern", "Per-seat Pricing", "按人数算价", use("SeatPrice"), "The total is worked out from the price given; nothing is made up.");
t("look", "Blur-up Image", "模糊渐清图片", use("BlurPhoto"), "Arrives soft, sharpens once loaded; the frame keeps its shape.");
t("pattern", "Product Hotspots", "商品标注点", use("ProductHotspots"), "Points on the person's own photo, each with a note and a line to it.");
t("form", "Size Picker", "尺寸选择", use("SizePicker"), "Each size with its own price, shown at once.");
t("pattern", "Event Ticket", "活动票券", use("EventTicket"), "The day, time, place, price and seats the person gave, drawn as a ticket.");
t("pattern", "Delivery Cut-off", "截单时间", use("DeliveryCutoff"), "Order-by and arrival day from the cut-off and shipping days the shop gave; nothing without a cut-off.");
t("pattern", "Product Zoom", "放大看细节", use("ProductZoom"), "Opened by a button, moved by pointer, finger or arrow keys; never a hover zoom.");
t("pattern", "Checkout", "结账", use("Checkout"), "Shows loading, then a receipt or a decline that says nothing was charged.");
t("pattern", "Command Palette", "命令面板", use("CommandMenu"), "");
t("pattern", "Drag and Drop", "拖放", use("Kanban", "SortableList", "Upload"), "Every drag also works from the keyboard.");
t("pattern", "Autocomplete", "自动补全", use("SearchBox"), "");
t("pattern", "Debounce", "防抖", builtin, "");
t("pattern", "Inline Edit", "内联编辑", use("EditableList"), "Click a value, Enter saves, Esc cancels, Undo in the toast.");
t("pattern", "Progressive Disclosure", "渐进式披露", use("Accordion", "Stepper"), "");
t("pattern", "Undo Pattern", "撤销模式", use("BulkList", "ConfirmAction"), "The action happens at once; a bar says what was done and offers Undo.");
t("pattern", "Optimistic UI", "乐观 UI", use("BulkList"), "");
t("pattern", "Long Press", "长按", use("ConfirmAction"), "Hold mode; the keyboard gets the same action through a dialog.");
t("pattern", "Hold to Confirm", "长按确认", use("ConfirmAction"), "");
t("pattern", "Swipe Actions", "滑动操作", use("Inbox", "SwipeDeck"), "With visible buttons as the other way in.");
t("pattern", "Rubber Band Effect", "橡皮筋效果", later, "");
t("pattern", "Coyote Time", "土狼时间", later, "");
t("pattern", "Perceived Latency", "感知延迟", builtin, "A block that is loading shows a skeleton of its own shape; after 8 seconds it says it is still loading.");
t("pattern", "Selectable Card", "可选卡片", use("ChoiceGroup", "PlanPicker"), "");
t("pattern", "Card Expand", "卡片展开", use("ExpandGrid"), "");
t("pattern", "Flip Card", "卡片翻转", avoid(), "Hides half the content behind a gesture nobody expects.");
t("pattern", "Reorder", "重新排序", use("SortableList"), "");
t("pattern", "Bulk Select", "批量选择", use("BulkList"), "");
t("pattern", "Copy Feedback", "复制反馈", use("CommandSnippet", "RecordHeader"), "");
t("pattern", "Split Button", "分裂按钮", use("Menu"), "");
// ── states ──
t("state", "Hover State", "悬停态", builtin, "A state layer, 8% of the control's own text colour.");
t("state", "Pressed State", "按压态", builtin, "");
t("state", "Focus Ring", "聚焦环", builtin, "2px accent outline on every control; test:states fails without it.");
t("state", "Selected State", "选中态", builtin, "");
t("state", "Disabled State", "禁用态", builtin, "");
t("state", "Loading State", "加载态", builtin, "");
t("state", "Success State", "成功态", use("Form", "ProgressBar"), "");
t("state", "Error State", "错误状态", use("Form", "ProgressBar"), "Says what went wrong and what to do next; the failed path gets feedback like the successful one.");
t("state", "Empty State", "空状态", use("AxEmptyState"), "Every component names what is empty and the next step.");
// ── navigation ──
t("nav", "Tabs", "标签页", use("Tabs", "TabBar"), "The indicator slides to the current tab.");
t("nav", "Accordion", "折叠面板", use("Accordion"), "");
t("nav", "Breadcrumb", "面包屑", use("Breadcrumb"), "");
t("nav", "Dropdown", "下拉菜单", use("Menu", "Select"), "");
t("nav", "Mega Menu", "大型菜单", later, "");
t("nav", "Stepper", "步骤条", use("Stepper"), "");
t("nav", "Pagination", "分页", use("Pagination"), "");
// ── forms ──
t("form", "Inline Validation", "实时校验", use("Form"), "On blur, under the field, in words.");
t("form", "Floating Label", "浮动标签", avoid(), "A label that starts inside the field is mistaken for a value; labels stay above the field.");
t("form", "Character Counter", "字数统计", use("MentionInput"), "Says how many characters are left, and stops the send past the limit.");
t("form", "Mention", "提及", use("MentionInput"), "Typing @ suggests people; arrow keys and Enter pick one.");
t("form", "Password Strength", "密码强度", use("PasswordField"), "The rules a password must meet, ticked off as they are met. No strength score: a score would be a guess.");
t("table", "Cohort Table", "留存表", use("CohortGrid"), "Retention by starting group; cells are shares between 0 and 1.");
t("pattern", "Product Tour", "新手引导", use("Tour"), "Started by the person, one step at a time, skippable; it never opens by itself or covers the page.");
t("feedback", "Unsaved Changes", "未保存更改", use("UnsavedBar"), "A bar that says how many changes are not saved, with Discard and Save.");
t("form", "Tag Input", "标签输入", use("TagInput"), "");
t("form", "OTP Input", "验证码输入", use("CodeInput"), "");
t("form", "Slider", "滑块", use("RangeSlider"), "");
t("form", "Stepper Input", "数量步进", use("Quantity"), "");
t("form", "Checkbox", "复选框", use("ChoiceGroup", "Form"), "");
t("form", "Radio Group", "单选组", use("ChoiceGroup", "Form"), "");
t("form", "Switch", "开关", use("Switch", "SettingsList"), "");
t("form", "Segmented Control", "分段控件", use("AxSegmented"), "");
t("form", "Date Picker", "日期选择", use("AxDateRange", "BookingSlots"), "");
t("form", "File Upload", "文件上传", use("Upload"), "");
t("form", "Rating", "评分", use("Rating"), "");
// ── layers ──
t("layer", "Modal", "居中弹窗", use("ConfirmAction"), "Focus goes in, stays in, and returns.");
t("layer", "Confirm Dialog", "确认弹窗", use("ConfirmAction"), "");
t("layer", "Popover", "锚点浮层", use("NotificationCenter", "Menu"), "");
t("layer", "Tooltip", "提示气泡", builtin, "");
t("layer", "Context Menu", "右键菜单", use("Menu"), "As a visible menu button: a right-click-only menu cannot be found on touch.");
t("layer", "Nested Dialog", "多级弹窗", avoid(), "A dialog on a dialog loses people; use steps inside one.");
// ── feedback ──
t("feedback", "Toast", "短提示", use("Toast"), "Stacks in the corner, pauses while pointed at, can offer Undo.");
t("feedback", "Snackbar", "带操作提示", use("BulkList", "Toast"), "");
t("feedback", "Alert", "警告提示", use("Alert"), "");
t("feedback", "Banner", "顶部通知", use("Alert", "Band"), "");
t("feedback", "Progress Bar", "进度条", use("ProgressBar"), "");
t("feedback", "Skeleton", "骨架屏", builtin, "");
t("feedback", "Spinner", "转圈加载", use("ProgressBar"), "Unknown-length bar; a bare spinner says nothing about what is happening.");
// ── tables ──
t("table", "Sort", "排序", use("DataTable"), "");
t("table", "Row Selection", "行选择", use("BulkList"), "");
t("table", "Bulk Action Bar", "批量操作条", use("BulkList"), "");
t("table", "Sticky Header", "固定表头", use("DataTable"), "sticky: true keeps the header row and the first column in view.");
t("table", "Sticky Column", "固定列", use("DataTable"), "sticky: true.");
t("table", "Column Resize", "调整列宽", later, "");
t("table", "Expandable Row", "行展开", use("DataTable"), "detail: the fields shown when a row is opened.");
t("table", "Inline Cell Edit", "单元格编辑", later, "");
t("table", "Virtual List", "虚拟列表", later, "DataTable pages its rows instead.");
// i18n-skip-end

// i18n-skip-start
/** other ways people say it (short forms, synonyms) */
const ALSO: Record<string, string[]> = {
  "product-card": ["商品卡片", "商品展示", "加入购物车", "add to cart", "product tile", "商品カード", "カートに入れる", "tarjeta de producto", "añadir al carrito"],
  "filter-gallery": ["分类图集", "作品集筛选", "按类别筛选", "filterable gallery", "portfolio filter", "絞り込みギャラリー", "galería filtrable"],
  "cookie-banner": ["cookie 同意", "cookie consent", "cookie notice", "クッキー同意", "aviso de cookies", "cookies"],
  "coupon-code": ["折扣码", "优惠券", "promo code", "discount code", "クーポンコード", "クーポン", "código de descuento", "cupón"],
  "per-seat-pricing": ["按人收费", "团体价", "price per person", "price per seat", "per seat", "人数で料金", "precio por persona"],
  "blur-up-image": ["blur-up", "图片加载效果", "lqip", "ぼかし読み込み"],
  "product-hotspots": ["标注点", "图上标注", "hotspots", "hotspot", "ホットスポット", "puntos de interés"],
  "size-picker": ["选尺寸", "选规格", "杯型", "大中小杯", "size selector", "choose a size", "サイズ選択", "サイズを選", "elegir talla", "elegir tamaño"],
  "delivery-cut-off": ["截单", "几点前下单", "当天发货", "order cutoff", "order by", "ships today", "締め切り時間", "当日発送", "hora límite", "envío hoy"],
  "product-zoom": ["放大镜", "放大查看", "看细节", "loupe", "magnifier", "zoom in on", "ルーペ", "拡大して見", "lupa", "ver de cerca"],
  "masonry-layout": ["masonry", "瀑布流"], mention: ["@提及", "@mention", "mentions", "メンション"], "character-counter": ["字数", "character count", "char count"], "password-strength": ["密码要求", "password rules", "new password", "新密码"],
  "cohort-table": ["留存", "retention", "cohort", "リテンション"], "product-tour": ["新手引导", "引导", "onboarding tour", "walkthrough", "coach marks", "オンボーディング"], "unsaved-changes": ["未保存", "unsaved", "dirty state"],
  "undo-pattern": ["undo", "撤销", "撤回"], "bento-grid": ["bento", "便当布局"], glassmorphism: ["毛玻璃", "磨砂玻璃", "frosted glass"], "bottom-sheet": ["底部弹层", "底部弹窗", "底部抽屉"],
  modal: ["弹窗", "对话框", "dialog"], "confirm-dialog": ["二次确认", "确认框"], "otp-input": ["验证码", "one-time code", "verification code"], rating: ["星级", "打分", "star rating"],
  "stepper-input": ["步进器", "数量选择", "quantity"], autocomplete: ["搜索补全", "搜索建议", "combobox", "typeahead"], "command-palette": ["command k", "cmd k", "⌘k"], drawer: ["侧滑面板", "侧边抽屉", "slide over"],
  snackbar: ["撤销提示"], "tag-input": ["chips input", "标签框"], "progress-bar": ["进度"], pagination: ["翻页"], "context-menu": ["右键"], "hold-to-confirm": ["按住确认"], "liquid-glass": ["苹果玻璃"],
  "drag-and-drop": ["拖拽", "拖动排序"], "segmented-control": ["分段选择"], "file-upload": ["上传"], accordion: ["手风琴", "faq"], "hero-section": ["hero", "首屏"], "bulk-select": ["批量操作", "多选删除"],
};
// i18n-skip-end
export const TERMS: readonly Term[] = T;
const norm = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** a Latin name must stand as a word ("morph" is not in "glassmorphism"); Chinese has no word breaks, so it is a substring */
const said = (x: string, name: string) => (/^[\x00-\x7f]+$/.test(name) ? new RegExp(`(^|[^a-z0-9])${esc(norm(name))}([^a-z0-9]|$)`).test(x) : x.includes(name.toLowerCase()));
/** the terms a request mentions (English or Chinese name; case, spaces and hyphens do not matter) */
export function findTerms(text: string): Term[] {
  const x = norm(text);
  return T.filter((term) => [term.en, term.zh, ...(ALSO[term.id] ?? [])].some((n) => said(x, n))).sort((a, b) => b.en.length - a.en.length);
}
export const termById = (id: string): Term | undefined => T.find((x) => x.id === norm(id).replace(/ /g, "-")) ?? findTerms(id)[0];
// "不要分页", "without pagination", "ページネーションなし": what a person rules out is not what they ask for
const NEG_BEFORE = /(?:不要|不用|不需要|无需|去掉|别加|别用|不带|不含|without|\bno (?!code)|don'?t (?:want|need|use|add|include)|\bexcept\b|\bminus\b)[^，,。.;；！!\n]*/gi;
const NEG_AFTER = /[^\s，,。.;；、]+(?:は|も)?(?:なし|不要|いらない|抜き)/g;
/** the request with the parts a person ruled out removed */
export const affirmed = (text: string): string => text.replace(NEG_BEFORE, " ").replace(NEG_AFTER, " ");
/** components a request asks for by name (what it rules out is left out) */
export const componentsFor = (text: string): string[] => [...new Set(findTerms(affirmed(text)).flatMap((x) => (x.how.kind === "use" ? x.how.components : [])))];
/** one plain sentence an agent can act on */
export function explain(term: Term): string {
  const h = term.how;
  const lead = h.kind === "use" ? `Use ${h.components.join(" or ")}.` : h.kind === "style" ? `A style setting (${h.setting}), not a component.` : h.kind === "builtin" ? "Every component already does this; nothing to add."
    : h.kind === "check" ? `The page check reports it (${h.rule}).` : h.kind === "avoid" ? `Left out on purpose${h.rule ? ` (the page check flags it as ${h.rule})` : ""}.` : "Not available yet.";
  return `${term.en} (${term.zh}): ${lead}${term.note ? " " + term.note : ""}`;
}

/**
 * What people say when a page looks wrong, and what that asks for in practice. A person without design words says
 * "太土" or "looks AI-made"; a model hearing that tends to add gradients and glass, the opposite of what was meant.
 * Each entry turns the complaint into changes someone can make and check, the settings in KumiUI that make them,
 * and the page-check findings that confirm them. The phrasing table follows a published guide for talking to AI
 * about taste (人话 → AI 话, 我是小小咪); the changes, settings and checks are ours.
 */
export interface Complaint { id: string; zh: string; en: string; said: RegExp; changes: string[]; settings: string[]; checks: string[] }
// i18n-skip-start
export const COMPLAINTS: readonly Complaint[] = [
  { id: "messy", zh: "太乱", en: "messy", said: /太乱|好乱|很乱|有点乱|乱糟糟|乱七八糟|杂乱|messy|cluttered|busy|ごちゃごちゃ|散らかって|desordenad|recargad/i,
    changes: ["Remove information that appears twice", "Show only what the current task needs; put secondary options behind Tabs, a Sheet or a Menu", "Fewer sections, each with one job"],
    settings: ["density: calm"], checks: ["repeat-text", "nested-cards", "icon-card-row"] },
  { id: "tacky", zh: "太土", en: "tacky", said: /太土|好土|很土|有点土|土土的|土气|俗气|廉价感|看起来(很|有点|太)?(廉价|便宜)|looks? cheap|cheap-looking|安っぽい|tacky|cheesy|dated|ダサい|野暮った|anticuad|hortera/i,
    changes: ["Remove gradients, heavy shadows, decorative icons and extra borders", "Keep one accent colour, used only for the main action"],
    settings: ["material: solid", "surface: flat"], checks: ["gradient-hero", "gradient-text", "glow", "nested-cards", "purple"] },
  // said of the whole page with no reason given: another look of the restrained kind, never more effects
  { id: "ugly", zh: "不好看", en: "not nice to look at", said: /(?<!字|字体|颜色|顏色|配色)(?:不好看|难看|難看|[好太很真]丑|丑死)|不喜欢|不喜歡|换(?:一)?[个種种](?:风格|样子|设计)|\bugly\b(?! font)|(?:don'?t|do not) like (?:it|this|the look)|(?:another|different) (?:style|look|design)|ブサイク|かっこ悪い|気に入らない|別の(?:デザイン|雰囲気)|\bfe[oa]s?\b|no me gusta|otro (?:estilo|dise[nñ]o)/i,
    changes: ["Another whole look, drawn for this trade, with the words left alone", "One accent colour, used only for the main action"],
    settings: ["style pack"], checks: ["gradient-hero", "nested-cards", "too-many-sizes"] },
  { id: "plain", zh: "太平淡", en: "too plain", said: /太平淡|太素|太普通|单调|單調|太简单|没(?:有)?(?:特色|个性|亮点)|too (?:plain|simple|basic)|\bboring\b|\bbland\b|地味|シンプルすぎ|つまらない|aburrid|(?:muy|demasiado) (?:simple|soso|sencill)/i,
    changes: ["One thing done with a hand of its own (print, geometry, big type), not effects spread over the page", "A bigger step between the name and everything else"],
    settings: ["style pack"], checks: ["default-font", "icon-card-row", "all-centered"] },
  // "高级一点" is the complaint a model misreads most: it hears gradients, glow and glass; people mean restraint
  { id: "classier", zh: "高级一点", en: "more refined", said: /高级一点|高级感|不够高级|更高级|有质感|精致一点|premium|more polished|more refined|classier|elegant|上品|高級感|洗練|más elegante|más fino/i,
    changes: ["Restraint, not effects: fewer colours and more white space; no gradients, glow or glass on content", "A bigger step between the name and everything else, quieter body text", "Everything on one grid with one set of spacings"],
    settings: ["density: spacious", "material: solid", "a type voice for the trade"], checks: ["gradient-hero", "glow", "glass-card", "many-text-colors", "too-many-sizes"] },
  { id: "cramped", zh: "太挤", en: "cramped", said: /太挤|好挤|挤在一起|透不过气|cramped|crowded|too tight|窮屈|詰まって|apretad|amontonad/i,
    changes: ["More space between sections", "More distance between a heading and the text under it", "Longer line height in body text"],
    settings: ["density: spacious"], checks: ["tight-leading", "edge-tight", "tap-comfort"] },
  { id: "ai-look", zh: "太像AI做的", en: "looks AI-made", said: /太像\s*ai|像\s*ai\s*做的|一眼\s*ai|ai\s*味|ai感|looks? (?:too |so |very )?(?:ai|a\.i\.)|ai[- ](?:made|generated|ish)|made by (?:an )?ai|generic|template-y|aiっぽい|ai感|ai臭|parece (hecho )?(por|con) (la )?ia/i,
    changes: ["Break rows of equal-width boxes; give space by importance", "Drop pill labels above headings, gradient text and emoji headings", "Pick one of three looks that are far apart instead of the default"],
    settings: ["Studio step 方向 (three directions)", "a type voice for the trade"], checks: ["icon-card-row", "pill-eyebrow", "gradient-text", "emoji-heading", "all-centered", "default-font"] },
  { id: "cheap-type", zh: "字体很廉价", en: "cheap-looking type", said: /字体(很|太|好)?(廉价|丑|土|low)|字(很|太)丑|cheap (font|type)|ugly font|fonts? look cheap|フォントが(安っぽい|ダサい)|tipograf[ií]a (barata|fea)/i,
    changes: ["At most two typefaces", "One set of sizes and weights used everywhere", "A display face with its own weight, case and spacing for the name"],
    settings: ["type pairing with a voice"], checks: ["too-many-sizes", "many-sizes", "default-font"] },
  { id: "clashing", zh: "颜色不协调", en: "colours clash", said: /(颜色|顏色|配色)(?:也|还|都|有点|真|好像)?(不协调|不协調|不搭|太花|太杂|好乱|很怪|怪怪的|太艳|太鲜艳|太豔|太亮|太暗|太深|太刺眼|刺眼|不好|不对|丑|难看)|换(?:个|一个|一种)?(?:颜色|配色)|配色(不对|奇怪|难看)|colou?rs? (clash|don'?t match)|colou?rs? (?:are|is|look)?\s?(?:too |so |very )?(?:bright|loud|dark|garish|ugly|wrong)|too (?:bright|loud|dark) colou?rs?|(?:another|different|change the) colou?rs?|too colou?rful|色が(?:派手|暗い|明るすぎ)|(?:otros|cambia los) colores|色がバラバラ|配色が(変|ダサい)|colores (no combinan|chillones)/i,
    changes: ["Keep one main colour and one accent", "Fewer saturated colours on screen at the same time", "Text colours from three levels only"],
    settings: ["palette (60/30/10)"], checks: ["many-text-colors", "purple", "color-contrast"] },
  { id: "wordy", zh: "字太多", en: "too much text", said: /字太多|废话|太啰嗦|文案太长|wordy|too much text|too long|文字が多い|説明が多い|demasiado texto/i,
    changes: ["Cut text that explains the obvious or repeats the heading", "Say what the visitor gets, in their words", "Cut until a third is gone, then check nothing the owner gave was lost"],
    settings: [], checks: ["repeat-text", "jargon-copy", "hype-copy"] },
  { id: "hard-to-read", zh: "看不清", en: "hard to read", said: /看不清|看不清楚|字太小|太淡|hard to read|can'?t read|too small|too faint|読みにくい|見えにくい|文字が小さい|dif[ií]cil de leer/i,
    changes: ["Body text at 16px on a public page", "Text contrast of at least 4.5:1", "Lines of at most about 40 Chinese or Japanese characters"],
    settings: [], checks: ["body-small", "tiny-text", "color-contrast", "long-lines-cjk", "long-lines"] },
  // a control that gives nothing back when pressed: the feel (surface.ts feelVars), not the colours
  { id: "dead-press", zh: "按了没感觉", en: "no feel when pressed", said: /按了?(下去)?没(有)?(感觉|反应|手感)|没(有)?手感|手感(不好|很差|太硬)|按钮.{0,4}(很?硬|死板)|feels? dead|no feedback|nothing happens when (i )?(click|press|tap)|押しても(反応|手応え)|押した感じがない|手応えがない|no se siente al pulsar|no responde al pulsar/i,
    changes: ["Give every control a press: a shade deeper, and on most pages a 1px sink that comes straight back", "Keep the change in colour when motion is turned off"],
    settings: ["feel: crisp (motion: standard)"], checks: ["dead-press"] },
];
// i18n-skip-end
/** the complaints a sentence contains ("还是有点土，而且太挤了" → tacky, cramped) */
export const findComplaints = (text: string): Complaint[] => COMPLAINTS.filter((c) => c.said.test(text));
