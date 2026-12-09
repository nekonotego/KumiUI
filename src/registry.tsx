import type { ComponentType } from "react";
import { defineRegistry } from "@json-render/react";
import { shadcnComponents as sc } from "@json-render/shadcn";
import { getCatalog } from "./catalog";
import { kitVersion, packImpls } from "./kit";
import { Page, Panel, Row, Shell } from "./components/layout";
import { BarList, FilterBar, Heatmap, KeyValue, MonthGrid, ProgressList, StatGroup, Timeline } from "./components/data";
import { LineChart } from "./components/charts";
import { DataTable } from "./components/table";
import { Kanban } from "./components/kanban";
import { Accordion, CommandMenu, CoverFlow, PlanPicker, Stepper, TabBar, TiltCard, Upload } from "./components/motion";
import { CompareSlider, Dock, ExpandGrid, GoalRing, Inbox, LiveFeed, SettingsList, SortableList, SwipeDeck, Ticker } from "./components/motion2";
import { AgentRun, AppSidebar, ChatThread, Checklist, FeatureTabs, NotificationCenter, PromptBox, Screen, Screens, SlideOver, StickyStory, WeekCalendar } from "./components/motion3";
import { Band, CommandSnippet, EvidenceStrip, FeatureList, Footer, Hero, Quote, Section, Site } from "./components/marketing";
import { AxDateRange, AxEmptyState, AxMetadata, AxSegmented } from "./components/astryx";
import { EditFrame } from "./editor/EditFrame";

/** every catalog entry → its React implementation */
export const components: Record<string, ComponentType<any>> = {
  // ours
  Shell, Page, Row, Panel,
  FilterBar, StatGroup, LineChart, BarList, MonthGrid, Heatmap, ProgressList, DataTable, Kanban, Timeline, KeyValue,
  Upload, TabBar, CoverFlow, TiltCard, PlanPicker, Accordion, Stepper, CommandMenu,
  SortableList, SwipeDeck, CompareSlider, Dock, Ticker, GoalRing, LiveFeed, Inbox, ExpandGrid, SettingsList,
  ChatThread, PromptBox, AgentRun, FeatureTabs, StickyStory, AppSidebar, SlideOver, NotificationCenter, Checklist, WeekCalendar, Screens, Screen,
  Site, Hero, Section, Band, FeatureList, Quote, Footer, EvidenceStrip, CommandSnippet,
  // borrowed from Astryx (Meta) — themed through the same palette variables
  AxEmptyState, AxSegmented, AxMetadata, AxDateRange,
  // borrowed from @json-render/shadcn (re-themed by tokens.css + palette)
  Alert: sc.Alert, Badge: sc.Badge, Button: sc.Button, Input: sc.Input, Select: sc.Select, Switch: sc.Switch, Tabs: sc.Tabs,
};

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
    const all = { ...components, ...packImpls };
    cached = {
      v: kitVersion(),
      registry: defineRegistry(getCatalog(), { components: all as any }).registry,
      editRegistry: defineRegistry(getCatalog(), { components: wrapForEditor(all) as any }).registry,
    };
  }
  return cached;
}
