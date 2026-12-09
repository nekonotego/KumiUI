import { useMemo } from "react";
import { aggregate, fmt, type Format } from "../lib/data";
import { Frame, useRows } from "./shared";

type Props = { title: string; source: string; stage: string; stages?: string[] | null; cardTitle: string; cardMeta?: string[] | null; value?: string | null; format?: Format | null; currency?: string | null };

export function Kanban({ props }: { props: Props }) {
  const { rows } = useRows(props.source);
  const cols = useMemo(() => {
    const order = props.stages ?? [...new Set(rows.map((r) => String(r[props.stage])))];
    return order.map((s) => {
      const items = rows.filter((r) => String(r[props.stage]) === s);
      return { s, items, total: props.value ? aggregate(items, props.value, "sum") : NaN };
    });
  }, [rows, props]);

  return (
    <Frame title={props.title} meta={`${rows.length} 条`}>
      <div className="k-kanban" tabIndex={0} role="region" aria-label={props.title}>
        {cols.map((c) => (
          <div className="k-col" key={c.s}>
            <div className="k-col-head">
              <b>{c.s}</b>
              <span className="num">
                {c.items.length}
                {props.value ? ` · ${fmt(c.total, props.format ?? "currency", props.currency ?? undefined)}` : ""}
              </span>
            </div>
            {c.items.slice(0, 6).map((r, i) => (
              <div className="k-card" key={i}>
                <div className="k-card-title">{String(r[props.cardTitle] ?? "")}</div>
                <div className="k-card-meta">
                  <span>{(props.cardMeta ?? []).map((m) => r[m]).filter(Boolean).join(" · ")}</span>
                  {props.value ? <span className="num">{fmt(r[props.value], props.format ?? "currency", props.currency ?? undefined)}</span> : null}
                </div>
              </div>
            ))}
            {c.items.length > 6 ? <div className="k-frame-meta" style={{ padding: "2px 4px" }}>另有 {c.items.length - 6} 条</div> : null}
          </div>
        ))}
      </div>
    </Frame>
  );
}
