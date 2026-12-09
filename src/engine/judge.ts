/** Rules-only evaluation that runs anywhere (browser, server, MCP) with no model call. */
import { lint } from "./lint";
import { withData, type Spec } from "./spec";
import { checkPalette, type Palette } from "../theme/palettes";
import { ruleScores, verdictOf, type CriterionId } from "./evaluator";
import type { Row } from "./infer";

export interface QuickVerdict { verdict: "keep" | "reject"; weakest: CriterionId[]; scores: Record<CriterionId, number> }

export function judgeLocal(spec: Spec, intent: string, palette?: Palette, datasets?: Record<string, Row[]>, cal?: { weights?: Partial<Record<CriterionId, number>>; threshold?: number }): QuickVerdict {
  const full = datasets ? withData(spec, datasets) : spec;
  const { scores } = ruleScores(spec, { issues: lint(full, datasets), paletteProblems: palette ? checkPalette(palette) : [] });
  return { ...verdictOf(scores, cal?.weights, cal?.threshold), scores };
}

export const CRIT_NAME: Record<CriterionId, string> = { hierarchy: "主次", density: "疏密", palette: "配色", copy: "文案", fit: "组件", aiTell: "AI 味", a11y: "无障碍", data: "数据" };
