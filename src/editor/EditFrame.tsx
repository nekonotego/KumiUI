import { createContext, useContext, useState, type ReactNode } from "react";
import { ZH } from "../views/galleryCopy";
import { trIn } from "../i18n/ui";
const tr = trIn("editor");

export interface EditorCtx {
  selected: string | null;
  select: (k: string) => void;
  locked: string[];
  /** drop an existing block (move) or a new one from the palette ("new:<Type>") onto target */
  drop: (dragged: string, target: string, where: "before" | "newrow") => void;
  /** findings per block from the design coach */
  badges?: Record<string, { n: number; error: boolean; best?: number; a11y?: number }>;
  /** block a suggestion is pointing at (hover in the coach bar) */
  hint?: string | null;
  openCoach?: (k: string) => void;
  /** change this block's width by d columns (drag the right edge) */
  resize?: (k: string, d: number) => { span: number; min: number } | null;
  spanOf?: (k: string) => { span: number; min: number } | null;
}
export const EditorContext = createContext<EditorCtx | null>(null);

const NO_FRAME = new Set(["Shell", "Site"]);

export function EditFrame({ k, type, children }: { k?: string; type: string; children: ReactNode }) {
  const ed = useContext(EditorContext);
  const [over, setOver] = useState<"before" | "newrow" | null>(null);
  const [drag, setDrag] = useState<{ x0: number; col: number; span: number; min: number; d: number } | null>(null);
  if (!ed || !k || NO_FRAME.has(type)) return <>{children}</>;
  const container = type === "Page" || type === "Section" || type === "Band";
  return (
    <div
      className="ed-frame"
      data-k={k}
      data-type={type}
      data-container={container || undefined}
      data-selected={ed.selected === k || undefined}
      data-locked={ed.locked.includes(k) || undefined}
      data-over={over ?? undefined}
      data-hint={ed.hint === k || undefined}
      data-resizing={drag ? true : undefined}
      draggable={!container && type !== "Row" ? true : undefined}
      onDragStart={(e) => {
        e.stopPropagation();
        e.dataTransfer.setData("text/kumi", k);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        if (container) return;
        e.preventDefault();
        e.stopPropagation();
        const r = e.currentTarget.getBoundingClientRect();
        setOver(e.clientY > r.bottom - 14 ? "newrow" : "before");
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        if (container) return;
        e.preventDefault();
        e.stopPropagation();
        const dragged = e.dataTransfer.getData("text/kumi");
        const where = over ?? "before";
        setOver(null);
        if (dragged) ed.drop(dragged, k, where);
      }}
      onClickCapture={(e) => {
        // first click selects; when already selected, let the component handle clicks (try interactions)
        if (ed.selected !== k && !(e.target as HTMLElement).closest(`.ed-frame[data-selected] .ed-frame`)) {
          const inner = (e.target as HTMLElement).closest(".ed-frame");
          if (inner === e.currentTarget) {
            e.preventDefault();
            e.stopPropagation();
            ed.select(k);
          }
        }
      }}
    >
      <span className="ed-tag">{ZH[type]?.title ?? type}{ed.locked.includes(k) ? " · " + tr("已锁定") : ""}</span>
      {ed.badges?.[k] ? (
        <button
          className="ed-badge"
          data-error={ed.badges[k].error || undefined}
          title={tr("设计判定：点开看可以怎么改")}
          onClick={(e) => {
            e.stopPropagation();
            ed.openCoach?.(k);
          }}
        >
          {ed.badges[k].n}
          {ed.badges[k].best ? <small>+{ed.badges[k].best}</small> : null}
          {ed.badges[k].a11y ? <small title={tr("无障碍问题")}>♿{ed.badges[k].a11y}</small> : null}
        </button>
      ) : null}
      {!container && ed.spanOf?.(k) ? (
        <span
          className="ed-resize"
          title={tr("拖动改宽度")}
          onPointerDown={(e) => {
            e.stopPropagation();
            e.preventDefault();
            const row = (e.currentTarget.closest(".k-row") as HTMLElement | null)?.getBoundingClientRect();
            const sp = ed.spanOf!(k)!;
            if (!row) return;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            setDrag({ x0: e.clientX, col: row.width / 12, span: sp.span, min: sp.min, d: 0 });
          }}
          onPointerMove={(e) => drag && setDrag({ ...drag, d: Math.max(drag.min - drag.span, Math.min(12 - drag.span, Math.round((e.clientX - drag.x0) / drag.col))) })}
          onPointerUp={() => {
            if (drag?.d) ed.resize?.(k, drag.d);
            setDrag(null);
          }}
        >
          {drag ? <b className="num">{tr("{n} 列", { n: drag.span + drag.d })}</b> : null}
        </span>
      ) : null}
      {children}
    </div>
  );
}
