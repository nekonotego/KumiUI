/**
 * The name, written where it will stand: the big line of the first screen takes typing in its own letters, so what is
 * seen while typing is the page itself. Enter or leaving it puts the name everywhere it belongs. Never part of a
 * download (data-export-skip); the marked gap under it stays in the page until there is a name.
 */
import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

export function NameIn({ gap, value, onChange, onDone }: { gap: string; value: string; onChange: (v: string) => void; onDone: () => void }) {
  const el = useRef<HTMLSpanElement>(null), done = useRef(onDone); done.current = onDone;
  // the text lives in the element while it is typed (React would move the caret); this puts back a half-typed name after a redraw
  useEffect(() => { if (el.current && el.current.textContent !== value) el.current.textContent = value; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const text = () => (el.current?.textContent ?? "").replace(/\s+/g, " ").trim();
  // going back into the line before the name was put in means it is still being written
  const stop = useRef<() => void>(() => {}); useEffect(() => () => stop.current(), []);
  const leave = () => {
    if (!text()) { if (el.current) el.current.textContent = ""; return; }
    // leaving by pressing something: the name goes in as that press lands (a download pressed right away has it), and
    // not before, or the page would move from under the finger
    stop.current();
    const put = () => { stop.current(); flushSync(() => done.current()); };
    window.addEventListener("click", put, true); const late = setTimeout(put, 400);
    stop.current = () => { window.removeEventListener("click", put, true); clearTimeout(late); };
  };
  return (
    <span ref={el} className="k-hero-name name-in" data-export-skip="" contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" tabIndex={0} spellCheck={false} enterKeyHint="done"
      aria-label={tr("叫什么名字？直接写在这里")} data-gap={gap} onInput={() => { if (!text() && el.current) el.current.textContent = ""; onChange(text()); }} onFocus={() => stop.current()} onBlur={leave}
      onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === "Enter") { e.preventDefault(); el.current?.blur(); } if (e.key === "Escape") { el.current!.textContent = ""; onChange(""); el.current?.blur(); } }} />
  );
}
