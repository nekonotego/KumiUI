import { useMemo } from "react";
import { aggregate, fmt, type Format } from "../lib/data";
import { txt } from "../lib/data";
import { Frame, useRows } from "./shared";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

const UNSORTED = tr("未分类");

type Props = { title: string; source: string; stage: string; stages?: string[] | null; cardTitle: string; cardMeta?: string[] | null; value?: string | null; format?: Format | null; currency?: string | null };

export function Kanban({ props }: { props: Props }) {
  const { rows } = useRows(props.source);
  const cols = useMemo(() => {
    // compared as the data holds it, translated only where it is shown: compared as shown, every column was empty in English, Japanese and Spanish
    const stageOf = (r: Record<string, unknown>) => { const v = r[props.stage]; return txt(v, "") ? String(v) : UNSORTED; };
    // rows without a stage go to their own column at the end instead of a column called "null"
    const order = props.stages ?? [...new Set(rows.map(stageOf))];
    return order.map((s) => {
      const items = rows.filter((r) => stageOf(r) === s);
      return { s, items, total: props.value ? aggregate(items, props.value, "sum") : NaN };
    });
  }, [rows, props]);

  return (
    <Frame title={props.title} meta={tr("{n} 条", { n: rows.length })}>
      <div className="k-kanban" tabIndex={0} role="region" aria-label={props.title}>
        {cols.map((c, _i) => (
          <div className="k-col" key={`${c.s}-${_i}`}>
            <div className="k-col-head">
              <b>{txt(c.s)}</b>
              <span className="num">
                {c.items.length}
                {props.value ? ` · ${fmt(c.total, props.format ?? "currency", props.currency ?? undefined)}` : ""}
              </span>
            </div>
            {c.items.slice(0, 6).map((r, i) => (
              <div className="k-card" key={i}>
                <div className="k-card-title">{txt(r[props.cardTitle])}</div>
                <div className="k-card-meta">
                  <span>{(props.cardMeta ?? []).map((m) => r[m]).filter(Boolean).join(" · ")}</span>
                  {props.value ? <span className="num">{fmt(r[props.value], props.format ?? "currency", props.currency ?? undefined)}</span> : null}
                </div>
              </div>
            ))}
            {c.items.length > 6 ? <div className="k-frame-meta" style={{ padding: "2px 4px" }}>{tr("另有 {n} 条", { n: c.items.length - 6 })}</div> : null}
          </div>
        ))}
      </div>
    </Frame>
  );
}
