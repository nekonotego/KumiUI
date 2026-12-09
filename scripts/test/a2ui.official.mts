// @ts-nocheck
/**
 * Our A2UI output checked by Google's official A2UI core (@a2ui/web_core, protocol 1.0), not by our own code.
 *   npx tsx scripts/test/a2ui.official.mts
 * 1. kumi.a2ui-catalog.json loads with Catalog.fromJson
 * 2. every message of every example page passes the 1.0 message schema
 * 3. the official MessageProcessor applies them with our catalog: ids, references, props vs. catalog schemas
 * 4. negative controls: a wrong prop type and a missing required prop must be rejected (proves the check is strict).
 *    Note: a component type missing from the catalog is NOT an error in A2UI 1.0 (renderers show a placeholder);
 *    our importer drops it and reports it instead.
 */
import "../../src/packs";
import { Catalog, MessageProcessor, AgentToRendererMessageSchema } from "@a2ui/web_core/v1_0";
import { a2uiCatalog, toA2UI, fromA2UI } from "../../src/engine/a2ui";
import { compose } from "../../src/engine/compose";
import { samples } from "../../src/data/samples";

const catalog = Catalog.fromJson(a2uiCatalog());
const INTENTS = ["AI 助手应用", "排班日程", "团队工作台（交互动效）", "我想看看自己的钱花到哪里去了", "管客户和销售管道", "量化策略回测面板", "做一个产品官网，带价格和常见问题", "导入数据的分步页面", "看销售转化漏斗", "电商订单后台", "SaaS 订阅指标", "客服工单", "项目任务看板", "库存和补货"];
let fail = 0;
const run = (label, msgs) => {
  const schema = msgs.filter((m) => !AgentToRendererMessageSchema.safeParse(m).success).length;
  const errs = new MessageProcessor([catalog]).processMessagesWithErrors(msgs);
  return { label, schema, errs };
};
for (const intent of INTENTS) {
  const { spec } = compose(intent, samples);
  const msgs = toA2UI(spec);
  const r = run(intent, msgs);
  const back = fromA2UI(msgs);
  const ok = !r.schema && !r.errs.length && Object.keys(back.spec.elements).length === Object.keys(spec.elements).length && !back.dropped.length;
  if (!ok) fail++;
  console.log(`${ok ? "✓" : "✗"} ${intent}  组件 ${msgs[1].updateComponents.components.length}  往返 ${Object.keys(back.spec.elements).length}${r.errs.length ? "  " + JSON.stringify(r.errs[0]).slice(0, 200) : ""}`);
}
// negative controls
const { spec } = compose("电商订单后台", samples);
const bad1 = toA2UI(spec);
const table = bad1[1].updateComponents.components.find((c) => c.component === "DataTable");
table.pageSize = "twelve";
const bad2 = toA2UI(spec);
delete bad2[1].updateComponents.components.find((c) => c.component === "DataTable").columns;
for (const [label, msgs] of [["错误的属性类型（pageSize: \"twelve\"）", bad1], ["缺少必填属性（DataTable 没有 columns）", bad2]]) {
  const r = run(label, msgs);
  const rejected = r.errs.length > 0 || r.schema > 0;
  if (!rejected) fail++;
  console.log(`${rejected ? "✓ 被拒绝" : "✗ 没被拒绝"}：${label}${r.errs[0] ? "  → " + r.errs[0].error?.message?.slice(0, 120) : ""}`);
}
process.exit(fail ? 1 : 0);
