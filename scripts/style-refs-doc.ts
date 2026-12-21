/** Writes docs/风格参考.md from src/theme/styleRefs.ts and src/theme/styles.ts: every named style, what it looks like,
 *  how it is made, its guard, the sites that use it, the sources, and the pack that implements it. `npx tsx scripts/style-refs-doc.ts` */
import { writeFileSync } from "node:fs";
import { STYLE_REFS, FAMILY_NAMES, REF_SOURCES, MOTION_LIBRARIES, type StyleFamily } from "../src/theme/styleRefs";
import { STYLES } from "../src/theme/styles";
const fams = Object.keys(FAMILY_NAMES) as StyleFamily[];
const lines = [
  "# 风格参考（Style reference）", "",
  `网上成体系的网站风格，共 ${STYLE_REFS.length} 种，其中 ${STYLE_REFS.filter((r) => r.pack).length} 种已经做成风格包（共 ${STYLES.length} 个包）。每种写明看起来怎样、CSS 怎么做、给模型的提示词、对谁不友好以及包里怎么防、哪些真实网站在用、出处。`,
  "描述是我们自己写的；出处供人继续查。由 `npx tsx scripts/style-refs-doc.ts` 从 `src/theme/styleRefs.ts` 生成，不要手改。", "",
  "## 主要来源", "", ...REF_SOURCES.map((s) => `- [${s.name}](${s.url})`), "",
];
for (const f of fams) {
  lines.push(`## ${FAMILY_NAMES[f]}`, "");
  for (const r of STYLE_REFS.filter((x) => x.family === f)) {
    const pack = r.pack ? STYLES.find((s) => s.id === r.pack) : undefined;
    lines.push(`### ${r.zh} · ${r.en}${pack ? `（风格包 \`${pack.id}\`）` : ""}`, "",
      `- 看起来：${r.looks}`, `- 做法：${r.css}`, `- 提示词：${r.prompt}`,
      ...(r.caveat ? [`- 注意：${r.caveat}`] : []), ...(r.seenOn?.length ? [`- 在用的网站（据所列目录，未逐个核实）：${r.seenOn.join("、")}`] : []),
      ...(pack ? [`- 包里的做法：${pack.recipe}`] : []),
      `- 出处：${r.sources.map((u) => (u.startsWith("http") ? `<${u}>` : u)).join("；")}`, "");
  }
}
lines.push("## 动效和组件库（取了什么）", "", ...MOTION_LIBRARIES.map((m) => `- [${m.name}](${m.url})：${m.what}。取：${m.take}。`), "");
writeFileSync("docs/风格参考.md", lines.join("\n"));
console.log("docs/风格参考.md:", STYLE_REFS.length, "styles");
