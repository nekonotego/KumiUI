/** npm run lint:ui -- path/to/spec.json [data.json]   → exit 1 on errors */
import "../src/packs";
import { readFileSync } from "node:fs";
import { lint, formatIssues } from "../src/engine/lint";
import { samples } from "../src/data/samples";

const [file, dataFile] = process.argv.slice(2);
if (!file) { console.error("用法: npm run lint:ui -- spec.json [data.json]"); process.exit(2); }
const spec = JSON.parse(readFileSync(file, "utf8"));
const data = dataFile ? JSON.parse(readFileSync(dataFile, "utf8")) : samples;
const issues = lint(spec, data);
console.log(formatIssues(issues));
process.exit(issues.some((i) => i.severity === "error") ? 1 : 0);
