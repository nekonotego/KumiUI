/**
 * The look of a website, changed by its owner: the whole style, or only its colours. The colours offered are few on
 * purpose (a choice, not a catalogue), and only those as light or as dark as the style's own ground: a style's rules,
 * shadows and glass are drawn for one or the other. Every pair a person can reach is measured (`npm run test:colours`).
 */
import { useEffect, useRef, type CSSProperties } from "react";
import { STYLES, styleById } from "../theme/styles";
import { LIBRARY } from "../theme/library";
import { paletteName } from "../theme/paletteNames";
import type { Palette } from "../theme/palettes";
import { trIn } from "../i18n/ui";
const tr = trIn("views");

export const darkGround = (p: Palette) => { const h = p.dominant.bg.replace("#", ""); const v = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] < 0.3; };

const FILM = ["film-dawn", "film-winter", "film-lantern", "film-haze", "film-cinema", "film-dune", "film-tide", "film-silver", "film-siesta", "film-afterglow"];
const PLAIN = ["moss-sand", "linen-harbour", "limewash-ochre", "clay-pine", "chalk-tomato", "teal-on-paper", "olive-on-bone", "rose-grey-green"];
const DARK = ["lunar-grey-bronze", "green-black-bone", "forest-pale-lime", "charcoal-room-sage", "warm-black-gold", "graphite-safety-orange", "navy-pink", "bottle-green-gold"];

type Offer = { id: string; name: string; palette: Palette };
const find = (ids: string[]): Offer[] => ids.flatMap((id) => { const palette = LIBRARY.find((p) => p.id === `lib-${id}`); return palette ? [{ id: palette.id, name: paletteName(palette), palette }] : []; });
export function coloursFor(style: string | undefined): { label: string; list: Offer[] }[] {
  const pack = styleById(style);
  const dark = !!pack && darkGround(pack.palette);
  return dark ? [{ label: tr("深色"), list: find(DARK) }] : [{ label: tr("胶片感"), list: find(FILM) }, { label: tr("素净"), list: find(PLAIN) }];
}

const Dots = ({ p }: { p: Palette }) => <span className="look-dots" aria-hidden="true" style={{ "--sw-a": p.dominant.bg, "--sw-b": p.secondary.bg, "--sw-c": p.accent.bg } as CSSProperties}><i /><i /><i /></span>;

export function LookSwitch({ style, colours, palette, onStyle, onColours }: { palette: Palette; style: string | undefined; colours: string | undefined; onStyle: (id: string) => void; onColours: (id: string | undefined) => void }) {
  const box = useRef<HTMLDetailsElement>(null);
  const pack = styleById(style), groups = coloursFor(style);
  // colours that are neither the pack's own nor from this list (a logo's, or a change asked for in words) have a name too
  const now = groups.flatMap((g) => g.list).find((x) => x.id === colours) ?? ((pack ? palette.id !== pack.palette.id : palette.id === "brand") ? { id: palette.id, name: paletteName(palette), palette } : undefined);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (box.current?.open && !box.current.contains(e.target as Node)) box.current.open = false; };
    document.addEventListener("pointerdown", away); return () => document.removeEventListener("pointerdown", away);
  }, []);
  return (
    <>
      <label className="tb-style">{tr("风格")}
        <select value={style ?? ""} onChange={(e) => onStyle(e.target.value)}>
          {style ? null : <option value="">{tr("自动")}</option>}
          {STYLES.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      {groups.length ? (
        <details className="look-colours" ref={box} onToggle={(e) => { const d = e.currentTarget as HTMLDetailsElement; delete d.dataset.end; if (d.open && d.getBoundingClientRect().left + 440 > document.documentElement.clientWidth) d.dataset.end = ""; }} onKeyDown={(e) => { if (e.key === "Escape" && box.current?.open) { e.stopPropagation(); box.current.open = false; box.current.querySelector("summary")?.focus(); } }}>
          <summary>{tr("颜色")}{now ? <Dots p={now.palette} /> : pack ? <Dots p={pack.palette} /> : null}<span className="look-now">{now ? now.name : tr("风格自带")}</span></summary>
          <div className="look-panel">
            <button type="button" className="look-pick" aria-pressed={!now} onClick={() => onColours(undefined)}>{pack ? <Dots p={pack.palette} /> : null}<span>{tr("风格自带")}</span></button>
            {groups.map((g) => (
              <div key={g.label} role="group" aria-label={g.label}><b aria-hidden="true">{g.label}</b>
                <div className="look-list">{g.list.map((x) => <button key={x.id} type="button" className="look-pick" data-colours={x.id} aria-pressed={x.id === colours} onClick={() => onColours(x.id)}><Dots p={x.palette} /><span>{x.name}</span></button>)}</div></div>))}
            <p>{tr("只换颜色，字体和排版不变。换风格会带回它自己的颜色。")}</p>
          </div>
        </details>
      ) : null}
    </>
  );
}
