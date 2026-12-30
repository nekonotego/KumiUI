/**
 * Site (marketing / content) building blocks, for "mixed" products that have both
 * a public site and an app. Built to avoid the landing-page monoculture:
 *  - Hero is left-aligned by default, has no eyebrow/pill slot at all, no gradient, no glow
 *  - FeatureList is asymmetric (one lead item + a ruled list), not three icon-tile cards
 *  - Quote requires a real attribution (name + organisation)
 *  - Band is the 30% secondary surface, used for one or two sections, not every other one
 */
import type { CSSProperties, ReactNode } from "react";
import { Children, createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { CoverFlow } from "./motion";
import { trIn } from "../i18n/ui";
const tr = trIn("kit");

type Ctx<P> = { props: P; children?: ReactNode };
type Action = { label: string; primary?: boolean | null; icon?: string | null; href?: string | null };

/** a link a page may carry: a place on the same page, a phone number, a mail address or a web address; anything else is dropped */
const safeHref = (h?: string | null): string | undefined => (typeof h === "string" && /^(#[^\s]{1,80}|tel:[+\d][\d\s().-]{3,24}|mailto:[^\s@]+@[^\s@]+|https?:\/\/[^\s]{3,300})$/i.test(h.trim()) ? h.trim() : undefined);

/** what the page view puts at the end of a site's own content while it is being made (views/GapSlots.tsx); nothing anywhere else */
export const SiteSlot = createContext<ReactNode>(null);
/** … and what it puts over the first screen's name while there is none (views/NameIn.tsx), with what is typed so far: the line is set for that */
export const NameSlot = createContext<{ field: ReactNode; typed: string } | null>(null);

export function Site({ props, children }: Ctx<{ product: string; nav?: { label: string; href?: string | null }[] | null; cta?: string | null; ctaHref?: string | null; kstyle?: string | null; roomy?: boolean | null; larger?: boolean | null }>) {
  // kstyle: the page's style pack (src/theme/styles.ts); its ground (grain, grid, glow, halftone) is drawn on the layer
  // below, which holds no content and no text
  // after what the page says, before its closing band and foot: what is filled in appears right above
  const slot = useContext(SiteSlot), own = Children.toArray(children);
  let end = own.length; while (end > 1 && ["Band", "Footer"].includes((own[end - 1] as { props?: { element?: { type?: string } } }).props?.element?.type ?? "")) end--;
  const kstyle = typeof props.kstyle === "string" && /^[a-z0-9-]{2,24}$/.test(props.kstyle) ? props.kstyle : undefined;
  return (
    <div className="k-site" data-kstyle={kstyle} data-roomy={props.roomy ? "" : undefined} data-larger={props.larger ? "" : undefined}>
      {kstyle ? <div className="k-site-ground" aria-hidden="true" /> : null}
      <header className="k-site-nav">
        <span className="k-product">{props.product}</span>
        <nav>
          {(props.nav ?? []).map((n, _i) => (
            <a key={`${n.label}-${_i}`} href={safeHref(n.href) ?? `#${n.label}`}>
              {n.label}
            </a>
          ))}
        </nav>
        {props.cta ? (safeHref(props.ctaHref) ? <a className="k-btn primary" href={safeHref(props.ctaHref)}>{props.cta}</a> : <button className="k-btn primary">{props.cta}</button>) : <span />}
      </header>
      <main>{slot ? <>{own.slice(0, end)}{slot}{own.slice(end)}</> : children}</main>
    </div>
  );
}

/**
 * Eleven ways to open a page (the names follow a public list of hero layouts; the layouts are ours).
 * Text-led: split (default), centred, editorial, word, statement. With pictures: product, photo, place, collage, film, triptych.
 * A picture layout without pictures shows labelled placeholders, never an invented image.
 */
import { HERO_LAYOUTS, HERO_PICS, type HeroLayout } from "../catalog/heroLayouts";
export { HERO_LAYOUTS };
const heroSrc = (s: unknown): string | null => (typeof s === "string" && /^(https?:\/\/|\/|\.\/|data:image\/)/i.test(s.trim()) ? s.trim() : null);
/** a name written in characters, by length: "s" up to four, "m" five or six; longer names and Latin names are left alone */
const shortName = (t: string) => { if (!/[\u3040-\u30ff\u3400-\u9fff]/.test(t)) return undefined; const n = [...t.trim()].length; return n <= 4 ? "s" : n <= 6 ? "m" : undefined; };
/** how many of its own letter heights a name is wide: a guess for a page drawn without a browser; useNameWidth measures it */
const nameEm = (t: string) => [...t].reduce((n, c) => n + (/[\u2e80-\u9fff\uac00-\ud7af\uff00-\uff60]/.test(c) ? 1.02 : c === " " ? 0.28 : /[A-ZMW&]/.test(c) ? 0.74 : 0.58), 0);
/** the name's width in the face it is really set in, so that it can fill the first screen on one line (--fs-sign in tokens.css).
 *  It is a ratio, so one measure holds on a phone and in the downloaded file, which has no script. */
function useNameWidth(on: boolean, name: string) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const el = h1.current; if (!on || !el) return;
    const measure = () => {
      const word = [...el.querySelectorAll<HTMLElement>(".k-hero-name")].at(-1); if (!word) return; // while the name is written on the page, the line being written stands after the hidden one
      word.style.whiteSpace = "nowrap"; word.style.maxWidth = "none"; const em = word.offsetWidth / (parseFloat(getComputedStyle(word).fontSize) || 1); word.style.whiteSpace = ""; word.style.maxWidth = "";
      const was = parseFloat(el.style.getPropertyValue("--name-em")) || 0;
      if (em > 0 && Math.abs(em - was) > was * 0.01) el.style.setProperty("--name-em", em.toFixed(2)); // a hair of rounding is not another face
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    document.fonts?.addEventListener("loadingdone", measure);
    return () => { ro.disconnect(); document.fonts?.removeEventListener("loadingdone", measure); };
  }, [on, name]);
  return h1;
}
export function Hero({
  props,
}: Ctx<{ title: string; lead?: string | null; actions?: Action[] | null; proof?: string | null; covers?: { title: string; caption?: string | null; image?: string | null; meta?: string | null }[] | null;
  layout?: HeroLayout | null; images?: { src?: string | null; alt: string }[] | null; facts?: { label: string; value: string }[] | null }>) {
  const nameIn = useContext(NameSlot), name = String(nameIn?.typed || (props.title ?? ""));
  const layout: HeroLayout = HERO_LAYOUTS.includes(props.layout as HeroLayout) ? (props.layout as HeroLayout) : "split";
  const media = layout === "split" && props.covers?.length;
  const want = HERO_PICS[layout];
  const given = (props.images ?? []).filter((x) => x && x.alt != null).slice(0, want);
  const pics = want ? Array.from({ length: want }, (_, i) => given[i] ?? null) : [];
  const facts = (props.facts ?? []).filter((f) => f && f.label != null).slice(0, 4);
  const strip = layout !== "place"; // "place" keeps them beside the picture; every other first screen ends with them as a strip
  const sign = layout === "word", h1 = useNameWidth(sign, name);
  const pic = (im: { src?: string | null; alt: string } | null, i: number) => {
    const src = im ? heroSrc(im.src) : null;
    return <div className="k-hero-pic" key={i}>{src ? <img src={src} alt={im!.alt} /> : <span>{im?.alt ?? tr("这里放一张图片")}</span>}</div>;
  };
  return (
    <section className={`k-hero ${media ? "with-media" : ""}`} data-layout={layout} data-long={name.length > 22 || undefined} data-short={shortName(name)}>
      {layout === "photo" || layout === "film" ? <div className="k-hero-pics">{pics.map(pic)}</div> : null}
      <div className="k-hero-text">
        <h1 ref={h1} style={sign ? { "--name-em": nameEm(name).toFixed(2) } as CSSProperties : undefined}><span className="k-hero-name">{props.title}</span>{nameIn?.field}</h1>
        {/* a style pack may show the name's first character as a seal (washi) or draw a shape behind the name; hidden otherwise */}
        <span className="k-hero-seal" aria-hidden="true">{[...name.trim()][0] ?? ""}</span>
        {props.lead ? <p className="k-hero-lead">{props.lead}</p> : null}
        {props.actions?.length ? (
          <div className="k-actions">
            {props.actions.map((a, _i) => (
              safeHref(a.href) ? (
                <a key={`${a.label}-${_i}`} className={a.primary ? "k-btn lg primary" : "k-btn lg"} href={safeHref(a.href)}>
                  {a.label}
                  {a.icon ? <Icon name={a.icon} size={15} /> : null}
                </a>
              ) : (
              <button key={`${a.label}-${_i}`} className={a.primary ? "k-btn lg primary" : "k-btn lg"}>
                {a.label}
                {a.icon ? <Icon name={a.icon} size={15} /> : null}
              </button>
              )
            ))}
          </div>
        ) : null}
        {props.proof ? <p className="k-hero-proof">{props.proof}</p> : null}
        {facts.length && !strip ? <dl className="k-hero-facts">{facts.map((f, i) => <div key={`${f.label}-${i}`}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl> : null}
      </div>
      {media ? (
        <div className="k-hero-media">
          <CoverFlow props={{ items: props.covers! }} />
        </div>
      ) : null}
      {want && layout !== "photo" && layout !== "film" ? <div className="k-hero-pics">{pics.map(pic)}</div> : null}
      {facts.length && strip ? <dl className="k-hero-facts strip">{facts.map((f, i) => <div key={`${f.label}-${i}`}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl> : null}
    </section>
  );
}

export function Section({ props, children }: Ctx<{ title?: string | null; intro?: string | null; id?: string | null; tone?: "plain" | "band" | "wide" | "tint" | "wash" | "deep" | null }>) {
  // tone: "band" sets the section on the ink colour edge to edge (the place to say when and where); "wide" lets pictures run edge to edge
  // tint / wash / deep: the section steps to another tone of the same palette (18% of the structure colour, 12% of the accent,
  // or the structure colour itself), so a page reads in movements instead of one flat sheet with three colours on it
  const tone = props.tone && ["band", "wide", "tint", "wash", "deep"].includes(props.tone) ? props.tone : undefined;
  return (
    <section className="k-section" id={props.id ?? props.title ?? undefined} data-tone={tone}>
      {props.title ? (
        <header className="k-section-head">
          <h2 className="k-section-title">{props.title}</h2>
          {props.intro ? <p className="k-section-intro">{props.intro}</p> : null}
        </header>
      ) : null}
      <div className="k-section-body">{children}</div>
    </section>
  );
}

export function Band({ props, children }: Ctx<{ title?: string | null; intro?: string | null; actions?: Action[] | null }>) {
  const acts = (props.actions ?? []).filter((a) => a && a.label && safeHref(a.href)).slice(0, 3); // only ones that lead somewhere
  return (
    <section className="k-band">
      <div className="k-band-inner">
        {props.title ? (
          <header className="k-section-head">
            <h2 className="k-section-title">{props.title}</h2>
            {props.intro ? <p className="k-section-intro">{props.intro}</p> : null}
          </header>
        ) : null}
        {acts.length ? <div className="k-actions">{acts.map((a, i) => <a key={`${a.label}-${i}`} className={a.primary ? "k-btn lg primary" : "k-btn lg"} href={safeHref(a.href)}>{a.label}{a.icon ? <Icon name={a.icon} size={15} /> : null}</a>)}</div> : null}
        <div className="k-section-body">{children}</div>
      </div>
    </section>
  );
}

type Feat = { title: string; body: string; icon?: string | null };
export function FeatureList({ props }: Ctx<{ lead: Feat; items: Feat[] }>) {
  return (
    <div className="k-feat">
      {props.lead ? <div className="k-feat-lead">
        <div className="k-feat-title">
          <Icon name={props.lead.icon} size={18} />
          <h3>{props.lead.title}</h3>
        </div>
        <p>{props.lead.body}</p>
      </div> : null}
      <ul className="k-feat-list">
        {(props.items ?? []).map((f, i) => (
          <li key={`${f.title}-${i}`}>
            <div className="k-feat-title">
              <Icon name={f.icon} />
              <h3>{f.title}</h3>
            </div>
            <p>{f.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Quote({ props }: Ctx<{ text: string; name: string; role?: string | null; org: string }>) {
  return (
    <figure className="k-quote">
      <blockquote>{props.text}</blockquote>
      <figcaption>
        <b>{props.name}</b>
        {props.role ? `，${props.role}` : ""} · {props.org}
      </figcaption>
    </figure>
  );
}

/** A few shell lines with a copy button: the fastest "try it" on a developer-facing site. */
export function CommandSnippet({ props }: Ctx<{ title?: string | null; lines: { cmd: string; note?: string | null }[] }>) {
  const [copied, setCopied] = useState<number | null>(null);
  return (
    <div className="k-cmdsnip">
      {props.title ? <h3 className="k-evid-t">{props.title}</h3> : null}
      <ol>
        {(props.lines ?? []).map((l, i) => (
          <li key={i}>
            <code>{l.cmd}</code>
            <button
              className="k-iconbtn"
              aria-label={copied === i ? tr("已复制") : tr("复制：{cmd}", { cmd: l.cmd })}
              onClick={() => {
                navigator.clipboard?.writeText(l.cmd).catch(() => {});
                setCopied(i);
                setTimeout(() => setCopied(null), 1600);
              }}
            >
              <Icon name={copied === i ? "done" : "copy"} size={14} />
            </button>
            {l.note ? <small>{l.note}</small> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Numbers that carry their source. No source, no number: the schema requires one per item. */
export function EvidenceStrip({ props }: Ctx<{ title?: string | null; items: { value: string; label: string; source: string; href?: string | null }[] }>) {
  return (
    <div className="k-evid">
      {props.title ? <h3 className="k-evid-t">{props.title}</h3> : null}
      <ul>
        {(props.items ?? []).map((it, i) => (
          <li key={`${it.label}-${i}`}>
            <b className="num">{it.value}</b>
            <span>{it.label}</span>
            <small>
              {tr("来源：")}
              {it.href ? (
                <a href={it.href} target="_blank" rel="noopener noreferrer">
                  {it.source}
                </a>
              ) : (
                it.source
              )}
            </small>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer({ props }: Ctx<{ product: string; columns?: { title: string; links: string[] }[] | null; note?: string | null }>) {
  return (
    <footer className="k-footer">
      <div className="k-footer-inner">
        <div>
          <div className="k-product">{props.product}</div>
          {props.note ? <p className="k-footer-note">{props.note}</p> : null}
        </div>
        {(props.columns ?? []).map((c, _i) => (
          <div key={`${c.title}-${_i}`}>
            <div className="k-footer-h">{c.title}</div>
            <ul>
              {(c.links ?? []).map((l, _i) => (
                <li key={`${l}-${_i}`}>
                  {/* a line of text: the schema gives a label and no destination, and a link to "#" goes nowhere */}
                  <span>{l}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </footer>
  );
}

/** used by Row inside Sections: just re-export Children util for consistent spacing */
export const count = (c: ReactNode) => Children.count(c);
