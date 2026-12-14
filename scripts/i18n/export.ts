/** Writes the full wording of one base language (default en) as one locale JSON: the source for a new translation. */
import { writeFileSync } from "node:fs";
import * as A from "../../src/check/page/assets";
import * as F from "../../src/check/page/fix-assets";
import { BIZ_MSG } from "../../src/check/page/industry";
import { BATCH, PANEL, PROMPT, REPORT } from "../../src/check/i18n/base";
const l = (process.argv[2] ?? "en") as "en" | "zh" | "ja", out = process.argv[3] ?? `/tmp/i18n-${l}.json`;
const b = { report: (REPORT as any)[l], prompt: (PROMPT as any)[l], panel: (PANEL as any)[l], batch: (BATCH as any)[l],
  msg: { ...BIZ_MSG[l], ...A.MSG[l] }, axeName: A.AXE_NAME[l], axeFix: A.AXE_FIX[l], words: F.WORDS[l], done: F.DONE[l], person: F.NEEDS_PERSON[l] };
writeFileSync(out, JSON.stringify(b, null, 1));
console.log(out, Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Object.keys(v ?? {}).length])));
