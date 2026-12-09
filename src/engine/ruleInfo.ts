/** Human-readable titles for every built-in rule (used by the Taste view to set levels). */
export const RULE_INFO: Record<string, string> = {
  S00: "结构校验", S01: "组件不在目录", S02: "参数不符合定义",
  L00: "没有 Page/Site", L01: "spans 与子元素不对应", L02: "一行宽度 ≠ 12", L03: "一行超过 4 块", L04: "块太窄", L05: "Row 嵌套", L06: "卡片套卡片", L07: "Page 下直接放非 Row", L08: "Site 下放错组件", L09: "Section 内数据组件没进网格",
  D01: "数据源不存在", D02: "字段不存在",
  A01: "emoji", A02: "营销腔", A03: "感叹号", A04: "指标超过 4 个", A05: "折线超过 3 条", A06: "多个主按钮", A07: "标题/副标题过长", A08: "Badge 过多", A09: "多个 Alert", A10: "同类块重复", A11: "等宽卡片墙", A12: "行数过多",
  A13: "Hero 标题过长", A14: "按钮带箭头", A15: "破折号过多", A16: "套话开头", A17: "深色色带过多", A18: "三张图标卡片", A19: "每条功能都配图标", A20: "占位引言", A21: "数字横幅", A22: "展示型动效过多", A23: "反转句", A24: "全大写", A25: "01/02 编号",
  T01: "禁用组件（来自你的设定）",
};
/** structural rules can't be turned off — the page would not render correctly */
export const LOCKED_RULES = new Set(["S00", "S01", "S02", "L00", "L01", "L02", "D01", "D02"]);
