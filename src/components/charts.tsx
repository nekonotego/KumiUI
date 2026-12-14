import { useMemo } from "react";
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { aggregate, bucketKey, fmt, fmtAxis, type Format } from "../lib/data";
import { Empty, Frame, useRows } from "./shared";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)"];

type Props = {
  title: string;
  source: string;
  x: string;
  y: string[];
  labels?: string[] | null;
  bucket?: "day" | "week" | "month" | "none" | null;
  agg?: "sum" | "last" | "avg" | null;
  cumulative?: boolean | null;
  format?: Format | null;
  currency?: string | null;
};

export function LineChart({ props }: { props: Props }) {
  const { rows } = useRows(props.source);
  const data = useMemo(() => {
    const bucket = props.bucket ?? "day";
    const groups = new Map<string, typeof rows>();
    rows.forEach((r) => {
      const k = bucketKey(String(r[props.x]), bucket);
      if (!k) return;
      groups.set(k, [...(groups.get(k) ?? []), r]);
    });
    const keys = [...groups.keys()].sort();
    const run: Record<string, number> = {};
    return keys.map((k) => {
      const pt: Record<string, number | string> = { x: k };
      props.y.forEach((f) => {
        let v = aggregate(groups.get(k)!, f, props.agg ?? "sum");
        if (props.cumulative) v = run[f] = (run[f] ?? 0) + v;
        pt[f] = v;
      });
      return pt;
    });
  }, [rows, props]);

  const names = props.labels ?? props.y;
  const last = data[data.length - 1];
  const legend = props.y.length > 1 && last
    ? props.y.map((f, i) => (
        <span key={`${f}-${i}`} style={{ marginLeft: 12 }}>
          <span className="k-dot" style={{ background: SERIES[i] }} />
          {names[i]} <span className="num">{fmt(last[f], props.format, props.currency ?? undefined)}</span>
        </span>
      ))
    : last
      ? <span className="num">{tr("最新")} {fmt(last[props.y[0]], props.format, props.currency ?? undefined)}</span>
      : null;

  return (
    <Frame title={props.title} meta={legend}>
      {data.length > 1 ? (
        <div className="k-chart">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--n-100)" />
              <XAxis dataKey="x" tickLine={false} axisLine={{ stroke: "var(--n-200)" }} tick={{ fill: "var(--text-3)" }} minTickGap={40} tickFormatter={(v: string) => (v.length > 7 ? v.slice(5) : v)} />
              <YAxis width={48} domain={["auto", "auto"]} tickLine={false} axisLine={false} tick={{ fill: "var(--text-3)" }} tickFormatter={(v: number) => fmtAxis(v, props.format)} />
              <Tooltip
                cursor={{ stroke: "var(--n-300)" }}
                content={({ active, payload, label }) =>
                  active && payload?.length ? (
                    <div className="k-tip">
                      <div style={{ color: "var(--text-3)" }}>{label}</div>
                      {payload.map((p, i) => (
                        <div className="k-tip-row" key={i}>
                          <span>{names[props.y.indexOf(String(p.dataKey))]}</span>
                          <span className="num">{fmt(p.value, props.format, props.currency ?? undefined)}</span>
                        </div>
                      ))}
                    </div>
                  ) : null
                }
              />
              {/* flat accent tint under the lead series: part of the 10% family, never a gradient */}
              <Area type="monotone" dataKey={props.y[0]} stroke="none" fill="var(--c-acc-weak)" fillOpacity={1} isAnimationActive={false} legendType="none" tooltipType="none" />
              {props.y.map((f, i) => (
                <Line key={`${f}-${i}`} type="monotone" dataKey={f} stroke={SERIES[i]} strokeWidth={i === 0 ? 2.2 : 1.4} dot={false} isAnimationActive={false} />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty />
      )}
    </Frame>
  );
}
