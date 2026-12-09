/**
 * npm run a2ui -- export "我想看钱"      → out.a2ui.jsonl   (A2UI v1.0 messages, one per line)
 * npm run a2ui -- import file.jsonl       → out.spec.json    (json-render spec; unknown components dropped)
 * npm run a2ui -- catalog                 → kumi.a2ui-catalog.json
 */
import "../src/packs";
import { loadCustomFromEnv } from "../src/custom/node";
if (typeof process !== "undefined" && process.loadEnvFile && (await import("node:fs")).existsSync(".env")) process.loadEnvFile(".env");
loadCustomFromEnv();
import { readFileSync, writeFileSync } from "node:fs";
import { a2uiCatalog, fromA2UI, toA2UI } from "../src/engine/a2ui";
import { compose } from "../src/engine/compose";
import { samples } from "../src/data/samples";

const [cmd, arg] = process.argv.slice(2);
if (cmd === "export") {
  const { spec } = compose(arg ?? "", samples);
  const msgs = toA2UI(spec);
  writeFileSync("out.a2ui.jsonl", msgs.map((m) => JSON.stringify(m)).join("\n") + "\n");
  console.log(`${msgs.length} 条消息，${(msgs[1] as any).updateComponents.components.length} 个组件 → out.a2ui.jsonl`);
} else if (cmd === "import") {
  const text = readFileSync(arg, "utf8").trim();
  const msgs = text.startsWith("[") ? JSON.parse(text) : text.split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const { spec, dropped } = fromA2UI(msgs);
  writeFileSync("out.spec.json", JSON.stringify(spec, null, 2));
  console.log(`${Object.keys(spec.elements).length} 个组件 → out.spec.json${dropped.length ? `；不在目录里、已丢弃：${dropped.join(", ")}` : ""}`);
} else if (cmd === "catalog") {
  const c = a2uiCatalog();
  writeFileSync("kumi.a2ui-catalog.json", JSON.stringify(c, null, 2));
  console.log(`${Object.keys(c.components).length} 个组件 → kumi.a2ui-catalog.json`);
} else console.log("用法: npm run a2ui -- export <意图> | import <file.jsonl> | catalog");
