import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useStateValue } from "@json-render/react";
import { filterRows } from "../lib/data";
import { profileDataset, type Row } from "../engine/infer";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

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

/** `needsScript`: the whole block only works with script, so a downloaded page (which carries none) leaves it out */
export function Frame(p: { title?: string | null; meta?: ReactNode; flush?: boolean; needsScript?: boolean; children: ReactNode }) {
  return (
    <section className="k-frame" data-export-skip={p.needsScript ? "script" : undefined}>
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
    <p>{text ?? tr("没有符合条件的记录")}</p>
    {next === undefined ? <p className="k-empty-next">{tr("换个时间范围或筛选条件试试")}</p> : next ? <p className="k-empty-next">{next}</p> : null}
  </div>
);

/** a state that needs somebody: the only kind a list colours. "On time" and "delivered" are plain words, or nothing stands out */
const TROUBLE = /(?<!未|不|没有|无|無|no |not |un|non-)(\b(lost|fail(ed|ure)?|overdue|late|delayed|reject(ed)?|declined|unpaid|blocked|error|cancell?ed|expired|fallid[oa]|vencid[oa]|retrasad[oa]|rechazad[oa]|cancelad[oa]|impagad[oa])\b|丢单|失败|逾期|延误|超时|取消|异常|退回|拒绝|欠费|失敗|遅延|遅れ|期限切れ|却下|キャンセル|エラー)|未付|未払/i;
export const needsSomebody = (v: string) => TROUBLE.test(v);

/**
 * Loading and failed data, one way for every component.
 * The host that fetches data says how each source is doing in state /ui/sources/<source>:
 *   "loading"                 → a skeleton in the shape of the component (no spinner), aria-busy, a line for screen readers;
 *                               after 8 s it adds "还在加载" so a slow source does not look frozen
 *   { error: "…" } / "error"  → a short note that this block's data did not arrive (the rest of the page still works)
 * Anything else (or nothing) → the component renders as usual. Data already in /data/<source> always wins.
 */
type Shape = "chart" | "hbars" | "grid" | "table" | "metric" | "list";
export function SourceGate({ source, title, shape, children }: { source?: unknown; title?: string | null; shape: Shape; children: ReactNode }) {
  const name = typeof source === "string" ? source : "";
  const st = useStateValue(name ? `/ui/sources/${name}` : "/ui/__none") as unknown;
  const has = useStateValue(name ? `/data/${name}` : "/ui/__none") !== undefined;
  const loading = !!name && !has && st === "loading";
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) { setSlow(false); return; }
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [loading]);
  if (!name || has) return <>{children}</>;
  if (loading) return <Skeleton title={title} shape={shape} slow={slow} />;
  const err = st === "error" ? "" : st && typeof st === "object" && typeof (st as any).error === "string" ? (st as any).error : null;
  if (err !== null)
    return (
      <Frame title={title}>
        <div className="k-empty" role="note">
          <p>{err ? tr("这一块的数据没有取到：{err}", { err: err.slice(0, 120) }) : tr("这一块的数据没有取到。")}</p>
          <p className="k-empty-next">{tr("页面其他部分不受影响。稍后刷新，或检查数据源。")}</p>
        </div>
      </Frame>
    );
  return <>{children}</>;
}

const BARS = [64, 40, 82, 56, 72, 48, 90, 60];
export function Skeleton({ title, shape, slow }: { title?: string | null; shape: Shape; slow?: boolean }) {
  return (
    <Frame title={title}>
      <div className={`k-skel k-skel-${shape}`} aria-busy="true">
        <span className="k-sr" role="status">{title ? tr("正在加载“{title}”的数据", { title }) : tr("正在加载这一块的数据")}</span>
        {shape === "metric" ? [0, 1, 2].map((i) => <div key={i} className="k-skel-tile"><i style={{ width: "40%" }} /><b style={{ width: "64%" }} /></div>)
          : shape === "chart" ? <div className="k-skel-bars">{BARS.map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div>
          : shape === "hbars" ? BARS.slice(0, 5).map((w, i) => <div key={i} className="k-skel-hbar"><i style={{ width: "64%" }} /><i style={{ width: `${w * 0.7}%` }} /></div>)
          : shape === "grid" ? <div className="k-skel-cells">{Array.from({ length: 28 }, (_, i) => <i key={i} />)}</div>
          : [0, 1, 2, 3, 4].map((i) => <div key={i} className="k-skel-row"><i style={{ width: `${[72, 56, 64, 48, 60][i]}%` }} />{shape === "table" ? <i style={{ width: "16%" }} /> : null}</div>)}
        {slow ? <p className="k-skel-slow">{tr("还在加载，数据源可能比较慢。")}</p> : null}
      </div>
    </Frame>
  );
}
