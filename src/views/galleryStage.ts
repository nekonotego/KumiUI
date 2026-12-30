/**
 * How each component is put on show (src/views/Gallery.tsx): the style pack whose material suits it, what the hand presses
 * while nobody is there, and real content where the default would be an empty frame.
 * What opens (a sheet, a dialog) opens inside its own stage. The hand never copies: that would write to the visitor's clipboard.
 */
import { UI_LANG, trIn } from "../i18n/ui";
const tr = trIn("gallery");

/** press: each press goes to the next match · slide: a range input moves · type: words appear one letter at a time */
export type Play = { press: string } | { slide: string } | { type: string; text: string };
/** small: a control by itself, set in the middle and drawn larger · top: something opens below it · page: drawn at this page width · pad: room around a page-wide block */
export interface Show { pack: string; play?: Play[]; page?: number; wide?: boolean; props?: Record<string, unknown>; small?: boolean; top?: boolean; pad?: boolean }

const RADIO = "input[type=radio], [role=radio]", TAB = "[role=tab]", TICK = "input[type=checkbox], [role=switch], [role=checkbox]";
const pic = (n: string) => `./demo/${n}.webp`;

export const SHOW: Record<string, Show> = {
  // a shop's website
  Hero: { pack: "luxe", page: 1080, wide: true, props: { title: tr("青叶咖啡"), lead: tr("三轩茶屋的自家烘焙咖啡店，每天现烤。"), layout: "place", images: [{ src: pic("cafe-pour"), alt: tr("手冲咖啡的吧台") }], actions: [{ label: tr("怎么来"), primary: true, href: "#visit" }, { label: tr("看菜单"), href: "#menu" }] } },
  ProductCard: { pack: "nature", play: [{ press: "button" }] },
  FilterGallery: { pack: "memphis", wide: true, play: [{ press: "button[aria-pressed]" }] },
  SizePicker: { pack: "clay", small: true, play: [{ press: RADIO }] },
  SeatPrice: { pack: "pop", small: true, play: [{ press: "button:last-of-type" }] },
  CouponCode: { pack: "riso" },
  BlurPhoto: { pack: "luxe" },
  ProductHotspots: { pack: "washi", play: [{ press: "button" }] },
  ProductZoom: { pack: "luxe" },
  EventTicket: { pack: "memphis" },
  DeliveryCutoff: { pack: "brutal" },
  FeatureTabs: { pack: "material", pad: true, page: 1000, wide: true, play: [{ press: TAB }] },
  CompareTable: { pack: "swiss", wide: true },
  PostList: { pack: "editorial" },
  StickyStory: { pack: "sketch", pad: true, page: 1100, wide: true },
  Section: { pack: "bento", pad: true, page: 1100, wide: true },
  Band: { pack: "deco", page: 1100, wide: true },
  FeatureList: { pack: "blueprint", pad: true, page: 1000, wide: true },
  CommandSnippet: { pack: "terminal" },
  EvidenceStrip: { pack: "brutal", wide: true },
  Quote: { pack: "editorial" },
  Footer: { pack: "bauhaus", pad: true, page: 1000, wide: true },
  Masonry: { pack: "sketch", wide: true },
  Gallery: { pack: "dream", props: { title: tr("照片"), images: [{ src: pic("flower-rose"), alt: tr("玫瑰") }, { src: pic("flower-white"), alt: tr("带着水珠的白花") }, { src: pic("flower-yellow"), alt: tr("黄色的花") }, { src: pic("flower-frangi"), alt: tr("一簇鸡蛋花") }, { src: pic("flower-vase"), alt: tr("白墙前的一瓶花") }] } },
  PriceMenu: { pack: "deco", props: { title: tr("菜单"), groups: [{ name: tr("咖啡"), items: [{ name: tr("手冲 今日豆子"), price: "¥650" }, { name: tr("拿铁"), price: "¥580" }, { name: tr("冰美式"), price: "¥520" }] }, { name: tr("甜点"), items: [{ name: tr("肉桂卷"), price: "¥420" }, { name: tr("莓果挞"), price: "¥680" }] }] } },
  PictureList: { pack: "dream", wide: true, props: { title: tr("本周的花"), items: [{ name: tr("玫瑰"), price: "¥4,200", image: { src: pic("flower-rose"), alt: tr("玫瑰") } }, { name: tr("当季花束"), price: "¥3,600", image: { src: pic("flower-vase"), alt: tr("白墙前的一瓶花") } }, { name: tr("桌花"), price: "¥2,800", image: { src: pic("flower-white"), alt: tr("带着水珠的白花") } }] } },
  OpeningHours: { pack: "skeuo", props: { title: tr("营业时间"), days: [tr("周一"), tr("周二"), tr("周三"), tr("周四"), tr("周五"), tr("周六"), tr("周日")].map((day, i) => (i === 1 ? { day, closed: true } : { day, open: "08:00", close: i > 3 ? "21:00" : "20:00" })) } },
  StoreLocation: { pack: "blueprint", props: { title: tr("怎么来"), hours: tr("周三至周一 8:00–20:00"), address: tr("东京都世田谷区三轩茶屋 2-14-3"), phone: "03-1234-5678", transit: [tr("三轩茶屋站走 4 分钟")] } },
  // controls
  Button: { pack: "y2k", small: true, play: [{ press: "button" }] },
  Input: { pack: "neu", play: [{ type: "input", text: tr("青叶咖啡") }] },
  Select: { pack: "aero" },
  Switch: { pack: "clay", small: true, play: [{ press: `${TICK}, button` }] },
  ChoiceGroup: { pack: "clay", play: [{ press: `${RADIO}, ${TICK}` }] },
  RangeSlider: { pack: "skeuo", play: [{ slide: "input[type=range]" }] },
  Quantity: { pack: "neu", small: true, play: [{ press: "button:last-of-type" }] },
  SearchBox: { pack: "glass" },
  CodeInput: { pack: "aurora", small: true, play: [{ type: "input", text: "482913" }] },
  TagInput: { pack: "memphis" },
  Pagination: { pack: "swiss", play: [{ press: "nav button, li button" }] },
  Form: { pack: "neu" },
  BookingSlots: { pack: "clay", play: [{ press: "button[aria-pressed], [role=radio], input[type=radio]" }] },
  BulkList: { pack: "material", play: [{ press: "li input[type=checkbox], tbody input[type=checkbox]" }] },
  ConfirmAction: { pack: "brutal", small: true, play: [{ press: ".k-btn" }, { press: "[role=dialog] button, [role=alertdialog] button" }] },
  Sheet: { pack: "glass", small: true, play: [{ press: ".k-btn" }, { press: "[role=dialog] button" }] },
  SlideOver: { pack: "material", small: true, play: [{ press: ".k-btn" }, { press: "[role=dialog] button" }] },
  Menu: { pack: "aero", small: true, top: true, play: [{ press: "button[aria-haspopup]" }] },
  SettingsList: { pack: "glass", play: [{ press: TICK }] },
  NotificationCenter: { pack: "glass", top: true, play: [{ press: ".k-nc-bell" }] },
  FilterBar: { pack: "bento", wide: true, play: [{ press: "button[aria-pressed], [role=radio]" }] },
  MentionInput: { pack: "bento" },
  PasswordField: { pack: "luxe" },
  // things that move
  PlanPicker: { pack: "aurora", wide: true, play: [{ press: `${RADIO}, button[aria-pressed]` }] },
  CoverFlow: { pack: "luxe", play: [{ press: "button" }] },
  SwipeDeck: { pack: "memphis", play: [{ press: "button:last-of-type" }] },
  TabBar: { pack: "glass", small: true, play: [{ press: `${TAB}, button` }] },
  Accordion: { pack: "riso", play: [{ press: "button[aria-expanded]" }] },
  Stepper: { pack: "bauhaus", play: [{ press: "button" }] },
  ExpandGrid: { pack: "pop", wide: true },
  SortableList: { pack: "sketch" },
  CompareSlider: { pack: "swiss", wide: true, play: [{ slide: "input[type=range]" }] },
  Dock: { pack: "aero", wide: true },
  Ticker: { pack: "terminal" },
  GoalRing: { pack: "bauhaus" },
  LiveFeed: { pack: "aurora" },
  Inbox: { pack: "material", wide: true, play: [{ press: "[role=option], li button" }] },
  Upload: { pack: "clay" },
  TiltCard: { pack: "deco" },
  CommandMenu: { pack: "glass" },
  GradientHeadline: { pack: "aurora", wide: true },
  GlowCard: { pack: "aurora" },
  MagneticButton: { pack: "y2k", small: true },
  CursorArea: { pack: "luxe" },
  RevealList: { pack: "editorial" },
  ParallaxBand: { pack: "dream", wide: true },
  // answers
  Toast: { pack: "aurora", small: true, play: [{ press: "button" }] },
  Alert: { pack: "brutal" },
  Badge: { pack: "memphis", small: true },
  Rating: { pack: "skeuo", play: [{ press: RADIO }] },
  ProgressBar: { pack: "y2k" },
  CookieNotice: { pack: "clay" },
  // facts and lists
  Timeline: { pack: "blueprint" },
  KeyValue: { pack: "washi", props: { title: tr("房间"), items: [{ label: tr("入住"), value: "15:00" }, { label: tr("退房"), value: "10:00" }, { label: tr("早餐"), value: tr("含，7:30 起") }, { label: "Wi-Fi", value: tr("有") }] } },
  RecordHeader: { pack: "material" },
  FileList: { pack: "aero" },
  PeopleList: { pack: "nature" },
  EditableList: { pack: "neu" },
  UnsavedBar: { pack: "skeuo" },
  WeekCalendar: { pack: "bento", wide: true },
  StatGroup: { pack: "bento", wide: true },
  DataTable: { pack: "material", wide: true, play: [{ press: "th button" }] },
  LineChart: { pack: "aurora", wide: true },
  BarList: { pack: "bauhaus" },
  MonthGrid: { pack: "nature", wide: true },
  Heatmap: { pack: "terminal", wide: true },
  ProgressList: { pack: "clay" },
  CohortGrid: { pack: "blueprint" },
  Kanban: { pack: "memphis", wide: true },
  Cart: { pack: "nature" },
  Checkout: { pack: "neu", wide: true },
  Tour: { pack: "dream", wide: true },
  Checklist: { pack: "sketch", play: [{ press: TICK }] },
  ChatThread: { pack: "glass" },
  PromptBox: { pack: "aurora", play: [{ type: "textarea", text: tr("一家咖啡店的官网") }] },
  AgentRun: { pack: "terminal" },
  Panel: { pack: "neu" },
  Breadcrumb: { pack: "swiss", small: true },
  AppSidebar: { pack: "material" },
  Tabs: { pack: "skeuo", small: true, play: [{ press: TAB }] },
  AxEmptyState: { pack: "dream" },
  AxSegmented: { pack: "aero", small: true, play: [{ press: RADIO }] },
  AxMetadata: { pack: "washi" },
  AxDateRange: { pack: "barely" },
};
export const showOf = (type: string): Show => SHOW[type] ?? { pack: "bento" };

/** "all" opens with the ones worth stopping for; the rest follow by group */
export const FIRST = ["PlanPicker", "CodeInput", "Hero", "SizePicker", "CoverFlow", "RangeSlider", "FilterGallery", "GoalRing", "TabBar", "LineChart", "Toast", "SwipeDeck", "ProductHotspots", "Accordion", "Dock", "Button", "Ticker", "Rating", "Kanban", "ChoiceGroup", "PriceMenu", "FeatureTabs", "Upload", "CouponCode"];

/** faces drawn for one huge word: at a card title's size characters set in them close up into blots */
export const BLOT = new Set(UI_LANG === "zh" || UI_LANG === "ja" ? ["pop", "riso"] : []);
