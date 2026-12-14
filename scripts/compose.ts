/**
 * npm run compose -- "我想看钱和客户" [data.json]
 * data.json: { "datasetName": [ {row}, ... ], ... }   (defaults to built-in samples)
 * Prints the composed spec (without data) and the lint report.
 */
import "../src/packs";
import { loadCustomFromEnv } from "../src/custom/node";
if (typeof process !== "undefined" && process.loadEnvFile && (await import("node:fs")).existsSync(".env")) process.loadEnvFile(".env");
loadCustomFromEnv();
import { readFileSync, writeFileSync } from "node:fs";
import { compose } from "../src/engine/compose";
import { lint, formatIssues } from "../src/engine/lint";
import { samples } from "../src/data/samples";

const [intent = "", file] = process.argv.slice(2);
const data = file ? JSON.parse(readFileSync(file, "utf8")) : samples;
const { spec, used, skipped } = compose(intent, data);
const out = { ...spec, state: { ...spec.state, data: undefined } };
writeFileSync("out.spec.json", JSON.stringify(out, null, 2));
console.log("选用：", used, "\n跳过：", skipped);
console.log(`元素 ${Object.keys(spec.elements).length} 个 → out.spec.json`);
console.log(formatIssues(lint(spec, data)));
