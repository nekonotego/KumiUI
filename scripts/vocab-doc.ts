/** Writes docs/术语对照.md from src/engine/vocab.ts (the term → KumiUI mapping). Run: npx tsx scripts/vocab-doc.ts */
import { writeFileSync } from "node:fs";
import { TERMS, type Term } from "../src/engine/vocab";
const AREA: Record<string, string> = { look: "视觉风格", light: "光影和质感", motion: "动效", pointer: "鼠标交互", scroll: "滚动", type: "文字效果", layout: "布局", pattern: "交互模式", state: "组件状态", nav: "导航", form: "表单", layer: "弹层", feedback: "反馈提示", table: "表格" };
const how = (x: Term) => { const h = x.how; return h.kind === "use" ? `组件：${h.components.map((c) => "`" + c + "`").join("、")}` : h.kind === "style" ? `风格设置：${h.setting}` : h.kind === "builtin" ? "所有组件默认就有" : h.kind === "check" ? `检查会报：${h.rule}` : h.kind === "avoid" ? `不做${h.rule ? `（检查会报 \`${h.rule}\`）` : ""}` : "还没有"; };
const n = (k: string) => TERMS.filter((x) => x.how.kind === k).length;
let md = `# 术语对照：别人怎么叫，KumiUI 里是什么

> 由 \`npx tsx scripts/vocab-doc.ts\` 从 \`src/engine/vocab.ts\` 生成，不要手改。

人们描述界面时用的词（“便当网格”“底部面板”“磁性按钮”“撤销”），在 KumiUI 里各自对应什么：一个组件、一项风格设置、所有组件默认就有的行为，或者是故意不做的（写明原因）。

共 ${TERMS.length} 个词：${n("use")} 个有对应组件，${n("style")} 个是风格设置，${n("builtin")} 个默认就有，${n("avoid")} 个故意不做，${n("later")} 个还没有。

用在三个地方：
- **工作室的功能一步**：需求里提到某个词，对应的组件排在候选最前面。
- **MCP 的 \`explain_term\`**：编码 agent 问“bento grid 怎么做”，拿到的是组件名或不做的原因，不用自己猜。
- **这份文档**：写提示词时照着用。

`;
for (const [a, name] of Object.entries(AREA)) {
  const rows = TERMS.filter((x) => x.area === a); if (!rows.length) continue;
  md += `## ${name}\n\n| 术语 | English | 在 KumiUI 里 | 说明 |\n| --- | --- | --- | --- |\n${rows.map((x) => `| ${x.zh} | ${x.en} | ${how(x)} | ${x.note} |`).join("\n")}\n\n`;
}
writeFileSync("docs/术语对照.md", md);
console.log(`docs/术语对照.md: ${TERMS.length} terms`);
