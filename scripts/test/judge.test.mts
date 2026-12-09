// @ts-nocheck
/** The model judge's wire format, against a fake Anthropic endpoint (no key, no network). npx tsx scripts/test/judge.test.mts */
import "../../src/packs";
import { createServer } from "node:http";
import { makeCallModel } from "../../src/engine/providers";
import { evaluate } from "../../src/engine/evaluator";
import { compose } from "../../src/engine/compose";
import { lint } from "../../src/engine/lint";
import { samples } from "../../src/data/samples";
import { withData } from "../../src/engine/spec";
let seen;
const srv = createServer((req, res) => {
  let b = "";
  req.on("data", (d) => (b += d));
  req.on("end", () => {
    seen = JSON.parse(b);
    res.setHeader("content-type", "application/json");
    // evidence deliberately contains "straight quotes" — the thing that broke free-text JSON
    const out = { scores: { hierarchy: 4, density: 2, palette: 5, copy: 3, fit: 4, aiTell: 4, a11y: 5, data: 5 }, evidence: { hierarchy: [], density: ['十几个区块挤在一屏，"渠道"和"商品"两块重复'], palette: [], copy: ['标题 "工作台" 太空泛'], fit: [], aiTell: [], a11y: [], data: [] }, strengths: ["订单表放在筛选正下方，主角清楚"], verdict: "reject" };
    res.end(JSON.stringify({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(out) }] }));
  });
}).listen(7811);
const call = makeCallModel({ provider: "anthropic", apiKey: "test", model: "claude-sonnet-5-5", baseUrl: "http://127.0.0.1:7811" });
const { spec } = compose("电商订单后台", samples);
const ev = await evaluate(spec, "电商订单后台", { issues: lint(withData(spec, samples), samples) }, call);
const ok = (c, m) => { console.log(`${c ? "✓" : "✗"} ${m}`); if (!c) process.exitCode = 1; };
ok(seen.output_config?.format?.type === "json_schema" && !seen.tool_choice, "请求用 output_config.format（不用 tool_choice，新模型不支持强制工具）");
const sch = seen.output_config.format.schema;
ok(sch.properties.scores.required.length === 8 && sch.additionalProperties === false && sch.properties.evidence.additionalProperties === false, "严格 schema：8 项必填、对象封闭");
ok(ev.by === "rules+llm", `解析成功（含英文双引号的证据也没问题）${ev.error ? "：" + ev.error : ""}`);
ok(ev.strengths?.[0]?.includes("订单表") === true, "做得好的地方被收下");
ok(!!ev.exemplars, "好页面样本检查结果随评审返回");
ok(ev.verdict === "reject" && ev.scores.density === 2, `模型降分生效：density ${ev.scores.density}，结论 ${ev.verdict}`);
ok(ev.evidence.density?.some((x) => x.includes("渠道")), "证据保留");
srv.close();
