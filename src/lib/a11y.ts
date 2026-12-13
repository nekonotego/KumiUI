/**
 * 无障碍检查: real WCAG 2.2 A/AA checks with axe-core, run on the rendered page in the browser.
 * AI-built sites fail these routinely; components here are built to pass, and this proves it on the actual page
 * (including the palette the user picked and the copy they typed).
 */
import { trIn } from "../i18n/ui";
const tr = trIn("data");

export interface A11yIssue {
  id: string;
  impact: "minor" | "moderate" | "serious" | "critical" | null;
  help: string;
  url: string;
  count: number;
  blocks: string[]; // editor block keys (when run inside the editor canvas)
  sample?: string;
}

const ZH: Record<string, string> = {
  "color-contrast": tr("文字和背景的对比度不够"),
  "button-name": tr("按钮没有可读的名称（只有图标时要加 aria-label）"),
  "link-name": tr("链接没有可读的文字"),
  "image-alt": tr("图片缺少替代文字"),
  label: tr("表单输入框没有标签"),
  "aria-allowed-attr": tr("使用了这个元素不允许的 ARIA 属性"),
  "aria-required-children": tr("ARIA 角色缺少必须的子元素"),
  "aria-required-parent": tr("ARIA 角色不在要求的父元素里"),
  "heading-order": tr("标题层级跳级（例如 h1 直接到 h3）"),
  "nested-interactive": tr("可点击元素里又套了可点击元素"),
  "scrollable-region-focusable": tr("可滚动区域无法用键盘聚焦"),
  "select-name": tr("下拉框没有标签"),
  "list": tr("列表结构不正确（ul/ol 里只能放 li）"),
  "listitem": tr("li 没有放在 ul/ol 里"),
  "region": tr("内容没有放在地标区域里（main / nav 等）"),
  "landmark-one-main": tr("页面没有 main 区域"),
  "page-has-heading-one": tr("页面没有一级标题"),
  "svg-img-alt": tr("作为图片的 SVG 缺少替代文字"),
  "aria-hidden-focus": tr("被隐藏（aria-hidden）的区域里还有可聚焦元素"),
  "target-size": tr("可点击区域太小（小于 24×24 像素）"),
};

export async function runA11y(root: HTMLElement): Promise<A11yIssue[]> {
  const axe = (await import("axe-core")).default;
  const r = await axe.run(root, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    resultTypes: ["violations"],
  });
  return r.violations.map((v) => ({
    id: v.id,
    impact: (v.impact ?? null) as A11yIssue["impact"],
    help: ZH[v.id] ?? v.help,
    url: v.helpUrl,
    count: v.nodes.length,
    blocks: [...new Set(v.nodes.map((n) => (document.querySelector(String(n.target[0])) as HTMLElement | null)?.closest<HTMLElement>("[data-k]")?.dataset.k).filter((x): x is string => !!x))],
    sample: v.nodes[0]?.html?.slice(0, 120),
  })).sort((a, b) => rank(b.impact) - rank(a.impact));
}
const rank = (i: A11yIssue["impact"]) => ({ critical: 4, serious: 3, moderate: 2, minor: 1 })[i ?? "minor"] ?? 0;
