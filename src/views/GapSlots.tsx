/**
 * The places on a website that wait for something only its owner knows. An empty stretch says nothing and looks
 * unfinished; here each place says what goes in it and what it does for a visitor, takes it on the spot, or is
 * crossed off when this business has no use for it. Never part of a download (data-export-skip) nor of the saved page.
 */
import { useEffect, useRef } from "react";
import { gapQuestion, type FactKey } from "../engine/intake";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

export function GapSlots({ gaps, drafts, onDraft, onFill, onDrop, focus, occasion }: { /** the page is for one occasion, not a business */ occasion?: boolean; gaps: FactKey[]; drafts: Partial<Record<FactKey, string>>; onDraft: (k: FactKey, v: string) => void; onFill: (k: FactKey) => void; onDrop: (k: FactKey) => void; /** the place to go on at, after one was filled or crossed off */ focus: FactKey | null }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (focus) box.current?.querySelector<HTMLElement>(`[id="gap-${focus}"]`)?.focus(); }, [focus]);
  return (
    <div className="gap" data-export-skip="" role="region" aria-labelledby="gap-h" ref={box}>
      <h2 id="gap-h">{tr("还差 {n} 样，只有你知道", { n: gaps.length })}</h2>
      <p>{tr("下载的网页里不会有这个框。")}</p>
      <ul>
        {gaps.map((k) => {
          const q = gapQuestion(k, occasion), v = drafts[k] ?? "";
          return (
            <li key={k}>
              <form onSubmit={(e) => { e.preventDefault(); onFill(k); }}>
                <label htmlFor={`gap-${k}`}>{q.ask}</label>
                <small id={`gap-${k}-why`}>{q.why}</small>
                {q.kind === "lines"
                  ? <textarea id={`gap-${k}`} rows={3} value={v} placeholder={q.placeholder} aria-describedby={`gap-${k}-why`} onChange={(e) => onDraft(k, e.target.value)} />
                  : <input id={`gap-${k}`} value={v} placeholder={q.placeholder} aria-describedby={`gap-${k}-why`} onChange={(e) => onDraft(k, e.target.value)} />}
                <span className="gap-do">
                  <button type="submit" className="k-btn" disabled={!v.trim()}>{tr("放到页面上")}</button>
                  {k === "name" ? null : <button type="button" className="gap-no" onClick={() => onDrop(k)} aria-label={tr("不需要：{what}", { what: q.ask })}>{tr("不需要")}</button>}
                </span>
              </form>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
