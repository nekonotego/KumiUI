import { useMemo, useState } from "react";
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { fmt, txt, uniqueBy, type Format } from "../lib/data";
import type { Row } from "../engine/infer";
import { Empty, Frame, needsSomebody, useRows } from "./shared";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Col = { field: string; label: string; format?: Format | null };
type Props = { title: string; source: string; columns: Col[]; sort?: { field: string; desc: boolean } | null; pageSize?: number | null; currency?: string | null; sticky?: boolean | null; detail?: string[] | null };

const NUMERIC: Format[] = ["currency", "number", "integer", "percent"];

export function DataTable({ props }: { props: Props }) {
  const { rows } = useRows(props.source);
  const [sorting, setSorting] = useState<SortingState>(props.sort ? [{ id: props.sort.field, desc: props.sort.desc }] : []);
  // rows that are opened to show more fields (props.detail), by row id
  const [open, setOpen] = useState<Set<string>>(new Set());
  const detail = (props.detail ?? []).filter((f) => typeof f === "string" && f).slice(0, 12);
  const flip = (id: string) => setOpen((o) => { const n = new Set(o); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const columns = useMemo<ColumnDef<Row>[]>(
    () =>
      uniqueBy(props.columns, (c) => c.field).map((c) => ({
        id: c.field,
        accessorFn: (r) => r[c.field] as any,
        header: c.label,
        meta: { numeric: NUMERIC.includes(c.format ?? "text") },
        cell: (info) => {
          const v = info.getValue();
          if (c.format === "status") {
            const s = txt(v, "");
            return needsSomebody(s) ? <span className="k-trouble"><span className="k-dot neg" />{s}</span> : <span>{s}</span>;
          }
          const s = fmt(v, c.format, props.currency ?? undefined);
          const signed = (c.format === "currency" || c.format === "percent") && typeof v === "number" && v < 0;
          return <span className={NUMERIC.includes(c.format ?? "text") ? `num${signed ? " k-neg" : ""}` : undefined}>{s}</span>;
        },
      })),
    [props.columns, props.currency],
  );

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: props.pageSize ?? 10 } },
  });

  const { pageIndex } = table.getState().pagination;
  return (
    <Frame title={props.title} meta={tr("{n} 条", { n: rows.length })} flush>
      {rows.length ? (
        <>
          <div className={`k-scroll${props.sticky ? " k-scroll-sticky" : ""}`} tabIndex={0} role="region" aria-label={tr("{title}（可横向滚动）", { title: props.title || tr("明细表") })}>
            <table className={`k-table${props.sticky ? " k-table-sticky" : ""}`}>
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
                    {detail.length ? <th className="k-table-x"><span className="k-sr">{tr("详情")}</span></th> : null}
                    {hg.headers.map((h) => {
                      const numeric = (h.column.columnDef.meta as any)?.numeric;
                      const dir = h.column.getIsSorted();
                      return (
                        <th key={h.id} className={`sortable${numeric ? " r" : ""}`} onClick={h.column.getToggleSortingHandler()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          {dir ? <span style={{ marginLeft: 4 }}>{dir === "desc" ? "↓" : "↑"}</span> : null}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.flatMap((r) => {
                  const on = open.has(r.id);
                  const main = (
                    <tr key={r.id} data-open={on || undefined} data-opens={detail.length ? "" : undefined}
                      // the whole row opens it (one thing to do per row); the button in it is for the keyboard. Selecting text is not a press
                      onClick={detail.length ? (e) => { if (!(e.target as Element).closest("button,a,input") && !getSelection()?.toString()) flip(r.id); } : undefined}>
                      {detail.length ? <td className="k-table-x"><button className="k-iconbtn" aria-expanded={on} aria-label={on ? tr("收起这一行的详情") : tr("展开这一行的详情")} onClick={() => flip(r.id)}><span className="k-table-chev" aria-hidden>›</span></button></td> : null}
                      {r.getVisibleCells().map((c) => (
                        <td key={c.id} className={(c.column.columnDef.meta as any)?.numeric ? "r" : undefined}>
                          {flexRender(c.column.columnDef.cell, c.getContext())}
                        </td>
                      ))}
                    </tr>
                  );
                  if (!on || !detail.length) return [main];
                  return [main, (
                    <tr key={`${r.id}-d`} className="k-table-detail">
                      <td colSpan={r.getVisibleCells().length + 1}>
                        <dl>{detail.map((f) => <div key={f}><dt>{f}</dt><dd>{txt(r.original[f])}</dd></div>)}</dl>
                      </td>
                    </tr>
                  )];
                })}
              </tbody>
            </table>
          </div>
          {table.getPageCount() > 1 ? (
            <div className="k-pager">
              <span className="num">
                {pageIndex + 1} / {table.getPageCount()}
              </span>
              <span>
                <button type="button" disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
                  {tr("上一页")}
                </button>
                <button type="button" disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
                  {tr("下一页")}
                </button>
              </span>
            </div>
          ) : null}
        </>
      ) : (
        <div style={{ padding: "0 var(--pad) var(--pad)" }}>
          <Empty />
        </div>
      )}
    </Frame>
  );
}
