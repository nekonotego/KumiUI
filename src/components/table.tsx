import { useMemo, useState } from "react";
import { flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { fmt, txt, uniqueBy, type Format } from "../lib/data";
import type { Row } from "../engine/infer";
import { Empty, Frame, statusTone, useRows } from "./shared";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Col = { field: string; label: string; format?: Format | null };
type Props = { title: string; source: string; columns: Col[]; sort?: { field: string; desc: boolean } | null; pageSize?: number | null; currency?: string | null };

const NUMERIC: Format[] = ["currency", "number", "integer", "percent"];

export function DataTable({ props }: { props: Props }) {
  const { rows } = useRows(props.source);
  const [sorting, setSorting] = useState<SortingState>(props.sort ? [{ id: props.sort.field, desc: props.sort.desc }] : []);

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
            const tone = statusTone(String(v));
            return (
              <span>
                <span className={`k-dot ${tone}`} />
                {txt(v, "")}
              </span>
            );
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
          <div className="k-scroll" tabIndex={0} role="region" aria-label={tr("{title}（可横向滚动）", { title: props.title || tr("明细表") })}>
            <table className="k-table">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id}>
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
                {table.getRowModel().rows.map((r) => (
                  <tr key={r.id}>
                    {r.getVisibleCells().map((c) => (
                      <td key={c.id} className={(c.column.columnDef.meta as any)?.numeric ? "r" : undefined}>
                        {flexRender(c.column.columnDef.cell, c.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {table.getPageCount() > 1 ? (
            <div className="k-pager">
              <span className="num">
                {pageIndex + 1} / {table.getPageCount()}
              </span>
              <span>
                <button disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()}>
                  {tr("上一页")}
                </button>
                <button disabled={!table.getCanNextPage()} onClick={() => table.nextPage()}>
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
