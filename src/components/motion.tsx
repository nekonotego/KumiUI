/**
 * Interaction components with motion (motion/react, MIT).
 *
 * Motion rules (from the research in docs/ai-tells.md):
 *  - motion answers an input or a state change; nothing moves on its own or on scroll
 *  - no bounce / elastic easing: springs are critically damped or over-damped
 *  - animate transform + opacity only, never width/height/padding
 *  - prefers-reduced-motion → instant (MotionConfig reducedMotion="user")
 */
import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, MotionConfig, animate, motion, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { useStateBinding } from "@json-render/react";
import { Icon } from "./icons";
import { Frame } from "./shared";
import { Art } from "./motion2";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P; children?: ReactNode; emit?: (e: string) => void };
/** critically-damped-ish spring: settles without overshoot */
export const SPRING = { type: "spring", stiffness: 420, damping: 44, mass: 1 } as const;
export const EASE = { duration: 0.18, ease: [0.2, 0, 0, 1] } as const;

/** the motion level the theme around us asks for (surface.ts sets --k-motion): quiet / standard / expressive */
export type MotionLevelName = "quiet" | "standard" | "expressive";
const LEVEL_DUR: Record<MotionLevelName, number> = { quiet: 0.12, standard: 0.18, expressive: 0.26 };

/**
 * Wraps rendered pages. Follows the theme's motion level, not just the OS setting:
 *   quiet      → framer animates no movement at all (reducedMotion "always": opacity and colour only)
 *   standard   → the OS "reduce motion" setting decides
 *   expressive → same, with slightly longer timings
 * The level is read from the --k-motion custom property of the element we sit in, so one rule covers the app,
 * the editor and thumbnails without threading a prop through every component.
 */
const LevelCtx = createContext<MotionLevelName>("standard");
/** true where nothing may move on its own or under the pointer: the quiet level, or the OS asking for less motion.
 *  framer's reducedMotion only makes movement instant (a hover lift still jumps), so a lift asks this first. */
export function useCalm(): boolean {
  const os = useReducedMotion();
  return useContext(LevelCtx) === "quiet" || !!os;
}

export function MotionRoot({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [level, setLevel] = useState<MotionLevelName>("standard");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const v = getComputedStyle(el).getPropertyValue("--k-motion").trim() as MotionLevelName;
      setLevel(v === "quiet" || v === "expressive" ? v : "standard");
    };
    read();
    // the theme sets the level as an inline style on an ancestor: follow it when it changes
    const obs = new MutationObserver(read);
    for (let a: HTMLElement | null = el.parentElement; a; a = a.parentElement) obs.observe(a, { attributes: true, attributeFilter: ["style", "class"] });
    return () => obs.disconnect();
  }, []);
  return (
    <span ref={ref} data-motion={level} style={{ display: "contents" }}>
      <LevelCtx.Provider value={level}>
        <MotionConfig reducedMotion={level === "quiet" ? "always" : "user"} transition={{ ...EASE, duration: LEVEL_DUR[level] }}>{children}</MotionConfig>
      </LevelCtx.Provider>
    </span>
  );
}

/* ───────────────────────── AnimatedNumber ───────────────────────── */
export function AnimatedNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    if (!Number.isFinite(value) || !Number.isFinite(prev.current)) {
      setShown(value);
      prev.current = value;
      return;
    }
    const c = animate(prev.current, value, { duration: 0.35, ease: [0.2, 0, 0, 1], onUpdate: setShown });
    prev.current = value;
    return () => c.stop();
  }, [value]);
  return <>{format(shown)}</>;
}

/* ───────────────────────── Upload ───────────────────────── */
type UpFile = { id: string; name: string; size: number; progress: number; status: "uploading" | "done" | "error"; error?: string };
export function Upload({ props, emit }: Ctx<{ title: string; label?: string | null; accept?: string | null; maxSizeMB?: number | null; multiple?: boolean | null; hint?: string | null }>) {
  const [files, setFiles] = useState<UpFile[]>([]);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const max = (props.maxSizeMB ?? 20) * 1024 * 1024;

  const add = (list: FileList | null) => {
    if (!list) return;
    const picked = [...list].slice(0, props.multiple === false ? 1 : 20).map<UpFile>((f) => ({
      id: `${f.name}-${f.size}-${Math.random().toString(36).slice(2, 7)}`,
      name: f.name,
      size: f.size,
      progress: 0,
      status: f.size > max ? "error" : "uploading",
      error: f.size > max ? tr("超过 {n} MB", { n: props.maxSizeMB ?? 20 }) : undefined,
    }));
    setFiles((cur) => (props.multiple === false ? picked : [...cur, ...picked]));
    emit?.("upload");
    // demo progress; replace with your real upload (XHR progress events) in production
    picked.filter((f) => f.status === "uploading").forEach((f) => {
      let p = 0;
      const t = setInterval(() => {
        p = Math.min(1, p + 0.08 + Math.random() * 0.12);
        setFiles((cur) => cur.map((x) => (x.id === f.id ? { ...x, progress: p, status: p >= 1 ? "done" : "uploading" } : x)));
        if (p >= 1) clearInterval(t);
      }, 160);
    });
  };

  const kb = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
  return (
    <Frame title={props.title} meta={props.hint}>
      <div
        className="k-drop"
        data-over={over || undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
      >
        <motion.span animate={{ y: over ? -2 : 0 }} transition={SPRING} style={{ display: "inline-flex" }}>
          <Icon name="cloud-upload" size={22} />
        </motion.span>
        <div>
          <div>{over ? tr("松开即可添加") : props.label ?? tr("把文件拖到这里")}</div>
          <div className="k-drop-sub">
            {tr("或")} <button className="k-linkbtn" onClick={() => input.current?.click()}>{tr("从电脑选择")}</button>
            {props.accept ? ` · ${props.accept}` : ""} · {tr("单个不超过 {n} MB", { n: props.maxSizeMB ?? 20 })}
          </div>
        </div>
        <input ref={input} type="file" hidden accept={props.accept ?? undefined} multiple={props.multiple !== false} onChange={(e) => add(e.target.files)} />
      </div>
      <ul className="k-files">
        <AnimatePresence initial={false}>
          {files.map((f) => (
            <motion.li key={f.id} className="k-file" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} layout="position">
              <Icon name={f.status === "done" ? "done" : f.status === "error" ? "warning" : "document"} />
              <div className="k-file-main">
                <div className="k-file-row">
                  <span className="k-file-name">{f.name}</span>
                  <span className={`num k-file-meta ${f.status === "error" ? "k-neg" : ""}`}>
                    {f.status === "error" ? f.error : f.status === "done" ? kb(f.size) : `${Math.round(f.progress * 100)}%`}
                  </span>
                </div>
                {f.status !== "error" ? (
                  <div className="k-file-track">
                    <motion.div className="k-file-fill" initial={{ scaleX: 0 }} animate={{ scaleX: f.progress }} transition={EASE} data-done={f.status === "done" || undefined} />
                  </div>
                ) : null}
              </div>
              <button className="k-iconbtn" aria-label={tr("移除 {name}", { name: f.name })} onClick={() => setFiles((c) => c.filter((x) => x.id !== f.id))}>
                <Icon name="close" size={14} />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </Frame>
  );
}

/* ───────────────────────── TabBar ───────────────────────── */
type TabItem = { label: string; value: string; icon?: string | null; count?: number | null };
export function TabBar({ props }: Ctx<{ items: TabItem[]; statePath?: string | null; variant?: "top" | "bottom" | null }>) {
  const path = props.statePath ?? "/ui/tab";
  const [value, setValue] = useStateBinding<string>(path);
  const current = value ?? props.items[0]?.value;
  const id = useId();
  const onKey = (e: KeyboardEvent) => {
    const i = props.items.findIndex((t) => t.value === current);
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (d) setValue(props.items[(i + d + props.items.length) % props.items.length].value);
  };
  return (
    <div className={`k-tabbar ${props.variant === "bottom" ? "bottom" : ""}`} role="tablist" onKeyDown={onKey}>
      {props.items.map((t, _i) => {
        const on = t.value === current;
        return (
          <button key={`${t.value}-${_i}`} role="tab" aria-selected={on} tabIndex={on ? 0 : -1} className="k-tab" onClick={() => setValue(t.value)}>
            <Icon name={t.icon} size={props.variant === "bottom" ? 20 : 15} />
            <span>{t.label}</span>
            {t.count != null ? <span className="k-tab-count num">{t.count}</span> : null}
            {on ? <motion.span layoutId={`tab-ind-${id}`} className="k-tab-ind" transition={SPRING} /> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ───────────────────────── CoverFlow ───────────────────────── */
type Cover = { title: string; caption?: string | null; image?: string | null; meta?: string | null };
export function CoverFlow({ props }: Ctx<{ title?: string | null; items: Cover[]; start?: number | null }>) {
  const [i, setI] = useState(Math.min(props.start ?? Math.floor(props.items.length / 2), props.items.length - 1));
  const go = (d: number) => setI((x) => Math.max(0, Math.min(props.items.length - 1, x + d)));
  const cur = props.items[i];
  return (
    <section className="k-coverflow" aria-roledescription="carousel" aria-label={props.title ?? tr("封面")} tabIndex={0} onKeyDown={(e) => (e.key === "ArrowRight" ? go(1) : e.key === "ArrowLeft" ? go(-1) : null)}>
      {props.title ? <h2 className="k-frame-title" style={{ padding: "0 0 8px" }}>{props.title}</h2> : null}
      <motion.div
        className="k-cf-stage"
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.15}
        onDragEnd={(_, info) => (info.offset.x < -40 ? go(1) : info.offset.x > 40 ? go(-1) : null)}
      >
        {props.items.map((c, k) => {
          const d = k - i;
          const ad = Math.abs(d);
          return (
            <motion.button
              key={c.title + k}
              className="k-cf-item"
              aria-label={c.title}
              aria-current={d === 0 || undefined}
              // one tab stop: the cover in front; the arrow keys move between covers, hidden ones are out of reach
              tabIndex={d === 0 ? 0 : -1}
              aria-hidden={ad > 3 || undefined}
              onClick={() => setI(k)}
              initial={false}
              animate={{
                x: d === 0 ? 0 : Math.sign(d) * (150 + (ad - 1) * 46),
                rotateY: d === 0 ? 0 : -Math.sign(d) * 48,
                scale: d === 0 ? 1 : 0.84,
                opacity: ad > 3 ? 0 : 1 - ad * 0.12,
                zIndex: 20 - ad,
              }}
              transition={SPRING}
            >
              {c.image ? <img src={c.image} alt="" draggable={false} /> : <Art seed={c.title} />}
            </motion.button>
          );
        })}
      </motion.div>
      <div className="k-cf-caption">
        <button className="k-iconbtn" aria-label={tr("上一个")} onClick={() => go(-1)} disabled={i === 0}>
          <Icon name="prev" />
        </button>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="k-cf-text">
            <b>{cur?.title}</b>
            {cur?.caption ? <span>{cur.caption}</span> : null}
            {cur?.meta ? <span className="num k-cf-meta">{cur.meta}</span> : null}
          </motion.div>
        </AnimatePresence>
        <button className="k-iconbtn" aria-label={tr("下一个")} onClick={() => go(1)} disabled={i === props.items.length - 1}>
          <Icon name="next" />
        </button>
      </div>
    </section>
  );
}

/* ───────────────────────── TiltCard ───────────────────────── */
export function TiltCard({ props }: Ctx<{ title: string; body?: string | null; meta?: string | null; icon?: string | null; image?: string | null }>) {
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 300, damping: 40 });
  const sry = useSpring(ry, { stiffness: 300, damping: 40 });
  const MAX = 6; // degrees; more reads as a toy
  return (
    <motion.article
      className="k-tilt"
      style={{ rotateX: srx, rotateY: sry, transformPerspective: 900 }}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        ry.set(((e.clientX - r.left) / r.width - 0.5) * 2 * MAX);
        rx.set(-((e.clientY - r.top) / r.height - 0.5) * 2 * MAX);
      }}
      onPointerLeave={() => {
        rx.set(0);
        ry.set(0);
      }}
    >
      {props.image ? <img className="k-tilt-img" src={props.image} alt="" /> : null}
      <div className="k-tilt-head">
        <Icon name={props.icon} />
        <h3>{props.title}</h3>
      </div>
      {props.body ? <p>{props.body}</p> : null}
      {props.meta ? <div className="k-tilt-meta num">{props.meta}</div> : null}
    </motion.article>
  );
}

/* ───────────────────────── PlanPicker ───────────────────────── */
type Plan = { id: string; name: string; monthly: number; yearly?: number | null; features: string[]; note?: string | null; recommended?: boolean | null };
export function PlanPicker({ props }: Ctx<{ title?: string | null; currency?: string | null; yearlyLabel?: string | null; plans: Plan[]; cta?: string | null }>) {
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const [sel, setSel] = useStateBinding<string>("/ui/plan");
  const selected = sel ?? props.plans.find((p) => p.recommended)?.id ?? props.plans[0]?.id;
  const id = useId();
  const cur = props.currency ?? "CNY";
  // the locale that writes this currency the way its own customers read it (zh-CN would write yen as "JP¥")
  const locale = ({ JPY: "ja-JP", USD: "en-US", EUR: "en-IE", GBP: "en-GB", KRW: "ko-KR", TWD: "zh-TW", HKD: "zh-HK" } as Record<string, string>)[cur] ?? "zh-CN";
  const money = (n: number) => new Intl.NumberFormat(locale, { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);
  const hasYearly = props.plans.some((p) => p.yearly);
  const onKey = (e: KeyboardEvent) => {
    const i = props.plans.findIndex((p) => p.id === selected);
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (d) {
      e.preventDefault();
      setSel(props.plans[(i + d + props.plans.length) % props.plans.length].id);
    }
  };
  const chosen = props.plans.find((p) => p.id === selected);
  return (
    <div className="k-plans">
      <div className="k-plans-head">
        {props.title ? <h2 className="k-section-title">{props.title}</h2> : <span />}
        {hasYearly ? (
          <div className="k-period" role="radiogroup" aria-label={tr("计费周期")}>
            {(["monthly", "yearly"] as const).map((p, _i) => (
              <button key={`${p}-${_i}`} role="radio" aria-checked={period === p} onClick={() => setPeriod(p)}>
                {period === p ? <motion.span layoutId={`period-${id}`} className="k-period-thumb" transition={SPRING} /> : null}
                <span className="k-period-label">{p === "monthly" ? tr("按月") : props.yearlyLabel ?? tr("按年")}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="k-plan-grid" role="radiogroup" aria-label={tr("选择方案")} onKeyDown={onKey}>
        {props.plans.map((p, _i) => {
          const on = p.id === selected;
          const price = period === "yearly" && p.yearly ? p.yearly / 12 : p.monthly;
          return (
            <button key={`${p.id}-${_i}`} role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className="k-plan" data-on={on || undefined} onClick={() => setSel(p.id)}>
              <div className="k-plan-top">
                <span className="k-plan-name">{p.name}</span>
                {p.recommended ? <span className="k-plan-rec">{tr("推荐")}</span> : null}
              </div>
              <div className="k-plan-price">
                <span className="num">{p.monthly === 0 ? tr("免费") : <AnimatedNumber value={price} format={money} />}</span>
                {p.monthly ? <span className="k-plan-unit">{period === "yearly" && p.yearly ? tr("/ 月，按年付") : tr("/ 月")}</span> : null}
              </div>
              {p.note ? <div className="k-plan-note">{p.note}</div> : null}
              <ul className="k-plan-feat">
                {(p.features ?? []).map((f, _i) => (
                  <li key={`${f}-${_i}`}>
                    <Icon name="check" size={14} />
                    {f}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>
      <div className="k-plans-foot">
        <span className="k-frame-meta">{tr("已选：{when}", { when: chosen?.name ?? "" })}</span>
        {/* nothing is behind this button on a page of its own: a downloaded file leaves it out (exportHtml) */}
        <button className="k-btn primary" data-export-skip="file">{props.cta ?? tr("继续")}</button>
      </div>
    </div>
  );
}

/* ───────────────────────── Accordion ───────────────────────── */
export function Accordion({ props }: Ctx<{ title?: string | null; items: { q: string; a: string }[]; single?: boolean | null }>) {
  const [open, setOpen] = useState<number[]>([]);
  const toggle = (i: number) => setOpen((o) => (o.includes(i) ? o.filter((x) => x !== i) : props.single === false ? [...o, i] : [i]));
  return (
    <div className="k-acc">
      {props.title ? <h2 className="k-section-title">{props.title}</h2> : null}
      {props.items.map((it, i) => {
        const on = open.includes(i);
        return (
          <div className="k-acc-item" key={`${it.q}-${i}`}>
            <button className="k-acc-q" aria-expanded={on} onClick={() => toggle(i)}>
              <span>{it.q}</span>
              <motion.span animate={{ rotate: on ? 180 : 0 }} transition={EASE} style={{ display: "inline-flex" }}>
                <Icon name="expand" />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {on ? (
                <motion.div className="k-acc-a" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  {it.a}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

/* ───────────────────────── Stepper ───────────────────────── */
export function Stepper({ props }: Ctx<{ steps: { label: string; detail?: string | null }[]; statePath?: string | null }>) {
  const [v, setV] = useStateBinding<number>(props.statePath ?? "/ui/step");
  const cur = v ?? 0;
  const n = props.steps.length;
  return (
    <section className="k-frame">
      <div className="k-stepper">
        <ol className="k-steps">
          {props.steps.map((s, i) => (
            <li key={`${s.label}-${i}`} data-state={i < cur ? "done" : i === cur ? "current" : "todo"}>
              <span className="k-step-dot num">{i < cur ? <Icon name="check" size={13} /> : i + 1}</span>
              <span className="k-step-text">
                <b>{s.label}</b>
                {s.detail ? <span>{s.detail}</span> : null}
              </span>
            </li>
          ))}
        </ol>
        <div className="k-step-track">
          <motion.div className="k-step-fill" animate={{ scaleX: n > 1 ? cur / (n - 1) : 1 }} transition={SPRING} />
        </div>
        <div className="k-step-nav">
          <button className="k-btn" disabled={cur === 0} onClick={() => setV(cur - 1)}>{tr("上一步")}</button>
          <button className="k-btn primary" disabled={cur >= n - 1} onClick={() => setV(cur + 1)}>
            {cur >= n - 2 ? tr("完成") : tr("下一步")}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ───────────────────────── CommandMenu ───────────────────────── */
type Cmd = { label: string; group?: string | null; icon?: string | null; hint?: string | null; page?: string | null };
export function CommandMenu({ props }: Ctx<{ placeholder?: string | null; items: Cmd[] }>) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [, setPage] = useStateBinding<string>("/ui/page");
  useEffect(() => {
    const h = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  const list = useMemo(() => props.items.filter((c) => c.label.toLowerCase().includes(q.toLowerCase())), [q, props.items]);
  useEffect(() => setActive(0), [q]);
  const run = (c?: Cmd) => {
    if (c?.page) setPage(c.page);
    setOpen(false);
    setQ("");
  };
  return (
    <>
      <button className="k-cmd-trigger" onClick={() => setOpen(true)}>
        <Icon name="search" size={15} />
        <span>{props.placeholder ?? tr("搜索或跳转")}</span>
        <kbd className="num">⌘K</kbd>
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div className="k-cmd-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.div
              className="k-cmd"
              role="dialog"
              aria-label={tr("命令面板")}
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="k-cmd-input">
                <Icon name="search" />
                <input
                  autoFocus
                  value={q}
                  aria-label={props.placeholder ?? tr("搜索或跳转")}
                  placeholder={props.placeholder ?? tr("搜索或跳转")}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") setActive((a) => Math.min(list.length - 1, a + 1));
                    if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
                    if (e.key === "Enter") run(list[active]);
                  }}
                />
              </div>
              <ul className="k-cmd-list" role="listbox">
                {list.length === 0 ? <li className="k-empty" style={{ padding: 12 }}>{tr("没有匹配的命令")}</li> : null}
                {list.map((c, i) => (
                  <li key={`${c.label}-${i}`} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => run(c)}>
                    <Icon name={c.icon} />
                    <span>{c.label}</span>
                    {c.group ? <span className="k-cmd-group">{c.group}</span> : null}
                    {i === active ? <Icon name="enter" size={14} /> : null}
                  </li>
                ))}
              </ul>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
