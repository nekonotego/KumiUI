/** Node side (server, MCP, scripts): read the manifest only; rendering happens in the browser. */
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { registerCustom } from "./register";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

export function loadCustomFromEnv(env: Record<string, string | undefined> = process.env): string[] {
  const dir = env.KUMI_COMPONENTS;
  if (!dir) return [];
  const f = join(resolve(dir), "kumi.components.json");
  if (!existsSync(f)) {
    console.warn(tr("KUMI_COMPONENTS={dir} 里没有 kumi.components.json，先运行 npm run index-components -- {dir}", { dir }));
    return [];
  }
  return registerCustom(JSON.parse(readFileSync(f, "utf8")));
}
