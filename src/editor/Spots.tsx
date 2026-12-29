/**
 * Where a block goes, shown on the page: the line a dragged block will land on, the "+" between two blocks, and the
 * arrows beside the chosen one. Drawn over the page in the app's own colours and size, whatever the page wears.
 * Every spot is a `Place` for `place()` in ops.ts; what can be pointed at anywhere on the page has one.
 */
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type RefObject } from "react";
import type { Spec } from "../engine/spec";
import { trIn } from "../i18n/ui";
import { duplicate, moveAlong, moveStep, parentOf, remove, stripOf, type Place } from "./ops";
const tr = trIn("editor");

const frameOf = (stage: HTMLElement, k: string) => stage.querySelector<HTMLElement>(`.ed-frame[data-k="${CSS.escape(k)}"]`);
/** the strips of the page from top to bottom, as they are drawn */
function strips(stage: HTMLElement, spec: Spec) {
  const keys = new Set([...stage.querySelectorAll<HTMLElement>(".ed-frame[data-k]:not([data-container])")].map((e) => stripOf(spec, e.dataset.k!)));
  return [...keys].map((k) => ({ k, r: frameOf(stage, k)?.getBoundingClientRect() })).filter((x): x is { k: string; r: DOMRect } => !!x.r && x.r.height > 0).sort((a, b) => a.r.top - b.r.top);
}

/** the spot nearest to the pointer; `beside`: it may also stand left or right of the block pointed at */
export function spotAt(stage: HTMLElement, spec: Spec, x: number, y: number, beside: boolean, moving?: string): Place | null {
  const all = strips(stage, spec); if (!all.length) return null;
  const far = ({ r }: { r: DOMRect }) => Math.max(r.top - y, y - r.bottom, 0), at = all.reduce((best, s) => (far(s) < far(best) ? s : best));
  if (beside && !far(at)) {
    // the row in this strip: the outer part of a block in it, or the strip's own outer edge past its first and last block
    const row = spec.elements[at.k].type === "Row" ? at.k : spec.elements[at.k].type === "Section" ? spec.elements[at.k].children[0] : undefined;
    const kids = row && spec.elements[row]?.type === "Row" ? spec.elements[row].children : [];
    const boxes = kids.length < 4 || kids.includes(moving ?? "") ? kids.map((k) => ({ k, r: frameOf(stage, k)?.getBoundingClientRect() })).filter((b): b is { k: string; r: DOMRect } => !!b.r && b.k !== moving) : [];
    for (const { k, r } of boxes) { const edge = Math.min(140, r.width * 0.25); if (y >= r.top && y <= r.bottom && x >= r.left && x <= r.right) { if (x < r.left + edge) return { by: k, side: "left" }; if (x > r.right - edge) return { by: k, side: "right" }; } }
    const rim = at.r.width * 0.12;
    if (boxes.length && x < Math.min(at.r.left + rim, boxes[0].r.left)) return { by: boxes[0].k, side: "left" };
    if (boxes.length && x > Math.max(at.r.right - rim, boxes.at(-1)!.r.right)) return { by: boxes.at(-1)!.k, side: "right" };
  }
  const side = y < at.r.top + at.r.height / 2 ? "above" as const : "below" as const;
  // the outer quarter of the first and last of several rows in one section: outside that section
  const host = parentOf(spec, at.k), kids = host && spec.elements[host].type === "Section" ? spec.elements[host].children : [];
  if (host && kids.length > 1 && (side === "above" ? kids[0] === at.k && y < at.r.top + at.r.height / 4 : kids.at(-1) === at.k && y > at.r.bottom - at.r.height / 4)) return { by: host, side };
  return { by: at.k, side };
}

/** a spot as a line on the page, in the stage's own coordinates */
function lineOf(stage: HTMLElement, at: Place) {
  const r = frameOf(stage, at.by)?.getBoundingClientRect(), s = stage.getBoundingClientRect(); if (!r) return null;
  const left = r.left - s.left + stage.scrollLeft, top = r.top - s.top + stage.scrollTop, wide = at.side === "above" || at.side === "below";
  return wide ? { left: left + 8, width: r.width - 16, height: 4, top: Math.max(0, at.side === "above" ? top - 2 : top + r.height - 2) }
    : { top, height: r.height, width: 4, left: Math.max(0, at.side === "left" ? left - 2 : left + r.width - 2) };
}

/** drawn again when the page changes size under it (a picture arrives, the window is made smaller) */
function useRedraw(stage: RefObject<HTMLElement | null>, on: unknown) {
  const [, again] = useState(0);
  useEffect(() => { const el = stage.current?.querySelector(".ed-canvas"); if (!el) return; const ro = new ResizeObserver(() => again((n) => n + 1)); ro.observe(el); const t = setTimeout(() => again((n) => n + 1), 60); return () => { clearTimeout(t); ro.disconnect(); }; }, [stage, on]);
}

export function SpotLine({ stage, at, spec }: { stage: RefObject<HTMLElement | null>; at: Place; spec: Spec }) {
  useRedraw(stage, spec);
  const line = stage.current && lineOf(stage.current, at);
  return line ? <div className="ed-spot" style={line} aria-hidden><b>{tr("放在这里")}</b></div> : null;
}

/** A pointer's short way to what the chosen block's "add a block below" does: with the keyboard a block is chosen in the
 *  layers and that button is in its settings, so this one is no extra stop on the way through the page. */
export function PlusHere({ stage, at, onPress }: { stage: RefObject<HTMLElement | null>; at: Place; onPress: () => void }) {
  const line = stage.current && lineOf(stage.current, at);
  return line ? <button type="button" className="ed-plus" tabIndex={-1} style={{ left: line.left, width: line.width, top: Math.max(0, line.top - 18) }} onClick={onPress}><b><Plus size={16} aria-hidden />{tr("在这里加一块")}</b></button> : null;
}

/** what can be done with the chosen block, beside it on the page and at the top of its settings */
export function BlockMoves({ spec, k, onChange, onGone, onAdd, words }: { spec: Spec; k: string; onChange: (s: Spec) => void; onGone: () => void; onAdd: () => void; words?: boolean }) {
  const row = parentOf(spec, k), shared = !!row && spec.elements[row].type === "Row" && spec.elements[row].children.length > 1;
  const steps = [
    { say: tr("上移"), I: ArrowUp, to: moveStep(spec, k, -1) }, { say: tr("下移"), I: ArrowDown, to: moveStep(spec, k, 1) },
    ...(shared ? [{ say: tr("左移"), I: ArrowLeft, to: moveAlong(spec, k, -1) }, { say: tr("右移"), I: ArrowRight, to: moveAlong(spec, k, 1) }] : []),
  ];
  const face = (I: typeof ArrowUp, say: string) => <><I size={16} aria-hidden />{words ? say : null}</>;
  return (
    <div className="ed-moves" role="group" aria-label={tr("移动、复制和删除")} data-words={words || undefined}>
      {steps.map(({ say, I, to }) => <button key={say} type="button" aria-label={say} title={say} disabled={to === spec} onClick={() => onChange(to)}>{face(I, say)}</button>)}
      <button type="button" aria-label={tr("在下面加一块")} title={tr("在下面加一块")} onClick={onAdd}>{face(Plus, tr("在下面加一块"))}</button>
      <button type="button" aria-label={tr("复制")} title={tr("复制")} onClick={() => onChange(duplicate(spec, k))}>{face(Copy, tr("复制"))}</button>
      <button type="button" aria-label={tr("删除")} title={tr("删除")} onClick={() => { onChange(remove(spec, k)); onGone(); }}>{face(Trash2, tr("删除"))}</button>
    </div>
  );
}

export function MovesHere({ stage, spec, ...p }: { stage: RefObject<HTMLElement | null> } & Parameters<typeof BlockMoves>[0]) {
  useRedraw(stage, spec.elements[p.k] && spec);
  const s = stage.current, r = s && frameOf(s, p.k)?.getBoundingClientRect(); if (!s || !r) return null;
  const box = s.getBoundingClientRect();
  return <div className="ed-here" style={{ top: Math.max(4, r.top - box.top + s.scrollTop - 20), right: Math.max(8, box.left + s.clientWidth - r.right - s.scrollLeft + 8) }}><BlockMoves spec={spec} {...p} /></div>;
}
