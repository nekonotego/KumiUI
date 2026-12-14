/**
 * Rules first, model second (see src/engine/pipeline.ts).
 *
 *   npm run agent -- "做一个记账加客户的面板，要能上传" [data.json] [--force-llm] [--threshold 80]
 *
 * Model: KUMI_PRESET=claude|deepseek|qwen|ollama|openai|gemini|openrouter|lmstudio
 *        or KUMI_PROVIDER + KUMI_MODEL + KUMI_BASE_URL + KUMI_API_KEY  (see src/engine/providers.ts)
 * Without any key it still works: rules only.
 *        --taste kumi.taste.json  applies your settings exported from the playground (设定 → 导出)
 */
import "../src/packs";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { DEFAULT_TASTE } from "../src/taste/taste";

// .env (ANTHROPIC_API_KEY etc.) — Node 22 built-in loader
if (existsSync(".env")) process.loadEnvFile(".env");
import { generate } from "../src/engine/pipeline";
import { fromEnv, makeCallModel } from "../src/engine/providers";
import { samples } from "../src/data/samples";

const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const pos = args.filter((a, i) => !a.startsWith("--") && !["--threshold", "--taste"].includes(args[i - 1] ?? ""));
const taste = opt("--taste") ? { ...DEFAULT_TASTE, ...JSON.parse(readFileSync(opt("--taste")!, "utf8")) } : undefined;
const [intent = "", file] = pos;
const data = file ? JSON.parse(readFileSync(file, "utf8")) : samples;
const cfg = fromEnv(process.env);

const r = await generate(intent, data, {
  callModel: cfg ? makeCallModel(cfg) : undefined,
  threshold: opt("--threshold") ? Number(opt("--threshold")) : undefined,
  forceLLM: flag("--force-llm"),
  taste,
});
console.log(r.log.join("\n"));
console.log(`路径：${r.path}${cfg ? `（模型 ${cfg.provider}/${cfg.model}）` : "（未配置模型）"}`);
writeFileSync("out.spec.json", JSON.stringify({ ...r.spec, state: { ...r.spec.state, data: undefined } }, null, 2));
console.log("→ out.spec.json");
