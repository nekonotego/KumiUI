/**
 * The home page below the ask box is itself a KumiUI page: a spec made of catalog components, drawn by the same
 * renderer, palette and motion as any page a customer gets. If these components were not good enough for our own
 * front door they would not be good enough for anyone's.
 */
import { SpecBuilder, type Spec } from "../engine/spec";
import { defs } from "../catalog/defs";
import { palettes } from "../theme/palettes";
import { LIBRARY } from "../theme/library";
import { HERO_LAYOUTS } from "../catalog/heroLayouts";
import { UI_LANG, trIn } from "../i18n/ui";
const tr = trIn("views");

export function homeSpec(): Spec {
  const b = new SpecBuilder();
  const img = (n: string) => "./compare/" + n + (UI_LANG === "zh" ? "" : "." + UI_LANG) + ".webp";
  const src = tr("KumiUI 仓库，2026 年 12 月");
  const kids = [
    b.el("Section", { title: tr("一句话是怎么变成页面的") }, [
      b.el("FeatureTabs", { title: tr("四步，每一步你都看得见"), items: [
        { label: tr("听"), title: tr("先把听到的列出来"), body: tr("页面类型、行业、名字、你点名要的、你说不要的，逐条列给你看。听错了，在动手之前就能改。"), points: [tr("中文、英文、日文都认"), tr("“不要分页”就真的不加"), tr("同一句话，每次结果一样")] },
        { label: tr("问"), title: tr("只问会改变页面的问题"), body: tr("叫什么、做什么、访客最该做哪件事、卖什么、几点开门、在哪。每个回答对应页面上的一块，都可以先不填。"), points: [tr("最多八个问题"), tr("请求里已经说了的不再问"), tr("不填的那一块就不出现")] },
        { label: tr("拼"), title: tr("用测过的组件和配色拼出来"), body: tr("{n} 个组件、{p} 套按行业分的配色、{h} 种首屏排法。内容是你的，样子随你换。", { n: Object.keys(defs).length, p: palettes.length + LIBRARY.length, h: HERO_LAYOUTS.length }), points: [tr("配色按行业挑，也可以自己换"), tr("首屏、疏密、风格都能改"), tr("导出设计说明给 Claude、Cursor 接着做")] },
        { label: tr("查"), title: tr("先过规则，再进浏览器查"), body: tr("页面定义生成后先过规则检查，结果写在页面旁边。对比度、键盘、四个屏幕宽度要在真实浏览器里查，用“检查网页”来跑，已有的网页也能查。"), points: [tr("四个屏幕宽度"), tr("按 WCAG 2.2 实测"), tr("已有的网页也可以拿来查")] },
      ] }),
    ]),
    b.el("Band", { title: tr("同一份数据，两种做法"), intro: tr("左边是让 AI 直接生成的样子，右边是 KumiUI 按规则组装的。拖动中间的线对比。") }, [
      b.el("CompareSlider", { title: tr("AI 默认生成 和 KumiUI"), before: { label: tr("AI 默认生成"), image: img("before") }, after: { label: tr("KumiUI 组装"), image: img("after") } }),
    ]),
    b.el("Section", { title: tr("下面这些都是目录里的组件，可以直接点") }, [
      b.row(
        [5, b.el("PriceMenu", { title: tr("价目表（示例）"), groups: [{ name: tr("咖啡"), items: [{ name: tr("手冲 今日豆子"), price: "¥650", tag: tr("推荐") }, { name: tr("拿铁"), price: "¥580", note: tr("可换燕麦奶 +¥50") }, { name: tr("美式"), price: "¥480" }] }, { name: tr("点心"), items: [{ name: tr("肉桂卷"), price: "¥420" }, { name: tr("司康"), price: "¥380" }] }] })],
        [3, b.el("OpeningHours", { title: tr("营业时间（示例）"), timezone: "Asia/Tokyo", days: [tr("周一"), tr("周二"), tr("周三"), tr("周四"), tr("周五"), tr("周六"), tr("周日")].map((day, i) => (i === 1 ? { day, closed: true } : { day, open: "08:00", close: i > 4 ? "18:00" : "20:00" })) })],
        [4, b.el("ChoiceGroup", { title: tr("访客最该做哪件事"), mode: "single", layout: "cards", selected: ["visit"], options: [{ label: tr("到店里来"), detail: tr("显示营业时间和地址"), value: "visit" }, { label: tr("预约"), detail: tr("加一张预约申请表"), value: "book" }, { label: tr("来问价"), detail: tr("加一张联系表"), value: "contact" }] })],
      ),
      b.row(
        [7, b.el("ExpandGrid", { title: tr("现在能做的页面"), items: [
          { title: tr("店铺和工作室的网站"), meta: tr("对外"), caption: tr("价目、营业时间、地址、预约"), body: tr("只放你给的内容。配色和首屏按行业挑，可以换。") },
          { title: tr("订单和客户后台"), meta: tr("工作用"), caption: tr("表格、筛选、批量操作、详情"), body: tr("连上你的表格或数据库，数字按数据算，不是写死的。") },
          { title: tr("数据看板"), meta: tr("工作用"), caption: tr("指标、趋势、留存、对比"), body: tr("合计、占比、同比都核对过；数据不够时说明缺什么。") },
          { title: tr("预约、购物车、付款"), meta: tr("流程"), caption: tr("表单、步骤、确认、撤销"), body: tr("每一步都能用键盘走完，出错时告诉人下一步怎么办。") },
        ] })],
        [5, b.el("Accordion", { title: tr("常见问题"), items: [
          { q: tr("它会替我写文案吗？"), a: tr("不会。页面上的文字是你给的。没给的内容不出现，并且会告诉你还缺什么。") },
          { q: tr("我不会设计，能用吗？"), a: tr("能。配色、字号、间距都在一套规范里，配色的文字对比度事先算过。") },
          { q: tr("做好的页面能拿走吗？"), a: tr("能。可以导出页面定义、A2UI 消息，或者一份设计说明，交给 Claude Code、Cursor 接着写成代码。") },
          { q: tr("收费吗？"), a: tr("现在免费试用，价格还没有定。") },
        ] })],
      ),
    ]),
    b.el("Band", { title: tr("现在有什么") }, [
      b.el("EvidenceStrip", { title: tr("数量来自当前代码"), items: [
        { value: String(Object.keys(defs).length), label: tr("个组件，每个都在空数据、超长文字、600 行下测过"), source: src },
        { value: String(palettes.length + LIBRARY.length), label: tr("套配色，按行业分，对比度全部算过"), source: src },
        { value: String(HERO_LAYOUTS.length), label: tr("种首屏排法"), source: src },
        { value: "4", label: tr("个屏幕宽度，“检查网页”时逐个查"), source: src },
      ] }),
    ]),
    b.el("Footer", { product: "KumiUI", note: tr("核心开源（MIT）。"), columns: [] }),
  ];
  const root = b.el("Site", { product: "KumiUI", nav: [] }, kids);
  return { root, elements: b.elements, state: {} } as Spec;
}
