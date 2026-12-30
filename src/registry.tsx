import { Component, type ComponentType, type ReactNode } from "react";
import { defineRegistry } from "@json-render/react";
import { shadcnComponents as sc } from "@json-render/shadcn";
import { getCatalog } from "./catalog";
import { isLive } from "./live/parts";
import { kitVersion, packImpls } from "./kit";
import { Page, Panel, Row, Shell } from "./components/layout";
import { Alert as KAlert, BookingSlots, Breadcrumb, CompareTable, FileList, Form, PeopleList, PostList, RecordHeader, Input as KInput, Select as KSelect, Switch as KSwitch, Tabs as KTabs } from "./components/more";
import { BarList, FilterBar, Heatmap, KeyValue, MonthGrid, ProgressList, StatGroup, Timeline } from "./components/data";
import { LineChart } from "./components/charts";
import { DataTable } from "./components/table";
import { Kanban } from "./components/kanban";
import { Accordion, CommandMenu, CoverFlow, PlanPicker, Stepper, TabBar, TiltCard, Upload } from "./components/motion";
import { CompareSlider, Dock, ExpandGrid, GoalRing, Inbox, LiveFeed, SettingsList, SortableList, SwipeDeck, Ticker } from "./components/motion2";
import { AgentRun, AppSidebar, ChatThread, Checklist, FeatureTabs, NotificationCenter, PromptBox, Screen, Screens, SlideOver, StickyStory, WeekCalendar } from "./components/motion3";
import { Band, CommandSnippet, EvidenceStrip, FeatureList, Footer, Hero, Quote, Section, Site } from "./components/marketing";
import { AxDateRange, AxEmptyState, AxMetadata, AxSegmented } from "./components/astryx";
import { BulkList, ChoiceGroup, CodeInput, ConfirmAction, Menu, Pagination, ProgressBar, Quantity, RangeSlider, Rating, SearchBox, Sheet, TagInput } from "./components/controls";
import { Cart, Checkout, EditableList, Gallery, Toast } from "./components/controls2";
import { CookieNotice, CouponCode, FilterGallery, ProductCard, SeatPrice } from "./components/forge1";
import { BlurPhoto, DeliveryCutoff, ProductHotspots, ProductZoom, SizePicker, EventTicket } from "./components/forge2";
import { CohortGrid, Masonry, MentionInput, PasswordField, Tour, UnsavedBar } from "./components/controls3";
import { CursorArea, GlowCard, GradientHeadline, MagneticButton, ParallaxBand, RevealList } from "./components/showcase";
import { EditFrame } from "./editor/EditFrame";
import { SourceGate } from "./components/shared";
import { defs } from "./catalog/defs";
import { trIn } from "./i18n/ui";
const tr = trIn("data");

/** every catalog entry → its React implementation */
export const components: Record<string, ComponentType<any>> = {
  // ours
  Shell, Page, Row, Panel,
  Form, Breadcrumb, CompareTable, BookingSlots, RecordHeader, FileList, PeopleList, PostList,
  BulkList, ConfirmAction, Sheet, Menu, ChoiceGroup, RangeSlider, Quantity, SearchBox, Pagination, ProgressBar, CodeInput, TagInput, Rating,
  CohortGrid, Masonry, MentionInput, PasswordField, Tour, UnsavedBar,
  Toast, EditableList, Cart, Checkout, Gallery, ProductCard, FilterGallery, CookieNotice, CouponCode, SeatPrice, BlurPhoto, ProductHotspots, SizePicker, DeliveryCutoff, ProductZoom, EventTicket, GradientHeadline, GlowCard, MagneticButton, CursorArea, RevealList, ParallaxBand,
  FilterBar, StatGroup, LineChart, BarList, MonthGrid, Heatmap, ProgressList, DataTable, Kanban, Timeline, KeyValue,
  Upload, TabBar, CoverFlow, TiltCard, PlanPicker, Accordion, Stepper, CommandMenu,
  SortableList, SwipeDeck, CompareSlider, Dock, Ticker, GoalRing, LiveFeed, Inbox, ExpandGrid, SettingsList,
  ChatThread, PromptBox, AgentRun, FeatureTabs, StickyStory, AppSidebar, SlideOver, NotificationCenter, Checklist, WeekCalendar, Screens, Screen,
  Site, Hero, Section, Band, FeatureList, Quote, Footer, EvidenceStrip, CommandSnippet,
  // borrowed from Astryx (Meta) — themed through the same palette variables
  AxEmptyState, AxSegmented, AxMetadata, AxDateRange,
  // borrowed from @json-render/shadcn (re-themed by tokens.css + palette)
  Alert: KAlert, Badge: sc.Badge, Button: sc.Button, Input: KInput, Select: KSelect, Switch: KSwitch, Tabs: KTabs,
};

/**
 * One broken block must not take the page with it, and must not vanish silently either: a component that throws
 * (an AI-written spec missing a list, data in a shape it did not expect) renders a short note in its place.
 */
class Guard extends Component<{ type: string; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  componentDidCatch(e: unknown) { console.warn(`[kumi] ${this.props.type} 没能显示`, e); } // i18n-skip: developer console
  render() { return this.state.broken ? <div className="k-broken" role="note">{tr("这一块没能显示：参数或数据不完整（{type}）。", { type: this.props.type })}</div> : this.props.children; }
}
/** the skeleton a data component shows while its source loads: same rough shape as the real thing */
const SHAPES: Record<string, "chart" | "hbars" | "grid" | "table" | "metric" | "list"> = {
  LineChart: "chart", BarList: "hbars", ProgressList: "hbars", Funnel: "hbars", Waterfall: "chart", Forecast: "chart", PeriodCompare: "chart",
  Heatmap: "grid", MonthGrid: "grid", WeekCalendar: "grid", StatGroup: "metric", DataTable: "table", Pivot: "table",
};
const shapeOf = (type: string) => SHAPES[type] ?? (defs[type]?.meta?.group === "chart" ? "chart" : defs[type]?.meta?.group === "table" ? "table" : "list");
function guarded(map: Record<string, ComponentType<any>>) {
  return Object.fromEntries(Object.entries(map).map(([type, C]) => [type, (ctx: any) => {
    const body = (
      <Guard type={type}>
        <SourceGate source={ctx.props?.source} title={ctx.props?.title} shape={shapeOf(type)}><C {...ctx} /></SourceGate>
      </Guard>
    );
    // a part a downloaded page draws again with script (src/live/) is marked with its element's key, where the
    // page was rendered with keys (tagKeys); the wrapper makes no box of its own (.k-island)
    // `__at`: the one block the customise page is showing, so that it can be scrolled to
    return (isLive(type) || ctx.props?.__at) && ctx.props?.__k ? <div className="k-island" data-island={ctx.props.__k}>{body}</div> : body;
  }]));
}

function wrapForEditor(map: Record<string, ComponentType<any>>) {
  return Object.fromEntries(
    Object.entries(map).map(([type, C]) => [
      type,
      (ctx: any) => (
        <EditFrame k={ctx.props.__k} type={type}>
          <C {...ctx} />
        </EditFrame>
      ),
    ]),
  );
}

/** built-in + pack components; rebuilt when a pack registers */
let cached: { v: number; registry: any; editRegistry: any } | null = null;
export function getRegistries() {
  if (!cached || cached.v !== kitVersion()) {
    const all = guarded({ ...components, ...packImpls });
    cached = {
      v: kitVersion(),
      registry: defineRegistry(getCatalog(), { components: all as any }).registry,
      editRegistry: defineRegistry(getCatalog(), { components: wrapForEditor(all) as any }).registry,
    };
  }
  return cached;
}
