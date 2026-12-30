/**
 * Component definitions (pure data, no React) — what the AI is allowed to use.
 *
 * Two sources:
 *  1. our own layout + data components (below)
 *  2. a deliberately small subset of @json-render/shadcn (form controls, Alert, Badge, Tabs, Button)
 *
 * Every definition carries `meta`: when to use it, when not to, how wide it may be.
 * `meta` is folded into `description`, which json-render puts into the system prompt,
 * and the linter reads `meta.span` to reject cramped layouts.
 */
import { z } from "zod";
import { shadcnComponentDefinitions as sc } from "@json-render/shadcn/catalog";
import { ICON_NAMES } from "./iconNames";

export interface Meta {
  group: "layout" | "metric" | "chart" | "table" | "workflow" | "detail" | "control" | "feedback" | "motion" | "site" | "astryx" | (string & {});
  useWhen: string;
  avoidWhen: string;
  span?: { min: number; ideal: number };
  /** reads a dataset from state /data/<source> */
  needsData?: boolean;
  /**
   * "showcase": renders, validates and shows in the gallery, but is left out of the catalog the page-writing model
   * sees and of list_components (unless asked). For components that look impressive and rarely carry information:
   * offered to a model, they get picked for the wrong reasons. A person can still add them in the editor.
   */
  tier?: "core" | "showcase";
}

const format = z.enum(["currency", "number", "integer", "percent", "date", "text", "status"]);
const agg = z.enum(["sum", "avg", "count", "first", "last", "min", "max", "sumPositive", "sumNegative", "change", "maxDrawdown", "median", "share"]);
const where = z.object({ field: z.string(), op: z.enum(["eq", "neq", "gt", "lt", "in"]), value: z.union([z.string(), z.number(), z.array(z.union([z.string(), z.number()]))]) });
const icon = z.enum(ICON_NAMES).describe("semantic icon name; always shown next to a text label");
const source = z.string().describe("dataset name; rows are read from state /data/<source>");

export type Def = { props: z.ZodType; description: string; slots?: string[]; meta: Meta; example?: unknown; pack?: string };

const own = {
  // ───────── layout ─────────
  Shell: {
    props: z.object({ product: z.string(), nav: z.array(z.object({ label: z.string(), value: z.string(), icon: icon.nullish() })).min(1) }),
    slots: ["default"],
    description: "App frame: product name + left navigation. Children are Page elements; each Page sets `visible: {$state:'/ui/page', eq:<nav value>}`.",
    meta: { group: "layout", useWhen: "2+ pages / scenarios in one product", avoidWhen: "a single page — use Page as root" },
  },
  Page: {
    props: z.object({
      title: z.string().describe("short noun phrase, <= 16 chars, e.g. '收支' not '智能财务管理中心'"), // i18n-skip (schema text for the model)
      subtitle: z.string().nullish().describe("optional factual context (date range, account). no slogans"),
      actions: z.array(z.object({ label: z.string(), primary: z.boolean().nullish(), icon: icon.nullish() })).nullish().describe("at most one primary action"),
    }),
    slots: ["default"],
    description: "One screen. Header (title, subtitle, actions) then vertically stacked Row children.",
    meta: { group: "layout", useWhen: "always, one per screen", avoidWhen: "never nest Pages" },
  },
  Row: {
    props: z.object({ spans: z.array(z.number().int().min(1).max(12)).min(1).max(4).describe("12-column widths, one per child, must sum to 12") }),
    slots: ["default"],
    description: "Horizontal row on a 12-column grid. Width expresses importance: the main view gets 7-8 columns, supporting views 4-5. Equal splits (4/4/4) only for genuinely equal items.",
    meta: { group: "layout", useWhen: "placing blocks side by side or full width", avoidWhen: "more than 4 children; nesting Rows" },
  },
  Panel: {
    props: z.object({ title: z.string(), note: z.string().nullish() }),
    slots: ["default"],
    description: "Plain bordered container for form controls (Input, Select, Switch, Button). Data components already draw their own frame — never put them inside a Panel.",
    meta: { group: "layout", useWhen: "grouping a few form controls / settings", avoidWhen: "wrapping charts, tables, other panels" },
  },

  // ───────── data ─────────
  FilterBar: {
    props: z.object({
      periods: z.array(z.enum(["7d", "30d", "90d", "ytd", "all"])).nullish(),
      search: z.boolean().nullish(),
      placeholder: z.string().nullish(),
    }),
    description: "Period switch + search. Writes /ui/period and /ui/query; every data component on the page filters by them automatically.",
    meta: { group: "control", useWhen: "time-based data or long lists", avoidWhen: "pages without data", span: { min: 12, ideal: 12 } },
  },
  StatGroup: {
    props: z.object({
      source,
      currency: z.string().nullish(),
      items: z
        .array(
          z.object({
            label: z.string(),
            field: z.string().nullish(),
            agg,
            format,
            where: where.nullish(),
            tone: z.enum(["auto", "plain"]).nullish().describe("auto = green/red by sign; only for P&L-like numbers"),
            metric: z.string().nullish().describe("id from the metric library (src/engine/metrics.ts); shows its definition and is checked by MET01"),
          }),
        )
        .min(1)
        .max(4),
    }),
    description: "Row of 2-4 headline numbers computed from data, separated by hairlines (not separate cards). No invented trends: every number is an aggregation of real rows.",
    meta: { group: "metric", useWhen: "the 2-4 numbers a user checks first", avoidWhen: "more than 4 numbers (use a table); decorative KPIs", span: { min: 6, ideal: 12 }, needsData: true },
  },
  LineChart: {
    props: z.object({
      title: z.string(),
      source,
      x: z.string().describe("date field"),
      y: z.array(z.string()).min(1).max(3),
      labels: z.array(z.string()).nullish(),
      bucket: z.enum(["day", "week", "month", "none"]).nullish(),
      agg: z.enum(["sum", "last", "avg"]).nullish(),
      cumulative: z.boolean().nullish(),
      format: format.nullish(),
      currency: z.string().nullish(),
    }),
    description: "Trend over time, 1-3 series, direct end labels instead of a legend. First series in accent, the rest neutral.",
    meta: { group: "chart", useWhen: "change over time", avoidWhen: "fewer than ~6 time points; categories without order", span: { min: 6, ideal: 8 }, needsData: true },
  },
  BarList: {
    props: z.object({
      title: z.string(),
      source,
      category: z.string(),
      value: z.string().nullish(),
      agg: z.enum(["sum", "count", "avg"]),
      where: where.nullish(),
      absolute: z.boolean().nullish().describe("show magnitudes (e.g. expenses stored as negatives)"),
      format: format.nullish(),
      currency: z.string().nullish(),
      limit: z.number().int().nullish(),
    }),
    description: "Ranked horizontal bars with value and share. One color. Better than a pie chart for 'where does it go'.",
    meta: { group: "chart", useWhen: "ranking / composition across categories", avoidWhen: "time series", span: { min: 4, ideal: 4 }, needsData: true },
  },
  MonthGrid: {
    props: z.object({
      title: z.string(),
      source,
      date: z.string(),
      value: z.string(),
      agg: z.enum(["sum", "last", "avg"]),
      format: format.nullish(),
      currency: z.string().nullish(),
    }),
    description: "Year × month table with diverging tint (gain/loss). Dense, scannable seasonality view.",
    meta: { group: "chart", useWhen: "monthly results over 6+ months (returns, net cash flow)", avoidWhen: "less than 3 months of data", span: { min: 8, ideal: 12 }, needsData: true },
  },
  Heatmap: {
    props: z.object({
      title: z.string(),
      source,
      time: z.string(),
      value: z.string().nullish(),
      agg: z.enum(["count", "sum"]),
      hours: z.tuple([z.number().int(), z.number().int()]).nullish(),
      format: format.nullish(),
    }),
    description: "Weekday × hour grid, one hue, depth = amount. Answers 'when do things happen' (orders, tickets, logins).",
    meta: { group: "chart", useWhen: "timestamps with hour precision, 100+ rows", avoidWhen: "dates without time, or few rows", span: { min: 6, ideal: 8 }, needsData: true },
  },
  ProgressList: {
    props: z.object({
      title: z.string(),
      source,
      label: z.string(),
      value: z.string(),
      target: z.string(),
      status: z.string().nullish(),
      limit: z.number().int().nullish(),
      format: format.nullish(),
    }),
    description: "Each row's value against its own target (stock vs reorder point, spend vs budget), worst first. Target is the center line.",
    meta: { group: "chart", useWhen: "each item has its own target or threshold", avoidWhen: "no target field — use BarList", span: { min: 4, ideal: 4 }, needsData: true },
  },
  DataTable: {
    props: z.object({
      title: z.string(),
      source,
      columns: z.array(z.object({ field: z.string(), label: z.string(), format: format.nullish() })).min(1).max(8),
      sort: z.object({ field: z.string(), desc: z.boolean() }).nullish(),
      pageSize: z.number().int().nullish(),
      currency: z.string().nullish(),
      sticky: z.boolean().nullish().describe("keep the header row and the first column in view while scrolling a long or wide table"),
      detail: z.array(z.string()).max(12).nullish().describe("fields shown when a row is opened; use for columns that do not fit"),
    }),
    description: "Sortable, paginated record table. Numbers right-aligned in tabular figures. Max 8 columns — pick the ones that decide something.",
    meta: { group: "table", useWhen: "the user needs the actual records", avoidWhen: "only showing totals", span: { min: 6, ideal: 12 }, needsData: true },
  },
  Kanban: {
    props: z.object({
      title: z.string(),
      source,
      stage: z.string(),
      stages: z.array(z.string()).nullish(),
      cardTitle: z.string(),
      cardMeta: z.array(z.string()).max(2).nullish(),
      value: z.string().nullish(),
      format: format.nullish(),
      currency: z.string().nullish(),
    }),
    description: "Columns per stage with count and total; compact cards (title + up to 2 meta fields).",
    meta: { group: "workflow", useWhen: "items moving through stages (deals, tasks)", avoidWhen: "no stage/status field", span: { min: 8, ideal: 12 }, needsData: true },
  },
  Timeline: {
    props: z.object({
      title: z.string(),
      source,
      date: z.string(),
      label: z.string(),
      detail: z.string().nullish(),
      actor: z.string().nullish(),
      limit: z.number().int().nullish(),
    }),
    description: "Newest-first activity log grouped by day.",
    meta: { group: "detail", useWhen: "recent events / activity / trades", avoidWhen: "data without dates", span: { min: 4, ideal: 4 }, needsData: true },
  },
  KeyValue: {
    props: z.object({ title: z.string(), items: z.array(z.object({ label: z.string(), value: z.string() })).min(1).max(10) }),
    description: "Label/value list for static facts (settings, parameters, account info).",
    meta: { group: "detail", useWhen: "a handful of fixed facts", avoidWhen: "numbers that should be computed from data", span: { min: 3, ideal: 4 } },
  },

  Form: {
    props: z.object({
      title: z.string(), description: z.string().nullish(),
      fields: z.array(z.object({ label: z.string(), name: z.string().nullish(), kind: z.enum(["text", "email", "number", "textarea", "select", "radio", "checkbox", "date", "tel", "password"]).nullish(), required: z.boolean().nullish(), hint: z.string().nullish(), options: z.array(z.string()).max(12).nullish(), min: z.number().nullish(), max: z.number().nullish(), placeholder: z.string().nullish(), after: z.string().nullish().describe("for a date: the name of the date field it must be later than, e.g. check-out after check-in") })).min(1).max(12),
      submit: z.string().nullish(), success: z.string().nullish(),
      action: z.string().regex(/^[\w-]+\/[\w-]+$/).nullish().describe("<sourceId>/<formId> declared writable in kumi.sources.json; omit for a demo form"),
    }),
    description: "Inline form that says what is wrong as soon as a field is left, and on submit: an error summary that takes focus and links to each field, the message next to the field, a success state, and a retry that keeps what was typed. It picks the control itself: under five options are laid out, a day of birth is three lists, and only the fewer of required/optional is marked. Put a requirement (length, format, limit) in hint, never in placeholder.",
    meta: { group: "control", useWhen: "sign-up, contact, booking, settings that need several fields at once", avoidWhen: "one or two fields (use Input/Switch in a Panel); create/edit without leaving a list (use SlideOver)", span: { min: 4, ideal: 6 } },
  },
  Breadcrumb: {
    props: z.object({ items: z.array(z.string()).min(2).max(5) }),
    description: "Where this page sits (top level → … → this page). The last item is the current page.",
    meta: { group: "layout", useWhen: "detail pages two or more levels deep", avoidWhen: "top-level pages; marketing pages", span: { min: 6, ideal: 12 } },
  },
  CompareTable: {
    props: z.object({
      title: z.string(),
      options: z.array(z.object({ name: z.string(), note: z.string().nullish() })).min(2).max(4),
      rows: z.array(z.object({ feature: z.string(), values: z.array(z.union([z.string(), z.boolean(), z.null()])) })).min(2).max(16),
      highlight: z.number().int().nullish().describe("index of the option to mark as recommended"),
    }),
    description: "Options × features as a real table (row and column headers), scrolls sideways inside its own region on a phone.",
    meta: { group: "site", useWhen: "comparing plans or products on several features", avoidWhen: "one option; prices only (use PlanPicker)", span: { min: 8, ideal: 12 } },
  },

  BookingSlots: {
    props: z.object({
      title: z.string(),
      days: z.array(z.object({ label: z.string(), date: z.string().nullish(), slots: z.array(z.string()).max(24), taken: z.array(z.string()).nullish() })).min(1).max(14),
      duration: z.number().int().nullish().describe("minutes per appointment"),
      note: z.string().nullish().describe("shown after booking (what to bring, how to cancel)"),
      confirm: z.string().nullish(),
      contact: z.boolean().nullish().describe("ask for name and phone before confirming (validated, errors next to the field)"),
    }),
    description: "Customer-facing booking: pick a day (full days disabled), then a free time (taken times visible but not pickable), confirm, change time. Native radio groups.",
    meta: { group: "control", useWhen: "customers booking a time (clinic, salon, table, consultation)", avoidWhen: "staff schedules (use WeekCalendar); picking a date range (use AxDateRange)", span: { min: 6, ideal: 8 } },
  },
  RecordHeader: {
    props: z.object({
      title: z.string(), id: z.string().nullish(),
      status: z.object({ label: z.string(), tone: z.enum(["neutral", "pos", "warn", "neg", "info"]).nullish() }).nullish(),
      meta: z.array(z.object({ label: z.string(), value: z.string() })).max(6).nullish(),
    }),
    description: "Top of a detail page (order, customer, ticket): title, status, a copyable ID and up to six key fields.",
    meta: { group: "detail", useWhen: "a page about one record", avoidWhen: "list pages; page titles (Page has its own)", span: { min: 12, ideal: 12 } },
  },
  FileList: {
    props: z.object({ title: z.string(), files: z.array(z.object({ name: z.string(), size: z.number().nullish(), updated: z.string().nullish(), owner: z.string().nullish() })).max(200) }),
    description: "Files with type, readable size, last update and owner; sort by newest or name.",
    meta: { group: "detail", useWhen: "attachments, shared documents, exports", avoidWhen: "uploading (use Upload)", span: { min: 4, ideal: 6 } },
  },
  PostList: {
    props: z.object({ title: z.string(), posts: z.array(z.object({ title: z.string(), note: z.string().nullish(), date: z.string().nullish() })).max(60) }),
    description: "A blog index: post titles, each with the line written under it and a date only when given. No pictures, no reading times.",
    meta: { group: "site", useWhen: "a list of articles, notes or news", avoidWhen: "things to pick from (use ChoiceGroup); a gallery of work (use Gallery)", span: { min: 6, ideal: 8 } },
  },
  PeopleList: {
    props: z.object({ title: z.string(), people: z.array(z.object({ name: z.string(), role: z.string().nullish(), note: z.string().nullish(), available: z.boolean().nullish() })).max(40), look: z.enum(["rows", "columns", "names"]).nullish().describe("rows: initial, name and role in a list; columns: side by side; names: names set large with their role, no initials") }), // i18n-skip
    description: "People with initials, role, a short note and whether they are available today.",
    meta: { group: "detail", useWhen: "doctors, staff, team members, contacts", avoidWhen: "user accounts with permissions (use DataTable)", span: { min: 4, ideal: 4 } },
  },

  // ───────── controls people ask for by name (docs/组件覆盖对照.md) ─────────
  BulkList: {
    props: z.object({ title: z.string(), items: z.array(z.object({ id: z.string().nullish(), label: z.string(), detail: z.string().nullish(), meta: z.string().nullish() })).max(200), noun: z.string().nullish().describe("what one row is, e.g. 'files'") }),
    description: "A list you tick rows in, then archive or delete them together; a bar at the bottom says what was done and offers Undo.",
    meta: { group: "control", useWhen: "acting on several items at once (files, messages, tasks)", avoidWhen: "tabular data with many columns (use DataTable); one-at-a-time lists", span: { min: 4, ideal: 6 } },
  },
  ConfirmAction: {
    props: z.object({ label: z.string(), title: z.string(), message: z.string().nullish(), mode: z.enum(["dialog", "hold", "type"]).nullish().describe("dialog: ask in a dialog. hold: press and hold one second. type: type `word` to enable the button"), word: z.string().nullish(), confirm: z.string().nullish(), done: z.string().nullish() }),
    description: "A risky action that asks first: a confirm dialog, press-and-hold, or typing a word. Says what will happen and can be undone right after. Emits 'confirm' and 'undo'.",
    meta: { group: "control", useWhen: "delete, cancel a plan, reset, anything hard to take back", avoidWhen: "ordinary save or submit (ask only when the action is risky)", span: { min: 2, ideal: 3 } },
  },
  Sheet: {
    props: z.object({ trigger: z.string(), title: z.string(), description: z.string().nullish(), items: z.array(z.object({ label: z.string(), detail: z.string().nullish(), icon: icon.nullish() })).max(40) }),
    description: "Button that opens a bottom sheet of choices; drag or use the handle to expand, Esc or a downward drag closes.",
    meta: { group: "control", useWhen: "picking an option or an action on a phone", avoidWhen: "desktop tools (use Menu or SlideOver); long forms", span: { min: 2, ideal: 3 } },
  },
  Menu: {
    props: z.object({ label: z.string(), icon: icon.nullish(), items: z.array(z.object({ label: z.string(), icon: icon.nullish(), shortcut: z.string().nullish(), danger: z.boolean().nullish(), disabled: z.boolean().nullish() })).min(1).max(30), statePath: z.string().nullish() }),
    description: "Button that opens a menu of actions; arrow keys, Home/End, type-ahead, Esc. Emits 'select'; with statePath the chosen label is written there.",
    meta: { group: "control", useWhen: "3-12 secondary actions on one thing", avoidWhen: "the main action (use a Button); choosing a value (use Select)", span: { min: 2, ideal: 2 } },
  },
  ChoiceGroup: {
    props: z.object({ title: z.string(), mode: z.enum(["single", "multiple"]).nullish(), layout: z.enum(["list", "cards", "chips"]).nullish(), options: z.array(z.object({ label: z.string(), detail: z.string().nullish(), value: z.string().nullish() })).min(2).max(40), max: z.number().int().nullish().describe("multiple only: how many may be picked"), selected: z.array(z.string()).nullish() }),
    description: "Pick one or several: rows, cards with a line of detail, or chips. With a limit it says how many are left.",
    meta: { group: "control", useWhen: "2-12 options that should all be visible", avoidWhen: "more than 12 options (use Select or SearchBox); on/off (use Switch); pricing plans (use PlanPicker)", span: { min: 3, ideal: 4 } },
  },
  RangeSlider: {
    props: z.object({ label: z.string(), min: z.number().nullish(), max: z.number().nullish(), step: z.number().nullish(), value: z.number().nullish(), range: z.array(z.number()).length(2).nullish().describe("two thumbs: [from, to]"), unit: z.string().nullish(), bins: z.array(z.number()).max(60).nullish().describe("optional counts drawn as a histogram behind the track") }),
    description: "Slider for one value or a range; shows the value as text, optionally over a histogram of the data.",
    meta: { group: "control", useWhen: "a number where the rough position matters (price range, volume)", avoidWhen: "exact numbers (use Quantity or Input)", span: { min: 3, ideal: 4 } },
  },
  Quantity: {
    props: z.object({ label: z.string(), value: z.number().nullish(), min: z.number().nullish(), max: z.number().nullish(), step: z.number().nullish(), unit: z.string().nullish() }),
    description: "Minus / number / plus, with limits; arrow keys and typing both work.",
    meta: { group: "control", useWhen: "small counts (items in a cart, seats, guests)", avoidWhen: "large or free numbers (use Input)", span: { min: 2, ideal: 2 } },
  },
  SearchBox: {
    props: z.object({ label: z.string(), placeholder: z.string().nullish(), options: z.array(z.object({ label: z.string(), detail: z.string().nullish(), group: z.string().nullish() })).max(500), recent: z.array(z.string()).max(5).nullish() }),
    description: "Search field with suggestions as you type; the match is marked, and an empty result says what to try.",
    meta: { group: "control", useWhen: "finding one of many known items (customers, products, cities)", avoidWhen: "fewer than 12 options (use Select or ChoiceGroup); app-wide commands (use CommandMenu)", span: { min: 3, ideal: 4 } },
  },
  Pagination: {
    props: z.object({ total: z.number().int(), pageSize: z.number().int().nullish(), page: z.number().int().nullish(), sizes: z.array(z.number().int()).max(5).nullish(), noun: z.string().nullish() }),
    description: "Pages with previous/next, which rows are shown out of how many, optional page size and jump to page.",
    meta: { group: "control", useWhen: "a long list or card grid split into pages", avoidWhen: "DataTable (it pages itself); feeds that load more as you scroll", span: { min: 4, ideal: 12 } },
  },
  ProgressBar: {
    props: z.object({ label: z.string(), value: z.number().nullish().describe("0-100; omit when the length is unknown"), status: z.enum(["running", "done", "failed"]).nullish(), detail: z.string().nullish(), retry: z.string().nullish() }),
    description: "How far a job is: a percentage or an unknown-length bar, then done, or failed with the reason and a retry.",
    meta: { group: "feedback", useWhen: "an upload, import, export or sync that takes more than a second", avoidWhen: "progress toward a goal (use GoalRing or ProgressList); loading a block (handled by the page)", span: { min: 3, ideal: 4 } },
  },
  CodeInput: {
    props: z.object({ label: z.string(), length: z.number().int().min(4).max(8).nullish(), hint: z.string().nullish(), expect: z.string().nullish().describe("demo only: the code that counts as right"), resend: z.number().int().nullish().describe("seconds before the code can be sent again") }),
    description: "One-time code, one box per digit: moves on by itself, Backspace goes back, pasting the whole code works.",
    meta: { group: "control", useWhen: "sign-in or payment verification codes", avoidWhen: "passwords or any other text (use Input)", span: { min: 3, ideal: 4 } },
  },
  TagInput: {
    props: z.object({ label: z.string(), tags: z.array(z.string()).max(50).nullish(), suggestions: z.array(z.string()).max(20).nullish(), max: z.number().int().nullish(), placeholder: z.string().nullish() }),
    description: "Type a tag and press Enter; Backspace removes the last one; suggestions can be added with one click.",
    meta: { group: "control", useWhen: "free labels (skills, topics, e-mail recipients)", avoidWhen: "a fixed set of options (use ChoiceGroup chips)", span: { min: 3, ideal: 4 } },
  },
  Rating: {
    props: z.object({ title: z.string(), counts: z.array(z.number()).length(5).nullish().describe("how many 1, 2, 3, 4 and 5 star ratings, in that order"), input: z.boolean().nullish().describe("let the visitor rate"), noun: z.string().nullish() }),
    description: "Average rating, how the ratings are spread, and optionally the visitor's own rating.",
    meta: { group: "feedback", useWhen: "reviews of a product, place or service with real counts", avoidWhen: "made-up numbers; a single satisfaction figure (use StatGroup)", span: { min: 4, ideal: 5 } },
  },

  ProductCard: {
    props: z.object({ name: z.string(), price: z.number().nullish(), currency: z.string().nullish(), detail: z.string().nullish(), image: z.string().nullish().describe("only a photo the person gave"), imageAlt: z.string().nullish(), details: z.array(z.object({ label: z.string(), text: z.string() })).max(6).nullish().describe("folded sections: size, care, delivery"), add: z.string().nullish(), look: z.enum(["stack", "row", "plain"]).nullish() }),
    description: "One product: its own photo, name, price and folded details; 'add to cart' answers in place with a tick, a new label and the count.",
    meta: { group: "site", useWhen: "a product page or a few products on a shop's site", avoidWhen: "a whole catalogue (use FilterGallery); the cart itself (use Cart)", span: { min: 3, ideal: 4 } },
  },
  FilterGallery: {
    props: z.object({ title: z.string(), items: z.array(z.object({ title: z.string(), tag: z.string().nullish(), image: z.string().nullish(), note: z.string().nullish() })).max(60), all: z.string().nullish(), look: z.enum(["grid", "list", "tiles"]).nullish() }),
    description: "Pictures or items with category chips; filtering moves what stays to its new place and fades what goes.",
    meta: { group: "site", useWhen: "a menu, a portfolio or a product range with 2-8 categories", avoidWhen: "one category (use Gallery); rows of data (use DataTable)", span: { min: 6, ideal: 12 } },
  },
  CookieNotice: {
    props: z.object({ text: z.string(), accept: z.string().nullish(), decline: z.string().nullish(), more: z.string().nullish(), href: z.string().nullish(), look: z.enum(["bar", "card", "line"]).nullish() }),
    description: "Cookie consent with accept and decline of equal weight; the choice is said back and can be changed.",
    meta: { group: "feedback", useWhen: "a site that uses cookies beyond what it needs to run", avoidWhen: "a site that only uses necessary cookies (no notice needed)", span: { min: 4, ideal: 12 } },
  },
  CouponCode: {
    props: z.object({ code: z.string(), title: z.string().nullish(), detail: z.string().nullish(), until: z.string().nullish(), look: z.enum(["ticket", "plain", "band"]).nullish() }),
    description: "A code to copy: the button confirms it was copied; when copying is blocked the code is selected for copying by hand.",
    meta: { group: "site", useWhen: "a discount or invitation code the person gave", avoidWhen: "a code the page has to make up", span: { min: 4, ideal: 6 } },
  },
  SeatPrice: {
    props: z.object({ title: z.string(), unitPrice: z.number().nullish(), currency: z.string().nullish(), unit: z.string().nullish(), per: z.string().nullish().describe("billing period, e.g. month"), min: z.number().int().nullish(), max: z.number().int().nullish(), value: z.number().int().nullish(), presets: z.array(z.number().int()).max(6).nullish(), look: z.enum(["slider", "stepper", "presets"]).nullish() }),
    description: "Per-seat price: choose how many and the total follows, worked out from the given price.",
    meta: { group: "site", useWhen: "pricing by people or seats (a class, a team plan, a tour)", avoidWhen: "fixed plans (use PlanPicker); a cart (use Cart)", span: { min: 3, ideal: 4 } },
  },
  BlurPhoto: {
    props: z.object({ src: z.string().nullish().describe("only a photo the person gave"), alt: z.string().nullish(), caption: z.string().nullish(), ratio: z.enum(["1/1", "4/3", "3/2", "16/9", "3/4"]).nullish(), look: z.enum(["framed", "edge", "captioned"]).nullish() }),
    description: "A photo that arrives soft and sharpens once loaded; its frame keeps the shape so the page does not jump.",
    meta: { group: "site", useWhen: "a large photo the person gave, near the top of a page", avoidWhen: "small thumbnails; several photos (use Gallery)", span: { min: 4, ideal: 6 } },
  },
  ProductHotspots: {
    props: z.object({ image: z.string().nullish().describe("only a photo the person gave"), alt: z.string().nullish(), title: z.string().nullish(), spots: z.array(z.object({ x: z.number().describe("0-100, from the left"), y: z.number().describe("0-100, from the top"), label: z.string(), text: z.string().nullish() })).max(8), look: z.enum(["dots", "numbers", "list"]).nullish() }),
    description: "Points on a product photo; pressing one opens its note beside it, with a line to the point.",
    meta: { group: "site", useWhen: "a product whose parts are worth pointing out (materials, details)", avoidWhen: "no photo of the person's own", span: { min: 4, ideal: 6 } },
  },
  SizePicker: {
    props: z.object({ title: z.string(), sizes: z.array(z.object({ label: z.string(), name: z.string().nullish(), amount: z.string().nullish(), price: z.number().nullish() })).max(6), currency: z.string().nullish(), value: z.string().nullish(), look: z.enum(["cups", "chips", "list"]).nullish() }),
    description: "Sizes as choices (cups that grow, chips or a list); the price of the chosen size follows.",
    meta: { group: "site", useWhen: "a drink, a cake, clothing: one item in a few sizes", avoidWhen: "many variants at once (use a table)", span: { min: 3, ideal: 4 } },
  },
  EventTicket: {
    props: z.object({ title: z.string(), date: z.string().describe("the day as the person wrote it"), time: z.string().nullish(), place: z.string().nullish(), seats: z.string().nullish().describe("as written: \"40 seats\""), price: z.string().nullish() }),
    description: "One occasion as a ticket: the day on the stub, then time, place, price and the seats drawn one by one.",
    meta: { group: "site", useWhen: "a screening, a concert, a talk: one thing on one day", avoidWhen: "many dates (use a list or a table); appointments (use BookingSlots)", span: { min: 4, ideal: 12 } },
  },
  DeliveryCutoff: {
    props: z.object({ cutoff: z.string().describe("HH:MM the shop gave"), shipDays: z.array(z.number().int().min(0).max(6)).max(7).nullish().describe("0 = Sunday"), leadDays: z.number().int().nullish(), note: z.string().nullish(), look: z.enum(["line", "banner", "card"]).nullish() }),
    description: "Order by the cut-off and when it arrives, worked out from the cut-off time and shipping days the shop gave.",
    meta: { group: "site", useWhen: "a shop that ships and has a daily cut-off", avoidWhen: "no cut-off time given (it shows nothing)", span: { min: 4, ideal: 6 } },
  },
  ProductZoom: {
    props: z.object({ src: z.string().nullish().describe("only a photo the person gave"), alt: z.string().nullish(), ratio: z.enum(["1/1", "4/3", "3/2", "16/9", "3/4"]).nullish(), look: z.enum(["inline", "lens", "sheet"]).nullish() }),
    description: "A closer look at a product photo: a button opens it at twice the size, moved by pointer, finger or arrow keys. Its frame keeps the shape so the page does not jump.",
    meta: { group: "site", useWhen: "a product whose texture or detail matters (jewellery, fabric, coffee beans)", avoidWhen: "photos without fine detail", span: { min: 4, ideal: 6 } },
  },
  Toast: {
    props: z.object({ label: z.string(), message: z.string(), tone: z.enum(["pos", "neg"]).nullish(), undo: z.boolean().nullish(), icon: icon.nullish() }),
    description: "Button that confirms what it did with a short message in the corner of the page; messages stack, pause while pointed at, and can offer Undo.",
    meta: { group: "feedback", useWhen: "a quick action whose result is not otherwise visible (saved, copied, sent)", avoidWhen: "errors the person must act on (use Alert next to the problem); anything that needs a decision (use ConfirmAction)", span: { min: 2, ideal: 3 } },
  },
  EditableList: {
    props: z.object({ title: z.string(), items: z.array(z.object({ label: z.string(), value: z.union([z.string(), z.number()]).nullish(), kind: z.enum(["text", "number"]).nullish() })).max(30) }),
    description: "Label / value rows edited in place: click a value, Enter saves, Esc cancels, and a message offers Undo.",
    meta: { group: "detail", useWhen: "a few fields of one record that are changed one at a time", avoidWhen: "many fields changed together (use Form); read-only facts (use KeyValue)", span: { min: 4, ideal: 5 } },
  },
  Cart: {
    props: z.object({ title: z.string(), items: z.array(z.object({ name: z.string(), detail: z.string().nullish(), price: z.number(), qty: z.number().int().nullish() })).max(50), currency: z.string().nullish(), shipping: z.number().nullish(), freeShippingAt: z.number().nullish(), codes: z.array(z.object({ code: z.string(), percent: z.number() })).max(10).nullish(), checkout: z.string().nullish() }),
    description: "Shopping cart: quantities, remove with Undo, a promo code that says why it failed, progress to free shipping, and totals that add up.",
    meta: { group: "workflow", useWhen: "a shop's cart page or drawer", avoidWhen: "order history (use DataTable); a single product (use Quantity)", span: { min: 4, ideal: 6 } },
  },
  Checkout: {
    props: z.object({ title: z.string(), total: z.number(), currency: z.string().nullish(), methods: z.array(z.object({ label: z.string(), detail: z.string().nullish() })).min(1).max(8), decline: z.string().nullish().describe("demo only: the method that gets declined"), pay: z.string().nullish() }),
    description: "Payment step: choose a method, pay, and see either a receipt or a decline that says nothing was charged and what to do next.",
    meta: { group: "workflow", useWhen: "the last step of buying or subscribing", avoidWhen: "choosing a plan (use PlanPicker)", span: { min: 4, ideal: 5 } },
  },
  CohortGrid: {
    props: z.object({ title: z.string(), cohorts: z.array(z.object({ label: z.string(), size: z.number().nullish(), values: z.array(z.number().nullable()).max(24) })).max(60), period: z.string().nullish().describe("the unit of a column: week, month"), note: z.string().nullish() }),
    description: "Retention by cohort: one row per starting group, one column per period after, each cell the share (0–1) still active. Darker means more stayed.",
    meta: { group: "chart", useWhen: "how many of each sign-up group came back in later weeks or months", avoidWhen: "one number over time (use LineChart); values by calendar month (use Heatmap)", span: { min: 6, ideal: 12 } },
  },
  Masonry: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ title: z.string(), text: z.string().nullish(), image: z.string().nullish(), alt: z.string().nullish(), meta: z.string().nullish() })).max(60), columns: z.number().int().min(2).max(4).nullish() }),
    description: "Cards of uneven height packed into columns (notes, testimonials, clippings). One column on a phone; read top to bottom in each column.",
    meta: { group: "list", useWhen: "many short pieces of uneven length where order matters little", avoidWhen: "items to compare side by side (use a table or equal cards); a ranked or dated list (use Timeline)", span: { min: 6, ideal: 12 } },
  },
  MentionInput: {
    props: z.object({ label: z.string(), placeholder: z.string().nullish(), people: z.array(z.object({ name: z.string(), detail: z.string().nullish() })).max(200), max: z.number().int().min(20).max(5000).nullish(), send: z.string().nullish() }),
    description: "A message box: typing @ suggests people (arrow keys, Enter), and a counter says how many characters are left before it stops you.",
    meta: { group: "input", useWhen: "comments, notes or messages where people name each other", avoidWhen: "a chat with an AI (use PromptBox); a single line (use Input)", span: { min: 4, ideal: 6 } },
  },
  PasswordField: {
    props: z.object({ label: z.string(), minLength: z.number().int().min(8).max(64).nullish(), hint: z.string().nullish() }),
    description: "A new-password field with show / hide and the rules it must meet, ticked off as they are met. No strength score: a score would be a guess.",
    meta: { group: "input", useWhen: "setting or changing a password", avoidWhen: "signing in (a plain password input, no rules); one-time codes (use CodeInput)", span: { min: 4, ideal: 5 } },
  },
  Tour: {
    props: z.object({ title: z.string(), steps: z.array(z.object({ title: z.string(), text: z.string() })).min(1).max(8), start: z.string().nullish() }),
    description: "A short walkthrough a person starts themselves: one step at a time, Back / Next / Skip, Esc closes. It never opens by itself and never blocks the page.",
    meta: { group: "workflow", useWhen: "a first visit to a tool with 3–6 things worth pointing out", avoidWhen: "tasks to complete (use Checklist); a multi-page setup (use Stepper)", span: { min: 4, ideal: 5 } },
  },
  UnsavedBar: {
    props: z.object({ title: z.string(), fields: z.array(z.object({ label: z.string(), value: z.string() })).min(1).max(12), save: z.string().nullish() }),
    description: "Settings fields with a bar that says how many changes are not saved yet, with Discard and Save. Saving can be undone.",
    meta: { group: "detail", useWhen: "a settings page where several fields are changed and saved together", avoidWhen: "fields saved one at a time (use EditableList); a form that is submitted once (use Form)", span: { min: 4, ideal: 6 } },
  },
  Gallery: {
    props: z.object({ title: z.string(), images: z.array(z.object({ src: z.string().nullish(), alt: z.string(), caption: z.string().nullish() })).max(60) }),
    description: "Thumbnails that open large in a lightbox: arrow keys, Esc, and focus goes back to the thumbnail.",
    meta: { group: "detail", useWhen: "real photos of a place, product or project", avoidWhen: "no real pictures (do not invent them); one before/after pair (use CompareSlider)", span: { min: 4, ideal: 6 } },
  },

  // ───────── showcase effects: a person may add them; the composer does not, and the page check still reports them ─────────
  GradientHeadline: {
    props: z.object({ text: z.string(), sub: z.string().nullish() }),
    description: "Headline filled with a two-colour gradient (both ends are readable text colours).",
    meta: { group: "motion", tier: "showcase", useWhen: "one headline on a landing page, when the brand asks for it", avoidWhen: "tools, body text, more than one per page: gradient text is the best-known sign of a generated page", span: { min: 4, ideal: 8 } },
  },
  GlowCard: {
    props: z.object({ title: z.string(), body: z.string().nullish(), action: z.string().nullish() }),
    description: "Call-to-action card with an accent glow.",
    meta: { group: "motion", tier: "showcase", useWhen: "the single closing call to action on a landing page", avoidWhen: "more than once per page; data pages", span: { min: 3, ideal: 5 } },
  },
  MagneticButton: {
    props: z.object({ label: z.string(), icon: icon.nullish() }),
    description: "Button that leans up to 8px toward the pointer; still when touched, at the quiet level and under reduced motion.",
    meta: { group: "motion", tier: "showcase", useWhen: "one main action on a portfolio or campaign page", avoidWhen: "tools; anything pressed often", span: { min: 2, ideal: 3 } },
  },
  CursorArea: {
    props: z.object({ title: z.string(), text: z.string().nullish(), label: z.string().nullish() }),
    description: "Panel where a labelled ring follows the pointer; the system pointer stays visible.",
    meta: { group: "motion", tier: "showcase", useWhen: "a portfolio tile that invites a look", avoidWhen: "anything a person must read or operate; touch-first pages", span: { min: 4, ideal: 6 } },
  },
  RevealList: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ title: z.string(), body: z.string().nullish() })).min(1).max(24) }),
    description: "Blocks that fade up as they scroll into view, once; all visible at once when motion is off.",
    meta: { group: "motion", tier: "showcase", useWhen: "a short story told in order on a landing page", avoidWhen: "every section of a page; tools", span: { min: 4, ideal: 8 } },
  },
  ParallaxBand: {
    props: z.object({ title: z.string(), text: z.string().nullish() }),
    description: "Band whose three background shapes drift at different speeds while scrolling (24px at most).",
    meta: { group: "motion", tier: "showcase", useWhen: "one divider band on a long landing page", avoidWhen: "behind text people must read closely; more than one per page", span: { min: 12, ideal: 12 } },
  },

  // ───────── interaction (motion) ─────────
  Upload: {
    props: z.object({ title: z.string(), label: z.string().nullish(), accept: z.string().nullish(), maxSizeMB: z.number().nullish(), multiple: z.boolean().nullish(), hint: z.string().nullish() }),
    description: "Drop zone + list of the chosen files with a size check and remove. It does not send them anywhere. Emits 'upload' when files are chosen.",
    meta: { group: "motion", useWhen: "importing files, attachments, avatars", avoidWhen: "pages that never take files", span: { min: 5, ideal: 7 } },
  },
  TabBar: {
    props: z.object({ items: z.array(z.object({ label: z.string(), value: z.string(), icon: icon.nullish(), count: z.number().nullish() })).min(2).max(6), statePath: z.string().nullish(), variant: z.enum(["top", "bottom"]).nullish() }),
    description: "Tabs with a sliding indicator. Writes statePath (default /ui/tab); sibling Rows show with visible: {$state:'/ui/tab', eq:value}. variant 'bottom' = mobile tab bar.",
    meta: { tier: "showcase", group: "motion", useWhen: "2-6 sibling views of one subject", avoidWhen: "primary app navigation (use Shell)", span: { min: 12, ideal: 12 } },
  },
  CoverFlow: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ title: z.string(), caption: z.string().nullish(), image: z.string().nullish(), meta: z.string().nullish() })).min(3).max(12), start: z.number().int().nullish() }),
    description: "3D carousel: drag, arrow keys or click to focus an item; caption follows the focused one.",
    meta: { tier: "showcase", group: "motion", useWhen: "browsing a small visual collection (templates, products, covers)", avoidWhen: "data that needs comparison (use a table)", span: { min: 5, ideal: 6 } },
  },
  TiltCard: {
    props: z.object({ title: z.string(), body: z.string().nullish(), meta: z.string().nullish(), icon: icon.nullish(), image: z.string().nullish() }),
    description: "Card that tilts up to 6° toward the pointer (mouse only). For a few items that are each independently actionable.",
    meta: { tier: "showcase", group: "motion", useWhen: "2-4 showcase items, each a destination", avoidWhen: "rows of 3 identical icon cards (AI tell); data", span: { min: 3, ideal: 4 } },
  },
  PlanPicker: {
    props: z.object({
      title: z.string().nullish(),
      currency: z.string().nullish(),
      yearlyLabel: z.string().nullish(),
      plans: z.array(z.object({ id: z.string(), name: z.string(), monthly: z.number().nullish().describe("leave out when the price was not given"), yearly: z.number().nullish(), features: z.array(z.string()).max(6), note: z.string().nullish(), recommended: z.boolean().nullish() })).min(2).max(4),
      cta: z.string().nullish(),
    }),
    description: "Plan selection as a radio group: monthly/yearly switch with sliding thumb, animated price, keyboard arrows. Writes /ui/plan.",
    meta: { group: "motion", useWhen: "choosing a plan / tier / package", avoidWhen: "more than 4 options", span: { min: 8, ideal: 12 } },
  },
  SortableList: {
    props: z.object({ title: z.string(), items: z.array(z.object({ id: z.string(), label: z.string(), meta: z.string().nullish() })).min(2).max(12), statePath: z.string().nullish(), hint: z.string().nullish() }),
    description: "Drag-to-reorder list (priorities, playlist, ranking). Writes the order to statePath (default /ui/order).",
    meta: { group: "motion", useWhen: "the user decides an order: priorities, roadmap, ranking", avoidWhen: "order comes from data (sort a table instead)", span: { min: 4, ideal: 4 } },
  },
  SwipeDeck: {
    props: z.object({ title: z.string(), items: z.array(z.object({ title: z.string(), body: z.string().nullish(), meta: z.string().nullish(), image: z.string().nullish() })).min(2).max(30), keepLabel: z.string().nullish(), skipLabel: z.string().nullish() }),
    description: "Card stack for fast keep/skip decisions: drag left/right, buttons, arrow keys, undo. Writes /ui/deck.",
    meta: { group: "motion", useWhen: "reviewing many candidates one by one (designs, leads, applicants)", avoidWhen: "comparing items side by side", span: { min: 4, ideal: 5 } },
  },
  CompareSlider: {
    props: z.object({ title: z.string().nullish(), before: z.object({ label: z.string(), image: z.string().nullish(), seed: z.string().nullish() }), after: z.object({ label: z.string(), image: z.string().nullish(), seed: z.string().nullish() }), start: z.number().nullish() }),
    description: "Before/after with a draggable divider. Two images, or two child elements (children[0] = before, children[1] = after).",
    meta: { group: "motion", useWhen: "showing a change: redesign, retouch, old vs new", avoidWhen: "more than two versions", span: { min: 6, ideal: 7 } },
  },
  Dock: {
    props: z.object({ items: z.array(z.object({ label: z.string(), value: z.string(), icon, badge: z.number().nullish() })).min(3).max(9), statePath: z.string().nullish() }),
    description: "Icon bar that magnifies toward the pointer, with tooltips, badges and an active dot. Writes statePath (default /ui/dock).",
    meta: { group: "motion", useWhen: "a small set of tools or apps to jump between", avoidWhen: "primary navigation with many sections (use Shell)", span: { min: 6, ideal: 12 } },
  },
  Ticker: {
    props: z.object({ title: z.string(), items: z.array(z.object({ symbol: z.string(), name: z.string().nullish(), price: z.number() })).min(1).max(12), live: z.boolean().nullish(), currency: z.string().nullish() }),
    description: "Live quote list: price flashes green/red on change, sparkline, day change; can be paused.",
    meta: { group: "motion", useWhen: "prices or values that update in real time", avoidWhen: "historical data (use LineChart)", span: { min: 4, ideal: 4 } },
  },
  GoalRing: {
    props: z.object({ title: z.string(), items: z.array(z.object({ label: z.string(), value: z.number(), target: z.number(), unit: z.string().nullish() })).min(1).max(3) }),
    description: "Up to three concentric progress rings against targets, filling on load; hover a row to isolate its ring.",
    meta: { group: "motion", useWhen: "1-3 goals for a period (sales target, sign-ups, tasks done)", avoidWhen: "more than 3 goals (use ProgressList)", span: { min: 3, ideal: 4 } },
  },
  LiveFeed: {
    props: z.object({ title: z.string(), items: z.array(z.object({ actor: z.string(), action: z.string(), target: z.string().nullish(), icon: icon.nullish() })).min(2).max(30), live: z.boolean().nullish(), limit: z.number().int().nullish() }),
    description: "Activity stream where new events slide in at the top; can be paused.",
    meta: { group: "motion", useWhen: "what is happening right now (orders, sign-ins, deploys)", avoidWhen: "history to search (use Timeline or a table)", span: { min: 4, ideal: 4 } },
  },
  Inbox: {
    props: z.object({ title: z.string(), items: z.array(z.object({ id: z.string(), from: z.string(), subject: z.string(), preview: z.string(), time: z.string(), tag: z.string().nullish(), body: z.string().nullish() })).min(2).max(40) }),
    description: "Master-detail inbox: list with sliding selection, detail pane, unread dots, archive; J/K/E keys.",
    meta: { group: "motion", useWhen: "messages, tickets or requests handled one at a time", avoidWhen: "records that need columns and sorting (use DataTable)", span: { min: 8, ideal: 12 } },
  },
  ExpandGrid: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ title: z.string(), caption: z.string().nullish(), meta: z.string().nullish(), image: z.string().nullish(), body: z.string().nullish() })).min(2).max(24) }),
    description: "Grid of tiles; a tile grows into a detail card (shared-element transition). Esc or click outside closes.",
    meta: { group: "motion", useWhen: "a gallery where each item has more to show (templates, products, works)", avoidWhen: "data rows", span: { min: 6, ideal: 8 } },
  },
  SettingsList: {
    props: z.object({ title: z.string(), items: z.array(z.object({ key: z.string(), label: z.string(), detail: z.string().nullish(), on: z.boolean().nullish() })).min(1).max(12) }),
    description: "Settings with labelled switches (spring knob). Writes /ui/settings.",
    meta: { group: "control", useWhen: "on/off preferences", avoidWhen: "choices with more than two options (use Select)", span: { min: 4, ideal: 5 } },
  },
  ChatThread: {
    props: z.object({ title: z.string().nullish(), messages: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string(), tools: z.array(z.object({ name: z.string(), detail: z.string().nullish(), status: z.enum(["ok", "error"]).nullish() })).nullish(), sources: z.array(z.object({ title: z.string() })).nullish() })).min(1).max(30), placeholder: z.string().nullish(), suggestions: z.array(z.string()).max(4).nullish() }),
    description: "AI chat: streamed assistant answers (aria-live), expandable tool calls, numbered sources, suggestion chips and a composer.",
    meta: { group: "ai", useWhen: "an assistant or support bot inside a product", avoidWhen: "one-off forms (use SlideOver)", span: { min: 6, ideal: 8 } },
  },
  PromptBox: {
    props: z.object({ placeholder: z.string().nullish(), models: z.array(z.string()).max(6).nullish(), compact: z.boolean().nullish(), suggestions: z.array(z.string()).max(5).nullish() }),
    description: "Composer: auto-growing input, attachments, model picker, send button that turns into stop while generating.",
    meta: { group: "ai", useWhen: "the main input of an AI feature", avoidWhen: "plain search (use FilterBar)", span: { min: 6, ideal: 8 } },
  },
  AgentRun: {
    props: z.object({ title: z.string(), steps: z.array(z.object({ label: z.string(), tool: z.string().nullish(), detail: z.string().nullish(), seconds: z.number().nullish() })).min(2).max(12), result: z.string().nullish() }),
    description: "An agent's run as steps (waiting / running / done) with tool names, expandable details, progress bar and result.",
    meta: { group: "ai", useWhen: "showing what an agent is doing and did (research, deploy, data jobs)", avoidWhen: "static instructions (use Stepper)", span: { min: 4, ideal: 4 } },
  },
  FeatureTabs: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ label: z.string(), title: z.string(), body: z.string(), points: z.array(z.string()).max(4).nullish(), image: z.string().nullish() })).min(2).max(6) }),
    description: "Product features as a vertical tab list with a large preview that slides in; arrow keys switch. Replaces rows of icon cards.",
    meta: { group: "site", useWhen: "explaining 2–6 product capabilities with screenshots", avoidWhen: "a single feature", span: { min: 8, ideal: 12 } },
  },
  StickyStory: {
    props: z.object({ title: z.string().nullish(), steps: z.array(z.object({ title: z.string(), body: z.string(), image: z.string().nullish() })).min(2).max(6) }),
    description: "Scroll story: text steps scroll by while the visual on the right stays pinned and changes with the step in view.",
    meta: { tier: "showcase", group: "site", useWhen: "a workflow told in 3–5 beats on a product site", avoidWhen: "app screens; more than one per page", span: { min: 12, ideal: 12 } },
  },
  AppSidebar: {
    props: z.object({ product: z.string(), sections: z.array(z.object({ title: z.string().nullish(), items: z.array(z.object({ label: z.string(), value: z.string(), icon, badge: z.number().nullish() })).min(1).max(8) })).min(1).max(4), statePath: z.string().nullish(), user: z.string().nullish() }),
    description: "App navigation that collapses to icons; the active marker slides between items. Writes statePath (default /ui/nav).",
    meta: { group: "layout", useWhen: "the left column of an app screen", avoidWhen: "marketing sites (use Site nav)", span: { min: 2, ideal: 3 } },
  },
  Screens: {
    props: z.object({ screens: z.array(z.object({ value: z.string(), label: z.string() })).min(2).max(8), statePath: z.string().nullish() }),
    slots: ["default"],
    description: "Several app screens in one page; shows the child whose value matches statePath (default /ui/nav, the same path AppSidebar writes). Children: one Screen per entry, in order.",
    meta: { group: "layout", useWhen: "an app with a sidebar where each nav item is its own screen", avoidWhen: "a single dashboard (use Rows)", span: { min: 8, ideal: 9 } },
  },
  Screen: {
    props: z.object({ title: z.string().nullish() }),
    slots: ["default"],
    description: "One screen inside Screens. Children: Rows and blocks, stacked.",
    meta: { group: "layout", useWhen: "inside Screens", avoidWhen: "anywhere else" },
  },
  SlideOver: {
    props: z.object({ trigger: z.string(), title: z.string(), description: z.string().nullish(), action: z.string().regex(/^[\w-]+\/[\w-]+$/).nullish().describe("<sourceId>/<formId> declared writable in kumi.sources.json; omit for a demo form"), fields: z.array(z.object({ label: z.string(), name: z.string().nullish().describe("column to write; defaults to label"), type: z.enum(["text", "email", "number", "textarea", "select"]).nullish(), placeholder: z.string().nullish(), options: z.array(z.string()).nullish(), required: z.boolean().nullish() })).min(1).max(8), submit: z.string().nullish() }),
    description: "Button that opens a side panel form (focus trapped, Esc closes, focus returns).",
    meta: { group: "control", useWhen: "create/edit without leaving the page", avoidWhen: "long multi-step flows (use Stepper)", span: { min: 2, ideal: 3 } },
  },
  NotificationCenter: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ id: z.string(), title: z.string(), body: z.string().nullish(), time: z.string(), icon: icon.nullish(), unread: z.boolean().nullish() })).max(20) }),
    description: "Bell with unread count and a popover list; mark all read, dismiss one.",
    meta: { group: "control", useWhen: "app header", avoidWhen: "marketing pages", span: { min: 1, ideal: 2 } },
  },
  Checklist: {
    props: z.object({ title: z.string(), items: z.array(z.object({ label: z.string(), detail: z.string().nullish(), done: z.boolean().nullish(), action: z.string().nullish() })).min(2).max(8) }),
    description: "Onboarding / launch checklist with animated checks and progress.",
    meta: { group: "workflow", useWhen: "first-run setup, launch readiness", avoidWhen: "task management (use Kanban)", span: { min: 4, ideal: 5 } },
  },
  WeekCalendar: {
    props: z.object({ title: z.string(), days: z.array(z.string()).min(1).max(7).nullish(), from: z.number().nullish(), to: z.number().nullish(), events: z.array(z.object({ title: z.string(), day: z.number().int(), start: z.number(), end: z.number(), who: z.string().nullish(), tone: z.enum(["a", "b", "c"]).nullish() })).max(40), today: z.number().int().nullish() }),
    description: "Week view with hour grid and positioned events; click an event for details.",
    meta: { group: "detail", useWhen: "bookings, shifts, meetings in a week", avoidWhen: "long-range plans (use Timeline)", span: { min: 8, ideal: 12 } },
  },
  Accordion: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ q: z.string(), a: z.string() })).min(2).max(12), single: z.boolean().nullish() }),
    description: "Expandable Q&A list (FAQ, help).",
    meta: { group: "motion", useWhen: "questions people actually ask", avoidWhen: "hiding primary content", span: { min: 6, ideal: 8 } },
  },
  Stepper: {
    props: z.object({ steps: z.array(z.object({ label: z.string(), detail: z.string().nullish() })).min(2).max(6), statePath: z.string().nullish() }),
    description: "Multi-step flow with progress and prev/next. Writes statePath (default /ui/step); step content uses visible conditions.",
    meta: { group: "motion", useWhen: "a task with ordered steps (import, onboarding, checkout)", avoidWhen: "independent sections (use Tabs)", span: { min: 8, ideal: 12 } },
  },
  CommandMenu: {
    props: z.object({ placeholder: z.string().nullish(), items: z.array(z.object({ label: z.string(), group: z.string().nullish(), icon: icon.nullish(), hint: z.string().nullish(), page: z.string().nullish() })).min(2) }),
    description: "⌘K command palette with search, keyboard navigation; items with `page` switch the Shell page.",
    meta: { tier: "showcase", group: "motion", useWhen: "apps with several pages or many actions", avoidWhen: "single simple pages", span: { min: 3, ideal: 4 } },
  },

  // ───────── site (marketing / content) ─────────
  Site: {
    props: z.object({ product: z.string(), nav: z.array(z.object({ label: z.string(), href: z.string().nullish() })).max(6).nullish(), cta: z.string().nullish(), ctaHref: z.string().nullish().describe("where the button goes: #section-id, tel:, mailto: or https://"), colours: z.string().nullish().describe("the palette id a person chose for this page in place of the style's own; leave it out"), face: z.string().nullish().describe("the type pairing a person chose in place of the style's own; leave it out"), roomy: z.boolean().nullish().describe("a person asked for more space; leave it out"), larger: z.boolean().nullish().describe("a person asked for larger words; leave it out"), kstyle: z.enum(["swiss", "brutal", "editorial", "washi", "bento", "glass", "aurora", "sketch", "terminal", "y2k", "riso", "clay", "luxe", "nature", "barely", "neu", "skeuo", "aero", "memphis", "deco", "bauhaus", "material", "blueprint", "pop", "dream"]).nullish().describe("the page's style pack (src/theme/styles.ts): ground, type, edges, depth and signature details") }), // i18n-skip
    slots: ["default"],
    description: "Public site frame: top nav (secondary color) + full-width sections. Children: Hero, Section, Band, Footer.",
    meta: { group: "site", useWhen: "landing / product / pricing pages", avoidWhen: "app screens (use Shell/Page)" },
  },
  Hero: {
    props: z.object({
      title: z.string().describe("states the outcome for a named audience, <= 28 chars"),
      lead: z.string().nullish(),
      actions: z.array(z.object({ label: z.string(), primary: z.boolean().nullish(), icon: icon.nullish(), href: z.string().nullish().describe("#section-id, tel:, mailto: or https://") })).max(2).nullish(),
      proof: z.string().nullish().describe("one concrete, checkable fact; omit if you don't have one"),
      covers: z.array(z.object({ title: z.string(), caption: z.string().nullish(), image: z.string().nullish(), meta: z.string().nullish() })).nullish(),
      layout: z.enum(["split", "centred", "product", "photo", "place", "collage", "editorial", "word", "film", "statement", "triptych"]).nullish().describe("split (default): text left, carousel right. editorial: headline across, lead in a side column. statement / word: type only, for a short strong line. product, photo, place, film need 1 real image; collage, triptych need 3. centred: avoid with a row of three cards under it"),
      images: z.array(z.object({ src: z.string().nullish(), alt: z.string() })).max(3).nullish().describe("real pictures only (a product screen, the place itself); omit rather than invent"),
      facts: z.array(z.object({ label: z.string(), value: z.string() })).max(4).nullish().describe("place layout: address, hours, phone. Real ones only"),
    }),
    description: "Page opening in one of eleven layouts: headline, one-sentence lead, up to two actions, optional pictures. Left-aligned by default. No eyebrow, no badge, no gradient.",
    meta: { group: "site", useWhen: "top of a Site", avoidWhen: "inside app pages", span: { min: 12, ideal: 12 } },
  },
  Section: {
    props: z.object({ title: z.string().nullish(), intro: z.string().nullish(), id: z.string().nullish(), tone: z.enum(["plain", "band", "wide", "tint", "wash", "deep"]).nullish().describe("band: edge-to-edge on the ink colour, for when-and-where; wide: lets a photo section run edge to edge; tint: a light tone of the structure colour; wash: a light tone of the accent; deep: the structure colour itself, with its own inks") }),
    slots: ["default"],
    description: "Plain site section on the dominant (60%) background. Children: Row, FeatureList, PlanPicker, Accordion, Quote.",
    meta: { group: "site", useWhen: "most site sections", avoidWhen: "-" },
  },
  Band: {
    props: z.object({ title: z.string().nullish(), intro: z.string().nullish(), actions: z.array(z.object({ label: z.string(), primary: z.boolean().nullish(), icon: icon.nullish(), href: z.string().nullish().describe("#section-id, tel:, mailto: or https://; one without a destination is not shown") })).max(3).nullish() }),
    slots: ["default"],
    description: "Full-width section on the secondary (30%) color. Use for at most 2 sections per site so it keeps its weight.",
    meta: { group: "site", useWhen: "one or two sections that change rhythm (showcase, quote)", avoidWhen: "alternating every section" },
  },
  FeatureList: {
    props: z.object({ lead: z.object({ title: z.string(), body: z.string(), icon: icon.nullish() }), items: z.array(z.object({ title: z.string(), body: z.string(), icon: icon.nullish() })).min(2).max(6) }),
    description: "Asymmetric features: one lead feature (5 cols) + a ruled list (7 cols). Icons sit inline with titles, never in tiles.",
    meta: { group: "site", useWhen: "explaining what the product does", avoidWhen: "-", span: { min: 12, ideal: 12 } },
  },
  CommandSnippet: {
    props: z.object({ title: z.string().nullish(), lines: z.array(z.object({ cmd: z.string().max(120), note: z.string().nullish() })).min(1).max(5) }),
    description: "1–5 shell commands with copy buttons and a short note each. For developer-facing sites: the quickest way to try the product.",
    meta: { group: "site", useWhen: "a developer product's 'try it now' section", avoidWhen: "non-technical audiences", span: { min: 6, ideal: 12 } },
  },
  EvidenceStrip: {
    props: z.object({ title: z.string().nullish(), items: z.array(z.object({ value: z.string().max(12), label: z.string(), source: z.string().min(2), href: z.string().nullish() })).min(2).max(4) }),
    description: "2–4 key numbers for a site, each with its source (required). For claims about the market or a study, not for made-up product stats.",
    meta: { group: "site", useWhen: "backing a claim on a landing page with outside evidence", avoidWhen: "numbers without a real source", span: { min: 12, ideal: 12 } },
  },
  Quote: {
    props: z.object({ text: z.string(), name: z.string(), role: z.string().nullish(), org: z.string() }),
    description: "A real quote with attribution (name + organisation required). Never invent one.",
    meta: { group: "site", useWhen: "you have a real customer quote", avoidWhen: "you would have to make it up", span: { min: 6, ideal: 8 } },
  },
  Footer: {
    props: z.object({ product: z.string(), columns: z.array(z.object({ title: z.string(), links: z.array(z.string()) })).max(3).nullish(), note: z.string().nullish() }),
    description: "Site footer: product, up to 3 link columns, one factual note.",
    meta: { group: "site", useWhen: "bottom of a Site", avoidWhen: "app pages" },
  },

  // ───────── borrowed from Astryx (Meta) ─────────
  AxEmptyState: {
    props: z.object({ title: z.string(), description: z.string().nullish() }),
    description: "Astryx EmptyState: what is missing and what to do next.",
    meta: { group: "astryx", useWhen: "a view with no data yet", avoidWhen: "decoration", span: { min: 4, ideal: 12 } },
  },
  AxSegmented: {
    props: z.object({ label: z.string(), items: z.array(z.object({ label: z.string(), value: z.string() })).min(2).max(5), statePath: z.string().nullish() }),
    description: "Astryx SegmentedControl: 2-5 mutually exclusive modes. Writes statePath (default /ui/view).",
    meta: { group: "astryx", useWhen: "switching a mode of the same view", avoidWhen: "navigation", span: { min: 3, ideal: 4 } },
  },
  AxMetadata: {
    props: z.object({ title: z.string(), items: z.array(z.object({ label: z.string(), value: z.string() })).min(1).max(12) }),
    description: "Astryx MetadataList: label/value pairs for a record.",
    meta: { group: "astryx", useWhen: "record details, settings summary", avoidWhen: "computed numbers (use StatGroup)", span: { min: 3, ideal: 4 } },
  },
  AxDateRange: {
    props: z.object({ label: z.string() }),
    description: "Astryx DateRangeInput with presets. Writes /ui/range; all data components on the page filter by it.",
    meta: { group: "astryx", useWhen: "custom date windows beyond FilterBar periods", avoidWhen: "data without dates", span: { min: 4, ideal: 4 } },
  },
} satisfies Record<string, Def>;

/** shadcn subset. Deliberately excluded: Card (invites card-in-card), Heading/Text (invites filler copy), Carousel, Image, Avatar. */
const borrowedMeta: Record<string, Meta> = {
  Alert: { group: "feedback", useWhen: "a real condition the user must know (over budget, sync failed)", avoidWhen: "welcome messages, tips, marketing" },
  Badge: { group: "feedback", useWhen: "a status that changes", avoidWhen: "decoration; more than 3 per page" },
  Button: { group: "control", useWhen: "an action inside a Panel", avoidWhen: "page-level actions (use Page.actions)" },
  Input: { group: "control", useWhen: "free text / numbers in a Panel", avoidWhen: "-" },
  Select: { group: "control", useWhen: "choosing from 3-12 options", avoidWhen: "2 options (use Switch)" },
  Switch: { group: "control", useWhen: "on/off setting", avoidWhen: "-" },
  Tabs: { group: "layout", useWhen: "2-5 alternative views of the same subject", avoidWhen: "primary navigation (use Shell)" },
};
const borrowed = Object.fromEntries(
  Object.entries(borrowedMeta).map(([k, meta]) => {
    const d = (sc as Record<string, any>)[k];
    return [k, { ...d, meta }];
  }),
) as Record<string, Def>;

export const defs: Record<string, Def> = { ...own, ...borrowed };
export const ownNames = Object.keys(own);
export const borrowedNames = Object.keys(borrowed);

export function metaOf(type: string): Meta | undefined {
  return defs[type]?.meta;
}

/** fold meta into the description json-render sends to the model */
export function describe(name: string, d: Def): string {
  const span = d.meta.span ? ` Width: min ${d.meta.span.min}, ideal ${d.meta.span.ideal} of 12.` : "";
  return `${d.description} USE WHEN: ${d.meta.useWhen}. AVOID: ${d.meta.avoidWhen}.${span}`;
}
