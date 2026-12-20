/**
 * The home page below the ask box is itself a KumiUI page: a spec made of catalog components, drawn by the same
 * renderer, palette and motion as any page a customer gets. If these components were not good enough for our own
 * front door they would not be good enough for anyone's.
 */
import { SpecBuilder, type Spec } from "../engine/spec";
import { UI_LANG, trIn } from "../i18n/ui";
const tr = trIn("views");

export function homeSpec(): Spec {
  const b = new SpecBuilder();
  const img = (n: string) => "./compare/" + n + (UI_LANG === "zh" ? "" : "." + (UI_LANG === "es" ? "en" : UI_LANG)) + ".webp";
  const kids = [
    b.el("Band", { title: tr("同一份数据，两种做法"), intro: tr("左边是让 AI 直接生成的样子，右边是 KumiUI 按规则组装的。拖动中间的线对比。") }, [
      b.el("CompareSlider", { title: tr("AI 默认生成 和 KumiUI"), before: { label: tr("AI 默认生成"), image: img("before") }, after: { label: tr("KumiUI 组装"), image: img("after") } }),
    ]),
    b.el("Section", {}, [b.row([12, b.el("Accordion", { title: tr("常见问题"), items: [
          { q: tr("它会替我写文案吗？"), a: tr("不会。页面上的文字是你给的。没给的内容不出现，并且会告诉你还缺什么。") },
          { q: tr("我不会设计，能用吗？"), a: tr("能。配色、字号、间距都在一套规范里，配色的文字对比度事先算过。") },
          { q: tr("做好的页面能拿走吗？"), a: tr("能。对外的网站可以下载成一个 HTML 文件，样式、字体和照片都在里面，放到任何网站空间就能打开。也可以导出页面定义、A2UI 消息，或者一份设计说明，交给 Claude Code、Cursor 接着写成代码。") },
          { q: tr("收费吗？"), a: tr("现在免费试用，价格还没有定。") },
        ] })])]),
    // no "what is here today" band of big counts: a big number over a small label is the hero-metric template every
    // generated page has (Impeccable's craft floor bans it). The counts live where they mean something: the gallery.
    b.el("Footer", { product: "KumiUI", note: tr("核心开源（MIT）。"), columns: [] }),
  ];
  const root = b.el("Site", { product: "KumiUI", nav: [] }, kids);
  return { root, elements: b.elements, state: {} } as Spec;
}
