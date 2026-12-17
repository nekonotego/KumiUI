import { Fragment, useMemo, useState } from "react";
import { useStateBinding } from "@json-render/react";
import { aggregate, fmt, isDateLike, matchWhere, txt, type Agg, type Format, type Where } from "../lib/data";
import { Empty, Frame, useRows } from "./shared";
import { AnimatedNumber } from "./motion";
import { metricById, metricForLabel } from "../engine/metrics";
import { UI_LANG, trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P };
const PERIOD_LABEL: Record<string, string> = { "7d": tr("7天"), "30d": tr("30天"), "90d": tr("90天"), ytd: tr("今年"), all: tr("全部") };

export function FilterBar({ props }: Ctx<{ periods?: string[] | null; search?: boolean | null; placeholder?: string | null }>) {
  const [period, setPeriod] = useStateBinding<string>("/ui/period");
  const [query, setQuery] = useStateBinding<string>("/ui/query");
  const periods = props.periods ?? [];
  const active = period ?? "all";
  return (
    <div className="k-filter">
      {periods.length ? (
        <div className="k-seg" role="group">
          {periods.map((p, _i) => (
            <button key={`${p}-${_i}`} aria-pressed={p === active} onClick={() => setPeriod(p)}>
              {PERIOD_LABEL[p] ?? p}
            </button>
          ))}
        </div>
      ) : (
        <span />
      )}
      {props.search ? (
        <input className="k-search" type="search" aria-label={props.placeholder ?? tr("搜索")} value={query ?? ""} placeholder={props.placeholder ?? tr("搜索")} onChange={(e) => setQuery(e.target.value)} />
      ) : null}
    </div>
  );
}

type StatItem = { label: string; field?: string | null; agg: Agg; format: Format; where?: Where | null; tone?: "auto" | "plain" | null };
export function StatGroup({ props }: Ctx<{ source: string; currency?: string | null; items: StatItem[] }>) {
  const { rows, dateField } = useRows(props.source);
  // trend per item: 12 weekly buckets ending at the latest date, plus last 30 days vs the 30 before
  const trends = useMemo(() => {
    if (!dateField || rows.length < 20) return null;
    const t = (r: (typeof rows)[number]) => Date.parse(String(r[dateField]));
    const end = Math.max(...rows.map(t).filter(Number.isFinite));
    if (!Number.isFinite(end)) return null;
    const W = 7 * 864e5;
    return props.items.map((it) => {
      if (!["sum", "count", "sumPositive", "sumNegative"].includes(it.agg)) return null;
      const rs = rows.filter((r) => matchWhere(r, it.where));
      const spark = Array.from({ length: 12 }, (_, i) => {
        const a = end - (12 - i) * W;
        return aggregate(rs.filter((r) => t(r) > a && t(r) <= a + W), it.field ?? undefined, it.agg);
      });
      const cur = aggregate(rs.filter((r) => t(r) > end - 30 * 864e5), it.field ?? undefined, it.agg);
      const prev = aggregate(rs.filter((r) => t(r) > end - 60 * 864e5 && t(r) <= end - 30 * 864e5), it.field ?? undefined, it.agg);
      const delta = prev ? (Math.abs(cur) - Math.abs(prev)) / Math.abs(prev) : null;
      return { spark, delta };
    });
  }, [rows, dateField, props.items]);
  // the lead layout (first number bigger) only for a handful of numbers; more than four simply wrap
  const lead = props.items.length >= 3 && props.items.length <= 4;
  return (
    <section className="k-frame">
      <div className="k-stats" data-lead={lead || undefined} style={lead ? { gridTemplateColumns: `1.5fr repeat(${props.items.length - 1}, minmax(0, 1fr))` } : undefined}>
        {props.items.map((it, i) => {
          const v = it.agg === "share" ? (rows.length ? rows.filter((r) => matchWhere(r, it.where)).length / rows.length : NaN) : aggregate(rows.filter((r) => matchWhere(r, it.where)), it.field, it.agg);
          const def = (metricById((it as any).metric) ?? metricForLabel(it.label))?.define;
          const tone = it.tone === "auto" && Number.isFinite(v) ? (v > 0 ? "k-pos" : v < 0 ? "k-neg" : "") : "";
          const trend = trends?.[i];
          const sp = trend?.spark.map(Math.abs);
          const max = sp ? Math.max(...sp, 0) : 0;
          return (
            <div className="k-stat" key={`${it.label}-${i}`}>
              <div className="k-stat-label">
                {it.label}
                {def ? (
                  <span className="k-def" tabIndex={0} aria-label={tr("口径：{def}", { def })}>
                    ?<span role="tooltip">{def}</span>
                  </span>
                ) : null}
              </div>
              <div className={`k-stat-value num ${tone}`}>
                <AnimatedNumber value={v} format={(n) => fmt(it.format === "integer" ? Math.round(n) : n, it.format, props.currency ?? undefined)} />
              </div>
              {trend ? (
                <div className="k-stat-foot">
                  {trend.delta !== null && Number.isFinite(trend.delta) ? (
                    <span className="k-stat-delta num" data-dir={trend.delta > 0.005 ? "up" : trend.delta < -0.005 ? "down" : undefined} data-inverse={/支出|退款|流失|成本|费用|未关闭|紧急|churn|cost|refund|spend|expense|outstanding|\bopen\b|urgent|支出|返金|解約|費用|未完了|緊急/i.test(it.label) || undefined}>
                      {trend.delta > 0.005 ? "▲" : trend.delta < -0.005 ? "▼" : "–"} {Math.abs(trend.delta * 100).toFixed(1)}%<small> {tr("近 30 天")}</small>
                    </span>
                  ) : (
                    <span />
                  )}
                  {max > 0 ? (
                    <svg className="k-stat-spark" viewBox="0 0 66 20" preserveAspectRatio="none" aria-hidden>
                      {sp!.map((x, j) => (
                        <rect key={j} x={j * 5.5} y={20 - (x / max) * 18 - 1} width="3.6" height={(x / max) * 18 + 1} rx="1" />
                      ))}
                    </svg>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function BarList({
  props,
}: Ctx<{ title: string; source: string; category: string; value?: string | null; agg: "sum" | "count" | "avg"; where?: Where | null; absolute?: boolean | null; format?: Format | null; currency?: string | null; limit?: number | null }>) {
  const { rows } = useRows(props.source);
  const items = useMemo(() => {
    const groups = new Map<string, typeof rows>();
    rows.filter((r) => matchWhere(r, props.where)).forEach((r) => {
      const k = txt(r[props.category], tr("其他"));
      groups.set(k, [...(groups.get(k) ?? []), r]);
    });
    const list = [...groups].map(([k, rs]) => {
      const v = aggregate(rs, props.value, props.agg);
      return { k, v: props.absolute ? Math.abs(v) : v };
    });
    list.sort((a, b) => b.v - a.v);
    return list.slice(0, props.limit ?? 8);
  }, [rows, props]);
  const total = items.reduce((s, x) => s + x.v, 0);
  const max = Math.max(...items.map((x) => x.v), 0);
  return (
    <Frame title={props.title}>
      {items.length ? (
        <div className="k-bars">
          {items.map((x, _i) => (
            <div key={`${x.k}-${_i}`}>
              <div className="k-bar-top">
                <span>{x.k}</span>
                <span>
                  <span className="num">{fmt(x.v, props.format ?? (props.agg === "count" ? "integer" : "number"), props.currency ?? undefined)}</span>
                  {props.format !== "percent" ? <span className="k-bar-share num">{total ? Math.round((x.v / total) * 100) : 0}%</span> : null}
                </span>
              </div>
              <div className="k-bar-track">
                <div className="k-bar-fill" style={{ width: `${max ? (x.v / max) * 100 : 0}%` }} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty />
      )}
    </Frame>
  );
}

export function MonthGrid({ props }: Ctx<{ title: string; source: string; date: string; value: string; agg: "sum" | "last" | "avg"; format?: Format | null; currency?: string | null }>) {
  const { rows } = useRows(props.source);
  const { years, cell, yearTotal, maxAbs } = useMemo(() => {
    const by = new Map<string, typeof rows>();
    rows.forEach((r) => {
      if (!isDateLike(r[props.date])) return;
      const k = String(r[props.date]).slice(0, 7);
      by.set(k, [...(by.get(k) ?? []), r]);
    });
    const cell = new Map<string, number>();
    by.forEach((rs, k) => cell.set(k, aggregate(rs, props.value, props.agg)));
    const years = [...new Set([...by.keys()].map((k) => k.slice(0, 4)))].sort().reverse();
    const yearTotal = new Map<string, number>();
    years.forEach((y) => {
      const vs = [...cell].filter(([k]) => k.startsWith(y)).map(([, v]) => v);
      // returns compound; flows add up
      const t = props.format === "percent" ? vs.reduce((a, v) => a * (1 + v), 1) - 1 : vs.reduce((a, v) => a + v, 0);
      yearTotal.set(y, t);
    });
    const maxAbs = Math.max(...[...cell.values()].map(Math.abs), 0);
    return { years, cell, yearTotal, maxAbs };
  }, [rows, props]);
  const tint = (v: number) => {
    if (!maxAbs || !Number.isFinite(v)) return undefined;
    // --heat-max comes from the palette: the most status colour the ink still reads on
    return { background: `color-mix(in srgb, var(${v >= 0 ? "--pos" : "--neg"}) calc(var(--heat-max, 28%) * ${(Math.abs(v) / maxAbs).toFixed(3)} + 4%), transparent)` };
  };
  const f = (v: number | undefined) => (v === undefined ? "" : props.format === "percent" ? `${(v * 100).toFixed(1)}` : fmt(v, "integer"));
  return (
    <Frame title={props.title} meta={props.format === "percent" ? tr("单位 %") : undefined} flush>
      {years.length ? (
        <div className="k-scroll" tabIndex={0} role="region" aria-label={tr("{title}（可横向滚动）", { title: props.title || tr("月度格子") })}>
          <table className="k-table k-grid">
            <thead>
              <tr>
                <th>{tr("年")}</th>
                {Array.from({ length: 12 }, (_, i) => (
                  <th key={i}>{UI_LANG === "en" || UI_LANG === "es" ? EN_MONTH[i] : tr("{n}月", { n: i + 1 })}</th>
                ))}
                <th>{tr("全年")}</th>
              </tr>
            </thead>
            <tbody>
              {years.map((y, _i) => (
                <tr key={`${y}-${_i}`}>
                  <td className="num">{y}</td>
                  {Array.from({ length: 12 }, (_, i) => {
                    const v = cell.get(`${y}-${String(i + 1).padStart(2, "0")}`);
                    return (
                      <td key={i} className="cell num" style={v === undefined ? undefined : tint(v)}>
                        {f(v)}
                      </td>
                    );
                  })}
                  <td className="cell num" style={{ fontWeight: 600 }}>
                    {f(yearTotal.get(y))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty />
      )}
    </Frame>
  );
}

export function Timeline({ props }: Ctx<{ title: string; source: string; date: string; label: string; detail?: string | null; actor?: string | null; limit?: number | null }>) {
  const { rows } = useRows(props.source);
  const [limit, setLimit] = useState(props.limit ?? 8);
  const sorted = useMemo(() => rows.filter((r) => isDateLike(r[props.date])).sort((a, b) => String(b[props.date]).localeCompare(String(a[props.date]))), [rows, props.date]);
  const shown = sorted.slice(0, limit);
  const days: [string, typeof rows][] = [];
  shown.forEach((r) => {
    const d = String(r[props.date]).slice(0, 10);
    const last = days[days.length - 1];
    if (last && last[0] === d) last[1].push(r);
    else days.push([d, [r]]);
  });
  return (
    <Frame title={props.title} meta={tr("{n} 条", { n: rows.length })}>
      {days.length ? (
        <div>
          {days.map(([d, rs], _i) => (
            <div key={`${d}-${_i}`}>
              <div className="k-tl-day num">{d}</div>
              {rs.map((r, i) => (
                <div className="k-tl-item" key={i}>
                  <div>
                    <div>{txt(r[props.label])}</div>
                    {props.detail || props.actor ? (
                      <div className="k-tl-detail">{[props.detail && r[props.detail], props.actor && r[props.actor]].filter(Boolean).join(" · ")}</div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          ))}
          {sorted.length > limit ? (
            <button className="k-btn" style={{ marginTop: 8 }} onClick={() => setLimit(limit + 10)}>
              {tr("再看 10 条")}
            </button>
          ) : null}
        </div>
      ) : (
        <Empty />
      )}
    </Frame>
  );
}

export function KeyValue({ props }: Ctx<{ title: string; items: { label: string; value: string }[] }>) {
  return (
    <Frame title={props.title}>
      <dl className="k-kv">
        {props.items.map((it, _i) => [<dt key={`${it.label + "l"}-${_i}`}>{it.label}</dt>, <dd key={`${it.label}v-${_i}`} className="num">{it.value}</dd>])}
      </dl>
    </Frame>
  );
}

// weekday labels per reader language (Heatmap rows)
const WEEK = { // i18n-skip-start
  zh: ["一", "二", "三", "四", "五", "六", "日"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  ja: ["月", "火", "水", "木", "金", "土", "日"],
  es: ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"],
}[UI_LANG]; // i18n-skip-end
const EN_MONTH = UI_LANG === "es" ? ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"] : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Weekday × hour grid: when things happen (orders, tickets, logins). One hue, depth = amount. */
export function Heatmap({ props }: Ctx<{ title: string; source: string; time: string; value?: string | null; agg: "count" | "sum"; hours?: [number, number] | null; format?: Format | null }>) {
  const { rows } = useRows(props.source);
  // hours are clock hours: anything outside 0–23 (or reversed) is clamped instead of building a huge grid
  const clampH = (h: unknown, d: number) => (Number.isFinite(Number(h)) ? Math.min(23, Math.max(0, Math.round(Number(h)))) : d);
  const h0 = clampH(props.hours?.[0], 0), h1 = Math.max(h0, clampH(props.hours?.[1], 23));
  const { grid, max } = useMemo(() => {
    const grid = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
    rows.forEach((r) => {
      const d = new Date(String(r[props.time]).replace(" ", "T"));
      if (Number.isNaN(+d)) return;
      const wd = (d.getDay() + 6) % 7;
      grid[wd][d.getHours()] += props.agg === "sum" && props.value ? Number(r[props.value]) || 0 : 1;
    });
    return { grid, max: Math.max(...grid.flat(), 0) };
  }, [rows, props.time, props.value, props.agg]);
  const hours = Array.from({ length: h1 - h0 + 1 }, (_, i) => h0 + i);
  const [hover, setHover] = useState<string | null>(null);
  return (
    <Frame title={props.title} meta={hover ?? (props.agg === "count" ? tr("按笔数") : tr("按金额"))}>
      {max ? (
        <div className="k-heat" style={{ gridTemplateColumns: `20px repeat(${hours.length}, minmax(0, 1fr))` }}>
          <span />
          {hours.map((h, _i) => (
            <span key={`${h}-${_i}`} className="k-heat-h">
              {h % 3 === 0 ? h : ""}
            </span>
          ))}
          {grid.map((row, wd) => (
            <Fragment key={wd}>
              <span className="k-heat-h">
                {WEEK[wd]}
              </span>
              {hours.map((h) => {
                const v = row[h];
                const label = tr("周{d} {h}:00 · {v}", { d: WEEK[wd], h, v: props.agg === "count" ? tr("{n} 笔", { n: v }) : fmt(v, props.format ?? "integer") });
                return (
                  <i
                    key={`${wd}-${h}`}
                    className="k-heat-c"
                    title={label}
                    onMouseEnter={() => setHover(label)}
                    onMouseLeave={() => setHover(null)}
                    style={{ background: v ? `color-mix(in oklab, var(--c-sec) ${Math.round((v / max) * 82) + 8}%, var(--c-surface))` : undefined }}
                  />
                );
              })}
            </Fragment>
          ))}
        </div>
      ) : (
        <Empty />
      )}
    </Frame>
  );
}

/** Each row's value against its own target (stock vs reorder point, spend vs budget). Sorted worst first. */
export function ProgressList({ props }: Ctx<{ title: string; source: string; label: string; value: string; target: string; status?: string | null; limit?: number | null; format?: Format | null }>) {
  const { rows } = useRows(props.source);
  const items = useMemo(
    () =>
      rows
        .filter((r) => r[props.label] != null && r[props.target] != null)
        .map((r, i) => ({ key: `${String(r[props.label])}-${i}`, label: txt(r[props.label]), v: Number(r[props.value]) || 0, t: Number(r[props.target]) || 0, s: props.status ? txt(r[props.status], "") : "" }))
        .sort((a, b) => a.v / (a.t || 1) - b.v / (b.t || 1))
        .slice(0, props.limit ?? 8),
    [rows, props],
  );
  return (
    <Frame title={props.title} meta={tr("按完成度从低到高")}>
      {items.length ? (
        <ul className="k-prog">
          {items.map((it, _i) => {
            const pct = it.t ? Math.min(1, it.v / (it.t * 2)) : 0; // target sits at the middle line
            const low = it.v < it.t;
            return (
              <li key={`${it.key}-${_i}`}>
                <span className="k-prog-l">{it.label}</span>
                <span className="k-prog-bar" aria-hidden>
                  <span style={{ width: `${pct * 100}%`, background: low ? "var(--neg)" : "var(--c-sec)" }} />
                  <i />
                </span>
                <span className="num">
                  {fmt(it.v, props.format ?? "integer")}
                  <small> / {fmt(it.t, props.format ?? "integer")}</small>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty />
      )}
    </Frame>
  );
}
