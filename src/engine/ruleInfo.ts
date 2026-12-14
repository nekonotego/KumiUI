/** Human-readable titles for every built-in rule (used by the Taste view to set levels). */
import { trIn } from "../i18n/ui";
const tr = trIn("editor");
export const RULE_INFO: Record<string, string> = {
  S00: tr("结构校验"), S01: tr("组件不在目录"), S02: tr("参数不符合定义"),
  L00: tr("没有 Page/Site"), L01: tr("spans 与子元素不对应"), L02: tr("一行宽度 ≠ 12"), L03: tr("一行超过 4 块"), L04: tr("块太窄"), L05: tr("Row 嵌套"), L06: tr("卡片套卡片"), L07: tr("Page 下直接放非 Row"), L08: tr("Site 下放错组件"), L09: tr("Section 内数据组件没进网格"),
  D01: tr("数据源不存在"), D02: tr("字段不存在"),
  A01: "emoji", A02: tr("营销腔"), A03: tr("感叹号"), A04: tr("指标超过 4 个"), A05: tr("折线超过 3 条"), A06: tr("多个主按钮"), A07: tr("标题/副标题过长"), A08: tr("Badge 过多"), A09: tr("多个 Alert"), A10: tr("同类块重复"), A11: tr("等宽卡片墙"), A12: tr("行数过多"),
  A13: tr("Hero 标题过长"), A14: tr("按钮带箭头"), A15: tr("破折号过多"), A16: tr("套话开头"), A17: tr("深色色带过多"), A18: tr("三张图标卡片"), A19: tr("每条功能都配图标"), A20: tr("占位引言"), A21: tr("数字横幅"), A22: tr("展示型动效过多"), A23: tr("反转句"), A24: tr("全大写"), A25: tr("01/02 编号"),
  T01: tr("禁用组件（来自你的设定）"),
};
/** structural rules can't be turned off — the page would not render correctly */
export const LOCKED_RULES = new Set(["S00", "S01", "S02", "L00", "L01", "L02", "D01", "D02"]);
