/**
 * KumiUI's side of the comparison: the same kinds of page, made from a one-line request each, rendered on the bench
 * (scripts/adv/lab.html) with the palette the app would pick. Prints "<group>\t<label>\t<url>" lines for check-pages.mts.
 *   npx tsx scripts/cmp/kumi-pages.mts > kumi.tsv
 */
import "../../src/packs";
import "../../src/theme/library";
import { compose } from "../../src/engine/compose";
import { samples } from "../../src/data/samples";
import { choosePalette } from "../../src/theme/palettes";
import { encodeShare } from "../../src/lib/share";
import { walk } from "../../src/engine/spec";

const REQUESTS: [string, string][] = [
  ["shop", "一家牙科诊所的官网，要有医生介绍、价目和预约"],
  ["shop", "瑜伽教室的官网，有课程表和价格"],
  ["shop", "街头小吃店的网站，菜单和营业时间"],
  ["shop", "咖啡馆官网，菜单、营业时间、地址"],
  ["shop", "餐厅官网，菜单和订位"],
  ["shop", "法式餐厅的官网，营业时间和订位"],
  ["landing", "企业 ERP 软件的产品落地页，免费试用"],
  ["landing", "数据分析服务的介绍页"],
  ["landing", "SaaS 产品落地页，功能介绍和价格"],
  ["dashboard", "网店的后台：订单、销售报表"],
  ["dashboard", "理发店的预约管理后台"],
  ["dashboard", "小额贷款的后台：申请列表和审批"],
];
let i = 0;
for (const [group, req] of REQUESTS) {
  const r = compose(req, samples as any);
  const site = [...walk(r.spec)].some(([, e]) => e.type === "Site");
  const pal = choosePalette(site ? "marketing" : "tool", req);
  const code = await encodeShare({ spec: r.spec, intent: req, palette: null, title: req });
  console.log(`${group}\tkumi-${group}-${++i}\thttp://127.0.0.1:5180/lab.html#${code.replace(/^#/, "")}&pal=${pal.id}&sur=app`);
}
