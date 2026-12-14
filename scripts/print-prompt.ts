/** npm run prompt [data.json] → the system prompt an LLM agent receives */
import "../src/packs";
import { readFileSync } from "node:fs";
import { buildSystemPrompt } from "../src/engine/prompt";
import { samples } from "../src/data/samples";
const f = process.argv[2];
console.log(buildSystemPrompt(f ? JSON.parse(readFileSync(f, "utf8")) : samples));
