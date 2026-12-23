/**
 * Model providers. Choose with env vars (put them in .env — see .env.example):
 *
 *   ANTHROPIC_API_KEY=sk-ant-...            → Claude is used automatically (preset "claude")
 *   KUMI_PRESET = claude | claude-fast | claude-best | openai | gemini | deepseek | qwen | openrouter | ollama | lmstudio | mock
 *   KUMI_PROVIDER / KUMI_MODEL / KUMI_BASE_URL / KUMI_API_KEY   override anything
 *
 * Every provider accepts optional images (PNG base64) for the visual self-check.
 * Anthropic calls mark the (large, stable) system prompt with cache_control so repeated calls are cheaper.
 * "mock" is a deterministic offline model for tests and demos without a key.
 */
import { trIn } from "../i18n/ui";
const tr = trIn("engine");
const trScore = trIn("editor");
/**
 * schema: ask for structured output. Anthropic → output_config.format json_schema (the reply text is JSON that
 * matches the schema); OpenAI-compatible → response_format json_schema.
 */
export type CallOpts = { images?: string[]; maxTokens?: number; schema?: { name: string; description: string; schema: Record<string, unknown> } };
export type CallModel = (system: string, user: string, opts?: CallOpts) => Promise<string>;

export interface ProviderConfig {
  provider: "anthropic" | "openai" | "gemini" | "mock";
  model: string;
  apiKey?: string;
  baseUrl?: string;
}

/** defaults only — model ids change often; override with KUMI_MODEL */
export const PRESETS: Record<string, ProviderConfig> = {
  claude: { provider: "anthropic", model: "claude-sonnet-5-5" },
  "claude-fast": { provider: "anthropic", model: "claude-haiku-5-5" },
  "claude-best": { provider: "anthropic", model: "claude-opus-5-5" },
  openai: { provider: "openai", model: "gpt-5-mini", baseUrl: "https://api.openai.com/v1" },
  gemini: { provider: "gemini", model: "gemini-2.5-flash" },
  deepseek: { provider: "openai", model: "deepseek-chat", baseUrl: "https://api.deepseek.com/v1" },
  qwen: { provider: "openai", model: "qwen-plus", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1" },
  openrouter: { provider: "openai", model: "anthropic/claude-sonnet-5.5", baseUrl: "https://openrouter.ai/api/v1" },
  ollama: { provider: "openai", model: "qwen3:14b", baseUrl: "http://localhost:11434/v1", apiKey: "ollama" },
  lmstudio: { provider: "openai", model: "local-model", baseUrl: "http://localhost:1234/v1", apiKey: "lm-studio" },
  mock: { provider: "mock", model: "kumi-mock" },
};

export function fromEnv(env: Record<string, string | undefined>): ProviderConfig | undefined {
  const preset = env.KUMI_PRESET ? PRESETS[env.KUMI_PRESET] : env.ANTHROPIC_API_KEY ? PRESETS.claude : undefined;
  const provider = (env.KUMI_PROVIDER as ProviderConfig["provider"]) ?? preset?.provider ?? (env.OPENAI_API_KEY ? "openai" : env.GEMINI_API_KEY ? "gemini" : undefined);
  if (!provider) return undefined;
  const def = preset ?? Object.values(PRESETS).find((p) => p.provider === provider)!;
  const fallbackKey = provider === "anthropic" ? env.ANTHROPIC_API_KEY : provider === "openai" ? env.OPENAI_API_KEY : provider === "gemini" ? env.GEMINI_API_KEY : "mock";
  return { provider, model: env.KUMI_MODEL ?? def.model, baseUrl: env.KUMI_BASE_URL ?? def.baseUrl, apiKey: env.KUMI_API_KEY ?? fallbackKey ?? def.apiKey };
}

export const describeConfig = (c?: ProviderConfig) => (c ? `${c.provider}/${c.model}` : null);

export function makeCallModel(cfg: ProviderConfig): CallModel {
  if (cfg.provider === "mock") return mockModel;
  return async (system, user, opts = {}) => {
    const images = opts.images ?? [];
    const maxTokens = opts.maxTokens ?? 8000;
    if (cfg.provider === "anthropic") {
      if (!cfg.apiKey) throw new Error(tr("缺少 ANTHROPIC_API_KEY"));
      const content = [...images.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/png", data } })), { type: "text", text: user }];
      const res = await fetch(`${cfg.baseUrl ?? "https://api.anthropic.com"}/v1/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({
          model: cfg.model,
          max_tokens: maxTokens,
          system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
          messages: [{ role: "user", content }],
          // structured output: the API constrains the reply to this JSON Schema (all current models)
          ...(opts.schema ? { output_config: { format: { type: "json_schema", schema: opts.schema.schema } } } : {}),
        }),
      });
      if (!res.ok) throw new Error(`Anthropic ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const j: any = await res.json();
      return j.content.map((c: any) => (c.type === "text" ? c.text : "")).join("");
    }
    if (cfg.provider === "openai") {
      const content = images.length ? [{ type: "text", text: user }, ...images.map((d) => ({ type: "image_url", image_url: { url: `data:image/png;base64,${d}` } }))] : user;
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey ?? ""}` },
        body: JSON.stringify({ model: cfg.model, max_tokens: maxTokens, messages: [{ role: "system", content: system }, { role: "user", content }], temperature: 0.4, ...(opts.schema ? { response_format: { type: "json_schema", json_schema: { name: opts.schema.name, schema: opts.schema.schema } } } : {}) }),
      });
      if (!res.ok) throw new Error(`OpenAI-compatible ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const j: any = await res.json();
      return j.choices?.[0]?.message?.content ?? "";
    }
    const parts = [...images.map((d) => ({ inline_data: { mime_type: "image/png", data: d } })), { text: user }];
    const res = await fetch(`${cfg.baseUrl ?? "https://generativelanguage.googleapis.com/v1beta"}/models/${cfg.model}:generateContent?key=${cfg.apiKey ?? ""}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts }], generationConfig: { maxOutputTokens: maxTokens } }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const j: any = await res.json();
    return j.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? "").join("") ?? "";
  };
}

/* ───────────────────────── mock model ─────────────────────────
 * Deterministic, offline. Understands the three task envelopes this repo sends:
 *   page generation (DRAFT: …)       → returns the draft + one block for each missing item
 *   EDIT_BLOCK                       → applies simple "标题改成X / 每页N条 / 宽度" style instructions
 *   CRITIQUE                         → returns one plausible issue with a props fix
 */
// i18n-skip-next (the labels score.ts reports, read back from the prompt)
const MISSING_TO_TYPE: Record<string, string> = { 上传: "Upload", "价格/方案选择": "PlanPicker", 常见问题: "Accordion", 看板: "Kanban", 趋势图: "LineChart", 明细表: "DataTable", 步骤条: "Stepper", 标签页: "TabBar", 封面轮播: "CoverFlow", "搜索/命令面板": "CommandMenu", 日期范围: "AxDateRange" };

/** Cloudflare's own models, reached through the Worker's `AI` binding: no key to hold, the account's daily allowance.
 *  The model is one of the few that take a JSON schema (JSON mode); it is not promised to meet it, and says so by
 *  throwing ("JSON Mode couldn't be met"), which callers already treat like any failed model call. */
export const WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
export type AiBinding = { run(model: string, input: Record<string, unknown>): Promise<unknown> };
export const isAiBinding = (x: unknown): x is AiBinding => !!x && typeof (x as AiBinding).run === "function";
export function workersAiModel(ai: AiBinding): CallModel {
  return async (system, user, opts = {}) => {
    const r = (await ai.run(WORKERS_AI_MODEL, {
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      max_tokens: Math.min(opts.maxTokens ?? 2000, 4000), temperature: 0.4,
      ...(opts.schema ? { response_format: { type: "json_schema", json_schema: opts.schema.schema } } : {}),
    })) as { response?: unknown } | null;
    const out = r?.response;
    if (out == null || out === "") throw new Error("Workers AI returned nothing");
    // with a schema the answer arrives as an object; every other provider hands back text
    return typeof out === "string" ? out : JSON.stringify(out);
  };
}

export const mockModel: CallModel = async (_system, user) => {
  const between = (a: string, b?: string) => {
    const i = user.indexOf(a);
    if (i < 0) return "";
    const rest = user.slice(i + a.length);
    const j = b ? rest.indexOf(b) : -1;
    return (j >= 0 ? rest.slice(0, j) : rest).trim();
  };
  // a design plan: the first palette and type voice offered, sections in the order listed, every second one tinted
  if (user.includes("DESIGN PLAN REQUEST")) {
    const first = (label: string) => user.split(label)[1]?.trim().split(" ")[0] ?? "";
    const order = (user.match(/SECTIONS THIS PAGE WILL HAVE: ([^\n]+)/)?.[1] ?? "").split(", ").filter((x) => /^(photos|offers|team|visit|contact)$/.test(x));
    const style = user.match(/STYLES[^\n]*\n([a-z0-9-]+):/)?.[1];
    return JSON.stringify({ ...(style ? { style } : {}), palette: first("PALETTES:"), type: first("TYPE VOICES:"), hero: "editorial", order, tone: Object.fromEntries(order.map((x, i) => [x, i % 2 ? "tint" : "plain"])), look: { offers: "large", team: "names", visit: "split" }, motion: "standard", density: "comfortable", why: "mock" });
  }
  if (user.includes("EDIT_BLOCK")) {
    const props = JSON.parse(between("CURRENT_PROPS:", "INSTRUCTION:") || "{}");
    const ins = between("INSTRUCTION:", "\n") || between("INSTRUCTION:");
    const title = ins.match(/(?:标题|title)[^\S\n]*(?:改成|改为|=|:)\s*[「"“]?([^」"”\n]+)/i)?.[1];
    if (title && "title" in props) props.title = title.trim();
    const page = ins.match(/每页\s*(\d+)/)?.[1];
    if (page && "pageSize" in props) props.pageSize = Number(page);
    if (/去掉|删除/.test(ins) && /搜索/.test(ins) && "search" in props) props.search = false;
    if (!title && !page && "title" in props) props.title = `${props.title}`;
    return JSON.stringify(props);
  }
  if (user.includes("CRITIQUE")) {
    const spec = JSON.parse(between("SPEC:") || "{}");
    const t = Object.entries<any>(spec.elements ?? {}).find(([, e]) => e.type === "DataTable");
    return JSON.stringify({
      summary: tr("整体层级清楚；明细表一屏放不下，页面偏长。"),
      issues: t ? [{ at: t[0], problem: tr("明细表每页行数偏多，首屏看不到底部"), fix: { pageSize: 8 } }] : [],
    });
  }
  const draftText = between("DRAFT:");
  const draft = draftText ? JSON.parse(draftText) : null;
  if (!draft) return JSON.stringify({ root: "p", elements: { p: { type: "Page", props: { title: tr("页面") }, children: [] } } });
  const missing = (user.match(/missing: ([^\n]+)/)?.[1] ?? "").split(/,\s*/).filter(Boolean);
  const { defaultProps } = await import("../editor/defaults");
  const { samples } = await import("../data/samples");
  const host = Object.entries<any>(draft.elements).find(([, e]) => e.type === "Page" || e.type === "Section");
  missing.forEach((m, i) => {
    // score.ts gives the missing items in the reader's language; the table is keyed by the Chinese source
    const type = MISSING_TO_TYPE[m] ?? MISSING_TO_TYPE[Object.keys(MISSING_TO_TYPE).find((k) => trScore(k) === m) ?? ""];
    if (!type || !host) return;
    const k = `mock-${type.toLowerCase()}-${i}`;
    draft.elements[k] = { type, props: defaultProps(type, samples), children: [] };
    draft.elements[`${k}-row`] = { type: "Row", props: { spans: [12] }, children: [k] };
    host[1].children.push(`${k}-row`);
  });
  return JSON.stringify(draft);
};
