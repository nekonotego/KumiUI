import { useMemo, type ReactNode } from "react";
import { useStateValue } from "@json-render/react";
import { filterRows } from "../lib/data";
import { profileDataset, type Row } from "../engine/infer";

/** Rows of a dataset, already filtered by the page's FilterBar (/ui/period, /ui/query). */
export function useRows(source: string): { rows: Row[]; all: Row[]; dateField?: string } {
  const all = (useStateValue(`/data/${source}`) as Row[] | undefined) ?? [];
  const period = useStateValue("/ui/period") as string | undefined;
  const query = useStateValue("/ui/query") as string | undefined;
  const range = useStateValue("/ui/range") as { start: string; end: string } | null | undefined;
  const dateField = useMemo(() => profileDataset(source, all).fields.find((f) => f.kind === "date")?.name, [source, all]);
  const rows = useMemo(() => filterRows(all, { dateField, period, query, range }), [all, dateField, period, query, range]);
  return { rows, all, dateField };
}

export function Frame(p: { title?: string | null; meta?: ReactNode; flush?: boolean; children: ReactNode }) {
  return (
    <section className="k-frame">
      {p.title || p.meta ? (
        <header className="k-frame-head">
          <h2 className="k-frame-title">{p.title}</h2>
          {p.meta ? <div className="k-frame-meta">{p.meta}</div> : null}
        </header>
      ) : null}
      <div className={p.flush ? "k-frame-body flush" : "k-frame-body"}>{p.children}</div>
    </section>
  );
}

/**
 * Empty states say what is missing and, when there is one, what to do next — never a blank area, never "null".
 * Data blocks default to the filter wording; content blocks pass their own noun ("还没有文件").
 */
export const Empty = ({ text, next }: { text?: string; next?: string | null } = {}) => (
  <div className="k-empty">
    <p>{text ?? "没有符合条件的记录"}</p>
    {next === undefined ? <p className="k-empty-next">换个时间范围或筛选条件试试</p> : next ? <p className="k-empty-next">{next}</p> : null}
  </div>
);

const POS = /(won|done|closed won|paid|成交|完成|已付|已结|赢单)/i;
const NEG = /(lost|fail|overdue|丢单|失败|逾期|取消)/i;
export function statusTone(v: string): "pos" | "neg" | "" {
  return POS.test(v) ? "pos" : NEG.test(v) ? "neg" : "";
}
